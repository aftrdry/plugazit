// deal-pagination.js is a classic browser script (window.PlugAzitPagination): load it in a vm.
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { fileURLToPath } from 'url';
import { makeChecker } from './test-helpers.js';

const { eq, done } = makeChecker();
const here = path.dirname(fileURLToPath(import.meta.url));
const sandbox = {};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
vm.runInNewContext(fs.readFileSync(path.join(here, '..', '..', 'deal-pagination.js'), 'utf8'), sandbox);
const P = sandbox.PlugAzitPagination;
const plain = v => JSON.parse(JSON.stringify(v));

// paginate(total, page, pageSize)
eq('58 deals, page 1 of 24', plain(P.paginate(58, 1, 24)), { page: 1, totalPages: 3, start: 0, end: 24, pageSize: 24, total: 58 });
eq('58 deals, last page holds the rest', plain(P.paginate(58, 3, 24)), { page: 3, totalPages: 3, start: 48, end: 58, pageSize: 24, total: 58 });
eq('page past the end is clamped', plain(P.paginate(58, 99, 24)).page, 3);
eq('page below 1 is clamped', plain(P.paginate(58, -2, 24)).page, 1);
eq('non-number page -> 1', plain(P.paginate(58, 'x', 24)).page, 1);
eq('no deals: one empty page', plain(P.paginate(0, 4, 24)), { page: 1, totalPages: 1, start: 0, end: 0, pageSize: 24, total: 0 });
eq('exactly one full page', plain(P.paginate(24, 2, 24)), { page: 1, totalPages: 1, start: 0, end: 24, pageSize: 24, total: 24 });
eq('one more than a page', plain(P.paginate(25, 2, 24)), { page: 2, totalPages: 2, start: 24, end: 25, pageSize: 24, total: 25 });

// buildPageList(page, totalPages, siblings)
eq('few pages: all shown', plain(P.buildPageList(2, 3, 1)), [1, 2, 3]);
// 9 pages on desktop (193 deals, the case reported on 2026-12-09): every number, no '…'
eq('9 pages, page 5: every page shown', plain(P.buildPageList(5, 9, 1)), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
eq('middle page: gaps both sides', plain(P.buildPageList(6, 12, 1)), [1, '…', 4, 5, 6, 7, 8, '…', 12]);
// a '…' never stands for a single page: [1, '…', 3] would hide only page 2
eq('page 5 of 12: page 2 shown, not a one-page gap', plain(P.buildPageList(5, 12, 1)), [1, 2, 3, 4, 5, 6, 7, '…', 12]);
// near either end the list keeps the same number of slots, so the buttons don't jump around
eq('first page (same width as the middle)', plain(P.buildPageList(1, 12, 1)), [1, 2, 3, 4, 5, 6, 7, '…', 12]);
eq('last page (same width as the middle)', plain(P.buildPageList(12, 12, 1)), [1, '…', 6, 7, 8, 9, 10, 11, 12]);
eq('mobile (no siblings), middle page', plain(P.buildPageList(5, 10, 0)), [1, '…', 4, 5, 6, '…', 10]);
eq('mobile: up to 7 pages all shown', plain(P.buildPageList(4, 7, 0)), [1, 2, 3, 4, 5, 6, 7]);
const sweep = (total, sib) => {
  const widths = new Set();
  const bad = [];
  for (let p = 1; p <= total; p++) {
    const l = plain(P.buildPageList(p, total, sib));
    widths.add(l.length);
    if (!l.includes(p) || l[0] !== 1 || l[l.length - 1] !== total) bad.push(p);
    l.forEach((x, i) => { if (x === '…' && l[i + 1] - l[i - 1] < 3) bad.push(`gap@${p}`); });
  }
  return [[...widths], bad];
};
eq('every page of 40 (desktop): constant width, no one-page gaps', sweep(40, 1), [[9], []]);
eq('every page of 40 (mobile): constant width, no one-page gaps', sweep(40, 0), [[7], []]);
// choosePageLayout(totalPages, availPx, slotPx, opts): what fits in the row
const fit = (...a) => plain(P.choosePageLayout(...a));
eq('desktop, 9 pages: every page with arrows', fit(9, 1160, 44, { maxSiblings: 1 }), { siblings: 1, arrows: true });
eq('iPhone 13 (358px), 9 pages: every page, arrows dropped', fit(9, 358, 38.4, { allowHideArrows: true, maxSiblings: 1 }), { siblings: 1, arrows: false });
eq('iPhone 13, 9 pages -> list is 1..9', plain(P.buildPageList(5, 9, fit(9, 358, 38.4, { allowHideArrows: true, maxSiblings: 1 }).siblings)), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
eq('iPhone SE (288px), 9 pages: shortened list with arrows', fit(9, 288, 38.4, { allowHideArrows: true, maxSiblings: 1 }), { siblings: 0, arrows: true });
eq('phone, 3 pages: all with arrows', fit(3, 358, 38.4, { allowHideArrows: true, maxSiblings: 1 }), { siblings: 1, arrows: true });
eq('desktop, 40 pages: shortened list with 1 sibling', fit(40, 1160, 44, { maxSiblings: 1 }), { siblings: 1, arrows: true });
eq('phone, 40 pages: arrows kept, 9 buttons fit', fit(40, 358, 38.4, { allowHideArrows: true, maxSiblings: 1 }), { siblings: 1, arrows: true });
eq('iPhone SE, 40 pages: no siblings', fit(40, 288, 38.4, { allowHideArrows: true, maxSiblings: 1 }), { siblings: 0, arrows: true });
eq('desktop never hides arrows', fit(9, 400, 44, { maxSiblings: 1 }).arrows, true);
eq('single page', plain(P.buildPageList(1, 1, 1)), [1]);
const list = P.buildPageList(7, 40, 1);
eq('current page always listed, first and last too', [list.includes(7), list[0], list[list.length - 1]], [true, 1, 40]);

done();
