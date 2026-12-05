const MIN_VALID_SALE_USD = 4;
const MAX_VALID_PRICE_USD = 5000;
const MAX_MSRP_RATIO = 5;

function normalizeSupabaseUrl(rawUrl) {
  let u = String(rawUrl || '').trim();
  u = u.replace(/\/+$/, '');
  u = u.replace(/\/rest\/v1$/i, '');
  return u;
}

function round2(n) {
  return Math.round(Number(n) * 100) / 100;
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

  console.log(`Loaded ${rows.length} deal rows from Supabase for safe consistency audit.`);
  const todayIsoDate = new Date().toISOString().slice(0, 10);

  let updated = 0;
  let deletedJunk = 0;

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
      continue;
    }

    if (row.is_free) continue;

    const dbSale = round2(Number(row.sale_price) || 0);
    let dbOrig = round2(Number(row.original_price) || 0);
    const dbRate = Number(row.discount_rate) || 0;

    if (dbSale < MIN_VALID_SALE_USD) continue;

    if (dbOrig <= dbSale || dbOrig > dbSale * MAX_MSRP_RATIO) {
      dbOrig = dbSale;
    }

    const nextRate = dbOrig > dbSale ? Math.round(((dbOrig - dbSale) / dbOrig) * 100) : 0;
    const nextHist = sanitizeHistory(row.price_history, dbSale, todayIsoDate);
    const histChanged = JSON.stringify(row.price_history || []) !== JSON.stringify(nextHist);

    if (Math.abs((Number(row.original_price) || 0) - dbOrig) >= 0.05 || dbRate !== nextRate || histChanged) {
      const patchRes = await fetch(`${baseUrl}/rest/v1/deals?id=eq.${encodeURIComponent(row.id)}`, {
        method: 'PATCH',
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          'Content-Type': 'application/json',
          Prefer: 'return=minimal'
        },
        body: JSON.stringify({
          sale_price: dbSale,
          original_price: dbOrig,
          discount_rate: nextRate,
          price_history: nextHist,
          updated_at: new Date().toISOString()
        })
      });
      if (patchRes.ok) updated++;
    }
  }

  console.log(`Audit complete. Deleted junk: ${deletedJunk}, Updated consistent rows: ${updated}`);
}

auditAllPrices()
  .then(() => process.exit(0))
  .catch(err => {
    console.error('Price audit failed:', err);
    process.exit(1);
  });
