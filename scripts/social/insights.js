// Daily Instagram numbers into Supabase (table instagram_insights), so posts can be compared:
// - account: followers, media count, and the day's reach / profile views / link taps / interactions
// - media:   each recent post's reach, views, saves, shares, likes, comments, total interactions
// Insights need the instagram_manage_insights permission on the token. A metric the API refuses is
// recorded under "errors" instead of failing the run, so one deprecated metric does not lose the rest.
// Also deletes site_events older than a year (what the privacy policy promises).
//
//   node scripts/social/insights.js            (env: IG_USER_ID, IG_ACCESS_TOKEN, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)
//   node scripts/social/insights.js --dry-run  (print the rows instead of saving them)
import { fileURLToPath } from 'url';
import { igEnv, graphGet } from './instagram.js';
import { supabaseEnv, request } from './storage.js';

export const ACCOUNT_METRICS = ['reach', 'profile_views', 'website_clicks', 'accounts_engaged', 'total_interactions', 'follows_and_unfollows'];
export const MEDIA_METRICS = ['reach', 'views', 'saved', 'shares', 'likes', 'comments', 'total_interactions'];
const MEDIA_LIMIT = 30;

// Graph insights answers come in two shapes: {values:[{value}]} and {total_value:{value}}.
export function metricValues(insightsJson) {
  const out = {};
  for (const m of (insightsJson && insightsJson.data) || []) {
    const v = m.total_value ? m.total_value.value : (Array.isArray(m.values) && m.values.length ? m.values[m.values.length - 1].value : undefined);
    if (v !== undefined) out[m.name] = v;
  }
  return out;
}

// Ask for all metrics at once; if the API refuses the set, ask one by one and keep what answers.
async function readMetrics(fetchSet, metrics) {
  try {
    return { values: metricValues(await fetchSet(metrics)), errors: {} };
  } catch {
    const values = {}; const errors = {};
    for (const m of metrics) {
      try { Object.assign(values, metricValues(await fetchSet([m]))); } catch (e) { errors[m] = String(e.message || e).slice(0, 160); }
    }
    return { values, errors };
  }
}

export function kstDate(ms = Date.now()) {
  return new Date(ms + 9 * 3600 * 1000).toISOString().slice(0, 10);
}

export async function collect(env, now = Date.now()) {
  const today = kstDate(now);
  const rows = [];

  const profile = await graphGet(env, env.userId, { fields: 'followers_count,media_count' });
  const since = Math.floor((now - 24 * 3600 * 1000) / 1000);
  const until = Math.floor(now / 1000);
  const acct = await readMetrics(ms => graphGet(env, `${env.userId}/insights`, { metric: ms.join(','), period: 'day', metric_type: 'total_value', since, until }), ACCOUNT_METRICS);
  rows.push({
    // Same keys as the media rows: PostgREST refuses a bulk insert whose objects have different keys (PGRST102).
    captured_on: today, scope: 'account', media_id: '', permalink: null, media_type: null, posted_at: null,
    metrics: { followers: profile.followers_count ?? null, media_count: profile.media_count ?? null, ...acct.values, ...(Object.keys(acct.errors).length ? { errors: acct.errors } : {}) }
  });

  const media = await graphGet(env, `${env.userId}/media`, { fields: 'id,permalink,media_type,media_product_type,timestamp,like_count,comments_count', limit: MEDIA_LIMIT });
  for (const m of media.data || []) {
    const ins = await readMetrics(ms => graphGet(env, `${m.id}/insights`, { metric: ms.join(',') }), MEDIA_METRICS);
    rows.push({
      captured_on: today, scope: 'media', media_id: m.id, permalink: m.permalink || null,
      media_type: m.media_product_type === 'REELS' ? 'REELS' : (m.media_type || null), posted_at: m.timestamp || null,
      metrics: { like_count: m.like_count ?? null, comments_count: m.comments_count ?? null, ...ins.values, ...(Object.keys(ins.errors).length ? { errors: ins.errors } : {}) }
    });
  }
  return rows;
}

async function save(rows) {
  const { url, key } = supabaseEnv();
  const res = await request(`${url}/rest/v1/instagram_insights?on_conflict=captured_on,scope,media_id`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify(rows)
  });
  if (res.status >= 300) throw new Error(`instagram_insights save failed: HTTP ${res.status} ${res.body}`);
}

async function pruneSiteEvents(now = Date.now()) {
  const { url, key } = supabaseEnv();
  const cutoff = new Date(now - 365 * 24 * 3600 * 1000).toISOString();
  const res = await request(`${url}/rest/v1/site_events?created_at=lt.${encodeURIComponent(cutoff)}`, {
    method: 'DELETE', headers: { apikey: key, Authorization: `Bearer ${key}`, Prefer: 'return=minimal' }
  });
  if (res.status >= 300) console.log(`[INSIGHTS] site_events cleanup: HTTP ${res.status} ${res.body}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const env = igEnv();
  const rows = await collect(env);
  const acct = rows[0].metrics;
  console.log(`[INSIGHTS] ${kstDate()} followers=${acct.followers} posts=${rows.length - 1}${acct.errors ? ` account metric errors: ${Object.keys(acct.errors).join(', ')}` : ''}`);
  const mediaErr = rows.filter(r => r.metrics.errors).length;
  if (mediaErr) console.log(`[INSIGHTS] ${mediaErr} posts had metrics the API refused (see metrics.errors); first: ${JSON.stringify(rows.find(r => r.metrics.errors && r.scope === 'media')?.metrics.errors)}`);
  if (process.argv.includes('--dry-run')) {
    console.log(JSON.stringify(rows, null, 1));
  } else {
    await save(rows);
    await pruneSiteEvents();
    console.log('[INSIGHTS] saved');
  }
}
