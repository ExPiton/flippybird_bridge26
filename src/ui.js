// Ekranlar, yan paneller ve diyaloglar (DOM). Oyun akışını main.js yönetir.

import { TEXTS, TUNING, WORLD, PRIZE_IDS } from './config.js';
import { createQRSvg } from './qr.js';

/** Küçük DOM yardımcısı. Metinler her zaman textContent ile yazılır (HTML enjeksiyonu yok). */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'style') el.style.cssText = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

export function applyTexts(root = document) {
  for (const el of root.querySelectorAll('[data-t]')) {
    const value = TEXTS[el.dataset.t];
    if (typeof value === 'string') el.textContent = value;
  }
}

const $ = (id) => document.getElementById(id);

const STAGE_SCREENS = ['attract', 'join', 'register', 'code', 'over', 'board'];

const PRIZE_ICONS = {
  thermos: { src: 'assets/block-cap.svg' },
  mouse: { src: 'assets/block-column.svg' },
  hat: { src: 'assets/prize-hat.svg' },
  mousepad: { pad: true },
};

export function createUI() {
  const el = {
    body: document.body,
    stage: $('stage'),
    canvas: $('game-canvas'),
    hud: $('hud'),
    score: $('score'),
    scoreNum: $('score-num'),
    hint: $('hint'),
    testBadge: $('test-badge'),
    muteBtn: $('mute-btn'),
    board: $('board'),
    boardNote: $('board-note'),
    boardMobile: $('board-mobile'),
    prizeCards: $('prize-cards'),
    prizesMobile: $('prizes-mobile'),
    attractPrize: $('attract-prize'),
    nick: $('nick-input'),
    social: $('social-input'),
    socialLabel: $('social-label'),
    consent: $('consent-input'),
    consentText: $('consent-text'),
    joinQrX: $('join-qr-x'),
    joinQrWa: $('join-qr-wa'),
    joinXText: $('join-x-text'),
    joinWaSub: $('join-wa-sub'),
    joinPanel: $('join-panel'),
    joinMiniX: $('join-mini-x'),
    joinMiniWa: $('join-mini-wa'),
    joinMiniXText: $('join-mini-x-text'),
    howto: $('howto'),
    prizeShow: $('prize-show'),
    newFields: $('new-player-fields'),
    returningBox: $('returning-box'),
    returningTitle: $('returning-title'),
    returningText: $('returning-text'),
    returningPlays: $('returning-plays'),
    registerError: $('register-error'),
    registerSubmit: $('register-submit'),
    codeTitle: $('code-title'),
    codeDigits: $('code-digits'),
    codePlays: $('code-plays'),
    overScore: $('over-score'),
    overNewBest: $('over-newbest'),
    overStats: $('over-stats'),
    overPrize: $('over-prize'),
    overNote: $('over-note'),
    overAgain: $('over-again'),
    overFinish: $('over-finish'),
    overKeyHint: $('over-keyhint'),
    overIdle: $('over-idle'),
    prizeScreen: $('screen-prize'),
    prizeName: $('prize-name'),
    prizeNick: $('prize-nick'),
    prizeCode: $('prize-code'),
    rainCanvas: $('rain-canvas'),
    finalScreen: $('screen-final'),
    podium: $('podium'),
    finalList: $('final-list'),
    finalEmpty: $('final-empty'),
    loading: $('loading'),
    dialogRoot: $('dialog-root'),
  };
  const screens = Object.fromEntries(STAGE_SCREENS.map((n) => [n, $(`screen-${n}`)]));
  let current = null;

  applyTexts();

  // Görsel yüklenemezse kırık resim simgesi yerine düz renkli kutu göster.
  for (const img of document.querySelectorAll('img')) {
    const mark = () => img.classList.add('img-missing');
    if (img.complete && img.naturalWidth === 0 && img.getAttribute('src')) mark();
    img.addEventListener('error', mark);
  }

  function layout() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const wide = vw >= 900 && vw / vh >= 1.2;
    el.body.classList.toggle('layout-wide', wide);
    el.body.classList.toggle('layout-narrow', !wide);
    const ratio = WORLD.width / WORLD.height;
    let w;
    let hgt;
    if (wide) {
      hgt = vh;
      w = hgt * ratio;
      const maxW = vw * 0.44;
      if (w > maxW) {
        w = maxW;
        hgt = w / ratio;
      }
    } else {
      w = vw;
      hgt = w / ratio;
      if (hgt > vh) {
        hgt = vh;
        w = hgt * ratio;
      }
    }
    w = Math.floor(w);
    hgt = Math.floor(hgt);
    el.stage.style.width = `${w}px`;
    el.stage.style.height = `${hgt}px`;
    document.documentElement.style.setProperty('--u', `${hgt / WORLD.height}px`);
    document.documentElement.style.setProperty('--stage-w', `${w}px`);
    document.documentElement.style.setProperty('--stage-h', `${hgt}px`);
    return { width: w, height: hgt, wide };
  }

  function showScreen(name) {
    current = name;
    for (const [n, s] of Object.entries(screens)) s.hidden = n !== name;
    el.body.dataset.screen = name || 'game';
    const active = document.activeElement;
    if (active && active !== document.body && !screens[name]?.contains(active)) active.blur();
  }

  function setHud(visible) {
    el.hud.hidden = !visible;
  }

  function setHint(visible) {
    el.hint.classList.toggle('is-hidden', !visible);
  }

  function setScore(n, pop = false) {
    el.scoreNum.textContent = String(n);
    if (pop) {
      el.score.classList.remove('pop');
      void el.score.offsetWidth; // animasyonu yeniden başlat
      el.score.classList.add('pop');
    }
  }

  function setTestBadge(on) {
    el.testBadge.hidden = !on;
    el.body.classList.toggle('test-mode', !!on);
  }

  function setMute(soundOn) {
    el.muteBtn.classList.toggle('is-muted', !soundOn);
    el.muteBtn.setAttribute('aria-pressed', String(!soundOn));
    el.muteBtn.setAttribute('aria-label', soundOn ? TEXTS.muteOn : TEXTS.muteOff);
    el.muteBtn.title = `${soundOn ? TEXTS.muteOn : TEXTS.muteOff} (M)`;
  }

  // ---- Liderlik tablosu ve ödüller ----

  function boardRows(entries, { limit, highlightId }) {
    return entries.slice(0, limit).map((e) =>
      h(
        'li',
        { class: `row${e.prize ? ` prize-${e.prize}` : ''}${e.playerId === highlightId ? ' is-me' : ''}` },
        h('span', { class: 'rank', text: String(e.rank) }),
        h('span', { class: 'nick', text: e.nick }),
        e.prize ? h('span', { class: `tag tag-${e.prize}`, text: TEXTS.prizeTags[e.prize] }) : h('span', { class: 'tag tag-none' }),
        h('span', { class: 'pts', text: String(e.bestScore) }),
      ),
    );
  }

  function renderBoard(entries, { highlightId = null, frozen = false } = {}) {
    const limit = TUNING.leaderboardSize;
    const empty = h('li', { class: 'row row-empty', text: TEXTS.boardEmpty });
    el.board.replaceChildren(...(entries.length ? boardRows(entries, { limit, highlightId }) : [empty]));
    el.boardMobile.replaceChildren(
      ...(entries.length ? boardRows(entries, { limit, highlightId }) : [empty.cloneNode(true)]),
    );
    el.boardNote.textContent = frozen ? TEXTS.boardFrozen : '';
  }

  /** Ödül kartları: en değerliden başlayarak eşik ve stokla. */
  function prizeCardNodes(settings, stocks) {
    return PRIZE_IDS.filter((id) => settings.prizes[id] > 0).map((id) => {
      const stock = stocks[id];
      const icon = PRIZE_ICONS[id];
      const pct = stock.total > 0 ? Math.round((stock.remaining / stock.total) * 100) : 0;
      return h(
        'div',
        { class: `prize-card prize-card-${id}${stock.soldOut ? ' is-sold-out' : ''}` },
        icon.pad
          ? h('span', { class: 'prize-icon pad-icon', 'aria-hidden': 'true' })
          : h('img', { class: 'prize-icon', src: icon.src, alt: '', draggable: 'false' }),
        h(
          'div',
          { class: 'prize-body' },
          h('h3', {}, h('span', { text: TEXTS.prizeNames[id] }), h('span', { class: 'prize-threshold', text: TEXTS.prizeRule(stock.threshold) })),
          stock.soldOut
            ? h('p', { class: 'stock stock-out', text: TEXTS.prizeSoldOut(TEXTS.prizeNames[id]) })
            : h(
                'div',
                { class: 'stock-wrap' },
                h('div', { class: 'stock-bar' }, h('i', { style: `width:${pct}%` })),
                h('p', { class: 'stock', text: TEXTS.prizeStock(stock.remaining, stock.total) }),
              ),
        ),
      );
    });
  }

  function renderPrizes(settings, stocks) {
    el.prizeCards.replaceChildren(...prizeCardNodes(settings, stocks));
    el.prizesMobile.replaceChildren(...prizeCardNodes(settings, stocks));
    // Bekleme ekranında en kolay ulaşılabilir (stokta kalan) ödülün eşiği
    const open = PRIZE_IDS.map((id) => stocks[id]).filter((st) => st.total > 0 && !st.soldOut);
    const easiest = open.length ? Math.min(...open.map((st) => st.threshold)) : null;
    el.attractPrize.textContent = easiest != null ? TEXTS.attractPrizeLine(easiest) : '';
    el.attractPrize.hidden = easiest == null;
  }

  // ---- Katılım şartları ----

  const qrCache = new Map();
  function qrNode(text, label) {
    const key = `${text}|${label}`;
    if (!qrCache.has(key)) {
      try {
        qrCache.set(key, createQRSvg(text, { label }));
      } catch {
        qrCache.set(key, null);
      }
    }
    const node = qrCache.get(key);
    return node ? node.cloneNode(true) : null;
  }
  let joinKey = null;

  /** QR kodlarını ve metinleri ayarlara göre çizer. */
  function renderJoin(req) {
    const enabled = !!req.enabled;
    el.joinPanel.hidden = !enabled;
    el.body.classList.toggle('has-join', enabled);
    el.howto.hidden = enabled;
    el.socialLabel.textContent = enabled ? TEXTS.socialLabelX : TEXTS.socialLabel;
    el.consentText.textContent = enabled ? TEXTS.consentX : TEXTS.consent;
    el.prizeShow.textContent = enabled ? TEXTS.prizeShowX : TEXTS.prizeShow;
    const key = JSON.stringify([enabled, req.xHandle, req.whatsappUrl]);
    if (key === joinKey) return;
    joinKey = key;
    const handle = String(req.xHandle || '').replace(/^@+/, '');
    const xUrl = `https://x.com/${handle}`;
    const xLabel = TEXTS.joinX(handle);
    el.joinXText.textContent = xLabel;
    el.joinMiniXText.textContent = `@${handle}`;
    const wa = String(req.whatsappUrl || '').trim();
    const missing = () => h('div', { class: 'qr-missing', text: TEXTS.joinNoLink });
    el.joinQrX.replaceChildren(qrNode(xUrl, xLabel) || missing());
    el.joinMiniX.replaceChildren(qrNode(xUrl, xLabel) || missing());
    el.joinQrWa.replaceChildren((wa && qrNode(wa, TEXTS.joinWhatsapp)) || missing());
    el.joinMiniWa.replaceChildren((wa && qrNode(wa, TEXTS.joinWhatsapp)) || missing());
    el.joinWaSub.textContent = wa ? TEXTS.joinScan : '';
  }

  // ---- Kayıt ----

  function resetRegister() {
    el.nick.value = '';
    el.social.value = '';
    el.consent.checked = false;
    el.registerError.textContent = '';
    setRegisterMode({ mode: 'new' });
  }

  /**
   * mode: 'new' | 'returning' | 'blocked'
   */
  function setRegisterMode({ mode, nick = '', remaining = 0, message = '' }) {
    const returning = mode !== 'new';
    el.newFields.hidden = returning;
    el.returningBox.hidden = !returning;
    el.registerSubmit.disabled = mode === 'blocked';
    el.registerSubmit.textContent = mode === 'returning' ? TEXTS.returningYes : TEXTS.continue;
    if (returning) {
      el.returningTitle.textContent = TEXTS.returningTitle(nick);
      el.returningText.textContent = mode === 'returning' ? TEXTS.returningAsk : message;
      el.returningPlays.textContent = mode === 'returning' ? TEXTS.remainingPlays(remaining) : '';
    }
  }

  function setRegisterError(message) {
    el.registerError.textContent = message || '';
  }

  // ---- Ödül kodu ----

  function showCode(player, remaining) {
    el.codeTitle.textContent = TEXTS.codeTitle(player.nick);
    el.codeDigits.textContent = player.code;
    el.codePlays.textContent = TEXTS.remainingPlays(remaining);
  }

  // ---- Oyun sonu ----

  function showOver(m) {
    el.overScore.textContent = String(m.score);
    el.overNewBest.hidden = !m.newBest;
    const stats = [];
    const stat = (label, value) => stats.push(h('div', { class: 'stat' }, h('dt', { text: label }), h('dd', { text: value })));
    if (!m.testMode) {
      stat(TEXTS.overBest, String(m.bestScore));
      if (m.rank) stat(TEXTS.overRank, TEXTS.overRankValue(m.rank, m.total));
      stat(TEXTS.overRemaining, String(m.remaining));
      stat(TEXTS.overCode, m.code);
    }
    el.overStats.replaceChildren(...stats);
    const lines = [].concat(m.prizeText || []).filter(Boolean);
    el.overPrize.hidden = !lines.length;
    el.overPrize.replaceChildren(...lines.map((t) => h('span', { class: 'over-prize-line', text: t })));
    el.overPrize.className = `over-prize${m.prizeClass ? ` ${m.prizeClass}` : ''}`;
    el.overNote.textContent = m.note || '';
    el.overAgain.hidden = !m.canReplay;
    el.overAgain.textContent = m.testMode ? TEXTS.again : TEXTS.againWithCount(m.remaining);
    el.overKeyHint.hidden = !m.canReplay;
  }

  function startIdleBar(ms) {
    const bar = el.overIdle;
    bar.style.transition = 'none';
    bar.style.transform = 'scaleX(1)';
    void bar.offsetWidth;
    bar.style.transition = `transform ${ms}ms linear`;
    bar.style.transform = 'scaleX(0)';
  }

  // ---- Ödül ekranı ----

  function showPrize({ prizeId, nick, code }) {
    el.prizeName.textContent = TEXTS.prizeWon(TEXTS.prizeNames[prizeId]);
    el.prizeScreen.dataset.prize = prizeId;
    el.prizeNick.textContent = nick;
    el.prizeCode.textContent = code;
    el.prizeScreen.hidden = false;
    el.body.classList.add('has-fullscreen');
  }

  function hidePrize() {
    el.prizeScreen.hidden = true;
    el.body.classList.toggle('has-fullscreen', !el.finalScreen.hidden);
  }

  // ---- Final ekranı ----

  /** Final ekranı: en yüksek skorlu ilk 3 kürsüde, sonrakiler listede; kazandıkları ödüllerle. */
  function renderFinal(results) {
    const tag = (r) => (r.prize ? h('span', { class: `tag tag-${r.prize}`, text: TEXTS.prizeTags[r.prize] }) : null);
    const top = results.slice(0, 3);
    // Kürsü sırası: 2 - 1 - 3
    const order = [top[1], top[0], top[2]].filter(Boolean);
    el.podium.replaceChildren(
      ...order.map((r) =>
        h(
          'div',
          { class: `podium-slot podium-${r.rank}` },
          h('div', { class: 'podium-who' }, h('span', { class: 'podium-nick', text: r.nick }), h('span', { class: 'podium-score', text: `${r.bestScore} ${TEXTS.scoreLabel}` }), h('span', { class: 'podium-code', text: `#${r.code}` })),
          h('div', { class: 'podium-block' }, h('span', { class: 'podium-rank', text: String(r.rank) }), tag(r)),
        ),
      ),
    );
    el.finalList.replaceChildren(
      ...results.slice(3).map((r) =>
        h(
          'li',
          { class: `final-row${r.prize ? ` prize-${r.prize}` : ''}` },
          h('span', { class: 'rank', text: String(r.rank) }),
          h('span', { class: 'nick', text: r.nick }),
          h('span', { class: 'code', text: `#${r.code}` }),
          h('span', { class: 'pts', text: String(r.bestScore) }),
          tag(r) || h('span', { class: 'tag tag-none' }),
        ),
      ),
    );
    el.finalEmpty.hidden = results.length > 0;
  }

  function showFinal(visible) {
    el.finalScreen.hidden = !visible;
    el.body.classList.toggle('has-fullscreen', visible || !el.prizeScreen.hidden);
  }

  function hideLoading() {
    el.body.classList.remove('is-loading');
    el.loading.hidden = true;
  }

  // ---- Diyalog ----

  /**
   * Onay / PIN diyaloğu. input verilirse girilen değeri, yoksa true/false döndürür.
   * @returns {Promise<boolean|string|null>}
   */
  function dialog({ title, message = '', confirmText = 'Tamam', cancelText = 'Vazgeç', danger = false, input = null }) {
    return new Promise((resolve) => {
      const previous = document.activeElement;
      const field = input
        ? h('input', {
            class: 'input dialog-input',
            type: input.type || 'text',
            inputmode: input.inputmode || null,
            placeholder: input.placeholder || '',
            autocomplete: 'off',
          })
        : null;
      const close = (value) => {
        overlay.remove();
        document.removeEventListener('keydown', onKey, true);
        if (previous && previous.focus) previous.focus({ preventScroll: true });
        resolve(value);
      };
      const ok = h('button', { class: `btn ${danger ? 'btn-danger' : 'btn-primary'}`, type: 'submit', text: confirmText });
      const cancel = cancelText ? h('button', { class: 'btn btn-ghost', type: 'button', text: cancelText, onclick: () => close(input ? null : false) }) : null;
      const form = h(
        'form',
        { class: 'dialog', role: 'dialog', 'aria-modal': 'true' },
        h('h3', { class: 'dialog-title', text: title }),
        message ? h('p', { class: 'dialog-message', text: message }) : null,
        field,
        h('div', { class: 'dialog-actions' }, cancel, ok),
      );
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        close(input ? field.value : true);
      });
      const overlay = h('div', { class: 'dialog-overlay' }, form);
      const onKey = (e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          close(input ? null : false);
        }
      };
      document.addEventListener('keydown', onKey, true);
      el.dialogRoot.append(overlay);
      (field || ok).focus();
    });
  }

  return {
    el,
    layout,
    showScreen,
    get screen() {
      return current;
    },
    setHud,
    setHint,
    setScore,
    setTestBadge,
    setMute,
    renderBoard,
    renderPrizes,
    renderJoin,
    resetRegister,
    setRegisterMode,
    setRegisterError,
    showCode,
    showOver,
    startIdleBar,
    showPrize,
    hidePrize,
    renderFinal,
    showFinal,
    hideLoading,
    dialog,
  };
}
