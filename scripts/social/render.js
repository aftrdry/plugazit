// Renders a post: PNG slides (feed 4:5) and a reel (9:16 MP4 made from the same slides).
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath, pathToFileURL } from 'url';
import { createRequire } from 'module';
import { SIZES, coverSlide, itemSlide, outroSlide } from './slides.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const LOGO = pathToFileURL(path.join(here, 'assets', 'logo-white.png')).href;
const SECONDS_PER_SLIDE = 2.6;
const FADE = 0.35;

function loadChromium() {
  return createRequire(import.meta.url)('playwright').chromium;
}

function slideHtmls(size, post) {
  const n = post.cards.length;
  return [
    coverSlide(size, { kind: post.kind, cards: post.cards, dateLabel: post.dateLabel, logoUrl: LOGO, ad: post.ad !== false }),
    ...post.cards.map((c, i) => itemSlide(size, c, { index: i + 1, total: n, logoUrl: LOGO })),
    outroSlide(size, { kind: post.kind, logoUrl: LOGO, krwRate: post.cards.some(c => c.saleKrw) ? post.krwRate : null, ad: post.ad !== false })
  ];
}

async function shoot(browser, size, htmls, outDir, prefix) {
  const { width, height } = SIZES[size];
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  const files = [];
  const broken = [];
  try {
    for (let i = 0; i < htmls.length; i++) {
      const tmp = path.join(outDir, `.${prefix}-${i}.html`);
      fs.writeFileSync(tmp, htmls[i]);
      await page.goto(pathToFileURL(tmp).href, { waitUntil: 'networkidle', timeout: 45000 }).catch(() => {});
      await page.evaluate(() => document.fonts && document.fonts.ready).catch(() => {});
      // product images that did not load show the brand/title fallback; report them
      const bad = await page.evaluate(() => Array.from(document.images).filter(im => !im.className && (!im.complete || im.naturalWidth < 40)).map(im => im.src));
      broken.push(...bad);
      const file = path.join(outDir, `${prefix}-${String(i + 1).padStart(2, '0')}.png`);
      await page.screenshot({ path: file, type: 'png' });
      fs.unlinkSync(tmp);
      files.push(path.basename(file));
    }
  } finally {
    await page.close();
  }
  return { files, broken };
}

// Slides -> MP4 (H.264, 30 fps, yuv420p, AAC silent track): what Instagram Reels accepts.
export function makeReel(outDir, frames, file = 'reel.mp4') {
  const args = ['-y', '-loglevel', 'error'];
  frames.forEach(f => args.push('-loop', '1', '-t', String(SECONDS_PER_SLIDE + FADE), '-i', path.join(outDir, f)));
  args.push('-f', 'lavfi', '-t', String(frames.length * SECONDS_PER_SLIDE + FADE), '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100');
  let filter = '';
  let last = '[0:v]';
  for (let i = 1; i < frames.length; i++) {
    const out = `[v${i}]`;
    filter += `${last}[${i}:v]xfade=transition=fade:duration=${FADE}:offset=${(i * SECONDS_PER_SLIDE).toFixed(2)}${out};`;
    last = out;
  }
  filter += `${last}format=yuv420p,fps=30[vout]`;
  args.push('-filter_complex', filter, '-map', '[vout]', '-map', `${frames.length}:a`,
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-c:a', 'aac', '-b:a', '128k', '-shortest', '-movflags', '+faststart',
    path.join(outDir, file));
  execFileSync('ffmpeg', args, { stdio: 'inherit' });
  return file;
}

export async function renderPost(post, outDir, { reel = true } = {}) {
  fs.mkdirSync(outDir, { recursive: true });
  const chromium = loadChromium();
  const browser = await chromium.launch();
  try {
    const feed = await shoot(browser, 'feed', slideHtmls('feed', post), outDir, 'feed');
    let reelFile = null;
    if (reel) {
      const tall = await shoot(browser, 'reel', slideHtmls('reel', post), outDir, 'reel');
      reelFile = makeReel(outDir, tall.files);
    }
    return { feed: feed.files, reel: reelFile, brokenImages: [...new Set(feed.broken)] };
  } finally {
    await browser.close();
  }
}
