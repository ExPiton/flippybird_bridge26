// Açılış, ekran akışı ve ana döngü.
//
// Ekranlar: attract (bekleme) → join (katılım şartları) → register (kayıt) → code (ödül kodu) → game (oyun)
//           → [prize (ödül)] → over (oyun sonu) → game | attract
//           final: yönetici yarışmayı bitirince.

import { TEXTS, TUNING, PROFANITY, DEFAULT_SETTINGS, buildSettings } from './config.js';
import { createGame, step, flap, autopilot, GROUND_TOP } from './game.js';
import { createEffects, burst, shake, updateEffects, createRain, updateRain } from './effects.js';
import { createRenderer, loadImages, ASSETS } from './render.js';
import { createInput, onLongPress } from './input.js';
import { createStore } from './store.js';
import * as P from './prizes.js';
import { createUI } from './ui.js';
import { createAdmin } from './admin.js';
import { createAudio } from './audio.js';

const DEBUG = new URLSearchParams(window.location.search).has('debug');
const STEP = 1 / TUNING.physicsHz;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function boot() {
  const ui = createUI();
  const store = createStore({ onError: (err) => console.warn('[Uçan Blok] Kayıt hatası:', err && err.message) });
  store.load();

  let settings = buildSettings(store.state.overrides);
  const audio = createAudio({ enabled: settings.sound });

  const fontReady = document.fonts
    ? Promise.race([document.fonts.load('800 64px Archivo').catch(() => {}), wait(4000)])
    : Promise.resolve();
  const [assets] = await Promise.all([loadImages(ASSETS), fontReady]);

  const renderer = createRenderer(ui.el.canvas, assets);
  const fx = createEffects();
  const demoFx = createEffects();
  const rainCtx = ui.el.rainCanvas.getContext('2d');

  const app = {
    screen: null,
    game: null,
    roundTest: false,
    roundRecorded: false,
    lastResult: null,
    demo: null,
    demoOverAt: null,
    player: null,
    paused: false,
    overShownAt: 0,
    overCanReplay: false,
    ignoreClicksUntil: 0,
    time: 0,
    rain: null,
  };
  const timers = new Map();
  let admin = null;

  // ---------------------------------------------------------------------------
  // Yardımcılar

  function setTimer(name, ms, fn) {
    clearTimer(name);
    timers.set(name, setTimeout(() => {
      timers.delete(name);
      fn();
    }, ms));
  }
  function clearTimer(name) {
    if (timers.has(name)) clearTimeout(timers.get(name));
    timers.delete(name);
  }
  function clearAllTimers() {
    for (const t of timers.values()) clearTimeout(t);
    timers.clear();
  }

  const currentPlayer = () => (app.player ? P.findPlayer(store.state, app.player) : null);
  const dpr = () => Math.min(window.devicePixelRatio || 1, 3);

  function relayout() {
    const { width, height } = ui.layout();
    renderer.resize(width, height, dpr());
    const c = ui.el.rainCanvas;
    c.width = Math.round(window.innerWidth * dpr());
    c.height = Math.round(window.innerHeight * dpr());
  }

  function refreshPanels() {
    const state = store.state;
    ui.renderBoard(P.leaderboard(state), { highlightId: app.player, frozen: state.competition.finished });
    ui.renderPrizes(settings, P.allStock(state, settings));
    ui.renderJoin(settings.requirements);
    ui.setTestBadge(state.testMode);
    ui.setMute(settings.sound);
  }

  // Ekran değişiminden hemen sonra dokunmatiğin ürettiği "hayalet tık" bir düğmeye denk gelmesin.
  function guardClicks(ms = 450) {
    app.ignoreClicksUntil = performance.now() + ms;
  }
  document.addEventListener(
    'click',
    (e) => {
      if (performance.now() < app.ignoreClicksUntil) {
        e.preventDefault();
        e.stopPropagation();
      }
    },
    true,
  );
  // Fareyle tıklanan düğme odağı tutmasın; yoksa sonraki Boşluk o düğmeye basar.
  document.addEventListener('click', (e) => {
    const button = e.target instanceof Element ? e.target.closest('button') : null;
    if (button && e.detail > 0) setTimeout(() => button.blur(), 0);
  });

  // ---------------------------------------------------------------------------
  // Boşta kalma süreleri

  function idleMsForScreen() {
    switch (app.screen) {
      case 'join':
      case 'register':
        return TUNING.registerIdleMs;
      case 'code':
        return TUNING.codeIdleMs;
      case 'over':
        return TUNING.gameOverIdleMs;
      case 'board':
        return TUNING.registerIdleMs;
      case 'game':
        return app.game && app.game.phase === 'ready' ? TUNING.readyIdleMs : null;
      default:
        return null;
    }
  }

  function armIdle() {
    clearTimer('idle');
    if (admin && admin.isOpen) return;
    const ms = idleMsForScreen();
    if (!ms) return;
    setTimer('idle', ms, () => toAttract());
    if (app.screen === 'over') ui.startIdleBar(ms);
  }

  for (const type of ['pointerdown', 'keydown', 'input']) {
    document.addEventListener(type, () => {
      if (timers.has('idle')) armIdle();
    }, true);
  }

  // ---------------------------------------------------------------------------
  // Ekranlar

  function ensureDemo() {
    if (!app.demo) {
      app.demo = createGame(settings);
      app.demoOverAt = null;
    }
  }

  function toAttract() {
    clearAllTimers();
    stopRain();
    ui.hidePrize();
    app.game = null;
    app.player = null;
    app.lastResult = null;
    if (store.state.competition.finished) {
      toFinal();
      return;
    }
    ui.showFinal(false);
    app.screen = 'attract';
    ui.showScreen('attract');
    ui.setHud(false);
    ensureDemo();
    refreshPanels();
  }

  function toFinal() {
    clearAllTimers();
    stopRain();
    ui.hidePrize();
    app.screen = 'final';
    app.game = null;
    app.player = null;
    ui.showScreen(null);
    ui.setHud(false);
    ui.renderFinal(P.finalResults(store.state));
    ui.showFinal(true);
    refreshPanels();
  }

  /** Bekleme ekranından: önce katılım şartları (açıksa), sonra kayıt. */
  function toJoin() {
    if (store.state.testMode || !settings.requirements.enabled) {
      toRegister();
      return;
    }
    app.screen = 'join';
    ui.showScreen('join');
    armIdle();
  }

  function toRegister() {
    if (store.state.testMode) {
      app.player = null;
      startRound();
      return;
    }
    app.screen = 'register';
    ui.resetRegister();
    ui.showScreen('register');
    armIdle();
    setTimeout(() => ui.el.nick.focus({ preventScroll: true }), 60);
  }

  function toBoard() {
    app.screen = 'board';
    ui.showScreen('board');
    armIdle();
  }

  function toCode(player) {
    app.player = player.id;
    app.screen = 'code';
    ui.showCode(player, P.remainingPlays(player, settings));
    ui.showScreen('code');
    refreshPanels();
    armIdle();
  }

  function startRound() {
    clearAllTimers();
    const test = store.state.testMode;
    if (!test) {
      const p = currentPlayer();
      if (!p || p.disqualified || P.remainingPlays(p, settings) <= 0 || store.state.competition.finished) {
        toAttract();
        return;
      }
    }
    app.roundTest = test;
    app.roundRecorded = false;
    app.lastResult = null;
    app.game = createGame(settings);
    fx.particles.length = 0;
    app.screen = 'game';
    ui.showScreen(null);
    ui.setHud(true);
    ui.setScore(0);
    ui.setHint(true);
    armIdle();
  }

  function recordRound(score) {
    if (app.roundRecorded) return;
    app.roundRecorded = true;
    if (app.roundTest || !app.player) {
      app.lastResult = { ok: true, test: true, score };
      return;
    }
    const { state, result } = P.recordRound(store.state, app.player, score, settings, Date.now());
    if (result.ok) store.commit(state);
    app.lastResult = result;
  }

  function showResult() {
    const r = app.lastResult;
    if (r && r.prizeWon) toPrize(r.prizeWon);
    else toOver();
  }

  function toPrize(prizeId) {
    const p = currentPlayer();
    if (!p) {
      toOver();
      return;
    }
    app.screen = 'prize';
    ui.showPrize({ prizeId, nick: p.nick, code: p.code });
    audio.play('prize');
    startRain();
    guardClicks(800);
    setTimer('prize', TUNING.prizeScreenMs, leavePrize);
  }

  function leavePrize() {
    if (app.screen !== 'prize') return;
    clearTimer('prize');
    stopRain();
    ui.hidePrize();
    toOver();
  }

  function toOver() {
    const r = app.lastResult || { ok: false, score: app.game ? app.game.score : 0 };
    const p = currentPlayer();
    const model = { score: r.score ?? 0, testMode: false, canReplay: false };

    if (r.test) {
      Object.assign(model, { testMode: true, canReplay: true, note: TEXTS.overTestNote });
    } else if (r.ok && p) {
      const notes = [];
      const prizeText = [];
      let prizeClass = '';
      for (const won of P.playerPrizes(p)) {
        const name = TEXTS.prizeNames[won.id];
        if (won.id === r.prizeWon) {
          prizeText.unshift(TEXTS.overPrizeNew(name));
          prizeClass = 'is-win';
        } else {
          prizeText.push(TEXTS.overPrizeHave(name, !!won.deliveredAt));
        }
      }
      if (r.remaining > 0 && r.next) notes.push(TEXTS.overNext(TEXTS.prizeNames[r.next.id], r.next.threshold));
      if (r.remaining <= 0) notes.push(TEXTS.overNoPlays);
      Object.assign(model, {
        bestScore: r.bestScore,
        newBest: r.newBest,
        rank: r.rank,
        total: r.total,
        remaining: r.remaining,
        code: p.code,
        prizeText,
        prizeClass,
        note: notes.join(' '),
        canReplay: r.remaining > 0,
      });
    } else {
      model.note = store.state.competition.finished ? TEXTS.boardFrozen : '';
    }

    app.screen = 'over';
    app.overCanReplay = model.canReplay;
    app.overShownAt = performance.now();
    ui.setHud(false);
    ui.showOver(model);
    ui.showScreen('over');
    refreshPanels();
    armIdle();
  }

  // ---------------------------------------------------------------------------
  // Ödül ekranı küp yağmuru

  function startRain() {
    app.rain = createRain();
  }
  function stopRain() {
    app.rain = null;
    rainCtx.setTransform(1, 0, 0, 1, 0, 0);
    rainCtx.clearRect(0, 0, ui.el.rainCanvas.width, ui.el.rainCanvas.height);
  }

  // ---------------------------------------------------------------------------
  // Ses ve tam ekran

  function toggleMute() {
    const next = !settings.sound;
    store.update((d) => {
      const o = { ...d.overrides };
      if (next === DEFAULT_SETTINGS.sound) delete o.sound;
      else o.sound = next;
      d.overrides = o;
    });
    if (next) audio.play('click');
  }

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      const req = document.documentElement.requestFullscreen;
      if (req) req.call(document.documentElement).catch(() => {});
    } else if (document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
  }

  // ---------------------------------------------------------------------------
  // Girdi

  function onAction(action, event) {
    audio.unlock();
    if (action === 'admin') {
      if (admin.isOpen) admin.close();
      else admin.open();
      return;
    }
    if (admin.isOpen) {
      if (action === 'escape') admin.handleEscape();
      return;
    }
    if (document.querySelector('.dialog-overlay')) return;
    if (action === 'mute') return toggleMute();
    if (action === 'fullscreen') return toggleFullscreen();

    const fromKey = event && event.type === 'keydown';
    switch (app.screen) {
      case 'attract':
        if (action === 'press' || action === 'enter') {
          guardClicks();
          toJoin();
        }
        break;
      case 'join':
        if (fromKey && action === 'enter') toRegister();
        else if (action === 'escape') toAttract();
        break;
      case 'register':
      case 'board':
        if (action === 'escape') toAttract();
        break;
      case 'code':
        if (fromKey && (action === 'press' || action === 'enter')) startRound();
        else if (action === 'escape') toAttract();
        break;
      case 'game':
        if (action === 'press' && app.game) flap(app.game);
        break;
      case 'over':
        if (
          fromKey &&
          (action === 'press' || action === 'enter') &&
          app.overCanReplay &&
          performance.now() - app.overShownAt > TUNING.gameOverInputLockMs
        ) {
          startRound();
        }
        break;
      default:
        break;
    }
  }

  // Bütün ekran dokunma/tık alanı: yan panele dokunmak da zıplatır (düğmeler ve logo hariç).
  createInput(document.getElementById('app'), onAction);

  // Kayıt formu
  function updateRegisterMode() {
    const raw = ui.el.nick.value;
    ui.setRegisterError('');
    const existing = P.cleanNick(raw).length >= TUNING.nickMin ? P.findPlayerByNick(store.state, raw) : null;
    if (!existing) {
      ui.setRegisterMode({ mode: 'new' });
      return null;
    }
    if (existing.disqualified) {
      ui.setRegisterMode({ mode: 'blocked', nick: existing.nick, message: TEXTS.disqualified });
    } else {
      const remaining = P.remainingPlays(existing, settings);
      if (remaining <= 0) ui.setRegisterMode({ mode: 'blocked', nick: existing.nick, message: TEXTS.noPlaysLeft });
      else ui.setRegisterMode({ mode: 'returning', nick: existing.nick, remaining });
    }
    return existing;
  }

  ui.el.nick.addEventListener('input', updateRegisterMode);
  ui.el.nick.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !P.findPlayerByNick(store.state, ui.el.nick.value)) {
      e.preventDefault();
      ui.el.social.focus();
    }
  });

  document.getElementById('register-form').addEventListener('submit', (e) => {
    e.preventDefault();
    audio.unlock();
    const existing = updateRegisterMode();
    if (existing) {
      if (existing.disqualified || P.remainingPlays(existing, settings) <= 0) return;
      toCode(existing);
      return;
    }
    const nick = P.validateNick(ui.el.nick.value, { profanity: PROFANITY });
    if (!nick.ok) {
      ui.setRegisterError(TEXTS.errors[nick.error]);
      ui.el.nick.focus();
      return;
    }
    const social = P.validateSocial(ui.el.social.value, { required: false }); // X kullanıcı adı isteğe bağlı
    if (!social.ok) {
      ui.setRegisterError(TEXTS.errors[social.error]);
      ui.el.social.focus();
      return;
    }
    if (!ui.el.consent.checked) {
      ui.setRegisterError(TEXTS.errors.consent);
      ui.el.consent.focus();
      return;
    }
    let result;
    try {
      result = P.registerPlayer(store.state, { nick: nick.nick, social: social.social }, Date.now());
    } catch {
      ui.setRegisterError(TEXTS.errors.taken);
      return;
    }
    store.commit(result.state);
    toCode(result.player);
  });

  document.getElementById('register-cancel').addEventListener('click', () => toAttract());
  document.getElementById('join-cancel').addEventListener('click', () => toAttract());
  document.getElementById('join-done').addEventListener('click', () => {
    guardClicks();
    toRegister();
  });
  document.getElementById('code-start').addEventListener('click', () => startRound());
  document.getElementById('over-again').addEventListener('click', () => {
    if (app.overCanReplay) startRound();
  });
  document.getElementById('over-finish').addEventListener('click', () => toAttract());
  document.getElementById('prize-ok').addEventListener('click', () => leavePrize());
  document.getElementById('attract-board-btn').addEventListener('click', () => toBoard());
  document.getElementById('board-back').addEventListener('click', () => toAttract());
  ui.el.muteBtn.addEventListener('click', () => {
    audio.unlock();
    toggleMute();
  });

  // ---------------------------------------------------------------------------
  // Yönetici paneli

  admin = createAdmin({
    root: document.getElementById('admin'),
    store,
    ui,
    getSettings: () => settings,
    hooks: {
      onOpen() {
        app.paused = true;
        clearTimer('idle');
      },
      onClose() {
        app.paused = false;
        lastFrame = performance.now();
        afterAdminChange();
        armIdle();
      },
      onChanged(kind) {
        if (kind === 'data') {
          // Veri değişti: mevcut oyuncu artık olmayabilir.
          app.player = null;
          app.game = null;
          app.screen = null;
        }
        afterAdminChange();
      },
    },
  });

  function afterAdminChange() {
    const finished = store.state.competition.finished;
    if (finished && app.screen !== 'final') toFinal();
    else if (!finished && (app.screen === 'final' || app.screen == null)) toAttract();
    else if (app.screen === 'final') ui.renderFinal(P.finalResults(store.state));
    refreshPanels();
  }

  for (const el of document.querySelectorAll('[data-admin-hold]')) {
    onLongPress(el, TUNING.adminLongPressMs, () => {
      if (!admin.isOpen) admin.open();
    });
  }

  store.subscribe(() => {
    settings = buildSettings(store.state.overrides);
    audio.setEnabled(settings.sound);
    refreshPanels();
  });

  // ---------------------------------------------------------------------------
  // Döngü

  function handleGameEvents(game) {
    for (const ev of game.events.splice(0)) {
      switch (ev.type) {
        case 'flap':
          audio.play('flap');
          break;
        case 'start':
          ui.setHint(false);
          clearTimer('idle');
          break;
        case 'score':
          audio.play('score');
          ui.setScore(ev.score, true);
          break;
        case 'hit': {
          audio.play('hit');
          shake(fx, TUNING.shakeSeconds, TUNING.shakeAmplitude);
          const n = TUNING.particlesMin + Math.floor(Math.random() * (TUNING.particlesMax - TUNING.particlesMin + 1));
          burst(fx, ev.x, ev.y, n);
          recordRound(ev.score);
          break;
        }
        case 'land':
          audio.play('land');
          break;
        case 'over':
          setTimer('toOver', TUNING.deathToScreenMs, showResult);
          break;
        default:
          break;
      }
    }
  }

  function tickDemo(h) {
    ensureDemo();
    const demo = app.demo;
    if (autopilot(demo)) flap(demo);
    step(demo, h);
    for (const ev of demo.events.splice(0)) {
      if (ev.type === 'hit') {
        shake(demoFx, TUNING.shakeSeconds, TUNING.shakeAmplitude * 0.6);
        burst(demoFx, ev.x, ev.y, TUNING.particlesMin);
      }
    }
    updateEffects(demoFx, h, GROUND_TOP);
    if (demo.phase === 'over') {
      if (app.demoOverAt == null) app.demoOverAt = app.time;
      else if ((app.time - app.demoOverAt) * 1000 > TUNING.demoRestartMs) app.demo = null;
    }
  }

  function tick(h) {
    app.time += h;
    if (app.game && (app.screen === 'game' || app.screen === 'over' || app.screen === 'prize')) {
      step(app.game, h);
      handleGameEvents(app.game);
      updateEffects(fx, h, GROUND_TOP);
    } else if (app.screen !== 'final') {
      tickDemo(h);
    }
  }

  let fpsEl = null;
  let fpsFrames = 0;
  let fpsTime = 0;
  if (DEBUG) {
    fpsEl = document.createElement('div');
    fpsEl.className = 'debug-fps';
    document.body.append(fpsEl);
  }

  let lastFrame = performance.now();
  let acc = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    let dt = (now - lastFrame) / 1000;
    lastFrame = now;
    if (!(dt > 0)) dt = 0;
    if (dt > TUNING.maxFrameSeconds) dt = TUNING.maxFrameSeconds;

    if (!app.paused) {
      acc += dt;
      let steps = 0;
      while (acc >= STEP && steps < 240) {
        tick(STEP);
        acc -= STEP;
        steps++;
      }
    }

    if (app.rain) {
      updateRain(app.rain, dt, window.innerWidth, window.innerHeight);
      renderer.drawRain(rainCtx, app.rain, dpr());
    }

    const alpha = app.paused ? 1 : acc / STEP;
    if (app.screen !== 'final' && app.screen !== 'prize') {
      if (app.game && (app.screen === 'game' || app.screen === 'over')) renderer.draw(app.game, alpha, fx, { debug: DEBUG });
      else if (app.demo) renderer.draw(app.demo, alpha, demoFx, { debug: DEBUG });
    }

    if (fpsEl) {
      fpsFrames++;
      fpsTime += dt;
      if (fpsTime >= 0.5) {
        fpsEl.textContent = `${Math.round(fpsFrames / fpsTime)} FPS`;
        fpsFrames = 0;
        fpsTime = 0;
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Başlat

  window.addEventListener('resize', relayout);
  relayout();

  // Otomatik yedek: açılışta (eskiyse) ve her 5 dakikada bir.
  const lastBackup = store.readBackup();
  if (!lastBackup || !lastBackup.savedAt || Date.now() - lastBackup.savedAt > TUNING.backupIntervalMs) store.backup();
  setInterval(() => store.backup(), TUNING.backupIntervalMs);

  toAttract();
  ui.hideLoading();
  requestAnimationFrame((t) => {
    lastFrame = t;
    frame(t);
  });

  if (DEBUG) {
    window.ucanBlok = { app, store, renderer, fx, get settings() { return settings; } };
  }
}

boot().catch((err) => {
  // Beklenmedik bir hata olursa en azından yükleme ekranında göster.
  console.warn('[Uçan Blok] Açılış hatası:', err);
  const text = document.querySelector('.loading-text');
  if (text) text.textContent = 'Bir hata oluştu. Sayfayı yenileyin.';
});
