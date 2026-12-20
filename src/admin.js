// Yönetici paneli: Ctrl+Shift+Y ya da logoya 3 sn basılı tutunca açılır, PIN ister.

import { ADMIN_PIN, DEFAULT_SETTINGS, EDITABLE_SETTINGS, DIFFICULTY_PRESETS, PRIZE_IDS, TEXTS, getPath, matchPreset } from './config.js';
import * as P from './prizes.js';
import { exportJSON, parseImport, toCSV } from './store.js';
import { h } from './ui.js';

const TABS = [
  ['players', 'Oyuncular'],
  ['competition', 'Yarışma'],
  ['settings', 'Ayarlar'],
  ['data', 'Veri'],
];

function fmtTime(ts) {
  if (!ts) return '—';
  return new Date(ts).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function stamp(now = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}`;
}

function download(filename, text, mime) {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: filename, style: 'display:none' });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/**
 * @param {object} deps
 * @param {HTMLElement} deps.root
 * @param {ReturnType<import('./store.js').createStore>} deps.store
 * @param {ReturnType<import('./ui.js').createUI>} deps.ui
 * @param {() => object} deps.getSettings
 * @param {object} deps.hooks onOpen, onClose, onChanged(kind)
 */
export function createAdmin({ root, store, ui, getSettings, hooks }) {
  let isOpen = false;
  let unlocked = false;
  let tab = 'players';
  let search = '';
  let failed = 0;
  let lockedUntil = 0;
  let content = null;
  let header = null;
  let playersList = null;

  store.subscribe(() => {
    if (!isOpen || !unlocked) return;
    renderHeader();
    if (tab === 'players') renderPlayersList();
    else if (tab === 'competition' || tab === 'data') renderTab();
  });

  function open() {
    if (isOpen) return;
    isOpen = true;
    unlocked = false;
    root.hidden = false;
    document.body.classList.add('admin-open');
    hooks.onOpen();
    renderPin();
  }

  function close() {
    if (!isOpen) return;
    isOpen = false;
    unlocked = false;
    root.hidden = true;
    root.replaceChildren();
    document.body.classList.remove('admin-open');
    hooks.onClose();
  }

  // ---- PIN ----

  function renderPin() {
    let value = '';
    const dots = h('div', { class: 'pin-dots', 'aria-hidden': 'true' });
    const error = h('p', { class: 'form-error', role: 'alert' });
    const input = h('input', {
      class: 'pin-input',
      type: 'password',
      inputmode: 'numeric',
      autocomplete: 'off',
      maxlength: '12',
      'aria-label': 'PIN',
    });
    const updateDots = () => {
      dots.replaceChildren(...Array.from({ length: Math.max(4, value.length) }, (_, i) => h('span', { class: i < value.length ? 'on' : '' })));
    };
    const submit = () => {
      if (Date.now() < lockedUntil) {
        error.textContent = `Çok fazla hatalı deneme. ${Math.ceil((lockedUntil - Date.now()) / 1000)} sn bekle.`;
        return;
      }
      if (value === ADMIN_PIN) {
        failed = 0;
        unlocked = true;
        renderMain();
        return;
      }
      failed += 1;
      if (failed >= 5) {
        lockedUntil = Date.now() + 30000;
        failed = 0;
      }
      value = '';
      input.value = '';
      updateDots();
      error.textContent = 'PIN hatalı.';
      card.classList.remove('shake');
      void card.offsetWidth;
      card.classList.add('shake');
      input.focus();
    };
    input.addEventListener('input', () => {
      value = input.value.replace(/\D/g, '');
      input.value = value;
      updateDots();
      error.textContent = '';
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') submit();
    });
    const press = (k) => {
      if (k === 'del') value = value.slice(0, -1);
      else if (k === 'ok') return submit();
      else if (value.length < 12) value += k;
      input.value = value;
      updateDots();
      error.textContent = '';
    };
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'ok'];
    const pad = h(
      'div',
      { class: 'pin-pad' },
      keys.map((k) =>
        h('button', {
          type: 'button',
          class: `pin-key${k === 'ok' ? ' pin-ok' : ''}`,
          text: k === 'del' ? '⌫' : k === 'ok' ? 'Gir' : k,
          'aria-label': k === 'del' ? 'Sil' : k === 'ok' ? 'Gir' : k,
          onclick: () => press(k),
        }),
      ),
    );
    const card = h(
      'div',
      { class: 'admin-pin-card' },
      h('h2', { text: 'Yönetici paneli' }),
      h('p', { class: 'muted', text: 'PIN gir' }),
      input,
      dots,
      error,
      pad,
      h('button', { type: 'button', class: 'btn btn-ghost', text: 'Kapat', onclick: close }),
    );
    updateDots();
    root.replaceChildren(h('div', { class: 'admin-pin' }, card));
    input.focus();
  }

  // ---- Ana görünüm ----

  function renderMain() {
    header = h('div', { class: 'admin-status' });
    const tabs = h(
      'nav',
      { class: 'admin-tabs', role: 'tablist' },
      TABS.map(([id, label]) =>
        h('button', {
          type: 'button',
          role: 'tab',
          class: `admin-tab${tab === id ? ' is-active' : ''}`,
          'aria-selected': String(tab === id),
          text: label,
          onclick: () => {
            tab = id;
            renderMain();
          },
        }),
      ),
    );
    content = h('div', { class: 'admin-content' });
    root.replaceChildren(
      h(
        'div',
        { class: 'admin-shell' },
        h(
          'header',
          { class: 'admin-header' },
          h('h2', { text: 'Uçan Blok · Yönetici' }),
          header,
          h('button', { type: 'button', class: 'btn btn-ghost btn-small', text: 'Kapat (Esc)', onclick: close }),
        ),
        tabs,
        content,
      ),
    );
    renderHeader();
    renderTab();
  }

  function renderHeader() {
    if (!header) return;
    const state = store.state;
    const settings = getSettings();
    const stocks = P.allStock(state, settings);
    const chips = [
      h('span', { class: 'chip', text: `${state.players.length} oyuncu` }),
      h('span', { class: 'chip', text: `${state.rounds.length} tur` }),
      ...PRIZE_IDS.filter((id) => stocks[id].total > 0).map((id) =>
        h('span', { class: `chip${stocks[id].soldOut ? ' chip-warn' : ''}`, text: `${TEXTS.prizeNames[id]} ${stocks[id].remaining}/${stocks[id].total}` }),
      ),
      state.competition.finished ? h('span', { class: 'chip chip-warn', text: 'Yarışma bitti' }) : h('span', { class: 'chip chip-ok', text: 'Yarışma sürüyor' }),
      state.testMode ? h('span', { class: 'chip chip-test', text: 'TEST MODU' }) : null,
      store.lastError ? h('span', { class: 'chip chip-warn', text: 'Kayıt hatası!' }) : null,
    ];
    header.replaceChildren(...chips.filter(Boolean));
  }

  function renderTab() {
    if (!content) return;
    if (tab === 'players') renderPlayers();
    else if (tab === 'settings') renderSettings();
    else if (tab === 'competition') renderCompetition();
    else renderData();
  }

  // ---- Oyuncular ----

  function renderPlayers() {
    const input = h('input', {
      class: 'input admin-search',
      type: 'search',
      placeholder: 'Takma ad, kod ya da sosyal hesap ara…',
      value: search,
      autocomplete: 'off',
    });
    input.addEventListener('input', () => {
      search = input.value;
      renderPlayersList();
    });
    playersList = h('div', { class: 'admin-table-wrap' });
    content.replaceChildren(h('div', { class: 'admin-toolbar' }, input), playersList);
    renderPlayersList();
    input.focus();
  }

  async function act(fn, confirmOpts) {
    if (confirmOpts) {
      const ok = await ui.dialog(confirmOpts);
      if (!ok) return;
    }
    const next = fn(store.state);
    if (next && next !== store.state) store.commit(next);
    hooks.onChanged('players');
  }

  function renderPlayersList() {
    if (!playersList) return;
    const state = store.state;
    const settings = getSettings();
    const board = P.leaderboard(state);
    const rankOf = new Map(board.map((e) => [e.playerId, e]));
    const q = search.trim().toLocaleLowerCase('tr-TR').replace(/^[@#]/, '');
    const players = state.players
      .filter((p) => !q || p.key.includes(q) || p.code.includes(q) || (p.social || '').toLowerCase().includes(q))
      .sort((a, b) => {
        const ra = rankOf.get(a.id)?.rank ?? Infinity;
        const rb = rankOf.get(b.id)?.rank ?? Infinity;
        return ra - rb || b.createdAt - a.createdAt;
      });

    if (!players.length) {
      playersList.replaceChildren(h('p', { class: 'muted admin-empty', text: state.players.length ? 'Eşleşen oyuncu yok.' : 'Henüz kayıtlı oyuncu yok.' }));
      return;
    }

    const rows = players.map((p) => {
      const entry = rankOf.get(p.id);
      const won = P.playerPrizes(p);
      const prizeCells = won.map((w) =>
        h('span', {
          class: `pill ${p.disqualified && !w.deliveredAt ? 'pill-muted' : w.deliveredAt ? 'pill-ok' : 'pill-wait'}`,
          text: `${TEXTS.prizeNames[w.id]} (${w.score}): ${w.deliveredAt ? 'teslim edildi' : p.disqualified ? 'iptal (diskalifiye)' : 'teslim bekliyor'}`,
        }),
      );

      const actions = [
        h('button', {
          type: 'button',
          class: 'btn btn-small',
          text: '+1 hak',
          onclick: () => act((s) => P.grantExtraPlays(s, p.id, 1)),
        }),
      ];
      for (const w of won) {
        if (p.disqualified && !w.deliveredAt) continue;
        const name = TEXTS.prizeNames[w.id];
        const delivered = !!w.deliveredAt;
        actions.push(
          h('button', {
            type: 'button',
            class: `btn btn-small ${delivered ? 'btn-ghost' : 'btn-primary'}`,
            text: delivered ? `${name} teslimini geri al` : `${name} teslim edildi`,
            onclick: () => act((s) => P.markDelivered(s, p.id, w.id, !delivered)),
          }),
        );
      }
      actions.push(
        h('button', {
          type: 'button',
          class: 'btn btn-small btn-ghost',
          text: p.disqualified ? 'Diskalifiyeyi kaldır' : 'Diskalifiye et',
          onclick: () =>
            act((s) => P.setDisqualified(s, p.id, !p.disqualified), {
              title: p.disqualified ? 'Diskalifiye kaldırılsın mı?' : 'Diskalifiye edilsin mi?',
              message: p.disqualified
                ? `${p.nick} tekrar liderlik tablosunda görünecek ve teslim edilmemiş ödülleri geri gelecek.`
                : `${p.nick} liderlik tablosundan çıkarılır, oynayamaz; teslim edilmemiş ödülleri stoğa döner. Bu işlem geri alınabilir.`,
              confirmText: p.disqualified ? 'Kaldır' : 'Diskalifiye et',
              danger: !p.disqualified,
            }),
        }),
        h('button', {
          type: 'button',
          class: 'btn btn-small btn-danger',
          text: 'Sil',
          onclick: () =>
            act((s) => P.deletePlayer(s, p.id), {
              title: `${p.nick} silinsin mi?`,
              message: 'Oyuncu ve bütün turları kalıcı olarak silinir. Teslim bekleyen ödüller stoğa döner, teslim edilmişler dönmez. Bu işlem geri alınamaz.',
              confirmText: 'Sil',
              danger: true,
            }),
        }),
      );

      return h(
        'tr',
        { class: p.disqualified ? 'is-dq' : '' },
        h('td', { class: 'num', text: entry ? String(entry.rank) : '—' }),
        h('td', {}, h('strong', { text: p.nick }), p.disqualified ? h('span', { class: 'pill pill-danger', text: 'Diskalifiye' }) : null),
        h('td', { text: p.social ? `@${p.social}` : '—' }),
        h('td', { class: 'mono', text: p.code }),
        h('td', { class: 'num', text: p.bestScore == null ? '—' : String(p.bestScore) }),
        h('td', { class: 'num', text: `${p.playsUsed} / ${P.remainingPlays(p, settings)}${p.extraPlays ? ` (+${p.extraPlays})` : ''}` }),
        h('td', {}, h('div', { class: 'pills' }, prizeCells.length ? prizeCells : h('span', { class: 'muted', text: '—' }))),
        h('td', {}, h('div', { class: 'actions-cell' }, actions)),
      );
    });

    playersList.replaceChildren(
      h(
        'table',
        { class: 'admin-table' },
        h(
          'thead',
          {},
          h(
            'tr',
            {},
            ['Sıra', 'Takma ad', 'X / sosyal', 'Kod', 'En iyi', 'Oynadı / Kalan', 'Ödüller', 'İşlemler'].map((t) => h('th', { text: t })),
          ),
        ),
        h('tbody', {}, rows),
      ),
    );
  }

  // ---- Ayarlar ----

  function renderSettings() {
    const settings = getSettings();
    const fields = [];
    const byPath = new Map();
    const groups = new Map();
    for (const def of EDITABLE_SETTINGS) {
      if (!groups.has(def.group)) groups.set(def.group, []);
      const value = getPath(settings, def.path);
      const defValue = getPath(DEFAULT_SETTINGS, def.path);
      let input;
      if (def.type === 'bool') {
        input = h('input', { type: 'checkbox', class: 'switch' });
        input.checked = !!value;
      } else if (def.type === 'text') {
        input = h('input', { type: 'text', class: 'input input-text', value: String(value ?? ''), autocomplete: 'off', spellcheck: 'false' });
      } else {
        input = h('input', {
          type: 'number',
          class: 'input input-num',
          step: def.type === 'int' ? '1' : 'any',
          min: String(def.min),
          max: String(def.max),
          value: String(value),
        });
      }
      fields.push({ def, input });
      byPath.set(def.path, input);
      const defText = def.type === 'bool' ? (defValue ? 'açık' : 'kapalı') : def.type === 'text' ? defValue || 'boş' : defValue;
      groups.get(def.group).push(
        h(
          'label',
          { class: `setting${def.type === 'bool' ? ' setting-bool' : ''}${def.type === 'text' ? ' setting-text' : ''}` },
          h('span', { class: 'setting-label', text: def.label }),
          input,
          h('span', { class: 'setting-default', text: def.hint ? `${def.hint} Varsayılan: ${defText}` : `varsayılan: ${defText}` }),
        ),
      );
    }
    const error = h('p', { class: 'form-error', role: 'alert' });
    const saved = h('p', { class: 'ok-text', role: 'status' });

    // ---- Zorluk seviyesi: hız/boşluk ve ödül eşiklerini birlikte doldurur ----
    const presetNote = h('p', { class: 'muted' });
    const currentId = matchPreset(settings);
    const presetButtons = DIFFICULTY_PRESETS.map((preset) =>
      h('button', {
        type: 'button',
        class: `btn btn-small ${preset.id === currentId ? 'btn-primary' : 'btn-ghost'}`,
        'aria-pressed': String(preset.id === currentId),
        text: preset.label,
        onclick: () => {
          for (const [path, v] of Object.entries(preset.values)) {
            const input = byPath.get(path);
            if (input) input.value = String(v);
          }
          presetButtons.forEach((b) => {
            const on = b === presetButtons[DIFFICULTY_PRESETS.indexOf(preset)];
            b.className = `btn btn-small ${on ? 'btn-primary' : 'btn-ghost'}`;
            b.setAttribute('aria-pressed', String(on));
          });
          const v = preset.values;
          const list = [...PRIZE_IDS].reverse().map((id) => `${TEXTS.prizeNames[id].toLocaleLowerCase('tr-TR')} ${v[`prizes.${id}Threshold`]}`).join(', ');
          presetNote.textContent = `${preset.label}: ${preset.note} Eşikler: ${list} blok. Uygulamak için Kaydet'e bas.`;
          saved.textContent = '';
        },
      }),
    );
    if (currentId) {
      const preset = DIFFICULTY_PRESETS.find((x) => x.id === currentId);
      presetNote.textContent = `Şu an: ${preset.label}. ${preset.note}`;
    } else {
      presetNote.textContent = 'Şu an: Özel (zorluk ya da eşikler elle değiştirilmiş).';
    }
    const presetSection = h(
      'section',
      { class: 'admin-section' },
      h('h3', { text: 'Zorluk seviyesi' }),
      h('p', { class: 'muted', text: 'Seviye seçince oyunun hızı, boşlukları ve ödül eşikleri birlikte değişir. Eşikler her seviye için simülasyonla ayarlandı (~300 oyuncuda stoklar yetecek şekilde).' }),
      h('div', { class: 'admin-actions' }, presetButtons),
      presetNote,
    );

    const save = () => {
      const overrides = {};
      for (const { def, input } of fields) {
        let value;
        if (def.type === 'bool') value = input.checked;
        else if (def.type === 'text') {
          value = String(input.value).trim();
          if (def.path === 'requirements.xHandle') value = value.replace(/^@+/, '');
          if (def.pattern && !new RegExp(def.pattern).test(value)) {
            error.textContent = `"${def.label}" geçersiz. ${def.hint || ''}`;
            input.focus();
            return;
          }
        } else {
          value = Number(String(input.value).replace(',', '.'));
          if (!Number.isFinite(value)) {
            error.textContent = `"${def.label}" geçerli bir sayı değil.`;
            input.focus();
            return;
          }
          if (def.type === 'int') value = Math.round(value);
          if (value < def.min || value > def.max) {
            error.textContent = `"${def.label}" ${def.min} ile ${def.max} arasında olmalı.`;
            input.focus();
            return;
          }
        }
        if (value !== getPath(DEFAULT_SETTINGS, def.path)) overrides[def.path] = value;
      }
      const next = { ...overrides };
      const s = { ...DEFAULT_SETTINGS.difficulty };
      for (const [k, v] of Object.entries(next)) if (k.startsWith('difficulty.')) s[k.slice(11)] = v;
      if (s.speedMax < s.speedStart) {
        error.textContent = 'En yüksek hız başlangıç hızından küçük olamaz.';
        return;
      }
      if (s.gapMin > s.gapStart) {
        error.textContent = 'En küçük boşluk, başlangıç boşluğundan büyük olamaz.';
        return;
      }
      const pz = { ...DEFAULT_SETTINGS.prizes };
      for (const [k, v] of Object.entries(next)) if (k.startsWith('prizes.')) pz[k.slice(7)] = v;
      // Değer sırası (ucuzdan pahalıya): mousepad < şapka < mouse < termos
      const order = [...PRIZE_IDS].reverse();
      const inOrder = order.every((id, i) => i === 0 || pz[`${order[i - 1]}Threshold`] < pz[`${id}Threshold`]);
      const warn = inOrder
        ? ''
        : ` Dikkat: eşikler ${order.map((id) => TEXTS.prizeNames[id].toLocaleLowerCase('tr-TR')).join(' < ')} sırasında değil.`;
      error.textContent = '';
      store.update((d) => {
        d.overrides = next;
      });
      hooks.onChanged('settings');
      saved.textContent = `Kaydedildi. Fizik ve zorluk ayarları bir sonraki turda geçerli olur.${warn}`;
      renderHeader();
      renderSettingsKeepMessage(saved.textContent);
    };

    const resetDefaults = async () => {
      const ok = await ui.dialog({
        title: 'Varsayılanlara dönülsün mü?',
        message: 'Panelden yapılan bütün ayar değişiklikleri silinir; config.js değerleri (Normal seviye) kullanılır.',
        confirmText: 'Varsayılanlara dön',
      });
      if (!ok) return;
      store.update((d) => {
        d.overrides = {};
      });
      hooks.onChanged('settings');
      renderSettings();
    };

    content.replaceChildren(
      presetSection,
      h(
        'div',
        { class: 'settings-grid' },
        [...groups.entries()].map(([name, items]) => h('fieldset', { class: 'setting-group' }, h('legend', { text: name }), items)),
      ),
      error,
      saved,
      h(
        'div',
        { class: 'admin-actions' },
        h('button', { type: 'button', class: 'btn btn-ghost', text: 'Varsayılanlara dön', onclick: resetDefaults }),
        h('button', { type: 'button', class: 'btn btn-primary', text: 'Kaydet', onclick: save }),
      ),
    );
  }

  /** Kaydettikten sonra seviye düğmeleri güncel görünsün, mesaj kaybolmasın. */
  function renderSettingsKeepMessage(message) {
    renderSettings();
    const ok = content.querySelector('.ok-text');
    if (ok) ok.textContent = message;
  }

  // ---- Yarışma ----

  function renderCompetition() {
    const state = store.state;
    const settings = getSettings();
    const finished = state.competition.finished;
    const winners = P.prizeWinners(state);
    const stats = P.thresholdStats(state, settings);
    const stocks = P.allStock(state, settings);
    const testToggle = h('input', { type: 'checkbox', class: 'switch' });
    testToggle.checked = state.testMode;
    testToggle.addEventListener('change', () => {
      store.update((d) => {
        d.testMode = testToggle.checked;
      });
      hooks.onChanged('testMode');
    });

    const finishBtn = finished
      ? h('button', {
          type: 'button',
          class: 'btn btn-ghost',
          text: 'Geri al (yarışmayı yeniden aç)',
          onclick: async () => {
            const ok = await ui.dialog({
              title: 'Yarışma yeniden açılsın mı?',
              message: 'Tablo çözülür, final ekranı kapanır ve oyuncular tekrar oynayabilir.',
              confirmText: 'Yeniden aç',
            });
            if (!ok) return;
            store.commit(P.reopenCompetition(store.state));
            hooks.onChanged('competition');
          },
        })
      : h('button', {
          type: 'button',
          class: 'btn btn-danger',
          text: 'Yarışmayı bitir',
          onclick: async () => {
            const ok = await ui.dialog({
              title: 'Yarışma bitirilsin mi?',
              message: 'Liderlik tablosu dondurulur, yeni tur oynanmaz ve final ekranı açılır. Kazanılmış ödüller aynen kalır. Bu işlem geri alınabilir.',
              confirmText: 'Yarışmayı bitir',
              danger: true,
            });
            if (!ok) return;
            store.commit(P.finishCompetition(store.state));
            hooks.onChanged('competition');
          },
        });

    const statRows = stats.map((t) =>
      h(
        'tr',
        {},
        h('td', {}, h('span', { class: `tag tag-${t.id}`, text: TEXTS.prizeTags[t.id] })),
        h('td', { class: 'num', text: String(t.threshold) }),
        h('td', { class: 'num', text: `${stocks[t.id].remaining} / ${stocks[t.id].total}` }),
        h('td', { class: 'num', text: String(stocks[t.id].awarded) }),
        h('td', { class: 'num', text: t.players ? `${t.reached} / ${t.players} (%${Math.round((t.reached / t.players) * 100)})` : '—' }),
      ),
    );

    const winnerRows = winners.map((w) =>
      h(
        'tr',
        { class: w.disqualified ? 'is-dq' : '' },
        h('td', {}, h('span', { class: `tag tag-${w.prize}`, text: TEXTS.prizeTags[w.prize] })),
        h('td', {}, h('strong', { text: w.nick })),
        h('td', { text: w.social ? `@${w.social}` : '—' }),
        h('td', { class: 'mono', text: w.code }),
        h('td', { class: 'num', text: String(w.score) }),
        h('td', { text: fmtTime(w.wonAt) }),
        h(
          'td',
          {},
          w.disqualified && !w.delivered
            ? h('span', { class: 'muted', text: 'Diskalifiye, iptal' })
            : h('button', {
                type: 'button',
                class: `btn btn-small ${w.delivered ? 'btn-ghost' : 'btn-primary'}`,
                text: w.delivered ? 'Teslim edildi ✓' : 'Teslim edildi olarak işaretle',
                onclick: () => act((s) => P.markDelivered(s, w.playerId, w.prize, !w.delivered)),
              }),
        ),
      ),
    );

    content.replaceChildren(
      h(
        'section',
        { class: 'admin-section' },
        h('h3', { text: 'Durum' }),
        h(
          'p',
          { text: finished ? `Yarışma ${fmtTime(state.competition.finishedAt)} itibarıyla bitti. Tablo donduruldu.` : 'Yarışma sürüyor. Ödüller eşiği geçene anında veriliyor.' },
        ),
        h(
          'div',
          { class: 'admin-actions' },
          finishBtn,
          finished
            ? h('button', { type: 'button', class: 'btn btn-primary', text: 'Final ekranına git', onclick: close })
            : null,
        ),
      ),
      h(
        'section',
        { class: 'admin-section' },
        h('h3', { text: 'Test modu' }),
        h(
          'label',
          { class: 'setting setting-bool' },
          h('span', { class: 'setting-label', text: 'Test modu açık (turlar kaydedilmez, ödül verilmez, kayıt ve katılım adımları atlanır)' }),
          testToggle,
        ),
      ),
      h(
        'section',
        { class: 'admin-section' },
        h('h3', { text: 'Eşikler ve stok' }),
        h('p', { class: 'muted', text: 'Son sütun: en iyi skoru eşiği geçen oyuncu sayısı. Ödüller çok hızlı ya da hiç gitmiyorsa Ayarlar\'dan zorluk seviyesini ya da eşikleri değiştir.' }),
        h(
          'table',
          { class: 'admin-table' },
          h('thead', {}, h('tr', {}, ['Ödül', 'Eşik (blok)', 'Kalan stok', 'Kazanan', 'Eşiği geçen oyuncu'].map((t) => h('th', { text: t })))),
          h('tbody', {}, statRows),
        ),
      ),
      h(
        'section',
        { class: 'admin-section' },
        h('h3', { text: `Ödül kazananlar (${winners.length})` }),
        h('p', { class: 'muted', text: 'Teslim etmeden önce: ödül kodunu, X takibini ve WhatsApp grup üyeliğini kontrol et.' }),
        winners.length
          ? h(
              'table',
              { class: 'admin-table' },
              h('thead', {}, h('tr', {}, ['Ödül', 'Takma ad', 'X', 'Kod', 'Skor', 'Zaman', 'Teslim'].map((t) => h('th', { text: t })))),
              h('tbody', {}, winnerRows),
            )
          : h('p', { class: 'muted', text: 'Henüz ödül kazanan yok.' }),
      ),
    );
  }

  // ---- Veri ----

  function renderData() {
    const state = store.state;
    const backup = store.readBackup();
    const fileInput = h('input', { type: 'file', accept: 'application/json,.json', style: 'display:none' });
    fileInput.addEventListener('change', async () => {
      const file = fileInput.files && fileInput.files[0];
      fileInput.value = '';
      if (!file) return;
      let next;
      try {
        next = parseImport(await file.text());
      } catch (err) {
        await ui.dialog({ title: 'Yedek okunamadı', message: err.message, confirmText: 'Tamam', cancelText: '' });
        return;
      }
      const ok = await ui.dialog({
        title: 'Yedekten geri yüklensin mi?',
        message: `"${file.name}" içinde ${next.players.length} oyuncu ve ${next.rounds.length} tur var. Şu anki bütün veriler bu yedekle değiştirilecek.`,
        confirmText: 'Geri yükle',
        danger: true,
      });
      if (!ok) return;
      store.replace(next);
      hooks.onChanged('data');
      await ui.dialog({ title: 'Geri yüklendi', message: `${next.players.length} oyuncu yüklendi.`, confirmText: 'Tamam', cancelText: '' });
    });

    const exportCsv = () => download(`ucan-blok-oyuncular-${stamp()}.csv`, toCSV(store.state, getSettings()), 'text/csv;charset=utf-8');
    const exportJson = () => download(`ucan-blok-yedek-${stamp()}.json`, exportJSON(store.state), 'application/json');

    const restoreAuto = async () => {
      const b = store.readBackup();
      if (!b) return;
      const ok = await ui.dialog({
        title: 'Otomatik yedeğe dönülsün mü?',
        message: `${fmtTime(b.savedAt)} tarihli yedekte ${b.state.players.length} oyuncu var. Şu anki veriler bu yedekle değiştirilecek; yedekten sonraki turlar kaybolur.`,
        confirmText: 'Yedeğe dön',
        danger: true,
      });
      if (!ok) return;
      store.restoreBackup();
      hooks.onChanged('data');
    };

    const resetAll = async () => {
      const first = await ui.dialog({
        title: 'Her şey silinsin mi?',
        message: 'Bütün oyuncular, skorlar, ödül kayıtları, ayarlar ve otomatik yedek bu cihazdan silinecek. Önce CSV ve JSON yedeği indirmen önerilir.',
        confirmText: 'Devam',
        danger: true,
      });
      if (!first) return;
      const second = await ui.dialog({
        title: 'Emin misin?',
        message: 'Bu işlem GERİ ALINAMAZ.',
        confirmText: 'Evet, her şeyi sil',
        danger: true,
      });
      if (!second) return;
      const pin = await ui.dialog({
        title: 'PIN ile onayla',
        message: 'Silmek için yönetici PIN\'ini gir.',
        confirmText: 'Sil',
        danger: true,
        input: { type: 'password', inputmode: 'numeric', placeholder: 'PIN' },
      });
      if (pin == null) return;
      if (pin !== ADMIN_PIN) {
        await ui.dialog({ title: 'PIN hatalı', message: 'Hiçbir şey silinmedi.', confirmText: 'Tamam', cancelText: '' });
        return;
      }
      store.reset();
      hooks.onChanged('data');
      await ui.dialog({ title: 'Silindi', message: 'Bütün veriler silindi.', confirmText: 'Tamam', cancelText: '' });
    };

    const kb = Math.round(store.usageBytes() / 1024);
    const warn =
      store.loadedFrom === 'backup-after-error'
        ? h('p', { class: 'form-error', text: 'Ana kayıt okunamadı; veriler otomatik yedekten yüklendi.' })
        : '';

    content.replaceChildren(
      warn,
      h(
        'section',
        { class: 'admin-section' },
        h('h3', { text: 'Dışa aktar' }),
        h('p', { class: 'muted', text: 'CSV Excel\'de Türkçe karakterlerle açılır (UTF-8, noktalı virgül ayraçlı). JSON yedek, geri yükleme için her şeyi içerir.' }),
        h(
          'div',
          { class: 'admin-actions' },
          h('button', { type: 'button', class: 'btn btn-primary', text: 'CSV dışa aktar', onclick: exportCsv }),
          h('button', { type: 'button', class: 'btn btn-primary', text: 'JSON yedek indir', onclick: exportJson }),
        ),
      ),
      h(
        'section',
        { class: 'admin-section' },
        h('h3', { text: 'Geri yükle' }),
        h('p', { class: 'muted', text: `Otomatik yedek her 5 dakikada bir alınır. Son yedek: ${backup ? `${fmtTime(backup.savedAt)} (${backup.state.players.length} oyuncu)` : 'yok'}` }),
        h(
          'div',
          { class: 'admin-actions' },
          h('button', { type: 'button', class: 'btn btn-ghost', text: 'JSON yedekten geri yükle', onclick: () => fileInput.click() }),
          h('button', { type: 'button', class: 'btn btn-ghost', text: 'Otomatik yedeğe dön', disabled: !backup, onclick: restoreAuto }),
          h('button', {
            type: 'button',
            class: 'btn btn-ghost',
            text: 'Şimdi yedek al',
            onclick: () => {
              store.backup();
              renderData();
            },
          }),
          fileInput,
        ),
      ),
      h(
        'section',
        { class: 'admin-section' },
        h('h3', { text: 'Kayıt bilgisi' }),
        h(
          'ul',
          { class: 'info-list' },
          h('li', { text: `Oyuncu: ${state.players.length} · Tur: ${state.rounds.length}` }),
          h('li', { text: `Son değişiklik: ${fmtTime(state.updatedAt)}` }),
          h('li', { text: `Kullanılan alan: yaklaşık ${kb} KB (localStorage, anahtar "ucanblok:v1")` }),
          store.lastError ? h('li', { class: 'form-error', text: `Son kayıt hatası: ${store.lastError.message}` }) : null,
        ),
      ),
      h(
        'section',
        { class: 'admin-section danger-zone' },
        h('h3', { text: 'Her şeyi sıfırla' }),
        h('p', { class: 'muted', text: 'Etkinlik sonunda, verileri dışa aktardıktan sonra kullan. İki kez onay ve PIN ister.' }),
        h('div', { class: 'admin-actions' }, h('button', { type: 'button', class: 'btn btn-danger', text: 'Her şeyi sıfırla', onclick: resetAll })),
      ),
    );
  }

  return {
    open,
    close,
    get isOpen() {
      return isOpen;
    },
    handleEscape() {
      if (isOpen && !document.querySelector('.dialog-overlay')) close();
    },
  };
}
