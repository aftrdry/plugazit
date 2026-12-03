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
  timeout: 15000,
  headers: {
    'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
    'Accept': 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.9'
  }
});

const RSS_FEEDS = [
  {
    name: 'Audio Plugin Deals',
    urls: ['https://audioplugindeals.com/feed/']
  },
  {
    name: 'Bedroom Producers Blog',
    urls: ['https://bedroomproducersblog.com/feed/']
  },
  {
    name: 'Rekkerd',
    urls: ['https://rekkerd.org/feed/']
  }
];

const BLOCKED_DOMAINS = [
  /valhalladsp\.com/i,
  /cherryaudio\.com/i,
  /babyaud\.io/i
];

const NON_STORE_DOMAINS = [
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

function isBlockedDomain(url) {
  const s = String(url || '').trim();
  if (!/^https?:\/\//i.test(s)) return true;
  return BLOCKED_DOMAINS.some(rx => rx.test(s));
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

function extractBestTargetUrl(item) {
  const rawHtml = `${item['content:encoded'] || ''} ${item.content || ''} ${item.summary || ''}`;
  const anchorRegex = /<a\b[^>]*href=["'](https?:\/\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  const candidates = [];
  let match;

  while ((match = anchorRegex.exec(rawHtml)) !== null) {
    const href = match[1].trim();
    const anchorText = stripHtml(match[2]).toLowerCase();
    if (isBlockedDomain(href)) continue;
    if (NON_STORE_DOMAINS.some(rx => rx.test(href))) continue;
    if (/\.(jpg|jpeg|png|gif|webp|svg|mp3|wav|css|js)(\?|$)/i.test(href)) continue;

    let score = 1;
    if (/(pluginboutique|adsrsounds|audioplugindeals|jrrshop|audiodeluxe|sweetwater|thomann|waves\.com|native-instruments|arturia|izotope|soundtoys|fabfilter|eventideaudio|uaudio)/i.test(href)) {
      score += 12;
    }
    if (/(get\s+deal|buy\s+now|shop\s+now|download|grab|deal|offer|store|plugin|here|product|freebie)/i.test(anchorText)) {
      score += 8;
    }
    candidates.push({ href, score });
  }

  if (candidates.length > 0) {
    candidates.sort((a, b) => b.score - a.score);
    return candidates[0].href;
  }

  const fallbackLink = String(item.link || '').trim();
  if (/^https?:\/\//i.test(fallbackLink) && !isBlockedDomain(fallbackLink)) {
    return fallbackLink;
  }
  return null;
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

function isConditionalFreebie(title, summary) {
  const combined = `${title} ${summary}`.toLowerCase();
  return /\b(free\s+with\b|with\s+any\s+(?:plugin\s+boutique\s+|adsr\s+)?purchase|free\s+when\s+you\s+buy|bonus\s+with\s+purchase)\b/i.test(combined);
}

function isPureNewsOrRumor(title) {
  const t = title.toLowerCase();
  const hasDealSignal = /\b(free|%\s*off|sale|deal|discount|bundle|price\s+drop|\$\s*\d+|€\s*\d+|£\s*\d+)\b/i.test(t);
  const hasNewsSignal = /\b(arrives in|coming soon|rumor|interview|how to|top \d+|update v\d|announces new)\b/i.test(t);
  return hasNewsSignal && !hasDealSignal;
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

function inferBrand(title, sourceUrl, feedName) {
  const knownBrands = [
    'FabFilter', 'oeksound', 'Soundtoys', 'Universal Audio', 'UAD',
    'Arturia', 'iZotope', 'Native Instruments', 'Minimal Audio',
    'Kilohearts', 'u-he', 'Spitfire Audio', 'Tone Empire', 'Goodhertz',
    'Eventide', 'Waves', 'Plugin Boutique', 'ADSR', 'Softube', 'Slate Digital',
    'Brainworx', 'Plugin Alliance', 'Xfer', 'Cableguys', 'Audio Assault',
    'AIR Music', 'Excite Audio', 'Fracture Sounds', 'The Crow Hill Company',
    'UJAM', 'MNTRA', 'Baby Audio', 'Celemony', 'SSL', 'sonible', 'XLN Audio', 'UVI'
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
  if (sourceUrl) {
    try {
      const host = new URL(sourceUrl).hostname.replace(/^www\./, '').split('.')[0];
      if (host && host.length >= 2 && !/bedroomproducersblog|audioplugindeals|rekkerd/i.test(host)) {
        return host.charAt(0).toUpperCase() + host.slice(1);
      }
    } catch (e) {}
  }
  return feedName;
}

function parsePricing(title, summary) {
  const combined = `${title} ${summary}`;
  const conditionalFree = isConditionalFreebie(title, summary);
  const isFree = !conditionalFree && (
    /\b(100%\s*free|freebie|freeware|free\s+plugin|free\s+synth|free\s+download|for\s+free|is\s+now\s+free)\b/i.test(title)
    || /\b(download\s+for\s+free|100%\s*free|freeware)\b/i.test(summary)
  );

  const offMatch = combined.match(/(\d{1,2})\s*%\s*(?:off|discount|save)/i);
  let discountRate = offMatch ? Math.min(99, Math.max(0, parseInt(offMatch[1], 10))) : 0;

  const priceMatches = Array.from(combined.matchAll(/(?:[$€£])\s*(\d+(?:\.\d{1,2})?)/g))
    .map(m => parseFloat(m[1]))
    .filter(n => Number.isFinite(n) && n > 0 && n <= 3000);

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
    is_free: false
  };
}

function cleanTitle(rawTitle) {
  return stripHtml(rawTitle)
    .replace(/\s*[-|–—]\s*(Audio Plugin Deals|Bedroom Producers Blog|BPB|Rekkerd).*$/i, '')
    .trim()
    .slice(0, 140);
}

/**
 * 첫 수집 시 정가(MSRP) + 오늘 할인가 2개 포인트를 세팅하고,
 * 이후 수집마다 가격이 변동되거나 새 날짜(YYYY-MM-DD)가 되면 price_history에 누적(Append)합니다.
 */
function buildOrAppendPriceHistory(existingHistory, pricing, todayIsoDate) {
  const list = Array.isArray(existingHistory)
    ? existingHistory.filter(item => item && typeof item.date === 'string' && Number.isFinite(Number(item.price)))
    : [];

  const msrpVal = Number(pricing.original_price) > 0
    ? Number(pricing.original_price)
    : Math.max(Number(pricing.sale_price) || 0, 19);
  const currentVal = Number(pricing.sale_price) || 0;

  if (list.length === 0) {
    if (!pricing.is_free && msrpVal > currentVal && currentVal > 0) {
      list.push({ date: todayIsoDate, price: msrpVal });
    }
    list.push({ date: todayIsoDate, price: currentVal });
    return list.slice(-24);
  }

  const lastEntry = list[list.length - 1];
  const lastPrice = Number(lastEntry.price);
  const priceChanged = Math.abs(lastPrice - currentVal) > 0.001;
  const isNewDay = lastEntry.date !== todayIsoDate;

  if (priceChanged) {
    list.push({ date: todayIsoDate, price: currentVal });
  } else if (isNewDay && !list.some(item => item.date === todayIsoDate && Math.abs(Number(item.price) - currentVal) < 0.001)) {
    list.push({ date: todayIsoDate, price: currentVal });
  }

  return list.slice(-24);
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
  const todayIsoDate = nowIso.slice(0, 10); // YYYY-MM-DD

  let totalSynced = 0;

  for (const feed of RSS_FEEDS) {
    for (const feedUrl of feed.urls) {
      try {
        console.log(`Fetching RSS: ${feed.name} -> ${feedUrl}`);
        const parsed = await parser.parseURL(feedUrl);
        const items = (parsed.items || []).slice(0, 20);

        for (const item of items) {
          const title = cleanTitle(item.title || '');
          if (!title || isPureNewsOrRumor(title)) continue;

          const rawHtml = `${item['content:encoded'] || ''} ${item.content || ''} ${item.summary || ''}`;
          const summary = stripHtml(item.contentSnippet || item.summary || item.content || '').slice(0, 600);

          if (isConditionalFreebie(title, summary)) continue;

          const sourceUrl = extractBestTargetUrl(item);
          if (!sourceUrl || isBlockedDomain(sourceUrl)) continue;

          const pricing = parsePricing(title, summary);
          const brand = inferBrand(title, sourceUrl, feed.name);
          const category = inferCategory(`${title} ${summary}`);
          const imageUrl = extractImageUrl(item);
          const youtubeId = extractYoutubeId(rawHtml);

          const existingRow = await getExistingDealBySourceUrl(sourceUrl);
          const updatedHistory = buildOrAppendPriceHistory(existingRow?.price_history, pricing, todayIsoDate);

          const rowPayload = {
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
            price_history: updatedHistory,
            youtube_id: youtubeId || existingRow?.youtube_id || null,
            is_active: true,
            updated_at: nowIso
          };

          await saveDealRow(existingRow?.id || null, rowPayload);
          totalSynced += 1;
        }
      } catch (err) {
        console.error(`RSS error (${feed.name} - ${feedUrl}): ${err.message}`);
      }
    }
  }

  console.log(`Sync finished. Total synced deals: ${totalSynced}`);
}

syncDeals().catch(err => {
  console.error('Fatal error in sync-deals:', err);
  process.exit(1);
});