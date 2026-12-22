/* =========================================================
   Soft click motion for every control on the site.
   - The pressed control sinks a little while held and settles back slowly on release (iOS-like).
   - Whatever a click or a select change reveals or redraws (tab panels, sub-category rows,
     lists, menus, counts) eases in instead of snapping in.
   Pages, popups and the deal list also get their own motion from app.js and style.css.
   ========================================================= */
(function () {
  'use strict';

  const reduceMotion = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  const CONTROL = 'button, a[href], [onclick], [role="button"], [role="tab"], summary, .cat-chip';
  // The daisy easter egg keeps its own motion; popups and header menus animate through style.css.
  const SKIP = '[class*="plugazit-flower"], .modal-overlay, .nav-menu-panel';
  const NO_PRESS = 'input, select, textarea, label, [contenteditable="true"]';

  let observer = null;
  let flushTimer = 0;

  function reduced() { return !!(reduceMotion && reduceMotion.matches); }

  function isShown(el) {
    return el.isConnected && el.getClientRects().length > 0;
  }

  function wasHidden(record) {
    if (record.attributeName === 'hidden') return record.oldValue !== null;
    return /display\s*:\s*none/i.test(record.oldValue || '');
  }

  function enter(el) {
    if (typeof window.softEnter === 'function') window.softEnter(el);
  }

  // Same timing as --motion-quick, --motion-calm and --motion-ease in style.css.
  const QUICK = 360;
  const CALM = 750;
  const EASE = 'cubic-bezier(0.22, 0.61, 0.36, 1)';
  let held = null;        // the control under a finger or mouse button right now
  let lastPointer = null; // the control the last pointer press started on
  let clickedScale = 1;   // how far the clicked control had sunk when its click fired

  function pressScale(el) {
    const w = el.getBoundingClientRect().width;
    // Big things (cards, rows) sink less than small buttons and chips.
    return w > 320 ? 0.994 : w > 160 ? 0.985 : 0.975;
  }

  function currentScale(el) {
    const n = parseFloat(getComputedStyle(el).scale);
    return Number.isFinite(n) ? n : 1;
  }

  // The press runs on the Web Animations API, always starting from where the control is now,
  // so a quick tap never jumps to the pressed size and back.
  function animateScale(el, from, to, duration, hold) {
    if (!el || !el.isConnected || typeof el.animate !== 'function') return;
    if (el._softPress) el._softPress.cancel();
    const anim = el.animate([{ scale: String(from) }, { scale: String(to) }],
      { duration, easing: EASE, fill: hold ? 'forwards' : 'none' });
    el._softPress = anim;
    anim.onfinish = () => { if (!hold && el._softPress === anim) el._softPress = null; };
  }

  function sink(el) { animateScale(el, currentScale(el), pressScale(el), QUICK, true); }
  function settle(el, from) { animateScale(el, from == null ? currentScale(el) : from, 1, CALM, false); }
  function pulse(el) {
    if (!el || !el.isConnected || typeof el.animate !== 'function') return;
    if (el._softPress) el._softPress.cancel();
    const s = String(pressScale(el));
    el._softPress = el.animate([
      { scale: '1', easing: EASE },
      { scale: s, offset: QUICK / (QUICK + CALM), easing: EASE },
      { scale: '1' }
    ], { duration: QUICK + CALM });
  }

  // An onclick that only stops the click from reaching the backdrop (popup boxes and panels)
  // does not make a box a button, so pressing its text or empty space never sinks the box.
  const PASSIVE_ONCLICK = /^\s*(event\.)?stopPropagation\(\)\s*;?\s*$/;
  function isPassive(el) {
    if (el.matches('.modal-box, .modal-overlay')) return true;
    if (el.matches('button, a[href], [role="button"], [role="tab"], summary, .cat-chip')) return false;
    const handler = el.getAttribute('onclick');
    return handler !== null && PASSIVE_ONCLICK.test(handler);
  }

  // The nearest real control at or above el (skipping popup boxes and other passive containers).
  function realControl(el) {
    let control = el.closest(CONTROL);
    while (control && isPassive(control)) {
      control = control.parentElement ? control.parentElement.closest(CONTROL) : null;
    }
    return control;
  }

  function pressable(target) {
    if (!(target instanceof Element) || target.closest('[class*="plugazit-flower"]')) return null;
    const control = realControl(target);
    if (!control || control.matches(NO_PRESS) || control.closest(NO_PRESS)) return null;
    if (control.closest(SKIP) && !control.closest('.modal-box')) return null;
    return control;
  }

  // A click handler often redraws the bar it sits in, so the pressed button may be replaced
  // by an identical new one. Find that twin so the press still shows.
  function twinOf(el) {
    if (el.isConnected) return el;
    if (el.id) {
      const byId = document.getElementById(el.id);
      if (byId) return byId;
    }
    const handler = el.getAttribute('onclick');
    if (!handler) return null;
    const text = (el.textContent || '').trim();
    const matches = [...document.querySelectorAll('[onclick]')].filter(n => n.getAttribute('onclick') === handler);
    return matches.find(n => (n.textContent || '').trim() === text) || (matches.length === 1 ? matches[0] : null);
  }

  function collect(records) {
    const shown = new Set();
    const redrawn = new Map(); // element -> { removed, added } text
    records.forEach(r => {
      if (r.type === 'attributes') {
        if (wasHidden(r)) shown.add(r.target);
        return;
      }
      if (r.type !== 'childList' || r.target.nodeType !== 1) return;
      if (!r.addedNodes.length && !r.removedNodes.length) return;
      const entry = redrawn.get(r.target) || { removed: '', added: '' };
      r.removedNodes.forEach(n => { entry.removed += n.textContent || ''; });
      r.addedNodes.forEach(n => { entry.added += n.textContent || ''; });
      redrawn.set(r.target, entry);
    });
    const out = new Set(shown);
    // Skip a bar that was redrawn with the very same content (only its active chip moved).
    redrawn.forEach((t, el) => { if (t.removed.trim() !== t.added.trim()) out.add(el); });
    return [...out].filter(el =>
      el !== document.body && el !== document.documentElement &&
      el.tagName !== 'MAIN' && el.tagName !== 'SCRIPT' && el.tagName !== 'STYLE' &&
      isShown(el) &&
      !el.closest(SKIP) &&
      !el.closest('.soft-enter') &&
      !realControl(el)
    );
  }

  function reveal(records) {
    if (!records || !records.length) return;
    topMost(collect(records)).forEach(enter);
  }

  function topMost(els) {
    return els.filter(el => !els.some(other => other !== el && other.contains(el)));
  }

  // Runs right after the click's own handlers, before the next paint, so a control that the
  // click redrew never shows one frame at full size.
  let pendingControl = null;
  function applyPress() {
    const control = pendingControl;
    pendingControl = null;
    if (control) {
      if (control === lastPointer && control.isConnected) {
        // Pressed with a pointer: it is already settling back from the release.
      } else if (control === lastPointer) {
        settle(twinOf(control), clickedScale); // the click redrew it: the new twin carries on settling
      } else {
        pulse(twinOf(control)); // keyboard or script click
      }
    }
    lastPointer = null;
  }

  function flush() {
    flushTimer = 0;
    if (!observer) return;
    reveal(observer.takeRecords());
    observer.disconnect();
    applyPress();
  }

  function begin(event) {
    if (reduced()) return;
    if (event.type === 'change' && !(event.target instanceof HTMLSelectElement)) return;
    const target = event.target instanceof Element ? event.target : null;
    if (!target || target.closest('[class*="plugazit-flower"]')) return;

    if (flushTimer) { clearTimeout(flushTimer); flush(); }

    const control = event.type === 'click' ? pressable(target) : null;
    clickedScale = control ? currentScale(control) : 1;

    // Handled in the observer's own callback, which runs right after the click's handlers and
    // before the browser paints: new content never shows for a frame before it starts rising.
    if (!observer) observer = new MutationObserver(reveal);
    observer.observe(document.body, {
      subtree: true, childList: true,
      attributes: true, attributeFilter: ['style', 'hidden'], attributeOldValue: true
    });
    // Runs after every handler of this click (and their quick follow-ups) has finished.
    pendingControl = control;
    flushTimer = setTimeout(flush, 0);
  }

  document.addEventListener('click', begin, true);
  document.addEventListener('change', begin, true);
  document.addEventListener('click', applyPress, false);
  document.addEventListener('pointerdown', (e) => {
    if (reduced() || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const control = pressable(e.target);
    lastPointer = control;
    if (!control) return;
    held = control;
    sink(control);
  }, true);
  function release() {
    if (!held) return;
    const el = held;
    held = null;
    if (el.isConnected) settle(el);
  }
  document.addEventListener('pointerup', release, true);
  document.addEventListener('pointercancel', release, true);
  window.addEventListener('blur', release);
})();
