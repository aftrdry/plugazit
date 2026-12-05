const FX_RATE = { USD: 1, EUR: 1.09, GBP: 1.27 };
const MIN_VALID_SALE_USD = 4;
const MAX_VALID_PRICE_USD = 5000;
const MAX_MSRP_RATIO = 35;
const MAX_PB_RATIO = 15;

let playwrightBrowser = null;
let playwrightInitTried = false;

function normalizeSupabaseUrl(rawUrl) {
  let u = String(rawUrl || '').trim();
  u = u.replace(/\/+$/, '');
  u = u.replace(/\/rest\/v1$/i, '');
  return u;
}

function round2(n) {
  return Math.round(Number(n) * 100) / 100;
}

function toUsd(val, currOrSym) {
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return null;
  const code = String(currOrSym || 'USD').trim().toUpperCase();
  let rate = 1;
  if (code === 'EUR' || code === '€') rate = FX_RATE.EUR;
  else if (code === 'GBP' || code === '£') rate = FX_RATE.GBP;
  return round2(n * rate);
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

function is404StoreHtml(html) {
  if (!html) return false;
  return /404 Drum Kit|Page not found/i.test(html);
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
    return (await res.text()).slice(0, 450000);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function extractMoneyMatches(text) {
  const results = [];
  const prefixRx = /([$€£])\s*([0-9]+(?:,[0-9]{3})*(?:\.[0-9]{1,2})?)/g;
  const suffixRx = /([0-9]+(?:,[0-9]{3})*(?:\.[0-9]{1,2})?)\s*([$€£])/g;

  for (const m of text.matchAll(prefixRx)) {
    const usd = toUsd(parseFloat(String(m[2]).replace(/,/g, '')), m[1]);
    if (usd && usd >= MIN_VALID_SALE_USD && usd < MAX_VALID_PRICE_USD) results.push(usd);
  }
  for (const m of text.matchAll(suffixRx)) {
    const usd = toUsd(parseFloat(String(m[1]).replace(/,/g, '')), m[2]);
    if (usd && usd >= MIN_VALID_SALE_USD && usd < MAX_VALID_PRICE_USD) results.push(usd);
  }
  return results;
}

function extractPricesFromHtml(html) {
  if (!html || html === '__HTTP_404__') return null;

  let currency = 'USD';
  const currMeta =
    html.match(/<meta[^>]+(?:property|name)=["'](?:product:price:currency|og:price:currency)["'][^>]+content=["']([A-Z]{3})["']/i) ||
    html.match(/<meta[^>]+content=["']([A-Z]{3})["'][^>]+(?:property|name)=["'](?:product:price:currency|og:price:currency)["']/i);
  if (currMeta && currMeta[1]) currency = currMeta[1].toUpperCase();

  let salePrice = null;
  let origPrice = null;

  const amtMeta =
    html.match(/<meta[^>]+(?:property|name)=["'](?:product:price:amount|og:price:amount)["'][^>]+content=["']([0-9.,]+)["']/i) ||
    html.match(/<meta[^>]+content=["']([0-9.,]+)["'][^>]+(?:property|name)=["'](?:product:price:amount|og:price:amount)["']/i);
  if (amtMeta && amtMeta[1]) {
    const sUsd = toUsd(parseFloat(amtMeta[1].replace(/,/g, '')), currency);
    if (sUsd && sUsd >= MIN_VALID_SALE_USD && sUsd < MAX_VALID_PRICE_USD) salePrice = sUsd;
  }

  const descWasMatch = html.match(/<meta[^>]+name=["']description["'][^>]+content=["'][^"']*?\bwas\s*([$€£])\s*([0-9]+(?:,[0-9]{3})*(?:\.[0-9]{1,2})?)/i);
  if (descWasMatch) {
    const wUsd = toUsd(parseFloat(descWasMatch[2].replace(/,/g, '')), descWasMatch[1]);
    if (wUsd && wUsd > (salePrice || 0) && wUsd < MAX_VALID_PRICE_USD) {
      origPrice = wUsd;
    }
  }

  const strippedHtml = html
    .replace(/<header[\s\S]*?<\/header>/gi, ' ')
    .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<div[^>]+id=["']submenu["'][^>]*>[\s\S]*?<\/div>\s*<\/section>/gi, ' ');

  const plainText = strippedHtml
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ');

  if (!salePrice) {
    const moneyAll = extractMoneyMatches(plainText);
    if (moneyAll.length > 0) {
      salePrice = Math.min(...moneyAll);
    }
  }

  if (!origPrice && salePrice) {
    const wasMatches = Array.from(
      plainText.matchAll(/\b(?:was|list(?:\s+price)?|regular(?:\s+price)?|msrp)\s*:?\s*(?:([$€£])\s*([0-9]+(?:,[0-9]{3})*(?:\.[0-9]{1,2})?)|([0-9]+(?:,[0-9]{3})*(?:\.[0-9]{1,2})?)\s*([$€£]))/gi)
    )
      .map(m => m[1] ? toUsd(parseFloat(String(m[2]).replace(/,/g, '')), m[1]) : toUsd(parseFloat(String(m[3]).replace(/,/g, '')), m[4]))
      .filter(n => typeof n === 'number' && Number.isFinite(n) && n > salePrice && n <= salePrice * MAX_MSRP_RATIO);

    if (wasMatches.length > 0) {
      origPrice = Math.min(...wasMatches);
    }
  }

  if (!salePrice || salePrice < MIN_VALID_SALE_USD) return null;
  const finalSale = round2(salePrice);
  const finalOrig = origPrice && origPrice > finalSale ? round2(origPrice) : finalSale;
  const discountRate = finalOrig > finalSale ? Math.round(((finalOrig - finalSale) / finalOrig) * 100) : 0;
  return { sale_price: finalSale, original_price: finalOrig, discount_rate: discountRate };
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

async function extractPricesWithHeadlessBrowser(url) {
  const browser = await getPlaywrightBrowser();
  if (!browser) return null;
  let page = null;
  try {
    page = await browser.newPage({
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
    });
    const target = /spitfireaudio\.com/i.test(url)
      ? `${url}${url.includes('?') ? '&' : '?'}currency=USD`
      : url;
    await page.goto(target, { waitUntil: 'networkidle', timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(1500);
    const renderedHtml = await page.content();
    if (is404StoreHtml(renderedHtml)) return '__HTTP_404__';

    const domFocus = await page.evaluate(() => {
      const isVisible = el => {
        if (!el) return false;
        const rect = el.getBoundingClientRect();
        const st = window.getComputedStyle(el);
        return rect.width > 0 && rect.height > 0 && st.display !== 'none' && st.visibility !== 'hidden';
      };

      const strikeEls = Array.from(document.querySelectorAll('del, s, strike, .line-through, .oldPrice, [class*="line-through"], [class*="strike"], [class*="was"]'))
        .filter(isVisible);

      let pairedSaleText = '';
      let pairedOrigText = '';
      for (const sEl of strikeEls) {
        const sTxt = (sEl.innerText || sEl.textContent || '').trim();
        if (!/[$€£]/.test(sTxt)) continue;
        const prev = sEl.previousElementSibling;
        const parent = sEl.parentElement;
        if (prev && isVisible(prev) && /[$€£]/.test(prev.innerText || prev.textContent || '')) {
          pairedSaleText = (prev.innerText || prev.textContent || '').trim();
          pairedOrigText = sTxt;
          break;
        }
        if (parent && isVisible(parent)) {
          const pTxt = (parent.innerText || parent.textContent || '').trim();
          if (pTxt.length > 3 && pTxt.length < 160 && /[$€£]/.test(pTxt)) {
            pairedSaleText = pTxt;
            pairedOrigText = sTxt;
            break;
          }
        }
      }

      const cartBtn = Array.from(document.querySelectorAll('button, a')).find(el => {
        if (!isVisible(el)) return false;
        const t = (el.innerText || el.textContent || '').trim();
        return /^add to cart$/i.test(t) || /add to cart/i.test(t);
      });

      let pricePairText = '';
      if (cartBtn) {
        let cur = cartBtn.previousElementSibling || (cartBtn.parentElement && cartBtn.parentElement.previousElementSibling);
        for (let i = 0; i < 4 && cur; i++) {
          if (isVisible(cur)) {
            const txt = (cur.innerText || '').trim();
            if (txt.length > 3 && txt.length < 180 && /[$€£]/.test(txt)) {
              pricePairText = txt;
              break;
            }
          }
          cur = cur.previousElementSibling || cur.parentElement;
        }
      }

      if (!pricePairText) {
        const h1 = Array.from(document.querySelectorAll('h1')).find(isVisible) || document.querySelector('h1');
        if (h1) {
          let cur = h1.parentElement;
          for (let i = 0; i < 3 && cur; i++) {
            if (isVisible(cur)) {
              const txt = (cur.innerText || '').trim();
              if (txt.length > 5 && txt.length < 300 && /[$€£]/.test(txt)) {
                pricePairText = txt;
                break;
              }
            }
            cur = cur.parentElement;
          }
        }
      }

      return { pairedSaleText, pairedOrigText, pricePairText };
    });

    const pSaleList = extractMoneyMatches(domFocus.pairedSaleText);
    const pOrigList = extractMoneyMatches(domFocus.pairedOrigText);
    if (pSaleList.length > 0 && pOrigList.length > 0) {
      const saleVal = pSaleList[0];
      const origVal = pOrigList.find(n => n > saleVal && n <= saleVal * MAX_MSRP_RATIO) || saleVal;
      return {
        sale_price: round2(saleVal),
        original_price: round2(origVal),
        discount_rate: origVal > saleVal ? Math.round(((origVal - saleVal) / origVal) * 100) : 0
      };
    }

    const pairMoney = extractMoneyMatches(domFocus.pricePairText);
    if (pairMoney.length > 0) {
      const saleVal = pairMoney[0];
      const pairAbove = pairMoney.slice(1).filter(n => n > saleVal && n <= saleVal * MAX_MSRP_RATIO);
      const maxRatio = /pluginboutique\.com/i.test(url) ? MAX_PB_RATIO : MAX_MSRP_RATIO;
      const filteredAbove = pairMoney.slice(1).filter(n => n > saleVal && n <= saleVal * maxRatio);
      const origVal = filteredAbove.length ? filteredAbove[0] : saleVal;
      return {
        sale_price: round2(saleVal),
        original_price: round2(origVal),
        discount_rate: origVal > saleVal ? Math.round(((origVal - saleVal) / origVal) * 100) : 0
      };
    }

    return extractPricesFromHtml(renderedHtml);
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
  let needsManual = 0;
  let mismatches = 0;
  let updated = 0;

  try {
    for (const row of rows) {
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
        continue;
      }

      if (row.is_free) continue;
      if (!/^https?:\/\//i.test(targetUrl)) continue;

      checked++;
      const dbSale = round2(Number(row.sale_price) || 0);
      const dbOrig = round2(Number(row.original_price) || 0);
      const dbRate = Number(row.discount_rate) || 0;

      const html = await fetchHtml(targetUrl);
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
        continue;
      }

      let live = extractPricesFromHtml(html);

      const usesDynamicDom = /pluginboutique\.com|spitfireaudio\.com/i.test(targetUrl);
      if (usesDynamicDom || !live || live.original_price <= live.sale_price) {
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
          continue;
        }
        if (browserLive && browserLive.sale_price >= MIN_VALID_SALE_USD) {
          live = browserLive;
        }
      }

      if (!live || live.sale_price < MIN_VALID_SALE_USD) {
        if (dbSale < MIN_VALID_SALE_USD || dbOrig <= 0) {
          needsManual++;
          console.log(`[NEEDS VERIFICATION] "${row.title}" | DB: sale=${dbSale}, orig=${dbOrig} | url=${targetUrl}`);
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

        const patchRes = await fetch(`${baseUrl}/rest/v1/deals?id=eq.${encodeURIComponent(row.id)}`, {
          method: 'PATCH',
          headers: {
            apikey: serviceKey,
            Authorization: `Bearer ${serviceKey}`,
            'Content-Type': 'application/json',
            Prefer: 'return=minimal'
          },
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

    console.log(`Audit complete. Deleted junk: ${deletedJunk}, Checked: ${checked}, Needs verification: ${needsManual}, Mismatches: ${mismatches}, Updated: ${updated}`);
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
