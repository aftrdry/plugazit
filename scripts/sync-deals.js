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

const DEAL_TTL_DAYS = 14;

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

const PB_PAGES = [
  'https://www.pluginboutique.com/deals-2',
  'https://www.pluginboutique.com/deals'
];

const CURATED_PAGES = [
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

function normalizePbUrl(rawHref) {
  const s = String(rawHref || '').trim();
  if (!s) return null;
  let fullUrl = s;
  if (s.startsWith('/')) {
    fullUrl = `https://www.pluginboutique.com${s}`;
  }
  try {
    const parsed = new URL(fullUrl);
    if (!/pluginboutique\.com$/i.test(parsed.hostname)) return null;
    if (!/^\/(?:product|deals|free)/i.test(parsed.pathname)) return null;
    if (/\.(jpg|jpeg|png|gif|webp|svg|css|js)$/i.test(parsed.pathname)) return null;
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
    const last = parts[parts.length - 1] || 'Plugin Deal';
    return last
      .replace(/^\d+-/, '')
      .replace(/[-_]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 120) || 'Plugin Boutique Deal';
  } catch (e) {
    return 'Plugin Boutique Deal';
  }
}

function inferBrandFromTitleOrUrl(title, pbUrl) {
  const knownBrands = [
    'FabFilter', 'oeksound', 'Soundtoys', 'Universal Audio', 'UAD',
    'Arturia', 'iZotope', 'Native Instruments', 'Minimal Audio',
    'Kilohearts', 'u-he', 'Spitfire Audio', 'Tone Empire', 'Goodhertz',
    'Eventide', 'Waves', 'Softube', 'Slate Digital', 'Brainworx',
    'Plugin Alliance', 'Xfer', 'Cableguys', 'Audio Assault', 'AIR Music',
    'Excite Audio', 'Fracture Sounds', 'The Crow Hill Company', 'UJAM',
    'MNTRA', 'Baby Audio', 'Celemony', 'SSL', 'Solid State Logic',
    'sonible', 'XLN Audio', 'UVI', 'GForce', 'Output', 'McDSP', 'United Plugins'
  ];
  for (const b of knownBrands) {
    const rx = new RegExp(`\\b${b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
    if (rx.test(title) || rx.test(pbUrl)) {
      return b === 'UAD' ? 'Universal Audio' : b;
    }
  }
  const firstWord = title.split(/\s+/)[0];
  if (firstWord && firstWord.length >= 2 && /^[A-Za-z0-9.&-]+$/.test(firstWord)) {
    return firstWord;
  }
  return 'Plugin Boutique';
}

function inferCategory(text) {
  const low = text.toLowerCase();
  if (/\b(synth|synthesizer|kontakt|piano|bass|drum|orchestral|sample|instrument|rompler|strings|ensemble|komplete)\b/.test(low)) {
    return 'Synths & Instruments';
  }
  if (/\b(eq|equalizer|compressor|limiter|mastering|de-esser|vocal|channel strip|analyzer)\b/.test(low)) {
    return 'Mixing & Mastering';
  }
  return 'Effects & FX';
}

function parseDiscountAndPrices(contextText, fallbackTitle) {
  const blob = `${fallbackTitle} ${contextText}`;
  const isConditional = /\b(free\s+with\b|with\s+any\s+(?:plugin\s+boutique\s+)?purchase|free\s+when\s+you\s+buy)\b/i.test(blob);
  const isFree = !isConditional && /\b(100%\s*free|freebie|freeware|for\s+free|is\s+now\s+free)\b/i.test(fallbackTitle);

  const offMatch = blob.match(/(\d{1,2})\s*%\s*(?:off|discount|save)/i);
  let discountRate = offMatch ? Math.min(99, Math.max(0, parseInt(offMatch[1], 10))) : 0;

  const prices = Array.from(blob.matchAll(/(?:[$€£])\s*(\d+(?:\.\d{1,2})?)/g))
    .map(m => parseFloat(m[1]))
    .filter(n => Number.isFinite(n) && n > 0 && n <= 3000);

  if (isFree) {
    return {
      original_price: prices.length > 0 ? Math.max(...prices) : 49,
      sale_price: 0,
      discount_rate: 100,
      is_free: true
    };
  }

  let originalPrice = 0;
  let salePrice = 0;

  if (prices.length >= 2) {
    const sorted = [...prices].sort((a, b) => a - b);
    salePrice = sorted[0];
    originalPrice = sorted[sorted.length - 1];
    if (!discountRate && originalPrice > salePrice && originalPrice > 0) {
      discountRate = Math.round(((originalPrice - salePrice) / originalPrice) * 100);
    }
  } else if (prices.length === 1) {
    salePrice = prices[0];
    if (discountRate > 0 && discountRate < 100) {
      originalPrice = Math.round((salePrice / (1 - discountRate / 100)) * 100) / 100;
    } else {
      originalPrice = salePrice;
    }
  }

  return {
    original_price: originalPrice,
    sale_price: salePrice,
    discount_rate: discountRate,
    is_free: false
  };
}

function extractPbCandidatesFromHtml(html) {
  const src = String(html || '');
  const found = new Map();
  const anchorRegex = /<a\b[^>]*href=["']([^"']*pluginboutique\.com[^"']*|\/product\/[^"']*|\/deals[^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let match;

  while ((match = anchorRegex.exec(src)) !== null) {
    const pbUrl = normalizePbUrl(match[1]);
    if (!pbUrl) continue;

    const anchorText = stripHtml(match[2]);
    const startIdx = Math.max(0, match.index - 220);
    const endIdx = Math.min(src.length, match.index + match[0].length + 220);
    const nearbyContext = stripHtml(src.slice(startIdx, endIdx));

    const cleanAnchor = anchorText && !/^(see deal|buy now|get deal|more info|shop now|here|link)$/i.test(anchorText)
      ? anchorText.slice(0, 120)
      : '';
    const title = cleanAnchor || humanizeSlugTitle(pbUrl);

    if (!found.has(pbUrl)) {
      found.set(pbUrl, { pbUrl, title, context: nearbyContext });
    }
  }

  return Array.from(found.values());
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
  const now = new Date();
  const nowIso = now.toISOString();
  const todayShort = nowIso.slice(0, 10).replace(/-/g, '.');
  const expiresAtIso = new Date(now.getTime() + DEAL_TTL_DAYS * 24 * 60 * 60 * 1000).toISOString();

  await expireStaleDealsInDb(nowIso);

  const collectedMap = new Map();

  for (const pageUrl of [...PB_PAGES, ...CURATED_PAGES]) {
    console.log(`Scanning page for Plugin Boutique links: ${pageUrl}`);
    const html = await fetchHtmlSafe(pageUrl);
    if (html) {
      const items = extractPbCandidatesFromHtml(html);
      console.log(`Found ${items.length} Plugin Boutique links on ${pageUrl}`);
      items.forEach(entry => {
        if (!collectedMap.has(entry.pbUrl)) {
          collectedMap.set(entry.pbUrl, entry);
        }
      });
    }
  }

  for (const feedUrl of RSS_FEEDS) {
    try {
      console.log(`Scanning RSS feed for Plugin Boutique links: ${feedUrl}`);
      const parsed = await parser.parseURL(feedUrl);
      (parsed.items || []).forEach(item => {
        const title = stripHtml(item.title || '');
        const rawHtml = `${item['content:encoded'] || ''} ${item.content || ''} ${item.summary || ''}`;
        const summary = stripHtml(item.contentSnippet || item.summary || item.content || '').slice(0, 400);
        const found = extractPbCandidatesFromHtml(rawHtml);
        found.forEach(entry => {
          if (!collectedMap.has(entry.pbUrl)) {
            collectedMap.set(entry.pbUrl, {
              pbUrl: entry.pbUrl,
              title: entry.title || title,
              context: `${title} ${summary}`
            });
          }
        });
      });
    } catch (err) {
      console.warn(`RSS scan warning: ${err.message}`);
    }
  }

  const allCandidates = Array.from(collectedMap.values()).slice(0, 50);
  let totalUpserted = 0;

  for (const cand of allCandidates) {
    const pricing = parseDiscountAndPrices(cand.context, cand.title);
    const brand = inferBrandFromTitleOrUrl(cand.title, cand.pbUrl);
    const category = inferCategory(`${cand.title} ${cand.context}`);
    const existingRow = await getExistingDealBySourceUrl(cand.pbUrl);

    const historyEntry = {
      date: todayShort,
      season: 'Plugin Boutique',
      price: pricing.sale_price
    };

    const rowPayload = {
      distributor: 'Plugin Boutique',
      title: cand.title,
      brand,
      category,
      original_price: pricing.original_price,
      sale_price: pricing.sale_price,
      discount_rate: pricing.discount_rate,
      is_free: pricing.is_free,
      image_url: existingRow?.image_url || null,
      source_url: cand.pbUrl,
      affiliate_url: existingRow?.affiliate_url || cand.pbUrl,
      price_history: mergePriceHistory(existingRow?.price_history, historyEntry),
      youtube_id: existingRow?.youtube_id || null,
      expires_at: pricing.is_free ? null : expiresAtIso,
      is_active: true,
      updated_at: nowIso
    };

    await saveDealRow(existingRow?.id || null, rowPayload);
    totalUpserted += 1;
  }

  console.log(`Plugin Boutique deal sync completed. Total upserted rows: ${totalUpserted}`);
}

syncDeals().catch(err => {
  console.error('Fatal sync error:', err);
  process.exit(1);
});