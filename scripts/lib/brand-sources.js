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
    priorityMax: 5
  },
  {
    name: 'Plugin Alliance',
    origin: 'https://www.plugin-alliance.com',
    collection: 'all-products',
    brand: null // the product's vendor (Brainworx, SPL, Lindell Audio, ...)
  },
  {
    name: 'iZotope',
    origin: 'https://www.izotope.com',
    collection: 'all',
    brand: 'iZotope'
  }
];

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
  { brand: 'TONE3000', url: 'https://www.tone3000.com', status: 'free community library', reason: 'NAM captures/IRs are free uploads, not store deals; only the free Neural Amp Modeler plugin is curated.' }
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

    const link = `${source.origin}/products/${p.handle}`;
    if (seen.has(link)) continue;
    seen.add(link);

    const brand = source.brand || String(p.vendor || '').trim() || source.name;
    const typeTags = tags.filter(t => /^(?:category|type|instrument|effect)/i.test(t)).join(' ');
    out.push({
      title: String(p.title).trim(),
      summary: [p.product_type, typeTags, String(p.body_html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 300)].filter(Boolean).join(' · '),
      link,
      feedName: source.name,
      brand,
      hint: { sale_price: sale, original_price: orig, discount_rate: Math.floor(((orig - sale) / orig) * 100) },
      priority: !!(source.priority && source.priority.test(`${p.title} ${p.vendor || ''}`))
    });
  }

  out.sort((a, b) => b.hint.discount_rate - a.hint.discount_rate || b.hint.original_price - a.hint.original_price);
  const picked = [];
  const pmax = Math.min(source.priorityMax || 0, max);
  for (const c of out) if (c.priority && picked.length < pmax) picked.push(c);
  for (const c of out) {
    if (picked.length >= max) break;
    if (!picked.includes(c)) picked.push(c);
  }
  return picked;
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
export async function discoverBrandStoreCandidates(browser, { max = DEFAULT_MAX_PER_SOURCE, log = console } = {}) {
  if (!browser) return [];
  const found = [];
  for (const source of SHOPIFY_SOURCES) {
    let page = null;
    try {
      page = await browser.newPage({ userAgent: UA });
      const products = [];
      for (let n = 1; n <= 4; n++) {
        const resp = await page.goto(productsJsonUrl(source, n), { waitUntil: 'domcontentloaded', timeout: 25000 });
        if (!resp || !resp.ok()) break;
        let json = null;
        try { json = JSON.parse(await resp.text()); } catch { json = null; }
        const batch = json && Array.isArray(json.products) ? json.products : [];
        products.push(...batch);
        if (batch.length < 250) break;
      }
      const cands = shopifyCandidatesFromProducts(products, source, { max });
      log.log(`[DISCOVER] ${source.name}: ${products.length} products, ${cands.length} sale candidates`);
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
  return found;
}

// Hosts whose candidates must be priced from the rendered page (never from feed text).
export const RENDER_VERIFIED_HOST_RX = /pluginboutique\.com|waves\.com|arturia\.com|spitfireaudio\.com|uaudio\.com|plugin-alliance\.com|izotope\.com|soundtoys\.com|acustica-audio\.com/i;
