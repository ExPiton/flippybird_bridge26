// Görsel efektlerin verisi: çarpma parçacıkları, ekran sarsıntısı, ödül ekranındaki küp yağmuru.
// DOM'a dokunmaz; çizimi render.js yapar.

const GRAVITY = 1500;

export function createEffects() {
  return { particles: [], shakeTime: 0, shakeDuration: 0, shakeAmp: 0 };
}

/** Çarpma noktasından küçük küpler saçar. */
export function burst(fx, x, y, count, rng = Math.random) {
  for (let i = 0; i < count; i++) {
    const angle = -Math.PI / 2 + (rng() - 0.5) * Math.PI * 1.25;
    const speed = 140 + rng() * 240;
    const life = 0.7 + rng() * 0.45;
    fx.particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed - 30,
      vy: Math.sin(angle) * speed,
      life,
      maxLife: life,
      size: 0.15 + rng() * 0.13,
      kind: rng() < 0.7 ? 'cap' : 'column',
      rot: (rng() - 0.5) * 0.8,
      vrot: (rng() - 0.5) * 7,
    });
  }
}

export function shake(fx, seconds, amplitude) {
  fx.shakeTime = seconds;
  fx.shakeDuration = seconds;
  fx.shakeAmp = amplitude;
}

export function updateEffects(fx, dt, floorY = Infinity) {
  if (fx.shakeTime > 0) fx.shakeTime = Math.max(0, fx.shakeTime - dt);
  for (const p of fx.particles) {
    p.life -= dt;
    p.vy += GRAVITY * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rot += p.vrot * dt;
    if (p.y > floorY) {
      p.y = floorY;
      p.vy *= -0.35;
      p.vx *= 0.6;
      p.vrot *= 0.5;
    }
  }
  fx.particles = fx.particles.filter((p) => p.life > 0);
}

export function shakeOffset(fx, rng = Math.random) {
  if (fx.shakeTime <= 0 || fx.shakeDuration <= 0) return { x: 0, y: 0 };
  const k = fx.shakeTime / fx.shakeDuration;
  const a = fx.shakeAmp * k;
  return { x: (rng() * 2 - 1) * a, y: (rng() * 2 - 1) * a };
}

export function particleAlpha(p) {
  const t = p.life / p.maxLife;
  return t > 0.4 ? 1 : t / 0.4;
}

// ---- Küp yağmuru (ödül ekranı) ----

export function createRain() {
  return { drops: [], time: 0, spawnAcc: 0 };
}

/** width/height: CSS piksel; size: tek küpün genişliği (CSS px). */
export function updateRain(rain, dt, width, height, rng = Math.random) {
  rain.time += dt;
  // İlk 2.5 sn yoğun, sonra seyrek ama sürekli.
  const rate = rain.time < 2.5 ? 38 : 9;
  rain.spawnAcc += rate * dt;
  const base = Math.max(14, Math.min(width, height) * 0.035);
  while (rain.spawnAcc >= 1) {
    rain.spawnAcc -= 1;
    const r = rng();
    rain.drops.push({
      x: rng() * width,
      y: -base * 2,
      vy: height * (0.22 + rng() * 0.3),
      size: base * (0.6 + rng() * 0.9),
      sway: rng() * Math.PI * 2,
      swaySpeed: 1.5 + rng() * 2,
      kind: r < 0.55 ? 'cap' : 'column',
      rot: (rng() - 0.5) * 0.6,
      vrot: (rng() - 0.5) * 1.6,
    });
  }
  for (const d of rain.drops) {
    d.y += d.vy * dt;
    d.sway += d.swaySpeed * dt;
    d.rot += d.vrot * dt;
  }
  rain.drops = rain.drops.filter((d) => d.y < height + d.size * 2);
}
