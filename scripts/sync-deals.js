import Parser from 'rss-parser';

function normalizeSupabaseUrl(rawUrl) {
  let u = String(rawUrl || '').trim();
  u = u.replace(/\/+$/, '');
  u = u.replace(/\/rest\/v1$/i, '');
  return u;
}

const SUPABASE_URL = normalizeSupabaseUrl(process.env.SUPABASE_URL);
const SUPABASE_SERVICE_ROLE_KEY = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variables.');
  process.exit(1);
}

const DEFAULT_DEAL_TTL_DAYS = 14;

const BROWSER_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9'
};

const parser = new Parser({
  timeout: 15000,
  headers: {
    ...BROWSER_HEADERS,
    'Accept': 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8'
  }
});

const SOURCE_PAGES = [
  'https://www.pluginboutique.com/deals-2',
  'https://www.pluginboutique.com/deals',
  'https://bedroomproducersblog.com/black-friday/'
];

const RSS_FEEDS = [
  'https://bedroomproducersblog.com/feed/'
];

function stripHtml(html) {
  return String(html || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/ /gi, ' ')
    .replace(/&/gi, '&')
    .replace(/"/gi, '"')
    .replace(/'/gi, "'")
    .replace(/–|—/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeValidPbProductUrl(rawHref) {
  const s = String(rawHref || '').trim();
  if (!s) return null;
  let fullUrl = s.startsWith('/') ? `https://www.pluginboutique.com${s}` : s;
  try {
    const parsed = new URL(fullUrl);
    if (!/pluginboutique\.com$/i.test(parsed.hostname)) return null;
    // 반드시 /product/카테고리/서브카테고리/상품ID-슬러그 형태만 허용
    const match = parsed.pathname.match(/^\/product\/[^/]+\/[^/]+\/(\d+-[A-Za-z0-9][A-Za-z0-9._-]{2,})\/?$/);
    if (!match) return null;
    parsed.search = '';
    parsed.hash = '';
    return parsed.toString();
  } catch (e) {
    return null;
  }
}

function humanizeSlugTitle(pbUrl) {
  try {
    const parts = new URL(pbUrl).pathname.split('/').filter(Boolean);
    const last = parts[parts.length - 1] || '';
    return last
      .replace(/^\d+-/, '')
      .replace(/[-_]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 120);
  } catch (e) {
    return '';
  }
}

function inferBrand(title, rawBrand = '') {
  const cleanRaw = stripHtml(rawBrand);
  if (cleanRaw && cleanRaw.length >= 2 && !/^\d+$/.test(cleanRaw) && !/plugin boutique/i.test(cleanRaw)) {
    return cleanRaw;
  }
  const knownBrands = [
    'FabFilter', 'oeksound', 'Soundtoys', 'Universal Audio', 'UAD',
    'Arturia', 'iZotope', 'Native Instruments', 'Minimal Audio',
    'Kilohearts', 'u-he', 'Spitfire Audio', 'Tone Empire', 'Goodhertz',
    'Eventide', 'Waves', 'Softube', 'Slate Digital', 'Brainworx',
    'Plugin Alliance', 'Xfer', 'Cableguys', 'Audio Assault', 'AIR Music',
    'Excite Audio', 'Fracture Sounds', 'The Crow Hill Company', 'UJAM',
    'MNTRA', 'Baby Audio', 'Celemony', 'SSL', 'Solid State Logic',
    'sonible', 'XLN Audio', 'UVI', 'GForce', 'Output', 'McDSP',
    'United Plugins', 'Korg', 'Roland', 'Sonnox', 'Sugar Bytes', 'D16 Group'
  ];
  for (const b of knownBrands) {
    const rx = new RegExp(`\\b${b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
    if (rx.test(title)) {
      return b === 'UAD' ? 'Universal Audio' : b;
    }
  }
  return 'Plugin Boutique';
}

function inferCategory(text) {
  const low = text.toLowerCase();
  if (/\b(synth|synthesizer|kontakt|piano|bass|drum|orchestral|sample|instrument|rompler|strings|ensemble|komplete|m1|minimoog|zenology)\b/.test(low)) {
    return 'Synths & Instruments';
  }
  if (/\b(eq|equalizer|compressor|limiter|mastering|de-esser|vocal|channel strip|analyzer|inflator|melodyne)\b/.test(low)) {
    return 'Mixing & Mastering';
  }
  return 'Effects & FX';
}

function extractProductUrlsFromHtml(html) {
  const src = String(html || '');
  const urls = new Set();
  const anchorRegex = /href=["']([^"']*\/product\/[^"']+)["']/gi;
  let match;
  while ((match = anchorRegex.exec(src)) !== null) {
    const valid = normalizeValidPbProductUrl(match[1]);
    if (valid) urls.add(valid);
  }
  return Array.from(urls);
}

function parseJsonLdProducts(html) {
  const scripts = Array.from(String(html || '').matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi));
  for (const m of scripts) {
    try {
      const parsed = JSON.parse(m[1].trim());
      const items = Array.isArray(parsed) ? parsed : (parsed['@graph'] || [parsed]);
      for (const node of items) {
        if (node && node['@type'] === 'Product') {
          return node;
        }
      }
    } catch (e) {}
  }
  return null;
}

function parseEndDateFromHtml(html, offerValidUntil) {
  if (offerValidUntil) {
    const ts = new Date(offerValidUntil).getTime();
    if (!Number.isNaN(ts) && ts > Date.now()) {
      return new Date(ts).toISOString();
    }
  }
  const text = stripHtml(html);
  const endMatch = text.match(/(?:offer\s+ends|sale\s+ends|ends\s+on|valid\s+until|expires)\s*:?\s*([A-Za-z]+\s+\d{1,2},?\s+202\d|\d{1,2}\s+[A-Za-z]+\s+202\d|202\d-\d{2}-\d{2})/i);
  if (endMatch && endMatch[1]) {
    const parsedTs = new Date(endMatch[1]).getTime();
    if (!Number.isNaN(parsedTs) && parsedTs > Date.now()) {
      return new Date(parsedTs).toISOString();
    }
  }
  return new Date(Date.now() + DEFAULT_DEAL_TTL_DAYS * 24 * 60 * 60 * 1000).toISOString();
}

async function fetchHtmlSafe(url) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    const res = await fetch(url, { headers: BROWSER_HEADERS, signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return '';
    return await res.text();
  } catch (e) {
    return '';
  }
}

async function fetchPbProductDetails(pbUrl) {
  const html = await fetchHtmlSafe(pbUrl);
  if (!html) return null;

  const ld = parseJsonLdProducts(html);
  const ogTitleMatch = html.match(/<meta[^>]*property=["']og:title["'][^>]*content=["']([^"']+)["']/i);
  const ogImgMatch = html.match(/<meta[^>]*property=["']og:image["'][^>]*content=["']([^"']+)["']/i);

  let title = stripHtml(ld?.name || (ogTitleMatch ? ogTitleMatch[1] : '') || humanizeSlugTitle(pbUrl))
    .replace(/\s*\|\s*Plugin Boutique.*$/i, '')
    .trim();

  if (!title || /^\d+$/.test(title)) return null;

  const rawBrand = typeof ld?.brand === 'string' ? ld.brand : (ld?.brand?.name || '');
  const brand = inferBrand(title, rawBrand);

  const offers = Array.isArray(ld?.offers) ? ld.offers[0] : ld?.offers;
  let salePrice = offers?.price !== undefined ? parseFloat(String(offers.price).replace(/[^0-9.]/g, '')) : NaN;
  let originalPrice = NaN;

  // HTML 내 정가/할인가/할인율 보조 추출
  const plain = stripHtml(html);
  const offMatch = plain.match(/(\d{1,2})\s*%\s*off/i);
  let discountRate = offMatch ? parseInt(offMatch[1], 10) : 0;

  if (!Number.isFinite(salePrice)) {
    const priceMatch = plain.match(/\$\s*(\d+(?:\.\d{1,2})?)/);
    if (priceMatch) salePrice = parseFloat(priceMatch[1]);
  }

  const isExplicitFree = /\b(100%\s*free|freeware|free\s+download)\b/i.test(title) || salePrice === 0;
  if (!isExplicitFree && (!Number.isFinite(salePrice) || salePrice <= 0)) {
    return null;
  }

  if (isExplicitFree) {
    salePrice = 0;
    originalPrice = 49;
    discountRate = 100;
  } else {
    if (discountRate > 0 && discountRate < 100) {
      originalPrice = Math.round((salePrice / (1 - discountRate / 100)) * 100) / 100;
    } else {
      originalPrice = salePrice;
    }
  }

  const imageUrl = (Array.isArray(ld?.image) ? ld.image[0] : ld?.image) || (ogImgMatch ? ogImgMatch[1] : null);
  const expiresAt = isExplicitFree ? null : parseEndDateFromHtml(html, offers?.priceValidUntil);

  return {
    title: title.slice(0, 140),
    brand,
    category: inferCategory(`${title} ${pbUrl}`),
    original_price: originalPrice,
    sale_price: salePrice,
    discount_rate: discountRate,
    is_free: isExplicitFree,
    image_url: imageUrl && /^https?:\/\//i.test(imageUrl) ? imageUrl.trim() : null,
    source_url: pbUrl,
    expires_at: expiresAt
  };
}

function mergePriceHistory(existingHistory, newEntry) {
  const list = Array.isArray(existingHistory) ? [...existingHistory] : [];
  const filtered = list.filter(item => !(item && item.date === newEntry.date && item.season === newEntry.season));
  filtered.push(newEntry);
  return filtered.slice(-12);
}

async function expireStaleDealsInDb(nowIso) {
  const query = new URLSearchParams({
    is_active: 'eq.true',
    is_free: 'eq.false',
    expires_at: `lt.${nowIso}`
  });
  const url = `${SUPABASE_URL}/rest/v1/deals?${query.toString()}`;
  await fetch(url, {
    method: 'PATCH',
    headers: {
      apikey: SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal'
    },
    body: JSON.stringify({ is_active: false, updated_at: nowIso })
  });
}

async function getExistingDealBySourceUrl(sourceUrl) {
  const query = new URLSearchParams({
    select: 'id,price_history,affiliate_url,youtube_id,image_url',
    source_url: `eq.${sourceUrl}`,
    limit: '1'
  });
  const url = `${SUPABASE_URL}/rest/v1/deals?${query.toString()}`;
  const res = await fetch(url, {
    headers: {
      apikey: SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`
    }
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Select failed (${res.status}): ${body}`);
  }
  const rows = await res.json();
  return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
}

async function saveDealRow(existingId, payload) {
  const endpoint = existingId
    ? `${SUPABASE_URL}/rest/v1/deals?id=eq.${encodeURIComponent(existingId)}`
    : `${SUPABASE_URL}/rest/v1/deals`;
  const method = existingId ? 'PATCH' : 'POST';

  const res = await fetch(endpoint, {
    method,
    headers: {
      apikey: SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal'
    },
    body: JSON.stringify(payload)
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`${method} failed (${res.status}): ${body}`);
  }
}

async function syncDeals() {
  const nowIso = new Date().toISOString();
  const todayShort = nowIso.slice(0, 10).replace(/-/g, '.');

  await expireStaleDealsInDb(nowIso);

  const productUrls = new Set();

  for (const pageUrl of SOURCE_PAGES) {
    const html = await fetchHtmlSafe(pageUrl);
    extractProductUrlsFromHtml(html).forEach(u => productUrls.add(u));
  }

  for (const feedUrl of RSS_FEEDS) {
    try {
      const parsed = await parser.parseURL(feedUrl);
      (parsed.items || []).forEach(item => {
        const rawHtml = `${item['content:encoded'] || ''} ${item.content || ''} ${item.summary || ''}`;
        extractProductUrlsFromHtml(rawHtml).forEach(u => productUrls.add(u));
      });
    } catch (err) {}
  }

  const targets = Array.from(productUrls).slice(0, 35);
  let totalUpserted = 0;

  for (const pbUrl of targets) {
    const details = await fetchPbProductDetails(pbUrl);
    if (!details) continue;

    const existingRow = await getExistingDealBySourceUrl(pbUrl);
    const historyEntry = {
      date: todayShort,
      season: 'Plugin Boutique',
      price: details.sale_price
    };

    const rowPayload = {
      distributor: 'Plugin Boutique',
      title: details.title,
      brand: details.brand,
      category: details.category,
      original_price: details.original_price,
      sale_price: details.sale_price,
      discount_rate: details.discount_rate,
      is_free: details.is_free,
      image_url: details.image_url || existingRow?.image_url || null,
      source_url: pbUrl,
      affiliate_url: existingRow?.affiliate_url || pbUrl,
      price_history: mergePriceHistory(existingRow?.price_history, historyEntry),
      youtube_id: existingRow?.youtube_id || null,
      expires_at: details.expires_at,
      is_active: true,
      updated_at: nowIso
    };

    await saveDealRow(existingRow?.id || null, rowPayload);
    totalUpserted += 1;
    console.log(`Synced: [${details.brand}] ${details.title} ($${details.sale_price}, ends: ${details.expires_at || 'Free'})`);
  }

  console.log(`Sync completed. Upserted: ${totalUpserted}`);
}

syncDeals().catch(err => {
  console.error('Fatal sync error:', err);
  process.exit(1);
});