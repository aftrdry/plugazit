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
const MIN_PAID_SALE_PRICE = 5;
const MAX_REASONABLE_DISCOUNT_RATE = 90;
const RSS_TIMEOUT_MS = 10000;

const parser = new Parser({
  timeout: RSS_TIMEOUT_MS,
  headers: {
    'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
    'Accept': 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.9'
  }
});

const CURATED_FREE_PLUGINS = [
  {
    brand: '/(pluginboutique|adsrsounds|loopmasters|loopcloud|producerloops|blackoctopus-sound|ghosthack|echosoundworks|cymatics|productionmusiclive|audioplugindeals|jrrshop|audiodeluxe|sweetwater|thomann|waves\.com|native-instruments|arturia|izotope|soundtoys|fabfilter|eventideaudio|uaudio|oeksound|spitfireaudio|vsl|spectrasonics|gforce|amplesound|kilohearts|u-he|sonible|eventide|uvi|cableguys)/i',
    title: 'Cymatics Free Royalty-Free Sample & MIDI Vault',
    category: 'Sample Packs & Presets',
    original_price: 0,
    sale_price: 0,
    discount_rate: 100,
    is_free: true,
    source_url: 'https://cymatics.fm/pages/free-download-vault',
    youtube_id: 'Cymatics sample pack demo'
  },
  {
    brand: 'Black Octopus Sound',
    title: 'Black Octopus Free Royalty-Free Sample Pack Collection',
    category: 'Sample Packs & Presets',
    original_price: 0,
    sale_price: 0,
    discount_rate: 100,
    is_free: true,
    source_url: 'https://blackoctopus-sound.com/free-downloads/',
    youtube_id: 'Black Octopus Sound sample pack'
  },
  {
    brand: 'Ghosthack',
    title: 'Ghosthack Free Royalty-Free Samples & Serum Presets',
    category: 'Sample Packs & Presets',
    original_price: 0,
    sale_price: 0,
    discount_rate: 100,
    is_free: true,
    source_url: 'https://www.ghosthack.de/free_sample_packs/',
    youtube_id: 'Ghosthack Serum presets demo'
  },
  {
    brand: 'Matt Tytel',
    title: 'Vital Basic (Spectral Warping Wavetable Synth)',
    category: 'Synths & Instruments',
    original_price: 0,
    sale_price: 0,
    discount_rate: 100,
    is_free: true,
    source_url: 'https://vital.audio/',
    youtube_id: 'Vital synth sound demo'
  },
  {
    brand: 'Surge Synth Team',
    title: 'Surge XT (Open-Source Hybrid Synthesizer)',
    category: 'Synths & Instruments',
    original_price: 0,
    sale_price: 0,
    discount_rate: 100,
    is_free: true,
    source_url: 'https://surge-synthesizer.github.io/',
    youtube_id: 'Surge XT synth demo'
  },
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
    brand: 'Spitfire Audio',
    title: 'LABS (Free Orchestral & Experimental Instruments)',
    category: 'Synths & Instruments',
    original_price: 0,
    sale_price: 0,
    discount_rate: 100,
    is_free: true,
    source_url: 'https://labs.spitfireaudio.com/',
    youtube_id: 'Spitfire LABS best instruments'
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

const CURATED_SAMPLE_DISCOUNT_DEALS = [
  {
    brand: 'ADSR Sounds',
    title: 'Modern Synth & Bass Sample Pack [Sample Packs]',
    category: 'Sample Packs & Presets',
    original_price: 29,
    sale_price: 14.5,
    discount_rate: 50,
    is_free: false,
    source_url: 'https://www.adsrsounds.com/product/presets/',
    youtube_id: 'ADSR Sounds sample pack demo'
  },
  {
    brand: 'Loopmasters',
    title: 'Analog Techno & House Drum Kits & Loops [Drum Kits / Loops]',
    category: 'Sample Packs & Presets',
    original_price: 34.95,
    sale_price: 17.45,
    discount_rate: 50,
    is_free: false,
    source_url: 'https://www.loopmasters.com/genres/',
    youtube_id: 'Loopmasters drum kit demo'
  },
  {
    brand: 'Producer Loops',
    title: 'Serum & Vital Future Bass Presets [Presets]',
    category: 'Sample Packs & Presets',
    original_price: 24.95,
    sale_price: 12.45,
    discount_rate: 50,
    is_free: false,
    source_url: 'https://www.producerloops.com/Genres/',
    youtube_id: 'Producer Loops Serum presets'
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
    sale_price: 299,
    discount_rate: 33,
    is_free: false,
    source_url: 'https://www.spitfireaudio.com/bbc-symphony-orchestra-core',
    youtube_id: 'BBC Symphony Orchestra Core review'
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

const TRUSTED_SAMPLE_SOURCES_RX = /(?:adsrsounds|loopmasters|loopcloud|pluginboutique|producerloops|primeloops|audioplugindeals|humblebundle|cymatics|productionmusiclive|samplemagic|blackoctopus|ghosthack|unison|echosoundworks|zenhiser|audiotent|vengeance-sound)/i;
const UNTRUSTED_LINK_HOSTS_RX = /(?:bit\.ly|tinyurl\.com|t\.co|ow\.ly|rb\.gy|cutt\.ly|mediafire\.com|mega\.nz|drive\.google\.com|dropbox\.com\/s\/|zippyshare)/i;
const SPAM_NON_DEAL_RX = /\b(?:free\s+(?:pdf|ebook|guide|cheat\s*sheet|tutorial|course)|youtube\s+(?:video|channel|livestream)|cracked?|warez|keygen|torrent|pirate)\b/i;

function hasTrustedSampleOrPresetSignal(title, summary, targetUrl = "") {
  const blob = `${title} ${summary} ${targetUrl}`.toLowerCase();
  if (UNTRUSTED_LINK_HOSTS_RX.test(blob) || SPAM_NON_DEAL_RX.test(blob)) return false;
  const hasPackOrPreset = /\b(sample\s*pack|samples|preset|presets|soundset|serum|vital|drum\s*kit|loop\s*pack|loops|midi\s*pack|construction\s*kit|kontakt\s*library)\b/i;
  const hasTrustOrDeal = TRUSTED_SAMPLE_SOURCES_RX.test(blob) || /\b(royalty[-\s]?free|100%\s*royalty|discount|off|sale|deal)\b/i.test(blob);
  return hasPackOrPreset && hasTrustOrDeal;
}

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

function isBlockedDomain(url) {
  const s = String(url || '').trim();
  if (!/^https?:\/\//i.test(s)) return true;
  return BLOCKED_DOMAINS.some(rx => rx.test(s)) || NON_STORE_DOMAINS.some(rx => rx.test(s));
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
    if (/\.(jpg|jpeg|png|gif|webp|svg|mp3|wav|css|js)(\?|$)/i.test(href)) continue;

    let score = 1;
    if (/(pluginboutique|adsrsounds|loopmasters|loopcloud|producerloops|blackoctopus-sound|ghosthack|echosoundworks|cymatics|productionmusiclive|audioplugindeals|jrrshop|audiodeluxe|sweetwater|thomann|waves\.com|native-instruments|arturia|izotope|soundtoys|fabfilter|eventideaudio|uaudio|oeksound|spitfireaudio|vsl|spectrasonics|gforce|amplesound|kilohearts|u-he|sonible|eventide|uvi|cableguys)/i.test(href)) {
      score += 15;
    }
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
  if (/^https?:\/\//i.test(fallbackLink) && !isBlockedDomain(fallbackLink) && !NON_STORE_DOMAINS.some(rx => rx.test(fallbackLink))) {
    return fallbackLink;
  }
  return null;
}

function sanitizeXmlEntities(xml) {
  return String(xml || '').replace(/\x26(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/g, '\x26amp;');
}

async function fetchLiveProductPageData(productUrl) {
  try {
    if (!productUrl || !/^https?:\/\//i.test(productUrl)) return null;
    const res = await fetchWithTimeout(productUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml',
        'Accept-Language': 'en-US,en;q=0.9'
      }
    }, 7500);
    if (!res.ok) return null;
    const html = (await res.text()).slice(0, 220000);

    let imageUrl = null;
    const imgPatterns = [
      /<meta[^>]+property=["']og:image(?::secure_url)?["'][^>]+content=["'](https?:\/\/[^"']+)["']/i,
      /<meta[^>]+content=["'](https?:\/\/[^"']+)["'][^>]+property=["']og:image(?::secure_url)?["']/i,
      /<meta[^>]+name=["']twitter:image["'][^>]+content=["'](https?:\/\/[^"']+)["']/i
    ];
    for (const rx of imgPatterns) {
      const m = html.match(rx);
      if (m && m[1] && !/(favicon|avatar|badge|logo-icon|pixel|tracker|gravatar|emoji|1x1)/i.test(m[1])) {
        imageUrl = m[1].trim().replace(/&/g, '&');
        break;
      }
    }

    let detectedCurrency = 'USD';
    const metaCurr = html.match(/<meta[^>]+(?:property|name)=["'](?:product:price:currency|og:price:currency)["'][^>]+content=["']([A-Z]{3})["']/i)
      || html.match(/<meta[^>]+content=["']([A-Z]{3})["'][^>]+(?:property|name)=["'](?:product:price:currency|og:price:currency)["']/i);
    if (metaCurr && metaCurr[1]) detectedCurrency = metaCurr[1].toUpperCase();

    let liveSalePrice = null;
    let liveOrigPrice = null;

    const ldBlocks = Array.from(html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi));
    for (const blk of ldBlocks) {
      try {
        const parsed = JSON.parse(blk[1].trim());
        const stack = Array.isArray(parsed) ? [...parsed] : [parsed];
        while (stack.length > 0) {
          const node = stack.shift();
          if (!node || typeof node !== 'object') continue;
          if (node.offers) {
            const offers = Array.isArray(node.offers) ? node.offers : [node.offers];
            for (const off of offers) {
              const curr = String((off && off.priceCurrency) || detectedCurrency || 'USD').toUpperCase();
              const rawP = parseFloat(String(off && (off.price ?? off.lowPrice)).replace(/,/g, ''));
              const rawHp = parseFloat(String(off && off.highPrice).replace(/,/g, ''));
              const pUsd = convertToUsdAmount(rawP, curr);
              const hpUsd = convertToUsdAmount(rawHp, curr);
              if (pUsd > 0 && pUsd < 5000) {
                liveSalePrice = pUsd;
                detectedCurrency = curr;
              }
              if (hpUsd > (liveSalePrice || 0) && hpUsd < 5000) {
                liveOrigPrice = hpUsd;
              }
            }
          }
          for (const val of Object.values(node)) {
            if (val && typeof val === 'object') stack.push(val);
          }
        }
      } catch {}
    }

    if (!liveSalePrice) {
      const metaPrice = html.match(/<meta[^>]+(?:property|name)=["'](?:product:price:amount|og:price:amount)["'][^>]+content=["']([0-9.,]+)["']/i)
        || html.match(/<meta[^>]+content=["']([0-9.,]+)["'][^>]+(?:property|name)=["'](?:product:price:amount|og:price:amount)["']/i);
      if (metaPrice && metaPrice[1]) {
        const val = parseFloat(metaPrice[1].replace(/,/g, ''));
        const usdVal = convertToUsdAmount(val, detectedCurrency);
        if (usdVal > 0 && usdVal < 5000) liveSalePrice = usdVal;
      }
    }

    if (liveSalePrice && !liveOrigPrice) {
      const strikeMatches = Array.from(html.matchAll(/<(?:del|s|strike)[^>]*>[^<$€£]{0,12}([$€£])\s*([0-9]+(?:,[0-9]{3})*(?:\.[0-9]{1,2})?)[^<]*<\/(?:del|s|strike)>/gi))
        .map(m => convertToUsdAmount(parseFloat(String(m[2]).replace(/,/g, '')), m[1]))
        .filter(n => Number.isFinite(n) && n > liveSalePrice && n <= liveSalePrice * 12);
      if (strikeMatches.length > 0) {
        liveOrigPrice = Math.min(...strikeMatches);
      }
    }

    return { imageUrl, liveSalePrice, liveOrigPrice };
  } catch {
    return null;
  }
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
  const mediaKeys = ['media:content', 'media:thumbnail', 'mediaContent', 'mediaThumbnail'];
  for (const k of mediaKeys) {
    const val = item[k];
    const arr = Array.isArray(val) ? val : val ? [val] : [];
    for (const entry of arr) {
      const u = entry?.$?.url || entry?.url;
      if (typeof u === 'string' && /^https?:\/\//i.test(u)) return u.trim();
    }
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
  if (/\b(tutorial|power\s+tips?|how\s+to|top\s+\d+|\d+\s+essential|stuck\s+in\s+a|complete\s+overview|interview|review)\b/i.test(t)) return true;
  if (SPAM_NON_DEAL_RX.test(`${t} ${s}`)) return true;
  const hasDealSignal = /(\d{1,2}\s*%\s*(?:off|discount|save)|[$€£]\s*\d+(?:\.\d{1,2})?|\b(?:sale|deal|deals|discount|price\s+drop|bundle|sample\s*pack|preset|presets|drum\s*kit|loops?|synth|plugin|vst)\b)/i.test(`${t} ${s}`);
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
  const low = String(text || "").toLowerCase();
  if (/\b(preset|presets|serum|vital|wavetable|bank|banks)\b/.test(low)) return "Presets";
  if (/\b(drum\s*kit|drum\s*kits|loop\s*pack|loops|one[-\s]?shots|808|percussion)\b/.test(low)) return "Drum Kits / Loops";
  return "Sample Packs";
}

function inferCategory(text) {
  const low = text.toLowerCase();
  if (/\b(sample\s*pack|preset|presets|serum|vital|drum\s*kit|loop\s*pack|loops|cymatics|loopmasters|loopcloud|producer\s*loops|sample\s*magic|ghosthack|unison)\b/.test(low)) return 'Sample Packs & Presets';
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
    'UJAM', 'MNTRA', 'Baby Audio', 'Celemony', 'SSL', 'sonible', 'XLN Audio', 'UVI', 'Humble Bundle', 'Unison', 'Ghosthack', 'Black Octopus Sound', 'Sample Magic', 'Production Music Live', 'Cymatics', 'Prime Loops', 'Producer Loops', 'Loopcloud', 'Loopmasters'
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
    } catch (e) {}
  }
  return /bedroom\s*producers|rekkerd/i.test(feedName) ? 'Official Store' : feedName;
}

function isMajorInstrumentBrandOrTitle(text) {
  const t = String(text || '').toLowerCase();
  return /\b(bbc\s*symphony|spitfire\s*audio|vienna\s*symphonic|vsl|spectrasonics|keyscape|omnisphere|trilian|gforce|arturia|ample\s*(sound|guitar|bass)|kontakt|orchestral|piano|synth)\b/.test(t);
}

function isSampleOrPresetItem(text) {
  const t = String(text || '').toLowerCase();
  return /\b(sample\s*pack|preset(s)?|drum\s*kit|loop(s)?|one-?shot(s)?|stems?|serum|vital|pigments|cymatics|loopmasters|producer\s*loops|adsr)\b/.test(t);
}
function getAffiliatePriorityScore(text) {
  const t = String(text || '').toLowerCase();
  if (/\b(adsr|plugin\s*boutique|loopmasters|producer\s*loops|audio\s*plugin\s*deals|jrr\s*shop)\b/.test(t)) return 3;
  if (/\b(arturia|spitfire|vienna|spectrasonics|gforce|cymatics|ghosthack|sample\s*magic|black\s*octopus)\b/.test(t)) return 2;
  return 1;
}

function ensureConsistentPriceHistory(history, isoDate, salePrice) {
  const list = Array.isArray(history) ? history.slice() : [];
  const numPrice = Number(salePrice);
  if (!Number.isFinite(numPrice) || numPrice < 0) return list;
  const d = String(isoDate || '').slice(0, 10);
  if (!d) return list;
  const existsSameDay = list.some(function(pt) { return pt && String(pt.date || '').slice(0, 10) === d && Number(pt.price) === numPrice; });
  if (!existsSameDay) {
    list.push({ date: d, price: numPrice });
  }
  return list.slice(-60);
}
const SYNC_TO_USD_RATE = { USD: 1, EUR: 1.09, GBP: 1.27 };

function convertToUsdAmount(amount, currencyCodeOrSymbol) {
  const num = Number(amount);
  if (!Number.isFinite(num) || num <= 0) return 0;
  const raw = String(currencyCodeOrSymbol || 'USD').trim().toUpperCase();
  let rate = 1;
  if (raw === 'EUR' || raw === '€') rate = SYNC_TO_USD_RATE.EUR;
  else if (raw === 'GBP' || raw === '£') rate = SYNC_TO_USD_RATE.GBP;
  return Math.round(num * rate * 100) / 100;
}

function hasConditionalPriceContext(text) {
  const t = String(text || '').toLowerCase();
  return /\b(upgrade|crossgrade|loyalty|existing\s+users?|owners?\s+only|add-?on|trade-?in)\b/.test(t);
}
function parsePricing(title, summary) {
  const combined = `${title || ''} ${summary || ''}`;
  const isCond = hasConditionalPriceContext(combined);
  const conditionalFree = isConditionalFreebie(title, summary);
  const isFree = !conditionalFree && !isCond && (
    /\b(100%\s*free|freebie|freeware|free\s+plugin|free\s+synth|free\s+download|for\s+free|is\s+now\s+free)\b/i.test(String(title || ''))
  );

  const offMatch = combined.match(/(\d{1,2})\s*%\s*(?:off|discount|save)/i);
  let discountRate = offMatch ? Math.min(95, Math.max(0, parseInt(offMatch[1], 10))) : 0;

  const priceMatches = Array.from(combined.matchAll(/([$€£])\s*(\d+(?:,\d{3})*(?:\.\d{1,2})?)/g))
    .map(m => {
      const sym = m[1];
      const rawVal = parseFloat(String(m[2]).replace(/,/g, ''));
      return convertToUsdAmount(rawVal, sym);
    })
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

  if (priceMatches.length >= 2) {
    const sorted = [...priceMatches].sort((a, b) => a - b);
    salePrice = isCond && sorted.length >= 3 ? sorted[1] : sorted[0];
    originalPrice = sorted[sorted.length - 1];
    if (originalPrice > salePrice && originalPrice > 0) {
      discountRate = Math.round(((originalPrice - salePrice) / originalPrice) * 100);
    }
  } else if (priceMatches.length === 1) {
    salePrice = priceMatches[0];
    if (discountRate > 0 && discountRate < 95) {
      originalPrice = Math.round((salePrice / (1 - discountRate / 100)) * 100) / 100;
    } else {
      originalPrice = salePrice;
    }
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

async function fetchWithTimeout(url, options = {}, timeoutMs = RSS_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function parseItemsFromBrokenXml(xmlText) {
  const raw = String(xmlText || '');
  const itemMatches = Array.from(raw.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi));
  const items = [];
  for (const m of itemMatches) {
    const block = m[1] || '';
    const getTag = (tag) => {
      const tm = block.match(new RegExp('<' + tag + '\\b[^>]*>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?<\\/' + tag + '>', 'i'));
      return tm ? tm[1].trim() : '';
    };
    const title = getTag('title');
    const link = getTag('link') || getTag('guid');
    const description = getTag('description') || getTag('content:encoded');
    if (title || link) {
      items.push({ title, link, content: description, summary: description });
    }
  }
  return items;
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
  const cleanedXml = sanitizeXmlEntities(rawXml)
    .replace(/&(?!amp;|lt;|gt;|quot;|apos;|#\d+;|#x[0-9a-fA-F]+;)/g, '&')
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '');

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
      const hit = block.match(new RegExp('<' + tag + '\\b[^>]*>(?:<!\\[CDATA\\[)?([\s\S]*?)(?:\\]\\]>)?<\\/' + tag + '>', 'i'));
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

  console.log(`Fallback XML parser extracted ${items.length} items from ${feedUrl}`);
  return { items };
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

function isDirectSingleProductUrl(rawUrl) {
  try {
    const u = new URL(String(rawUrl || '').trim());
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    const path = (u.pathname || '/').replace(/\/+$/, '');
    if (!path || path === '/') return false;
    const low = path.toLowerCase();
    if (/^\/(tag|tags|author|search|feed|rss|cart|checkout|account|login|privacy|terms|contact|about)\/?$/.test(low)) return false;
    return true;
  } catch {
    return false;
  }
}

function isTrustedDealPayload(payload) {
  if (!payload) return false;
  const title = String(payload.title || '').trim();
  const brand = String(payload.brand || '').trim();
  if (!title || title.length < 2 || !brand) return false;
  if (!isDirectSingleProductUrl(payload.source_url)) {
    return false;
  }
  if (payload.is_free) {
    payload.original_price = 0;
    payload.sale_price = 0;
    payload.discount_rate = 100;
  } else {
    const orig = Number(payload.original_price);
    const sale = Number(payload.sale_price);
    if (!Number.isFinite(orig) || !Number.isFinite(sale) || orig <= 0 || sale < 0) return false;
    if (sale > orig) return false;
  }
  if (payload.image_url) {
    try {
      const imgU = new URL(String(payload.image_url).trim());
      if (!/^https?:$/i.test(imgU.protocol)) payload.image_url = null;
    } catch {
      payload.image_url = null;
    }
  } else {
    payload.image_url = null;
  }
  return true;
}
async function saveDealRow(existingId, payload) {
  if (payload.source_url) {
    const liveData = await fetchLiveProductPageData(payload.source_url);
    if (liveData) {
      if (!payload.image_url && liveData.imageUrl) {
        payload.image_url = liveData.imageUrl;
      }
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
      }
    }
  }
  if (!isTrustedDealPayload(payload)) return null;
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


function isSpecificProductUrl(rawUrl) {
  try {
    const u = new URL(String(rawUrl || '').trim());
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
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
      console.log('Deleted non-product/root row:', row.title, targetUrl);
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
        console.log('Revalidated live price:', row.title, '->', nextSale, '(MSRP:', nextOrig + ')');
      }
    }
  }
}

async function syncDeals() {
  const now = new Date();
  const nowIso = now.toISOString();
  const todayIsoDate = nowIso.slice(0, 10);

  await expireStaleDealsInDb(nowIso);
  await cleanupAndRevalidateExistingDeals(nowIso, todayIsoDate);

  let totalSynced = 0;
  let newOrUpdatedRssDeals = 0;

  for (const sampleDeal of CURATED_SAMPLE_DISCOUNT_DEALS.filter(d => isDirectSingleProductUrl(d.source_url))) {
    const existingRow = await getExistingDealBySourceUrl(sampleDeal.source_url);
    const updatedHistory = buildOrAppendPriceHistory(existingRow?.price_history, sampleDeal, todayIsoDate);
    const expIso = new Date(Date.now() + DEFAULT_DEAL_TTL_DAYS * 24 * 60 * 60 * 1000).toISOString();

    const saved = await saveDealRow(existingRow?.id || null, {
      title: sampleDeal.title,
      brand: sampleDeal.brand,
      category: sampleDeal.category,
      original_price: sampleDeal.original_price,
      sale_price: sampleDeal.sale_price,
      discount_rate: sampleDeal.discount_rate,
      is_free: false,
      image_url: existingRow?.image_url || null,
      source_url: sampleDeal.source_url,
      affiliate_url: existingRow?.affiliate_url || sampleDeal.source_url,
      price_history: updatedHistory,
      youtube_id: existingRow?.youtube_id || sampleDeal.youtube_id,
      expires_at: expIso,
      is_active: true,
      updated_at: nowIso
    });
    if (saved) totalSynced += 1;
  }

  for (const freeItem of CURATED_FREE_PLUGINS.filter(d => isDirectSingleProductUrl(d.source_url))) {
    const existingRow = await getExistingDealBySourceUrl(freeItem.source_url);
    const updatedHistory = buildOrAppendPriceHistory(existingRow?.price_history, freeItem, todayIsoDate);

    const saved = await saveDealRow(existingRow?.id || null, {
      title: freeItem.title,
      brand: freeItem.brand,
      category: freeItem.category,
      original_price: 0,
      sale_price: 0,
      discount_rate: 100,
      is_free: true,
      image_url: existingRow?.image_url || null,
      source_url: freeItem.source_url,
      affiliate_url: existingRow?.affiliate_url || freeItem.source_url,
      price_history: updatedHistory,
      youtube_id: existingRow?.youtube_id || freeItem.youtube_id,
      expires_at: null,
      is_active: true,
      updated_at: nowIso
    });
    if (saved) totalSynced += 1;
  }

  for (const feed of RSS_FEEDS) {
    for (const feedUrl of feed.urls) {
      try {
        console.log(`Fetching RSS: ${feed.name} -> ${feedUrl}`);
        const parsed = await parseRssWithTimeout(feedUrl, RSS_TIMEOUT_MS);
        const items = (parsed.items || []).slice(0, 25);
        const stats = { raw: items.length, condFree: 0, noise: 0, noPrice: 0, badUrl: 0, saved: 0 };

        for (const item of items) {
          const title = cleanTitle(item.title || '');
          if (!title) continue;

          const rawHtml = `${item['content:encoded'] || ''} ${item.content || ''} ${item.summary || ''}`;
          const summary = stripHtml(`${item['content:encoded'] || ''} ${item.contentSnippet || ''} ${item.summary || ''} ${item.content || ''}`).slice(0, 4000);

          if (isConditionalFreebie(title, summary)) { stats.condFree++; continue; }
          if (isNoiseOrNonDeal(title, summary, feed.requireExplicitDealSignal)) { stats.noise++; continue; }

          const pricing = parsePricing(title, summary);
          if (!pricing) { stats.noPrice++; continue; }

          const parsedExp = pricing.is_free ? null : parseExpirationIso(`${title} ${summary}`);
          const expiresAt = pricing.is_free ? null : (parsedExp || new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString());

          const sourceUrl = extractBestTargetUrl(item);
          if (!sourceUrl || isBlockedDomain(sourceUrl) || !isDirectSingleProductUrl(sourceUrl)) { stats.badUrl++; continue; }

          const brand = inferBrand(title, sourceUrl, feed.name);
          const category = inferCategory(`${title} ${summary} ${sourceUrl}`);
          const sampleSub = category === "Sample Packs & Presets" ? inferSampleSubCategory(`${title} ${summary}`) : null;
          const imageUrl = extractImageUrl(item);
          const youtubeId = extractYoutubeId(rawHtml);

          const existingRow = await getExistingDealBySourceUrl(sourceUrl);
          const updatedHistory = buildOrAppendPriceHistory(existingRow?.price_history, pricing, todayIsoDate);

          const rowPayload = {
            title: sampleSub && !new RegExp(sampleSub.split(" ")[0], "i").test(title) ? `${title} [${sampleSub}]` : title,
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
            expires_at: expiresAt,
            is_active: true,
            updated_at: nowIso
          };

          const savedRow = await saveDealRow(existingRow?.id || null, rowPayload);
          if (savedRow) {
            totalSynced += 1;
            newOrUpdatedRssDeals += 1;
            stats.saved += 1;
          }
        }
        console.log(`Feed stats (${feed.name}): ${JSON.stringify(stats)}`);
      } catch (err) {
        console.error(`RSS error (${feed.name} - ${feedUrl}): ${err.message}`);
      }
    }
  }

  console.log(`Sync finished. RSS synced: ${newOrUpdatedRssDeals}, Total synced deals: ${totalSynced}`);
}

syncDeals()
  .then(() => {
    process.exit(0);
  })
  .catch(err => {
    console.error('Fatal error in sync-deals:', err);
    process.exit(1);
  });
