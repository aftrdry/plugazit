// Instagram content publishing (Graph API). Works with both login types:
// - Instagram API with Instagram Login: host graph.instagram.com (default; no Facebook Page needed)
// - Instagram API with Facebook Login:  host graph.facebook.com (set IG_GRAPH_HOST)
// Flow: create a media container per item -> wait until it is FINISHED -> media_publish.
// Media must be at public https URLs (Supabase Storage "social" bucket).

// Secrets pasted from a browser often carry quotes, a "Bearer " prefix or line breaks; the API then
// answers "Cannot parse access token" (code 190).
export function cleanToken(raw) {
  return String(raw || '').trim().replace(/^['"]|['"]$/g, '').replace(/^bearer\s+/i, '').replace(/\s+/g, '');
}

// Facebook Login tokens (Graph API Explorer, Business Suite) start with "EAA" and only work on
// graph.facebook.com; Instagram Login tokens ("IG...") only work on graph.instagram.com.
export function pickGraphHost(token, explicit = '') {
  const host = String(explicit || '').trim();
  if (host) return host;
  return /^EAA/.test(token) ? 'graph.facebook.com' : 'graph.instagram.com';
}

export function igEnv() {
  const userId = String(process.env.IG_USER_ID || '').trim();
  const token = cleanToken(process.env.IG_ACCESS_TOKEN);
  if (!userId || !token) throw new Error('IG_USER_ID and IG_ACCESS_TOKEN are required to publish');
  const host = pickGraphHost(token, process.env.IG_GRAPH_HOST);
  const version = String(process.env.IG_API_VERSION || 'v23.0').trim();
  return { userId, token, host, base: `https://${host}/${version}` };
}

// Cheap check before anything is uploaded: is the token valid for this host and account?
export async function verifyAccount(env) {
  try {
    return await call(env, env.userId, { fields: 'id,username' }, 'GET');
  } catch (e) {
    const kind = /^EAA/.test(env.token) ? 'Facebook Login (EAA...)' : `starts with "${env.token.slice(0, 4)}"`;
    throw new Error(`${e.message}\n  host=${env.host}, token ${kind}, length ${env.token.length}. `
      + 'Check docs/instagram.md: an EAA token needs IG_USER_ID = the Instagram business account id (17841...).');
  }
}

async function call(env, pathPart, params = {}, method = 'POST') {
  const qs = new URLSearchParams({ ...params, access_token: env.token });
  const url = `${env.base}/${pathPart}`;
  const res = method === 'GET'
    ? await fetch(`${url}?${qs}`)
    : await fetch(url, { method, body: qs });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.error) {
    const msg = json.error ? `${json.error.message} (code ${json.error.code})` : `HTTP ${res.status}`;
    throw new Error(`Instagram ${pathPart}: ${msg}`);
  }
  return json;
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

// Days until a Facebook Login (EAA) token stops working: null = never expires (a Page token made from a
// long-lived user token) or unknown. A plain long-lived user token lasts 60 days, and posting then stops
// with code 190, so publish.js warns two weeks ahead. Never throws.
export function daysLeft(expiresAtSec, nowMs = Date.now()) {
  const t = Number(expiresAtSec);
  if (!Number.isFinite(t) || t <= 0) return null;
  return Math.floor((t * 1000 - nowMs) / 86400000);
}
export async function tokenExpiry(env) {
  if (!/^EAA/.test(env.token)) return { known: false };
  try {
    const d = (await call(env, 'debug_token', { input_token: env.token }, 'GET')).data || {};
    const ends = [d.expires_at, d.data_access_expires_at].map(Number).filter(n => Number.isFinite(n) && n > 0);
    const soonest = ends.length ? Math.min(...ends) : 0;
    return { known: true, type: d.type || '', expiresAt: soonest, days: daysLeft(soonest) };
  } catch (e) {
    return { known: false, error: e.message };
  }
}

export async function waitFinished(env, containerId, { timeoutMs = 300000 } = {}) {
  const start = Date.now();
  for (;;) {
    const s = await call(env, containerId, { fields: 'status_code,status' }, 'GET');
    if (s.status_code === 'FINISHED') return;
    if (s.status_code === 'ERROR' || s.status_code === 'EXPIRED') throw new Error(`container ${containerId}: ${s.status_code} ${s.status || ''}`);
    if (Date.now() - start > timeoutMs) throw new Error(`container ${containerId}: not ready after ${timeoutMs / 1000}s`);
    await sleep(5000);
  }
}

// imageUrls: 2..10 public image URLs (carousel). Returns the published media id.
export async function publishCarousel(env, imageUrls, caption) {
  if (imageUrls.length < 2 || imageUrls.length > 10) throw new Error('a carousel takes 2 to 10 images');
  const children = [];
  for (const image_url of imageUrls) {
    const c = await call(env, `${env.userId}/media`, { image_url, is_carousel_item: 'true' });
    children.push(c.id);
  }
  for (const id of children) await waitFinished(env, id);
  const parent = await call(env, `${env.userId}/media`, { media_type: 'CAROUSEL', children: children.join(','), caption });
  await waitFinished(env, parent.id);
  const pub = await call(env, `${env.userId}/media_publish`, { creation_id: parent.id });
  return pub.id;
}

export async function publishReel(env, videoUrl, caption, { coverUrl = '', thumbOffsetMs = null } = {}) {
  const params = { media_type: 'REELS', video_url: videoUrl, caption, share_to_feed: 'true' };
  if (coverUrl) params.cover_url = coverUrl;
  else if (Number.isFinite(thumbOffsetMs) && thumbOffsetMs >= 0) params.thumb_offset = String(Math.round(thumbOffsetMs));
  const c = await call(env, `${env.userId}/media`, params);
  await waitFinished(env, c.id, { timeoutMs: 600000 });
  const pub = await call(env, `${env.userId}/media_publish`, { creation_id: c.id });
  return pub.id;
}

export async function permalink(env, mediaId) {
  try {
    const r = await call(env, mediaId, { fields: 'permalink' }, 'GET');
    return r.permalink || '';
  } catch {
    return '';
  }
}

// Read-only Graph API call (insights.js).
export function graphGet(env, pathPart, params = {}) {
  return call(env, pathPart, params, 'GET');
}
