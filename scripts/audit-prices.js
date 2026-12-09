import {
  extractPricesFromRenderedPage,
  extractPricesFromStaticHtml,
  withStoreCurrencyHint,
  round2,
  MIN_PAID_SALE_PRICE as MIN_VALID_SALE_USD,
  MAX_VALID_PRICE_USD
} from './lib/price-extract.js';
import { classifyPage, PAGE_OK, PAGE_NOT_FOUND } from './lib/page-status.js';

const BROWSER_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

let playwrightBrowser = null;
let playwrightInitTried = false;

function normalizeSupabaseUrl(rawUrl) {
  let u = String(rawUrl || '').trim();
  u = u.replace(/\/+$/, '');
  u = u.replace(/\/rest\/v1$/i, '');
  return u;
}

function normalizeDateStr(rawDate, fallbackIso) {
  const s = String(rawDate || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  if (/^\d{4}\.\d{2}\.\d{2}$/.test(s)) return s.replace(/\./g, '-');
  return fallbackIso;
}

function isJunkCommentOrNonProduct(title, url) {
  const t = String(title || '').trim();
  const u = String(url || '').trim();
  if (/^by:\s+/i.test(t)) return true;
  if (/#comment-/i.test(u)) return true;
  return false;
}

function sanitizeHistory(history, currentSale, todayIsoDate) {
  const validSale = round2(currentSale);
  const floorPrice = Math.max(MIN_VALID_SALE_USD, round2(validSale * 0.4));
  const rawList = (Array.isArray(history) ? history : [])
    .filter(pt => pt && Number.isFinite(Number(pt.price)) && Number(pt.price) >= floorPrice && Number(pt.price) < MAX_VALID_PRICE_USD)
    .map(pt => ({
      date: normalizeDateStr(pt.date, todayIsoDate),
      price: round2(Number(pt.price)),
      ...(pt.season ? { season: String(pt.season) } : {})
    }));

  const deduped = [];
  for (const pt of rawList) {
    const prev = deduped[deduped.length - 1];
    if (prev && prev.date === pt.date && Math.abs(prev.price - pt.price) < 0.05) {
      continue;
    }
    deduped.push(pt);
  }

  if (!deduped.length) {
    deduped.push({ date: todayIsoDate, price: validSale });
  } else {
    const last = deduped[deduped.length - 1];
    if (Math.abs(last.price - validSale) >= 0.05) {
      deduped.push({ date: todayIsoDate, price: validSale });
    }
  }
  return deduped.slice(-16);
}

// Plain fetch of a store page. Never throws: { status, finalUrl, html, error }.
async function fetchPage(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': BROWSER_UA,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9'
      }
    });
    const html = res.ok ? (await res.text()).slice(0, 450000) : '';
    return { status: res.status, finalUrl: res.url || url, html };
  } catch (e) {
    return { status: undefined, finalUrl: url, html: '', error: e && e.name === 'AbortError' ? 'timeout' : String((e && e.message) || e) };
  } finally {
    clearTimeout(timer);
  }
}

// Shared extractor result -> the shape this audit writes back (original = sale when the page shows none).
function toAuditPrices(prices) {
  if (!prices || !(prices.sale_price >= MIN_VALID_SALE_USD)) return null;
  const sale = round2(prices.sale_price);
  const orig = prices.original_price && prices.original_price > sale ? round2(prices.original_price) : sale;
  return {
    sale_price: sale,
    original_price: orig,
    discount_rate: orig > sale ? Math.round(((orig - sale) / orig) * 100) : 0
  };
}

async function getPlaywrightBrowser() {
  if (playwrightBrowser) return playwrightBrowser;
  if (playwrightInitTried) return null;
  playwrightInitTried = true;
  try {
    const pw = await import('playwright');
    playwrightBrowser = await pw.chromium.launch({ headless: true });
    return playwrightBrowser;
  } catch {
    return null;
  }
}

// Renders the page and reads its prices. Returns null when no browser is available,
// else { state: classifyPage(...), prices (or null) }.
async function readWithHeadlessBrowser(url) {
  const browser = await getPlaywrightBrowser();
  if (!browser) return null;
  const pageUrl = withStoreCurrencyHint(url);
  let page = null;
  try {
    page = await browser.newPage({ userAgent: BROWSER_UA });
    let response = null;
    let gotoError = null;
    try {
      response = await page.goto(pageUrl, { waitUntil: 'networkidle', timeout: 20000 });
    } catch (e) {
      // networkidle often times out on pages that did load; classifyPage decides from what is there.
      gotoError = String((e && e.message) || e).split('\n')[0];
    }
    await page.waitForTimeout(1500);
    const renderedHtml = await page.content();
    const state = classifyPage({
      status: response ? response.status() : undefined,
      html: renderedHtml,
      title: await page.title().catch(() => undefined),
      requestedUrl: pageUrl,
      finalUrl: page.url(),
      error: gotoError
    });
    if (state.kind !== PAGE_OK) return { state, prices: null };

    // Same rule as sync-deals.js: the struck-through price is never the sale price.
    const fromDom = await extractPricesFromRenderedPage(page, url, { html: renderedHtml });
    const prices = fromDom ? toAuditPrices(fromDom) : toAuditPrices(extractPricesFromStaticHtml(renderedHtml));
    return { state, prices };
  } catch (e) {
    return { state: { kind: 'error', reason: `browser: ${String((e && e.message) || e).split('\n')[0]}` }, prices: null };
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

  const listRes = await fetch(`${baseUrl}/rest/v1/deals?select=id,title,brand,sale_price,original_price,discount_rate,is_free,source_url,affiliate_url,price_history,is_active&limit=1000`, {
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
  let deletedNotFound = 0;
  let deactivated = 0;
  let unverified = 0;
  let mismatches = 0;
  let updated = 0;

  const authHeaders = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` };
  const rowUrl = id => `${baseUrl}/rest/v1/deals?id=eq.${encodeURIComponent(id)}`;
  const deleteRow = async row => {
    const res = await fetch(rowUrl(row.id), { method: 'DELETE', headers: authHeaders });
    if (!res.ok) console.error(`Failed to delete row ${row.id}: ${res.status} ${await res.text()}`);
    return res.ok;
  };

  try {
    for (const row of rows) {
      const targetUrl = String(row.affiliate_url || row.source_url || '').trim();
      if (isJunkCommentOrNonProduct(row.title, targetUrl)) {
        await deleteRow(row);
        deletedJunk++;
        console.log(`[DELETED JUNK] "${row.title}" (${targetUrl})`);
        continue;
      }

      if (row.is_free) continue;
      if (!/^https?:\/\//i.test(targetUrl)) continue;

      checked++;
      const dbSale = round2(Number(row.sale_price) || 0);
      const dbOrig = round2(Number(row.original_price) || 0);
      const dbRate = Number(row.discount_rate) || 0;

      const pageUrl = withStoreCurrencyHint(targetUrl);
      const fetched = await fetchPage(pageUrl);
      const staticState = classifyPage({ ...fetched, requestedUrl: pageUrl });
      if (staticState.kind === PAGE_NOT_FOUND) {
        if (await deleteRow(row)) deletedNotFound++;
        console.log(`[DELETED 404] "${row.title}" (${targetUrl}) - ${staticState.reason}`);
        continue;
      }

      let live = staticState.kind === PAGE_OK ? toAuditPrices(extractPricesFromStaticHtml(fetched.html)) : null;

      const usesDynamicDom = /pluginboutique\.com|spitfireaudio\.com/i.test(targetUrl);
      const needsBrowser = usesDynamicDom || !live || live.original_price <= live.sale_price;
      let browserRead = null;
      if (needsBrowser) {
        browserRead = await readWithHeadlessBrowser(targetUrl);
        if (browserRead && browserRead.state.kind === PAGE_NOT_FOUND) {
          if (await deleteRow(row)) deletedNotFound++;
          console.log(`[DELETED 404 BROWSER] "${row.title}" (${targetUrl}) - ${browserRead.state.reason}`);
          continue;
        }
        if (browserRead && browserRead.prices && browserRead.prices.sale_price >= MIN_VALID_SALE_USD) {
          live = browserRead.prices;
        }
      }

      if (!live || live.sale_price < MIN_VALID_SALE_USD) {
        const states = [`fetch: ${staticState.reason}`];
        if (needsBrowser) states.push(browserRead ? `browser: ${browserRead.state.reason}` : 'browser: unavailable');
        const pageLoaded = staticState.kind === PAGE_OK || (browserRead && browserRead.state.kind === PAGE_OK);
        // Dynamic stores show their prices only after rendering: without a browser
        // a failed read says nothing about the page.
        const couldRead = pageLoaded && !(usesDynamicDom && !browserRead);

        if (!couldRead) {
          unverified++;
          console.log(`[UNVERIFIED] "${row.title}" | page not readable, row left as is | ${states.join('; ')} | url=${targetUrl}`);
          continue;
        }

        // The page is there but shows no price we can read: do not keep showing a price nobody checked.
        console.log(`[PRICE PARSE FAILED] "${row.title}" | DB: sale=${dbSale}, orig=${dbOrig} | ${states.join('; ')} | url=${targetUrl}`);
        if (row.is_active !== false) {
          const res = await fetch(rowUrl(row.id), {
            method: 'PATCH',
            headers: { ...authHeaders, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
            body: JSON.stringify({ is_active: false, updated_at: new Date().toISOString() })
          });
          if (res.ok) {
            deactivated++;
            console.log(`[DEACTIVATED] "${row.title}" (${row.id})`);
          } else {
            console.error(`Failed to deactivate row ${row.id}: ${res.status} ${await res.text()}`);
          }
        }
        continue;
      }

      const nextSale = live.sale_price;
      const nextOrig = live.original_price && live.original_price > nextSale ? live.original_price : nextSale;
      const nextRate = nextOrig > nextSale ? Math.round(((nextOrig - nextSale) / nextOrig) * 100) : 0;
      const nextHist = sanitizeHistory(row.price_history, nextSale, todayIsoDate);
      const histChanged = JSON.stringify(row.price_history || []) !== JSON.stringify(nextHist);

      if (Math.abs(dbSale - nextSale) >= 0.05 || Math.abs(dbOrig - nextOrig) >= 0.05 || dbRate !== nextRate || histChanged) {
        mismatches++;
        console.log(
          `[MISMATCH] "${row.title}" | DB: sale=${dbSale}, orig=${dbOrig} (${dbRate}%) -> FIX: sale=${nextSale}, orig=${nextOrig} (${nextRate}%)`
        );

        const patchRes = await fetch(rowUrl(row.id), {
          method: 'PATCH',
          headers: { ...authHeaders, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
          body: JSON.stringify({
            sale_price: nextSale,
            original_price: nextOrig,
            discount_rate: nextRate,
            price_history: nextHist,
            updated_at: new Date().toISOString()
          })
        });

        if (patchRes.ok) {
          updated++;
        } else {
          console.error(`Failed to patch row ${row.id}: ${patchRes.status} ${await patchRes.text()}`);
        }
      }
    }

    console.log(
      `Audit complete. Checked: ${checked}, Mismatches: ${mismatches}, Updated: ${updated}, ` +
        `Deactivated (price parse failed): ${deactivated}, Unverified (page not readable): ${unverified}, ` +
        `Deleted 404: ${deletedNotFound}, Deleted junk: ${deletedJunk}`
    );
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
