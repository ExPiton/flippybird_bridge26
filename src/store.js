// localStorage kaydı, otomatik yedek, JSON/CSV dışa ve içe aktarma.
// Her değişiklik hemen kaydedilir.

import { STORAGE_KEY, BACKUP_KEY, SCHEMA_VERSION, PRIZE_IDS } from './config.js';
import { createEmptyState, leaderboard, remainingPlays, playerPrizes } from './prizes.js';

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

/** Şema 1 (sıralama ödülü + tek mousepad) → şema 2 (eşik ödülleri). */
function migratePlayerV1(p) {
  const prizes = isObj(p.prizes) ? { ...p.prizes } : {};
  if (isObj(p.mousepad) && !prizes.mousepad) {
    const m = p.mousepad;
    prizes.mousepad = {
      wonAt: m.wonAt ?? null,
      score: m.score ?? null,
      deliveredAt: m.status === 'delivered' ? m.deliveredAt || m.wonAt || Date.now() : null,
    };
  }
  const { mousepad, rankPrizeDelivered, rankPrizeDeliveredAt, ...rest } = p;
  return { ...rest, prizes };
}

/** Eksik alanları tamamlar, eski şemaları taşır, doğrular. Geçersizse hata fırlatır. */
export function migrateState(raw) {
  if (!isObj(raw)) throw new Error('Veri bir nesne değil');
  if (typeof raw.schema !== 'number') throw new Error('Şema sürümü yok');
  if (raw.schema > SCHEMA_VERSION) throw new Error(`Bilinmeyen şema sürümü: ${raw.schema}`);
  if (!Array.isArray(raw.players)) throw new Error('Oyuncu listesi yok');
  const base = createEmptyState(raw.createdAt || Date.now());
  const state = { ...base, ...raw };
  state.schema = SCHEMA_VERSION;
  state.rounds = Array.isArray(raw.rounds) ? raw.rounds : [];
  state.competition = isObj(raw.competition) ? { ...base.competition, ...raw.competition } : base.competition;
  state.overrides = isObj(raw.overrides) ? raw.overrides : {};
  const adj = isObj(raw.stockAdjust) ? raw.stockAdjust : {};
  const consumed = { ...base.stockAdjust.consumed, ...(isObj(adj.consumed) ? adj.consumed : {}) };
  if (Number.isFinite(adj.mousepadConsumed)) consumed.mousepad += adj.mousepadConsumed;
  state.stockAdjust = { consumed };
  state.testMode = !!raw.testMode;
  state.seq = Number.isFinite(raw.seq) ? raw.seq : 0;
  state.players = raw.players.map((p) => {
    if (!isObj(p) || typeof p.id !== 'string' || typeof p.nick !== 'string') throw new Error('Bozuk oyuncu kaydı');
    const filled = {
      social: '',
      playsUsed: 0,
      extraPlays: 0,
      bestScore: null,
      bestAt: null,
      bestSeq: null,
      disqualified: false,
      ...p,
      key: p.key || p.nick.toLocaleLowerCase('tr-TR'),
    };
    const moved = migratePlayerV1(filled);
    for (const id of Object.keys(moved.prizes)) if (!PRIZE_IDS.includes(id) || !isObj(moved.prizes[id])) delete moved.prizes[id];
    return moved;
  });
  return state;
}

/** Yedek dosyasının biçimi. */
export function exportJSON(state, now = Date.now()) {
  return JSON.stringify({ app: 'ucan-blok', schema: SCHEMA_VERSION, exportedAt: new Date(now).toISOString(), state }, null, 2);
}

/** JSON yedeği okur (dışa aktarılmış dosya ya da çıplak durum). */
export function parseImport(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('Dosya geçerli bir JSON değil');
  }
  const raw = isObj(data) && isObj(data.state) ? data.state : data;
  return migrateState(raw);
}

// ---------------------------------------------------------------------------
// CSV (Excel için UTF-8 BOM, noktalı virgül ayırıcı)

function csvCell(value) {
  let s = value == null ? '' : String(value);
  // Formül enjeksiyonuna karşı: = + - @ ile başlayan metinleri kaçışla.
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+([.,]\d+)?$/.test(s)) s = `'${s}`;
  if (/[";\r\n]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
  return s;
}

function fmtDate(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

const PRIZE_NAME = { thermos: 'Termos', mouse: 'Mouse', hat: 'Şapka', mousepad: 'Mousepad' };

export function toCSV(state, settings) {
  const board = leaderboard(state);
  const rankOf = new Map(board.map((e) => [e.playerId, e.rank]));

  const header = [
    'Sıra', 'Takma ad', 'Sosyal hesap', 'Ödül kodu', 'En iyi skor', 'En iyi skor zamanı',
    'Oynanan tur', 'Kalan hak', 'Ek hak',
    ...PRIZE_IDS.flatMap((id) => [PRIZE_NAME[id], `${PRIZE_NAME[id]} skoru`, `${PRIZE_NAME[id]} kazanma zamanı`, `${PRIZE_NAME[id]} teslim zamanı`]),
    'Diskalifiye', 'Kayıt zamanı',
  ];
  const players = state.players.slice().sort((a, b) => {
    const ra = rankOf.get(a.id) ?? Infinity;
    const rb = rankOf.get(b.id) ?? Infinity;
    return ra - rb || a.createdAt - b.createdAt;
  });
  const rows = players.map((p) => {
    const won = Object.fromEntries(playerPrizes(p).map((w) => [w.id, w]));
    const prizeCols = PRIZE_IDS.flatMap((id) => {
      const w = won[id];
      if (!w) return ['Hayır', '', '', ''];
      return [w.deliveredAt ? 'Teslim edildi' : 'Teslim bekliyor', w.score ?? '', fmtDate(w.wonAt), fmtDate(w.deliveredAt)];
    });
    return [
      rankOf.get(p.id) ?? '',
      p.nick,
      p.social ? `@${p.social}` : '',
      p.code,
      p.bestScore ?? '',
      fmtDate(p.bestAt),
      p.playsUsed,
      remainingPlays(p, settings),
      p.extraPlays || 0,
      ...prizeCols,
      p.disqualified ? 'Evet' : 'Hayır',
      fmtDate(p.createdAt),
    ];
  });
  const lines = [header, ...rows].map((row) => row.map(csvCell).join(';'));
  return `﻿${lines.join('\r\n')}\r\n`;
}

// ---------------------------------------------------------------------------
// Kalıcı depo

/**
 * @param {{storage?: Storage, now?: () => number, onError?: (err: Error) => void}} [opts]
 */
export function createStore({ storage = globalThis.localStorage, now = () => Date.now(), onError = () => {} } = {}) {
  let state = null;
  let loadedFrom = 'new';
  let lastError = null;
  const listeners = new Set();

  function persist() {
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(state));
      lastError = null;
      return true;
    } catch (err) {
      lastError = err;
      onError(err);
      return false;
    }
  }

  function readBackup() {
    try {
      const text = storage.getItem(BACKUP_KEY);
      if (!text) return null;
      const data = JSON.parse(text);
      return { savedAt: data.savedAt || null, state: migrateState(data.state) };
    } catch {
      return null;
    }
  }

  function load() {
    let text = null;
    try {
      text = storage.getItem(STORAGE_KEY);
    } catch (err) {
      onError(err);
    }
    if (text) {
      try {
        state = migrateState(JSON.parse(text));
        loadedFrom = 'main';
        return state;
      } catch (err) {
        onError(err);
      }
    }
    const backup = readBackup();
    if (backup) {
      state = backup.state;
      loadedFrom = text ? 'backup-after-error' : 'backup';
      persist();
      return state;
    }
    state = createEmptyState(now());
    loadedFrom = 'new';
    persist();
    return state;
  }

  function emit() {
    for (const fn of listeners) fn(state);
  }

  /** Yeni durumu yazar ve hemen kaydeder. */
  function commit(next) {
    if (!next || next === state) return state;
    state = next;
    state.updatedAt = now();
    persist();
    emit();
    return state;
  }

  /** Taslak üzerinde değişiklik yapıp kaydeder. */
  function update(mutator) {
    const draft = structuredClone(state);
    mutator(draft);
    return commit(draft);
  }

  function backup() {
    try {
      storage.setItem(BACKUP_KEY, JSON.stringify({ savedAt: now(), state }));
      return true;
    } catch (err) {
      onError(err);
      return false;
    }
  }

  function restoreBackup() {
    const b = readBackup();
    if (!b) return false;
    commit(b.state);
    return true;
  }

  function replace(next) {
    commit(migrateState(structuredClone(next)));
  }

  /** Her şeyi siler (ana kayıt ve yedek). */
  function reset() {
    try {
      storage.removeItem(BACKUP_KEY);
    } catch (err) {
      onError(err);
    }
    state = createEmptyState(now());
    persist();
    emit();
  }

  function usageBytes() {
    try {
      return (storage.getItem(STORAGE_KEY) || '').length * 2 + (storage.getItem(BACKUP_KEY) || '').length * 2;
    } catch {
      return 0;
    }
  }

  return {
    load,
    get state() {
      return state;
    },
    get loadedFrom() {
      return loadedFrom;
    },
    get lastError() {
      return lastError;
    },
    commit,
    update,
    backup,
    readBackup,
    restoreBackup,
    replace,
    reset,
    usageBytes,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}
