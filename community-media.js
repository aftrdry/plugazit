/* Community post body: links, embeds and uploaded media (window.PlugAzitMedia).
 *
 * A post body is stored as plain text. Besides **bold** and [밑줄]…[/밑줄] it can hold:
 *   ![이미지첨부](url)            an image (uploads and older posts)
 *   [오디오링크](url)             an audio file (uploads and older posts)
 *   [링크](url), [동영상링크](url) older link tokens from the previous toolbar
 *   a bare http(s) URL            typed or pasted; becomes a link, or a player for YouTube,
 *                                 SoundCloud and audio-file URLs
 * Everything is escaped first; only http(s) URLs that parse are ever put in an attribute.
 * Classic browser script so scripts/lib/community-media.test.js can load it in a vm. */
(function (root) {
  'use strict';

  const BUCKET = 'community-media';
  const LIMITS = {
    image: { maxBytes: 10 * 1024 * 1024, types: { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp' } },
    audio: {
      maxBytes: 20 * 1024 * 1024,
      types: {
        'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/wave': 'wav',
        'audio/ogg': 'ogg', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/aac': 'aac', 'audio/webm': 'webm', 'audio/flac': 'flac', 'audio/x-flac': 'flac'
      }
    }
  };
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

  function isOwnStorageUrl(url, supabaseUrl) {
    if (!supabaseUrl) return false;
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

  const TOKEN_RX = /!\[이미지첨부\]\(([^\s)]+)\)|\[(동영상링크|오디오링크|링크)\]\(([^\s)]+)\)|(https?:\/\/[^\s<>"'[\]*\u0000]+)/g;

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
        const url = parseSafeHttpUrl(m[3]);
        if (url) {
          const kind = classifyUrl(url);
          seg = { type: m[2] === '오디오링크' && kind === 'link' ? 'audio' : kind, url };
        }
      } else {
        const trimmed = trimUrlTail(m[4]);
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
    if (seg.type === 'audio') return AUDIO_EXT_RX.test(seg.url) ? seg.url : `[오디오링크](${seg.url})`;
    return seg.text || seg.url;
  }

  function youTubeEmbedSrc(yt) {
    return `https://www.youtube-nocookie.com/embed/${yt.id}${yt.start ? `?start=${yt.start}` : ''}`;
  }

  function mediaHtml(seg) {
    const src = escapeHtml(seg.url);
    if (seg.type === 'image') {
      return `<img src="${src}" alt="" loading="lazy" referrerpolicy="no-referrer" class="post-inline-image">`;
    }
    if (seg.type === 'audio') {
      return `<div class="inline-media-box"><audio controls preload="metadata" src="${src}"></audio></div>`;
    }
    if (seg.type === 'youtube') {
      return `<div class="inline-media-box inline-video-box"><iframe src="${escapeHtml(youTubeEmbedSrc(seg.yt))}" title="YouTube" loading="lazy" frameborder="0" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>`;
    }
    if (seg.type === 'soundcloud') {
      const scUrl = encodeURIComponent(seg.url);
      return `<div class="inline-media-box"><iframe width="100%" height="166" scrolling="no" frameborder="no" allow="autoplay" loading="lazy" src="https://w.soundcloud.com/player/?url=${scUrl}&color=%23d96b6b&auto_play=false&show_comments=true"></iframe></div>`;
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
  function renderContent(rawText) {
    return buildHtml(rawText, mediaHtml, applyTextFormatting);
  }

  // Editor card for a block segment; serializeEditor() reads data-token back.
  function editorCardHtml(seg, removeLabel) {
    const preview = seg.type === 'image'
      ? `<img src="${escapeHtml(seg.url)}" alt="" referrerpolicy="no-referrer">`
      : mediaHtml(seg);
    return `<div class="editor-embed" contenteditable="false" data-token="${escapeHtml(segmentToStored(seg))}">${preview}<button type="button" class="editor-embed-remove" aria-label="${escapeHtml(removeLabel || '')}" title="${escapeHtml(removeLabel || '')}">&times;</button></div>`;
  }

  // Stored body -> editor HTML (edit an existing post).
  function storedToEditorHtml(rawText, removeLabel) {
    return buildHtml(rawText, seg => seg.type === 'link'
      ? `<a href="${escapeHtml(seg.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(seg.text || seg.url)}</a>`
      : editorCardHtml(seg, removeLabel), escaped => {
      let html = escaped.replace(/\*\*([\s\S]+?)\*\*/g, '<b>$1</b>');
      html = html.replace(/\[밑줄\]([\s\S]+?)\[\/밑줄\]/g, '<u>$1</u>');
      html = html.replace(/\[색상[^\]]*\]|\[\/색상\]|\[형광펜[^\]]*\]|\[\/형광펜\]/g, '');
      return html.replace(/\n/g, '<br>');
    }).replace(/(<\/div>)(?=$|<div class="editor-embed")/g, '$1​');
  }

  // Validate a picked / dropped / pasted file. kind: 'image' | 'audio' | undefined (either).
  function checkFile(file, kind) {
    const type = String((file && file.type) || '').toLowerCase();
    const size = Number(file && file.size) || 0;
    const found = ['image', 'audio'].find(k => (!kind || k === kind) && LIMITS[k].types[type]);
    if (!found) return { ok: false, error: 'type' };
    if (size <= 0) return { ok: false, error: 'empty' };
    if (size > LIMITS[found].maxBytes) return { ok: false, error: 'size', kind: found, maxMb: LIMITS[found].maxBytes / 1048576 };
    return { ok: true, kind: found, ext: LIMITS[found].types[type] };
  }

  // <user id>/<yyyy-mm>/<random>.<ext> : the storage policy only lets a user write under their own id.
  function buildUploadPath(userId, ext, now, rand) {
    const d = now instanceof Date ? now : new Date();
    const month = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    const r = String(rand || '').replace(/[^a-z0-9]/gi, '') || Math.random().toString(36).slice(2);
    return `${userId}/${month}/${Date.now().toString(36)}${r}.${ext}`;
  }

  function publicUrl(supabaseUrl, path) {
    return `${String(supabaseUrl).replace(/\/$/, '')}/storage/v1/object/public/${BUCKET}/${path.split('/').map(encodeURIComponent).join('/')}`;
  }

  // Segment for an uploaded file, as stored in the post.
  function uploadedSegment(kind, url) {
    return { type: kind === 'image' ? 'image' : 'audio', url };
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
    BUCKET, LIMITS, MAX_FILES_PER_DROP,
    parseSafeHttpUrl, parseYouTube, isSoundCloud, isOwnStorageUrl, classifyUrl, trimUrlTail,
    tokenize, renderContent, storedToEditorHtml, editorCardHtml, segmentToStored,
    checkFile, buildUploadPath, publicUrl, uploadedSegment, urlSegment
  };
})(typeof window !== 'undefined' ? window : globalThis);
