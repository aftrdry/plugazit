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

const BROWSER_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9'
};

const parser = new Parser({
  timeout: 20000,
  headers: {
    ...BROWSER_HEADERS,
    'Accept': 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8'
  }
});

const RSS_FEEDS = [
  {
    name: 'Bedroom Producers Blog',
    urls: ['https://bedroomproducersblog.com/feed/']
  }
];

const EXCLUDED_URL_PATTERNS = [
  /valhalladsp\.com/i,
  /cherryaudio\.com/i,
  /babyaud\.io/i,
  /bedroomproducersblog\.com/i,
  /facebook\.com/i,
  /twitter\.com/i,
  /x\.com/i,
  /instagram\.com/i,
  /youtube\.com/i,
  /youtu\.be/i,
  /soundcloud\.com/i,
  /reddit\.com/i,
  /pinterest\.com/i,
  /linkedin\.com/i,
  /wordpress\.org/i,
  /gravatar\.com/i,
  /mailto:/i
];

function isExcludedUrl(url) {
  const s = String(url || '').trim();
  if (!/^https?:\/\//i.test(s)) return true;
  return EXCLUDED_URL_PATTERNS.some(rx => rx.test(s));
}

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

function extractOfficialStoreUrlFromHtml(html) {
  const src = String(html || '');
  // 본문 영역(entry-content)이 있으면 우선 추출
  const articleMatch = src.match(/<div[^>]*class=["'][^"']*entry-content[^"']*["'][^>]*>([\s\S]*?)<\/div>\s*(?:<footer|<div[^>]*class=["'][^"']*(?:post-tags|sharedaddy|related))/i);
  const targetBlob = articleMatch ? articleMatch[1] : src;

  const anchorRegex = /<a\b[^>]*href=["'](https?:\/\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  const candidates = [];
  let match;

  while ((match = anchorRegex.exec(targetBlob)) !== null) {
    const href = match[1].trim();
    const anchorText = stripHtml(match[2]).toLowerCase();
    if (isExcludedUrl(href)) continue;
    if (/\.(jpg|jpeg|png|gif|webp|svg|mp3|wav|css|js)(\?|$)/i.test(href)) continue;

    let score = 1;
    if (/(download|get\s|grab\s|buy|deal|offer|shop|store|plugin|visit|here|website|page|freebie|more info|product)/i.test(anchorText)) {
      score += 10;
    }
    if (/(pluginboutique|adsrsounds|jrrshop|audiodeluxe|sweetwater|thomann|waves\.com|native-instruments|arturia|izotope|soundtoys|fabfilter|eventideaudio|uaudio)/i.test(href)) {
      score += 6;
    }
    candidates.push({ href, score });
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0].href;
}

async function resolveDirectStoreUrl(item) {
  const rssHtml = `${item['content:encoded'] || ''} ${item.content || ''} ${item.summary || ''}`;
  const fromRss = extractOfficialStoreUrlFromHtml(rssHtml);
  if (fromRss) return fromRss;

  const articleUrl = String(item.link || '').trim();
  if (!/^https?:\/\//i.test(articleUrl)) return null;

  try {
    const res = await fetch(articleUrl, { headers: BROWSER_HEADERS });
    if (!res.ok) return null;
    const pageHtml = await res.text();
    return extractOfficialStoreUrlFromHtml(pageHtml);
  } catch (e) {
    return null;
  }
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

function isActualDealOrFreebie(title, summary) {
  const t = title.toLowerCase();
  const combined = `${title} ${summary}`.toLowerCase();
  if (/\b(arrives in|coming soon|rumor|interview|tutorial|review:|how to|top \d+|best free)\b/i.test(t) && !/\b(free|%\s*off|sale|deal|\$\d+|€\d+)\b/i.test(t)) {
    return false;
  }
  return /\b(free|freebie|freeware|%\s*off|sale|deal|discount|preorder|intro\s+price|\$\s*\d+|€\s*\d+)\b/i.test(combined);
}

function inferCategory(text) {
  const low = text.toLowerCase();
  if (/\b(synth|synthesizer|kontakt|piano|bass|drum|orchestral|sample|instrument|rompler|strings|ensemble)\b|신스|악기|샘플/.test(low)) {
    return 'Synths & Instruments';
  }
  if (/\b(eq|equalizer|compressor|limiter|mastering|de-esser|vocal|channel strip|analyzer)\b|믹싱|마스터링|컴프|리미터/.test(low)) {
    return 'Mixing & Mastering';
  }
  return 'Effects & FX';
}

function inferBrand(title, storeUrl) {
  const knownBrands = [
    'FabFilter', 'oeksound', 'Soundtoys', 'Universal Audio', 'UAD',
    'Arturia', 'iZotope', 'Native Instruments', 'Minimal Audio',
    'Kilohearts', 'u-he', 'Spitfire Audio', 'Tone Empire', 'Goodhertz',
    'Eventide', 'Waves', 'Plugin Boutique', 'ADSR', 'Softube', 'Slate Digital',
    'Brainworx', 'Plugin Alliance', 'Xfer', 'Cableguys', 'Audio Assault',
    'AIR Music', 'Excite Audio', 'Fracture Sounds', 'The Crow Hill Company',
    'NUSofting', 'Godlike Loops', '2B Played Music', 'Boz Digital Labs', 'UJAM', 'MNTRA'
  ];
  for (const b of knownBrands) {
    const rx = new RegExp(`\\b${b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
    if (rx.test(title)) {
      return b === 'UAD' ? 'Universal Audio' : b;
    }
  }
  const verbMatch = title.match(/^([A-Za-z0-9&.\- ]{2,26}?)\s+(?:releases|offers|launches|brings|opens|introduces|announces)\b/i);
  if (verbMatch && verbMatch[1]) {
    return verbMatch[1].trim();
  }
  if (storeUrl) {
    try {
      const host = new URL(storeUrl).hostname.replace(/^www\./, '').split('.')[0];
      if (host && host.length >= 2) {
        return host.charAt(0).toUpperCase() + host.slice(1);
      }
    } catch (e) {}
  }
  return 'Audio Brand';
}

function parsePricing(title, summary) {
  const combined = `${title} ${summary}`;
  const isFree = /\b(100%\s*free|freebie|freeware|free\s+plugin|free\s+synth|free\s+download|for\s+free|is\s+now\s+free|free\s+with)\b/i.test(title)
    || /\b(download\s+for\s+free|100%\s*free|freeware)\b/i.test(summary);

  const offMatch = combined.match(/(\d{1,2})\s*%\s*(?:off|discount|save)/i);
  let discountRate = offMatch ? Math.min(99, Math.max(0, parseInt(offMatch[1], 10))) : 0;

  const priceMatches = Array.from(combined.matchAll(/(?:[$€£])\s*(\d+(?:\.\d{1,2})?)/g))
    .map(m => parseFloat(m[1]))
    .filter(n => Number.isFinite(n) && n > 0 && n <= 2000);

  if (isFree) {
    return {
      original_price: priceMatches.length > 0 ? Math.max(...priceMatches) : 49,
      sale_price: 0,
      discount_rate: 100,
      is_free: true
    };
  }

  let originalPrice = 0;
  let salePrice = 0;

  if (priceMatches.length >= 2) {
    const sorted = [...priceMatches].sort((a, b) => a - b);
    salePrice = sorted[0];
    originalPrice = sorted[sorted.length - 1];
    if (!discountRate && originalPrice > salePrice && originalPrice > 0) {
      discountRate = Math.round(((originalPrice - salePrice) / originalPrice) * 100);
    }
  } else if (priceMatches.length === 1) {
    salePrice = priceMatches[0];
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
      for (const feedUrl of feed.urls) {
        console.log(`Fetching RSS feed: ${feed.name} (${feedUrl})`);
        const parsed = await parser.parseURL(feedUrl);
        const items = (parsed.items || []).slice(0, 20);

        for (const item of items) {
          const title = cleanTitle(item.title || '');
          if (!title) continue;

          const rawHtml = `${item['content:encoded'] || ''} ${item.content || ''} ${item.summary || ''}`;
          const summary = stripHtml(item.contentSnippet || item.summary || item.content || '').slice(0, 600);

          if (!isActualDealOrFreebie(title, summary)) {
            console.log(`Skipped non-deal post: ${title}`);
            continue;
          }

          const officialUrl = await resolveDirectStoreUrl(item);
          if (!officialUrl || isExcludedUrl(officialUrl)) {
            console.log(`Skipped (no direct official store URL found): ${title}`);
            continue;
          }

          const pricing = parsePricing(title, summary);
          const brand = inferBrand(title, officialUrl);
          const category = inferCategory(`${title} ${summary}`);
          const imageUrl = extractImageUrl(item);
          const youtubeId = extractYoutubeId(rawHtml);

          const existingRow = await getExistingDealBySourceUrl(officialUrl);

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
            source_url: officialUrl,
            affiliate_url: existingRow?.affiliate_url || officialUrl,
            price_history: mergePriceHistory(existingRow?.price_history, historyEntry),
            youtube_id: youtubeId || existingRow?.youtube_id || null,
            is_active: true,
            updated_at: nowIso
          };

          await saveDealRow(existingRow?.id || null, rowPayload);
          totalUpserted += 1;
          console.log(`Saved: ${brand} - ${title} -> ${officialUrl}`);
        }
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