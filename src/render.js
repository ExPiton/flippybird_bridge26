// Canvas 2D çizimi. SVG'ler bir kez yüklenir, ekran ölçeğine göre offscreen canvas'a
// rasterize edilir. Bir görsel yüklenemezse yerine düz renkli bir kutu çizilir.

import { WORLD, TUNING } from './config.js';
import { GROUND_TOP, birdFrame } from './game.js';
import { shakeOffset, particleAlpha } from './effects.js';

export const ASSETS = {
  p1: 'assets/player-1.svg',
  p2: 'assets/player-2.svg',
  p3: 'assets/player-3.svg',
  hit: 'assets/player-hit.svg',
  column: 'assets/block-column.svg',
  cap: 'assets/block-cap.svg',
  bg: 'assets/bg-tile.svg',
};

// SVG ölçüleri (viewBox) ve çizim çapası (küp merkezi).
const PLAYER = { w: 162, h: 124, ax: 112, ay: 74 };
const CUBE = { w: 79.67, h: 92, ax: 39.84, ay: 46 };
const BG = { w: 58.89, h: 102 };

const COLORS = {
  navy: '#0E2244',
  navyDark: '#0A1834',
  bordo: '#9E141F',
  column: '#1D3A6E',
  cap: '#9E141F',
};

/** Görselleri yükler; hiçbir zaman reddetmez. */
export function loadImages(map, timeoutMs = 10000) {
  const entries = Object.entries(map).map(
    ([key, src]) =>
      new Promise((resolve) => {
        const img = new Image();
        let done = false;
        const finish = (ok) => {
          if (done) return;
          done = true;
          resolve([key, { img, ok }]);
        };
        img.onload = () => finish(img.naturalWidth > 0 || img.width > 0);
        img.onerror = () => finish(false);
        setTimeout(() => finish(false), timeoutMs);
        img.decoding = 'async';
        img.src = src;
      }),
  );
  return Promise.all(entries).then((list) => Object.fromEntries(list));
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

/** SVG'yi verilen ölçekte rasterize eder; olmazsa fallback() ile düz kutu çizer. */
function rasterize(asset, w, h, scale, fallback) {
  const c = makeCanvas(w * scale, h * scale);
  const g = c.getContext('2d');
  let ok = false;
  if (asset && asset.ok) {
    try {
      g.drawImage(asset.img, 0, 0, w * scale, h * scale);
      ok = true;
    } catch {
      ok = false;
    }
  }
  if (!ok) {
    g.setTransform(scale, 0, 0, scale, 0, 0);
    fallback(g);
  }
  return c;
}

function cubeFallback(color) {
  return (g) => {
    g.fillStyle = color;
    g.fillRect(0, CUBE.ay - 46, CUBE.w, 92);
  };
}

function playerFallback(color) {
  return (g) => {
    g.fillStyle = color;
    g.fillRect(PLAYER.ax - 28, PLAYER.ay - 30, 56, 60);
  };
}

const lerp = (a, b, t) => a + (b - a) * t;

export function createRenderer(canvas, assets) {
  const ctx = canvas.getContext('2d', { alpha: false });
  let scale = 1; // cihaz pikseli / mantıksal piksel
  let sprites = null;
  let bgPattern = null;
  let bgTileW = 1;

  function buildSprites() {
    const ps = scale * TUNING.playerScale * 1.25; // döndürmede netlik için biraz fazla çözünürlük
    sprites = {
      player: {
        1: rasterize(assets.p1, PLAYER.w, PLAYER.h, ps, playerFallback(COLORS.bordo)),
        2: rasterize(assets.p2, PLAYER.w, PLAYER.h, ps, playerFallback(COLORS.bordo)),
        3: rasterize(assets.p3, PLAYER.w, PLAYER.h, ps, playerFallback(COLORS.bordo)),
        hit: rasterize(assets.hit, PLAYER.w, PLAYER.h, ps, playerFallback('#6F070F')),
      },
      column: rasterize(assets.column, CUBE.w, CUBE.h, scale, cubeFallback(COLORS.column)),
      cap: rasterize(assets.cap, CUBE.w, CUBE.h, scale, cubeFallback(COLORS.cap)),
    };
    // Arka plan karosu: tam sayı piksele yuvarlanır ki desen dikişsiz tekrar etsin.
    const tw = Math.max(1, Math.round(BG.w * scale));
    const th = Math.max(1, Math.round(BG.h * scale));
    const tile = makeCanvas(tw, th);
    const tg = tile.getContext('2d');
    tg.fillStyle = COLORS.navy;
    tg.fillRect(0, 0, tw, th);
    if (assets.bg && assets.bg.ok) {
      try {
        tg.drawImage(assets.bg.img, 0, 0, tw, th);
      } catch {
        /* düz zemin kalır */
      }
    }
    bgTileW = tw;
    bgPattern = ctx.createPattern(tile, 'repeat');
  }

  function resize(cssWidth, cssHeight, dpr) {
    const w = Math.max(1, Math.round(cssWidth * dpr));
    const h = Math.max(1, Math.round(cssHeight * dpr));
    canvas.width = w;
    canvas.height = h;
    canvas.style.width = `${cssWidth}px`;
    canvas.style.height = `${cssHeight}px`;
    scale = w / WORLD.width;
    buildSprites();
  }

  function drawCube(sprite, x, y) {
    ctx.drawImage(sprite, x - CUBE.ax, y - CUBE.ay, CUBE.w, CUBE.h);
  }

  function drawColumns(game, dist) {
    const step = TUNING.cubeStep;
    const cap = TUNING.capOffset;
    for (const o of game.obstacles) {
      const sx = o.x - dist;
      if (sx < -CUBE.w || sx > WORLD.width + CUBE.w) continue;
      const gapTop = o.gapY - o.gapH / 2;
      const gapBottom = o.gapY + o.gapH / 2;

      // Üstten sarkan sütun: en alttaki küp bordo; aşağıdan yukarıya çizilir.
      let cy = gapTop - cap;
      drawCube(sprites.cap, sx, cy);
      for (cy -= step; cy > -CUBE.ay; cy -= step) drawCube(sprites.column, sx, cy);

      // Yerden yükselen sütun: zeminin altından başlayıp yukarıya, en üstte bordo küp.
      const capY = gapBottom + cap;
      let n = 0;
      while (capY + (n + 1) * step < GROUND_TOP + CUBE.ay) n++;
      for (let i = n; i >= 1; i--) drawCube(sprites.column, sx, capY + i * step);
      drawCube(sprites.cap, sx, capY);
    }
  }

  function drawGround(dist) {
    ctx.fillStyle = COLORS.navyDark;
    ctx.fillRect(-20, GROUND_TOP, WORLD.width + 40, WORLD.height - GROUND_TOP + 20);
    // Kaydığı belli olsun diye çok soluk küp üst yüzleri.
    const period = 46;
    const off = dist % period;
    ctx.beginPath();
    for (let x = -period - off; x < WORLD.width + period; x += period) {
      const y = GROUND_TOP + 34;
      ctx.moveTo(x, y - 9);
      ctx.lineTo(x + 16, y);
      ctx.lineTo(x, y + 9);
      ctx.lineTo(x - 16, y);
      ctx.closePath();
    }
    ctx.strokeStyle = 'rgba(175, 192, 221, 0.07)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = COLORS.bordo;
    ctx.fillRect(-20, GROUND_TOP, WORLD.width + 40, 4);
  }

  function drawBird(game, alpha) {
    const b = game.bird;
    const y = lerp(b.prevY, b.y, alpha);
    const angle = lerp(b.prevAngle, b.angle, alpha);
    const spr = sprites.player[birdFrame(game)];
    const s = TUNING.playerScale;
    ctx.save();
    ctx.translate(b.x, y);
    ctx.rotate((angle * Math.PI) / 180);
    ctx.drawImage(spr, -PLAYER.ax * s, -PLAYER.ay * s, PLAYER.w * s, PLAYER.h * s);
    ctx.restore();
  }

  function drawParticles(fx) {
    for (const p of fx.particles) {
      ctx.save();
      ctx.globalAlpha = particleAlpha(p);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.scale(p.size, p.size);
      drawCube(p.kind === 'cap' ? sprites.cap : sprites.column, 0, 0);
      ctx.restore();
    }
  }

  function drawDebug(game) {
    const d = game.settings.difficulty;
    const b = game.bird;
    ctx.save();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(0,255,140,0.9)';
    ctx.beginPath();
    ctx.arc(b.x, b.y, game.settings.physics.hitRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,220,0,0.9)';
    for (const o of game.obstacles) {
      const sx = o.x - game.distance;
      const top = o.gapY - o.gapH / 2;
      const bottom = o.gapY + o.gapH / 2;
      ctx.strokeRect(sx - d.columnHalfWidth, -10, d.columnHalfWidth * 2, top + 10);
      ctx.strokeRect(sx - d.columnHalfWidth, bottom, d.columnHalfWidth * 2, GROUND_TOP - bottom);
    }
    ctx.restore();
  }

  /**
   * Bir kareyi çizer.
   * @param {object} game createGame() durumu
   * @param {number} alpha iki fizik adımı arasındaki konum (0..1)
   * @param {object} fx effects durumu
   */
  function draw(game, alpha, fx, { debug = false } = {}) {
    const dist = lerp(game.prevDistance, game.distance, alpha);
    const shake = fx ? shakeOffset(fx) : { x: 0, y: 0 };

    // Arka plan (cihaz pikseli uzayında, 0.3x hızla kayan desen)
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = COLORS.navy;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (bgPattern) {
      const off = (dist * TUNING.bgParallax * scale) % bgTileW;
      bgPattern.setTransform(new DOMMatrix([1, 0, 0, 1, -off + shake.x * scale, shake.y * scale]));
      ctx.fillStyle = bgPattern;
      ctx.fillRect(0, 0, canvas.width, Math.ceil(GROUND_TOP * scale) + 2);
    }

    ctx.setTransform(scale, 0, 0, scale, shake.x * scale, shake.y * scale);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    drawColumns(game, dist);
    drawGround(dist);
    drawBird(game, alpha);
    if (fx) drawParticles(fx);
    if (debug) drawDebug(game);
  }

  /** Ödül ekranındaki küp yağmuru (ayrı bir canvas üzerine). */
  function drawRain(rainCtx, rain, dpr) {
    const c = rainCtx.canvas;
    rainCtx.setTransform(1, 0, 0, 1, 0, 0);
    rainCtx.clearRect(0, 0, c.width, c.height);
    if (!sprites) return;
    rainCtx.imageSmoothingQuality = 'high';
    for (const d of rain.drops) {
      const spr = d.kind === 'cap' ? sprites.cap : sprites.column;
      const w = d.size;
      const h = (w * CUBE.h) / CUBE.w;
      rainCtx.setTransform(dpr, 0, 0, dpr, (d.x + Math.sin(d.sway) * w * 0.4) * dpr, d.y * dpr);
      rainCtx.rotate(d.rot);
      rainCtx.drawImage(spr, -w / 2, -h / 2, w, h);
    }
  }

  return { resize, draw, drawRain };
}
