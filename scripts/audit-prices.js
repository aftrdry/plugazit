const FX_RATE = { USD: 1, EUR: 1.09, GBP: 1.27 };
const MIN_VALID_SALE_USD = 4;
const MAX_VALID_PRICE_USD = 5000;
const MAX_MSRP_RATIO = 16;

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
  const floorPrice = Math.max(MIN_VALID_SALE_USD, round2(validSale * 0.35));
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

  const ldMatches = Array.from(html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi));
  for (const m of ldMatches) {
    try {
      const parsed = JSON.parse(m[1].trim());
      const queue = Array.isArray(parsed) ? [...parsed] : [parsed];
      while (queue.length > 0) {
        const node = queue.shift();
        if (!node || typeof node !== 'object') continue;
        if (node.offers) {
          const offers = Array.isArray(node.offers) ? node.offers : [node.offers];
          for (const off of offers) {
            if (!off || typeof off !== 'object') continue;
            const c = String(off.priceCurrency || currency || 'USD').toUpperCase();
            const rawSale = parseFloat(String(off.price ?? off.lowPrice ?? '').replace(/,/g, ''));
            const rawHigh = parseFloat(String(off.highPrice ?? '').replace(/,/g, ''));
            const sUsd = toUsd(rawSale, c);
            const hUsd = toUsd(rawHigh, c);
            if (sUsd && sUsd >= MIN_VALID_SALE_USD && sUsd < MAX_VALID_PRICE_USD) {
              salePrice = sUsd;
              currency = c;
            }
            if (hUsd && hUsd > (salePrice || 0) && hUsd < MAX_VALID_PRICE_USD) {
              origPrice = hUsd;
            }
          }
        }
        for (const v of Object.values(node)) {
          if (v && typeof v === 'object') queue.push(v);
        }
      }
    } catch {}
  }

  if (!salePrice) {
    const amtMeta =
      html.match(/<meta[^>]+(?:property|name)=["'](?:product:price:amount|og:price:amount)["'][^>]+content=["']([0-9.,]+)["']/i) ||
      html.match(/<meta[^>]+content=["']([0-9.,]+)["'][^>]+(?:property|name)=["'](?:product:price:amount|og:price:amount)["']/i);
    if (amtMeta && amtMeta[1]) {
      const sUsd = toUsd(parseFloat(amtMeta[1].replace(/,/g, '')), currency);
      if (sUsd && sUsd >= MIN_VALID_SALE_USD && sUsd < MAX_VALID_PRICE_USD) salePrice = sUsd;
    }
  }

  const plainText = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ');

  const wasMatches = Array.from(
    plainText.matchAll(/\b(?:was|list(?:\s+price)?|regular(?:\s+price)?|msrp)\s*:?\s*(?:([$€£])\s*([0-9]+(?:,[0-9]{3})*(?:\.[0-9]{1,2})?)|([0-9]+(?:,[0-9]{3})*(?:\.[0-9]{1,2})?)\s*([$€£]))/gi)
  )
    .map(m => m[1] ? toUsd(parseFloat(String(m[2]).replace(/,/g, '')), m[1]) : toUsd(parseFloat(String(m[3]).replace(/,/g, '')), m[4]))
    .filter(n => typeof n === 'number' && Number.isFinite(n) && n >= MIN_VALID_SALE_USD && n < MAX_VALID_PRICE_USD);

  const delMatches = Array.from(
    html.matchAll(/<(?:del|s|strike)\b[^>]*>([\s\S]*?)<\/(?:del|s|strike)>/gi)
  )
    .flatMap(m => extractMoneyMatches(m[1].replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()));

  const origCandidates = [...wasMatches, ...delMatches];
  if (!origPrice && origCandidates.length > 0) {
    const validOrigs = salePrice
      ? origCandidates.filter(n => n > salePrice && n <= salePrice * MAX_MSRP_RATIO)
      : origCandidates;
    if (validOrigs.length > 0) {
      origPrice = Math.min(...validOrigs);
    }
  }

  if (!salePrice || salePrice < MIN_VALID_SALE_USD) return null;
  const finalSale = round2(salePrice);
  const finalOrig = origPrice && origPrice > finalSale ? round2(origPrice) : null;
  const discountRate = finalOrig ? Math.round(((finalOrig - finalSale) / finalOrig) * 100) : null;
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
    await page.goto(url, { waitUntil: 'networkidle', timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(1500);
    const renderedHtml = await page.content();
    if (is404StoreHtml(renderedHtml)) return '__HTTP_404__';

    const domFocus = await page.evaluate(() => {
      const h1 = document.querySelector('h1');
      const cartBtn = Array.from(document.querySelectorAll('button, a')).find(el => /add to cart/i.test((el.textContent || '').trim()));
      let detailText = '';
      if (h1 && cartBtn) {
        let cur = h1.parentElement;
        for (let i = 0; i < 6 && cur; i++) {
          if (cur.contains(cartBtn)) {
            const txt = (cur.innerText || '').trim();
            if (txt.length > 10 && txt.length < 1800) {
              detailText = txt;
              break;
            }
          }
          cur = cur.parentElement;
        }
      }
      if (!detailText && cartBtn) {
        let cur = cartBtn.parentElement;
        for (let i = 0; i < 4 && cur; i++) {
          const txt = (cur.innerText || '').trim();
          if (txt.length > 5 && txt.length < 900 && /[$€£]/.test(txt)) {
            detailText = txt;
            break;
          }
          cur = cur.parentElement;
        }
      }
      const strikeTexts = Array.from(document.querySelectorAll('del, s, strike, .line-through, .oldPrice, [class*="strike"], [class*="was"], [class*="old"]'))
        .map(el => (el.textContent || '').trim())
        .filter(Boolean);
      return { detailText, strikeTexts };
    });

    const detailMoney = extractMoneyMatches(domFocus.detailText);
    const strikeMoney = domFocus.strikeTexts.flatMap(t => extractMoneyMatches(t));

    if (detailMoney.length > 0) {
      const sortedDetail = [...detailMoney].sort((a, b) => a - b);
      const saleVal = sortedDetail[0];
      const strikeAbove = strikeMoney.filter(n => n > saleVal && n <= saleVal * MAX_MSRP_RATIO);
      const detailAbove = sortedDetail.filter(n => n > saleVal && n <= saleVal * MAX_MSRP_RATIO);
      const origVal = strikeAbove.length ? Math.max(...strikeAbove) : (detailAbove.length ? detailAbove[detailAbove.length - 1] : null);
      return {
        sale_price: round2(saleVal),
        original_price: origVal ? round2(origVal) : null,
        discount_rate: origVal ? Math.round(((origVal - saleVal) / origVal) * 100) : null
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

      if (!live || !live.original_price) {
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
          live = {
            sale_price: live && live.sale_price ? live.sale_price : browserLive.sale_price,
            original_price: (live && live.original_price) || browserLive.original_price || null,
            discount_rate: null
          };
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
      let nextOrig = dbOrig;
      if (live.original_price && live.original_price > nextSale && live.original_price <= nextSale * MAX_MSRP_RATIO) {
        nextOrig = live.original_price;
      } else if (dbOrig > nextSale) {
        nextOrig = dbOrig;
      } else {
        nextOrig = nextSale;
      }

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
