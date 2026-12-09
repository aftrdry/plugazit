import Parser from 'rss-parser';
import {
  parseMoneyTokens,
  findMoneyAfterKeyword,
  extractPricesFromRenderedPage,
  extractPricesFromStaticHtml,
  withStoreCurrencyHint,
  MIN_PAID_SALE_PRICE,
  MAX_REASONABLE_DISCOUNT_RATE
} from './lib/price-extract.js';
import { classifyPage, PAGE_OK, PAGE_NOT_FOUND } from './lib/page-status.js';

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
const RSS_TIMEOUT_MS = 10000;

const parser = new Parser({
  timeout: RSS_TIMEOUT_MS,
  headers: {
    'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
    'Accept': 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.9'
  }
});

// 검증된 개별 상품 페이지(루트 도메인 '/' 절대 금지) 유료 할인 딜 (샘플팩·프리셋 & 대표 VSTi)
const CURATED_DIRECT_DEALS = [
  {
    brand: 'Celemony',
    title: 'Melodyne 5 Assistant Limited Time Offer',
    category: 'Mixing & Mastering',
    original_price: 272.8,
    sale_price: 82.5,
    discount_rate: 70,
    is_free: false,
    source_url: 'https://www.pluginboutique.com/product/3-Studio-Tools/48-Audio-Editor/7687-Melodyne-5-Assistant-Limited-Time-Offer',
    youtube_id: 'Melodyne 5 Assistant review'
  },
  {
    brand: 'Universal Audio',
    title: 'Vibe Analog Machines',
    category: 'Effects & FX',
    original_price: 108.9,
    sale_price: 31.9,
    discount_rate: 71,
    is_free: false,
    source_url: 'https://www.pluginboutique.com/product/2-Effects/53-Multi-Effect-/17163-Vibe-Analog-Machines',
    youtube_id: 'Vibe Analog Machines demo'
  },
  {
    brand: 'Celemony',
    title: 'Melodyne 5 Studio Limited Time Offer',
    category: 'Mixing & Mastering',
    original_price: 767.8,
    sale_price: 301.4,
    discount_rate: 61,
    is_free: false,
    source_url: 'https://www.pluginboutique.com/product/3-Studio-Tools/48-Audio-Editor/7684-Melodyne-5-Studio-Limited-Time-Offer',
    youtube_id: 'Melodyne 5 Studio review'
  },
  {
    brand: 'XLN Audio',
    title: 'DB-30 Drum Butter',
    category: 'Effects & FX',
    original_price: 141.9,
    sale_price: 70.95,
    discount_rate: 50,
    is_free: false,
    source_url: 'https://www.pluginboutique.com/product/2-Effects/13-Drum-FX/17009-DB-30-Drum-Butter',
    youtube_id: 'DB-30 Drum Butter demo'
  },
  {
    brand: 'Arturia',
    title: 'Pigments Polychrome Software Synthesizer',
    category: 'Synths & Instruments',
    original_price: 199,
    sale_price: 99,
    discount_rate: 50,
    is_free: false,
    source_url: 'https://www.arturia.com/products/software-instruments/pigments/overview',
    youtube_id: 'Arturia Pigments sound demo'
  },
  {
    brand: 'Spitfire Audio',
    title: 'BBC Symphony Orchestra Core',
    category: 'Synths & Instruments',
    original_price: 449,
    sale_price: 314,
    discount_rate: 30,
    is_free: false,
    source_url: 'https://www.spitfireaudio.com/bbc-symphony-orchestra-core',
    youtube_id: 'BBC Symphony Orchestra Core review'
  },
  {
    brand: 'XLN Audio',
    title: 'Addictive Drums 2: Custom Collection',
    category: 'Synths & Instruments',
    original_price: 196.9,
    sale_price: 98.45,
    discount_rate: 50,
    is_free: false,
    source_url: 'https://www.pluginboutique.com/product/1-Instruments/57-Complete-Collection/8236-Addictive-Drums-2-Custom-Collection',
    youtube_id: 'Addictive Drums 2 Custom Collection demo'
  },
  {
    brand: 'BABY Audio',
    title: 'Crystalline Algorithmic Reverb Plugin',
    category: 'Mixing & Mastering',
    original_price: 108.9,
    sale_price: 5.5,
    discount_rate: 95,
    is_free: false,
    source_url: 'https://www.pluginboutique.com/product/2-Effects/17-Reverb/8900-Crystalline',
    youtube_id: 'BABY Audio Crystalline reverb demo'
  },
  {
    brand: 'Solid State Logic',
    title: 'SSL Fusion Bundle',
    category: 'Mixing & Mastering',
    original_price: 544.5,
    sale_price: 54.99,
    discount_rate: 90,
    is_free: false,
    source_url: 'https://www.pluginboutique.com/product/81-Bundles/39-Effects-Bundles/14036-SSL-Fusion-Bundle',
    youtube_id: 'SSL Fusion Bundle demo'
  },
  {
    brand: 'Audentity Records',
    title: 'Future EDM for Serum 2 [Presets]',
    category: 'Sample Packs & Presets',
    original_price: 24.95,
    sale_price: 12.45,
    discount_rate: 50,
    is_free: false,
    youtube_id: 'Future EDM for Serum presets demo'
  }
];

// 검증된 상시 무료 플러그인 (개별 상품 경로)
const CURATED_FREE_PLUGINS = [
  {
    brand: 'Xfer Records',
    title: 'OTT (Multiband Upward/Downward Compressor)',
    category: 'Effects & FX',
    original_price: 0,
    sale_price: 0,
    discount_rate: 100,
    is_free: true,
    source_url: 'https://xferrecords.com/freeware',
    youtube_id: 'Xfer OTT plugin demo'
  },
  {
    brand: 'Tokyo Dawn Labs',
    title: 'TDR Nova (Parallel Dynamic Equalizer)',
    category: 'Mixing & Mastering',
    original_price: 0,
    sale_price: 0,
    discount_rate: 100,
    is_free: true,
    source_url: 'https://www.tokyodawn.net/tdr-nova/',
    youtube_id: 'TDR Nova dynamic EQ tutorial'
  },
  {
    brand: 'Tokyo Dawn Labs',
    title: 'TDR Kotelnikov (Wideband Mastering Compressor)',
    category: 'Mixing & Mastering',
    original_price: 0,
    sale_price: 0,
    discount_rate: 100,
    is_free: true,
    source_url: 'https://www.tokyodawn.net/tdr-kotelnikov/',
    youtube_id: 'TDR Kotelnikov mastering compressor'
  },
  {
    brand: 'Kilohearts',
    title: 'Kilohearts Essentials (30+ Essential FX Suite)',
    category: 'Effects & FX',
    original_price: 0,
    sale_price: 0,
    discount_rate: 100,
    is_free: true,
    source_url: 'https://kilohearts.com/products/kilohearts_essentials',
    youtube_id: 'Kilohearts Essentials free plugins'
  },
  {
    brand: 'Native Instruments',
    title: 'Komplete Start (Free Synths, Samples & Effects Bundle)',
    category: 'Synths & Instruments',
    original_price: 0,
    sale_price: 0,
    discount_rate: 100,
    is_free: true,
    source_url: 'https://www.native-instruments.com/en/products/komplete/bundles/komplete-start/',
    youtube_id: 'Native Instruments Komplete Start demo'
  },
  {
    brand: 'u-he',
    title: 'TyrellN6 (Virtual Analog Synthesizer)',
    category: 'Synths & Instruments',
    original_price: 0,
    sale_price: 0,
    discount_rate: 100,
    is_free: true,
    source_url: 'https://u-he.com/products/tyrelln6/',
    youtube_id: 'u-he TyrellN6 synth demo'
  },
  {
    brand: 'Voxengo',
    title: 'SPAN (Real-Time FFT Audio Spectrum Analyzer)',
    category: 'Mixing & Mastering',
    original_price: 0,
    sale_price: 0,
    discount_rate: 100,
    is_free: true,
    source_url: 'https://www.voxengo.com/product/span/',
    youtube_id: 'Voxengo SPAN mixing tutorial'
  },
  {
    brand: 'Youlean',
    title: 'Youlean Loudness Meter 2 (LUFS Metering Plugin)',
    category: 'Mixing & Mastering',
    original_price: 0,
    sale_price: 0,
    discount_rate: 100,
    is_free: true,
    source_url: 'https://youlean.co/youlean-loudness-meter/',
    youtube_id: 'Youlean Loudness Meter 2 tutorial'
  },
  {
    brand: 'Polyverse Music',
    title: 'Wider (Stereo Widening Effect Plugin)',
    category: 'Effects & FX',
    original_price: 0,
    sale_price: 0,
    discount_rate: 100,
    is_free: true,
    source_url: 'https://polyversemusic.com/products/wider/',
    youtube_id: 'Polyverse Wider stereo plugin demo'
  }
];

const RSS_FEEDS = [
  {
    name: 'Bedroom Producers Blog',
    urls: ['https://bedroomproducersblog.com/feed/'],
    requireExplicitDealSignal: true
  },
  {
    name: 'Rekkerd Deals',
    urls: ['https://rekkerd.org/feed/'],
    requireExplicitDealSignal: true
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
  /rekkerd\.org/i,
  /bedroomproducersblog\.com/i,
  /mailto:/i
];

const TRUSTED_STORE_RX = /(pluginboutique|adsrsounds|loopmasters|loopcloud|producerloops|blackoctopus-sound|ghosthack|echosoundworks|cymatics|productionmusiclive|audioplugindeals|jrrshop|audiodeluxe|sweetwater|thomann|waves\.com|native-instruments|arturia|izotope|soundtoys|fabfilter|eventideaudio|uaudio|oeksound|spitfireaudio|vsl|spectrasonics|gforce|amplesound|kilohearts|u-he|sonible|eventide|uvi|cableguys)/i;
const SPAM_NON_DEAL_RX = /\b(?:free\s+(?:pdf|ebook|guide|cheat\s*sheet|tutorial|course)|youtube\s+(?:video|channel|livestream)|cracked?|warez|keygen|torrent|pirate)\b/i;

function hasConditionalPriceContext(text) {
  const t = String(text || '').toLowerCase();
  return /\b(upgrade|crossgrade|loyalty|existing\s+users?|owners?\s+only|add-?on|trade-?in)\b/.test(t);
}

function isBlockedDomain(url) {
  const s = String(url || '').trim();
  if (!/^https?:\/\//i.test(s)) return true;
  return BLOCKED_DOMAINS.some(rx => rx.test(s)) || NON_STORE_DOMAINS.some(rx => rx.test(s));
}

function isDirectSingleProductUrl(rawUrl) {
  try {
    const u = new URL(String(rawUrl || '').trim());
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    const path = (u.pathname || '/').replace(/\/+$/, '');
    if (!path || path === '/') return false;
    const low = path.toLowerCase();
    if (/\/(tutorial|tutorials|blog|news|article|articles|category|categories|tag|tags|author|search|feed|rss|cart|checkout|account|login|privacy|terms|contact|about|free-downloads|free-download-vault|free_sample_packs)(\/|$)/.test(low)) {
      return false;
    }
    if (/^\/genres\/?$/.test(low)) return false;
    return true;
  } catch {
    return false;
  }
}

function stripHtml(html) {
  return String(html || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/ /gi, ' ')
    .replace(/&/gi, '&')
    .replace(/"/gi, '"')
    .replace(/'|'/gi, "'")
    .replace(/–|—/gi, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

function sanitizeXmlEntities(xml) {
  return String(xml || '')
    .replace(/&(?!amp;|lt;|gt;|quot;|apos;|#\d+;|#x[0-9a-fA-F]+;)/g, '&')
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '');
}

async function fetchWithTimeout(url, options = {}, timeoutMs = RSS_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function parseRssWithTimeout(feedUrl, timeoutMs = RSS_TIMEOUT_MS) {
  const res = await fetchWithTimeout(feedUrl, {
    method: 'GET',
    headers: {
      'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      'Accept': 'application/rss+xml, application/xml, text/xml, application/atom+xml, */*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.9'
    }
  }, timeoutMs);

  if (!res.ok) {
    throw new Error(`HTTP ${res.status} ${res.statusText}`);
  }

  const rawXml = await res.text();
  const cleanedXml = sanitizeXmlEntities(rawXml);

  try {
    const parsed = await parser.parseString(cleanedXml);
    if (parsed && Array.isArray(parsed.items) && parsed.items.length > 0) {
      return parsed;
    }
  } catch (_xmlErr) {}

  const itemMatches = Array.from(cleanedXml.matchAll(/<(?:item|entry)\b[^>]*>([\s\S]*?)<\/(?:item|entry)>/gi));
  const items = [];
  for (const m of itemMatches) {
    const block = m[1] || '';
    const pick = (tag) => {
      const hit = block.match(new RegExp('<' + tag + '\\b[^>]*>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?<\\/' + tag + '>', 'i'));
      return hit ? hit[1].trim() : '';
    };
    const title = pick('title');
    const hrefMatch = block.match(/<link[^>]*href=["']([^"']+)["']/i);
    const link = pick('link') || (hrefMatch ? hrefMatch[1].trim() : '') || pick('guid');
    const desc = pick('description') || pick('summary') || pick('content:encoded') || pick('content');
    if (title || link) {
      items.push({ title, link, content: desc, summary: desc });
    }
  }
  return { items };
}

function extractBestTargetUrl(item) {
  const rawHtml = `${item['content:encoded'] || ''} ${item.content || ''} ${item.summary || ''}`;
  const anchorRegex = /<a\b[^>]*href=["'](https?:\/\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  const candidates = [];
  let match;

  while ((match = anchorRegex.exec(rawHtml)) !== null) {
    const href = match[1].trim();
    const anchorText = stripHtml(match[2]).toLowerCase();
    if (isBlockedDomain(href) || !isDirectSingleProductUrl(href)) continue;
    if (/\.(jpg|jpeg|png|gif|webp|svg|mp3|wav|css|js)(\?|$)/i.test(href)) continue;

    let score = 1;
    if (TRUSTED_STORE_RX.test(href)) score += 20;
    if (/(get\s+deal|buy\s+now|shop\s+now|download|grab|deal|offer|store|plugin|here|product|official|website)/i.test(anchorText)) {
      score += 8;
    }
    candidates.push({ href, score });
  }

  if (candidates.length > 0) {
    candidates.sort((a, b) => b.score - a.score);
    return candidates[0].href;
  }

  const fallbackLink = String(item.link || '').trim();
  if (/^https?:\/\//i.test(fallbackLink) && !isBlockedDomain(fallbackLink) && isDirectSingleProductUrl(fallbackLink)) {
    return fallbackLink;
  }
  return null;
}

async function fetchProductOgImage(productUrl) {
  try {
    if (!productUrl || !/^https?:\/\//i.test(productUrl)) return null;
    const res = await fetchWithTimeout(productUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml'
      }
    }, 6000);
    if (!res.ok) return null;
    const html = (await res.text()).slice(0, 120000);
    const patterns = [
      /<meta[^>]+property=["']og:image(?::secure_url)?["'][^>]+content=["'](https?:\/\/[^"']+)["']/i,
      /<meta[^>]+content=["'](https?:\/\/[^"']+)["'][^>]+property=["']og:image(?::secure_url)?["']/i,
      /<meta[^>]+name=["']twitter:image["'][^>]+content=["'](https?:\/\/[^"']+)["']/i,
      /<meta[^>]+content=["'](https?:\/\/[^"']+)["'][^>]+name=["']twitter:image["']/i
    ];
    for (const rx of patterns) {
      const m = html.match(rx);
      if (m && m[1]) {
        const u = m[1].trim().replace(/&/g, '&');
        if (!/(favicon|avatar|badge|logo-icon|pixel|tracker|gravatar|emoji|1x1)/i.test(u)) {
          return u;
        }
      }
    }
    return null;
  } catch {
    return null;
  }
}

function extractImageUrl(item) {
  if (item.enclosure && typeof item.enclosure.url === 'string' && /^https?:\/\//i.test(item.enclosure.url)) {
    return item.enclosure.url.trim();
  }
  const rawBlob = `${item['content:encoded'] || ''} ${item.content || ''} ${item.summary || ''}`;
  const imgRegex = /<img[^>]+src=["'](https?:\/\/[^"']+)["']/gi;
  let m;
  while ((m = imgRegex.exec(rawBlob)) !== null) {
    const candidate = m[1].trim().replace(/&/g, '&');
    if (!/(favicon|avatar|badge|logo-icon|pixel|tracker|gravatar|emoji|1x1|spacer|doubleclick|facebook\.com\/tr)/i.test(candidate)) {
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

function isNoiseOrNonDeal(title, summary, requireExplicitDealSignal = false) {
  const t = String(title || '').toLowerCase();
  const s = String(summary || '').toLowerCase();
  if (/\b(tutorial|power\s+tips?|how\s+to|top\s+\d+|\d+\s+essential|stuck\s+in\s+a|arrangement|complete\s+overview|guide|interview|review|arrives\s+in|coming\s+soon|updates?\s+.*to\s+v?\d)\b/i.test(t)) {
    return true;
  }
  if (SPAM_NON_DEAL_RX.test(`${t} ${s}`)) return true;

  const hasDealSignal = /(\d{1,2}\s*%\s*(?:off|discount|save)|[$€£]\s*\d+(?:\.\d{1,2})?|\b(?:sale|deal|deals|discount|price\s+drop|bundle|sample\s*pack|preset|presets|drum\s*kit)\b)/i.test(`${t} ${s}`);
  const hasExplicitFree = /\b(100%\s*free|freebie|freeware|for\s+free|is\s+now\s+free|free\s+download)\b/i.test(t);

  if (!hasDealSignal && !hasExplicitFree) return true;
  if (requireExplicitDealSignal && !hasDealSignal && !hasExplicitFree) return true;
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
  if (ts <= Date.now()) return null;
  return new Date(ts).toISOString();
}

function inferSampleSubCategory(text) {
  const low = String(text || '').toLowerCase();
  if (/\b(preset|presets|serum|vital|wavetable|bank|banks)\b/.test(low)) return 'Presets';
  if (/\b(drum\s*kit|drum\s*kits|loop\s*pack|loops|one[-\s]?shots|808|percussion)\b/.test(low)) return 'Drum Kits / Loops';
  return 'Sample Packs';
}

function inferCategory(text) {
  const low = String(text || '').toLowerCase();
  if (/\b(sample\s*pack|preset|presets|serum|vital|drum\s*kit|loop\s*pack|loops|cymatics|loopmasters|loopcloud|producer\s*loops|sample\s*magic|ghosthack|unison)\b/.test(low)) {
    return 'Sample Packs & Presets';
  }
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
    'UJAM', 'MNTRA', 'Baby Audio', 'Celemony', 'SSL', 'sonible', 'XLN Audio', 'UVI',
    'Humble Bundle', 'Unison', 'Ghosthack', 'Black Octopus Sound', 'Sample Magic',
    'Production Music Live', 'Cymatics', 'Prime Loops', 'Producer Loops', 'Loopcloud', 'Loopmasters'
  ];
  for (const b of knownBrands) {
    const rx = new RegExp(`\\b${b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
    if (rx.test(title)) return b === 'UAD' ? 'Universal Audio' : b;
  }
  if (sourceUrl) {
    try {
      const host = new URL(sourceUrl).hostname.replace(/^www\./, '').split('.')[0];
      if (host && host.length >= 2 && !/bedroomproducersblog|audioplugindeals|rekkerd/i.test(host)) {
        return host.charAt(0).toUpperCase() + host.slice(1);
      }
    } catch {}
  }
  return /bedroom\s*producers|rekkerd/i.test(feedName) ? 'Official Store' : feedName;
}

function parsePricing(title, summary) {
  const titleStr = String(title || '');
  const summaryStr = String(summary || '');
  const combined = `${titleStr} ${summaryStr}`;
  const isCond = hasConditionalPriceContext(combined);
  const conditionalFree = isConditionalFreebie(titleStr, summaryStr);

  const isFree = !conditionalFree && !isCond && (
    /\b(100%\s*free|freebie|freeware|is\s+free(?:\s+for\s+a\s+limited\s+time)?|free\s+(?:plugin|synth|sample\s*pack|samples|preset|presets|soundset|drum\s*kit|loop\s*pack|loops|library|download)|for\s+free|is\s+now\s+free)\b/i.test(titleStr)
  );

  const offMatch = combined.match(/(?<!up\s+to\s+)\b(\d{1,2})\s*%\s*(?:off|discount|save)\b/i);
  let discountRate = offMatch ? Math.min(92, Math.max(0, parseInt(offMatch[1], 10))) : 0;

  // Amounts in a currency we have no rate for come back as 0 and are dropped here.
  const priceMatches = parseMoneyTokens(combined)
    .map(t => t.usd)
    .filter(n => Number.isFinite(n) && n > 0 && n <= 4000);

  if (isFree) {
    return {
      original_price: priceMatches.length > 0 ? Math.max(...priceMatches) : 0,
      sale_price: 0,
      discount_rate: 100,
      is_free: true
    };
  }

  let originalPrice = 0;
  let salePrice = 0;

  salePrice = findMoneyAfterKeyword(combined, 'now|sale|for|only|just|price');
  originalPrice = findMoneyAfterKeyword(combined, 'was|regular(?:\\s+price)?|list(?:\\s+price)?|msrp|instead\\s+of|normally|valued\\s+at');

  if (!salePrice && priceMatches.length >= 2) {
    const sorted = [...priceMatches].sort((a, b) => a - b);
    salePrice = isCond && sorted.length >= 3 ? sorted[1] : sorted[0];
    if (!originalPrice) originalPrice = sorted[sorted.length - 1];
  } else if (!salePrice && priceMatches.length === 1) {
    salePrice = priceMatches[0];
  }

  if (!originalPrice || originalPrice < salePrice) {
    if (discountRate > 0 && discountRate < 92 && salePrice > 0) {
      originalPrice = Math.round((salePrice / (1 - discountRate / 100)) * 100) / 100;
    } else {
      originalPrice = salePrice;
    }
  }

  if (originalPrice > salePrice && originalPrice > 0) {
    discountRate = Math.round(((originalPrice - salePrice) / originalPrice) * 100);
  }

  if (!salePrice || salePrice < MIN_PAID_SALE_PRICE) {
    return null;
  }
  if (discountRate > MAX_REASONABLE_DISCOUNT_RATE) return null;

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

function buildOrAppendPriceHistory(existingHistory, pricing, todayIsoDate) {
  const list = Array.isArray(existingHistory)
    ? existingHistory.filter(item => item && typeof item.date === 'string' && Number.isFinite(Number(item.price)))
    : [];

  const msrpVal = Number(pricing.original_price) > 0
    ? Number(pricing.original_price)
    : (pricing.is_free ? 0 : Math.max(Number(pricing.sale_price) || 0, 19));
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

// Reads the live store page with a plain fetch (no JavaScript).
// Prices come from the shared extractor: structured data only, never a guess.
// `pageState` says whether the page is there at all (see lib/page-status.js).
async function fetchLiveProductPageData(productUrl) {
  if (!productUrl || !/^https?:\/\//i.test(productUrl)) return null;
  const pageUrl = withStoreCurrencyHint(productUrl);
  try {
    const res = await fetchWithTimeout(pageUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml',
        'Accept-Language': 'en-US,en;q=0.9'
      }
    }, 7500);
    const html = res.ok ? (await res.text()).slice(0, 260000) : '';
    const pageState = classifyPage({ status: res.status, html, requestedUrl: pageUrl, finalUrl: res.url || pageUrl });
    if (pageState.kind !== PAGE_OK) {
      return { pageState, imageUrl: null, liveSalePrice: null, liveOrigPrice: null };
    }

    let imageUrl = null;
    const imgPatterns = [
      /<meta[^>]+property=["']og:image(?::secure_url)?["'][^>]+content=["'](https?:\/\/[^"']+)["']/i,
      /<meta[^>]+content=["'](https?:\/\/[^"']+)["'][^>]+property=["']og:image(?::secure_url)?["']/i,
      /<meta[^>]+name=["']twitter:image["'][^>]+content=["'](https?:\/\/[^"']+)["']/i
    ];
    for (const rx of imgPatterns) {
      const m = html.match(rx);
      if (m && m[1] && !/(favicon|avatar|badge|logo-icon|pixel|tracker|gravatar|emoji|1x1)/i.test(m[1])) {
        imageUrl = m[1].trim().replace(/&amp;/g, '&');
        break;
      }
    }

    const prices = extractPricesFromStaticHtml(html);
    return {
      pageState,
      imageUrl,
      liveSalePrice: prices ? prices.sale_price : null,
      liveOrigPrice: prices ? prices.original_price : null
    };
  } catch (e) {
    const error = e && e.name === 'AbortError' ? 'timeout' : String((e && e.message) || e);
    return { pageState: classifyPage({ error }), imageUrl: null, liveSalePrice: null, liveOrigPrice: null };
  }
}

async function expireStaleDealsInDb(nowIso) {
  const query = new URLSearchParams({
    is_active: 'eq.true',
    is_free: 'eq.false',
    expires_at: `lt.${nowIso}`
  });
  await fetchWithTimeout(`${SUPABASE_URL}/rest/v1/deals?${query.toString()}`, {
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

async function cleanupAndRevalidateExistingDeals(nowIso, todayIsoDate) {
  const query = new URLSearchParams({
    select: 'id,title,brand,category,original_price,sale_price,discount_rate,is_free,source_url,affiliate_url,image_url,price_history,is_active',
    is_active: 'eq.true',
    limit: '500'
  });
  const res = await fetchWithTimeout(`${SUPABASE_URL}/rest/v1/deals?${query.toString()}`, {
    headers: {
      apikey: SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`
    }
  });
  if (!res.ok) return;
  const rows = await res.json();
  if (!Array.isArray(rows)) return;

  for (const row of rows) {
    const targetUrl = String(row.affiliate_url || row.source_url || '').trim();
    const badTitle = /\b(tutorial|power\s+tips?|how\s+to|top\s+\d+|\d+\s+essential|stuck\s+in\s+a|arrangement|complete\s+overview|guide)\b/i.test(String(row.title || ''));
    if (badTitle || !isDirectSingleProductUrl(targetUrl)) {
      await fetchWithTimeout(`${SUPABASE_URL}/rest/v1/deals?id=eq.${encodeURIComponent(row.id)}`, {
        method: 'DELETE',
        headers: {
          apikey: SUPABASE_SERVICE_ROLE_KEY,
          Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`
        }
      });
      console.log('Deleted invalid/root row:', row.title, targetUrl);
      continue;
    }

    if (!row.is_free) {
      const liveData = await fetchLiveProductPageData(targetUrl);
      if (liveData && Number.isFinite(liveData.liveSalePrice) && liveData.liveSalePrice > 0) {
        const nextSale = liveData.liveSalePrice;
        const nextOrig = (Number.isFinite(liveData.liveOrigPrice) && liveData.liveOrigPrice > nextSale)
          ? liveData.liveOrigPrice
          : Math.max(Number(row.original_price) || 0, nextSale);
        const nextRate = nextOrig > nextSale ? Math.round(((nextOrig - nextSale) / nextOrig) * 100) : (Number(row.discount_rate) || 0);
        const nextHistory = buildOrAppendPriceHistory(row.price_history, { original_price: nextOrig, sale_price: nextSale, is_free: false }, todayIsoDate);
        const patchBody = {
          sale_price: nextSale,
          original_price: nextOrig,
          discount_rate: nextRate,
          price_history: nextHistory,
          updated_at: nowIso
        };
        if (!row.image_url && liveData.imageUrl) patchBody.image_url = liveData.imageUrl;

        await fetchWithTimeout(`${SUPABASE_URL}/rest/v1/deals?id=eq.${encodeURIComponent(row.id)}`, {
          method: 'PATCH',
          headers: {
            apikey: SUPABASE_SERVICE_ROLE_KEY,
            Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
            'Content-Type': 'application/json',
            Prefer: 'return=minimal'
          },
          body: JSON.stringify(patchBody)
        });
      }
    }
  }
}

async function getExistingDealBySourceUrl(sourceUrl) {
  const query = new URLSearchParams({
    select: 'id,price_history,affiliate_url,youtube_id,image_url',
    source_url: `eq.${sourceUrl}`,
    limit: '1'
  });
  const res = await fetchWithTimeout(`${SUPABASE_URL}/rest/v1/deals?${query.toString()}`, {
    headers: {
      apikey: SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`
    }
  });
  if (!res.ok) return null;
  const rows = await res.json();
  return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
}

function isTrustedDealPayload(payload) {
  if (!payload) return false;
  const title = String(payload.title || '').trim();
  const brand = String(payload.brand || '').trim();
  if (!title || title.length < 2 || !brand) return false;
  if (!isDirectSingleProductUrl(payload.source_url)) return false;

  if (payload.is_free) {
    payload.original_price = 0;
    payload.sale_price = 0;
    payload.discount_rate = 100;
  } else {
    const orig = Number(payload.original_price);
    const sale = Number(payload.sale_price);
    if (!Number.isFinite(orig) || !Number.isFinite(sale) || orig <= 0 || sale < 0 || sale > orig) return false;
  }
  return true;
}

// pricesVerified: the prices were read from the rendered store page (Playwright).
// Those are what the shopper sees, so a plain-fetch read must not replace them.
async function saveDealRow(existingId, payload, { pricesVerified = false } = {}) {
  if (!payload.image_url && payload.source_url) {
    payload.image_url = await fetchProductOgImage(payload.source_url);
  }
  if (payload.source_url && !pricesVerified) {
    const liveData = await fetchLiveProductPageData(payload.source_url);
    if (liveData && liveData.pageState.kind === PAGE_NOT_FOUND) {
      console.log(`[SKIP 404] "${payload.title}" (${payload.source_url}) - ${liveData.pageState.reason}`);
      return null;
    }
    if (liveData && liveData.pageState.kind === PAGE_OK && !payload.is_free && !Number.isFinite(liveData.liveSalePrice)) {
      // Kept with the feed's price; the audit step retries with a browser and deactivates it if that fails too.
      console.log(`[PRICE PARSE FAILED] "${payload.title}" | store page has no readable price, using feed price | ${payload.source_url}`);
    }
    if (liveData) {
      if (!payload.image_url && liveData.imageUrl) payload.image_url = liveData.imageUrl;
      if (!payload.is_free && Number.isFinite(liveData.liveSalePrice) && liveData.liveSalePrice > 0) {
        payload.sale_price = liveData.liveSalePrice;
        if (Number.isFinite(liveData.liveOrigPrice) && liveData.liveOrigPrice > liveData.liveSalePrice) {
          payload.original_price = liveData.liveOrigPrice;
        } else if (Number(payload.original_price) <= liveData.liveSalePrice && Number(payload.discount_rate) > 0 && Number(payload.discount_rate) < 95) {
          payload.original_price = Math.round((liveData.liveSalePrice / (1 - Number(payload.discount_rate) / 100)) * 100) / 100;
        }
        if (Number(payload.original_price) > payload.sale_price) {
          payload.discount_rate = Math.round(((payload.original_price - payload.sale_price) / payload.original_price) * 100);
        }
        payload.price_history = buildOrAppendPriceHistory([], payload, String(payload.updated_at || new Date().toISOString()).slice(0, 10));
      }
    }
  }

  // Prices may have changed above: check them again with the same rules as a new candidate.
  if (!isStrictNewDealCandidate(payload)) return null;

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
  return true;
}

async function launchSyncBrowser() {
  try {
    const pw = await import("playwright");
    return await pw.chromium.launch({ headless: true });
  } catch {
    return null;
  }
}

async function discoverStoreLinksWithPlaywright(browser) {
  if (!browser) return [];
  const targets = [
    { url: "https://www.pluginboutique.com/deals", feedName: "Plugin Boutique", rx: /^https?:\/\/(?:www\.)?pluginboutique\.com\/product\/[^#?]+/i, max: 60 },
    { url: "https://www.waves.com/specials", feedName: "Waves", rx: /^https?:\/\/(?:www\.)?waves\.com\/plugins\/[^#?]+/i, max: 60 },
    { url: "https://audioplugindeals.com/", feedName: "Audio Plugin Deals", rx: /^https?:\/\/(?:www\.)?audioplugindeals\.com\/product\/[^#?]+/i, max: 40 }
  ];

  const found = [];
  const seen = new Set();

  for (const t of targets) {
    let page = null;
    try {
      page = await browser.newPage({
        userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
      });
      await page.goto(t.url, { waitUntil: "networkidle", timeout: 25000 }).catch(() => {});
      await page.waitForTimeout(2000);

      const anchors = await page.evaluate(() => {
        return Array.from(document.querySelectorAll("a[href]")).map(a => ({
          href: a.href || "",
          text: (a.innerText || a.textContent || "").replace(/\s+/g, " ").trim()
        }));
      });

      let count = 0;
      for (const a of anchors) {
        const cleanHref = String(a.href || "").split("#")[0].split("?")[0].replace(/\/+$/, "");
        if (!cleanHref || seen.has(cleanHref)) continue;
        if (!t.rx.test(cleanHref)) continue;
        if (!isDirectSingleProductUrl(cleanHref)) continue;
        seen.add(cleanHref);

        const slugTitle = cleanHref
          .split("/")
          .filter(Boolean)
          .pop()
          .replace(/^\d+-/, "")
          .replace(/[-_]+/g, " ")
          .replace(/\b\w/g, ch => ch.toUpperCase())
          .trim();

        const label = a.text && a.text.length >= 4 && a.text.length <= 90 && !/^(buy|add|view|more|details|save|\$|€|£)/i.test(a.text)
          ? a.text
          : slugTitle;

        const title = cleanTitle(label);
        if (!title || title.length < 3) continue;

        found.push({
          title,
          summary: a.text || title,
          link: cleanHref,
          feedName: t.feedName
        });
        count++;
        if (count >= t.max) break;
      }
      console.log(`[DISCOVER] ${t.feedName}: found ${count} product links`);
    } catch (e) {
      console.warn(`[DISCOVER] ${t.feedName} failed:`, e && e.message ? e.message : e);
    } finally {
      if (page) await page.close().catch(() => {});
    }
  }
  return found;
}


// Renders a store page and reads its prices.
// Returns { state: classifyPage(...), verified } where `verified` is null unless prices were read.
async function verifyProductPageWithPlaywright(browser, productUrl) {
  if (!browser) return { state: { kind: "error", reason: "browser unavailable" }, verified: null };
  const pageUrl = withStoreCurrencyHint(productUrl);
  let page = null;
  try {
    page = await browser.newPage({
      userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
    });
    let response = null;
    let gotoError = null;
    try {
      response = await page.goto(pageUrl, { waitUntil: "networkidle", timeout: 22000 });
    } catch (e) {
      // networkidle often times out on pages that did load; classifyPage decides from what is there.
      gotoError = String((e && e.message) || e).split("\n")[0];
    }
    await page.waitForTimeout(1500);
    const html = await page.content();
    const state = classifyPage({
      status: response ? response.status() : undefined,
      html,
      title: await page.title().catch(() => undefined),
      requestedUrl: pageUrl,
      finalUrl: page.url(),
      error: gotoError
    });
    if (state.kind !== PAGE_OK) return { state, verified: null };

    const verified = await extractPricesFromRenderedPage(page, productUrl, { html });
    if (!verified) return { state, verified: null };
    return { state, verified: { ...verified, pageTitle: cleanTitle(verified.pageTitle || "") } };
  } catch (e) {
    return { state: { kind: "error", reason: `browser: ${String((e && e.message) || e).split("\n")[0]}` }, verified: null };
  } finally {
    if (page) await page.close().catch(() => {});
  }
}

function isStrictNewDealCandidate(payload) {
  if (!isStandardDealCandidate(payload && payload.title, payload && payload.brand, payload && payload.source_url)) return false;
  if (!isTrustedDealPayload(payload)) return false;
  const hay = `${payload.title || ""} ${payload.source_url || ""}`;
  if (SPAM_NON_DEAL_RX.test(hay)) return false;
  if (/\b(tutorial|power\s+tips?|how\s+to|top\s+\d+|\d+\s+essential|complete\s+overview|guide|review|roundup)\b/i.test(payload.title || "")) {
    return false;
  }
  if (payload.is_free) return true;

  const sale = Number(payload.sale_price);
  const orig = Number(payload.original_price);
  const rate = Number(payload.discount_rate);
  if (!Number.isFinite(sale) || !Number.isFinite(orig)) return false;
  if (sale < MIN_PAID_SALE_PRICE) return false;
  if (orig <= sale || orig > sale * 35) return false;
  if (rate < 5 || rate > MAX_REASONABLE_DISCOUNT_RATE) return false;
  if (!TRUSTED_STORE_RX.test(payload.source_url)) return false;
  return true;
}


/* === PLUGAZIT STANDARD CURATION & PRICE INTEGRITY GUARD === */
const STANDARD_BRANDS = ["FabFilter","Universal Audio","UAD","Soundtoys","Waves","Plugin Alliance","iZotope","Valhalla DSP","Valhalla","Softube","Solid State Logic","SSL","Sonnox","Eventide","Lexicon","Slate Digital","McDSP","Brainworx","Lindell Audio","Shadow Hills","Elysia","SPL","Black Box Analog Design","Pulsar Audio","Oeksound","Baby Audio","Cableguys","Kilohearts","Minimal Audio","Devious Machines","Arturia","u-he","Xfer Records","Xfer","Spectrasonics","Moog","Native Instruments","Cherry Audio","Korg","Roland","Waldorf","GForce Software","GForce","Tracktion","Modalics","Audiomodern","Neural DSP","IK Multimedia","AmpliTube","TONEX","TONE3000","Toontrack","Superior Drummer","EZdrummer","XLN Audio","Addictive Drums","Addictive Keys","GetGood Drums","GGD","Positive Grid","Overloud","Bogren Digital","Submission Audio","Spitfire Audio","Spitfire","EastWest","Cinesamples","Vienna Symphonic Library","VSL","Orchestral Tools","Heavyocity","Output","Audio Imperia","8Dio","ProjectSAM","Keepforest"];
const CORE_STORES = ["pluginboutique.com","audiodeluxe.com","jrrshop.com","sweetwater.com","waves.com"];
const NON_STANDARD_NOISE_RX = /\b(?:sample\s*pack|loops?|construction\s*kit|preset\s*pack|soundbank|midi\s*pack|one[-\s]*shots?|drum\s*kit\s*pack|vocal\s*pack)\b/i;

function isStandardDealCandidate(title, brand, url) {
  const u = String(url || "").toLowerCase();
  if (/adsrsounds\.com/i.test(u)) return false;
  if (NON_STANDARD_NOISE_RX.test(title || "")) return false;
  const hay = [title || "", brand || "", u].join(" ").toLowerCase();
  const matchedBrand = STANDARD_BRANDS.some(b => hay.includes(b.toLowerCase()));
  const matchedStore = CORE_STORES.some(s => u.includes(s));
  return matchedBrand || matchedStore;
}

function extractPricesFromHtmlAndText(html, plainText) {
  const prices = { sale_price: null, original_price: null };
  const text = String(plainText || "");
  const ldMatches = Array.from(String(html || "").matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi));
  for (const m of ldMatches) {
    try {
      const parsed = JSON.parse(m[1]);
      const walk = node => {
        if (!node || typeof node !== "object") return;
        if (Array.isArray(node)) return node.forEach(walk);
        if (node.offers) walk(node.offers);
        const lowOrPrice = Number(node.lowPrice ?? node.price);
        const high = Number(node.highPrice ?? node.priceSpecification?.price);
        if (Number.isFinite(lowOrPrice) && lowOrPrice > 0 && prices.sale_price === null) prices.sale_price = lowOrPrice;
        if (Number.isFinite(high) && high > 0 && (prices.original_price === null || high > prices.original_price)) prices.original_price = high;
        Object.values(node).forEach(walk);
      };
      walk(parsed);
    } catch {}
  }
  const origPatterns = [
    /\b(?:was|regular(?:\s+price)?|msrp|list(?:\s+price)?)\s*:?\s*[$€£]\s*([0-9]+(?:,[0-9]{3})*(?:\.[0-9]{1,2})?)/i,
    /[$€£]\s*([0-9]+(?:,[0-9]{3})*(?:\.[0-9]{1,2})?)\s*(?:\(\s*reg\.?\s*\)|was\b)/i
  ];
  for (const rx of origPatterns) {
    const match = text.match(rx);
    if (match && match[1]) {
      const val = parseFloat(match[1].replace(/,/g, ""));
      if (Number.isFinite(val) && val > 0) { prices.original_price = val; break; }
    }
  }
  if (prices.sale_price === null) {
    const saleMatch = text.match(/(?:now|sale(?:\s+price)?|deal|only)?\s*[$€£]\s*([0-9]+(?:,[0-9]{3})*(?:\.[0-9]{1,2})?)/i);
    if (saleMatch && saleMatch[1]) {
      const val = parseFloat(saleMatch[1].replace(/,/g, ""));
      if (Number.isFinite(val) && val >= 0) prices.sale_price = val;
    }
  }
  if (prices.sale_price !== null && prices.original_price !== null && prices.original_price <= prices.sale_price) {
    prices.original_price = null;
  }
  const discount_rate = (prices.sale_price !== null && prices.original_price && prices.original_price > prices.sale_price)
    ? Math.round(((prices.original_price - prices.sale_price) / prices.original_price) * 100)
    : 0;
  return { ...prices, discount_rate };
}

async function syncDeals() {
  const now = new Date();
  const nowIso = now.toISOString();
  const todayIsoDate = nowIso.slice(0, 10);
  const expiresAt = new Date(now.getTime() + DEFAULT_DEAL_TTL_DAYS * 24 * 60 * 60 * 1000).toISOString();

  await expireStaleDealsInDb(nowIso);

  const candidates = [];
  for (const feed of RSS_FEEDS) {
    const feedUrls = Array.isArray(feed.urls) ? feed.urls : (feed.url ? [feed.url] : []);
    for (const fUrl of feedUrls) {
      try {
        const items = await parseRssWithTimeout(fUrl, RSS_TIMEOUT_MS);
        const safeItems = Array.isArray(items) ? items : (items && Array.isArray(items.items) ? items.items : []);
        for (const item of safeItems) {
          const targetUrl = extractBestTargetUrl(item);
          const title = cleanTitle(item.title || "");
          const summary = stripHtml(item["content:encoded"] || item.content || item.summary || item.description || "");
          if (!title || !targetUrl) continue;
          candidates.push({ title, summary, link: targetUrl, feedName: feed.name });
        }
      } catch (err) {
        console.warn("Feed skipped:", feed.name, err && err.message ? err.message : err);
      }
    }
  }

  const browser = await launchSyncBrowser();
  let added = 0;
  let skipped = 0;

  try {
    const storeDiscovered = await discoverStoreLinksWithPlaywright(browser);
    candidates.push(...storeDiscovered);

    for (const cand of candidates) {
      const targetUrl = String(cand.link || "").trim();
      if (!targetUrl || isBlockedDomain(targetUrl) || !isDirectSingleProductUrl(targetUrl)) {
        skipped++;
        continue;
      }

      const existing = await getExistingDealBySourceUrl(targetUrl);
      if (existing) {
        skipped++;
        continue;
      }

      let pricing = null;
      let pricesVerified = false;
      let finalTitle = cand.title;
      let finalImage = null;

      if (/pluginboutique\.com|waves\.com|arturia\.com|spitfireaudio\.com/i.test(targetUrl)) {
        const { state, verified } = await verifyProductPageWithPlaywright(browser, targetUrl);
        if (!verified) {
          const label = state.kind === PAGE_NOT_FOUND ? "SKIP 404" : state.kind === PAGE_OK ? "PRICE PARSE FAILED" : "SKIP UNREADABLE";
          console.log(`[${label}] "${cand.title}" (${targetUrl}) - ${state.reason}`);
          skipped++;
          continue;
        }
        pricing = {
          original_price: verified.original_price,
          sale_price: verified.sale_price,
          discount_rate: verified.discount_rate,
          is_free: false
        };
        pricesVerified = true;
        if (verified.pageTitle && verified.pageTitle.length >= 3) {
          finalTitle = verified.pageTitle;
        }
        if (verified.imageUrl) {
          finalImage = verified.imageUrl;
        }
      } else {
        pricing = parsePricing(cand.title, cand.summary);
        if (!pricing || (!pricing.is_free && pricing.original_price <= pricing.sale_price)) {
          skipped++;
          continue;
        }
      }

      const brand = inferBrand(finalTitle, targetUrl, cand.feedName);
      const category = inferCategory(`${finalTitle} ${cand.summary} ${brand}`);
      const payload = {
        brand,
        title: finalTitle,
        category,
        original_price: pricing.original_price,
        sale_price: pricing.sale_price,
        discount_rate: pricing.discount_rate,
        is_free: pricing.is_free,
        is_active: true,
        source_url: targetUrl,
        affiliate_url: targetUrl,
        expires_at: expiresAt,
        price_history: buildOrAppendPriceHistory([], pricing, todayIsoDate),
        updated_at: nowIso,
        ...(finalImage ? { image_url: finalImage } : {})
      };

      if (!isStrictNewDealCandidate(payload)) {
        skipped++;
        continue;
      }

      try {
        const saved = await saveDealRow(null, payload, { pricesVerified });
        if (saved) {
          added++;
          console.log(`[ADDED] "${payload.title}" (${payload.brand}) | $${payload.sale_price} / $${payload.original_price} (-${payload.discount_rate}%)`);
        } else {
          skipped++;
        }
      } catch {
        skipped++;
      }
    }
  } finally {
    if (browser) await browser.close().catch(() => {});
  }

  console.log(`Sync complete. Added: ${added}, Skipped: ${skipped}`);
}

syncDeals()
  .then(() => process.exit(0))
  .catch(err => {
    console.error("Fatal error in sync-deals:", err);
    process.exit(1);
  });
