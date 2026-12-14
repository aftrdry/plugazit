// Late-evening check: fails (so GitHub e-mails the owner) when no evening post went out today.
// Runs after the last posting try (23:19 KST). It checks the last evening whose posting tries are over:
// from 23:30 KST that is tonight, before 23:30 it is the evening before. So a run GitHub starts hours late
// (01:30, or 14:18 the next afternoon as on 12/14) checks the evening that already ended, instead of
// failing on today's evening that has not started yet.
//
//   node scripts/social/check-posted.js
import fs from 'fs';
import { fileURLToPath } from 'url';
import { readHistory } from './storage.js';
import { kstDay, inPostingWindow } from './select.js';

// 23:30 KST: after the last posting try (23:19 KST).
const LAST_TRY_DONE_MS = 23.5 * 60 * 60 * 1000;

export function eveningPostOf(history, now = Date.now()) {
  const day = kstDay(Number(now) - LAST_TRY_DONE_MS);
  return (history || []).find(h => {
    const t = Date.parse(h.posted_at);
    return Number.isFinite(t) && kstDay(t) === day && inPostingWindow(t);
  }) || null;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const post = eveningPostOf(await readHistory());
  if (post) {
    console.log(`[SOCIAL] tonight's post is up (posted ${post.posted_at}).`);
  } else {
    const msg = 'No Instagram post went out this evening (20:00-24:00 KST). Check the Instagram Post runs, then post by hand with workflow_dispatch (docs/instagram.md).';
    console.log(`::error::${msg}`);
    if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## 오늘 저녁 인스타그램 게시 없음\n${msg}\n`);
    process.exit(1);
  }
}
