// Oyuncu ve ödül kuralları — hepsi saf fonksiyon.
// Durumu değiştiren fonksiyonlar girdiyi değiştirmez, yeni bir durum döndürür.

import { SCHEMA_VERSION, TUNING, PRIZE_IDS } from './config.js';

// ---------------------------------------------------------------------------
// Durum

export function createEmptyState(now = Date.now()) {
  return {
    schema: SCHEMA_VERSION,
    createdAt: now,
    updatedAt: now,
    seq: 0,
    players: [],
    rounds: [],
    competition: { finished: false, finishedAt: null, frozen: null },
    testMode: false,
    overrides: {},
    stockAdjust: { consumed: { thermos: 0, mouse: 0, hat: 0, mousepad: 0 } },
  };
}

function clone(state) {
  return structuredClone(state);
}

// ---------------------------------------------------------------------------
// Takma ad ve sosyal hesap

export function cleanNick(raw) {
  return String(raw ?? '')
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Karşılaştırma anahtarı: Türkçe küçük harf ("AYŞE" = "ayşe", "IŞIK" = "ışık"). */
export function nickKey(raw) {
  return cleanNick(raw).toLocaleLowerCase('tr-TR');
}

const NICK_RE = /^[\p{L}\p{M}\p{N} ._-]+$/u;
const TR_SPECIFIC = /[şçğöüıİŞÇĞÖÜ]/;
const LEET = { 0: 'o', 1: 'i', 2: 'z', 3: 'e', 4: 'a', 5: 's', 6: 'g', 7: 't', 8: 'b', 9: 'g', '@': 'a', $: 's', '!': 'i' };

function foldChars(lower, keepDotless) {
  let out = '';
  // NFD: ş → s + çengel, ö → o + iki nokta ...; işaretler atılınca ASCII harf kalır. "ı" ayrışmaz.
  for (const ch of lower.normalize('NFD').replace(/[̀-ͯ]/g, '')) {
    if (LEET[ch]) out += LEET[ch];
    else if (ch === 'ı') out += keepDotless ? 'ı' : 'i';
    else out += ch;
  }
  return out;
}

/**
 * Takma adın filtrede karşılaştırılacak biçimleri.
 * - Türkçe küçük harf, "ı" korunur (Işık → ısık; masum adlar takılmasın).
 * - Türkçe harf hiç yoksa İngilizce küçük harf (SIKTIR → siktir).
 * - Uzun kelimeler için "ı" da "i" yapılır.
 */
function filterForms(nick) {
  const strict = foldChars(nick.toLocaleLowerCase('tr-TR'), true);
  const forms = [strict];
  if (!TR_SPECIFIC.test(nick)) forms.push(foldChars(nick.toLowerCase(), false));
  const loose = foldChars(nick.toLocaleLowerCase('tr-TR'), false);
  return { forms, loose };
}

const lettersOnly = (s) => s.replace(/[^a-zı]/g, '');
const squeeze = (s) => s.replace(/(.)\1+/g, '$1');

export function isProfane(nick, list) {
  const { forms, loose } = filterForms(cleanNick(nick));
  const contains = (list.contains || []).map((w) => w.toLowerCase());
  const exact = new Set((list.exact || []).map((w) => w.toLowerCase()));
  const check = (form, longOnly) => {
    const flat = lettersOnly(form);
    const flatSq = squeeze(flat);
    for (const w of contains) {
      if (longOnly && w.length < 6) continue;
      if (flat.includes(w) || flatSq.includes(squeeze(w))) return true;
    }
    if (!longOnly) {
      const tokens = form.split(/[^a-zı]+/).filter(Boolean);
      if (tokens.some((t) => exact.has(t) || exact.has(squeeze(t)))) return true;
      if (exact.has(flat)) return true;
    }
    return false;
  };
  return forms.some((f) => check(f, false)) || check(loose, true);
}

/** @returns {{ok: true, nick: string} | {ok: false, error: string}} */
export function validateNick(raw, { min = TUNING.nickMin, max = TUNING.nickMax, profanity = { contains: [], exact: [] } } = {}) {
  const nick = cleanNick(raw);
  const length = [...nick].length;
  if (length < min) return { ok: false, error: 'too_short' };
  if (length > max) return { ok: false, error: 'too_long' };
  if (!NICK_RE.test(nick) || !/[\p{L}\p{N}]/u.test(nick)) return { ok: false, error: 'invalid_chars' };
  if (isProfane(nick, profanity)) return { ok: false, error: 'profane' };
  return { ok: true, nick };
}

/** Instagram / X kullanıcı adı. Baştaki @ ve link kısmı atılır. required: boş olamaz. */
export function validateSocial(raw, { max = TUNING.socialMax, required = false } = {}) {
  let s = String(raw ?? '').trim();
  s = s.replace(/^https?:\/\/(www\.)?(instagram\.com|x\.com|twitter\.com)\//i, '').replace(/\/.*$/, '');
  s = s.replace(/^@+/, '');
  if (!s) return required ? { ok: false, error: 'social_required' } : { ok: true, social: '' };
  if (s.length > max) return { ok: false, error: 'social_too_long' };
  if (!/^[A-Za-z0-9._]+$/.test(s)) return { ok: false, error: 'social_invalid' };
  return { ok: true, social: s };
}

// ---------------------------------------------------------------------------
// Oyuncular

export function generateCode(existingCodes, rng = Math.random) {
  const used = new Set(existingCodes);
  if (used.size >= 9000) throw new Error('Kod kalmadı');
  for (let i = 0; i < 1000; i++) {
    const code = String(1000 + Math.floor(rng() * 9000));
    if (!used.has(code)) return code;
  }
  for (let n = 1000; n <= 9999; n++) if (!used.has(String(n))) return String(n);
  throw new Error('Kod kalmadı');
}

export function findPlayerByNick(state, nick) {
  const key = nickKey(nick);
  return state.players.find((p) => p.key === key) || null;
}

export function findPlayer(state, id) {
  return state.players.find((p) => p.id === id) || null;
}

/** Yeni oyuncu kaydı. Aynı takma ad varsa hata verir. */
export function registerPlayer(state, { nick, social = '' }, now = Date.now(), rng = Math.random) {
  const clean = cleanNick(nick);
  if (findPlayerByNick(state, clean)) throw new Error('taken');
  const next = clone(state);
  next.seq += 1;
  const player = {
    id: `p${now.toString(36)}${next.seq.toString(36)}`,
    nick: clean,
    key: nickKey(clean),
    social,
    code: generateCode(next.players.map((p) => p.code), rng),
    createdAt: now,
    playsUsed: 0,
    extraPlays: 0,
    bestScore: null,
    bestAt: null,
    bestSeq: null,
    prizes: {}, // { thermos?: { wonAt, score, deliveredAt }, mouse?: …, hat?: …, mousepad?: … }
    disqualified: false,
  };
  next.players.push(player);
  next.updatedAt = now;
  return { state: next, player };
}

export function remainingPlays(player, settings) {
  if (!player) return 0;
  return Math.max(0, settings.playsPerPlayer + (player.extraPlays || 0) - (player.playsUsed || 0));
}

export function grantExtraPlays(state, playerId, count = 1, now = Date.now()) {
  const next = clone(state);
  const p = findPlayer(next, playerId);
  if (!p) return state;
  p.extraPlays = (p.extraPlays || 0) + count;
  next.updatedAt = now;
  return next;
}

export function setDisqualified(state, playerId, value, now = Date.now()) {
  const next = clone(state);
  const p = findPlayer(next, playerId);
  if (!p) return state;
  p.disqualified = !!value;
  next.updatedAt = now;
  return next;
}

/** Oyuncuyu siler. Teslim edilmiş ödüller stoğa dönmez, teslim bekleyenler döner. */
export function deletePlayer(state, playerId, now = Date.now()) {
  const next = clone(state);
  const p = findPlayer(next, playerId);
  if (!p) return state;
  for (const [id, won] of Object.entries(p.prizes || {})) {
    if (won && won.deliveredAt) next.stockAdjust.consumed[id] = (next.stockAdjust.consumed[id] || 0) + 1;
  }
  next.players = next.players.filter((x) => x.id !== playerId);
  next.rounds = next.rounds.filter((r) => r.playerId !== playerId);
  if (next.competition.frozen) {
    next.competition.frozen = next.competition.frozen.filter((e) => e.playerId !== playerId);
    next.competition.frozen.forEach((e, i) => {
      e.rank = i + 1;
    });
  }
  next.updatedAt = now;
  return next;
}

/** Ödül teslimini işaretler; value=false teslimi geri alır. */
export function markDelivered(state, playerId, prizeId, value = true, now = Date.now()) {
  const p0 = findPlayer(state, playerId);
  if (!p0 || !p0.prizes || !p0.prizes[prizeId]) return state;
  const next = clone(state);
  const won = findPlayer(next, playerId).prizes[prizeId];
  won.deliveredAt = value ? now : null;
  next.updatedAt = now;
  return next;
}

// ---------------------------------------------------------------------------
// Ödüller (puan eşiği)

/** Ödül kademeleri, eşiği yüksekten düşüğe. */
export function prizeTiers(settings) {
  return PRIZE_IDS.map((id) => ({
    id,
    stock: settings.prizes[id],
    threshold: settings.prizes[`${id}Threshold`],
  })).sort((a, b) => b.threshold - a.threshold || PRIZE_IDS.indexOf(a.id) - PRIZE_IDS.indexOf(b.id));
}

/** Ödül stoğu sayılırken: diskalifiye oyuncunun teslim edilmemiş ödülü stoğa döner. */
function holdsPrize(p, id) {
  const won = p.prizes && p.prizes[id];
  if (!won) return false;
  return !p.disqualified || !!won.deliveredAt;
}

export function prizeStock(state, settings, id) {
  const total = settings.prizes[id];
  const awarded = state.players.filter((p) => holdsPrize(p, id)).length;
  const delivered = state.players.filter((p) => p.prizes && p.prizes[id] && p.prizes[id].deliveredAt).length;
  const consumed = (state.stockAdjust && state.stockAdjust.consumed && state.stockAdjust.consumed[id]) || 0;
  const used = awarded + consumed;
  const remaining = Math.max(0, total - used);
  return { id, total, threshold: settings.prizes[`${id}Threshold`], awarded, delivered, consumed, used, remaining, soldOut: remaining <= 0 };
}

export function allStock(state, settings) {
  return Object.fromEntries(PRIZE_IDS.map((id) => [id, prizeStock(state, settings, id)]));
}

function hasAnyPrize(p) {
  return PRIZE_IDS.some((id) => p.prizes && p.prizes[id]);
}

/**
 * Bu skorla kazanılacak ödül: eşiği geçilmiş, stokta olan, oyuncunun henüz almadığı
 * en değerli kademe. Tek turda tek ödül. allowStacking kapalıysa kişi başı tek ödül.
 */
export function pickPrize(state, player, score, settings) {
  if (!player || player.disqualified) return null;
  if (state.competition.finished) return null;
  if (!settings.prizes.allowStacking && hasAnyPrize(player)) return null;
  for (const tier of prizeTiers(settings)) {
    if (tier.stock <= 0 || score < tier.threshold) continue;
    if (player.prizes && player.prizes[tier.id]) continue;
    if (prizeStock(state, settings, tier.id).remaining > 0) return tier.id;
  }
  return null;
}

/**
 * Oyuncunun hâlâ kazanabileceği sonraki hedef: en iyi skorunun üstündeki ilk eşik
 * (yoksa açık kalan en düşük eşik). { id, threshold } ya da null.
 */
export function nextPrize(state, player, settings) {
  if (!player || player.disqualified || state.competition.finished) return null;
  if (!settings.prizes.allowStacking && hasAnyPrize(player)) return null;
  const open = prizeTiers(settings)
    .filter((t) => t.stock > 0 && !(player.prizes && player.prizes[t.id]) && prizeStock(state, settings, t.id).remaining > 0)
    .sort((a, b) => a.threshold - b.threshold);
  if (!open.length) return null;
  const best = player.bestScore ?? -1;
  const target = open.find((t) => t.threshold > best) || open[0];
  return { id: target.id, threshold: target.threshold };
}

/** Oyuncunun kazandığı ödüller, değerliden ucuza. */
export function playerPrizes(player) {
  if (!player || !player.prizes) return [];
  return PRIZE_IDS.filter((id) => player.prizes[id]).map((id) => ({ id, ...player.prizes[id] }));
}

/** Bütün kazananlar (yönetici listesi): kademe ve kazanma zamanına göre. */
export function prizeWinners(state) {
  const out = [];
  for (const p of state.players) {
    for (const won of playerPrizes(p)) {
      out.push({
        playerId: p.id,
        nick: p.nick,
        code: p.code,
        social: p.social,
        disqualified: p.disqualified,
        prize: won.id,
        score: won.score,
        wonAt: won.wonAt,
        delivered: !!won.deliveredAt,
        deliveredAt: won.deliveredAt || null,
      });
    }
  }
  return out.sort((a, b) => PRIZE_IDS.indexOf(a.prize) - PRIZE_IDS.indexOf(b.prize) || a.wonAt - b.wonAt);
}

/** Her kademe için: en iyi skoru eşiği geçen oyuncu sayısı (eşik ayarına yardımcı). */
export function thresholdStats(state, settings) {
  const ranked = rankPlayers(state.players);
  return prizeTiers(settings).map((t) => ({
    id: t.id,
    threshold: t.threshold,
    reached: ranked.filter((e) => e.bestScore >= t.threshold).length,
    players: ranked.length,
  }));
}

// ---------------------------------------------------------------------------
// Sıralama

/** Eşitlikte en iyi skora önce ulaşan üstte. */
export function compareEntries(a, b) {
  return b.bestScore - a.bestScore || a.bestAt - b.bestAt || a.bestSeq - b.bestSeq;
}

/** Canlı sıralama: en az bir tur oynamış, diskalifiye olmamış oyuncular; her oyuncu tek satır. */
export function rankPlayers(players) {
  return players
    .filter((p) => !p.disqualified && p.bestScore != null)
    .slice()
    .sort(compareEntries)
    .map((p, i) => ({
      rank: i + 1,
      playerId: p.id,
      nick: p.nick,
      code: p.code,
      social: p.social,
      bestScore: p.bestScore,
      bestAt: p.bestAt,
      bestSeq: p.bestSeq,
    }));
}

/** Yarışma bittiyse dondurulmuş tablo, değilse canlı tablo; her satırda kazanılan ödüllerle. */
export function leaderboard(state) {
  const base = state.competition.finished && state.competition.frozen ? state.competition.frozen : rankPlayers(state.players);
  return base.map((e) => {
    const won = playerPrizes(findPlayer(state, e.playerId)).map((w) => w.id);
    return { ...e, prizes: won, prize: won[0] || null };
  });
}

export function playerRank(state, playerId) {
  const list = state.competition.finished && state.competition.frozen ? state.competition.frozen : rankPlayers(state.players);
  const entry = list.find((e) => e.playerId === playerId);
  return { rank: entry ? entry.rank : null, total: list.length };
}

// ---------------------------------------------------------------------------
// Tur sonucu

/**
 * Biten bir turu kaydeder: hakkı düşürür, en iyi skoru günceller, eşik geçildiyse ödülü verir.
 * @returns {{state: object, result: object}}
 */
export function recordRound(state, playerId, score, settings, now = Date.now()) {
  const current = findPlayer(state, playerId);
  if (!current) return { state, result: { ok: false, error: 'no_player' } };
  if (state.competition.finished) return { state, result: { ok: false, error: 'finished' } };
  if (remainingPlays(current, settings) <= 0) return { state, result: { ok: false, error: 'no_plays' } };

  const next = clone(state);
  const p = findPlayer(next, playerId);
  next.seq += 1;
  p.playsUsed += 1;
  next.rounds.push({ playerId, score, at: now });

  const previousBest = p.bestScore;
  const newBest = previousBest == null || score > previousBest;
  if (newBest) {
    p.bestScore = score;
    p.bestAt = now;
    p.bestSeq = next.seq;
  }

  const prizeWon = pickPrize(next, p, score, settings);
  if (prizeWon) {
    p.prizes = { ...(p.prizes || {}), [prizeWon]: { wonAt: now, score, deliveredAt: null } };
  }
  next.updatedAt = now;

  const { rank, total } = playerRank(next, playerId);
  return {
    state: next,
    result: {
      ok: true,
      score,
      bestScore: p.bestScore,
      newBest: newBest && previousBest != null,
      firstRound: previousBest == null,
      rank,
      total,
      remaining: remainingPlays(p, settings),
      prizeWon,
      prizes: playerPrizes(p),
      next: nextPrize(next, p, settings),
    },
  };
}

// ---------------------------------------------------------------------------
// Yarışma

export function finishCompetition(state, now = Date.now()) {
  const next = clone(state);
  next.competition = {
    finished: true,
    finishedAt: now,
    frozen: rankPlayers(next.players),
  };
  next.updatedAt = now;
  return next;
}

export function reopenCompetition(state, now = Date.now()) {
  const next = clone(state);
  next.competition = { finished: false, finishedAt: null, frozen: null, lastFrozen: state.competition.frozen || null };
  next.updatedAt = now;
  return next;
}

/** Final ekranı: en yüksek skorlu ilk N oyuncu, kazandıkları ödüllerle. */
export function finalResults(state, limit = 8) {
  return leaderboard(state).slice(0, limit);
}
