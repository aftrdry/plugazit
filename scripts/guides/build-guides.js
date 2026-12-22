#!/usr/bin/env node
// Builds the Korean product guides from guides/src/*.json:
//   guides/data/<key>.json   one guide each (read by product-guides.js in the detail popup)
//   guides/index.json        deals.id and "<brand>|<title>" -> guide key
//   guides/pdf/<key>.pdf     printable PDF of the same guide (skipped with --no-pdf)
//
// Usage: node scripts/guides/build-guides.js [--no-pdf] [--only <key>] [--font-dir <dir with Pretendard-Regular.woff2/-Bold.woff2>]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { validateGuideSource, renderGuideHtml, guidesFromSource } from './guide-lib.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const SRC_DIR = path.join(ROOT, 'guides', 'src');
const DATA_DIR = path.join(ROOT, 'guides', 'data');
const PDF_DIR = path.join(ROOT, 'guides', 'pdf');

const args = process.argv.slice(2);
const noPdf = args.includes('--no-pdf');
const onlyIdx = args.indexOf('--only');
const only = onlyIdx >= 0 ? args[onlyIdx + 1] : null;
const fontIdx = args.indexOf('--font-dir');
const fontDir = fontIdx >= 0 ? path.resolve(args[fontIdx + 1]) : null;

let fontCssCache = null;
function fontCss() {
  if (fontCssCache) return fontCssCache;
  fontCssCache = buildFontCss();
  return fontCssCache;
}
function buildFontCss() {
  if (fontDir) {
    // Inline as data: URLs; a page set with setContent cannot load file:// fonts.
    const url = (w) => `data:font/woff2;base64,${fs.readFileSync(path.join(fontDir, `Pretendard-${w}.woff2`)).toString('base64')}`;
    return `@font-face{font-family:'Pretendard';font-weight:400;src:url('${url('Regular')}') format('woff2');}
@font-face{font-family:'Pretendard';font-weight:700;src:url('${url('Bold')}') format('woff2');}`;
  }
  return "@import url('https://cdn.jsdelivr.net/gh/orioncactus/pretendard/dist/web/static/pretendard.css');";
}

const all = [];
for (const file of fs.readdirSync(SRC_DIR).filter(f => f.endsWith('.json')).sort()) {
  const src = JSON.parse(fs.readFileSync(path.join(SRC_DIR, file), 'utf8'));
  const problems = validateGuideSource(src);
  if (problems.length) {
    console.error(`${file}:\n  ${problems.join('\n  ')}`);
    process.exit(1);
  }
  all.push(...guidesFromSource(src));
}

const keys = new Set();
for (const g of all) {
  if (keys.has(g.key)) { console.error(`duplicate guide key ${g.key}`); process.exit(1); }
  keys.add(g.key);
}

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(PDF_DIR, { recursive: true });

const index = { byId: {}, byName: {} };
for (const g of all) {
  for (const id of g.ids || []) index.byId[String(id)] = g.key;
  for (const name of g.names || []) index.byName[name] = g.key;
  const { ids, names, ...publicGuide } = g;
  fs.writeFileSync(path.join(DATA_DIR, `${g.key}.json`), JSON.stringify(publicGuide, null, 1) + '\n');
}
fs.writeFileSync(path.join(ROOT, 'guides', 'index.json'), JSON.stringify(index) + '\n');

// Drop data/PDF files whose guide no longer exists.
for (const dir of [DATA_DIR, PDF_DIR]) {
  for (const f of fs.readdirSync(dir)) {
    const key = f.replace(/\.(json|pdf)$/, '');
    if (!keys.has(key)) fs.unlinkSync(path.join(dir, f));
  }
}
console.log(`guides: ${all.length} written, ${Object.keys(index.byId).length} product ids indexed`);

if (!noPdf) {
  const { chromium } = createRequire(import.meta.url)('playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage();
  let n = 0;
  for (const g of all) {
    if (only && g.key !== only) continue;
    await page.setContent(renderGuideHtml(g, fontCss()), { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    await page.pdf({
      path: path.join(PDF_DIR, `${g.key}.pdf`),
      format: 'A4',
      printBackground: true,
      margin: { top: '16mm', bottom: '16mm', left: '15mm', right: '15mm' },
      displayHeaderFooter: true,
      headerTemplate: '<span></span>',
      footerTemplate: `<div style="width:100%;font-size:8px;color:#888;padding:0 15mm;display:flex;justify-content:space-between;font-family:sans-serif;"><span>PlugAzit · plugazit.com</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`
    });
    n++;
  }
  await browser.close();
  console.log(`pdf: ${n} written`);
}
