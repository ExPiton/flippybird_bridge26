import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { STORAGE_KEY, BACKUP_KEY, SCHEMA_VERSION, buildSettings } from '../src/config.js';
import * as P from '../src/prizes.js';
import { createStore, exportJSON, parseImport, toCSV, migrateState } from '../src/store.js';

class MemoryStorage {
  constructor() {
    this.map = new Map();
  }
  getItem(k) {
    return this.map.has(k) ? this.map.get(k) : null;
  }
  setItem(k, v) {
    this.map.set(k, String(v));
  }
  removeItem(k) {
    this.map.delete(k);
  }
}

const settings = buildSettings({});

function sampleState() {
  let s = P.createEmptyState(1_800_000_000_000);
  const a = P.registerPlayer(s, { nick: 'Ayşe Işık', social: 'ayse' }, 1_800_000_000_001);
  s = a.state;
  const b = P.registerPlayer(s, { nick: '=HACK()' }, 1_800_000_000_002);
  s = b.state;
  s = P.recordRound(s, a.player.id, 35, settings, 1_800_000_000_010).state;
  s = P.recordRound(s, b.player.id, 3, settings, 1_800_000_000_011).state;
  return s;
}

describe('kalıcı kayıt', () => {
  test('her değişiklik hemen localStorage’a yazılır ve yenilemede geri gelir', () => {
    const storage = new MemoryStorage();
    const store = createStore({ storage });
    store.load();
    store.commit(sampleState());
    const raw = JSON.parse(storage.getItem(STORAGE_KEY));
    assert.equal(raw.schema, SCHEMA_VERSION);
    assert.equal(raw.players.length, 2);

    const again = createStore({ storage });
    again.load();
    assert.equal(again.loadedFrom, 'main');
    assert.deepEqual(again.state.players.map((p) => p.nick), ['Ayşe Işık', '=HACK()']);
  });

  test('ana kayıt bozulursa otomatik yedekten açılır', () => {
    const storage = new MemoryStorage();
    const store = createStore({ storage });
    store.load();
    store.commit(sampleState());
    store.backup();
    storage.setItem(STORAGE_KEY, '{bozuk json');
    const again = createStore({ storage, onError: () => {} });
    again.load();
    assert.equal(again.loadedFrom, 'backup-after-error');
    assert.equal(again.state.players.length, 2);
  });

  test('sıfırlama ana kaydı ve yedeği siler', () => {
    const storage = new MemoryStorage();
    const store = createStore({ storage });
    store.load();
    store.commit(sampleState());
    store.backup();
    store.reset();
    assert.equal(store.state.players.length, 0);
    assert.equal(storage.getItem(BACKUP_KEY), null);
    assert.equal(JSON.parse(storage.getItem(STORAGE_KEY)).players.length, 0);
  });

  test('kayıt hatası oyunu çökertmez', () => {
    const storage = new MemoryStorage();
    const errors = [];
    const store = createStore({ storage, onError: (e) => errors.push(e) });
    store.load();
    storage.setItem = () => {
      throw new Error('QuotaExceededError');
    };
    assert.doesNotThrow(() => store.commit(sampleState()));
    assert.equal(errors.length, 1);
    assert.ok(store.lastError);
  });
});

describe('JSON yedek', () => {
  test('dışa aktar → içe aktar aynı veriyi verir', () => {
    const s = sampleState();
    const back = parseImport(exportJSON(s));
    assert.deepEqual(back.players, s.players);
    assert.deepEqual(back.rounds, s.rounds);
  });

  test('geçersiz dosyalar reddedilir', () => {
    assert.throws(() => parseImport('not json'));
    assert.throws(() => parseImport('{"foo": 1}'));
    assert.throws(() => parseImport(JSON.stringify({ schema: 99, players: [] })));
  });

  test('eski kayıtta eksik alanlar tamamlanır', () => {
    const s = migrateState({ schema: 1, players: [{ id: 'x', nick: 'Deniz', code: '1234', createdAt: 1 }] });
    assert.equal(s.players[0].key, 'deniz');
    assert.equal(s.players[0].extraPlays, 0);
    assert.equal(s.competition.finished, false);
    assert.deepEqual(s.players[0].prizes, {});
  });

  test('şapka eklenmeden önceki şema 2 kaydı açılır, şapka stoğu tam', () => {
    const s = migrateState({ schema: 2, players: [], rounds: [], stockAdjust: { consumed: { thermos: 1, mouse: 0, mousepad: 3 } } });
    assert.deepEqual(s.stockAdjust.consumed, { thermos: 1, mouse: 0, hat: 0, mousepad: 3 });
    assert.equal(P.prizeStock(s, settings, 'hat').remaining, 9);
  });

  test('şema 1 kaydı taşınır: mousepad → ödüller, iade sayacı korunur', () => {
    const s = migrateState({
      schema: 1,
      stockAdjust: { mousepadConsumed: 2 },
      players: [
        { id: 'a', nick: 'Ali', code: '1111', createdAt: 1, mousepad: { status: 'delivered', wonAt: 10, score: 16, deliveredAt: 20 }, rankPrizeDelivered: true },
        { id: 'b', nick: 'Can', code: '2222', createdAt: 2, mousepad: { status: 'pending', wonAt: 11, score: 15, deliveredAt: null } },
      ],
    });
    assert.equal(s.schema, SCHEMA_VERSION);
    assert.deepEqual(s.players[0].prizes, { mousepad: { wonAt: 10, score: 16, deliveredAt: 20 } });
    assert.deepEqual(s.players[1].prizes, { mousepad: { wonAt: 11, score: 15, deliveredAt: null } });
    assert.equal('mousepad' in s.players[0], false);
    assert.equal('rankPrizeDelivered' in s.players[0], false);
    assert.equal(s.stockAdjust.consumed.mousepad, 2);
    assert.equal(P.prizeStock(s, settings, 'mousepad').remaining, 46);
  });
});

describe('CSV', () => {
  test('UTF-8 BOM, noktalı virgül, Türkçe karakterler ve formül kaçışı', () => {
    const csv = toCSV(sampleState(), settings);
    assert.equal(csv.charCodeAt(0), 0xfeff);
    const lines = csv.slice(1).trim().split('\r\n');
    assert.equal(lines.length, 3);
    assert.ok(lines[0].startsWith('Sıra;Takma ad;Sosyal hesap;Ödül kodu;En iyi skor'));
    assert.ok(lines[1].includes('Ayşe Işık'));
    assert.ok(lines[1].includes('@ayse'));
    assert.ok(lines[1].includes('Teslim bekliyor'));
    assert.ok(lines[2].includes(";'=HACK()"), lines[2]);
  });
});
