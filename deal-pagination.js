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
   * Page buttons to show: first, last, and `siblings` pages either side of the
   * current one, with '…' where pages are skipped.
   * e.g. buildPageList(5, 10, 1) -> [1, '…', 4, 5, 6, '…', 10]
   */
  function buildPageList(page, totalPages, siblings) {
    var total = Math.max(1, Math.floor(Number(totalPages) || 1));
    var cur = Math.min(total, Math.max(1, Math.floor(Number(page) || 1)));
    var sib = Math.max(0, Math.floor(siblings === undefined ? 1 : Number(siblings) || 0));
    // Small totals: show every page.
    if (total <= 5 + sib * 2) {
      var all = [];
      for (var i = 1; i <= total; i++) all.push(i);
      return all;
    }
    var left = Math.max(2, cur - sib);
    var right = Math.min(total - 1, cur + sib);
    // Keep the window the same width near the ends.
    if (cur - sib <= 2) right = Math.min(total - 1, 2 + sib * 2 + 1);
    if (cur + sib >= total - 1) left = Math.max(2, total - 1 - sib * 2 - 1);
    var out = [1];
    if (left > 2) out.push('…');
    for (var n = left; n <= right; n++) out.push(n);
    if (right < total - 1) out.push('…');
    out.push(total);
    return out;
  }

  root.PlugAzitPagination = { paginate: paginate, buildPageList: buildPageList };
})(typeof window !== 'undefined' ? window : globalThis);
