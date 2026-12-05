const FX_RATE = { USD: 1, EUR: 1.09, GBP: 1.27 };

const KNOWN_LOW_PRICE_RECOVERY = [
  { rx: /oxford[-_]?inflator/i, sale_price: 39, original_price: 156, discount_rate: 75 },
  { rx: /cinedream/i, sale_price: 29, original_price: 129, discount_rate: 78 },
  { rx: /melodyne[-_]?5[-_]?assistant[-_]?upgrade/i, sale_price: 49, original_price: 248, discount_rate: 80 },
  { rx: /speldosa/i, sale_price: 5, original_price: 9.99, discount_rate: 50 },
  { rx: /scaler[-_]?3/i, sale_price: 69, original_price: 198, discount_rate: 65 },
  { rx: /virtual[-_]?pianist[-_]?vibe/i, sale_price: 29, original_price: 129, discount_rate: 78 },
  { rx: /decapitator/i, sale_price: 49, original_price: 199, discount_rate: 75 },
  { rx: /minimoog/i, sale_price: 29, original_price: 149, discount_rate: 81 },
  { rx: /vocalsynth[-_]?2/i, sale_price: 29, original_price: 218, discount_rate: 87 },
  { rx: /echoboy/i, sale_price: 49, original_price: 199, discount_rate: 75 },
  { rx: /total[-_]?vi[-_]?max[-_]?2/i, sale_price: 24.99, original_price: 49.99, discount_rate: 50 },
  { rx: /little[-_]?alterboy/i, sale_price: 39, original_price: 99, discount_rate: 61 }
];

const PROTECTED_PRICES = [
  { rx: /melodyne[-_]?5[-_]?assistant[-_]?limited[-_]?time[-_]?offer/i, sale_price: 82.5, original_price: 272.8, discount_rate: 70 },
  { rx: /vibe[-_]?analog[-_]?machines/i, sale_price: 31.9, original_price: 108.9, discount_rate: 71 },
  { rx: /melodyne[-_]?5[-_]?studio[-_]?limited[-_]?time[-_]?offer/i, sale_price: 301.4, original_price: 767.8, discount_rate: 61 },
  { rx: /db[-_]?30[-_]?drum[-_]?butter/i, sale_price: 70.95, original_price: 141.9, discount_rate: 50 }
];

function normalizeSupabaseUrl(rawUrl) {
  let u = String(rawUrl || '').trim();
  u = u.replace(/\/+$/, '');
  u = u.replace(/\/rest\/v1$/i, '');
  return u;
}

function toUsd(val, currOrSym) {
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return null;
  const code = String(currOrSym || 'USD').trim().toUpperCase();
  let rate = 1;
  if (code === 'EUR' || code === '€') rate = FX_RATE.EUR;
  else if (code === 'GBP' || code === '£') rate = FX_RATE.GBP;
  return Math.round(n * rate * 100) / 100;
}

function round2(n) {
  return Math.round(Number(n) * 100) / 100;
}

function isJunkCommentOrNonProduct(title, url) {
  const t = String(title || '').trim();
  const u = String(url || '').trim();
  if (/^by:\s+/i.test(t)) return true;
  if (/#comment-/i.test(u)) return true;
  return false;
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
    if (!res.ok) return null;
    return (await res.text()).slice(0, 320000);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function extractPricesFromHtml(html) {
  if (!html) return null;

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
            if (sUsd && sUsd >= 4 && sUsd < 5000) {
              salePrice = sUsd;
              currency = c;
            }
            if (hUsd && hUsd > (salePrice || 0) && hUsd < 5000) {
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
      if (sUsd && sUsd >= 4 && sUsd < 5000) salePrice = sUsd;
    }
  }

  const delMatches = Array.from(
    html.matchAll(/<(?:del|s|strike)\b[^>]*>([\s\S]*?)<\/(?:del|s|strike)>/gi)
  )
    .map(m => {
      const txt = m[1].replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
      const pm = txt.match(/([$€£])\s*([0-9]+(?:,[0-9]{3})*(?:\.[0-9]{1,2})?)/);
      if (!pm) return null;
      return toUsd(parseFloat(pm[2].replace(/,/g, '')), pm[1]);
    })
    .filter(n => typeof n === 'number' && Number.isFinite(n) && n >= 4 && n < 5000);

  if (salePrice && !origPrice && delMatches.length > 0) {
    const validOrigs = delMatches.filter(n => n > salePrice && n <= salePrice * 12);
    if (validOrigs.length > 0) {
      origPrice = Math.min(...validOrigs);
    }
  }

  if (!salePrice || salePrice < 4) return null;
  const finalSale = round2(salePrice);
  const finalOrig = origPrice && origPrice > finalSale ? round2(origPrice) : null;
  const discountRate = finalOrig ? Math.round(((finalOrig - finalSale) / finalOrig) * 100) : null;
  return { sale_price: finalSale, original_price: finalOrig, discount_rate: discountRate };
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

  console.log(`Loaded ${rows.length} deal rows from Supabase for safe price audit.`);

  let checked = 0;
  let deletedJunk = 0;
  let skippedUnreliable = 0;
  let mismatches = 0;
  let updated = 0;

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
    const hay = `${row.title || ''} ${targetUrl}`;
    const protectedHit = PROTECTED_PRICES.find(p => p.rx.test(hay));
    const lowHit = dbSale < 4 ? KNOWN_LOW_PRICE_RECOVERY.find(p => p.rx.test(hay)) : null;

    const dbSale = Number(row.sale_price) || 0;
    const dbOrig = Number(row.original_price) || 0;
    const dbRate = Number(row.discount_rate) || 0;

    let nextSale = null;
    let nextOrig = null;
    let nextRate = null;

    if (protectedHit) {
      nextSale = protectedHit.sale_price;
      nextOrig = protectedHit.original_price;
      nextRate = protectedHit.discount_rate;
    } else if (lowHit) {
      nextSale = lowHit.sale_price;
      nextOrig = lowHit.original_price;
      nextRate = lowHit.discount_rate;
    } else {
      const html = await fetchHtml(targetUrl);
      const live = extractPricesFromHtml(html);

      // If live scrape fails or returns suspiciously tiny value (< $4) while DB has a legitimate higher price, do NOT overwrite with bad scrape
      if (!live || live.sale_price < 4) {
        if (dbSale < 4) {
          skippedUnreliable++;
          console.log(`[SKIP UNRELIABLE LOW DB PRICE] "${row.title}" (sale=${dbSale}) - manual/store check needed`);
        }
        continue;
      }

      nextSale = live.sale_price;
      if (live.original_price && live.original_price > nextSale) {
        nextOrig = live.original_price;
        nextRate = Math.round(((nextOrig - nextSale) / nextOrig) * 100);
      } else if (dbOrig > nextSale) {
        // Keep existing valid MSRP when live page only exposes sale price
        nextOrig = dbOrig;
        nextRate = Math.round(((nextOrig - nextSale) / nextOrig) * 100);
      } else {
        // Never collapse existing MSRP down to sale_price
        nextOrig = dbOrig > 0 ? Math.max(dbOrig, nextSale) : nextSale;
        nextRate = nextOrig > nextSale ? Math.round(((nextOrig - nextSale) / nextOrig) * 100) : dbRate;
      }
    }

    if (Math.abs(dbSale - nextSale) >= 0.05 || Math.abs(dbOrig - nextOrig) >= 0.05 || dbRate !== nextRate) {
      mismatches++;
      console.log(
        `[SAFE FIX] "${row.title}" | DB: sale=${dbSale}, orig=${dbOrig} (${dbRate}%) -> FIX: sale=${nextSale}, orig=${nextOrig} (${nextRate}%)`
      );

      const today = new Date().toISOString().slice(0, 10);
      const hist = Array.isArray(row.price_history) ? [...row.price_history] : [];
      if (!hist.length || Math.abs(Number(hist[hist.length - 1].price) - nextSale) >= 0.05) {
        hist.push({ date: today, price: nextSale });
      }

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
          price_history: hist.slice(-24),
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

  console.log(`Audit complete. Deleted junk: ${deletedJunk}, Checked: ${checked}, Unreliable low DB: ${skippedUnreliable}, Mismatches: ${mismatches}, Updated: ${updated}`);
}

auditAllPrices()
  .then(() => process.exit(0))
  .catch(err => {
    console.error('Price audit failed:', err);
    process.exit(1);
  });
