/* =========================================================
   Soft click motion for every control on the site.
   - The pressed control gives a short, soft press (a light dip in scale).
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
  let pending = [];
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

  function press(el) {
    if (!el || !el.isConnected) return;
    const w = el.getBoundingClientRect().width;
    // Big things (cards, rows) dip less than small buttons and chips.
    el.style.setProperty('--soft-press-scale', w > 320 ? '0.988' : w > 160 ? '0.975' : '0.95');
    el.classList.remove('soft-press');
    void el.offsetWidth;
    el.classList.add('soft-press');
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
      !(el.parentElement && el.parentElement.closest(CONTROL)) &&
      !el.matches(CONTROL)
    );
  }

  function topMost(els) {
    return els.filter(el => !els.some(other => other !== el && other.contains(el)));
  }

  function flush(control) {
    flushTimer = 0;
    if (!observer) return;
    const records = pending.concat(observer.takeRecords());
    observer.disconnect();
    pending = [];
    if (control) press(twinOf(control));
    topMost(collect(records)).forEach(enter);
  }

  function begin(event) {
    if (reduced()) return;
    if (event.type === 'change' && !(event.target instanceof HTMLSelectElement)) return;
    const target = event.target instanceof Element ? event.target : null;
    if (!target || target.closest('[class*="plugazit-flower"]')) return;

    if (flushTimer) { clearTimeout(flushTimer); flush(null); }

    let control = event.type === 'click' ? target.closest(CONTROL) : null;
    if (control && (control.matches(NO_PRESS) || control.closest(SKIP + ', ' + NO_PRESS))) {
      // A popup's own buttons still press; only the overlay backdrop and form fields don't.
      control = control.closest('.modal-box') && !control.matches(NO_PRESS) ? control : null;
    }

    if (!observer) observer = new MutationObserver(list => { pending.push(...list); });
    pending = [];
    observer.observe(document.body, {
      subtree: true, childList: true,
      attributes: true, attributeFilter: ['style', 'hidden'], attributeOldValue: true
    });
    // Runs after every handler of this click (and their quick follow-ups) has finished.
    flushTimer = setTimeout(() => flush(control), 0);
  }

  document.addEventListener('click', begin, true);
  document.addEventListener('change', begin, true);
  document.addEventListener('animationend', (e) => {
    if (e.animationName === 'softPress' && e.target.classList) e.target.classList.remove('soft-press');
  });
})();
