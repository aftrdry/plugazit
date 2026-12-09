// Instagram content publishing (Graph API). Works with both login types:
// - Instagram API with Instagram Login: host graph.instagram.com (default; no Facebook Page needed)
// - Instagram API with Facebook Login:  host graph.facebook.com (set IG_GRAPH_HOST)
// Flow: create a media container per item -> wait until it is FINISHED -> media_publish.
// Media must be at public https URLs (Supabase Storage "social" bucket).

export function igEnv() {
  const userId = String(process.env.IG_USER_ID || '').trim();
  const token = String(process.env.IG_ACCESS_TOKEN || '').trim();
  if (!userId || !token) throw new Error('IG_USER_ID and IG_ACCESS_TOKEN are required to publish');
  const host = String(process.env.IG_GRAPH_HOST || 'graph.instagram.com').trim();
  const version = String(process.env.IG_API_VERSION || 'v23.0').trim();
  return { userId, token, base: `https://${host}/${version}` };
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

export async function publishReel(env, videoUrl, caption, { coverUrl = '' } = {}) {
  const params = { media_type: 'REELS', video_url: videoUrl, caption, share_to_feed: 'true' };
  if (coverUrl) params.cover_url = coverUrl;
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
