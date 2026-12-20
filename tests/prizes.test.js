import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { PROFANITY, buildSettings } from '../src/config.js';
import * as P from '../src/prizes.js';

// Varsayılan 1 hak; çok turlu senaryolar (ödül toplama, sıralama) için testler 3 hakla çalışır.
const settings = buildSettings({ playsPerPlayer: 3 });
const T0 = 1_800_000_000_000;

/** Yeni durum + verilen adlarla oyuncular. */
function withPlayers(names, s = P.createEmptyState(T0)) {
  const ids = {};
  let state = s;
  names.forEach((nick, i) => {
    const r = P.registerPlayer(state, { nick }, T0 + i, () => (i + 1) / (names.length + 2));
    state = r.state;
    ids[nick] = r.player.id;
  });
  return { state, ids };
}

function play(state, id, score, at, cfg = settings) {
  const r = P.recordRound(state, id, score, cfg, at);
  return r;
}

describe('takma ad', () => {
  test('uzunluk ve karakter kuralları', () => {
    assert.deepEqual(P.validateNick('A', { profanity: PROFANITY }), { ok: false, error: 'too_short' });
    assert.equal(P.validateNick('Çok Uzun Bir Takma Ad', { profanity: PROFANITY }).error, 'too_long');
    assert.equal(P.validateNick('<script>', { profanity: PROFANITY }).error, 'invalid_chars');
    assert.equal(P.validateNick('__', { profanity: PROFANITY }).error, 'invalid_chars');
    assert.deepEqual(P.validateNick('  Ayşe   Işık ', { profanity: PROFANITY }), { ok: true, nick: 'Ayşe Işık' });
    assert.equal(P.validateNick('ÇĞİÖŞÜ çğıöşü', { profanity: PROFANITY }).ok, true);
    assert.equal(P.validateNick('Küp_Ustası-26', { profanity: PROFANITY }).ok, true);
  });

  test('küfür filtresi kötü adları engeller', () => {
    for (const bad of ['orospu', 'OROSPU', 'S1KT1R', 'amk', 'Aq', 'sik', 's.i.k', 'yarrrrak', 'Fuck you', 'ŞEREFSİZ']) {
      assert.equal(P.validateNick(bad, { profanity: PROFANITY }).error, 'profane', bad);
    }
  });

  test('küfür filtresi masum adları geçirir', () => {
    for (const ok of ['Işık', 'IŞIK', 'Kamil', 'Nazife', 'Amina', 'Picasso', 'Gothic', 'Sıkı Kuş', 'Ashita', 'Ilgın']) {
      assert.equal(P.validateNick(ok, { profanity: PROFANITY }).ok, true, ok);
    }
  });

  test('takma ad anahtarı Türkçe büyük/küçük harfe duyarsız', () => {
    assert.equal(P.nickKey('AYŞE IŞIK'), P.nickKey('ayşe ışık'));
    assert.equal(P.nickKey('İrem'), 'irem');
    assert.notEqual(P.nickKey('Işık'), P.nickKey('isik'));
  });

  test('sosyal hesap', () => {
    assert.deepEqual(P.validateSocial(''), { ok: true, social: '' });
    assert.deepEqual(P.validateSocial('@anadolu.bc'), { ok: true, social: 'anadolu.bc' });
    assert.deepEqual(P.validateSocial('https://instagram.com/anadolu_bc/'), { ok: true, social: 'anadolu_bc' });
    assert.equal(P.validateSocial('bad name!').ok, false);
    assert.deepEqual(P.validateSocial('', { required: true }), { ok: false, error: 'social_required' });
    assert.deepEqual(P.validateSocial('https://x.com/kup_ustasi', { required: true }), { ok: true, social: 'kup_ustasi' });
  });
});

describe('kayıt ve kod', () => {
  test('her oyuncuya benzersiz 4 haneli kod', () => {
    const { state } = withPlayers(['a1', 'b2', 'c3', 'd4', 'e5', 'f6']);
    const codes = state.players.map((p) => p.code);
    assert.equal(new Set(codes).size, codes.length);
    for (const c of codes) assert.match(c, /^\d{4}$/);
  });

  test('kod üretici çakışmadan kaçar', () => {
    const existing = new Set(['5000']);
    assert.notEqual(P.generateCode(existing, () => 0.4444), '5000');
    assert.equal(P.generateCode(existing, () => 0.4444), P.generateCode(existing, () => 0.4444));
  });

  test('aynı takma ad ikinci kez kaydedilemez; kayıtlı oyuncu bulunur', () => {
    const { state, ids } = withPlayers(['Ayşe']);
    assert.throws(() => P.registerPlayer(state, { nick: 'AYŞE' }, T0));
    assert.equal(P.findPlayerByNick(state, 'ayşe').id, ids['Ayşe']);
  });

  test('registerPlayer girdiyi değiştirmez', () => {
    const s = P.createEmptyState(T0);
    P.registerPlayer(s, { nick: 'Deniz' }, T0);
    assert.equal(s.players.length, 0);
  });
});

describe('oynama hakkı', () => {
  test('varsayılan: herkesin tek hakkı var, ikinci tur kaydedilmez', () => {
    const defaults = buildSettings({});
    assert.equal(defaults.playsPerPlayer, 1);
    let { state, ids } = withPlayers(['Ali']);
    const r1 = play(state, ids.Ali, 25, T0 + 10, defaults);
    assert.equal(r1.result.ok, true);
    assert.equal(r1.result.remaining, 0);
    assert.equal(r1.result.prizeWon, 'mousepad');
    const r2 = play(r1.state, ids.Ali, 80, T0 + 11, defaults);
    assert.equal(r2.result.ok, false);
    assert.equal(r2.result.error, 'no_plays');
  });

  test('her tur bir hak düşürür; hak bitince tur kaydedilmez', () => {
    let { state, ids } = withPlayers(['Ali']);
    const id = ids.Ali;
    for (let i = 0; i < 3; i++) {
      const r = play(state, id, i, T0 + 10 + i);
      assert.equal(r.result.ok, true);
      assert.equal(r.result.remaining, 2 - i);
      state = r.state;
    }
    const r = play(state, id, 50, T0 + 20);
    assert.equal(r.result.ok, false);
    assert.equal(r.result.error, 'no_plays');
    assert.equal(r.state, state);
  });

  test('yönetici ek hak verebilir', () => {
    let { state, ids } = withPlayers(['Ali']);
    for (let i = 0; i < 3; i++) state = play(state, ids.Ali, 1, T0 + 10 + i).state;
    assert.equal(P.remainingPlays(P.findPlayer(state, ids.Ali), settings), 0);
    state = P.grantExtraPlays(state, ids.Ali, 1);
    assert.equal(P.remainingPlays(P.findPlayer(state, ids.Ali), settings), 1);
    assert.equal(play(state, ids.Ali, 4, T0 + 30).result.ok, true);
  });

  test('hak sayısı ayardan gelir', () => {
    const five = buildSettings({ playsPerPlayer: 5 });
    const { state, ids } = withPlayers(['Ali']);
    assert.equal(P.remainingPlays(P.findPlayer(state, ids.Ali), five), 5);
  });
});

describe('eşik ödülleri', () => {
  // Varsayılan: mousepad 20, şapka 55, mouse 70, termos 90 blok.
  test('varsayılan eşikler 20 / 55 / 70 / 90 ve Normal seviyesine uyar', () => {
    assert.deepEqual(P.prizeTiers(settings).map((t) => [t.id, t.threshold, t.stock]), [
      ['thermos', 90, 3], ['mouse', 70, 5], ['hat', 55, 9], ['mousepad', 20, 50],
    ]);
  });

  test('şapka: 55–69 blok arası şapka, 54 mousepad', () => {
    const { state, ids } = withPlayers(['Ali', 'Veli', 'Can']);
    assert.equal(play(state, ids.Ali, 54, T0 + 10).result.prizeWon, 'mousepad');
    assert.equal(play(state, ids.Veli, 55, T0 + 10).result.prizeWon, 'hat');
    const r = play(state, ids.Can, 69, T0 + 10);
    assert.equal(r.result.prizeWon, 'hat');
    assert.equal(P.prizeStock(r.state, settings, 'hat').remaining, 8);
    assert.deepEqual(r.result.next, { id: 'mouse', threshold: 70 });
  });

  test('eşiği geçen anında kazanır, stok azalır', () => {
    let { state, ids } = withPlayers(['Ali']);
    let r = play(state, ids.Ali, 19, T0 + 10);
    assert.equal(r.result.prizeWon, null);
    assert.deepEqual(r.result.next, { id: 'mousepad', threshold: 20 });
    r = play(r.state, ids.Ali, 20, T0 + 11);
    assert.equal(r.result.prizeWon, 'mousepad');
    assert.equal(P.findPlayer(r.state, ids.Ali).prizes.mousepad.deliveredAt, null);
    assert.equal(P.prizeStock(r.state, settings, 'mousepad').remaining, 49);
    assert.deepEqual(r.result.next, { id: 'hat', threshold: 55 });
  });

  test('tek turda yalnızca ulaşılan en değerli ödül verilir', () => {
    const { state, ids } = withPlayers(['Ali']);
    const r = play(state, ids.Ali, 120, T0 + 10);
    assert.equal(r.result.prizeWon, 'thermos');
    assert.deepEqual(r.result.prizes.map((w) => w.id), ['thermos']);
    assert.equal(P.prizeStock(r.state, settings, 'mouse').remaining, 5);
    assert.equal(P.prizeStock(r.state, settings, 'mousepad').remaining, 50);
  });

  test('allowStacking açık: farklı ödüller ayrı turlarda toplanır, aynısı ikinci kez alınmaz', () => {
    let { state, ids } = withPlayers(['Ali']);
    state = play(state, ids.Ali, 35, T0 + 10).state; // mousepad
    let r = play(state, ids.Ali, 40, T0 + 11);
    assert.equal(r.result.prizeWon, null); // mousepad zaten var
    r = play(r.state, ids.Ali, 85, T0 + 12);
    assert.equal(r.result.prizeWon, 'mouse');
    assert.deepEqual(r.result.prizes.map((w) => w.id), ['mouse', 'mousepad']);
    assert.deepEqual(r.result.next, { id: 'thermos', threshold: 90 });
  });

  test('sonraki hedef en iyi skorun üstündeki ilk eşik', () => {
    const { state, ids } = withPlayers(['Ali']);
    const r = play(state, ids.Ali, 85, T0 + 10); // mouse kazandı; mousepad hâlâ açık ama 20 < 85
    assert.equal(r.result.prizeWon, 'mouse');
    assert.deepEqual(r.result.next, { id: 'thermos', threshold: 90 });
  });

  test('allowStacking kapalı: kişi başı tek ödül', () => {
    const one = buildSettings({ 'prizes.allowStacking': false, playsPerPlayer: 3 });
    let { state, ids } = withPlayers(['Ali']);
    state = play(state, ids.Ali, 35, T0 + 10, one).state;
    const r = play(state, ids.Ali, 150, T0 + 11, one);
    assert.equal(r.result.prizeWon, null);
    assert.equal(r.result.next, null);
  });

  test('değerli ödül bitince bir alttaki verilir', () => {
    const cfg = buildSettings({ 'prizes.thermos': 1 });
    let { state, ids } = withPlayers(['A1', 'B2']);
    state = play(state, ids.A1, 100, T0 + 10, cfg).state;
    const r = play(state, ids.B2, 130, T0 + 11, cfg);
    assert.equal(r.result.prizeWon, 'mouse');
    assert.equal(P.prizeStock(r.state, cfg, 'thermos').soldOut, true);
  });

  test('stok 0 iken kimse kazanamaz', () => {
    const two = buildSettings({ 'prizes.mousepad': 2 });
    let { state, ids } = withPlayers(['A1', 'B2', 'C3']);
    state = play(state, ids.A1, 30, T0 + 10, two).state;
    state = play(state, ids.B2, 31, T0 + 11, two).state;
    assert.equal(P.prizeStock(state, two, 'mousepad').soldOut, true);
    const r = play(state, ids.C3, 40, T0 + 12, two);
    assert.equal(r.result.prizeWon, null);
    assert.deepEqual(P.findPlayer(r.state, ids.C3).prizes, {});
  });

  test('eşikler ayardan gelir (zorluk seviyesi)', () => {
    const zor = buildSettings({ 'prizes.mousepadThreshold': 20, 'prizes.mouseThreshold': 40, 'prizes.thermosThreshold': 50 });
    const { state, ids } = withPlayers(['Ali']);
    assert.equal(play(state, ids.Ali, 45, T0 + 10, zor).result.prizeWon, 'mouse');
  });

  test('test modu ya da bitmiş yarışmada ödül yok', () => {
    let { state, ids } = withPlayers(['Ali']);
    state = P.finishCompetition(state, T0 + 5);
    assert.equal(P.pickPrize(state, P.findPlayer(state, ids.Ali), 200, settings), null);
  });

  test('teslim edildi işareti ve geri alma', () => {
    let { state, ids } = withPlayers(['Ali']);
    state = play(state, ids.Ali, 30, T0 + 10).state;
    state = P.markDelivered(state, ids.Ali, 'mousepad', true, T0 + 20);
    assert.equal(P.findPlayer(state, ids.Ali).prizes.mousepad.deliveredAt, T0 + 20);
    assert.equal(P.prizeWinners(state)[0].delivered, true);
    state = P.markDelivered(state, ids.Ali, 'mousepad', false, T0 + 21);
    assert.equal(P.findPlayer(state, ids.Ali).prizes.mousepad.deliveredAt, null);
    assert.equal(P.markDelivered(state, ids.Ali, 'thermos', true), state); // kazanmadığı ödül
  });

  test('silinen oyuncunun teslim bekleyen ödülü stoğa döner, teslim edilmiş dönmez', () => {
    let { state, ids } = withPlayers(['A1', 'B2']);
    state = play(state, ids.A1, 30, T0 + 10).state;
    state = play(state, ids.B2, 30, T0 + 11).state;
    state = P.markDelivered(state, ids.B2, 'mousepad', true);
    assert.equal(P.prizeStock(state, settings, 'mousepad').remaining, 48);
    state = P.deletePlayer(state, ids.A1);
    assert.equal(P.prizeStock(state, settings, 'mousepad').remaining, 49);
    state = P.deletePlayer(state, ids.B2);
    assert.equal(P.prizeStock(state, settings, 'mousepad').remaining, 49);
  });

  test('diskalifiye edilenin teslim edilmemiş ödülü stoğa döner', () => {
    let { state, ids } = withPlayers(['Ali']);
    state = play(state, ids.Ali, 110, T0 + 10).state;
    assert.equal(P.prizeStock(state, settings, 'thermos').remaining, 2);
    state = P.setDisqualified(state, ids.Ali, true);
    assert.equal(P.prizeStock(state, settings, 'thermos').remaining, 3);
    state = P.setDisqualified(state, ids.Ali, false);
    assert.equal(P.prizeStock(state, settings, 'thermos').remaining, 2);
  });

  test('eşik istatistiği: en iyi skoru eşiği geçen oyuncu sayısı', () => {
    let { state, ids } = withPlayers(['A1', 'B2', 'C3']);
    state = play(state, ids.A1, 10, T0 + 10).state;
    state = play(state, ids.B2, 33, T0 + 11).state;
    state = play(state, ids.C3, 75, T0 + 12).state;
    assert.deepEqual(P.thresholdStats(state, settings).map((t) => [t.id, t.reached, t.players]), [
      ['thermos', 0, 3], ['mouse', 1, 3], ['hat', 1, 3], ['mousepad', 2, 3],
    ]);
  });
});

describe('liderlik tablosu', () => {
  test('her oyuncu tek satır, en iyi skoruyla', () => {
    let { state, ids } = withPlayers(['Ali', 'Veli']);
    state = play(state, ids.Ali, 5, T0 + 10).state;
    state = play(state, ids.Ali, 12, T0 + 11).state;
    state = play(state, ids.Ali, 3, T0 + 12).state;
    state = play(state, ids.Veli, 8, T0 + 13).state;
    const board = P.leaderboard(state, settings);
    assert.deepEqual(board.map((e) => [e.nick, e.bestScore, e.rank]), [['Ali', 12, 1], ['Veli', 8, 2]]);
  });

  test('hiç oynamamış oyuncu tabloda yok', () => {
    let { state, ids } = withPlayers(['Ali', 'Veli']);
    state = play(state, ids.Ali, 0, T0 + 10).state;
    assert.deepEqual(P.leaderboard(state, settings).map((e) => e.nick), ['Ali']);
  });

  test('eşitlikte o skora önce ulaşan üstte; aynı skoru tekrarlamak sırayı değiştirmez', () => {
    let { state, ids } = withPlayers(['Erken', 'Geç']);
    state = play(state, ids.Erken, 10, T0 + 100).state;
    state = play(state, ids.Geç, 10, T0 + 200).state;
    state = play(state, ids.Erken, 10, T0 + 300).state; // tekrar 10
    assert.deepEqual(P.leaderboard(state, settings).map((e) => e.nick), ['Erken', 'Geç']);
    state = play(state, ids.Geç, 11, T0 + 400).state;
    assert.deepEqual(P.leaderboard(state, settings).map((e) => e.nick), ['Geç', 'Erken']);
  });

  test('aynı milisaniyede eşitlik sıra numarasıyla çözülür', () => {
    let { state, ids } = withPlayers(['A1', 'B2']);
    state = play(state, ids.B2, 7, T0 + 50).state;
    state = play(state, ids.A1, 7, T0 + 50).state;
    assert.deepEqual(P.leaderboard(state, settings).map((e) => e.nick), ['B2', 'A1']);
  });

  test('diskalifiye edilen tablodan çıkar, geri alınabilir', () => {
    let { state, ids } = withPlayers(['Ali', 'Veli']);
    state = play(state, ids.Ali, 30, T0 + 10).state;
    state = play(state, ids.Veli, 5, T0 + 11).state;
    state = P.setDisqualified(state, ids.Ali, true);
    assert.deepEqual(P.leaderboard(state, settings).map((e) => [e.nick, e.rank]), [['Veli', 1]]);
    state = P.setDisqualified(state, ids.Ali, false);
    assert.equal(P.leaderboard(state, settings)[0].nick, 'Ali');
  });

  test('tabloda oyuncunun kazandığı en değerli ödül görünür', () => {
    let { state, ids } = withPlayers(['Ali', 'Veli']);
    state = play(state, ids.Ali, 35, T0 + 10).state;
    state = play(state, ids.Ali, 85, T0 + 11).state;
    state = play(state, ids.Veli, 5, T0 + 12).state;
    const board = P.leaderboard(state);
    assert.deepEqual(board.map((e) => [e.nick, e.prize, e.prizes]), [['Ali', 'mouse', ['mouse', 'mousepad']], ['Veli', null, []]]);
  });
});

describe('yarışmayı bitirme', () => {
  function tenPlayers() {
    const names = ['P01', 'P02', 'P03', 'P04', 'P05', 'P06', 'P07', 'P08', 'P09', 'P10'];
    let { state, ids } = withPlayers(names);
    names.forEach((n, i) => {
      state = play(state, ids[n], 100 - i * 5, T0 + 1000 + i).state;
    });
    return { state, ids, names };
  }

  test('bitirince tablo donar, yeni tur ve yeni ödül olmaz', () => {
    let { state, ids } = tenPlayers();
    state = P.finishCompetition(state, T0 + 5000);
    const results = P.finalResults(state);
    assert.equal(results.length, 8);
    assert.deepEqual(results.slice(0, 5).map((r) => [r.nick, r.prize]), [
      ['P01', 'thermos'], ['P02', 'thermos'], ['P03', 'thermos'], ['P04', 'mouse'], ['P05', 'mouse'],
    ]);
    const r = play(state, ids.P10, 999, T0 + 6000);
    assert.equal(r.result.ok, false);
    assert.equal(P.leaderboard(r.state)[0].nick, 'P01');
  });

  test('geri alınabilir', () => {
    let { state, ids } = tenPlayers();
    state = P.finishCompetition(state, T0 + 5000);
    state = P.reopenCompetition(state, T0 + 6000);
    assert.equal(state.competition.finished, false);
    state = play(state, ids.P10, 999, T0 + 7000).state;
    assert.equal(P.leaderboard(state)[0].nick, 'P10');
  });

  test('kazananlar listesi: önce değerli ödül, sonra kazanma sırası', () => {
    const { state } = tenPlayers(); // 100, 95, ..., 55
    const winners = P.prizeWinners(state);
    assert.deepEqual(winners.map((w) => [w.nick, w.prize]), [
      ['P01', 'thermos'], ['P02', 'thermos'], ['P03', 'thermos'],
      ['P04', 'mouse'], ['P05', 'mouse'], ['P06', 'mouse'], ['P07', 'mouse'],
      ['P08', 'hat'], ['P09', 'hat'], ['P10', 'hat'],
    ]);
  });
});

describe('zorluk seviyeleri', () => {
  test('her seviyede eşikler sıralı ve ayarlar geçerli', async () => {
    const { DIFFICULTY_PRESETS, matchPreset } = await import('../src/config.js');
    for (const preset of DIFFICULTY_PRESETS) {
      const cfg = buildSettings(preset.values);
      assert.equal(matchPreset(cfg), preset.id, preset.id);
      const p = cfg.prizes;
      assert.ok(p.mousepadThreshold < p.hatThreshold && p.hatThreshold < p.mouseThreshold && p.mouseThreshold < p.thermosThreshold, preset.id);
      assert.ok(cfg.difficulty.speedMax >= cfg.difficulty.speedStart && cfg.difficulty.gapMin <= cfg.difficulty.gapStart, preset.id);
    }
    assert.equal(matchPreset(settings), 'normal');
    assert.equal(matchPreset(buildSettings({ 'prizes.thermosThreshold': 77 })), null);
  });
});
