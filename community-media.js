/* Community post body: links, embeds and uploaded media (window.PlugAzitMedia).
 *
 * A post body is stored as plain text. Besides **bold** and [밑줄]…[/밑줄] it can hold:
 *   ![이미지첨부](url)            an image (uploads and older posts)
 *   [오디오링크](url)             an audio file (older posts)
 *   [오디오링크|name|size](url)   an uploaded audio file, with its file name and size in bytes
 *   [파일|name|size](url)         an uploaded file (PDF, zip, presets, MIDI…): a download card
 *   [링크](url), [동영상링크](url) older link tokens from the previous toolbar
 *   a bare http(s) URL            typed or pasted; becomes a link, or a player for YouTube,
 *                                 SoundCloud and audio-file URLs
 * Everything is escaped first; only http(s) URLs that parse are ever put in an attribute.
 * Classic browser script so scripts/lib/community-media.test.js can load it in a vm. */
(function (root) {
  'use strict';

  const BUCKET = 'community-media';
  const DEFAULT_SUPABASE_URL = 'https://pxmkzyhayxsvbbftncwy.supabase.co';
  const LIMITS = {
    image: { maxBytes: 10 * 1024 * 1024, types: { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp' } },
    audio: {
      maxBytes: 20 * 1024 * 1024,
      types: {
        'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/wave': 'wav',
        'audio/ogg': 'ogg', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/aac': 'aac', 'audio/webm': 'webm', 'audio/flac': 'flac', 'audio/x-flac': 'flac'
      },
      // Some browsers hand over audio files with an empty type: go by the extension then.
      exts: { mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', m4a: 'audio/mp4', aac: 'audio/aac', flac: 'audio/flac', webm: 'audio/webm' }
    },
    // Other files: an allowlist of extensions (never executables, scripts or HTML). Stored with a fixed
    // Content-Type by extension, whatever the browser says, and offered as a download.
    file: {
      maxBytes: 50 * 1024 * 1024,
      exts: {
        pdf: 'application/pdf', txt: 'text/plain',
        zip: 'application/zip', '7z': 'application/x-7z-compressed', rar: 'application/vnd.rar',
        mid: 'audio/midi', midi: 'audio/midi',
        fxp: 'application/octet-stream', fxb: 'application/octet-stream', vstpreset: 'application/octet-stream',
        aupreset: 'application/octet-stream', nmsv: 'application/octet-stream', h2p: 'application/octet-stream',
        vital: 'application/octet-stream', vitalbank: 'application/octet-stream', adg: 'application/octet-stream',
        adv: 'application/octet-stream', als: 'application/octet-stream', alp: 'application/octet-stream',
        flp: 'application/octet-stream', fst: 'application/octet-stream', nki: 'application/octet-stream',
        nkm: 'application/octet-stream', ksd: 'application/octet-stream', phaseplant: 'application/octet-stream',
        sfz: 'text/plain', sf2: 'application/octet-stream'
      }
    }
  };
  const FILE_ACCEPT = Object.keys(LIMITS.file.exts).map(e => `.${e}`).join(',');
  const MAX_FILES_PER_DROP = 10;
  const AUDIO_EXT_RX = /\.(mp3|wav|ogg|flac|m4a|aac|webm)(\?.*)?$/i;

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function parseSafeHttpUrl(rawUrl) {
    if (!rawUrl) return null;
    const trimmed = String(rawUrl).trim();
    if (!/^https?:\/\//i.test(trimmed)) return null;
    if (/[\s"'<>]/.test(trimmed)) return null;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
      return parsed.href;
    } catch (e) {
      return null;
    }
  }

  // "90", "1m30s", "1h2m3s" -> seconds
  function parseStartSeconds(raw) {
    if (!raw) return 0;
    const s = String(raw).trim();
    if (/^\d+$/.test(s)) return Number(s);
    const m = s.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/i);
    if (!m || !m[0]) return 0;
    return (Number(m[1]) || 0) * 3600 + (Number(m[2]) || 0) * 60 + (Number(m[3]) || 0);
  }

  // YouTube watch / youtu.be / shorts / embed / live URL -> { id, start } or null
  function parseYouTube(url) {
    const href = parseSafeHttpUrl(url);
    if (!href) return null;
    let u;
    try { u = new URL(href); } catch (e) { return null; }
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    let id = '';
    if (host === 'youtu.be') {
      id = u.pathname.split('/')[1] || '';
    } else if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com' || host === 'youtube-nocookie.com') {
      if (u.pathname === '/watch') id = u.searchParams.get('v') || '';
      else {
        const m = u.pathname.match(/^\/(?:shorts|embed|live|v)\/([^/?#]+)/);
        if (m) id = m[1];
      }
    } else {
      return null;
    }
    if (!/^[A-Za-z0-9_-]{11}$/.test(id)) return null;
    return { id, start: parseStartSeconds(u.searchParams.get('t') || u.searchParams.get('start')) };
  }

  function isSoundCloud(url) {
    return /^https:\/\/(w\.|www\.|m\.)?soundcloud\.com\/[^/]+/i.test(String(url || ''));
  }

  function isOwnStorageUrl(url, supabaseUrl = DEFAULT_SUPABASE_URL) {
    return String(url || '').indexOf(`${String(supabaseUrl).replace(/\/$/, '')}/storage/v1/object/public/${BUCKET}/`) === 0;
  }

  // What a URL becomes in a post: 'youtube' | 'soundcloud' | 'audio' | 'link'
  function classifyUrl(url) {
    if (parseYouTube(url)) return 'youtube';
    if (isSoundCloud(url)) return 'soundcloud';
    if (AUDIO_EXT_RX.test(String(url || ''))) return 'audio';
    return 'link';
  }

  // Trailing characters that end a sentence rather than the URL ("see https://x.com." / "(https://x.com)").
  function trimUrlTail(url) {
    let u = url;
    for (;;) {
      const last = u.slice(-1);
      if (/[.,!?;:'"]/.test(last)) { u = u.slice(0, -1); continue; }
      if (last === ')' && (u.match(/\(/g) || []).length < (u.match(/\)/g) || []).length) { u = u.slice(0, -1); continue; }
      break;
    }
    return u;
  }

  const TOKEN_RX = /!\[이미지첨부\]\(([^\s)]+)\)|\[(동영상링크|오디오링크|링크|파일)(?:\|([^|\]\s]*)\|(\d*))?\]\(([^\s)]+)\)|(https?:\/\/[^\s<>"'[\]*\u0000]+)/g;

  // File names live inside the token, so everything that could end it is percent-encoded.
  function encodeName(name) {
    return encodeURIComponent(String(name || '').slice(0, 180)).replace(/[()*!'~]/g, c => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  }
  function decodeName(enc) {
    try { return decodeURIComponent(enc || ''); } catch (e) { return ''; }
  }
  function nameFromUrl(url) {
    try { return decodeURIComponent(new URL(url).pathname.split('/').pop() || ''); } catch (e) { return ''; }
  }
  function extOf(name) {
    const m = String(name || '').toLowerCase().match(/\.([a-z0-9]{1,12})$/);
    return m ? m[1] : '';
  }
  function formatBytes(n) {
    const b = Number(n) || 0;
    if (!b) return '';
    if (b < 1024) return `${b} B`;
    if (b < 1048576) return `${Math.round(b / 1024)} KB`;
    return `${(b / 1048576).toFixed(b < 10485760 ? 1 : 0)} MB`;
  }

  // Raw body -> [{ type:'text', text } | { type:'image'|'audio'|'youtube'|'soundcloud'|'link', url, yt? }]
  function tokenize(rawText) {
    const raw = String(rawText || '').replace(/\u0000/g, '');
    const out = [];
    let last = 0;
    const pushText = s => { if (s) out.push({ type: 'text', text: s }); };
    TOKEN_RX.lastIndex = 0;
    let m;
    while ((m = TOKEN_RX.exec(raw))) {
      let matched = m[0];
      let seg = null;
      if (m[1] !== undefined) {
        const url = parseSafeHttpUrl(m[1]);
        if (url) seg = { type: 'image', url };
      } else if (m[2] !== undefined) {
        const url = parseSafeHttpUrl(m[5]);
        const meta = m[3] !== undefined ? { name: decodeName(m[3]), size: Number(m[4]) || 0 } : {};
        if (url && m[2] === '파일') {
          // Download cards only for files uploaded here; anything else stays a plain link.
          seg = isOwnStorageUrl(url) ? Object.assign({ type: 'file', url }, meta) : { type: 'link', url };
        } else if (url) {
          const kind = classifyUrl(url);
          seg = { type: m[2] === '오디오링크' && kind === 'link' ? 'audio' : kind, url };
          if (seg.type === 'audio') Object.assign(seg, meta);
        }
      } else {
        const trimmed = trimUrlTail(m[6]);
        const url = parseSafeHttpUrl(trimmed);
        if (url) {
          matched = trimmed;
          seg = { type: classifyUrl(url), url, text: trimmed };
          TOKEN_RX.lastIndex = m.index + trimmed.length;
        }
      }
      if (!seg) continue; // invalid URL: left as plain text
      if (seg.type === 'youtube') seg.yt = parseYouTube(seg.url);
      pushText(raw.slice(last, m.index));
      out.push(seg);
      last = m.index + matched.length;
    }
    pushText(raw.slice(last));
    // A player or image is its own block, so the line break right before and after it is implied.
    for (let i = 0; i < out.length; i++) {
      if (out[i].type === 'text' || out[i].type === 'link') continue;
      const prev = out[i - 1];
      const next = out[i + 1];
      if (prev && prev.type === 'text') prev.text = prev.text.replace(/[ \t]*\n?[ \t]*$/, '');
      if (next && next.type === 'text') next.text = next.text.replace(/^[ \t]*\n?[ \t]*/, '');
    }
    return out.filter(s => s.type !== 'text' || s.text);
  }

  // Stored form of a block segment (what the editor serializes it back to).
  function segmentToStored(seg) {
    if (seg.type === 'image') return `![이미지첨부](${seg.url})`;
    if (seg.type === 'audio') {
      if (seg.name) return `[오디오링크|${encodeName(seg.name)}|${Number(seg.size) || ''}](${seg.url})`;
      return AUDIO_EXT_RX.test(seg.url) ? seg.url : `[오디오링크](${seg.url})`;
    }
    if (seg.type === 'file') return `[파일|${encodeName(seg.name)}|${Number(seg.size) || ''}](${seg.url})`;
    return seg.text || seg.url;
  }

  function youTubeEmbedSrc(yt) {
    return `https://www.youtube-nocookie.com/embed/${yt.id}${yt.start ? `?start=${yt.start}` : ''}`;
  }

  const ICONS = {
    play: '<svg class="pa-ico-play" width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg><svg class="pa-ico-pause" width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>',
    file: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/></svg>',
    download: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>',
    open: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>',
    up: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg>',
    down: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>',
    grip: '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg>',
    remove: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>'
  };
  const DEFAULT_LABELS = {
    play: 'Play', download: 'Download', open: 'Open', remove: 'Remove', moveUp: 'Move up', moveDown: 'Move down', drag: 'Drag to move', audio: 'Audio', seek: 'Seek'
  };

  function fileDownloadUrl(seg) {
    const name = seg.name || nameFromUrl(seg.url);
    return `${seg.url}${seg.url.includes('?') ? '&' : '?'}download=${encodeURIComponent(name)}`;
  }

  // Dark audio player: a hidden <audio> driven by app.js (wireAudioPlayers); falls back to nothing
  // worse than a silent card if scripts fail.
  function audioPlayerHtml(seg, L) {
    const name = seg.name || nameFromUrl(seg.url) || L.audio;
    const size = formatBytes(seg.size);
    return `<div class="pa-audio" data-pa-audio>`
      + `<button type="button" class="pa-audio-play" aria-label="${escapeHtml(L.play)}">${ICONS.play}</button>`
      + `<div class="pa-audio-main"><div class="pa-audio-meta"><span class="pa-audio-name">${escapeHtml(name)}</span><span class="pa-audio-time">0:00</span></div>`
      + `<input type="range" class="pa-audio-seek" min="0" max="1000" value="0" step="1" aria-label="${escapeHtml(L.seek)}"></div>`
      + (size ? `<span class="pa-audio-size">${escapeHtml(size)}</span>` : '')
      + `<audio preload="metadata" src="${escapeHtml(seg.url)}"></audio></div>`;
  }

  function fileCardHtml(seg, L) {
    const name = seg.name || nameFromUrl(seg.url);
    const ext = extOf(name).toUpperCase();
    const meta = [ext, formatBytes(seg.size)].filter(Boolean).join(' · ');
    const openBtn = extOf(name) === 'pdf'
      ? `<a class="pa-file-btn" href="${escapeHtml(seg.url)}" target="_blank" rel="noopener noreferrer">${ICONS.open}<span>${escapeHtml(L.open)}</span></a>`
      : '';
    return `<div class="pa-file"><span class="pa-file-icon">${ICONS.file}</span>`
      + `<div class="pa-file-main"><span class="pa-file-name">${escapeHtml(name)}</span><span class="pa-file-meta">${escapeHtml(meta)}</span></div>`
      + `<div class="pa-file-actions">${openBtn}<a class="pa-file-btn" href="${escapeHtml(fileDownloadUrl(seg))}" rel="noopener noreferrer">${ICONS.download}<span>${escapeHtml(L.download)}</span></a></div></div>`;
  }

  function mediaHtml(seg, labels) {
    const L = Object.assign({}, DEFAULT_LABELS, labels || {});
    const src = escapeHtml(seg.url);
    if (seg.type === 'image') {
      return `<img src="${src}" alt="" loading="lazy" referrerpolicy="no-referrer" class="post-inline-image">`;
    }
    if (seg.type === 'audio') return audioPlayerHtml(seg, L);
    if (seg.type === 'file') return fileCardHtml(seg, L);
    if (seg.type === 'youtube') {
      return `<div class="inline-media-box inline-video-box"><iframe src="${escapeHtml(youTubeEmbedSrc(seg.yt))}" title="YouTube" loading="lazy" frameborder="0" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>`;
    }
    if (seg.type === 'soundcloud') {
      const scUrl = encodeURIComponent(seg.url);
      return `<div class="inline-media-box inline-sc-box"><iframe width="100%" height="166" scrolling="no" frameborder="no" allow="autoplay" loading="lazy" src="https://w.soundcloud.com/player/?url=${scUrl}&color=%23d96b6b&auto_play=false&show_comments=true"></iframe></div>`;
    }
    return `<a href="${src}" target="_blank" rel="noopener noreferrer nofollow ugc" class="post-inline-link">${escapeHtml(seg.text || seg.url)}</a>`;
  }

  function applyTextFormatting(escaped) {
    let safe = escaped;
    safe = safe.replace(/\*\*([\s\S]+?)\*\*/g, '<b style="font-weight:800;">$1</b>');
    safe = safe.replace(/\[밑줄\]([\s\S]+?)\[\/밑줄\]/g, '<u style="text-underline-offset:4px;">$1</u>');
    safe = safe.replace(/\*{4}([^\n]+)/g, '<b style="font-weight:800;">$1</b>');
    safe = safe.replace(/\[밑줄\]\[\/밑줄\]([^\n]+)/g, '<u style="text-underline-offset:4px;">$1</u>');
    safe = safe.replace(/\*{4}/g, '').replace(/\[밑줄\]\[\/밑줄\]/g, '');
    safe = safe.replace(/\[색상[^\]]*\]|\[\/색상\]|\[형광펜[^\]]*\]|\[\/형광펜\]/g, '');
    return safe;
  }

  // Segments -> HTML. Non-text segments become placeholders so bold/underline can still span them.
  function buildHtml(rawText, segHtml, formatText) {
    const parts = [];
    const joined = tokenize(rawText).map(seg => {
      if (seg.type === 'text') return seg.text;
      parts.push(segHtml(seg));
      return `\u0000${parts.length - 1}\u0000`;
    }).join('');
    return formatText(escapeHtml(joined)).replace(/\u0000(\d+)\u0000/g, (_, i) => parts[Number(i)]);
  }

  // Post / comment view.
  function renderContent(rawText, labels) {
    return buildHtml(rawText, seg => mediaHtml(seg, labels), applyTextFormatting);
  }

  // Editor card for a block segment; serializeEditor() reads data-token back.
  // labels: a string (old callers: the remove label) or an object of DEFAULT_LABELS keys.
  function editorCardHtml(seg, labels) {
    const L = Object.assign({}, DEFAULT_LABELS, typeof labels === 'string' ? { remove: labels } : (labels || {}));
    const preview = seg.type === 'image'
      ? `<img src="${escapeHtml(seg.url)}" alt="" referrerpolicy="no-referrer" draggable="false">`
      : mediaHtml(seg, L);
    const tool = (cls, icon, label, extra = '') => `<button type="button" class="${cls}" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}"${extra}>${icon}</button>`;
    return `<div class="editor-embed editor-embed-${seg.type}" contenteditable="false" data-token="${escapeHtml(segmentToStored(seg))}">${preview}`
      + `<div class="editor-embed-tools">`
      + `<span class="editor-embed-handle" draggable="true" role="button" aria-label="${escapeHtml(L.drag)}" title="${escapeHtml(L.drag)}">${ICONS.grip}</span>`
      + tool('editor-embed-move', ICONS.up, L.moveUp, ' data-dir="up"')
      + tool('editor-embed-move', ICONS.down, L.moveDown, ' data-dir="down"')
      + tool('editor-embed-remove', ICONS.remove, L.remove)
      + `</div></div>`;
  }

  // Stored body -> editor HTML (edit an existing post).
  function storedToEditorHtml(rawText, labels) {
    return buildHtml(rawText, seg => seg.type === 'link'
      ? `<a href="${escapeHtml(seg.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(seg.text || seg.url)}</a>`
      : editorCardHtml(seg, labels), escaped => {
      let html = escaped.replace(/\*\*([\s\S]+?)\*\*/g, '<b>$1</b>');
      html = html.replace(/\[밑줄\]([\s\S]+?)\[\/밑줄\]/g, '<u>$1</u>');
      html = html.replace(/\[색상[^\]]*\]|\[\/색상\]|\[형광펜[^\]]*\]|\[\/형광펜\]/g, '');
      return html.replace(/\n/g, '<br>');
    }).replace(/(<\/div>)(?=$|<br>)/g, '$1\u200B');
  }

  // Validate a picked / dropped / pasted file. kind: 'image' | 'audio' | 'file' | undefined (any).
  // -> { ok, kind, ext, contentType } or { ok:false, error:'type'|'empty'|'size', maxMb }
  function checkFile(file, kind) {
    const type = String((file && file.type) || '').toLowerCase();
    const ext = extOf(file && file.name);
    const size = Number(file && file.size) || 0;
    let found = null;
    if ((!kind || kind === 'image') && LIMITS.image.types[type]) found = { kind: 'image', ext: LIMITS.image.types[type], contentType: type };
    else if ((!kind || kind === 'audio') && LIMITS.audio.types[type]) found = { kind: 'audio', ext: LIMITS.audio.types[type], contentType: type };
    else if ((!kind || kind === 'audio') && !type && LIMITS.audio.exts[ext]) found = { kind: 'audio', ext, contentType: LIMITS.audio.exts[ext] };
    else if ((!kind || kind === 'file') && LIMITS.file.exts[ext]) found = { kind: 'file', ext, contentType: LIMITS.file.exts[ext] };
    if (!found) return { ok: false, error: 'type' };
    if (size <= 0) return { ok: false, error: 'empty' };
    const max = LIMITS[found.kind].maxBytes;
    if (size > max) return { ok: false, error: 'size', kind: found.kind, maxMb: max / 1048576 };
    return Object.assign({ ok: true }, found);
  }

  // <user id>/<yyyy-mm>/<random>.<ext> : the storage policy only lets a user write under their own id.
  function buildUploadPath(userId, ext, now, rand) {
    // Duck-typed, not instanceof: a Date from another realm (the Node test loads this file in a vm
    // context) failed instanceof, so the given date was ignored and the test broke when the month changed.
    const d = now && typeof now.getUTCFullYear === 'function' && !isNaN(now.getTime()) ? now : new Date();
    const month = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    const r = String(rand || '').replace(/[^a-z0-9]/gi, '') || Math.random().toString(36).slice(2);
    return `${userId}/${month}/${Date.now().toString(36)}${r}.${ext}`;
  }

  function publicUrl(supabaseUrl, path) {
    return `${String(supabaseUrl).replace(/\/$/, '')}/storage/v1/object/public/${BUCKET}/${path.split('/').map(encodeURIComponent).join('/')}`;
  }

  // Segment for an uploaded file, as stored in the post.
  function uploadedSegment(kind, url, name, size) {
    if (kind === 'image') return { type: 'image', url };
    return { type: kind === 'audio' ? 'audio' : 'file', url, name: String(name || '').slice(0, 180), size: Number(size) || 0 };
  }

  // Segment for a URL typed or pasted into the editor (link or player).
  function urlSegment(text) {
    const url = parseSafeHttpUrl(trimUrlTail(String(text || '').trim()));
    if (!url) return null;
    const type = classifyUrl(url);
    const seg = { type, url, text: trimUrlTail(String(text).trim()) };
    if (type === 'youtube') seg.yt = parseYouTube(url);
    return seg;
  }

  root.PlugAzitMedia = {
    BUCKET, LIMITS, MAX_FILES_PER_DROP, FILE_ACCEPT, formatBytes,
    parseSafeHttpUrl, parseYouTube, isSoundCloud, isOwnStorageUrl, classifyUrl, trimUrlTail,
    tokenize, renderContent, storedToEditorHtml, editorCardHtml, segmentToStored,
    checkFile, buildUploadPath, publicUrl, uploadedSegment, urlSegment
  };
})(typeof window !== 'undefined' ? window : globalThis);
