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
const FETCH_TIMEOUT_MS = 10000;
const ADSR_AFFILIATE_ID = 'plugazit';

const BROWSER_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
  'Cache-Control': 'no-cache'
};

const parser = new Parser({
  timeout: FETCH_TIMEOUT_MS,
  headers: BROWSER_HEADERS
});

// 1차 수집원: WooCommerce 공개 Store API
const WOOCOMMERCE_SOURCES = [
  {
    name: 'ADSR Sounds',
    apiUrl: 'https://www.adsrsounds.com/wp-json/wc/store/v1/products?per_page=36&on_sale=true'
  }
];

// 2차 수집원: 검증된 VST 딜 RSS 피드
const RSS_FEEDS = [
  {
    name: 'Rekkerd Deals',
    urls: ['https://rekkerd.org/deals/feed/'],
    requireExplicitDealSignal: true
  },
  {
    name: 'Bedroom Producers Blog',
    urls: ['https://bedroomproducersblog.com/feed/'],
    requireExplicitDealSignal: true
  }
];

// 수요 높은 대표 무료 가상악기 큐레이션 시드
const CURATED_FREE_INSTRUMENTS = [
  {
    title: 'Vital Spectral Wavetable Synthesizer (Free)',
    brand: 'Vital Audio',
    category: 'Synths & Instruments',
    sourceUrl: 'https://vital.audio/',
    imageUrl: null,
    youtubeId: null
  },
  {
    title: 'Surge XT Hybrid Synthesizer (Free)',
    brand: 'Surge Synth Team',
    category: 'Synths & Instruments',
    sourceUrl: 'https://surge-synthesizer.github.io/',
    imageUrl: null,
    youtubeId: null
  },
  {
    title: 'BBC Symphony Orchestra Discover (Free)',
    brand: 'Spitfire Audio',
    category: 'Synths & Instruments',
    sourceUrl: 'https://www.spitfireaudio.com/bbc-symphony-orchestra-discover',
    imageUrl: null,
    youtubeId: null
  },
  {
    title: 'LABS Free Instruments Collection',
    brand: 'Spitfire Audio',
    category: 'Synths & Instruments',
    sourceUrl: 'https://labs.spitfireaudio.com/',
    imageUrl: null,
    youtubeId: null
  },
  {
    title: 'Komplete Start Free Production Suite',
    brand: 'Native Instruments',
    category: 'Synths & Instruments',
    sourceUrl: 'https://www.native-instruments.com/en/products/komplete/bundles/komplete-start/',
    imageUrl: null,
    youtubeId: null
  },
  {
    title: 'Ample Guitar M Lite II (Free)',
    brand: 'Ample Sound',
    category: 'Synths & Instruments',
    sourceUrl: 'https://www.amplesound.net/en/pro-pd.asp?id=7',
    imageUrl: null,
    youtubeId: null
  },
  {
    title: 'MT Power DrumKit 2 (Free)',
    brand: 'MANDA AUDIO',
    category: 'Synths & Instruments',
    sourceUrl: 'https://www.powerdrumkit.com/',
    imageUrl: null,
    youtubeId: null
  },
  {
    title: 'Dexed FM Synthesizer (Free)',
    brand: 'Digital Suburban',
    category: 'Synths & Instruments',
    sourceUrl: 'https://asb2m10.github.io/dexed/',
    imageUrl: null,
    youtubeId: null
  },
  {
    title: 'Helm Polyphonic Synthesizer (Free)',
    brand: 'Matt Tytel',
    category: 'Synths & Instruments',
    sourceUrl: 'https://tytel.org/helm/',
    imageUrl: null,
    youtubeId: null
  },
  {
    title: 'TyrellN6 Analog Synthesizer (Free)',
    brand: 'u-he',
    category: 'Synths & Instruments',
    sourceUrl: 'https://u-he.com/products/tyrelln6/',
    imageUrl: null,
    youtubeId: null
  }
];

const BLOCKED_DOMAINS = [
  /valhalladsp\.com/i,
  /cherryaudio\.com/i,
  /babyaud\.io/i
];

const BLOCKED_VENDORS = new Set([
  'BEDROOM PRODUCERS BLOG',
  'BPB',
  'REKKERD',
  'REKKERD DEALS',
  'AUDIO PLUGIN DEALS',
  'PLUGIN BOUTIQUE',
  'ADSR SOUNDS',
  'JRR SHOP',
  'SWEETWATER',
  'THOMANN',
  'AUDIO BRAND'
]);

const SOCIAL_AND_ASSET_DOMAINS = [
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

const KNOWN_BRAND_PATTERNS = [
  { rx: /\b(vocalsynth|ozone|neutron|nectar|rx\s*\d+|trash|iris|stutter\s*edit|neoverb|vea|izotope)\b/i, brand: 'iZotope' },
  { rx: /\b(echoboy|decapitator|little\s*alterboy|alterboy|crystallizer|microshift|panman|radiator|devil-?loc|filterfreak|phase\s*mistress|tremolator|effect\s*rack|soundtoys)\b/i, brand: 'Soundtoys' },
  { rx: /\b(melodyne|celemony)\b/i, brand: 'Celemony' },
  { rx: /\b(addictive\s*drums|addictive\s*keys|xo|rc-?20|life|xln\s*audio)\b/i, brand: 'XLN Audio' },
  { rx: /\b(minimoog|polymax|opal|waterfall|la-?2a|1176|pultec|studer|capitol|lexicon|manley|distressor|universal\s*audio|uad)\b/i, brand: 'Universal Audio' },
  { rx: /\b(virtual\s*pianist|virtual\s*guitarist|virtual\s*bassist|virtual\s*drummer|beatmaker|symphonic\s*elements|usynth|finisher|ujam)\b/i, brand: 'UJAM' },
  { rx: /\b(oxford\s*inflator|oxford\s*eq|oxford\s*dynamics|envolution|transmod|claro|sonnox)\b/i, brand: 'Sonnox' },
  { rx: /\b(scaler\s*\d*|plugin\s*boutique)\b/i, brand: 'Plugin Boutique' },
  { rx: /\b(speldosa|crystalline|taip|spaced\s*out|smooth\s*operator|ihny-?2|ba-?1|transit|atoms|baby\s*audio)\b/i, brand: 'BABY Audio' },
  { rx: /\b(total\s*vi|total\s*studio|sampletank|syntronik|miroslav|amplitube|t-?racks|modo\s*bass|modo\s*drum|tonex|ik\s*multimedia)\b/i, brand: 'IK Multimedia' },
  { rx: /\b(drum\s*butter|db-?30|vibe\s*analog|thenatan)\b/i, brand: 'Thenatan' },
  { rx: /\b(pro-?q|pro-?l|pro-?c|pro-?r|pro-?mb|saturn|timeless|volcano|twin\s*3|fabfilter)\b/i, brand: 'FabFilter' },
  { rx: /\b(serum|ott|lfo\s*tool|cthulhu|xfer)\b/i, brand: 'Xfer Records' },
  { rx: /\b(kontakt|massive|absynth|traktor|maschine|reaktor|komplete|battery|guitar\s*rig|native\s*instruments)\b/i, brand: 'Native Instruments' },
  { rx: /\b(pigments|analog\s*lab|v\s*collection|fx\s*collection|arturia)\b/i, brand: 'Arturia' },
  { rx: /\b(oeksound|soothe\s*2?|spiff|bloom)\b/i, brand: 'oeksound' },
  { rx: /\b(spitfire\s*audio|albion|bbc\s*symphony|labs)\b/i, brand: 'Spitfire Audio' },
  { rx: /\b(eventide|spliteq|blackhole|h910|h3000|omnipressor|shimmerverb)\b/i, brand: 'Eventide' },
  { rx: /\b(waves)\b/i, brand: 'Waves' },
  { rx: /\b(softube|console\s*1|tape|weiss)\b/i, brand: 'Softube' },
  { rx: /\b(slate\s*digital|virtual\s*mix\s*rack|fresh\s*air)\b/i, brand: 'Slate Digital' },
  { rx: /\b(brainworx|bx_)\b/i, brand: 'Brainworx' },
  { rx: /\b(plugin\s*alliance)\b/i, brand: 'Plugin Alliance' },
  { rx: /\b(kilohearts|phase\s*plant|multipass|snap\s*heap)\b/i, brand: 'Kilohearts' },
  { rx: /\b(u-he|diva|zebra|hive|repro|satin|tyrelln6)\b/i, brand: 'u-he' },
  { rx: /\b(cableguys|shaperbox|kickstart)\b/i, brand: 'Cableguys' },
  { rx: /\b(excite\s*audio|lifeline|vision\s*4x)\b/i, brand: 'Excite Audio' },
  { rx: /\b(ssl|solid\s*state\s*logic)\b/i, brand: 'SSL' },
  { rx: /\b(sonible|pure:smooth|pure:comp|pure:eq|pure:limit|pure:reverb|smart:eq|smart:comp|smart:limit|smart:reverb)\b/i, brand: 'sonible' },
  { rx: /\b(uvi|falcon|key\s*suite|vintage\s*vault)\b/i, brand: 'UVI' },
  { rx: /\b(minimal\s*audio|current|rift|morph\s*eq)\b/i, brand: 'Minimal Audio' },
  { rx: /\b(goodhertz|vulf\s*compressor|canopener|midside)\b/i, brand: 'Goodhertz' },
  { rx: /\b(riffer\s*\d*|audiomodern)\b/i, brand: 'Audiomodern' },
  { rx: /\b(vital)\b/i, brand: 'Vital Audio' },
  { rx: /\b(surge\s*xt)\b/i, brand: 'Surge Synth Team' },
  { rx: /\b(ample\s*guitar|ample\s*bass)\b/i, brand: 'Ample Sound' },
  { rx: /\b(dexed)\b/i, brand: 'Digital Suburban' },
  { rx: /\b(helm)\b/i, brand: 'Matt Tytel' }
];

async function fetchWithTimeout(url, options = {}, timeoutMs = FETCH_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const isSupabaseRequest = String(url).startsWith(SUPABASE_URL);

  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        ...(isSupabaseRequest ? { 'User-Agent': 'PlugAzit-SyncBot/1.0' } : BROWSER_HEADERS),
        ...(options.headers || {})
      }
    });
  } finally {
    clearTimeout(timer);
  }
}

function isBlockedDomain(url) {
  const s = String(url || '').trim();
  if (!/^https?:\/\//i.test(s)) return true;
  return BLOCKED_DOMAINS.some(rx => rx.test(s));
}

function applyAffiliateTag(rawUrl) {
  const s = String(rawUrl || '').trim();
  if (!/^https?:\/\//i.test(s)) return s;
  try {
    const parsed = new URL(s);
    if (/adsrsounds\.com$/i.test(parsed.hostname) && !parsed.searchParams.has('a_aid')) {
      parsed.searchParams.set('a_aid', ADSR_AFFILIATE_ID);
      return parsed.toString();
    }
  } catch (e) {}
  return s;
}

function stripHtml(html) {
  return String(html || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\u00a0| /gi, ' ')
    .replace(/&/gi, '&')
    .replace(/"/gi, '"')
    .replace(/'|'/gi, "'")
    .replace(/[–—]/g, '-')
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
    if (SOCIAL_AND_ASSET_DOMAINS.some(rx => rx.test(href))) continue;
    if (/\/(rekkerd\.org|bedroomproducersblog\.com)\//i.test(href)) continue;
    if (/\.(jpg|jpeg|png|gif|webp|svg|mp3|wav|css|js)(\?|$)/i.test(href)) continue;

    let score = 1;
    if (/(pluginboutique|adsrsounds|audioplugindeals|jrrshop|audiodeluxe|sweetwater|thomann|waves\.com|native-instruments|arturia|izotope|soundtoys|fabfilter|eventideaudio|uaudio|oeksound|plugin-alliance|softube|ujam|babyaudio|celemony)/i.test(href)) {
      score += 20;
    }
    if (/(get\s+deal|buy\s+now|shop\s+now|download|grab|deal|offer|store|plugin|here|product|visit)/i.test(anchorText)) {
      score += 10;
    }
    candidates.push({ href, score });
  }

  if (candidates.length > 0) {
    candidates.sort((a, b) => b.score - a.score);
    return candidates[0].href;
  }

  const fallbackLink = String(item.link || '').trim();
  if (/^https?:\/\//i.test(fallbackLink) && !isBlockedDomain(fallbackLink) && !SOCIAL_AND_ASSET_DOMAINS.some(rx => rx.test(fallbackLink))) {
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
    if (!/(favicon|avatar|badge|logo-icon|pixel|tracker|gravatar|emoji|\.svg(\?|$))/i.test(candidate)) {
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

function hasPositivePaidAmount(text) {
  const clean = String(text || '');
  const matches = [...clean.matchAll(/(?:[$€£])\s*(\d+(?:\.\d{1,2})?)/g)];
  for (const m of matches) {
    const val = parseFloat(m[1]);
    if (Number.isFinite(val) && val > 0) {
      return val;
    }
  }
  return null;
}

function isConditionalFreebie(title, summary) {
  const combined = `${title} ${summary}`.toLowerCase();
  return /\b(free\s+with\b|with\s+any\s+(?:plugin\s+boutique\s+|adsr\s+)?purchase|free\s+when\s+you\s+buy|bonus\s+with\s+purchase)\b/i.test(combined);
}

function hasExplicitFreeSignal(title, summary) {
  const combined = `${title} ${summary}`.toLowerCase();
  const isPackOrPreset = /\b(preset\s+pack|sample\s+pack|soundset|drum\s+kit|midi\s+pack|loop\s+pack)\b/i.test(title);
  if (isPackOrPreset) return false;
  return /\b(100%\s*free|freebie|freeware|free\s+plugin|free\s+synth|free\s+fx|free\s+effect|free\s+eq|free\s+reverb|free\s+delay|free\s+compressor|free\s+instrument|free\s+piano|free\s+strings|free\s+orchestral|free\s+download|for\s+free|is\s+now\s+free|released\s+for\s+free|available\s+for\s+free)\b/i.test(combined);
}

function isNoiseOrNonDeal(title, summary, requireExplicitDealSignal = false) {
  const t = title.toLowerCase();
  const s = summary.toLowerCase();
  const hasPriceOrOff = /(\d{1,2}\s*%\s*(?:off|discount|save)|[$€£]\s*\d+(?:\.\d{1,2})?|\b(?:sale|deal|discount|price\s+drop|bundle)\b)/i.test(`${t} ${s}`);
  const freeSignal = hasExplicitFreeSignal(title, summary);
  const isSoundsetOrUpdate = /\b(soundset|preset\s+pack|sample\s+pack|updates?\s+.*to\s+v?\d|arrives\s+in|coming\s+soon|interview|how\s+to|top\s+\d+|announces\s+new)\b/i.test(t);

  if (isSoundsetOrUpdate && !hasPriceOrOff && !freeSignal) return true;
  if (requireExplicitDealSignal && !hasPriceOrOff && !freeSignal) return true;
  return false;
}

function isMalformedTitle(title) {
  const t = String(title || '').trim();
  if (t.length < 4) return true;
  if (/^by:\s*/i.test(t)) return true;
  return false;
}

function parseExpirationIso(textBlob) {
  const clean = stripHtml(textBlob);
  const match = clean.match(/(?:until|ends(?:\s+on)?|expires(?:\s+on)?|through)\s+([A-Za-z]{3,9}\s+\d{1,2}(?:,?\s+202\d)?|\d{1,2}\s+[A-Za-z]{3,9}(?:\s+202\d)?|202\d-\d{2}-\d{2})/i);
  if (!match || !match[1]) {
    return new Date(Date.now() + DEFAULT_DEAL_TTL_DAYS * 24 * 60 * 60 * 1000).toISOString();
  }
  let rawDate = match[1].trim();
  if (!/202\d/.test(rawDate)) {
    const year = new Date().getUTCFullYear();
    rawDate = `${rawDate}, ${year} 23:59:59 UTC`;
  } else if (!/:\d{2}/.test(rawDate)) {
    rawDate = `${rawDate} 23:59:59 UTC`;
  }
  const ts = new Date(rawDate).getTime();
  if (Number.isNaN(ts)) {
    return new Date(Date.now() + DEFAULT_DEAL_TTL_DAYS * 24 * 60 * 60 * 1000).toISOString();
  }
  if (ts <= Date.now()) {
    return null;
  }
  return new Date(ts).toISOString();
}

function inferCategory(text) {
  const low = text.toLowerCase();
  if (/\b(synth|synthesizer|kontakt|absynth|massive|maschine|piano|pianist|guitarist|bassist|bass|drum|drums|drummer|percussion|orchestral|cinematic|symphonic|sample|library|instrument|rompler|strings|ensemble|komplete|minimoog|speldosa|total\s*vi)\b/.test(low)) {
    return 'Synths & Instruments';
  }
  if (/\b(eq|equalizer|spliteq|compressor|limiter|mastering|de-esser|dynamic|reverb|delay|saturat|tape|decapitator|echoboy|crystalline|inflator|channel\s*strip|console|fusion|pure:smooth)\b/.test(low)) {
    return 'Mixing & Mastering';
  }
  return 'Effects & FX';
}

function extractBrandFromTitlePrefix(title) {
  const cleanTitle = String(title || '').trim();
  const patterns = [
    /^([A-Z][A-Za-z0-9&.\-]+(?:\s+[A-Z][A-Za-z0-9&.\-]+){0,3})\s+(?:offers?|releases?|introduces?|launches?|gives?\s+away|drops?|updates?)\b/i,
    /^([A-Z][A-Za-z0-9&.\-]+(?:\s+[A-Z][A-Za-z0-9&.\-]+){0,3})'s\s+(?:FREE|free)\b/
  ];
  for (const rx of patterns) {
    const m = cleanTitle.match(rx);
    if (m && m[1]) {
      const candidate = m[1].trim();
      if (!BLOCKED_VENDORS.has(candidate.toUpperCase())) {
        return candidate;
      }
    }
  }
  return null;
}

function inferBrand(title, sourceUrl, feedName) {
  const titleStr = String(title || '');
  for (const entry of KNOWN_BRAND_PATTERNS) {
    if (entry.rx.test(titleStr)) return entry.brand;
  }

  const prefixBrand = extractBrandFromTitlePrefix(titleStr);
  if (prefixBrand) return prefixBrand;

  const cleanFeed = String(feedName || '').trim();
  if (cleanFeed && !BLOCKED_VENDORS.has(cleanFeed.toUpperCase())) {
    return cleanFeed;
  }

  if (sourceUrl) {
    try {
      const host = new URL(sourceUrl).hostname.replace(/^www\./, '').split('.')[0];
      if (host && host.length >= 2 && !BLOCKED_VENDORS.has(host.toUpperCase())) {
        return host.charAt(0).toUpperCase() + host.slice(1);
      }
    } catch (e) {}
  }

  return 'Audio Brand';
}

function parsePricing(title, summary) {
  const combined = `${title} ${summary}`;
  const conditionalFree = isConditionalFreebie(title, summary);
  const explicitFree = !conditionalFree && hasExplicitFreeSignal(title, summary);
  const positivePaid = hasPositivePaidAmount(combined);

  // 유료 금액이 명시되어 있으면(예: for $0.84) 무료로 오분류하지 않음
  const isFree = explicitFree && positivePaid === null;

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

  const paidCandidates = priceMatches.filter(n => n >= 3);
  let originalPrice = 0;
  let salePrice = 0;

  if (paidCandidates.length >= 2) {
    const sorted = [...paidCandidates].sort((a, b) => a - b);
    salePrice = sorted[0];
    originalPrice = sorted[sorted.length - 1];
    if (!discountRate && originalPrice > salePrice && originalPrice > 0) {
      discountRate = Math.round(((originalPrice - salePrice) / originalPrice) * 100);
    }
  } else if (paidCandidates.length === 1) {
    salePrice = paidCandidates[0];
    if (discountRate > 0 && discountRate < 100) {
      originalPrice = Math.round((salePrice / (1 - discountRate / 100)) * 100) / 100;
    } else {
      originalPrice = salePrice;
    }
  }

  if (!salePrice || salePrice < 3) return null;
  if (originalPrice <= salePrice) return null;
  if (discountRate < 10 || discountRate > 96) return null;

  return {
    original_price: originalPrice,
    sale_price: salePrice,
    discount_rate: discountRate,
    is_free: false
  };
}

function cleanTitle(rawTitle) {
  return stripHtml(rawTitle)
    .replace(/\s*[-|–—]\s*(Audio Plugin Deals|Bedroom Producers Blog|BPB|Rekkerd|ADSR Sounds).*$/i, '')
    .replace(/\b\d{1,2}\s*%\s*(?:off|discount|save)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 140);
}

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

  if (priceChanged || (isNewDay && !list.some(item => item.date === todayIsoDate && Math.abs(Number(item.price) - currentVal) < 0.001))) {
    list.push({ date: todayIsoDate, price: currentVal });
  }

  return list.slice(-24);
}

async function deactivateInvalidDealsInDb(nowIso) {
  const invalidZeroDiscountQuery = new URLSearchParams({
    is_active: 'eq.true',
    is_free: 'eq.false',
    discount_rate: 'lt.10'
  });
  await fetchWithTimeout(`${SUPABASE_URL}/rest/v1/deals?${invalidZeroDiscountQuery.toString()}`, {
    method: 'PATCH',
    headers: {
      apikey: SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal'
    },
    body: JSON.stringify({ is_active: false, updated_at: nowIso })
  });

  const invalidLowPriceQuery = new URLSearchParams({
    is_active: 'eq.true',
    is_free: 'eq.false',
    sale_price: 'lt.3'
  });
  await fetchWithTimeout(`${SUPABASE_URL}/rest/v1/deals?${invalidLowPriceQuery.toString()}`, {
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

async function expireStaleDealsInDb(nowIso) {
  const query = new URLSearchParams({
    is_active: 'eq.true',
    is_free: 'eq.false',
    expires_at: `lt.${nowIso}`
  });
  const url = `${SUPABASE_URL}/rest/v1/deals?${query.toString()}`;
  await fetchWithTimeout(url, {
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
  const res = await fetchWithTimeout(url, {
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

  const res = await fetchWithTimeout(endpoint, {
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

async function upsertNormalizedDeal(candidate, nowIso, todayIsoDate) {
  const { title, brand, category, pricing, imageUrl, sourceUrl, youtubeId, expiresAt } = candidate;
  if (!title || isMalformedTitle(title) || !sourceUrl || isBlockedDomain(sourceUrl)) return false;

  const existingRow = await getExistingDealBySourceUrl(sourceUrl);
  const updatedHistory = buildOrAppendPriceHistory(existingRow?.price_history, pricing, todayIsoDate);
  const affiliateUrl = applyAffiliateTag(existingRow?.affiliate_url || sourceUrl);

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
    affiliate_url: affiliateUrl,
    price_history: updatedHistory,
    youtube_id: youtubeId || existingRow?.youtube_id || null,
    expires_at: expiresAt,
    is_active: true,
    updated_at: nowIso
  };

  await saveDealRow(existingRow?.id || null, rowPayload);
  return true;
}

async function syncCuratedFreeInstruments(nowIso, todayIsoDate, seenUrls) {
  let count = 0;
  for (const item of CURATED_FREE_INSTRUMENTS) {
    try {
      if (!item.sourceUrl || isBlockedDomain(item.sourceUrl) || seenUrls.has(item.sourceUrl)) continue;
      seenUrls.add(item.sourceUrl);

      const saved = await upsertNormalizedDeal({
        title: item.title,
        brand: inferBrand(item.title, item.sourceUrl, item.brand),
        category: item.category || inferCategory(item.title),
        pricing: {
          original_price: 49,
          sale_price: 0,
          discount_rate: 100,
          is_free: true
        },
        imageUrl: item.imageUrl || null,
        sourceUrl: item.sourceUrl,
        youtubeId: item.youtubeId || null,
        expiresAt: null
      }, nowIso, todayIsoDate);

      if (saved) count += 1;
    } catch (err) {
      console.error(`Curated free instrument sync error (${item.title}): ${err.message}`);
    }
  }
  return count;
}

async function syncFromWooCommerceApis(nowIso, todayIsoDate) {
  let count = 0;
  for (const src of WOOCOMMERCE_SOURCES) {
    try {
      console.log(`Fetching WooCommerce API: ${src.name} -> ${src.apiUrl}`);
      const res = await fetchWithTimeout(src.apiUrl, {
        headers: { 'Accept': 'application/json' }
      });
      if (!res.ok) {
        console.warn(`WooCommerce API skipped (${src.name}): HTTP ${res.status}`);
        continue;
      }
      const products = await res.json();
      if (!Array.isArray(products)) continue;

      for (const prod of products) {
        const title = cleanTitle(prod.name || '');
        const sourceUrl = String(prod.permalink || '').trim();
        if (!title || isMalformedTitle(title) || !sourceUrl || isBlockedDomain(sourceUrl)) continue;

        const descText = stripHtml(`${prod.short_description || ''} ${prod.description || ''}`);
        if (isConditionalFreebie(title, descText)) continue;

        const minorUnit = Number(prod.prices?.currency_minor_unit ?? 2);
        const divisor = Math.pow(10, minorUnit);
        const rawSale = Number(prod.prices?.sale_price || prod.prices?.price || 0) / divisor;
        const rawReg = Number(prod.prices?.regular_price || rawSale) / divisor;

        if (!Number.isFinite(rawSale) || rawSale < 0) continue;
        const isFree = rawSale === 0 && hasPositivePaidAmount(`${title} ${descText}`) === null;
        if (!isFree && (rawSale < 3 || rawReg <= rawSale)) continue;

        const discountRate = isFree
          ? 100
          : Math.round(((rawReg - rawSale) / rawReg) * 100);
        if (!isFree && (discountRate < 10 || discountRate > 96)) continue;

        const pricing = {
          original_price: isFree ? (rawReg > 0 ? rawReg : 49) : rawReg,
          sale_price: rawSale,
          discount_rate: discountRate,
          is_free: isFree
        };

        const brandAttr = Array.isArray(prod.brands) && prod.brands[0]?.name ? prod.brands[0].name : '';
        const brand = inferBrand(title, sourceUrl, brandAttr || src.name);
        const category = inferCategory(`${title} ${descText}`);
        const imageUrl = Array.isArray(prod.images) && prod.images[0]?.src ? prod.images[0].src.trim() : null;
        const expiresAt = isFree ? null : parseExpirationIso(`${title} ${descText}`);
        if (!isFree && !expiresAt) continue;

        const saved = await upsertNormalizedDeal({
          title,
          brand,
          category,
          pricing,
          imageUrl,
          sourceUrl,
          youtubeId: extractYoutubeId(`${prod.description || ''}`),
          expiresAt
        }, nowIso, todayIsoDate);

        if (saved) count += 1;
      }
    } catch (err) {
      console.error(`WooCommerce API error (${src.name}): ${err.message}`);
    }
  }
  return count;
}

async function syncFromRssFeeds(nowIso, todayIsoDate, seenUrls) {
  let count = 0;
  for (const feed of RSS_FEEDS) {
    for (const feedUrl of feed.urls) {
      try {
        console.log(`Fetching RSS: ${feed.name} -> ${feedUrl}`);
        const res = await fetchWithTimeout(feedUrl, {
          headers: { 'Accept': 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8' }
        });
        if (!res.ok) {
          console.warn(`RSS skipped (${feed.name} - ${feedUrl}): HTTP ${res.status}`);
          continue;
        }
        const xmlText = await res.text();
        const parsed = await parser.parseString(xmlText);
        const items = (parsed.items || []).slice(0, 35);

        for (const item of items) {
          const title = cleanTitle(item.title || '');
          if (!title || isMalformedTitle(title)) continue;

          const rawHtml = `${item['content:encoded'] || ''} ${item.content || ''} ${item.summary || ''}`;
          const summary = stripHtml(item.contentSnippet || item.summary || item.content || '').slice(0, 800);

          if (isConditionalFreebie(title, summary)) continue;
          if (isNoiseOrNonDeal(title, summary, feed.requireExplicitDealSignal)) continue;

          const pricing = parsePricing(title, summary);
          if (!pricing) continue;

          const expiresAt = pricing.is_free ? null : parseExpirationIso(`${title} ${summary}`);
          if (!pricing.is_free && !expiresAt) continue;

          const sourceUrl = extractBestTargetUrl(item);
          if (!sourceUrl || isBlockedDomain(sourceUrl) || seenUrls.has(sourceUrl)) continue;
          seenUrls.add(sourceUrl);

          const brand = inferBrand(title, sourceUrl, feed.name);
          const category = inferCategory(`${title} ${summary}`);
          const imageUrl = extractImageUrl(item);
          const youtubeId = extractYoutubeId(rawHtml);

          const saved = await upsertNormalizedDeal({
            title,
            brand,
            category,
            pricing,
            imageUrl,
            sourceUrl,
            youtubeId,
            expiresAt
          }, nowIso, todayIsoDate);

          if (saved) count += 1;
        }
        break;
      } catch (err) {
        console.error(`RSS error (${feed.name} - ${feedUrl}): ${err.message}`);
      }
    }
  }
  return count;
}

async function syncDeals() {
  const now = new Date();
  const nowIso = now.toISOString();
  const todayIsoDate = nowIso.slice(0, 10);
  const seenUrls = new Set();

  await expireStaleDealsInDb(nowIso);
  await deactivateInvalidDealsInDb(nowIso);

  const curatedSynced = await syncCuratedFreeInstruments(nowIso, todayIsoDate, seenUrls);
  const apiSynced = await syncFromWooCommerceApis(nowIso, todayIsoDate);
  const rssSynced = await syncFromRssFeeds(nowIso, todayIsoDate, seenUrls);
  const totalSynced = curatedSynced + apiSynced + rssSynced;

  console.log(`Sync finished. Curated free: ${curatedSynced}, API synced: ${apiSynced}, RSS synced: ${rssSynced}, Total: ${totalSynced}`);
}

syncDeals().catch(err => {
  console.error('Fatal error in sync-deals:', err);
  process.exit(1);
});