// Ödül eşiği simülasyonu: insan gibi hata yapan sanal oyuncularla skor dağılımı.
// Oyunun kendi fizik kodunu (src/game.js) kullanır. Bir dakika kadar sürer.
//
// Kullanım (proje klasöründe):
//   node tools/esik-simulasyonu.mjs                         Normal ayarlarla eşik önerisi
//   node tools/esik-simulasyonu.mjs zor                     Bir zorluk seviyesiyle (kolay | normal | zor)
//   node tools/esik-simulasyonu.mjs '{"difficulty.speedMax":300}'   Elle ayar farklarıyla
//   OYUNCU=500 node tools/esik-simulasyonu.mjs              Beklenen oyuncu sayısını değiştir (varsayılan 300)
//   node tools/esik-simulasyonu.mjs normal stok             Mevcut eşiklerde stok kaç oyuncuya yeter?
//
// Ayrıntılar: docs/PLAN.md, varsayım 22.
import { buildSettings, TUNING, DIFFICULTY_PRESETS, PRIZE_IDS, TEXTS } from '../src/config.js';
import * as G from '../src/game.js';

const arg = process.argv[2] || 'normal';
const preset = DIFFICULTY_PRESETS.find((p) => p.id === arg);
const overrides = preset ? preset.values : JSON.parse(arg);
const mode = process.argv[3] || 'targets';
const expectedPlayers = Number(process.env.OYUNCU || 300);

const settings = buildSettings(overrides);
const H = 1 / TUNING.physicsHz;

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function gauss(rng) {
  const u = Math.max(1e-12, rng());
  const v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/**
 * Bir tur. Kusursuz pilotun "şimdi zıpla" kararını insan gecikmeli ve gürültülü uygular:
 * gecikme = max(0, N(0.6·sigma, sigma)); her zıplamada hedef yüksekliğe N(0, 220·sigma) px algı hatası.
 */
function playRound(sigma, seed, maxT = 400) {
  const rng = mulberry(seed);
  const game = G.createGame(settings, { rng });
  let scheduled = -1;
  let lastFlap = -1;
  let t = 0;
  let aim = 0;
  const aimPx = sigma * 220;
  while (game.phase !== 'over' && t < maxT) {
    t += H;
    if (game.phase === 'ready') {
      if (t > 0.3) G.flap(game);
    } else if (game.phase === 'playing') {
      const realY = game.bird.y;
      game.bird.y = realY - aim;
      const want = G.autopilot(game);
      game.bird.y = realY;
      if (want && scheduled < 0 && t - lastFlap > 0.12) {
        scheduled = t + Math.max(0, sigma * 0.6 + gauss(rng) * sigma);
      }
      if (scheduled >= 0 && t >= scheduled) {
        G.flap(game);
        lastFlap = t;
        scheduled = -1;
        aim = gauss(rng) * aimPx;
      }
    }
    G.step(game, H);
  }
  return game.score;
}

/** Ziyaretçi kitlesi: beceri (sigma) log-normal; her biri 3 tur, sonraki turlarda %8 öğrenme. */
function population(n, medianSigma, spread, seed) {
  const rng = mulberry(seed);
  const best = [];
  const first = [];
  for (let i = 0; i < n; i++) {
    const sigma = medianSigma * Math.exp(gauss(rng) * spread);
    let b = 0;
    for (let k = 0; k < settings.playsPerPlayer; k++) {
      const s = playRound(sigma * Math.pow(0.92, k), Math.floor(rng() * 2 ** 31));
      if (k === 0) first.push(s);
      b = Math.max(b, s);
    }
    best.push(b);
  }
  return { best, first };
}

const q = (arr, p) => {
  const s = arr.slice().sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(p * s.length))];
};
const share = (arr, n) => arr.filter((x) => x >= n).length / arr.length;

/** Stoğu olan ödüller, en çok stoklu (en kolay) olandan başlayarak. */
function prizeList() {
  return PRIZE_IDS.map((id) => ({
    id,
    name: TEXTS.prizeNames[id].toLocaleLowerCase('tr-TR'),
    stock: settings.prizes[id],
    threshold: settings.prizes[`${id}Threshold`],
  })).filter((x) => x.stock > 0).reverse();
}

if (mode === 'sigma') {
  for (const sigma of [0.03, 0.05, 0.07, 0.09, 0.11, 0.14]) {
    const scores = Array.from({ length: 300 }, (_, i) => playRound(sigma, 1000 + i));
    console.log(`sigma ${sigma}: medyan ${q(scores, 0.5)}, p90 ${q(scores, 0.9)}, p99 ${q(scores, 0.99)}`);
  }
} else if (mode === 'pop') {
  const { best, first } = population(2500, Number(process.argv[5] || 0.08), Number(process.argv[6] || 0.4), 42);
  console.log(`ilk tur medyan ${q(first, 0.5)}, en iyi-3 medyan ${q(best, 0.5)}`);
  for (const n of [5, 10, 15, 20, 25, 30, 40, 50, 60, 80, 100, 120]) {
    console.log(`>= ${String(n).padStart(3)}: %${(share(best, n) * 100).toFixed(1)}`);
  }
} else if (mode === 'stok') {
  // Mevcut eşiklerde: oyuncuların yüzde kaçı (en iyi 3 turu) eşiği geçer, stok kaçıncı oyuncuda biter?
  const tiers = prizeList().map(({ name, threshold, stock }) => [name, threshold, stock]);
  console.log(`${preset ? preset.label : 'Özel ayarlar'} · eşikler: ${tiers.map(([n, t]) => `${n} ${t}`).join(', ')}`);
  for (const [m, sp] of [[0.075, 0.35], [0.08, 0.4], [0.085, 0.45], [0.09, 0.35]]) {
    const { best, first } = population(2000, m, sp, 7);
    const parts = tiers.map(([name, t, stock]) => {
      const sh = share(best, t);
      const lasts = sh > 0 ? Math.round(stock / sh) : Infinity;
      return `${name} %${(sh * 100).toFixed(1)} (stok ~${Number.isFinite(lasts) ? lasts : '∞'}. oyuncuda biter)`;
    });
    console.log(`kitle σ=${m}, yayılım ${sp} (ilk tur medyan ${q(first, 0.5)}) → ${parts.join(' · ')}`);
  }
} else if (mode === 'targets') {
  // Stoklar beklenen oyuncu sayısına bölünür: 50 mousepad / 300 oyuncu ≈ %16,7 ...
  const list = prizeList();
  const targets = list.map(({ name, stock }) => [name, Math.min(1, stock / expectedPlayers)]);
  console.log(`${preset ? preset.label : 'Özel ayarlar'} · ${expectedPlayers} oyuncu · stok: ${list.map(({ name, stock }) => `${name} ${stock}`).join(', ')}`);
  for (const [m, s] of [[0.075, 0.35], [0.08, 0.4], [0.085, 0.45], [0.09, 0.35]]) {
    const { best, first } = population(2000, m, s, 7);
    const th = targets.map(([name, sh]) => `${name} ${q(best, 1 - sh)}`).join(', ');
    console.log(`kitle σ=${m}, yayılım ${s} (ilk tur medyan skoru ${q(first, 0.5)}) → önerilen eşikler: ${th}`);
  }
}
