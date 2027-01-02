// Publishes a draft built by build-post.js: uploads the media to the public Supabase Storage bucket,
// posts the carousel (and the reel), and records the posted deal ids in history.json.
//
//   node scripts/social/publish.js --dir social-out [--format auto|carousel|reel|both]
// auto (default) = the carousel (card news) and the meme reel (memes.js), as the owner asked on 2027-01-02.
// carousel = card news only; reel = the meme reel only.
import fs from 'fs';
import path from 'path';
import { ensureBucket, upload, readHistory, writeHistory } from './storage.js';
import { scheduledSkipReason } from './select.js';
import { igEnv, verifyAccount, publishCarousel, publishReel, permalink, tokenExpiry } from './instagram.js';

function arg(name, fallback = null) {
  const i = process.argv.indexOf(`--${name}`);
  return i === -1 ? fallback : process.argv[i + 1];
}

const dir = path.resolve(arg('dir', 'social-out'));
let format = arg('format', 'auto');
if (format === 'auto') format = 'both';
const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
if (manifest.skip) {
  console.log(`[SOCIAL] nothing to publish (${manifest.reason})`);
  process.exit(0);
}

// Second check right before posting (a run that waited in the queue may find today's post already up,
// or the evening window over).
if (process.env.SOCIAL_ONCE_PER_DAY === 'true') {
  const reason = scheduledSkipReason(await readHistory());
  if (reason) {
    console.log(`[SOCIAL] ${reason}; nothing to publish.`);
    process.exit(0);
  }
}

const env = igEnv(); // fails early, before uploading, when the Instagram secrets are missing
const account = await verifyAccount(env);
console.log(`[SOCIAL] publishing as @${account.username || account.id} via ${env.host}`);
const expiry = await tokenExpiry(env);
if (expiry.known) {
  if (expiry.days === null) console.log(`[SOCIAL] token: ${expiry.type || 'token'}, never expires`);
  else {
    const when = new Date(expiry.expiresAt * 1000).toISOString().slice(0, 10);
    console.log(`[SOCIAL] token: ${expiry.type || 'token'}, expires ${when} (${expiry.days} days left)`);
    // GitHub shows ::warning:: on the run page; the weekly check reads this line too.
    if (expiry.days <= 14) console.log(`::warning::Instagram token expires ${when} (${expiry.days} days). Replace IG_ACCESS_TOKEN (docs/instagram.md).`);
  }
} else if (expiry.error) console.log(`[SOCIAL] token expiry not checked: ${expiry.error}`);
await ensureBucket();
const stamp = manifest.created_at.replace(/[:.]/g, '-');
const folder = `posts/${stamp}`;

const imageUrls = [];
for (const f of manifest.feed) imageUrls.push(await upload(`${folder}/${f}`, path.join(dir, f), 'image/png'));
const reelUrl = manifest.reel ? await upload(`${folder}/${manifest.reel}`, path.join(dir, manifest.reel), 'video/mp4') : '';
const reelCoverUrl = manifest.reel_cover ? await upload(`${folder}/${manifest.reel_cover}`, path.join(dir, manifest.reel_cover), 'image/jpeg') : imageUrls[0];

const published = [];
let recorded = false;
// Written as soon as the first item is live: if a later step fails, the next scheduled run must not post again.
const recordHistory = async () => {
  if (recorded) return;
  const history = await readHistory();
  const postedAt = new Date().toISOString();
  for (const id of manifest.ids) history.push({ id, posted_at: postedAt, kind: manifest.kind });
  await writeHistory(history);
  recorded = true;
};
if (format === 'carousel' || format === 'both') {
  const id = await publishCarousel(env, imageUrls.slice(0, 10), manifest.caption);
  await recordHistory();
  published.push({ type: 'carousel', id, link: await permalink(env, id).catch(() => '') });
}
if ((format === 'reel' || format === 'both') && reelUrl) {
  const id = await publishReel(env, reelUrl, manifest.reel_caption || manifest.caption, { coverUrl: reelCoverUrl });
  await recordHistory();
  published.push({ type: 'reel', id, link: await permalink(env, id).catch(() => '') });
}

for (const p of published) console.log(`[SOCIAL] published ${p.type}: ${p.link || p.id}`);
if (process.env.GITHUB_STEP_SUMMARY) {
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, ['## Instagram 게시 완료', ...published.map(p => `- ${p.type}: ${p.link || p.id}`)].join('\n') + '\n');
}
