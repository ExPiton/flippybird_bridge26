// Oyun döngüsü, fizik, sütun üretimi, çarpışma ve skor.
// DOM'a dokunmaz; sabit zaman adımıyla (TUNING.physicsHz) step() çağrılır.

import { WORLD, TUNING } from './config.js';

export const GROUND_TOP = WORLD.height - WORLD.groundHeight;

/**
 * Yeni bir tur oluşturur.
 * @param {object} settings buildSettings() çıktısı
 * @param {{rng?: () => number}} [opts]
 */
export function createGame(settings, { rng = Math.random } = {}) {
  const p = settings.physics;
  const d = settings.difficulty;
  return {
    settings,
    rng,
    phase: 'ready', // ready → playing → dying → over
    time: 0,
    phaseTime: 0,
    distance: 0,
    prevDistance: 0,
    speed: d.speedStart,
    score: 0,
    bird: {
      x: p.playerX,
      y: TUNING.readyY,
      prevY: TUNING.readyY,
      vy: 0,
      angle: 0,
      prevAngle: 0,
      flapT: 999,
      hit: false,
    },
    obstacles: [],
    nextObstacleId: 1,
    lastGapY: null,
    pendingFlap: false,
    events: [],
    hit: null,
  };
}

/** Zıplama isteği; bir sonraki fizik adımında uygulanır. */
export function flap(state) {
  if (state.phase === 'ready' || state.phase === 'playing') state.pendingFlap = true;
}

export function speedFor(score, d) {
  return Math.min(d.speedMax, d.speedStart + d.speedPerPoint * score);
}

export function gapHeightFor(score, d) {
  const steps = Math.floor(score / Math.max(1, d.gapShrinkEvery));
  return Math.max(d.gapMin, d.gapStart - d.gapShrink * steps);
}

/** Bir sonraki boşluk merkezi: tavandan/zeminden uzak ve bir öncekine yakın. */
export function nextGapY(lastGapY, rng, d) {
  const minY = d.gapMarginTop;
  const maxY = GROUND_TOP - d.gapMarginBottom;
  if (maxY <= minY) return (minY + maxY) / 2;
  let lo = minY;
  let hi = maxY;
  if (lastGapY != null) {
    lo = Math.max(minY, lastGapY - d.gapMaxDelta);
    hi = Math.min(maxY, lastGapY + d.gapMaxDelta);
    if (hi < lo) return Math.min(maxY, Math.max(minY, lastGapY));
  }
  return lo + rng() * (hi - lo);
}

/** Dikdörtgen ile daire kesişiyor mu? Kesişiyorsa en yakın temas noktasını döndürür. */
export function circleRectHit(cx, cy, r, left, right, top, bottom) {
  const px = Math.min(right, Math.max(left, cx));
  const py = Math.min(bottom, Math.max(top, cy));
  const dx = cx - px;
  const dy = cy - py;
  return dx * dx + dy * dy < r * r ? { x: px, y: py } : null;
}

/**
 * Karakter dairesinin bir engelle çarpışması.
 * Sütunlar, merkezden ±halfWidth genişliğinde dikdörtgenlerdir; boşluk sınırları
 * bordo uç küplerin yan köşelerinden geçen yatay çizgilerdir.
 */
export function obstacleHit(bx, by, r, screenX, obstacle, halfWidth) {
  const left = screenX - halfWidth;
  const right = screenX + halfWidth;
  if (bx + r <= left || bx - r >= right) return null;
  const gapTop = obstacle.gapY - obstacle.gapH / 2;
  const gapBottom = obstacle.gapY + obstacle.gapH / 2;
  return (
    circleRectHit(bx, by, r, left, right, -Infinity, gapTop) ||
    circleRectHit(bx, by, r, left, right, gapBottom, Infinity)
  );
}

function spawnObstacles(state) {
  const d = state.settings.difficulty;
  const spawnX = state.distance + WORLD.width + TUNING.firstObstacleOffset;
  let last = state.obstacles[state.obstacles.length - 1];
  if (!last) {
    last = addObstacle(state, spawnX);
  }
  while (last.x + d.obstacleSpacing <= spawnX) {
    last = addObstacle(state, last.x + d.obstacleSpacing);
  }
}

function addObstacle(state, x) {
  const d = state.settings.difficulty;
  const gapY = nextGapY(state.lastGapY, state.rng, d);
  state.lastGapY = gapY;
  const o = {
    id: state.nextObstacleId++,
    x,
    gapY,
    gapH: gapHeightFor(state.score, d),
    scored: false,
    jitter: state.rng(),
  };
  state.obstacles.push(o);
  return o;
}

function targetAngle(vy, p) {
  if (vy < 0) return TUNING.tiltUpDeg;
  const t = Math.min(1, vy / p.maxFallSpeed);
  return TUNING.tiltUpDeg + (TUNING.tiltDownDeg - TUNING.tiltUpDeg) * t * t;
}

function easeAngle(bird, target, dt, rate) {
  bird.angle += (target - bird.angle) * (1 - Math.exp(-rate * dt));
}

function doFlap(state) {
  const b = state.bird;
  b.vy = state.settings.physics.jumpVelocity;
  b.flapT = 0;
  state.events.push({ type: 'flap' });
}

function die(state, cause, point) {
  const b = state.bird;
  b.hit = true;
  state.hit = { cause, x: point.x, y: point.y };
  state.phaseTime = 0;
  state.events.push({ type: 'hit', cause, x: point.x, y: point.y, score: state.score });
  if (cause === 'ground') {
    state.phase = 'over';
    state.events.push({ type: 'over', score: state.score });
  } else {
    state.phase = 'dying';
    b.vy = Math.max(b.vy, 60);
  }
}

/** Fizik dünyasını dt saniye ilerletir. */
export function step(state, dt) {
  const p = state.settings.physics;
  const d = state.settings.difficulty;
  const b = state.bird;
  const r = p.hitRadius;

  state.prevDistance = state.distance;
  b.prevY = b.y;
  b.prevAngle = b.angle;
  state.time += dt;
  state.phaseTime += dt;
  b.flapT += dt;

  if (state.phase === 'ready') {
    state.distance += state.speed * dt;
    b.y = TUNING.readyY + Math.sin(state.phaseTime * TUNING.readyBobSpeed) * TUNING.readyBobAmp;
    easeAngle(b, 0, dt, 8);
    if (b.flapT > 0.5) b.flapT = 0; // süzülürken arada bir kanat çırp
    if (state.pendingFlap) {
      state.pendingFlap = false;
      state.phase = 'playing';
      state.phaseTime = 0;
      spawnObstacles(state);
      doFlap(state);
      state.events.push({ type: 'start' });
    }
    return;
  }

  if (state.phase === 'playing') {
    if (state.pendingFlap) doFlap(state);
    state.pendingFlap = false;

    b.vy = Math.min(b.vy + p.gravity * dt, p.maxFallSpeed);
    b.y += b.vy * dt;
    if (b.y - r < 0) {
      // Tavan öldürmez, karakter sadece tavanda durur.
      b.y = r;
      if (b.vy < 0) b.vy = 0;
    }

    state.distance += state.speed * dt;
    spawnObstacles(state);
    while (state.obstacles.length && state.obstacles[0].x - state.distance < -WORLD.width * 0.25) {
      state.obstacles.shift();
    }

    for (const o of state.obstacles) {
      const hit = obstacleHit(b.x, b.y, r, o.x - state.distance, o, d.columnHalfWidth);
      if (hit) {
        die(state, 'column', hit);
        break;
      }
    }

    if (state.phase === 'playing' && b.y + r >= GROUND_TOP) {
      b.y = GROUND_TOP - r;
      die(state, 'ground', { x: b.x, y: GROUND_TOP });
    }

    if (state.phase === 'playing') {
      for (const o of state.obstacles) {
        if (!o.scored && o.x - state.distance <= b.x) {
          o.scored = true;
          state.score += 1;
          state.speed = speedFor(state.score, d);
          state.events.push({ type: 'score', score: state.score });
        }
      }
    }

    const target = targetAngle(b.vy, p);
    easeAngle(b, target, dt, target < b.angle ? 22 : 9);
    return;
  }

  if (state.phase === 'dying') {
    state.pendingFlap = false;
    b.vy = Math.min(b.vy + p.gravity * dt, p.maxFallSpeed * 1.2);
    b.y += b.vy * dt;
    easeAngle(b, 90, dt, 10);
    if (b.y + r >= GROUND_TOP) {
      b.y = GROUND_TOP - r;
      state.phase = 'over';
      state.phaseTime = 0;
      state.events.push({ type: 'land' });
      state.events.push({ type: 'over', score: state.score });
    }
    return;
  }

  // over: hiçbir şey hareket etmez
  state.pendingFlap = false;
}

/** Çizimde kullanılacak kanat karesi: '1', '2', '3' ya da 'hit'. */
export function birdFrame(state) {
  if (state.bird.hit) return 'hit';
  const i = Math.floor(state.bird.flapT / TUNING.flapFrameSeconds);
  return ['1', '2', '3', '2'][i] || '2';
}

/** Ekrandaki ilk geçilmemiş engel. */
export function upcomingObstacle(state) {
  const d = state.settings.difficulty;
  const r = state.settings.physics.hitRadius;
  for (const o of state.obstacles) {
    const sx = o.x - state.distance;
    if (sx + d.columnHalfWidth + r > state.bird.x - 4) return o;
  }
  return null;
}

/**
 * Bekleme ekranındaki demo için basit otomatik pilot.
 * Zıplaması gerekiyorsa true döndürür.
 */
export function autopilot(state) {
  if (state.phase === 'ready') return state.phaseTime > 0.2;
  if (state.phase !== 'playing') return false;
  const b = state.bird;
  const o = upcomingObstacle(state);
  const targetY = o ? o.gapY + o.gapH * 0.12 + (o.jitter - 0.5) * 24 : GROUND_TOP * 0.5;
  if (b.y > targetY + 70) return b.vy > -180; // çok aşağıdaysa daha sık çırp
  return b.vy >= 0 && b.y > targetY;
}

/** Testler ve araçlar için: verilen süre boyunca sabit adımla ilerletir. */
export function simulate(state, seconds, { onStep } = {}) {
  const h = 1 / TUNING.physicsHz;
  const n = Math.round(seconds / h);
  for (let i = 0; i < n; i++) {
    if (onStep) onStep(state, i);
    step(state, h);
  }
  return state;
}
