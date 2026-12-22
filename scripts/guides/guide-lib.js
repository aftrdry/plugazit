// Shared helpers for the Korean product guides (see build-guides.js and guides/README.md).

const LANG_NAMES = { en: '영문', ko: '한국어', ja: '일본어', de: '독일어', fr: '프랑스어', es: '스페인어', zh: '중국어', ru: '러시아어', it: '이탈리아어' };
const KEY_RE = /^[a-z0-9][a-z0-9-]*$/;

export function normalizeName(s) {
  return String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
}

function isHttps(u) {
  return typeof u === 'string' && /^https:\/\/[^\s"'<>]+$/.test(u);
}

function checkSections(sections, where, out) {
  if (!Array.isArray(sections)) { out.push(`${where}: sections must be an array`); return; }
  sections.forEach((s, i) => {
    if (!s || typeof s.heading !== 'string' || !s.heading.trim()) out.push(`${where}: section ${i} needs a heading`);
    if (s && s.items !== undefined && (!Array.isArray(s.items) || s.items.some(it => typeof it !== 'string' || !it.trim()))) {
      out.push(`${where}: section ${i} items must be non-empty strings`);
    }
    if (s && !s.text && !(Array.isArray(s.items) && s.items.length)) out.push(`${where}: section ${i} is empty`);
  });
}

function checkLinks(list, where, out, kind) {
  if (!Array.isArray(list)) { out.push(`${where}: ${kind} must be an array`); return; }
  list.forEach((m, i) => {
    if (!m || !isHttps(m.url)) out.push(`${where}: ${kind} ${i} needs an https url`);
    if (kind === 'manuals') {
      if (m && !['pdf', 'web', 'zip'].includes(m.format)) out.push(`${where}: manual ${i} format must be pdf, web or zip`);
      if (m && m.format === 'zip' && !/\.zip(\?|$)/i.test(m.url)) out.push(`${where}: manual ${i} is marked zip but the url is not a .zip`);
      if (m && m.format === 'pdf' && !/\.pdf(\?|$)/i.test(m.url)) out.push(`${where}: manual ${i} is marked pdf but the url is not a .pdf`);
      if (m && m.lang && !LANG_NAMES[m.lang]) out.push(`${where}: manual ${i} has unknown lang ${m.lang}`);
      if (m && m.pages !== undefined && !(Number.isInteger(m.pages) && m.pages > 0)) out.push(`${where}: manual ${i} pages must be a positive integer`);
    }
  });
}

export function validateGuideSource(src) {
  const out = [];
  if (!src || typeof src.brand !== 'string' || !src.brand.trim()) out.push('brand is required');
  if (!src || !/^\d{4}-\d{2}-\d{2}$/.test(String(src.updated || ''))) out.push('updated (YYYY-MM-DD) is required');
  if (src && src.common && src.common.start) checkSections([src.common.start], 'common.start', out);
  if (src && src.common && src.common.commonSource) checkLinks([src.common.commonSource], 'common', out, 'commonSource');
  if (!src || !Array.isArray(src.guides) || !src.guides.length) { out.push('guides must be a non-empty array'); return out; }
  src.guides.forEach((g, i) => {
    const where = `guides[${i}]${g && g.key ? ` (${g.key})` : ''}`;
    if (!g || !KEY_RE.test(String(g.key || ''))) out.push(`${where}: key must be lowercase letters, digits and dashes`);
    if (!g || typeof g.title !== 'string' || !g.title.trim()) out.push(`${where}: title is required`);
    if (!g || typeof g.summary !== 'string' || g.summary.trim().length < 20) out.push(`${where}: summary is required`);
    if (g && g.ids !== undefined && (!Array.isArray(g.ids) || g.ids.some(id => !Number.isInteger(id)))) out.push(`${where}: ids must be integers`);
    if (g) checkSections(g.sections || [], where, out);
    if (g) checkLinks(g.manuals || [], where, out, 'manuals');
    if (g) checkLinks(g.sources || [], where, out, 'sources');
    if (g && !(g.sources || []).length) out.push(`${where}: at least one source is required`);
  });
  return out;
}

// Expands one brand file into the guides that get written to guides/data.
export function guidesFromSource(src) {
  const common = src.common || {};
  return src.guides.map(g => {
    const brand = g.brand || src.brand;
    const sections = [...(g.sections || [])];
    if (common.start && !g.skipCommon) sections.push(common.start);
    const sources = [...(g.sources || [])];
    if (common.commonSource && !g.skipCommon && !sources.some(s => s.url === common.commonSource.url)) sources.push(common.commonSource);
    const titles = [g.title, ...(g.aliases || [])];
    return {
      key: g.key,
      ids: g.ids || [],
      names: [...new Set(titles.map(t => `${normalizeName(brand)}|${normalizeName(t)}`))],
      brand,
      title: g.title,
      updated: src.updated,
      summary: g.summary,
      sections,
      manuals: g.manuals || [],
      sources,
      pdf: `/guides/pdf/${g.key}.pdf`
    };
  });
}

export function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function manualMeta(m) {
  const meta = [];
  if (m.lang && LANG_NAMES[m.lang]) meta.push(LANG_NAMES[m.lang]);
  meta.push(m.format === 'web' ? '웹' : m.format === 'zip' ? 'ZIP 안에 PDF' : 'PDF');
  if (m.pages) meta.push(`${m.pages}쪽`);
  return meta.join(' · ');
}

// The printable guide (A4). fontCss supplies the Pretendard @font-face rules.
export function renderGuideHtml(g, fontCss = '') {
  const e = escapeHtml;
  const sections = g.sections.map(s => `
    <section>
      <h2>${e(s.heading)}</h2>
      ${s.text ? `<p>${e(s.text)}</p>` : ''}
      ${(s.items || []).length ? `<ul>${s.items.map(it => `<li>${e(it)}</li>`).join('')}</ul>` : ''}
    </section>`).join('');
  const manuals = g.manuals.length
    ? `<ul class="links">${g.manuals.map(m => `<li><b>${e(m.label || '공식 매뉴얼')}</b> (${e(manualMeta(m))})<br><a href="${e(m.url)}">${e(m.url)}</a></li>`).join('')}</ul>`
    : '<p class="muted">제조사가 공개한 PDF 매뉴얼을 찾지 못했어요. 제품 페이지의 설명을 바탕으로 작성했어요.</p>';
  const sources = `<ul class="links">${g.sources.map(s => `<li>${e(s.label || s.url)}<br><a href="${e(s.url)}">${e(s.url)}</a></li>`).join('')}</ul>`;
  return `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>${e(g.brand)} ${e(g.title)} 한국어 가이드</title>
<style>
${fontCss}
* { box-sizing: border-box; }
body { font-family: 'Pretendard', 'WenQuanYi Zen Hei', sans-serif; color: #111; font-size: 10.5pt; line-height: 1.7; margin: 0; word-break: keep-all; }
header { border-bottom: 2px solid #111; padding-bottom: 10px; margin-bottom: 16px; }
.brand { font-size: 9pt; letter-spacing: 0.08em; text-transform: uppercase; color: #555; font-weight: 700; }
h1 { font-size: 20pt; margin: 2px 0 4px; line-height: 1.3; }
.sub { font-size: 9pt; color: #555; }
.summary { font-size: 11pt; margin: 0 0 14px; }
section { margin: 0 0 12px; break-inside: avoid; }
h2 { font-size: 12pt; margin: 0 0 4px; padding-left: 8px; border-left: 3px solid #111; }
ul { margin: 0; padding-left: 18px; }
li { margin: 2px 0; }
.box { border: 1px solid #ccc; border-radius: 4px; padding: 10px 12px; margin-top: 14px; break-inside: avoid; }
.box h2 { border: none; padding: 0; font-size: 10.5pt; }
.links { list-style: none; padding: 0; font-size: 9pt; }
.links li { margin: 0 0 6px; }
a { color: #1a4fd6; word-break: break-all; }
.muted, .note { color: #555; font-size: 9pt; }
.note { margin-top: 14px; }
</style></head><body>
<header>
  <div class="brand">${e(g.brand)}</div>
  <h1>${e(g.title)} 한국어 가이드</h1>
  <div class="sub">PlugAzit 작성 · ${e(g.updated)}</div>
</header>
<p class="summary">${e(g.summary)}</p>
${sections}
<div class="box"><h2>공식 매뉴얼</h2>${manuals}</div>
<div class="box"><h2>출처</h2>${sources}</div>
<p class="note">이 문서는 PlugAzit이 제조사의 공식 자료를 바탕으로 직접 정리한 한국어 가이드이며, 공식 매뉴얼의 번역본이 아니에요. 제품명과 상표는 각 소유자의 것이에요. 정확한 사양과 최신 내용은 공식 매뉴얼과 제품 페이지를 확인하세요.</p>
</body></html>`;
}
