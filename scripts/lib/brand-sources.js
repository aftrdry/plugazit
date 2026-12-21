// Standard-brand deal sources (official stores), used by sync-deals.js.
//
// Two kinds of source:
// - Shopify stores (UAD, Plugin Alliance, iZotope) publish /collections/<c>/products.json with
//   variants[].price and compare_at_price. That JSON only picks and ranks candidates: every candidate
//   is still opened in the browser and priced by the shared extractor (price-extract.js), because the
//   rendered page is what the shopper sees (currency, region, cart-level rules).
// - Listing pages (Soundtoys, Acustica Audio): product links are read from the rendered listing.
//
// Sources that cannot be collected automatically are listed in BLOCKED_BRAND_SOURCES with the reason,
// so the limits are documented next to the code that would collect them.

import { createDiversityGate } from './order.js';

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

export const DEFAULT_MAX_PER_SOURCE = 20;

export const SHOPIFY_SOURCES = [
  {
    name: 'Universal Audio',
    origin: 'https://www.uaudio.com',
    collection: 'plug-ins-on-sale',
    brand: 'Universal Audio',
    // Neve emulations are sold here (UAD); keep a few of them even when other deals are deeper.
    priority: /\b(?:ams\s+)?neve\b/i,
    priorityMax: 5,
    max: 40 // brand cap 25 (deal-order.js): each run walks past the ones already listed
  },
  {
    name: 'Plugin Alliance',
    origin: 'https://www.plugin-alliance.com',
    collection: 'all-products',
    brand: null // the product's vendor (Brainworx, SPL, Lindell Audio, ...)
  },
  {
    // Brainworx is a quarter of the Plugin Alliance catalogue (54 of 212 on 2026-12-21) but shared the
    // store's 20 places with 30+ makers, so only a few were listed. Its own pass, same store and feed;
    // the duplicate products from the pass above are dropped by dedupeCandidatesByProduct.
    name: 'Plugin Alliance (Brainworx)',
    origin: 'https://www.plugin-alliance.com',
    collection: 'all-products',
    brand: null,
    vendors: /^brainworx$/i,
    max: 30
  },
  {
    name: 'iZotope',
    origin: 'https://www.izotope.com',
    collection: 'all',
    brand: 'iZotope'
  },

  // Film score / cinematic (virtual instruments, sample libraries, presets). Checked 2026-12-09.
  {
    name: 'Spitfire Audio',
    origin: 'https://www.spitfireaudio.com',
    collection: 'all',
    brand: 'Spitfire Audio',
    tagSummary: true,
    titleFromFeed: true, // the page <h1> can be a tagline or a shortened name // page prices follow ?currency=USD (withStoreCurrencyHint); the JSON is in another currency
    max: 40 // brand cap 25 (deal-order.js): each run walks past the ones already listed
  },
  {
    name: 'Heavyocity',
    origin: 'https://heavyocity.com',
    collection: 'all',
    brand: 'Heavyocity',
    tagSummary: true,
    titleFromFeed: true, // the page <h1> can be a tagline or a shortened name
    max: 40 // brand cap 25 (deal-order.js): each run walks past the ones already listed
  },
  {
    name: '8Dio',
    origin: 'https://8dio.com',
    collection: 'all',
    brand: '8Dio',
    tagSummary: true,
    titleFromFeed: true, // the page <h1> can be a tagline or a shortened name
    max: 40 // brand cap 25 (deal-order.js): each run walks past the ones already listed
  },
  {
    // The NI store also sells libraries by other makers (Sonokinetic, Cinesamples, ProjectSAM, Orchestral
    // Tools, Strezov, ...). Only its cinematic/orchestral tags, and only from the standard makers below.
    name: 'Native Instruments (Cinematic)',
    origin: 'https://www.native-instruments.com',
    collection: 'all',
    brand: null,
    include: { tags: /^(?:cinematic|genre-cinematic|genre-orchestral|orchestral)$/i },
    exclude: { tags: /expansions$/i }, // expansions are collected by the source below
    vendors: /^(?:native instruments|heavyocity(?: media)?|spitfire audio|orchestral tools|8dio|cinesamples|projectsam|sonokinetic|strezov sampling|soundiron|sonuscore|soniccouture|sample logic|audiobro|output|impact soundworks|evolution series|sonixinema)$/i,
    vendorAlias: { 'heavyocity media': 'Heavyocity' },
    tagSummary: true,
    titleFromFeed: true, // product <h1> is a tagline ("THE DEFINITIVE ORCHESTRAL PORTFOLIO")
    reseller: true, // sells other makers' products: dropped when the maker's store has the same one
    pages: 6, // 1,000+ products
    max: 30
  },

  // Native Instruments' own instruments and effects (KOMPLETE range). The cinematic source above only
  // reads NI's orchestral/cinematic tags, so its synths, keys, drums and effects (290+ on sale on
  // 2026-12-21) were left out. Cinematic products stay with that source, which also drops other makers'
  // libraries the NI store lists under its own name (Heavyocity "Damage"). Expansions, bundles and
  // hardware have their own rules or are left out.
  {
    name: 'Native Instruments (Instruments & Effects)',
    origin: 'https://www.native-instruments.com',
    collection: 'all',
    brand: 'Native Instruments',
    vendors: /^native instruments$/i,
    include: { tags: /^(?:instruments|synthesizers|samplers|effects)$/i },
    exclude: { tags: /^(?:.*expansions|bundles|komplete-bundles|other-bundles|hardware|cinematic|genre-cinematic|genre-orchestral|orchestral)$/i },
    excludeTitle: /\b(?:bundle|collection)\b/i,
    titleFromFeed: true, // product <h1> is a tagline
    freebies: false, // NI's free products are already read by the cinematic source
    pages: 6,
    max: 30
  },

  // IK Multimedia's own store (checked 2026-12-12): software only (EXCLUDE_TYPE_RX drops its Hardware and
  // Accessories types). Prices follow the visitor's region; ?currency=USD (withStoreCurrencyHint) shows USD.
  // Add-ons for another product and the Total Studio mega-bundle are left out.
  {
    name: 'IK Multimedia',
    origin: 'https://ikmultimedia.com',
    collection: 'all',
    brand: 'IK Multimedia',
    vendors: /^ik multimedia$/i,
    excludeTitle: /\b(?:add-?on|total\s+studio)\b/i,
    titleFromFeed: true, // product <h1> is upper case ("AMPLITUBE 5")
    // Some edition pages (AmpliTube 5 MAX v2, SampleTank 4 MAX…) open the product family's page, whose
    // headline price is the base edition's. The feed (USD on the sync runner) is right there, so an item
    // is only added when the page and the feed agree.
    requireHintMatch: true,
    pages: 2,
    max: 30
  },

  // Sample packs / presets: Native Instruments' own expansions (checked 2026-12-12). Only NI-made ones
  // (the store also sells third-party Leap packs) and only for NI software; the Akai MPC editions need
  // other makers' hardware and are left out. The title gets the product line, so the site files it under
  // Sample Packs & Presets from the title alone ("140 Bass" alone reads as a bass instrument).
  {
    name: 'Native Instruments (Expansions)',
    origin: 'https://www.native-instruments.com',
    collection: 'all',
    brand: 'Native Instruments',
    vendors: /^native instruments$/i,
    include: { tags: /^(?:maschine-expansions|massive-x-expansions|leap-expansions)$/i },
    excludeTitle: /\bbundle\b/i, // bundles add plugins ("Italo Disco Bundle": samples, loops and plugins)
    titleSuffix: [
      [/^massive-x-expansions$/i, 'Massive X Expansion'],
      [/^leap-expansions$/i, 'Leap Expansion'],
      [/^maschine-expansions$/i, 'Maschine Expansion']
    ],
    titleFromFeed: true,
    freebies: false, // NI's free products are already read by the source above
    pages: 6,
    max: 16 // content cap 12 (deal-order.js)
  }
];

// WooCommerce stores with a public Store API (/wp-json/wc/store/v1/products). Like the Shopify JSON,
// it only picks candidates; each one is priced again from its own product page before it is listed.
// Toontrack (checked 2026-12-12): only its sound expansions for its own instruments, by Toontrack's own
// categories (SDX for Superior Drummer, EZX for EZdrummer, EKX for EZkeys, EBX for EZbass). MIDI packs
// and EZmix presets are left out.
export const WOO_SOURCES = [
  {
    name: 'Toontrack',
    origin: 'https://www.toontrack.com',
    brand: 'Toontrack',
    lines: [
      ['sdx', 'SDX'],
      ['ezx', 'EZX'],
      ['ekx', 'EKX'],
      ['ebx', 'EBX']
    ],
    pages: 6,
    max: 16 // content cap 12 (deal-order.js)
  }
];

export function wooProductsUrl(source, page = 1) {
  return `${source.origin}/wp-json/wc/store/v1/products?on_sale=true&per_page=100&page=${page}`;
}

const decodeEntities = t => String(t || '')
  .replace(/&#0?38;|&amp;/g, '&').replace(/&#8211;|&ndash;/g, '–').replace(/&#8217;|&rsquo;/g, '’')
  .replace(/&#0?39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();

// Store API products -> sale candidates. Prices come in minor units with their currency; only USD counts.
// The lines take turns (SDX, EZX, EKX, EBX), deepest discount first within a line.
export function wooCandidatesFromProducts(products, source, { max = DEFAULT_MAX_PER_SOURCE } = {}) {
  const byLine = new Map(source.lines.map(([slug]) => [slug, []]));
  const seen = new Set();
  for (const p of Array.isArray(products) ? products : []) {
    if (!p || !p.permalink || !p.name || p.is_purchasable === false) continue;
    const slugs = (p.categories || []).map(c => String(c.slug || ''));
    const line = source.lines.find(([slug]) => slugs.includes(slug));
    if (!line) continue;
    const pr = p.prices || {};
    if (pr.currency_code !== 'USD') continue;
    const unit = 10 ** (Number(pr.currency_minor_unit) || 0);
    const sale = Number(pr.sale_price) / unit;
    const orig = Number(pr.regular_price) / unit;
    if (!(sale > 0) || !(orig > sale)) continue;
    const title = decodeEntities(p.name);
    if (EXCLUDE_TITLE_RX.test(title) || /\bbundle\b/i.test(title)) continue;
    const link = String(p.permalink).split('?')[0];
    if (seen.has(link)) continue;
    seen.add(link);
    byLine.get(line[0]).push({
      title,
      summary: [`${line[1]} sound expansion`, decodeEntities(String(p.short_description || '').replace(/<[^>]+>/g, ' ')).slice(0, 300)].join(' · '),
      link,
      feedName: source.name,
      brand: source.brand,
      hint: { sale_price: sale, original_price: orig, discount_rate: Math.floor(((orig - sale) / orig) * 100) },
      priority: false,
      titleFromFeed: true,
      staticPriced: true
    });
  }
  const queues = [...byLine.values()].map(q => q.sort((a, b) => b.hint.discount_rate - a.hint.discount_rate));
  const out = [];
  for (let i = 0; out.length < max && queues.some(q => i < q.length); i++) {
    for (const q of queues) if (q[i] && out.length < max) out.push(q[i]);
  }
  return out;
}

// Store tags that say what a film-score product is; passed to the classifier as the store's own words.
const FILM_TAG_RX = /^(?:cinematic|genre-cinematic|genre-orchestral|genre-ambient|orchestral|strings|brass|woodwinds?|choir|vocals?|percussion|drums|piano|keys|synth|pads?|textures?|ambient|sound-design|use-case-sound-design|trailer|hybrid|loops?|one-shots?|presets?|risers?|impacts?|hits?|foley|fx|sfx|kontakt|nks ready|virtual instrument|sample library)$/i;

export const LISTING_SOURCES = [
  {
    name: 'Soundtoys',
    url: 'https://www.soundtoys.com/products/',
    brand: 'Soundtoys',
    rx: /^https:\/\/www\.soundtoys\.com\/product\/[a-z0-9-]+\/?$/i,
    exclude: /\/product\/(?:upgrades|gift-card|academic-bundle)\b/i,
    max: 30
  },
  {
    name: 'Acustica Audio',
    url: 'https://www.acustica-audio.com/store',
    brand: 'Acustica Audio',
    rx: /^https:\/\/www\.acustica-audio\.com\/shop\/products\/[A-Za-z0-9_-]+$/,
    exclude: null,
    max: 30
  }
];

// Checked by hand on 2026-12-09 from this pipeline's browser; see docs/deal-sources.md.
export const BLOCKED_BRAND_SOURCES = [
  { brand: 'FabFilter', url: 'https://www.fabfilter.com/shop', status: 'no on-page sale price', reason: 'Prices are shown in a region-routed checkout (checkout.fabfilter.com) after a product is added; product pages carry no price.' },
  { brand: 'Neural DSP', url: 'https://neuraldsp.com/plugins', status: 'geo pricing, cart discounts', reason: 'Prices follow the visitor region (EUR here) and sales are applied in the cart, so the product page does not show the sale.' },
  { brand: 'Valhalla DSP', url: 'https://valhalladsp.com/shop/', status: 'no sales', reason: 'Fixed prices, no discounts; only the free plugins are curated.' },
  { brand: 'TONE3000', url: 'https://www.tone3000.com', status: 'free community library', reason: 'NAM captures/IRs are free uploads, not store deals; only the free Neural Amp Modeler plugin is curated.' },

  // Film score makers without an automatic source of their own (2026-12-09). Several of them are
  // covered through the Native Instruments store source (vendor list in SHOPIFY_SOURCES).
  { brand: 'Orchestral Tools', url: 'https://www.orchestraltools.com/store', status: 'covered via NI store', reason: 'Store is rendered by JavaScript with no products.json and no prices in the HTML; its sales (Metropolis Ark, Berlin series) are read from the Native Instruments store. Berlin Free Orchestra is curated as a freebie.' },
  { brand: 'Cinesamples', url: 'https://cinesamples.com', status: 'covered via NI store', reason: 'No public product feed (/products 404, no Shopify JSON); its libraries on sale in the Native Instruments store are collected there.' },
  { brand: 'ProjectSAM', url: 'https://projectsam.com', status: 'covered via NI store', reason: 'projectsam.com (no www) is not reachable from this pipeline (host not allowed); its libraries on sale in the Native Instruments store are collected there.' },
  { brand: 'Sonokinetic', url: 'https://www.sonokinetic.net/products/', status: 'covered via NI store', reason: 'Prices are converted from EUR for the visitor ($302.38) and sales are not struck through, so a sale cannot be told from the list price; collected from the Native Instruments store.' },
  { brand: 'Audiobro', url: 'https://audiobro.com', status: 'not reachable', reason: 'audiobro.com (no www) is not reachable from this pipeline (host not allowed); add the host, then check its store markup.' },
  { brand: 'Output', url: 'https://output.com/products', status: 'app shell, subscription', reason: 'The product pages are a JavaScript app shell (3.6 KB HTML) and most products are part of a subscription; Output deals come in through Plugin Boutique.' },
  { brand: 'Spectrasonics', url: 'https://www.spectrasonics.net', status: 'no direct sales', reason: 'Fixed prices, sold through dealers; the official site has no store prices or sales to read.' },
  { brand: 'Sample Logic', url: 'https://www.samplelogic.com/products/', status: 'parsed, no sale; titles unreliable', reason: 'The extractor reads the price (Ethno Fury $199, no sale) but some pages start with a marketing heading ("What is ARPOLOGY STRINGS?"), so titles need the listing text; semi-automatic until a sale appears.' },
  { brand: 'u-he', url: 'https://u-he.com/shop/', status: 'rare sales', reason: 'Fixed prices outside seasonal sales; the free TyrellN6 is curated. Zebra and Hive deals come in through Plugin Boutique.' },
  { brand: 'Best Service', url: 'https://www.bestservice.com/en/sale.html', status: 'JavaScript prices, EUR', reason: 'A reseller whose sale page fills prices with JavaScript in EUR; not collected.' }
];

const EXCLUDE_TITLE_RX = /\b(?:gift\s*card|subscription|membership|rent[-\s]*to[-\s]*own|upgrade|crossgrade|update\s+from|apollo|volt\b|uafx|interface|pedal|sphere\s+l22|hardware|academic|edu(?:cation)?\s+(?:version|license))\b/i;
const EXCLUDE_TYPE_RX = /\b(?:pick\s+any|hardware|gift|subscription|membership|interface|accessor)/i;
const EXCLUDE_TAG_RX = /^(?:discontinued|hide-from-search|hidden)$/i;

const toNum = v => {
  const n = Number.parseFloat(String(v ?? ''));
  return Number.isFinite(n) ? n : NaN;
};

export function productsJsonUrl(source, page = 1) {
  return `${source.origin}/collections/${source.collection}/products.json?limit=250&page=${page}`;
}

// Product line for a title, from the store's own tags (source.titleSuffix: [[tagRx, label], ...]).
function titleSuffixFor(source, tags) {
  for (const [rx, label] of source.titleSuffix || []) {
    if (tags.some(t => rx.test(String(t).trim()))) return label;
  }
  return '';
}

// products.json -> sale candidates, best first.
// Only the default (first) variant counts: that is the one the product page shows first.
export function shopifyCandidatesFromProducts(products, source, { max = DEFAULT_MAX_PER_SOURCE } = {}) {
  const out = [];
  const seen = new Set();
  for (const p of Array.isArray(products) ? products : []) {
    if (!p || !p.handle || !p.title) continue;
    const v = Array.isArray(p.variants) && p.variants[0];
    if (!v || v.available === false) continue;
    const sale = toNum(v.price);
    const orig = toNum(v.compare_at_price);
    if (!(sale > 0) || !(orig > sale)) continue;
    const tags = Array.isArray(p.tags) ? p.tags.map(String) : String(p.tags || '').split(/,\s*/);
    if (tags.some(t => EXCLUDE_TAG_RX.test(t.trim()))) continue;
    if (EXCLUDE_TYPE_RX.test(p.product_type || '')) continue;
    if (EXCLUDE_TITLE_RX.test(p.title)) continue;
    if (source.excludeTitle && source.excludeTitle.test(p.title)) continue;
    if (source.include && source.include.tags && !tags.some(t => source.include.tags.test(t.trim()))) continue;
    if (source.exclude && source.exclude.tags && tags.some(t => source.exclude.tags.test(t.trim()))) continue;
    const vendor = String(p.vendor || '').trim();
    if (source.vendors && !source.vendors.test(vendor)) continue;

    const link = `${source.origin}/products/${p.handle}`;
    if (seen.has(link)) continue;
    seen.add(link);

    const alias = source.vendorAlias && source.vendorAlias[vendor.toLowerCase()];
    const brand = source.brand || alias || vendor || source.name;
    const suffix = titleSuffixFor(source, tags);
    const baseTitle = String(p.title).trim();
    const title = suffix && !baseTitle.toLowerCase().includes(suffix.toLowerCase()) ? `${baseTitle} (${suffix})` : baseTitle;
    const typeTags = tags.filter(t => /^(?:category|type|instrument|effect)/i.test(t) || (source.tagSummary && FILM_TAG_RX.test(t.trim())))
      .map(t => (source.tagSummary ? `tag:${t.trim()}` : t)).join(' ');
    out.push({
      title,
      line: suffix,
      publishedAt: Date.parse(p.published_at || p.created_at || '') || 0,
      summary: [p.product_type, typeTags, String(p.body_html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 300)].filter(Boolean).join(' · '),
      link,
      feedName: source.name,
      brand,
      hint: { sale_price: sale, original_price: orig, discount_rate: Math.floor(((orig - sale) / orig) * 100) },
      priority: !!(source.priority && source.priority.test(`${p.title} ${p.vendor || ''}`)),
      titleFromFeed: !!source.titleFromFeed,
      requireHintMatch: !!source.requireHintMatch,
      reseller: !!source.reseller
    });
  }

  out.sort((a, b) => b.hint.discount_rate - a.hint.discount_rate || b.hint.original_price - a.hint.original_price);
  if (source.titleSuffix) {
    // Expansions mostly share one sale price: newest first, then the product lines take turns
    // (Maschine, Massive X, Leap), so a run of one line in name order does not fill the source.
    out.sort((a, b) => b.hint.discount_rate - a.hint.discount_rate || b.publishedAt - a.publishedAt);
    const lines = new Map();
    for (const c of out) { if (!lines.has(c.line)) lines.set(c.line, []); lines.get(c.line).push(c); }
    const queues = [...lines.values()];
    out.length = 0;
    for (let i = 0; queues.some(q => i < q.length); i++) for (const q of queues) if (q[i]) out.push(q[i]);
  }
  // Same rules as the sync's diversity gate (deal-order.js), inside one store: at most a few items of
  // one product line (eight "Mosaic" add-ons at the same discount would otherwise fill the source),
  // no upgrade-only offers, no second listing of one product.
  const gate = createDiversityGate([], { brandMax: Infinity });
  const picked = [];
  const take = c => {
    const item = { brand: c.brand, title: c.title, is_free: false };
    if (gate.check(item)) return;
    gate.add(item);
    picked.push(c);
  };
  const pmax = Math.min(source.priorityMax || 0, max);
  for (const c of out) if (c.priority && picked.length < pmax) take(c);
  for (const c of out) {
    if (picked.length >= max) break;
    if (!picked.includes(c)) take(c);
  }
  return picked;
}

// Free products a maker store lists at $0 (8Dio "Free" range, Native Instruments free instruments).
// The $0 price alone is not enough (stores park bundle parts at $0): the product must also be marked
// free by a "free" tag, a FREE product type or "Free" in its name. Players/hosts, utilities and
// expansions for a paid synth are left out. These are only candidates: the sync still applies the
// freebie rules (lib/freebies.js) and opens each page before listing it.
const FREE_TAG_RX = /^free$/i;
const FREE_EXCLUDE_TITLE_RX = /\b(?:player|kontrol|utility|mapping|update|demo|trial|gift\s*card)\b/i;
const FREE_EXCLUDE_TYPE_RX = /\badd[-\s]?on\b/i;
const FREE_EXCLUDE_TAG_RX = /expansion/i;

export function shopifyFreebiesFromProducts(products, source, { max = 4 } = {}) {
  const out = [];
  const seen = new Set();
  for (const p of Array.isArray(products) ? products : []) {
    if (!p || !p.handle || !p.title) continue;
    const v = Array.isArray(p.variants) && p.variants[0];
    if (!v || v.available === false) continue;
    if (toNum(v.price) !== 0) continue;
    const tags = (Array.isArray(p.tags) ? p.tags.map(String) : String(p.tags || '').split(/,\s*/)).map(t => t.trim());
    const markedFree = tags.some(t => FREE_TAG_RX.test(t)) || /^free$/i.test(String(p.product_type || '').trim()) || /\bfree\b/i.test(p.title);
    if (!markedFree) continue;
    if (tags.some(t => EXCLUDE_TAG_RX.test(t) || FREE_EXCLUDE_TAG_RX.test(t))) continue;
    if (FREE_EXCLUDE_TITLE_RX.test(p.title) || EXCLUDE_TITLE_RX.test(p.title)) continue;
    if (FREE_EXCLUDE_TYPE_RX.test(p.product_type || '')) continue;
    const vendor = String(p.vendor || '').trim();
    if (source.vendors && !source.vendors.test(vendor)) continue;
    const url = `${source.origin}/products/${p.handle}`;
    if (seen.has(url)) continue;
    seen.add(url);
    const alias = source.vendorAlias && source.vendorAlias[vendor.toLowerCase()];
    out.push({
      brand: source.brand || alias || vendor || source.name,
      title: String(p.title).trim(),
      url,
      kind: 'permanent',
      summary: [p.product_type, tags.filter(t => FILM_TAG_RX.test(t)).map(t => `tag:${t}`).join(' '),
        String(p.body_html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 300)].filter(Boolean).join(' · '),
      feedName: source.name,
      auto: true,
      // newest first, so a store's new freebie is offered before the ones seen in earlier syncs
      publishedAt: Date.parse(p.published_at || p.created_at || '') || 0
    });
  }
  out.sort((a, b) => b.publishedAt - a.publishedAt);
  return out.slice(0, max);
}

// One product sold in two stores (Heavyocity "Gravity" on heavyocity.com and in the Native Instruments
// store): keep the first one, i.e. the maker's own store (SHOPIFY_SOURCES lists makers before resellers).
export function productKey(brand, title) {
  return `${String(brand || '').toLowerCase().replace(/\s+(?:media|audio|sampling)$/, '').replace(/[^a-z0-9]+/g, '')}|${String(title || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()}`;
}

// A reseller may list the product under another vendor name (Heavyocity "Damage" is sold as
// "Native Instruments" in the NI store), so a reseller candidate is also dropped when any maker-store
// candidate has the same product name.
export function dedupeCandidatesByProduct(cands) {
  const list = Array.isArray(cands) ? cands : [];
  const titleOnly = t => productKey('', t);
  const makerTitles = new Set(list.filter(c => !c.reseller).map(c => titleOnly(c.title)));
  const seen = new Set();
  const out = [];
  for (const c of list) {
    const k = productKey(c.brand, c.title);
    if (seen.has(k)) continue;
    if (c.reseller && makerTitles.has(titleOnly(c.title))) continue;
    seen.add(k);
    out.push(c);
  }
  return out;
}

// Rendered listing anchors -> candidate links for one listing source.
export function listingCandidatesFromAnchors(anchors, source) {
  const out = [];
  const seen = new Set();
  for (const a of Array.isArray(anchors) ? anchors : []) {
    const href = String((a && a.href) || '').split('#')[0].split('?')[0];
    if (!href || !source.rx.test(href)) continue;
    if (source.exclude && source.exclude.test(href)) continue;
    const key = href.replace(/\/+$/, '').toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const slug = href.replace(/\/+$/, '').split('/').pop();
    const text = String((a && a.text) || '').replace(/\s+/g, ' ').trim();
    const title = text && text.length >= 3 && text.length <= 80 && !/[$€£]\s?\d|^(?:buy|add|learn|more|shop)\b/i.test(text)
      ? text
      : slug.replace(/[-_]+/g, ' ').replace(/\b\w/g, ch => ch.toUpperCase());
    out.push({ title, summary: title, link: href, feedName: source.name, brand: source.brand, hint: null, priority: false });
    if (out.length >= (source.max || DEFAULT_MAX_PER_SOURCE)) break;
  }
  return out;
}

// When the rendered page and the store JSON disagree on the sale price, the page wins (it is what the
// shopper sees); this only reports how far apart they are, for the sync log.
export function hintMismatch(hint, verified) {
  if (!hint || !verified) return null;
  const d = Math.abs(Number(hint.sale_price) - Number(verified.sale_price));
  if (!(d >= 0.05)) return null;
  return `store JSON ${hint.sale_price}/${hint.original_price} vs page ${verified.sale_price}/${verified.original_price}`;
}

// Browser-side collection. `browser` is a Playwright browser; failures are logged and skipped.
// freebies: optional array; free products found in the same store feeds are pushed into it.
export async function discoverBrandStoreCandidates(browser, { max = DEFAULT_MAX_PER_SOURCE, log = console, freebies = null } = {}) {
  if (!browser) return [];
  const found = [];
  for (const source of SHOPIFY_SOURCES) {
    let page = null;
    try {
      page = await browser.newPage({ userAgent: UA });
      const products = [];
      for (let n = 1; n <= (source.pages || 4); n++) {
        const url = productsJsonUrl(source, n);
        let resp = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 25000 });
        // A store can refuse one runner for a while (403/429/5xx); wait and try that page once more.
        if (resp && [403, 429, 500, 502, 503, 504].includes(resp.status())) {
          log.warn(`[DISCOVER] ${source.name}: page ${n} answered ${resp.status()}, retrying in 20 s`);
          await page.waitForTimeout(20000);
          resp = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 25000 });
        }
        if (!resp || !resp.ok()) {
          log.warn(`[DISCOVER] ${source.name}: page ${n} answered ${resp ? resp.status() : 'no response'}; stopping this store`);
          break;
        }
        let json = null;
        try { json = JSON.parse(await resp.text()); } catch { json = null; }
        const batch = json && Array.isArray(json.products) ? json.products : [];
        products.push(...batch);
        if (batch.length < 250) break;
      }
      const cands = shopifyCandidatesFromProducts(products, source, { max: Math.min(source.max || max, max * 2) });
      log.log(`[DISCOVER] ${source.name}: ${products.length} products, ${cands.length} sale candidates`);
      found.push(...cands);
      if (Array.isArray(freebies) && source.freebies !== false) {
        const free = shopifyFreebiesFromProducts(products, source);
        if (free.length) log.log(`[DISCOVER] ${source.name}: ${free.length} free products to check`);
        freebies.push(...free);
      }
    } catch (e) {
      log.warn(`[DISCOVER] ${source.name} failed:`, e && e.message ? e.message : e);
    } finally {
      if (page) await page.close().catch(() => {});
    }
  }

  for (const source of WOO_SOURCES) {
    let page = null;
    try {
      page = await browser.newPage({ userAgent: UA });
      const products = [];
      for (let n = 1; n <= (source.pages || 4); n++) {
        const resp = await page.goto(wooProductsUrl(source, n), { waitUntil: 'domcontentloaded', timeout: 30000 });
        if (!resp || !resp.ok()) {
          log.warn(`[DISCOVER] ${source.name}: page ${n} answered ${resp ? resp.status() : 'no response'}; stopping this store`);
          break;
        }
        let json = null;
        try { json = JSON.parse(await resp.text()); } catch { json = null; }
        const batch = Array.isArray(json) ? json : [];
        products.push(...batch);
        if (batch.length < 100) break;
      }
      const cands = wooCandidatesFromProducts(products, source, { max: Math.min(source.max || max, max * 2) });
      log.log(`[DISCOVER] ${source.name}: ${products.length} products on sale, ${cands.length} expansion candidates`);
      found.push(...cands);
    } catch (e) {
      log.warn(`[DISCOVER] ${source.name} failed:`, e && e.message ? e.message : e);
    } finally {
      if (page) await page.close().catch(() => {});
    }
  }

  for (const source of LISTING_SOURCES) {
    let page = null;
    try {
      page = await browser.newPage({ userAgent: UA });
      await page.goto(source.url, { waitUntil: 'networkidle', timeout: 30000 }).catch(() => {});
      await page.waitForTimeout(2000);
      const anchors = await page.evaluate(() => Array.from(document.querySelectorAll('a[href]')).map(a => ({
        href: a.href || '',
        text: (a.innerText || a.textContent || '').replace(/\s+/g, ' ').trim()
      })));
      const cands = listingCandidatesFromAnchors(anchors, { ...source, max: Math.min(source.max || max, max * 2) });
      log.log(`[DISCOVER] ${source.name}: ${cands.length} product links`);
      found.push(...cands);
    } catch (e) {
      log.warn(`[DISCOVER] ${source.name} failed:`, e && e.message ? e.message : e);
    } finally {
      if (page) await page.close().catch(() => {});
    }
  }
  const unique = dedupeCandidatesByProduct(found);
  if (unique.length < found.length) log.log(`[DISCOVER] ${found.length - unique.length} duplicate products across stores skipped (maker store kept)`);
  return unique;
}

// Hosts whose candidates must be priced from the rendered page (never from feed text).
// Hosts priced from the product page's plain HTML (the store's own price block), not the rendered page:
// Toontrack fills its rendered panel from an API, but the HTML already carries "Regular USD 89 · Sale USD 71".
export const STATIC_VERIFIED_HOST_RX = /(?:^|\/\/)(?:www\.)?toontrack\.com\//i;

export const RENDER_VERIFIED_HOST_RX = /pluginboutique\.com|ikmultimedia\.com|waves\.com|arturia\.com|spitfireaudio\.com|uaudio\.com|plugin-alliance\.com|izotope\.com|soundtoys\.com|acustica-audio\.com|heavyocity\.com|8dio\.com|native-instruments\.com/i;
