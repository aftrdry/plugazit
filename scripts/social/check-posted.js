// Late-evening check: fails (so GitHub e-mails the owner) when no evening post went out today.
// Runs after the last posting try (23:19 KST). A run that GitHub starts after midnight checks the
// evening that just ended (KST day of now - 6 h).
//
//   node scripts/social/check-posted.js
import fs from 'fs';
import { fileURLToPath } from 'url';
import { readHistory } from './storage.js';
import { kstDay, inPostingWindow } from './select.js';

export function eveningPostOf(history, now = Date.now()) {
  const day = kstDay(Number(now) - 6 * 60 * 60 * 1000);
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
