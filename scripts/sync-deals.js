import Parser from 'rss-parser';
import {
  convertToUsd as convertToUsdAmount,
  discountRate as computeDiscountRate,
  extractPricesFromRenderedPage,
  extractPricesFromStaticHtml,
  withStoreCurrencyHint,
  MIN_PAID_SALE_PRICE,
  MAX_REASONABLE_DISCOUNT_RATE
} from './lib/price-extract.js';
import { discoverBrandStoreCandidates, hintMismatch, RENDER_VERIFIED_HOST_RX, STATIC_VERIFIED_HOST_RX, DEFAULT_MAX_PER_SOURCE } from './lib/brand-sources.js';
import { classifyDeal, pickProductImage, isTrustedProductImage } from './lib/taxonomy.js';
import { CURATED_FREEBIES, validateFreebie, dedupeFreebies, checkFreebiePage, freebieToDealRow, pickAutoFreebiesForRun, isCuratedFreebieUrl } from './lib/freebies.js';
import { createDiversityGate } from './lib/order.js';
import { checkStoreLink, classifyLanding } from './lib/store-link.js';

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

// Curated freebies live in lib/freebies.js (rules, list, dedupe).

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
  // valhalladsp.com: no sales, but its free plugins are curated (lib/freebies.js).
  /cherryaudio\.com/i,
  /babyaud\.io/i,
  // Not a recognised store; never listed (see BLOCKED_FREEBIE_DOMAINS in lib/freebies.js).
  /airwindows\.com/i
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

const TRUSTED_STORE_RX = /(pluginboutique|adsrsounds|loopmasters|loopcloud|producerloops|blackoctopus-sound|ghosthack|echosoundworks|cymatics|productionmusiclive|audioplugindeals|jrrshop|audiodeluxe|sweetwater|thomann|waves\.com|native-instruments|arturia|izotope|soundtoys|fabfilter|eventideaudio|uaudio|oeksound|spitfireaudio|vsl|spectrasonics|gforce|amplesound|kilohearts|u-he|sonible|eventide|uvi|cableguys|plugin-alliance|acustica-audio|neuraldsp|valhalladsp|heavyocity|8dio|toontrack|ikmultimedia)/i;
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

// Supabase REST calls. One slow answer (a 10 s timeout) used to abort the whole sync, so reads and
// idempotent writes (GET / PATCH / DELETE) are tried up to 3 times on a timeout, network error, 429 or 5xx.
// A POST (insert) is sent once: if it timed out after the row was written, a retry would list it twice.
const SUPABASE_TIMEOUT_MS = 20000;
const SUPABASE_RETRY_DELAYS_MS = [2000, 5000];

async function supabaseFetch(url, options = {}) {
  const method = String(options.method || 'GET').toUpperCase();
  const attempts = method === 'POST' ? 1 : SUPABASE_RETRY_DELAYS_MS.length + 1;
  let lastErr = null;
  for (let i = 0; i < attempts; i++) {
    if (i > 0) await new Promise(r => setTimeout(r, SUPABASE_RETRY_DELAYS_MS[i - 1]));
    try {
      const res = await fetchWithTimeout(url, options, SUPABASE_TIMEOUT_MS);
      if ((res.status === 429 || res.status >= 500) && i < attempts - 1) {
        lastErr = new Error(`Supabase ${method} ${res.status}`);
        continue;
      }
      return res;
    } catch (err) {
      lastErr = err;
    }
  }
  throw new Error(`Supabase ${method} failed after ${attempts} tries: ${lastErr && lastErr.message ? lastErr.message : lastErr}`);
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

// og:image / twitter:image of a page -> the first real product image (no video thumbnails,
// no site-wide share banners or logos; deal-taxonomy.js pickProductImage).
function pickImageFromHtml(html) {
  const found = [];
  const rx = /<meta\b[^>]*>/gi;
  let m;
  while ((m = rx.exec(String(html || ''))) !== null) {
    const tag = m[0];
    if (!/(?:property|name)=["'](?:og:image(?::secure_url)?|twitter:image)["']/i.test(tag)) continue;
    const c = tag.match(/content=["'](https?:\/\/[^"']+)["']/i);
    if (c && !/(favicon|avatar|badge|logo-icon|pixel|tracker|gravatar|emoji|1x1)/i.test(c[1])) found.push(c[1]);
  }
  return pickProductImage(found);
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
    return pickImageFromHtml(html);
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
    'Production Music Live', 'Cymatics', 'Prime Loops', 'Producer Loops', 'Loopcloud', 'Loopmasters',
    'Acustica Audio', 'Valhalla DSP', 'Neural DSP', 'TONE3000', 'Scaler Music', 'EVAbeat', 'Toontrack'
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

  const priceMatches = Array.from(combined.matchAll(/([$€£])\s*(\d+(?:,\d{3})*(?:\.\d{1,2})?)/g))
    .map(m => convertToUsdAmount(parseFloat(String(m[2]).replace(/,/g, '')), m[1]))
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

  const explicitSaleMatch = combined.match(/\b(?:now|sale|for|only|just|price)\s*:?\s*([$€£])\s*(\d+(?:,\d{3})*(?:\.\d{1,2})?)/i);
  const explicitOrigMatch = combined.match(/\b(?:was|regular(?:\s+price)?|list(?:\s+price)?|msrp|instead\s+of|normally|valued\s+at)\s*:?\s*([$€£])\s*(\d+(?:,\d{3})*(?:\.\d{1,2})?)/i);

  if (explicitSaleMatch) {
    salePrice = convertToUsdAmount(parseFloat(explicitSaleMatch[2].replace(/,/g, '')), explicitSaleMatch[1]);
  }
  if (explicitOrigMatch) {
    originalPrice = convertToUsdAmount(parseFloat(explicitOrigMatch[2].replace(/,/g, '')), explicitOrigMatch[1]);
  }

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
    discountRate = computeDiscountRate(originalPrice, salePrice);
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
async function fetchLiveProductPageData(productUrl) {
  try {
    if (!productUrl || !/^https?:\/\//i.test(productUrl)) return null;
    const res = await fetchWithTimeout(withStoreCurrencyHint(productUrl), {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml',
        'Accept-Language': 'en-US,en;q=0.9'
      }
    }, 7500);
    if (!res.ok) return null;
    const html = (await res.text()).slice(0, 260000);

    const imageUrl = pickImageFromHtml(html);

    const prices = extractPricesFromStaticHtml(html);
    return {
      imageUrl,
      liveSalePrice: prices ? prices.sale_price : null,
      liveOrigPrice: prices ? prices.original_price : null
    };
  } catch {
    return null;
  }
}

// Active rows (brand, title, is_free) for the diversity gate. On failure the gate starts empty, which
// only loosens the caps for this run.
async function fetchActiveRowsForGate() {
  try {
    const res = await supabaseFetch(`${SUPABASE_URL}/rest/v1/deals?select=brand,title,is_free,category&is_active=eq.true&limit=2000`, {
      headers: { apikey: SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}` }
    });
    if (!res.ok) return [];
    const rows = await res.json();
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}

async function expireStaleDealsInDb(nowIso) {
  const query = new URLSearchParams({
    // Limited-time freebies expire too; permanent ones have no end date (null never matches lt.).
    is_active: 'eq.true',
    expires_at: `lt.${nowIso}`
  });
  await supabaseFetch(`${SUPABASE_URL}/rest/v1/deals?${query.toString()}`, {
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
  const res = await supabaseFetch(`${SUPABASE_URL}/rest/v1/deals?${query.toString()}`, {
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
      await supabaseFetch(`${SUPABASE_URL}/rest/v1/deals?id=eq.${encodeURIComponent(row.id)}`, {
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
        const nextRate = nextOrig > nextSale ? computeDiscountRate(nextOrig, nextSale) : (Number(row.discount_rate) || 0);
        const nextHistory = buildOrAppendPriceHistory(row.price_history, { original_price: nextOrig, sale_price: nextSale, is_free: false }, todayIsoDate);
        const patchBody = {
          sale_price: nextSale,
          original_price: nextOrig,
          discount_rate: nextRate,
          price_history: nextHistory,
          updated_at: nowIso
        };
        if (!row.image_url && liveData.imageUrl) patchBody.image_url = liveData.imageUrl;

        await supabaseFetch(`${SUPABASE_URL}/rest/v1/deals?id=eq.${encodeURIComponent(row.id)}`, {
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
  const res = await supabaseFetch(`${SUPABASE_URL}/rest/v1/deals?${query.toString()}`, {
    headers: {
      apikey: SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`
    }
  });
  // An error answer is not "not listed yet": treating it so could insert the same deal twice.
  if (!res.ok) throw new Error(`deal lookup failed (${res.status})`);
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
  // Never store a video thumbnail or a site banner/logo as the product image.
  if (payload.image_url && !isTrustedProductImage(payload.image_url)) delete payload.image_url;
  if (!payload.image_url && payload.source_url) {
    payload.image_url = await fetchProductOgImage(payload.source_url);
  }
  if (payload.source_url && !pricesVerified) {
    const liveData = await fetchLiveProductPageData(payload.source_url);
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
          payload.discount_rate = computeDiscountRate(payload.original_price, payload.sale_price);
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

  const res = await supabaseFetch(endpoint, {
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


// Plain-HTML price check for STATIC_VERIFIED_HOST_RX stores (price-extract.js reads their price block).
async function verifyProductPageStatic(productUrl) {
  try {
    const res = await fetchWithTimeout(productUrl, {
      headers: { "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36" }
    }, 25000);
    if (!res || !res.ok) return null;
    if (res.redirected && classifyLanding(productUrl, res.url, res.status).ok === false) return null;
    const html = await res.text();
    const prices = extractPricesFromStaticHtml(html);
    if (!prices) return null;
    const meta = name => {
      const m = html.match(new RegExp(`<meta[^>]+property=["']${name}["'][^>]+content=["']([^"']+)["']`, "i"))
        || html.match(new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+property=["']${name}["']`, "i"));
      return m ? m[1] : "";
    };
    return { ...prices, imageUrl: meta("og:image"), pageDescription: meta("og:description") };
  } catch {
    return null;
  }
}

async function verifyProductPageWithPlaywright(browser, productUrl) {
  if (!browser) return null;
  let page = null;
  try {
    page = await browser.newPage({
      userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
    });
    await page.goto(withStoreCurrencyHint(productUrl), { waitUntil: "networkidle", timeout: 22000 }).catch(() => {});
    await page.waitForTimeout(1500);
    if (classifyLanding(productUrl, page.url(), 200).ok === false) return null;

    const verified = await extractPricesFromRenderedPage(page, productUrl);
    if (!verified) return null;
    return { ...verified, pageTitle: cleanTitle(verified.pageTitle || "") };
  } catch {
    return null;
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
const STANDARD_BRANDS = ["FabFilter","Universal Audio","UAD","Soundtoys","Waves","Plugin Alliance","iZotope","Valhalla DSP","Valhalla","Softube","Solid State Logic","SSL","Sonnox","Eventide","Lexicon","Slate Digital","McDSP","Brainworx","Lindell Audio","Shadow Hills","Elysia","SPL","Black Box Analog Design","Pulsar Audio","Oeksound","Baby Audio","Cableguys","Kilohearts","Minimal Audio","Devious Machines","Arturia","u-he","Xfer Records","Xfer","Spectrasonics","Moog","Native Instruments","Cherry Audio","Korg","Roland","Waldorf","GForce Software","GForce","Tracktion","Modalics","Audiomodern","Neural DSP","IK Multimedia","AmpliTube","TONEX","TONE3000","Toontrack","Superior Drummer","EZdrummer","XLN Audio","Addictive Drums","Addictive Keys","GetGood Drums","GGD","Positive Grid","Overloud","Bogren Digital","Submission Audio","Spitfire Audio","Spitfire","EastWest","Cinesamples","Vienna Symphonic Library","VSL","Orchestral Tools","Heavyocity","Output","Audio Imperia","8Dio","ProjectSAM","Keepforest","Strezov Sampling","Sonokinetic","Sample Logic","Audiobro","Soundiron","Sonuscore","Soniccouture","Impact Soundworks","Acustica Audio","Acustica","Neve","AMS Neve"];
const CORE_STORES = ["pluginboutique.com","audiodeluxe.com","jrrshop.com","sweetwater.com","waves.com","uaudio.com","plugin-alliance.com","izotope.com","soundtoys.com","acustica-audio.com","spitfireaudio.com","heavyocity.com","8dio.com","native-instruments.com"];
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

// Curated freebies (lib/freebies.js): insert the ones that pass the rules, are not listed yet and whose
// page answers and says "free". Listed freebies whose page is gone (404/410) are deactivated, not deleted.
// autoFreebies: free products found in maker store feeds (brand-sources.js). They pass the same rules
// and page check as the curated list, a few per run (rotating), and the diversity gate's free cap.
async function syncCuratedFreebies(browser, nowIso, todayIsoDate, autoFreebies = [], gate = null) {
  if (!browser) return;
  const res = await supabaseFetch(`${SUPABASE_URL}/rest/v1/deals?select=id,title,source_url,affiliate_url,is_free,is_active&limit=2000`, {
    headers: { apikey: SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}` }
  });
  if (!res.ok) return;
  const rows = await res.json();
  if (!Array.isArray(rows)) return;

  const loadPage = async url => {
    let page = null;
    try {
      page = await browser.newPage({
        userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
      });
      const resp = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
      await page.waitForTimeout(2500);
      const text = await page.evaluate(() => (document.body ? document.body.innerText : ''));
      return { status: resp ? resp.status() : NaN, text };
    } catch {
      return null; // network trouble: decide nothing
    } finally {
      if (page) await page.close().catch(() => {});
    }
  };

  const valid = CURATED_FREEBIES.filter(it => {
    const v = validateFreebie(it);
    if (!v.ok) console.log(`[FREEBIE REJECTED] "${it.title}": ${v.reason}`);
    return v.ok;
  });
  const autoItems = (Array.isArray(autoFreebies) ? autoFreebies : []).map(it => ({
    ...it,
    category: classifyDeal({ title: it.title, brand: it.brand, summary: it.summary || '', url: it.url, isFree: true }).dbCategory
  })).filter(it => validateFreebie(it).ok);
  const curatedFresh = dedupeFreebies(valid, rows).fresh;
  // auto items after the curated ones, so a curated entry (with its descriptive title) wins a duplicate
  const autoFresh = dedupeFreebies(autoItems, [...rows, ...curatedFresh.map(it => ({ title: it.title, source_url: it.url, is_free: true }))]).fresh;
  const autoPicked = pickAutoFreebiesForRun(autoFresh, Date.parse(nowIso));
  if (autoFresh.length) console.log(`[FREEBIES] ${autoFresh.length} new free products in store feeds, checking ${autoPicked.length} this run`);
  let addedFree = 0;
  for (const it of [...curatedFresh, ...autoPicked]) {
    if (it.auto && gate) {
      const why = gate.check({ brand: it.brand, title: it.title, is_free: true });
      if (why) {
        console.log(`[FREEBIE SKIPPED] "${it.title}": ${why}`);
        continue;
      }
    }
    const link = await checkStoreLink(it.url);
    if (link.ok === false) {
      console.log(`[FREEBIE SKIPPED] "${it.title}": link lands off the product page (${link.reason} -> ${link.finalUrl})`);
      continue;
    }
    const loaded = await loadPage(it.url);
    if (!loaded) continue;
    const check = checkFreebiePage(loaded);
    if (!check.ok) {
      console.log(`[FREEBIE SKIPPED] "${it.title}": ${check.reason} (${it.url})`);
      continue;
    }
    const post = await supabaseFetch(`${SUPABASE_URL}/rest/v1/deals`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_SERVICE_ROLE_KEY,
        Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal'
      },
      body: JSON.stringify(freebieToDealRow(it, nowIso, todayIsoDate))
    });
    if (post.ok) {
      addedFree++;
      if (gate) gate.add({ brand: it.brand, title: it.title, is_free: true });
      console.log(`[FREEBIE ADDED${it.auto ? ' from store feed' : ''}] "${it.title}" (${it.brand}, ${it.kind})`);
    } else {
      console.warn(`[FREEBIE FAILED] "${it.title}": ${post.status}`);
    }
  }

  // Broken-link check for listed freebies: only a hard 404/410 deactivates. A page that still answers
  // and still says free gets updated_at = now, so the DB shows when each freebie was last verified.
  let reverified = 0;
  for (const row of rows.filter(r => r.is_free && r.is_active)) {
    const url = String(row.affiliate_url || row.source_url || '').trim();
    if (!/^https?:\/\//i.test(url)) continue;
    const loaded = await loadPage(url);
    const pageCheck = loaded ? checkFreebiePage(loaded) : null;
    const needsPaidHost = !!(pageCheck && /paid host/.test(pageCheck.reason) && !isCuratedFreebieUrl(url));
    if (pageCheck && pageCheck.ok) {
      const touch = await supabaseFetch(`${SUPABASE_URL}/rest/v1/deals?id=eq.${encodeURIComponent(row.id)}`, {
        method: 'PATCH',
        headers: {
          apikey: SUPABASE_SERVICE_ROLE_KEY,
          Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
          'Content-Type': 'application/json',
          Prefer: 'return=minimal'
        },
        body: JSON.stringify({ updated_at: nowIso })
      });
      if (touch.ok) reverified++;
      continue;
    }
    if (!loaded || (!needsPaidHost && loaded.status !== 404 && loaded.status !== 410)) continue;
    await supabaseFetch(`${SUPABASE_URL}/rest/v1/deals?id=eq.${encodeURIComponent(row.id)}`, {
      method: 'PATCH',
      headers: {
        apikey: SUPABASE_SERVICE_ROLE_KEY,
        Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal'
      },
      body: JSON.stringify({ is_active: false, updated_at: nowIso })
    });
    console.log(`[FREEBIE DEACTIVATED ${needsPaidHost ? 'needs a paid host' : loaded.status}] "${row.title}" (${url})`);
  }
  console.log(`[FREEBIES] added ${addedFree}, re-verified ${reverified}`);
}

async function syncDeals() {
  const now = new Date();
  const nowIso = now.toISOString();
  const todayIsoDate = nowIso.slice(0, 10);
  const expiresAt = new Date(now.getTime() + DEFAULT_DEAL_TTL_DAYS * 24 * 60 * 60 * 1000).toISOString();

  let errors = 0;
  try {
    await expireStaleDealsInDb(nowIso);
  } catch (err) {
    errors++;
    console.warn('[ERROR] expiring stale deals skipped this run:', err && err.message ? err.message : err);
  }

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
  let lookupsOk = 0;
  const gate = createDiversityGate(await fetchActiveRowsForGate());
  const autoFreebies = [];

  try {
    const storeDiscovered = await discoverStoreLinksWithPlaywright(browser);
    candidates.push(...storeDiscovered);
    // Official brand stores (UAD, Plugin Alliance, iZotope, Soundtoys, Acustica Audio, film-score makers, NI expansions).
    const brandMax = Number(process.env.BRAND_SOURCE_MAX) > 0 ? Number(process.env.BRAND_SOURCE_MAX) : DEFAULT_MAX_PER_SOURCE;
    candidates.push(...await discoverBrandStoreCandidates(browser, { max: brandMax, freebies: autoFreebies }));

    for (const cand of candidates) {
      try {
        const targetUrl = String(cand.link || "").trim();
        if (!targetUrl || isBlockedDomain(targetUrl) || !isDirectSingleProductUrl(targetUrl)) {
          skipped++;
          continue;
        }

        const existing = await getExistingDealBySourceUrl(targetUrl);
        lookupsOk++;
        if (existing) {
          skipped++;
          continue;
        }

        // Store candidates carry their brand, which is kept as the deal's brand. When that brand is already
        // at its paid cap for this kind of product, skip before loading the page: the gate below would refuse
        // it anyway, and each refused 8Dio page cost ~24 s (~8 minutes a run). The kind (plugin or sample /
        // preset content) is judged from the store's title and summary, without the page's description.
        if (cand.brand && (STATIC_VERIFIED_HOST_RX.test(targetUrl) || RENDER_VERIFIED_HOST_RX.test(targetUrl))) {
          const guessCategory = classifyDeal({
            title: cand.title,
            brand: cand.brand,
            category: inferCategory(`${cand.title} ${cand.summary || ''} ${cand.brand}`),
            summary: cand.summary || '',
            url: targetUrl,
            isFree: false
          }).dbCategory;
          const early = gate.check({ brand: cand.brand, title: '', is_free: false, category: guessCategory });
          if (/^(?:brand|content) cap /.test(early)) {
            console.log(`[CAP] "${cand.title}" (${cand.brand}): ${early} (before page check)`);
            skipped++;
            continue;
          }
        }

        // The link must open this product's own page before anything is read from it: a removed product
        // redirects to the store's home page or a list, whose prices belong to other products.
        const link = await checkStoreLink(targetUrl);
        if (link.ok === false) {
          console.log(`[OFF-PRODUCT LINK] "${cand.title}": ${targetUrl} -> ${link.finalUrl} (${link.reason}) -> skipped`);
          skipped++;
          continue;
        }

        let pricing = null;
        let pricesVerified = false;
        let pageEndsAt = null;
        let finalTitle = cand.title;
        let finalImage = null;
        let pageBrand = '';
        let pageDescription = '';

        if (STATIC_VERIFIED_HOST_RX.test(targetUrl)) {
          // Priced from the product page's own price block (plain HTML); on sale only.
          const verified = await verifyProductPageStatic(targetUrl);
          if (!verified || !(verified.original_price > verified.sale_price)) {
            skipped++;
            continue;
          }
          const mismatch = hintMismatch(cand.hint, verified);
          if (mismatch && cand.requireHintMatch) {
            console.log(`[PRICE HINT] "${cand.title}": ${mismatch} -> skipped (this store needs both to agree)`);
            skipped++;
            continue;
          }
          if (mismatch) console.log(`[PRICE HINT] "${cand.title}": ${mismatch} -> using the page`);
          pricing = {
            original_price: verified.original_price,
            sale_price: verified.sale_price,
            discount_rate: verified.discount_rate,
            is_free: false
          };
          pricesVerified = true;
          if (verified.imageUrl) finalImage = verified.imageUrl;
          pageDescription = verified.pageDescription || '';
        } else if (RENDER_VERIFIED_HOST_RX.test(targetUrl)) {
          const verified = await verifyProductPageWithPlaywright(browser, targetUrl);
          if (!verified) {
            skipped++;
            continue;
          }
          const mismatch = hintMismatch(cand.hint, verified);
          if (mismatch && cand.requireHintMatch) {
            console.log(`[PRICE HINT] "${cand.title}": ${mismatch} -> skipped (this store needs both to agree)`);
            skipped++;
            continue;
          }
          if (mismatch) console.log(`[PRICE HINT] "${cand.title}": ${mismatch} -> using the page`);
          pricing = {
            original_price: verified.original_price,
            sale_price: verified.sale_price,
            discount_rate: verified.discount_rate,
            is_free: false
          };
          pricesVerified = true;
          if (verified.ends_at) {
            if (verified.ends_at <= nowIso) {
              // The page still shows the sale, but its own end date has passed.
              skipped++;
              continue;
            }
            pageEndsAt = verified.ends_at;
          }
          if (verified.pageTitle && verified.pageTitle.length >= 3 && !cand.titleFromFeed) {
            finalTitle = verified.pageTitle;
          }
          if (verified.imageUrl) {
            finalImage = verified.imageUrl;
          }
          pageDescription = verified.pageDescription || '';
          if (verified.brandName && !/plugin\s*boutique|exclusive\s*bundles/i.test(verified.brandName)) {
            pageBrand = verified.brandName;
          }
        } else {
          pricing = parsePricing(cand.title, cand.summary);
          if (!pricing || (!pricing.is_free && pricing.original_price <= pricing.sale_price)) {
            skipped++;
            continue;
          }
        }

        const brand = cand.brand || pageBrand || inferBrand(finalTitle, targetUrl, cand.feedName);
        const category = classifyDeal({
          title: finalTitle,
          brand,
          category: inferCategory(`${finalTitle} ${cand.summary} ${brand}`),
          summary: `${cand.summary || ''} ${pageDescription}`,
          url: targetUrl,
          isFree: !!pricing.is_free
        }).dbCategory;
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
          expires_at: pageEndsAt || expiresAt,
          price_history: buildOrAppendPriceHistory([], pricing, todayIsoDate),
          updated_at: nowIso,
          ...(finalImage ? { image_url: finalImage } : {})
        };

        if (!isStrictNewDealCandidate(payload)) {
          skipped++;
          continue;
        }
        // Diversity (deal-order.js): per-brand and per-product-line caps, one listing per product.
        const capReason = gate.check(payload);
        if (capReason) {
          console.log(`[CAP] "${payload.title}" (${payload.brand}): ${capReason}`);
          skipped++;
          continue;
        }

        try {
          const saved = await saveDealRow(null, payload, { pricesVerified });
          if (saved) {
            added++;
            gate.add(payload);
            console.log(`[ADDED] "${payload.title}" (${payload.brand}) | $${payload.sale_price} / $${payload.original_price} (-${payload.discount_rate}%)`);
          } else {
            skipped++;
          }
        } catch {
          skipped++;
        }
      } catch (err) {
        // One candidate's failure (store page, Supabase timeout) skips that candidate, not the whole sync.
        errors++;
        skipped++;
        console.warn(`[ERROR] "${cand.title}": ${err && err.message ? err.message : err}`);
      }
    }
    try {
      await syncCuratedFreebies(browser, nowIso, todayIsoDate, autoFreebies, gate);
    } catch (err) {
      errors++;
      console.warn('[ERROR] freebie sync skipped this run:', err && err.message ? err.message : err);
    }
  } finally {
    if (browser) await browser.close().catch(() => {});
  }

  console.log(`Sync complete. Added: ${added}, Skipped: ${skipped}, Errors: ${errors}`);
  // Fail the run (and the GitHub alert) only when Supabase could not be reached at all.
  if (errors > 0 && lookupsOk === 0) {
    throw new Error(`no deal lookup reached Supabase (${errors} errors)`);
  }
}

syncDeals()
  .then(() => process.exit(0))
  .catch(err => {
    console.error("Fatal error in sync-deals:", err);
    process.exit(1);
  });
