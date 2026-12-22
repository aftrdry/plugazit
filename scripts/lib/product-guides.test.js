// product-guides.js is a classic browser script (window.PlugAzitGuides): load it in a vm,
// then check the built guide data under /guides is complete and safe.
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { fileURLToPath } from 'url';
import { makeChecker } from './test-helpers.js';

const { eq, done } = makeChecker();
const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.join(here, '..', '..');
const sandbox = {};
sandbox.window = sandbox;
vm.runInNewContext(fs.readFileSync(path.join(repo, 'product-guides.js'), 'utf8'), sandbox);
const G = sandbox.PlugAzitGuides;
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

// resolveGuideKey
const index = { byId: { '12': 'a-guide' }, byName: { 'soundtoys|decapitator': 'decapitator' } };
eq('by row id', G.resolveGuideKey(index, { dbRowId: 12, brand: 'x', title: 'y' }), 'a-guide');
eq('by name, case and spaces ignored', G.resolveGuideKey(index, { brand: 'SoundToys ', title: '  Decapitator' }), 'decapitator');
eq('unknown', G.resolveGuideKey(index, { dbRowId: 99, brand: 'x', title: 'y' }), null);
eq('prototype keys ignored', G.resolveGuideKey({ byId: {}, byName: {} }, { dbRowId: 'constructor' }), null);
eq('no index', G.resolveGuideKey(null, { dbRowId: 12 }), null);

// buildGuideHtml escapes text and drops unsafe links
const html = G.buildGuideHtml({
  summary: '<img src=x onerror=alert(1)>',
  pdf: '/guides/pdf/a-guide.pdf',
  manuals: [
    { label: 'Manual', url: 'https://example.com/m.pdf', lang: 'en', pages: 12, format: 'pdf' },
    { label: 'Bad', url: 'javascript:alert(1)', format: 'pdf' }
  ],
  sections: [{ heading: 'H', items: ['<b>x</b>'] }],
  sources: [{ label: 'S', url: 'http://insecure.example.com' }]
}, 'ko', esc);
eq('summary escaped', html.includes('<img'), false);
eq('item escaped', html.includes('&lt;b&gt;x&lt;/b&gt;'), true);
eq('pdf button', html.includes('href="/guides/pdf/a-guide.pdf"'), true);
eq('manual label', html.includes('Manual (영문 · PDF · 12쪽)'), true);
eq('javascript link dropped', html.includes('javascript:'), false);
eq('http source dropped', html.includes('insecure.example.com'), false);
eq('no manual note', G.buildGuideHtml({ summary: 'x', manuals: [] }, 'ko', esc).includes('PDF 매뉴얼을 찾지 못했어요'), true);
eq('bad pdf path dropped', G.buildGuideHtml({ pdf: '/guides/pdf/../x.pdf' }, 'ko', esc).includes('guide-btn-primary'), false);
eq('empty guide', G.buildGuideHtml(null, 'ko', esc), '');

// Built data: every indexed key has a data file and a PDF, and every link is safe.
const built = JSON.parse(fs.readFileSync(path.join(repo, 'guides', 'index.json'), 'utf8'));
const keys = new Set([...Object.values(built.byId), ...Object.values(built.byName)]);
let missing = [], unsafe = [];
for (const key of keys) {
  const f = path.join(repo, 'guides', 'data', key + '.json');
  if (!fs.existsSync(f)) { missing.push(key + '.json'); continue; }
  if (!fs.existsSync(path.join(repo, 'guides', 'pdf', key + '.pdf'))) missing.push(key + '.pdf');
  const g = JSON.parse(fs.readFileSync(f, 'utf8'));
  for (const l of [...(g.manuals || []), ...(g.sources || [])]) if (!/^https:\/\//.test(l.url)) unsafe.push(key + ' ' + l.url);
  if (!(g.sources || []).length) unsafe.push(key + ' has no source');
}
eq('every indexed guide has data and PDF', missing, []);
eq('every link is https and sourced', unsafe, []);
eq('guides exist', keys.size > 0, true);

done();
