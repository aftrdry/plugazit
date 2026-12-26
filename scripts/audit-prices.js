import {
  extractPricesFromRenderedPage,
  extractPricesFromStaticHtml,
  isRenderedPageEmpty,
  cleanPriceHistory,
  discountRate,
  withStoreCurrencyHint,
  round2,
  MIN_PAID_SALE_PRICE as MIN_VALID_SALE_USD,
  MAX_VALID_PRICE_USD
} from './lib/price-extract.js';
import { checkStoreLink, classifyLanding } from './lib/store-link.js';

let playwrightBrowser = null;
let playwrightInitTried = false;

function normalizeSupabaseUrl(rawUrl) {
  let u = String(rawUrl || '').trim();
  u = u.replace(/\/+$/, '');
  u = u.replace(/\/rest\/v1$/i, '');
  return u;
}

function isJunkCommentOrNonProduct(title, url) {
  const t = String(title || '').trim();
  const u = String(url || '').trim();
  if (/^by:\s+/i.test(t)) return true;
  if (/#comment-/i.test(u)) return true;
  return false;
}

function is404StoreHtml(html) {
  if (!html) return false;
  return /404 Drum Kit|Page not found/i.test(html);
}

async function fetchHtml(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9'
      }
    });
    if (res.status === 404) return '__HTTP_404__';
    if (!res.ok) return null;
    // A removed product often redirects to the home page, whose prices belong to other products.
    if (res.redirected && classifyLanding(url, res.url, res.status).ok === false) return null;
    return (await res.text()).slice(0, 450000);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// Shared extractor result -> the shape this audit writes back (original = sale when the page shows none).
// Keeps the extractor's rate, which is the store's own badge when the page shows one.
function toAuditPrices(prices, source) {
  if (!prices || !(prices.sale_price >= MIN_VALID_SALE_USD)) return null;
  const sale = round2(prices.sale_price);
  const orig = prices.original_price && prices.original_price > sale ? round2(prices.original_price) : sale;
  const rate = orig > sale ? (Number(prices.discount_rate) > 0 ? Number(prices.discount_rate) : discountRate(orig, sale)) : 0;
  return {
    sale_price: sale,
    original_price: orig,
    discount_rate: rate,
    ends_at: prices.ends_at || null,
    // 'page': read from the rendered purchase panel, where one price and nothing struck
    // through really means "not on sale". 'tags': a price tag without an original price,
    // which does not prove there is no discount.
    source
  };
}

const EMPTY_PAGE = '__EMPTY_PAGE__';

// One launch shared by all rows; rows are audited in parallel, so concurrent callers await the same launch.
let playwrightLaunch = null;
async function getPlaywrightBrowser() {
  if (playwrightBrowser) return playwrightBrowser;
  if (!playwrightLaunch) {
    playwrightInitTried = true;
    playwrightLaunch = (async () => {
      try {
        const pw = await import('playwright');
        playwrightBrowser = await pw.chromium.launch({ headless: true });
        return playwrightBrowser;
      } catch {
        return null;
      }
    })();
  }
  return playwrightLaunch;
}

// Rows are independent (each reads its own store page and patches only its own id), so they run in
// parallel: AUDIT_CONCURRENCY at once, at most AUDIT_PER_HOST on the same store so no shop is hammered.
const AUDIT_CONCURRENCY = Math.max(1, Number(process.env.AUDIT_CONCURRENCY) || 6);
const AUDIT_PER_HOST = Math.max(1, Number(process.env.AUDIT_PER_HOST) || 2);

function hostOf(url) {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; }
}

async function runPool(items, keyOf, worker) {
  const active = new Map();
  const queue = items.slice();
  let running = 0;
  return new Promise((resolve, reject) => {
    const pump = () => {
      if (!queue.length && running === 0) return resolve();
      for (let i = 0; i < queue.length && running < AUDIT_CONCURRENCY; ) {
        const key = keyOf(queue[i]);
        if ((active.get(key) || 0) >= AUDIT_PER_HOST) { i++; continue; }
        const item = queue.splice(i, 1)[0];
        active.set(key, (active.get(key) || 0) + 1);
        running++;
        Promise.resolve().then(() => worker(item)).then(() => {
          active.set(key, active.get(key) - 1);
          running--;
          pump();
        }, reject);
      }
    };
    pump();
  });
}

async function extractPricesWithHeadlessBrowser(url) {
  const browser = await getPlaywrightBrowser();
  if (!browser) return null;
  let page = null;
  try {
    page = await browser.newPage({
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
    });
    await page.goto(withStoreCurrencyHint(url), { waitUntil: 'networkidle', timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(1500);
    // Never read prices off the page a dead link landed on (home page, list, search).
    if (classifyLanding(url, page.url(), 200).ok === false) return null;
    const renderedHtml = await page.content();
    if (is404StoreHtml(renderedHtml)) return '__HTTP_404__';
    if (await isRenderedPageEmpty(page)) return EMPTY_PAGE;

    // Same rule as sync-deals.js: the struck-through price is never the sale price.
    const fromDom = await extractPricesFromRenderedPage(page, url);
    if (fromDom) return toAuditPrices(fromDom, 'page');

    return toAuditPrices(extractPricesFromStaticHtml(renderedHtml), 'tags');
  } catch {
    return null;
  } finally {
    if (page) await page.close().catch(() => {});
  }
}

async function auditAllPrices() {
  const baseUrl = normalizeSupabaseUrl(process.env.SUPABASE_URL);
  const serviceKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

  if (!baseUrl || !serviceKey) {
    console.log('Skipping DB price audit: SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is not set.');
    return;
  }

  const listRes = await fetch(`${baseUrl}/rest/v1/deals?select=id,title,brand,sale_price,original_price,discount_rate,is_free,source_url,affiliate_url,price_history,is_active,expires_at&limit=1000`, {
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`
    }
  });

  if (!listRes.ok) {
    throw new Error(`Failed to fetch deals (${listRes.status}): ${await listRes.text()}`);
  }

  const rows = await listRes.json();
  if (!Array.isArray(rows)) return;

  console.log(`Loaded ${rows.length} deal rows from Supabase for automated price audit.`);
  const todayIsoDate = new Date().toISOString().slice(0, 10);

  let checked = 0;
  let deletedJunk = 0;
  let needsManual = 0;
  let mismatches = 0;
  let updated = 0;
  let deactivated = 0;

  const patchRow = async (id, body) => {
    const res = await fetch(`${baseUrl}/rest/v1/deals?id=eq.${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal'
      },
      body: JSON.stringify({ ...body, updated_at: new Date().toISOString() })
    });
    if (!res.ok) console.error(`Failed to patch row ${id}: ${res.status} ${await res.text()}`);
    return res.ok;
  };

  try {
    const targetOf = row => String(row.affiliate_url || row.source_url || '').trim();
    const auditRow = async (row) => {
      const targetUrl = String(row.affiliate_url || row.source_url || '').trim();
      if (isJunkCommentOrNonProduct(row.title, targetUrl)) {
        await fetch(`${baseUrl}/rest/v1/deals?id=eq.${encodeURIComponent(row.id)}`, {
          method: 'DELETE',
          headers: {
            apikey: serviceKey,
            Authorization: `Bearer ${serviceKey}`
          }
        });
        deletedJunk++;
        console.log(`[DELETED JUNK] "${row.title}" (${targetUrl})`);
        return;
      }

      if (row.is_active === false) return;
      if (!/^https?:\/\//i.test(targetUrl)) return;

      // The store link must still open this product's page. Stores rarely answer 404 for a removed
      // product: Plugin Boutique sends it to its home page. Deactivate (reversible), never delete.
      const link = await checkStoreLink(targetUrl);
      if (link.ok === false) {
        if (await patchRow(row.id, { is_active: false })) deactivated++;
        console.log(`[DEACTIVATED OFF-PRODUCT LINK] "${row.title}" (${targetUrl} -> ${link.finalUrl}, ${link.reason})`);
        return;
      }
      if (row.is_free) return;

      checked++;
      const dbSale = round2(Number(row.sale_price) || 0);
      const dbOrig = round2(Number(row.original_price) || 0);
      const dbRate = Number(row.discount_rate) || 0;

      const html = await fetchHtml(withStoreCurrencyHint(targetUrl));
      if (html === '__HTTP_404__' || is404StoreHtml(html)) {
        await fetch(`${baseUrl}/rest/v1/deals?id=eq.${encodeURIComponent(row.id)}`, {
          method: 'DELETE',
          headers: {
            apikey: serviceKey,
            Authorization: `Bearer ${serviceKey}`
          }
        });
        deletedJunk++;
        console.log(`[DELETED 404] "${row.title}" (${targetUrl})`);
        return;
      }

      let live = html ? toAuditPrices(extractPricesFromStaticHtml(html), 'tags') : null;

      const usesDynamicDom = /pluginboutique\.com|spitfireaudio\.com/i.test(targetUrl);
      // The browser also reads the end date ("until Jan 05"), so use it whenever the plain fetch had none.
      if (usesDynamicDom || !live || live.original_price <= live.sale_price || !live.ends_at) {
        const browserLive = await extractPricesWithHeadlessBrowser(targetUrl);
        if (browserLive === '__HTTP_404__') {
          await fetch(`${baseUrl}/rest/v1/deals?id=eq.${encodeURIComponent(row.id)}`, {
            method: 'DELETE',
            headers: {
              apikey: serviceKey,
              Authorization: `Bearer ${serviceKey}`
            }
          });
          deletedJunk++;
          console.log(`[DELETED 404 BROWSER] "${row.title}" (${targetUrl})`);
          return;
        }
        if (browserLive === EMPTY_PAGE) {
          // The product page renders with no content: the product is gone. Reversible, unlike a delete.
          if (await patchRow(row.id, { is_active: false })) deactivated++;
          console.log(`[DEACTIVATED EMPTY PAGE] "${row.title}" (${targetUrl})`);
          return;
        }
        if (browserLive && browserLive.sale_price >= MIN_VALID_SALE_USD) {
          // A sale pair from the store's own price tags (plain fetch) wins over the rendered page,
          // which also shows other products' prices; then the browser only adds the end date.
          const staticHasPair = live && live.original_price > live.sale_price;
          if (usesDynamicDom || !staticHasPair) live = browserLive;
          else if (browserLive.ends_at && Math.abs(browserLive.sale_price - live.sale_price) < 0.05) live = { ...live, ends_at: browserLive.ends_at };
        }
      }

      if (!live || live.sale_price < MIN_VALID_SALE_USD) {
        if (dbSale < MIN_VALID_SALE_USD || dbOrig <= 0) {
          needsManual++;
          console.log(`[NEEDS VERIFICATION] "${row.title}" | DB: sale=${dbSale}, orig=${dbOrig} | url=${targetUrl}`);
        }
        return;
      }

      const nextSale = live.sale_price;
      const nextOrig = live.original_price && live.original_price > nextSale ? live.original_price : nextSale;
      const nextRate = nextOrig > nextSale ? live.discount_rate : 0;
      const nextHist = cleanPriceHistory(row.price_history, nextSale, nextOrig, todayIsoDate);
      const histChanged = JSON.stringify(row.price_history || []) !== JSON.stringify(nextHist);

      if (nextRate === 0 && live.source !== 'page') {
        // Only a price tag, no original price: can't tell whether the sale ended. Leave the row alone.
        needsManual++;
        console.log(`[NEEDS VERIFICATION] "${row.title}" | page price ${nextSale}, no original price found | url=${targetUrl}`);
        return;
      }
      if (nextRate === 0) {
        // The purchase panel shows one price and nothing struck through: not a deal any more.
        if (await patchRow(row.id, { sale_price: nextSale, original_price: nextOrig, discount_rate: 0, price_history: nextHist, is_active: false })) deactivated++;
        console.log(`[DEACTIVATED NO DISCOUNT] "${row.title}" | store price ${nextSale} (${targetUrl})`);
        return;
      }

      // The store's own end date replaces the default 14-day guess.
      const nextExpires = live.ends_at || null;
      const expiresChanged = !!nextExpires && (!row.expires_at || Math.abs(Date.parse(row.expires_at) - Date.parse(nextExpires)) > 60 * 1000);

      if (Math.abs(dbSale - nextSale) >= 0.05 || Math.abs(dbOrig - nextOrig) >= 0.05 || dbRate !== nextRate || histChanged || expiresChanged) {
        mismatches++;
        console.log(
          `[MISMATCH] "${row.title}" | DB: sale=${dbSale}, orig=${dbOrig} (${dbRate}%)${expiresChanged ? `, ends=${row.expires_at}` : ''} -> FIX: sale=${nextSale}, orig=${nextOrig} (${nextRate}%)${expiresChanged ? `, ends=${nextExpires}` : ''}`
        );

        const ok = await patchRow(row.id, {
          sale_price: nextSale,
          original_price: nextOrig,
          discount_rate: nextRate,
          price_history: nextHist,
          ...(expiresChanged ? { expires_at: nextExpires } : {})
        });
        if (ok) updated++;
      }
    };
    await runPool(rows, row => hostOf(targetOf(row)), auditRow);

    console.log(`Audit complete. Deleted junk: ${deletedJunk}, Checked: ${checked}, Needs verification: ${needsManual}, Mismatches: ${mismatches}, Updated: ${updated}, Deactivated: ${deactivated}`);
  } finally {
    if (playwrightBrowser) {
      await playwrightBrowser.close().catch(() => {});
    }
  }
}

auditAllPrices()
  .then(() => process.exit(0))
  .catch(err => {
    console.error('Price audit failed:', err);
    process.exit(1);
  });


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

async function deactivateNonStandardOrBrokenDeals() {
  if (typeof supabaseClient === "undefined" || !supabaseClient) return;
  try {
    const { data, error } = await supabaseClient.from("deals").select("id, title, brand, source_url, affiliate_url, sale_price, original_price, is_free");
    if (error || !Array.isArray(data)) return;
    for (const row of data) {
      const url = row.affiliate_url || row.source_url || "";
      const keep = isStandardDealCandidate(row.title, row.brand, url);
      const sale = Number(row.sale_price);
      const orig = Number(row.original_price);
      const badPair = !row.is_free && Number.isFinite(sale) && Number.isFinite(orig) && orig > 0 && orig <= sale;
      if (!keep || badPair) {
        await supabaseClient.from("deals").update({ is_active: false }).eq("id", row.id);
      }
    }
  } catch {}
}

(async () => { if (typeof deactivateNonStandardOrBrokenDeals === 'function') { await deactivateNonStandardOrBrokenDeals(); } })();
