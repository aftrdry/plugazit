// Does a deal's store link still open that product's own page?
// Stores rarely answer 404 for a removed product: Plugin Boutique sends a 302 to its home page,
// Shopify stores send /products/x to /collections/all, others land on a search or category list.
// A link that ends anywhere but a product page is "off-product": the deal must not be listed with it.

const BROWSER_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const hostKey = h => String(h || '').toLowerCase().replace(/^www\./, '');
const cleanPath = p => (String(p || '/').replace(/\/+$/, '') || '/').toLowerCase();

// Locale prefixes stores put in front of every path (/en, /en-us, /ko-kr, /jp).
const LOCALE_SEGMENT_RX = /^\/[a-z]{2}(?:[-_][a-z]{2})?(?=\/|$)/i;
const stripLocale = p => cleanPath(p).replace(LOCALE_SEGMENT_RX, '') || '/';

// Paths that are lists, searches or error pages, never one product.
const LISTING_PATH_RX = /^\/(?:search|s|shop|store|products?|collections?(?:\/[^/]+)?|categor(?:y|ies)(?:\/.*)?|bundles|deals|sale|specials|offers|manufacturers?(?:\/.*)?|brands?(?:\/.*)?|catalog(?:\/.*)?|plugins?|plug-ins|instruments|effects|404|not-found|page-not-found|error)\/?$/i;
const NOT_FOUND_TITLE_RX = /\b(?:404|page not found|not found|no longer available|product (?:is )?unavailable|seite nicht gefunden)\b/i;

// Store-specific product page shapes: when the link started as one of these, it has to end as one.
const PRODUCT_PATH_RULES = [
  { host: /(^|\.)pluginboutique\.com$/i, rx: /^\/product\/[^/]+\/[^/]+\/\d+-/i },
  { host: /(^|\.)plugin-alliance\.com$/i, rx: /\/products\/[^/]+/i },
  { host: /(^|\.)(heavyocity|8dio|ikmultimedia|spitfireaudio|uaudio)\.com$/i, rx: /\/products\/[^/]+/i },
  { host: /(^|\.)toontrack\.com$/i, rx: /\/product\/[^/]+/i },
  { host: /(^|\.)acustica-audio\.com$/i, rx: /\/products\/[^/]+/i },
  { host: /(^|\.)native-instruments\.com$/i, rx: /\/products\/.+/i }
];

function parse(url) {
  try { return new URL(String(url || '').trim()); } catch { return null; }
}

// Pure: where a request ended -> verdict. `title` is the landing page's <title>, when read.
export function classifyLanding(originalUrl, finalUrl, status, title = '') {
  const from = parse(originalUrl);
  const to = parse(finalUrl);
  if (!from) return { ok: false, reason: 'bad-url' };
  if (status === 404 || status === 410) return { ok: false, reason: `http-${status}` };
  if (!to) return { ok: false, reason: 'bad-redirect' };
  if (!(status >= 200 && status < 300)) return { ok: null, reason: `http-${status}` }; // can't tell: leave alone

  const fromPath = stripLocale(from.pathname);
  const toPath = stripLocale(to.pathname);
  // A link that pointed at a page must not end on the home page or a list.
  if (fromPath !== '/' && toPath === '/') return { ok: false, reason: 'redirected-home' };
  if (hostKey(from.hostname) !== hostKey(to.hostname) && !sameSite(from.hostname, to.hostname)) {
    return { ok: false, reason: 'redirected-offsite' };
  }
  if (fromPath !== toPath && LISTING_PATH_RX.test(toPath)) return { ok: false, reason: 'redirected-listing' };
  // /products/foo -> /products or /collections/x/products/foo -> /collections/x: landed on a parent list.
  if (fromPath !== toPath && toPath.length < fromPath.length && fromPath.startsWith(`${toPath}/`)) {
    return { ok: false, reason: 'redirected-parent' };
  }
  const rule = PRODUCT_PATH_RULES.find(r => r.host.test(from.hostname));
  if (rule && rule.rx.test(from.pathname) && !rule.rx.test(to.pathname)) {
    return { ok: false, reason: 'left-product-page' };
  }
  if (title && NOT_FOUND_TITLE_RX.test(title)) return { ok: false, reason: 'not-found-page' };
  return { ok: true, reason: fromPath === toPath ? 'product-page' : 'moved-product-page' };
}

// izotope.com <-> www.izotope.com, shop.x.com <-> x.com.
function sameSite(a, b) {
  const base = h => hostKey(h).split('.').slice(-2).join('.');
  return base(a) === base(b);
}

// Follows redirects by hand so the whole hop chain is known. Network errors give ok: null (unknown).
export async function checkStoreLink(url, { fetchImpl = fetch, timeoutMs = 12000, maxHops = 8 } = {}) {
  let current = String(url || '').trim();
  const hops = [];
  for (let i = 0; i <= maxHops; i++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let res;
    try {
      res = await fetchImpl(current, {
        redirect: 'manual',
        signal: controller.signal,
        headers: { 'User-Agent': BROWSER_UA, Accept: 'text/html,application/xhtml+xml,*/*;q=0.8', 'Accept-Language': 'en-US,en;q=0.9' }
      });
    } catch (e) {
      clearTimeout(timer);
      return { ok: null, reason: 'network-error', finalUrl: current, status: 0, hops };
    }
    clearTimeout(timer);
    const status = res.status;
    hops.push({ url: current, status });
    if (status >= 300 && status < 400) {
      const loc = res.headers.get('location');
      if (!loc) return { ...classifyLanding(url, current, status), finalUrl: current, status, hops };
      current = new URL(loc, current).toString();
      continue;
    }
    let title = '';
    if (status >= 200 && status < 300) {
      try {
        const html = (await res.text()).slice(0, 200000);
        title = (html.match(/<title[^>]*>([^<]*)<\/title>/i) || [])[1] || '';
      } catch { /* body unreadable: judge by the URL alone */ }
    }
    return { ...classifyLanding(url, current, status, title.trim()), finalUrl: current, status, title: title.trim(), hops };
  }
  return { ok: false, reason: 'redirect-loop', finalUrl: current, status: 0, hops };
}
