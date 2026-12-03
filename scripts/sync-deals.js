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

const parser = new Parser({
  timeout: 20000,
  headers: {
    'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
    'Accept': 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.9'
  }
});

const RSS_FEEDS = [
  {
    name: 'Bedroom Producers Blog',
    urls: ['https://bedroomproducersblog.com/feed/']
  },
  {
    name: 'Audio Plugin Deals',
    urls: [
      'https://audioplugin.deals/feed/',
      'https://audioplugin.deals/feed/rss2/',
      'https://audioplugin.deals/category/deals/feed/'
    ]
  }
];

const EXCLUDED_URL_PATTERNS = [
  /valhalladsp\.com/i,
  /cherryaudio\.com/i,
  /babyaud\.io/i
];

function isExcludedUrl(url) {
  const s = String(url || '').trim();
  if (!s) return true;
  return EXCLUDED_URL_PATTERNS.some(rx => rx.test(s));
}

function stripHtml(html) {
  return String(html || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/ /gi, ' ')
    .replace(/&/gi, '&')
    .replace(/"/gi, '"')
    .replace(/'/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function extractImageUrl(item) {
  if (item.enclosure && typeof item.enclosure.url === 'string' && /^https?:\/\//i.test(item.enclosure.url)) {
    return item.enclosure.url.trim();
  }
  const rawBlob = `${item['content:encoded'] || ''} ${item.content || ''} ${item.summary || ''}`;
  const imgMatch = rawBlob.match(/<img[^>]+src=["'](https?:\/\/[^"']+)["']/i);
  if (imgMatch && imgMatch[1]) {
    const candidate = imgMatch[1].trim();
    if (!/(favicon|avatar|badge|logo-icon|pixel|tracker|gravatar|emoji)/i.test(candidate)) {
      return candidate;
    }
  }
  return null;
}

function extractYoutubeId(text) {
  const s = String(text || '');
  const m = s.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : null;
}

function inferCategory(text) {
  const low = text.toLowerCase();
  if (/\b(synth|synthesizer|kontakt|piano|bass|drum|orchestral|sample|instrument|rompler)\b|신스|악기|샘플/.test(low)) {
    return 'Synths & Instruments';
  }
  if (/\b(eq|equalizer|compressor|limiter|mastering|de-esser|vocal|channel strip)\b|믹싱|마스터링|컴프|리미터/.test(low)) {
    return 'Mixing & Mastering';
  }
  if (/\b(reverb|delay|chorus|phaser|flanger|distortion|saturation|tape|filter|fx|effect)\b|이펙터|딜레이|리버브/.test(low)) {
    return 'Effects & FX';
  }
  return 'Effects & FX';
}

function inferBrand(title, text) {
  const knownBrands = [
    'FabFilter', 'oeksound', 'Soundtoys', 'Universal Audio', 'UAD',
    'Arturia', 'iZotope', 'Native Instruments', 'Minimal Audio',
    'Kilohearts', 'u-he', 'Spitfire Audio', 'Tone Empire', 'Goodhertz',
    'Eventide', 'Waves', 'Plugin Boutique', 'ADSR', 'Softube', 'Slate Digital',
    'Brainworx', 'Plugin Alliance', 'Xfer', 'Cableguys', 'Slate + Ash'
  ];
  for (const b of knownBrands) {
    const rx = new RegExp(`\\b${b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
    if (rx.test(title) || rx.test(text)) {
      return b === 'UAD' ? 'Universal Audio' : b;
    }
  }
  const prefixMatch = title.match(/^([A-Za-z0-9&.\- ]{2,24}?)\s+[-–:|]/);
  if (prefixMatch && prefixMatch[1]) {
    return prefixMatch[1].trim();
  }
  return 'Audio Brand';
}

function parsePricing(title, summary) {
  const combined = `${title} ${summary}`;
  const isFree = /\b(100%\s*free|freebie|freeware|free\s+plugin|free\s+synth|free\s+download|for\s+free)\b|\bfree\b(?=\s+(for|until|today|download|plugin|synth|bundle))/i.test(combined);

  const offMatch = combined.match(/(\d{1,2})\s*%\s*(?:off|discount|save)/i);
  let discountRate = offMatch ? Math.min(99, Math.max(0, parseInt(offMatch[1], 10))) : 0;

  const dollarMatches = Array.from(combined.matchAll(/\$\s*(\d+(?:\.\d{1,2})?)/g))
    .map(m => parseFloat(m[1]))
    .filter(n => Number.isFinite(n) && n >= 0 && n <= 2000);

  let originalPrice = 0;
  let salePrice = 0;

  if (isFree || /\bfree\b/i.test(title)) {
    salePrice = 0;
    discountRate = 100;
    originalPrice = dollarMatches.length > 0 ? Math.max(...dollarMatches) : 49;
    return {
      original_price: originalPrice,
      sale_price: salePrice,
      discount_rate: discountRate,
      is_free: true
    };
  }

  if (dollarMatches.length >= 2) {
    const sorted = [...dollarMatches].sort((a, b) => a - b);
    salePrice = sorted[0];
    originalPrice = sorted[sorted.length - 1];
    if (!discountRate && originalPrice > salePrice && originalPrice > 0) {
      discountRate = Math.round(((originalPrice - salePrice) / originalPrice) * 100);
    }
  } else if (dollarMatches.length === 1) {
    salePrice = dollarMatches[0];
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
    is_free: salePrice === 0
  };
}

function cleanTitle(rawTitle) {
  return stripHtml(rawTitle)
    .replace(/\s*[-|–—]\s*(Audio Plugin Deals|Bedroom Producers Blog|BPB).*$/i, '')
    .trim()
    .slice(0, 140);
}

function mergePriceHistory(existingHistory, newEntry) {
  const list = Array.isArray(existingHistory) ? [...existingHistory] : [];
  const filtered = list.filter(item => !(item && item.date === newEntry.date && item.season === newEntry.season));
  filtered.push(newEntry);
  return filtered.slice(-12);
}

async function fetchFeedWithFallback(feed) {
  let lastError = null;
  for (const feedUrl of feed.urls) {
    try {
      console.log(`Fetching RSS feed: ${feed.name} (${feedUrl})`);
      const parsed = await parser.parseURL(feedUrl);
      return parsed;
    } catch (err) {
      lastError = err;
      console.warn(`Feed attempt failed (${feed.name} - ${feedUrl}): ${err.message}`);
    }
  }
  throw lastError || new Error(`All URLs failed for ${feed.name}`);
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
  let totalUpserted = 0;
  const nowIso = new Date().toISOString();
  const todayShort = nowIso.slice(0, 10).replace(/-/g, '.');

  for (const feed of RSS_FEEDS) {
    try {
      const parsed = await fetchFeedWithFallback(feed);
      const items = (parsed.items || []).slice(0, 25);

      for (const item of items) {
        const sourceUrl = String(item.link || item.guid || '').trim();
        if (!/^https?:\/\//i.test(sourceUrl)) continue;
        if (isExcludedUrl(sourceUrl)) continue;

        const title = cleanTitle(item.title || '');
        if (!title) continue;

        const rawHtml = `${item['content:encoded'] || ''} ${item.content || ''} ${item.summary || ''}`;
        const summary = stripHtml(item.contentSnippet || item.summary || item.content || '').slice(0, 600);
        const pricing = parsePricing(title, summary);
        const brand = inferBrand(title, `${title} ${summary}`);
        const category = inferCategory(`${title} ${summary}`);
        const imageUrl = extractImageUrl(item);
        const youtubeId = extractYoutubeId(rawHtml);

        const existingRow = await getExistingDealBySourceUrl(sourceUrl);

        const historyEntry = {
          date: todayShort,
          season: feed.name,
          price: pricing.sale_price
        };

const rowPayload = {
          distributor: feed.name,
          title,
          brand,
          category,
          original_price: pricing.original_price,
          sale_price: pricing.sale_price,
          discount_rate: pricing.discount_rate,
          is_free: pricing.is_free,
          image_url: imageUrl || existingRow?.image_url || null,
          source_url: sourceUrl,
          affiliate_url: existingRow?.affiliate_url || sourceUrl,
          price_history: mergePriceHistory(existingRow?.price_history, historyEntry),
          youtube_id: youtubeId || existingRow?.youtube_id || null,
          is_active: true,
          updated_at: nowIso
        };
        
        await saveDealRow(existingRow?.id || null, rowPayload);
        totalUpserted += 1;
      }
    } catch (err) {
      console.error(`Feed error (${feed.name}): ${err.message}`);
    }
  }

  console.log(`Deal sync completed. Total upserted rows: ${totalUpserted}`);
}

syncDeals().catch(err => {
  console.error('Fatal sync error:', err);
  process.exit(1);
});
