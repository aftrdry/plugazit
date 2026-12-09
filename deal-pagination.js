/* ============================================================================
   PlugAzit deal list pagination helpers (pure functions, no DOM)
   Loaded in the browser as a classic <script> (window.PlugAzitPagination) and
   in Node tests through vm.
   ============================================================================ */
(function (root) {
  'use strict';

  /**
   * Clamp a page number and work out the slice for it.
   * returns { page, totalPages, start, end, pageSize, total }
   */
  function paginate(total, page, pageSize) {
    var size = Math.max(1, Math.floor(Number(pageSize) || 1));
    var count = Math.max(0, Math.floor(Number(total) || 0));
    var totalPages = Math.max(1, Math.ceil(count / size));
    var p = Math.floor(Number(page) || 1);
    if (p < 1) p = 1;
    if (p > totalPages) p = totalPages;
    var start = (p - 1) * size;
    return { page: p, totalPages: totalPages, start: start, end: Math.min(count, start + size), pageSize: size, total: count };
  }

  /**
   * Page buttons to show. Every page while they fit (up to 7 + 2 * siblings: 9 on desktop,
   * 7 on mobile); beyond that the first, the last and `siblings` pages either side of the
   * current one, with '…' only where two or more pages are skipped (a lone hidden page is
   * shown as its number instead).
   * e.g. buildPageList(5, 9, 1)  -> [1, 2, 3, 4, 5, 6, 7, 8, 9]
   *      buildPageList(6, 12, 1) -> [1, '…', 5, 6, 7, '…', 12]
   */
  function buildPageList(page, totalPages, siblings) {
    var total = Math.max(1, Math.floor(Number(totalPages) || 1));
    var cur = Math.min(total, Math.max(1, Math.floor(Number(page) || 1)));
    var sib = Math.max(0, Math.floor(siblings === undefined ? 1 : Number(siblings) || 0));
    var i;
    if (total <= 7 + sib * 2) {
      var all = [];
      for (i = 1; i <= total; i++) all.push(i);
      return all;
    }
    // Same number of slots on every page: first, last, two gaps and a window of 3 + 2 * sib.
    var width = 3 + sib * 2;
    var left = cur - sib - 1;
    var right = cur + sib + 1;
    // Near an end there is no gap on that side: its slot goes to one more page.
    if (left <= 3) { left = 2; right = Math.max(right, 2 + width); }
    if (right >= total - 2) { right = total - 1; left = Math.min(left, total - 1 - width); }
    var out = [1];
    if (left === 3) out.push(2);
    else if (left > 3) out.push('…');
    for (i = left; i <= right; i++) out.push(i);
    if (right === total - 2) out.push(total - 1);
    else if (right < total - 2) out.push('…');
    out.push(total);
    return out;
  }

  /**
   * How much of the page list fits in a row `availPx` wide when each button (or '…') takes
   * `slotPx` including its gap. Returns { siblings, arrows } for buildPageList and the ‹ › buttons.
   * Preference: every page with arrows, then (narrow screens) every page without arrows (they
   * add nothing when all pages are visible), then the shortened list with 1, else 0 siblings.
   */
  function choosePageLayout(totalPages, availPx, slotPx, opts) {
    var total = Math.max(1, Math.floor(Number(totalPages) || 1));
    var slot = Number(slotPx) > 0 ? Number(slotPx) : 44;
    var avail = Number(availPx) > 0 ? Number(availPx) : Infinity;
    var maxSib = opts && opts.maxSiblings !== undefined ? opts.maxSiblings : 1;
    var fits = function (n) { return n * slot <= avail + 0.5; };
    var allSib = Math.max(maxSib, Math.ceil((total - 7) / 2)); // makes buildPageList list every page
    if (total <= 7 + 2 * Math.max(maxSib, 1) && fits(total + 2)) return { siblings: allSib, arrows: true };
    if (total <= 7 + 2 * Math.max(maxSib, 1) && opts && opts.allowHideArrows && fits(total)) return { siblings: allSib, arrows: false };
    for (var sib = maxSib; sib > 0; sib--) {
      var slots = total <= 7 + 2 * sib ? total : 5 + 2 * sib;
      if (fits(slots + 2)) return { siblings: sib, arrows: true };
    }
    return { siblings: 0, arrows: true };
  }

  root.PlugAzitPagination = { paginate: paginate, buildPageList: buildPageList, choosePageLayout: choosePageLayout };
})(typeof window !== 'undefined' ? window : globalThis);
