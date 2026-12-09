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
eq('middle page: gaps both sides', plain(P.buildPageList(5, 10, 1)), [1, '…', 4, 5, 6, '…', 10]);
// near either end the list keeps the same number of slots, so the buttons don't jump around
eq('first page (same width as the middle)', plain(P.buildPageList(1, 10, 1)), [1, 2, 3, 4, 5, '…', 10]);
eq('last page (same width as the middle)', plain(P.buildPageList(10, 10, 1)), [1, '…', 6, 7, 8, 9, 10]);
eq('mobile (no siblings), middle page', plain(P.buildPageList(5, 10, 0)), [1, '…', 5, '…', 10]);
eq('single page', plain(P.buildPageList(1, 1, 1)), [1]);
const list = P.buildPageList(7, 40, 1);
eq('current page always listed, first and last too', [list.includes(7), list[0], list[list.length - 1]], [true, 1, 40]);

done();
