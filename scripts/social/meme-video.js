// Renders a meme reel (buildMeme in memes.js) to MP4: 1080x1920, 30 fps, H.264 + AAC.
// Every frame is drawn by one page function renderAt(t), so the video is the same on every machine
// (no CSS animation timing). Music: beat.js, made from code. Product images, names and prices are the
// deal's own (the same card as the carousel).
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath, pathToFileURL } from 'url';
import { createRequire } from 'module';
import { productName } from './select.js';
import { writeBeatWav } from './beat.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const LOGO = pathToFileURL(path.join(here, 'assets', 'logo-white.png')).href;
export const FPS = 30;
const W = 1080;
const H = 1920;

const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

// What a price looks like and how it counts: "약 ₩50,700" (won, steps of 100) or "$34.99".
export function priceParts(card) {
  if (card.isFree) return { from: card.original || '', to: '무료', fromN: null, toN: null, won: false };
  if (card.saleKrw) {
    const n = s => Number(String(s).replace(/[^0-9]/g, ''));
    return { from: card.originalKrw, to: card.saleKrw, fromN: n(card.originalKrw), toN: n(card.saleKrw), won: true };
  }
  const n = s => Number(String(s).replace(/[^0-9.]/g, ''));
  return { from: card.original, to: card.sale, fromN: n(card.original), toN: n(card.sale), won: false };
}

// When each scene starts, and when the price lands in it (the beat puts an impact there).
export function timeline(meme) {
  let t = 0;
  const out = [];
  for (const s of meme.scenes) {
    const land = s.type === 'product' && s.reveal ? t + 1.5 : s.type === 'react' ? t + s.dur / 2 + 0.2 : null;
    out.push({ start: t, end: t + s.dur, land });
    t += s.dur;
  }
  return { scenes: out, total: t, hits: out.map(x => x.land).filter(x => x !== null) };
}

function sceneHtml(s, i) {
  const img = c => `<div class="imgbox"><img src="${esc(c.image)}" referrerpolicy="no-referrer" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'"><div class="fallback">${esc(c.brand)}<br>${esc(c.title)}</div></div>`;
  const meta = c => `${esc(c.brand)}${c.sub ? ` · ${esc(c.sub)}` : ''}`;
  if (s.type === 'text') {
    return `<section class="scene text tone-${s.tone}" data-i="${i}">${s.lines.map((l, k) => `<div class="line" data-k="${k}">${esc(l)}</div>`).join('')}</section>`;
  }
  if (s.type === 'product') {
    const p = priceParts(s.card);
    return `<section class="scene product" data-i="${i}" data-from="${p.fromN ?? ''}" data-to="${p.toN ?? ''}" data-won="${p.won ? 1 : 0}" data-reveal="${s.reveal ? 1 : 0}">
      ${s.over ? `<div class="over">${esc(s.over)}</div>` : ''}
      ${img(s.card)}
      <div class="meta">${meta(s.card)}</div>
      <div class="name">${esc(productName(s.card))}</div>
      <div class="prices"><span class="orig">${esc(p.from.replace(/^약 /, ''))}</span>
        <span class="sale" data-final="${esc(p.to)}">${esc(s.reveal ? p.from : p.to)}</span></div>
      ${s.card.isFree ? '<div class="stamp">FREE</div>' : `<div class="stamp">−${s.card.rate}%</div>`}
      ${s.card.until ? `<div class="until">${esc(s.card.until)}</div>` : ''}
    </section>`;
  }
  if (s.type === 'react') {
    const p = priceParts(s.card);
    return `<section class="scene react" data-i="${i}">
      <div class="half a"><div class="rline">${esc(s.lines[0])}</div><div class="big">${esc(p.from)}</div><div class="small">정가</div></div>
      <div class="half b"><div class="rline">${esc(s.lines[1])}</div><div class="big hot">${esc(p.to)}</div><div class="small">${esc(productName(s.card))} · −${s.card.rate}%</div></div>
    </section>`;
  }
  if (s.type === 'list') {
    return `<section class="scene list" data-i="${i}"><div class="ltitle">${esc(s.title)}</div>
      ${s.cards.map((c, k) => { const p = priceParts(c); return `<div class="row" data-k="${k}"><div class="thumb">${img(c)}</div><div class="rtext"><div class="rname">${esc(productName(c))}</div>
        <div class="rprice">${c.isFree ? '<b>무료</b>' : `<b>${esc(p.to)}</b> <s>${esc(p.from.replace(/^약 /, ''))}</s> <i>−${c.rate}%</i>`}</div></div></div>`; }).join('')}
    </section>`;
  }
  return `<section class="scene end" data-i="${i}"><img class="biglogo" src="${LOGO}">
    <div class="e1">${s.kind === 'free' ? '공식 다운로드 링크는' : '전체 딜과 가격 추이는'}</div><div class="e2">프로필 링크</div><div class="e3">plugazit.com</div></section>`;
}

export function memeHtml(meme, { ad = true } = {}) {
  const tl = timeline(meme);
  return `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard/dist/web/static/pretendard.css">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: ${W}px; height: ${H}px; background: #000; color: #fff; overflow: hidden;
    font-family: 'Pretendard', 'Noto Sans KR', 'Noto Color Emoji', sans-serif; }
  .top { position: absolute; top: 150px; left: 72px; right: 72px; display: flex; justify-content: space-between; align-items: center; z-index: 5; }
  .top img { height: 56px; }
  .ad { font-size: 26px; color: #a3a3a3; border: 1px solid rgba(255,255,255,0.3); padding: 8px 16px; }
  .scene { position: absolute; inset: 260px 72px 380px; display: none; flex-direction: column; justify-content: center; align-items: center; text-align: center; }
  .text .line { font-size: 104px; font-weight: 800; line-height: 1.2; letter-spacing: -0.02em; word-break: keep-all; }
  .tone-hot .line:last-child { color: #ff6b6b; }
  .tone-sad .line { color: #9aa0a6; }
  .product { gap: 22px; }
  .over { font-size: 64px; font-weight: 800; color: #ff6b6b; }
  .imgbox { width: 820px; height: 620px; background: #0f0f0f; border: 1px solid rgba(255,255,255,0.15); display: flex; align-items: center; justify-content: center; overflow: hidden; }
  .imgbox img { max-width: 100%; max-height: 100%; object-fit: contain; }
  .fallback { display: none; font-size: 48px; font-weight: 700; padding: 40px; }
  .meta { font-size: 32px; color: #a3a3a3; }
  .name { font-size: 64px; font-weight: 800; line-height: 1.15; word-break: keep-all; }
  .prices { display: flex; flex-direction: column; align-items: center; gap: 6px; }
  .orig { font-size: 40px; color: #8a8a8a; text-decoration: line-through; }
  .sale { font-size: 112px; font-weight: 900; color: #ff6b6b; letter-spacing: -0.02em; }
  .stamp { position: absolute; top: 40px; right: 10px; font-size: 80px; font-weight: 900; background: #ff3b3b; color: #fff; padding: 12px 28px; transform-origin: center; }
  .until { font-size: 34px; color: #fff; border: 1px solid rgba(255,255,255,0.4); padding: 8px 18px; }
  .react .half { width: 100%; display: flex; flex-direction: column; align-items: center; gap: 18px; }
  .react .rline { font-size: 88px; font-weight: 800; }
  .react .big { font-size: 120px; font-weight: 900; }
  .react .big.hot { color: #ff6b6b; }
  .react .small { font-size: 36px; color: #a3a3a3; word-break: keep-all; }
  .list { gap: 34px; align-items: stretch; }
  .ltitle { font-size: 72px; font-weight: 800; text-align: center; }
  .row { display: flex; gap: 28px; align-items: center; text-align: left; }
  .thumb .imgbox { width: 240px; height: 240px; }
  .rname { font-size: 46px; font-weight: 800; line-height: 1.15; word-break: keep-all; }
  .rprice { font-size: 40px; margin-top: 8px; } .rprice b { color: #ff6b6b; font-weight: 900; } .rprice s { color: #8a8a8a; font-size: 32px; } .rprice i { font-style: normal; color: #fff; background: #ff3b3b; padding: 2px 10px; margin-left: 8px; }
  .end { gap: 26px; } .biglogo { height: 110px; margin-bottom: 30px; }
  .e1 { font-size: 64px; font-weight: 700; } .e2 { font-size: 104px; font-weight: 900; color: #ff6b6b; } .e3 { font-size: 56px; font-weight: 700; color: #a3a3a3; }
</style></head><body>
<div class="top"><img src="${LOGO}" alt="PlugAzit">${ad ? '<span class="ad">광고 · 제휴 링크 포함</span>' : ''}</div>
${meme.scenes.map(sceneHtml).join('\n')}
<script>
const TL = ${JSON.stringify(tl.scenes)};
const ease = x => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
const pop = x => { x = Math.min(1, Math.max(0, x)); return x < 1 ? 0.7 + 0.42 * Math.sin(x * Math.PI * 0.75) : 1; };
const fmt = (n, won) => won ? '약 ₩' + (Math.round(n / 100) * 100).toLocaleString('ko-KR') : '$' + n.toFixed(2);
window.renderAt = (t) => {
  document.querySelectorAll('.scene').forEach((el, i) => {
    const s = TL[i];
    const on = t >= s.start && t < s.end || (i === TL.length - 1 && t >= s.start);
    el.style.display = on ? 'flex' : 'none';
    if (!on) return;
    const lt = t - s.start;
    el.style.opacity = String(Math.min(1, lt / 0.12));
    if (el.classList.contains('text')) el.querySelectorAll('.line').forEach((ln, k) => {
      const x = (lt - k * 0.35) / 0.35; ln.style.opacity = String(Math.min(1, Math.max(0, x * 2))); ln.style.transform = 'scale(' + pop(x) + ')';
    });
    if (el.classList.contains('product')) {
      const img = el.querySelector('.imgbox'); img.style.transform = 'scale(' + (0.9 + 0.1 * ease(lt / 0.5) + 0.03 * lt / 4) + ')';
      const sale = el.querySelector('.sale'); const stamp = el.querySelector('.stamp');
      const from = Number(el.dataset.from), to = Number(el.dataset.to);
      if (el.dataset.reveal === '1' && el.dataset.from) {
        const x = ease((lt - 0.8) / 0.7);
        sale.textContent = x >= 1 ? sale.dataset.final : fmt(from + (to - from) * x, el.dataset.won === '1');
      }
      const sx = (lt - (el.dataset.reveal === '1' ? 1.5 : 0.3)) / 0.3;
      stamp.style.opacity = sx > 0 ? '1' : '0'; stamp.style.transform = 'rotate(-8deg) scale(' + (sx > 0 ? (sx < 1 ? 1.6 - 0.6 * ease(sx) : 1) : 0) + ')';
    }
    if (el.classList.contains('react')) {
      const half = (s.end - s.start) / 2; const b = lt >= half;
      el.querySelector('.a').style.display = b ? 'none' : 'flex'; el.querySelector('.b').style.display = b ? 'flex' : 'none';
      const x = b ? lt - half : lt; const shake = b && x < 0.5 ? Math.sin(x * 60) * 14 * (0.5 - x) : 0;
      el.querySelector(b ? '.b' : '.a').style.transform = 'translateX(' + shake + 'px) scale(' + pop(x / 0.35) + ')';
    }
    if (el.classList.contains('list')) el.querySelectorAll('.row').forEach((r, k) => {
      const x = ease((lt - 0.4 - k * 0.55) / 0.4); r.style.opacity = String(x); r.style.transform = 'translateX(' + (1 - x) * 120 + 'px)';
    });
    if (el.classList.contains('end')) el.style.transform = 'scale(' + (0.92 + 0.08 * ease(lt / 0.4)) + ')';
  });
};
window.renderAt(0);
</script></body></html>`;
}

function loadChromium() {
  return createRequire(import.meta.url)('playwright').chromium;
}

// -> { file, cover, broken, duration }
export async function renderMemeReel(meme, outDir, { ad = true, seed = 1, file = 'meme-reel.mp4' } = {}) {
  const tl = timeline(meme);
  const frames = path.join(outDir, '.meme-frames');
  fs.rmSync(frames, { recursive: true, force: true });
  fs.mkdirSync(frames, { recursive: true });
  const htmlFile = path.join(outDir, '.meme.html');
  fs.writeFileSync(htmlFile, memeHtml(meme, { ad }));
  const browser = await loadChromium().launch();
  let broken = [];
  const cover = 'meme-cover.jpg';
  try {
    const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    await page.goto(pathToFileURL(htmlFile).href, { waitUntil: 'networkidle', timeout: 60000 }).catch(() => {});
    await page.evaluate(() => document.fonts && document.fonts.ready).catch(() => {});
    broken = await page.evaluate(() => [...document.images].filter(im => !im.closest('.top') && !im.classList.contains('biglogo') && (!im.complete || im.naturalWidth < 40)).map(im => im.src));
    const total = Math.ceil(tl.total * FPS);
    for (let f = 0; f < total; f++) {
      await page.evaluate(t => window.renderAt(t), f / FPS);
      await page.screenshot({ path: path.join(frames, `f${String(f).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 90 });
    }
    // cover: the first price landing, or the middle of the video
    await page.evaluate(t => window.renderAt(t), (tl.hits[0] ?? tl.total / 2) + 0.6);
    await page.screenshot({ path: path.join(outDir, cover), type: 'jpeg', quality: 92 });
  } finally {
    await browser.close();
  }
  const wav = path.join(outDir, '.meme-beat.wav');
  writeBeatWav(wav, { seconds: tl.total, seed, hits: tl.hits });
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', path.join(frames, 'f%04d.jpg'), '-i', wav,
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart',
    path.join(outDir, file)], { stdio: 'inherit' });
  fs.rmSync(frames, { recursive: true, force: true });
  fs.rmSync(htmlFile, { force: true });
  fs.rmSync(wav, { force: true });
  return { file, cover, broken: [...new Set(broken)], duration: tl.total };
}
