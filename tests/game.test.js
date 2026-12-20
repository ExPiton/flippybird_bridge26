import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { buildSettings, TUNING, WORLD } from '../src/config.js';
import * as G from '../src/game.js';

const settings = buildSettings({});
const STEP = 1 / TUNING.physicsHz;

function seeded(seed) {
  let x = seed >>> 0 || 1;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return (x >>> 0) / 4294967296;
  };
}

/** main.js'teki döngünün aynısı: değişken kare süresi, sabit fizik adımı. */
function runWithFrames(frameSeconds, totalSeconds, seed, flapEvery = 0.42) {
  const g = G.createGame(settings, { rng: seeded(seed) });
  let acc = 0;
  let t = 0;
  let nextFlap = 0;
  let steps = 0;
  while (t < totalSeconds - 1e-9) {
    acc += Math.min(frameSeconds, TUNING.maxFrameSeconds);
    t += frameSeconds;
    while (acc >= STEP - 1e-12) {
      if (steps * STEP >= nextFlap) {
        G.flap(g);
        nextFlap += flapEvery;
      }
      G.step(g, STEP);
      acc -= STEP;
      steps++;
    }
  }
  return g;
}

describe('fizik', () => {
  test('zıplama hızı ayarlanan değere eşitlenir, yerçekimi uygulanır', () => {
    const g = G.createGame(settings);
    G.flap(g);
    G.step(g, STEP); // ready → playing, zıplama
    assert.equal(g.phase, 'playing');
    assert.equal(g.bird.vy, settings.physics.jumpVelocity);
    G.step(g, STEP);
    assert.ok(Math.abs(g.bird.vy - (settings.physics.jumpVelocity + settings.physics.gravity * STEP)) < 1e-9);
  });

  test('düşüş hızı sınırlanır', () => {
    const g = G.createGame(settings);
    G.flap(g);
    G.step(g, STEP);
    for (let i = 0; i < 120; i++) G.step(g, STEP);
    assert.ok(g.bird.vy <= settings.physics.maxFallSpeed);
  });

  test('kare hızı değişse de oyun hızı aynı kalır', () => {
    const at60 = runWithFrames(1 / 60, 3, 7);
    const at30 = runWithFrames(1 / 30, 3, 7);
    const at144 = runWithFrames(1 / 144, 3, 7);
    for (const other of [at30, at144]) {
      assert.ok(Math.abs(other.distance - at60.distance) < 1e-6, 'yatay mesafe');
      assert.ok(Math.abs(other.bird.y - at60.bird.y) < 1e-6, 'karakter yüksekliği');
    }
  });

  test('tavana çarpmak öldürmez, karakter tavanda durur', () => {
    const g = G.createGame(settings);
    for (let i = 0; i < 120; i++) {
      G.flap(g);
      G.step(g, STEP);
      g.obstacles.length = 0; // engelleri kaldır, sadece tavanı dene
    }
    assert.equal(g.phase, 'playing');
    assert.equal(g.bird.y, settings.physics.hitRadius);
  });

  test('zemine çarpınca oyun biter', () => {
    const g = G.createGame(settings);
    G.flap(g);
    G.step(g, STEP);
    let i = 0;
    while (g.phase === 'playing' && i++ < 2000) {
      G.step(g, STEP);
      g.obstacles.length = 0;
    }
    assert.equal(g.phase, 'over');
    assert.equal(g.hit.cause, 'ground');
    assert.ok(g.events.some((e) => e.type === 'over'));
  });
});

describe('engeller', () => {
  test('ardışık boşluklar sınırlar içinde ve en fazla 220 px farklı', () => {
    const d = settings.difficulty;
    const rng = seeded(99);
    let last = null;
    for (let i = 0; i < 5000; i++) {
      const y = G.nextGapY(last, rng, d);
      assert.ok(y >= d.gapMarginTop - 1e-9 && y <= G.GROUND_TOP - d.gapMarginBottom + 1e-9, `y=${y}`);
      if (last != null) assert.ok(Math.abs(y - last) <= d.gapMaxDelta + 1e-9);
      last = y;
    }
  });

  test('hız ve boşluk zorluk kurallarına uyar', () => {
    const d = settings.difficulty;
    assert.equal(G.speedFor(0, d), 180);
    assert.equal(G.speedFor(4, d), 200);
    assert.equal(G.speedFor(100, d), 270);
    assert.equal(G.gapHeightFor(0, d), 260);
    assert.equal(G.gapHeightFor(4, d), 260);
    assert.equal(G.gapHeightFor(5, d), 255);
    assert.equal(G.gapHeightFor(1000, d), 200);
  });

  test('engeller arası mesafe 300 px', () => {
    const g = G.createGame(settings, { rng: seeded(3) });
    G.flap(g);
    G.simulate(g, 0.5, { onStep: (s) => s.bird.y > 500 && G.flap(s) });
    for (let i = 1; i < g.obstacles.length; i++) {
      assert.equal(g.obstacles[i].x - g.obstacles[i - 1].x, settings.difficulty.obstacleSpacing);
    }
  });

  test('sütun merkezini geçince +1 puan', () => {
    const g = G.createGame(settings, { rng: seeded(5) });
    G.flap(g);
    G.step(g, STEP);
    const o = g.obstacles[0];
    // Karakteri boşluğun ortasında tut.
    let i = 0;
    while (g.score === 0 && i++ < 5000) {
      g.bird.y = o.gapY;
      g.bird.vy = 0;
      G.step(g, STEP);
    }
    assert.equal(g.score, 1);
    assert.ok(o.x - g.distance <= g.bird.x);
    assert.equal(g.speed, 185);
  });
});

describe('çarpışma', () => {
  const o = { gapY: 500, gapH: 260 };
  const hw = settings.difficulty.columnHalfWidth;
  const r = settings.physics.hitRadius;

  test('boşluğun ortasında çarpışma yok', () => {
    assert.equal(G.obstacleHit(150, 500, r, 150, o, hw), null);
  });

  test('boşluk sınırına değmeden ölmez (affedici)', () => {
    const gapTop = o.gapY - o.gapH / 2;
    assert.equal(G.obstacleHit(150, gapTop + r + 0.01, r, 150, o, hw), null);
    assert.notEqual(G.obstacleHit(150, gapTop + r - 0.5, r, 150, o, hw), null);
  });

  test('sütunun yanından geçen daire değmez', () => {
    // Sütun dikdörtgeninin sol kenarından tam r uzakta: değmiyor.
    assert.equal(G.obstacleHit(150, 100, r, 150 + hw + r + 0.01, o, hw), null);
    assert.notEqual(G.obstacleHit(150, 100, r, 150 + hw + r - 0.5, o, hw), null);
  });

  test('köşeye çapraz yaklaşımda daire mesafesi kullanılır', () => {
    const gapBottom = o.gapY + o.gapH / 2;
    const cornerX = 150 - hw;
    // Köşeden 45° uzaklıkta, r'den biraz fazla: değmiyor.
    const d = (r + 0.5) / Math.SQRT2;
    assert.equal(G.obstacleHit(cornerX - d, gapBottom - d, r, 150, o, hw), null);
  });

  test('çarpınca karakter düşer, sonra oyun biter', () => {
    const g = G.createGame(settings, { rng: seeded(11) });
    G.flap(g);
    G.step(g, STEP);
    const o0 = g.obstacles[0];
    let i = 0;
    while (g.phase === 'playing' && i++ < 5000) {
      g.bird.y = o0.gapY - o0.gapH / 2; // üst sütunun içinde
      G.step(g, STEP);
    }
    assert.equal(g.phase, 'dying');
    assert.equal(g.hit.cause, 'column');
    assert.equal(G.birdFrame(g), 'hit');
    G.simulate(g, 3);
    assert.equal(g.phase, 'over');
    assert.ok(Math.abs(g.bird.y + settings.physics.hitRadius - G.GROUND_TOP) < 1e-9);
  });
});

describe('animasyon ve demo', () => {
  test('kanat kareleri 1→2→3→2, sonra 2', () => {
    const g = G.createGame(settings);
    const frames = [0.01, 0.07, 0.13, 0.19, 0.3].map((t) => {
      g.bird.flapT = t;
      return G.birdFrame(g);
    });
    assert.deepEqual(frames, ['1', '2', '3', '2', '2']);
  });

  test('otomatik pilot oyunu oynayabiliyor', () => {
    const g = G.createGame(settings, { rng: seeded(21) });
    G.simulate(g, 30, { onStep: (s) => G.autopilot(s) && G.flap(s) });
    assert.ok(g.score >= 10, `skor ${g.score}`);
  });

  test('mantıksal alan 540×960, zemin 90 px', () => {
    assert.equal(WORLD.width, 540);
    assert.equal(WORLD.height, 960);
    assert.equal(G.GROUND_TOP, 870);
  });
});
