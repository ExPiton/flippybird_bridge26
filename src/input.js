// Klavye, fare ve dokunmatik girişleri anlamlı eylemlere çevirir.
// Basılı tutmak tekrar tekrar zıplatmaz: her basış tek bir 'press' üretir.

const INTERACTIVE = 'button, input, select, textarea, a, label, [data-no-press], [data-admin-hold]';

function isTyping(target) {
  if (!target || !(target instanceof Element)) return false;
  return !!target.closest('input, textarea, select, [contenteditable="true"]');
}

/**
 * @param {HTMLElement} pressArea  tık/dokunma ile 'press' üreten alan (oyun sahnesi)
 * @param {(action: string, event: Event) => void} onAction
 *   action: 'press' | 'mute' | 'fullscreen' | 'admin' | 'enter' | 'escape'
 */
export function createInput(pressArea, onAction) {
  let spaceDown = false;

  function onKeyDown(e) {
    if (e.code === 'KeyY' && e.ctrlKey && e.shiftKey) {
      e.preventDefault();
      onAction('admin', e);
      return;
    }
    if (e.key === 'Escape') {
      onAction('escape', e);
      return;
    }
    if (isTyping(e.target)) return;
    // Klavyeyle (Tab) seçilmiş bir düğmeyi Boşluk tarayıcının kendisi tıklar.
    if ((e.code === 'Space' || e.code === 'Enter') && e.target instanceof Element && e.target.closest('button')) return;
    if (e.code === 'Space') {
      e.preventDefault();
      if (e.repeat || spaceDown) return;
      spaceDown = true;
      onAction('press', e);
      return;
    }
    if (e.code === 'Enter' || e.code === 'NumpadEnter') {
      if (e.repeat) return;
      onAction('enter', e);
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    if (e.code === 'KeyM') onAction('mute', e);
    else if (e.code === 'KeyF') onAction('fullscreen', e);
  }

  function onKeyUp(e) {
    if (e.code === 'Space') spaceDown = false;
  }

  function onPointerDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.target instanceof Element && e.target.closest(INTERACTIVE)) return;
    e.preventDefault();
    onAction('press', e);
  }

  function onBlur() {
    spaceDown = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  pressArea.addEventListener('pointerdown', onPointerDown);
  // Uzun basışta açılan menüyü ve çift dokunma yakınlaştırmasını engelle.
  pressArea.addEventListener('contextmenu', (e) => e.preventDefault());

  return {
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      pressArea.removeEventListener('pointerdown', onPointerDown);
    },
  };
}

/** Bir öğeye ms süre basılı tutulunca callback çağırır (fare ya da dokunmatik). */
export function onLongPress(el, ms, callback) {
  let timer = null;
  let startX = 0;
  let startY = 0;
  const cancel = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    el.classList.remove('is-holding');
  };
  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    startX = e.clientX;
    startY = e.clientY;
    cancel();
    el.classList.add('is-holding');
    timer = setTimeout(() => {
      timer = null;
      el.classList.remove('is-holding');
      callback();
    }, ms);
  });
  el.addEventListener('pointermove', (e) => {
    if (timer && Math.hypot(e.clientX - startX, e.clientY - startY) > 24) cancel();
  });
  for (const type of ['pointerup', 'pointerleave', 'pointercancel']) el.addEventListener(type, cancel);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  el.addEventListener('dragstart', (e) => e.preventDefault());
}
