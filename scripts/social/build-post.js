// Builds today's Instagram post (draft): picks the deals, renders the slides and the reel, writes
// manifest.json + caption.txt into the output folder. Publishing is a separate step (publish.js).
//
//   node scripts/social/build-post.js --out social-out [--kind auto|deals|free] [--no-reel] [--ids 12,34,56]
//        [--data rows.json] [--history history.json]   (local runs without Supabase credentials)
//        [--krw-rate 1449]                            (fixed KRW rate instead of fetching the day's)
import fs from 'fs';
import path from 'path';
import { selectDeals, selectFreebies, pickPostKind, scheduledSkipReason, toCard, buildCaption, productName } from './select.js';
import { renderPost } from './render.js';
import { postNeedsAdLabel } from './affiliate.js';
import { buildMeme } from './memes.js';
import { renderMemeReel } from './meme-video.js';
import { fetchKrwRate } from './fx.js';
import { fetchActiveDeals, readHistory, imageReachable } from './storage.js';
import { parseDealIds, pickNamedDeals } from './manual-reel.js';

function arg(name, fallback = null) {
  const i = process.argv.indexOf(`--${name}`);
  if (i === -1) return fallback;
  const v = process.argv[i + 1];
  return v && !v.startsWith('--') ? v : true;
}

const outDir = path.resolve(String(arg('out', 'social-out')));
const now = Date.now();
const rows = arg('data') ? JSON.parse(fs.readFileSync(String(arg('data')), 'utf8')) : await fetchActiveDeals();
const history = arg('history') ? JSON.parse(fs.readFileSync(String(arg('history')), 'utf8'))
  : (arg('data') ? [] : await readHistory());

// Scheduled runs pass --once-per-day: they post only in the evening window and only once per KST day.
const skipReason = arg('once-per-day') ? scheduledSkipReason(history, now) : '';
if (skipReason) {
  console.log(`[SOCIAL] ${skipReason}; this run stops here.`);
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify({ skip: true, reason: skipReason }, null, 1));
  process.exit(0);
}

let kind = String(arg('kind', 'auto'));
if (kind === 'auto') kind = pickPostKind(rows, { now, history });
// --ids 384,219,195: exactly these active deals, in this order (re-posting a corrected post); the
// 14-day history rule is not applied. Otherwise a few spare candidates: a deal whose picture does
// not load is passed over.
const namedIds = parseDealIds(arg('ids') === true ? '' : arg('ids'));
const candidates = namedIds.length ? pickNamedDeals(rows, namedIds)
  : (kind === 'free' ? selectFreebies(rows, { now, history, count: 12 }) : selectDeals(rows, { now, history, count: 12 }));
if (namedIds.length && candidates.every(r => r.is_free)) kind = 'free';
const picked = [];
for (const r of candidates) {
  if (picked.length >= 5) break;
  if (await imageReachable(String(r.image_url).replace(/&amp;/g, '&').replace(/^http:\/\//, 'https://'))) picked.push(r);
  else console.log(`[SOCIAL] skipped (picture does not load): ${r.brand} ${r.title}`);
}
if (picked.length < 3) {
  console.log(`[SOCIAL] only ${picked.length} ${kind} items to post today; no post.`);
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify({ skip: true, kind, reason: 'fewer than 3 items' }, null, 1));
  process.exit(0);
}

const krwRate = arg('krw-rate') ? Number(arg('krw-rate')) : await fetchKrwRate();
console.log(krwRate ? `[SOCIAL] KRW rate ${krwRate}` : '[SOCIAL] no KRW rate today; prices stay in USD');
const cards = picked.map(r => toCard(r, now, { krwRate }));
const kst = new Date(now + 9 * 3600 * 1000);
const dateLabel = `${kst.getUTCFullYear()}.${kst.getUTCMonth() + 1}.${kst.getUTCDate()} 공식 스토어 기준`;
const ad = postNeedsAdLabel(cards);
console.log(`[SOCIAL] advertising label: ${ad ? 'on (affiliate links in this post)' : 'off (no affiliate link)'}`);
const caption = buildCaption(kind, cards, { now, krwRate, ad });
const rendered = await renderPost({ kind, cards, dateLabel, krwRate, ad }, outDir, { reel: false });

// The reel is a meme reel (memes.js) with the day's deals. If it cannot be made, the carousel still goes up.
let meme = null;
let memeOut = null;
if (!arg('no-reel')) {
  try {
    meme = buildMeme(kind, cards, { now, templateId: arg('meme') || '' });
    if (meme) {
      const seed = Math.floor((now + 9 * 3600 * 1000) / 86400000);
      memeOut = await renderMemeReel(meme, outDir, { ad: postNeedsAdLabel(meme.featured), seed });
      console.log(`[SOCIAL] meme reel "${meme.template}" (${memeOut.duration.toFixed(1)} s): ${meme.featured.map(productName).join(' | ')}`);
      if (memeOut.broken.length) console.log(`[SOCIAL] meme reel images that did not load: ${memeOut.broken.join(', ')}`);
    } else console.log('[SOCIAL] no meme template fits today\'s post; no reel');
  } catch (e) {
    console.log(`::warning::Meme reel not made (${e.message}); the carousel is posted without it.`);
    meme = null; memeOut = null;
  }
}
const reelCaption = meme && memeOut ? buildCaption(kind, meme.featured, { now, krwRate, ad: postNeedsAdLabel(meme.featured) }) : '';

const manifest = {
  kind,
  created_at: new Date(now).toISOString(),
  krw_rate: krwRate,
  ids: cards.map(c => c.id),
  cards,
  caption,
  feed: rendered.feed,
  reel: memeOut ? memeOut.file : null,
  reel_cover: memeOut ? memeOut.cover : null,
  reel_caption: reelCaption,
  reel_ids: meme && memeOut ? meme.featured.map(c => c.id) : [],
  meme: meme && memeOut ? { template: meme.template, label: meme.label } : null,
  brokenImages: rendered.brokenImages
};
fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 1));
fs.writeFileSync(path.join(outDir, 'caption.txt'), caption);
console.log(`[SOCIAL] ${kind} post: ${cards.map(productName).join(' | ')}`);
console.log(`[SOCIAL] ${rendered.feed.length} feed slides${memeOut ? ` + ${memeOut.file}` : ''} in ${outDir}`);
if (rendered.brokenImages.length) console.log(`[SOCIAL] product images that did not load (fallback text shown): ${rendered.brokenImages.join(', ')}`);

// GitHub Actions run page: show the draft for review
if (process.env.GITHUB_STEP_SUMMARY) {
  const lines = [`## Instagram 게시물 초안 (${kind})`, '', '이미지/영상은 이 실행의 Artifacts(social-draft)에서 내려받아 확인하세요.', '',
    '| # | 제품 | 가격 |', '| --- | --- | --- |',
    ...cards.map((c, i) => `| ${i + 1} | ${c.brand} ${c.title} | ${c.isFree ? '무료' : `−${c.rate}% ${c.sale} (정가 ${c.original})`}${c.until ? ` · ${c.until}` : ''} |`),
    '', '### 캡션', '```', caption, '```'];
  if (meme && memeOut) lines.push('', `### 밈 릴스: ${meme.label}`, '```', reelCaption, '```');
  if (rendered.brokenImages.length) lines.push('', `⚠️ 이미지가 안 열린 제품: ${rendered.brokenImages.length}개 (대체 텍스트로 표시됨)`);
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join('\n') + '\n');
}
