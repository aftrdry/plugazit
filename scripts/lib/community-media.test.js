// community-media.js is a classic browser script (window.PlugAzitMedia): load it in a vm.
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { fileURLToPath } from 'url';
import { makeChecker } from './test-helpers.js';

const { eq, done } = makeChecker();
const here = path.dirname(fileURLToPath(import.meta.url));
const sandbox = { URL };
sandbox.window = sandbox;
vm.runInNewContext(fs.readFileSync(path.join(here, '..', '..', 'community-media.js'), 'utf8'), sandbox);
const M = sandbox.PlugAzitMedia;
const plain = v => JSON.parse(JSON.stringify(v));
const SB = 'https://pxmkzyhayxsvbbftncwy.supabase.co';

// YouTube URLs
eq('watch url', plain(M.parseYouTube('https://www.youtube.com/watch?v=dQw4w9WgXcQ')), { id: 'dQw4w9WgXcQ', start: 0 });
eq('youtu.be with t', plain(M.parseYouTube('https://youtu.be/dQw4w9WgXcQ?t=90')), { id: 'dQw4w9WgXcQ', start: 90 });
eq('shorts', plain(M.parseYouTube('https://youtube.com/shorts/dQw4w9WgXcQ?si=abc')), { id: 'dQw4w9WgXcQ', start: 0 });
eq('mobile + 1m30s', plain(M.parseYouTube('https://m.youtube.com/watch?v=dQw4w9WgXcQ&t=1m30s')), { id: 'dQw4w9WgXcQ', start: 90 });
eq('bad id rejected', M.parseYouTube('https://www.youtube.com/watch?v=abc'), null);
eq('look-alike host rejected', M.parseYouTube('https://youtube.com.evil.io/watch?v=dQw4w9WgXcQ'), null);
eq('javascript: rejected', M.parseYouTube('javascript:alert(1)'), null);

// classify
eq('soundcloud', M.classifyUrl('https://soundcloud.com/artist/track'), 'soundcloud');
eq('mp3', M.classifyUrl('https://x.com/a.mp3?dl=1'), 'audio');
eq('plain link', M.classifyUrl('https://plugazit.com/'), 'link');

// tail trimming
eq('sentence period', M.trimUrlTail('https://a.com/x.'), 'https://a.com/x');
eq('closing paren', M.trimUrlTail('https://a.com/x)'), 'https://a.com/x');
eq('balanced paren kept', M.trimUrlTail('https://en.wikipedia.org/wiki/A_(b)'), 'https://en.wikipedia.org/wiki/A_(b)');

// rendering
const r = M.renderContent;
eq('bare link autolinked', r('see https://plugazit.com/a?x=1&y=2.'),
  'see <a href="https://plugazit.com/a?x=1&amp;y=2" target="_blank" rel="noopener noreferrer nofollow ugc" class="post-inline-link">https://plugazit.com/a?x=1&amp;y=2</a>.');
eq('youtube embed, newline around block swallowed', r('hi\nhttps://youtu.be/dQw4w9WgXcQ\nbye'),
  'hi<div class="inline-media-box inline-video-box"><iframe src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ" title="YouTube" loading="lazy" frameborder="0" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>bye');
eq('old video token -> embed', r('[동영상링크](https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=5)').includes('embed/dQw4w9WgXcQ?start=5'), true);
eq('old link token', r('[링크](https://a.com/)'), '<a href="https://a.com/" target="_blank" rel="noopener noreferrer nofollow ugc" class="post-inline-link">https://a.com/</a>');
eq('image token', r('![이미지첨부](https://a.com/p.png)'), '<img src="https://a.com/p.png" alt="" loading="lazy" referrerpolicy="no-referrer" class="post-inline-image">');
eq('audio token without extension still a player', r('[오디오링크](https://a.com/stream)').includes('<audio preload="metadata" src="https://a.com/stream">'), true);
eq('bold around link', r('**https://a.com**').startsWith('<b style="font-weight:800;"><a href="https://a.com/"'), true);
eq('underline kept', r('[밑줄]hi[/밑줄]'), '<u style="text-underline-offset:4px;">hi</u>');
eq('script escaped', r('<script>alert(1)</script>'), '&lt;script&gt;alert(1)&lt;/script&gt;');
eq('attribute breakout escaped', r('https://a.com/"onmouseover="x').includes('"onmouseover'), false);
eq('javascript token left as text', r('[링크](javascript:alert(1))'), '[링크](javascript:alert(1))');
eq('image token with javascript left as text', r('![이미지첨부](javascript:x)'), '![이미지첨부](javascript:x)');
eq('null chars stripped', r('a\u00000\u0000b'), 'a0b');

// editor round trip shape
const ed = M.storedToEditorHtml('a\n![이미지첨부](https://a.com/p.png)\nb https://a.com', 'Remove');
eq('editor card has token', ed.includes('data-token="![이미지첨부](https://a.com/p.png)"'), true);
eq('editor link anchor', ed.includes('<a href="https://a.com/" target="_blank" rel="noopener noreferrer">https://a.com</a>'), true);

// files
eq('jpeg ok', plain(M.checkFile({ type: 'image/jpeg', size: 2e6 })), { ok: true, kind: 'image', ext: 'jpg', contentType: 'image/jpeg' });
eq('image too large', M.checkFile({ type: 'image/png', size: 11 * 1048576 }).error, 'size');
eq('svg refused', M.checkFile({ type: 'image/svg+xml', size: 10 }).error, 'type');
eq('html refused', M.checkFile({ type: 'text/html', size: 10 }).error, 'type');
eq('audio in image picker refused', M.checkFile({ type: 'audio/mpeg', size: 10 }, 'image').error, 'type');
eq('wav ok', M.checkFile({ type: 'audio/x-wav', size: 15e6 }).ext, 'wav');
eq('empty refused', M.checkFile({ type: 'image/png', size: 0 }).error, 'empty');
const p = M.buildUploadPath('uid-1', 'png', new Date(Date.UTC(2026, 11, 13)), 'ab/c');
eq('path under user id and month', /^uid-1\/2026-12\/[a-z0-9]+abc\.png$/.test(p), true);
eq('public url', M.publicUrl(SB, 'u/2026-12/x.png'), `${SB}/storage/v1/object/public/community-media/u/2026-12/x.png`);
eq('own storage url', M.isOwnStorageUrl(M.publicUrl(SB, 'u/x.png'), SB), true);


// audio with name / size
const own = M.publicUrl(SB, 'u/2026-12/k.mp3');
const audioTok = M.segmentToStored(M.uploadedSegment('audio', own, 'My Loop (final).mp3', 1572864));
eq('audio token keeps encoded name', audioTok, `[오디오링크|My%20Loop%20%28final%29.mp3|1572864](${own})`);
const ah = r(audioTok);
eq('audio player shows name', ah.includes('<span class="pa-audio-name">My Loop (final).mp3</span>'), true);
eq('audio player shows size', ah.includes('<span class="pa-audio-size">1.5 MB</span>'), true);
eq('custom player, no native controls', ah.includes('controls'), false);

// files
const pdf = M.publicUrl(SB, 'u/2026-12/k.pdf');
const fileTok = M.segmentToStored(M.uploadedSegment('file', pdf, '매뉴얼 <v2>.pdf', 2048));
eq('file token', fileTok, `[파일|${encodeURIComponent('매뉴얼 <v2>.pdf')}|2048](${pdf})`);
const fh = r(fileTok);
eq('file card name escaped', fh.includes('<span class="pa-file-name">매뉴얼 &lt;v2&gt;.pdf</span>'), true);
eq('file card meta', fh.includes('<span class="pa-file-meta">PDF · 2 KB</span>'), true);
eq('pdf has open button', fh.includes(`href="${pdf}" target="_blank"`), true);
eq('download uses ?download=name', fh.includes(`${pdf}?download=${encodeURIComponent('매뉴얼 <v2>.pdf')}`), true);
eq('zip has no open button', r(M.segmentToStored(M.uploadedSegment('file', M.publicUrl(SB, 'u/x.zip'), 'a.zip', 9))).includes('target="_blank"'), false);
eq('file token from another host is just a link', r('[파일|setup.exe|10](https://evil.example/setup.exe)'),
  '<a href="https://evil.example/setup.exe" target="_blank" rel="noopener noreferrer nofollow ugc" class="post-inline-link">https://evil.example/setup.exe</a>');
eq('name cannot break the token', M.tokenize(`[파일|a%5D%29b|1](${pdf}) tail`).length, 2);
eq('editor card round trip for file', M.storedToEditorHtml(fileTok, {}).includes(`data-token="${fileTok.replace(/&/g, '&amp;')}"`), true);
eq('editor card has move + drag tools', /editor-embed-handle[\s\S]*data-dir="up"[\s\S]*data-dir="down"[\s\S]*editor-embed-remove/.test(M.editorCardHtml({ type: 'image', url: 'https://a.com/p.png' }, {})), true);

eq('pdf allowed', plain(M.checkFile({ name: 'Manual.PDF', type: 'application/pdf', size: 10 })), { ok: true, kind: 'file', ext: 'pdf', contentType: 'application/pdf' });
eq('preset with empty type allowed', M.checkFile({ name: 'bass.fxp', type: '', size: 10 }).contentType, 'application/octet-stream');
eq('zip content type fixed', M.checkFile({ name: 'kit.zip', type: 'application/x-zip-compressed', size: 10 }).contentType, 'application/zip');
eq('flac with empty type is audio', M.checkFile({ name: 'a.flac', type: '', size: 10 }).kind, 'audio');
['exe', 'msi', 'bat', 'cmd', 'sh', 'ps1', 'js', 'html', 'svg', 'jar', 'apk', 'dmg', 'pkg', 'app', 'scr', 'vbs', 'dll', 'php']
  .forEach(e => eq(`${e} refused`, M.checkFile({ name: `x.${e}`, type: 'application/octet-stream', size: 10 }).error, 'type'));
eq('file over 50MB refused', M.checkFile({ name: 'a.zip', type: 'application/zip', size: 51 * 1048576 }).error, 'size');
eq('image picker refuses pdf', M.checkFile({ name: 'a.pdf', type: 'application/pdf', size: 10 }, 'image').error, 'type');

done();
