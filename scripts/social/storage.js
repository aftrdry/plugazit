// Supabase access for the social posts: active deals (read), and the public "social" Storage bucket
// that holds the media Instagram downloads (the Graph API only takes public URLs) and history.json
// (which deals were posted when, so the same deal is not posted again within 14 days).
// Uses fetch; where fetch cannot get through (some proxies), falls back to curl.
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';

export const BUCKET = 'social';

export function supabaseEnv() {
  const url = String(process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '').replace(/\/rest\/v1$/, '');
  const key = String(process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY || '').trim();
  if (!url || !key) throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required');
  return { url, key };
}

export async function request(url, { method = 'GET', headers = {}, body = null } = {}) {
  try {
    const res = await fetch(url, { method, headers, body });
    const buf = Buffer.from(await res.arrayBuffer());
    return { status: res.status, body: buf };
  } catch (e) {
    // curl fallback (same request)
    const args = ['-sS', '-X', method, '-o', '-', '-w', '\n%{http_code}', url];
    for (const [k, v] of Object.entries(headers)) args.push('-H', `${k}: ${v}`);
    let tmp = null;
    if (body) {
      tmp = path.join(os.tmpdir(), `sb-${process.pid}-${Date.now()}`);
      fs.writeFileSync(tmp, body);
      args.push('--data-binary', `@${tmp}`);
    }
    try {
      const out = execFileSync('curl', args, { maxBuffer: 200 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
      const cut = out.lastIndexOf(0x0a);
      return { status: Number(out.subarray(cut + 1).toString()), body: out.subarray(0, cut) };
    } finally {
      if (tmp) fs.rmSync(tmp, { force: true });
    }
  }
}

const auth = key => ({ apikey: key, Authorization: `Bearer ${key}` });

export async function fetchActiveDeals() {
  const { url, key } = supabaseEnv();
  const q = 'select=id,brand,title,category,original_price,sale_price,discount_rate,is_free,is_active,image_url,source_url,affiliate_url,expires_at,created_at,updated_at&is_active=eq.true&limit=2000';
  const res = await request(`${url}/rest/v1/deals?${q}`, { headers: auth(key) });
  if (res.status !== 200) throw new Error(`deals read failed: HTTP ${res.status}`);
  return JSON.parse(res.body.toString());
}

export async function ensureBucket() {
  const { url, key } = supabaseEnv();
  const res = await request(`${url}/storage/v1/bucket`, {
    method: 'POST',
    headers: { ...auth(key), 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: BUCKET, name: BUCKET, public: true })
  });
  // 200 created; 400/409 "already exists"
  if (res.status >= 300 && !/exist/i.test(res.body.toString())) throw new Error(`bucket create failed: HTTP ${res.status} ${res.body}`);
}

export function publicUrl(objectPath) {
  const { url } = supabaseEnv();
  return `${url}/storage/v1/object/public/${BUCKET}/${objectPath}`;
}

export async function upload(objectPath, filePath, contentType) {
  const { url, key } = supabaseEnv();
  const res = await request(`${url}/storage/v1/object/${BUCKET}/${objectPath}`, {
    method: 'POST',
    headers: { ...auth(key), 'Content-Type': contentType, 'x-upsert': 'true', 'Cache-Control': 'max-age=3600' },
    body: fs.readFileSync(filePath)
  });
  if (res.status >= 300) throw new Error(`upload ${objectPath} failed: HTTP ${res.status} ${res.body}`);
  return publicUrl(objectPath);
}

export async function readHistory() {
  const { url, key } = supabaseEnv();
  const res = await request(`${url}/storage/v1/object/${BUCKET}/history.json`, { headers: auth(key) });
  if (res.status !== 200) return [];
  try {
    const list = JSON.parse(res.body.toString());
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export async function writeHistory(list) {
  const tmp = path.join(os.tmpdir(), `history-${process.pid}.json`);
  // keep 120 days
  const cutoff = Date.now() - 120 * 24 * 60 * 60 * 1000;
  fs.writeFileSync(tmp, JSON.stringify(list.filter(h => Date.parse(h.posted_at) > cutoff), null, 1));
  try {
    await upload('history.json', tmp, 'application/json');
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

// The product picture answers with an image (checked before a deal is put on a slide).
export async function imageReachable(imageUrl) {
  try {
    const res = await request(imageUrl, { headers: { Range: 'bytes=0-2047', 'User-Agent': 'Mozilla/5.0 PlugAzit social preview' } });
    return (res.status === 200 || res.status === 206) && res.body.length > 100;
  } catch {
    return false;
  }
}
