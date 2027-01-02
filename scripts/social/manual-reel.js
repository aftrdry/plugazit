// Posts a reel the owner edited by hand (CapCut, Vrew, ...) with the same caption the daily posts use:
// [광고] first line, won prices with the store's USD price, sourced descriptions, hashtags, ad notice.
//
// The video must be at a public https URL. The easy way: upload the MP4 in the Supabase dashboard to
// Storage > social > manual/ and pass its path (manual/1212-decapitator.mp4).
//
//   node scripts/social/manual-reel.js --video manual/1212.mp4 [--deals 203,154] [--kind deals|free]
//        [--intro "첫 줄 아래에 넣을 내 문장"] [--cover manual/1212-cover.jpg | --thumb-ms 1500]
//        [--counts-as-today true|false] [--dry-run]
//
// --deals: deal ids in the order the video shows them (ids are in the site's deal links and the DB).
//          Empty: picks today's deals the way the daily post does.
// --counts-as-today (default true): the evening carousel then skips today, so the feed gets one post a day.
import { selectDeals, selectFreebies, toCard, buildCaption } from './select.js';
import { postNeedsAdLabel } from './affiliate.js';
import { fetchActiveDeals, readHistory, writeHistory, publicUrl, request } from './storage.js';
import { igEnv, verifyAccount, publishReel, permalink } from './instagram.js';
import { fetchKrwRate } from './fx.js';
import fs from 'fs';

function arg(name, fallback = '') {
  const i = process.argv.indexOf(`--${name}`);
  if (i === -1) return fallback;
  const v = process.argv[i + 1];
  return v === undefined || v.startsWith('--') ? 'true' : v;
}

// "manual/x.mp4" (a path in the public social bucket) or a full https URL.
export function resolveMediaUrl(value, toPublicUrl = publicUrl) {
  const v = String(value || '').trim();
  if (!v) return '';
  if (/^https:\/\//i.test(v)) return v;
  if (/^http:\/\//i.test(v)) throw new Error('the video URL must be https');
  return toPublicUrl(v.replace(/^\/+/, '').replace(/^social\//, ''));
}

export function parseDealIds(value) {
  return String(value || '').split(/[\s,]+/).map(s => s.trim()).filter(Boolean).map(Number).filter(n => Number.isInteger(n) && n > 0);
}

// The deals named, in the order given. Every id must be an active deal, so a typo cannot post a wrong price.
export function pickNamedDeals(rows, ids) {
  const byId = new Map((rows || []).map(r => [Number(r.id), r]));
  const missing = ids.filter(id => !byId.has(id));
  if (missing.length) throw new Error(`not active deals: ${missing.join(', ')}`);
  return ids.map(id => byId.get(id));
}

async function checkVideo(url) {
  const res = await request(url, { method: 'HEAD' });
  if (res.status !== 200) throw new Error(`the video does not open (HTTP ${res.status}): ${url}`);
}

if (process.argv[1] && process.argv[1].endsWith('manual-reel.js')) {
  const now = Date.now();
  const dryRun = arg('dry-run') === 'true';
  const videoUrl = resolveMediaUrl(arg('video'));
  if (!videoUrl) throw new Error('--video is required (manual/<file>.mp4 in the social bucket, or an https URL)');
  const coverUrl = resolveMediaUrl(arg('cover'));
  const thumbMs = arg('thumb-ms') === '' ? null : Number(arg('thumb-ms'));
  const countsAsToday = arg('counts-as-today', 'true') !== 'false';

  const rows = await fetchActiveDeals();
  const history = await readHistory();
  const ids = parseDealIds(arg('deals'));
  let kind = arg('kind', '') || 'deals';
  let picked;
  if (ids.length) {
    picked = pickNamedDeals(rows, ids);
    if (!arg('kind')) kind = picked.every(r => r.is_free) ? 'free' : 'deals';
  } else {
    picked = kind === 'free' ? selectFreebies(rows, { now, history, count: 5 }) : selectDeals(rows, { now, history, count: 5 });
  }
  if (!picked.length) throw new Error('no deals for the caption');

  const krwRate = await fetchKrwRate();
  const cards = picked.map(r => toCard(r, now, { krwRate }));
  const caption = buildCaption(kind, cards, { now, krwRate, intro: arg('intro'), ad: postNeedsAdLabel(cards) });
  console.log(`[REEL] video: ${videoUrl}`);
  console.log(`[REEL] deals: ${cards.map(c => `${c.id} ${c.brand} ${c.title}`).join(' | ')}`);
  console.log(krwRate ? `[REEL] KRW rate ${krwRate}` : '[REEL] no KRW rate today; prices stay in USD');
  console.log(`----- caption -----\n${caption}\n-------------------`);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## 릴스 캡션${dryRun ? ' (미리보기, 게시 안 함)' : ''}\n\n\`\`\`\n${caption}\n\`\`\`\n`);

  await checkVideo(videoUrl);
  if (coverUrl) await checkVideo(coverUrl);
  if (dryRun) {
    console.log('[REEL] dry run: nothing posted');
  } else {
    const env = igEnv();
    const account = await verifyAccount(env);
    console.log(`[REEL] publishing as @${account.username || account.id}`);
    const id = await publishReel(env, videoUrl, caption, { coverUrl, thumbOffsetMs: Number.isFinite(thumbMs) ? thumbMs : null });
    if (countsAsToday) {
      const postedAt = new Date().toISOString();
      for (const c of cards) history.push({ id: c.id, posted_at: postedAt, kind: `manual-reel:${kind}` });
      await writeHistory(history);
    }
    const link = await permalink(env, id).catch(() => '');
    console.log(`[REEL] published reel: ${link || id}`);
    if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `\n## 릴스 게시 완료\n- ${link || id}\n`);
  }
}
