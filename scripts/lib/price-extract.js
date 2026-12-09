// Shared price extraction used by both scripts/sync-deals.js and scripts/audit-prices.js.
// Both scripts must read store pages with the same rules; otherwise the audit step
// overwrites prices the sync step verified (and vice versa).

export const USD_RATE = { USD: 1, EUR: 1.08, GBP: 1.27 };
export const MIN_PAID_SALE_PRICE = 4;
export const MAX_VALID_PRICE_USD = 5000;
export const MAX_REASONABLE_DISCOUNT_RATE = 92;

const NUM = '([0-9]+(?:,[0-9]{3})*(?:\\.[0-9]{1,2})?)';

export function round2(n) {
  return Math.round(Number(n) * 100) / 100;
}

export function convertToUsd(amount, currencyCodeOrSymbol) {
  const num = Number(amount);
  if (!Number.isFinite(num) || num <= 0) return 0;
  const raw = String(currencyCodeOrSymbol || 'USD').trim().toUpperCase();
  let rate = 1;
  if (raw === 'EUR' || raw === '€') rate = USD_RATE.EUR;
  else if (raw === 'GBP' || raw === '£') rate = USD_RATE.GBP;
  return round2(num * rate);
}

function toNumber(raw) {
  return parseFloat(String(raw).replace(/,/g, ''));
}

// Every plausible price in `text`, converted to USD, in the order it appears.
// Handles "$99" and "99 €" forms without counting "$199 $99" as three prices.
export function parseMoneyList(text) {
  const s = String(text || '');
  const hits = [];
  const prefixSpans = [];
  for (const m of s.matchAll(new RegExp(`([$€£])\\s*${NUM}`, 'g'))) {
    prefixSpans.push([m.index, m.index + m[0].length]);
    hits.push({ pos: m.index, usd: convertToUsd(toNumber(m[2]), m[1]) });
  }
  for (const m of s.matchAll(new RegExp(`${NUM}\\s*([$€£])(?!\\s*[0-9])`, 'g'))) {
    const start = m.index;
    const end = m.index + m[0].length;
    if (prefixSpans.some(([a, b]) => start < b && end > a)) continue;
    hits.push({ pos: start, usd: convertToUsd(toNumber(m[1]), m[2]) });
  }
  return hits
    .sort((a, b) => a.pos - b.pos)
    .map(h => h.usd)
    .filter(v => v >= MIN_PAID_SALE_PRICE && v < MAX_VALID_PRICE_USD);
}

// Amounts that sit next to a price but are not one: "Save $100", "$9.99/mo".
function stripNonPriceAmounts(text) {
  return String(text || '')
    .replace(new RegExp(`\\b(?:you\\s+save|save|saving|savings)\\s*:?\\s*(?:[$€£]\\s*${NUM}|${NUM}\\s*[$€£])`, 'gi'), ' ')
    .replace(new RegExp(`(?:[$€£]\\s*${NUM}|${NUM}\\s*[$€£])\\s*(?:\\/|per)\\s*(?:mo|month|yr|year)\\b`, 'gi'), ' ');
}

// One rule for turning "struck-through price" + "text around it" into a sale/original pair.
// The struck-through amounts are never taken as the sale price.
export function pickSaleAndOriginal({
  origText,
  saleText,
  maxRatio = 35,
  minDiscount = 5,
  maxDiscount = MAX_REASONABLE_DISCOUNT_RATE,
  badgeDiscount = null,
  badgeTolerance = 15
}) {
  const origArr = parseMoneyList(origText);
  if (origArr.length === 0) return null;
  const saleArr = parseMoneyList(stripNonPriceAmounts(saleText))
    .filter(v => !origArr.some(o => Math.abs(o - v) < 0.005));
  if (saleArr.length === 0) return null;

  const sale = Math.min(...saleArr);
  const orig = origArr.find(v => v > sale && v <= sale * maxRatio);
  if (!orig) return null;

  const rate = Math.round(((orig - sale) / orig) * 100);
  if (rate < minDiscount || rate > maxDiscount) return null;
  if (badgeDiscount && Math.abs(badgeDiscount - rate) > badgeTolerance) return null;

  return { sale_price: round2(sale), original_price: round2(orig), discount_rate: rate };
}

// Store pages that pick a currency from the visitor's location.
export function withStoreCurrencyHint(url) {
  if (/spitfireaudio\.com/i.test(url) && !/[?&]currency=/i.test(url)) {
    return `${url}${url.includes('?') ? '&' : '?'}currency=USD`;
  }
  return url;
}

// ---------------------------------------------------------------------------
// Static HTML (plain fetch, no JavaScript)
// ---------------------------------------------------------------------------

function collectJsonLdPrices(html, fallbackCurrency) {
  const prices = [];
  const blocks = Array.from(String(html).matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi));
  for (const blk of blocks) {
    let parsed;
    try {
      parsed = JSON.parse(blk[1].trim());
    } catch {
      continue;
    }
    const stack = [parsed];
    while (stack.length > 0) {
      const node = stack.pop();
      if (!node || typeof node !== 'object') continue;
      if (Array.isArray(node)) {
        stack.push(...node);
        continue;
      }
      if (node.offers) {
        const offers = Array.isArray(node.offers) ? node.offers : [node.offers];
        for (const off of offers) {
          // Only a concrete `price`. lowPrice/highPrice of an AggregateOffer span
          // different editions and are neither a sale nor an original price.
          if (!off || off.price === undefined || off.price === null) continue;
          const usd = convertToUsd(toNumber(off.price), off.priceCurrency || fallbackCurrency);
          if (usd >= MIN_PAID_SALE_PRICE && usd < MAX_VALID_PRICE_USD) prices.push(usd);
        }
      }
      for (const val of Object.values(node)) {
        if (val && typeof val === 'object') stack.push(val);
      }
    }
  }
  return Array.from(new Set(prices.map(round2)));
}

// Returns { sale_price, original_price (null when the page shows none), discount_rate } or null.
// Never guesses: if the page has no structured price, or several conflicting ones, it returns null
// instead of taking the cheapest number found anywhere on the page.
export function extractPricesFromStaticHtml(html) {
  if (!html || typeof html !== 'string') return null;

  let currency = 'USD';
  const currMeta =
    html.match(/<meta[^>]+(?:property|name)=["'](?:product:price:currency|og:price:currency)["'][^>]+content=["']([A-Z]{3})["']/i) ||
    html.match(/<meta[^>]+content=["']([A-Z]{3})["'][^>]+(?:property|name)=["'](?:product:price:currency|og:price:currency)["']/i);
  if (currMeta && currMeta[1]) currency = currMeta[1].toUpperCase();

  let sale = null;
  const ldPrices = collectJsonLdPrices(html, currency);
  if (ldPrices.length === 1) sale = ldPrices[0];

  if (!sale) {
    const amtMeta =
      html.match(/<meta[^>]+(?:property|name)=["'](?:product:price:amount|og:price:amount)["'][^>]+content=["']([0-9.,]+)["']/i) ||
      html.match(/<meta[^>]+content=["']([0-9.,]+)["'][^>]+(?:property|name)=["'](?:product:price:amount|og:price:amount)["']/i);
    if (amtMeta && amtMeta[1]) {
      const usd = convertToUsd(toNumber(amtMeta[1]), currency);
      if (usd >= MIN_PAID_SALE_PRICE && usd < MAX_VALID_PRICE_USD) sale = usd;
    }
  }

  if (!sale) return null;

  const origCandidates = [];

  for (const m of html.matchAll(new RegExp(`<(?:del|s|strike)[^>]*>[^<$€£]{0,12}([$€£])\\s*${NUM}[^<]*<\\/(?:del|s|strike)>`, 'gi'))) {
    const usd = convertToUsd(toNumber(m[2]), m[1]);
    if (usd > sale && usd <= sale * 12) origCandidates.push(usd);
  }

  const descWas = html.match(new RegExp(`<meta[^>]+name=["']description["'][^>]+content=["'][^"']*?\\bwas\\s*([$€£])\\s*${NUM}`, 'i'));
  if (descWas) {
    const usd = convertToUsd(toNumber(descWas[2]), descWas[1]);
    if (usd > sale && usd <= sale * 35) origCandidates.push(usd);
  }

  const plainText = html
    .replace(/<header[\s\S]*?<\/header>/gi, ' ')
    .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<footer[\s\S]*?<\/footer>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ');
  const wasRx = new RegExp(`\\b(?:was|list(?:\\s+price)?|regular(?:\\s+price)?|msrp)\\s*:?\\s*(?:([$€£])\\s*${NUM}|${NUM}\\s*([$€£]))`, 'gi');
  for (const m of plainText.matchAll(wasRx)) {
    const usd = m[1] ? convertToUsd(toNumber(m[2]), m[1]) : convertToUsd(toNumber(m[3]), m[4]);
    if (usd > sale && usd <= sale * 35) origCandidates.push(usd);
  }

  const orig = origCandidates.length > 0 ? Math.min(...origCandidates) : null;
  const discountRate = orig ? Math.round(((orig - sale) / orig) * 100) : 0;
  return { sale_price: round2(sale), original_price: orig ? round2(orig) : null, discount_rate: discountRate };
}

// ---------------------------------------------------------------------------
// Rendered page (Playwright)
// ---------------------------------------------------------------------------

const STORE_RULES = {
  pluginboutique: { maxRatio: 15, minDiscount: 10, badgeTolerance: 12 },
  waves: { maxRatio: 25, minDiscount: 10, badgeTolerance: 15 },
  generic: { maxRatio: 35, minDiscount: 5, badgeTolerance: 15 }
};

function storeOf(url) {
  if (/pluginboutique\.com/i.test(url)) return 'pluginboutique';
  if (/waves\.com/i.test(url)) return 'waves';
  return 'generic';
}

// Runs inside the browser: must not reference anything outside its own body.
// Returns candidate { origText, saleText, badgeDiscount, kind } pairs, best first.
function collectDomPricePairs(store) {
  const isVis = el => {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    const s = window.getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.display !== 'none' && s.visibility !== 'hidden';
  };
  const textOf = el => (el ? (el.innerText || el.textContent || el.value || '') : '').replace(/\s+/g, ' ').trim();
  const hasMoney = t => /[$€£]\s*\d|\d\s*[$€£]/.test(t);
  const moneyCount = t => (t.match(/[$€£]\s*\d|\d(?:[.,]\d+)?\s*[$€£]/g) || []).length;
  const badgeOf = t => {
    const m = t.match(/(\d{1,2})\s*%\s*off/i);
    return m ? Number(m[1]) : null;
  };
  const EXCLUDE = "[class*='bundle'], [class*='related'], [class*='upsell'], [class*='free-gift'], [class*='recommend'], footer, nav, header";

  const h1 = Array.from(document.querySelectorAll('h1')).find(isVis) || document.querySelector('h1');
  const pageTitle = textOf(h1);
  const og = document.querySelector("meta[property='og:image'], meta[name='twitter:image']");
  const imageUrl = og ? (og.getAttribute('content') || '').trim() : '';

  // Main purchase panel: the nearest ancestor of the h1 that also holds the buy button.
  const buyBtn = Array.from(document.querySelectorAll("button, a, input[type='submit']"))
    .find(el => isVis(el) && /add to (cart|basket)|buy now|purchase/i.test(textOf(el)));
  let panel = null;
  if (h1 && buyBtn) {
    let cur = h1.parentElement;
    for (let i = 0; i < 6 && cur; i++) {
      if (cur.contains(buyBtn) && isVis(cur)) {
        panel = cur;
        break;
      }
      cur = cur.parentElement;
    }
  } else if (buyBtn) {
    panel = buyBtn.closest('section, form, div');
  }

  const pairs = [];
  const seen = new Set();
  const push = (origText, saleText, kind) => {
    const key = `${origText}||${saleText}`;
    if (seen.has(key)) return;
    seen.add(key);
    pairs.push({ origText, saleText, badgeDiscount: badgeOf(saleText), kind });
  };

  const strikeSel = store === 'pluginboutique'
    ? "del, s, strike, .line-through, [class*='line-through'], [class*='strike']"
    : "del, s, strike, .line-through, .oldPrice, [class*='line-through'], [class*='strike'], [class*='was'], [class*='regular']";

  const fromStrikes = (scope, kind) => {
    const strikes = Array.from(scope.querySelectorAll(strikeSel))
      .filter(isVis)
      .filter(el => !el.closest(EXCLUDE) && hasMoney(textOf(el)));
    for (const sEl of strikes) {
      const sTxt = textOf(sEl);
      if (store !== 'pluginboutique') {
        for (const sib of [sEl.previousElementSibling, sEl.nextElementSibling]) {
          if (sib && isVis(sib) && hasMoney(textOf(sib))) push(sTxt, textOf(sib), kind);
        }
      }
      let box = sEl.parentElement;
      for (let step = 0; step < 4 && box && scope.contains(box); step++) {
        const boxTxt = textOf(box);
        if (boxTxt.length < 260 && moneyCount(boxTxt) >= 2) {
          push(sTxt, boxTxt, kind);
          break;
        }
        box = box.parentElement;
      }
    }
  };

  if (store === 'waves') {
    const els = Array.from(document.querySelectorAll("del, s, strike, .line-through, [class*='price'], [class*='sale'], [class*='list-price'], [class*='retail']"))
      .filter(isVis)
      .filter(el => !el.closest(EXCLUDE));
    for (const el of els) {
      const p = el.parentElement;
      if (!p || !isVis(p)) continue;
      const txt = textOf(p);
      if (txt.length > 2 && txt.length < 220 && moneyCount(txt) >= 2) {
        const strike = p.querySelector("del, s, strike, .line-through, [class*='line-through']");
        if (strike) push(textOf(strike), txt, 'waves');
      }
    }
  }

  const genericKind = store === 'pluginboutique' ? 'pluginboutique' : 'generic';
  if (panel) fromStrikes(panel, genericKind);
  // Plugin Boutique pages list many other products; only trust the main panel there.
  if (store !== 'pluginboutique' || !panel) fromStrikes(document.body, genericKind);

  return { pageTitle, imageUrl, pairs: pairs.slice(0, 40) };
}

// Reads the sale/original pair shown in the main purchase panel of an already-loaded page.
// Returns { pageTitle, imageUrl, sale_price, original_price, discount_rate } or null.
export async function extractPricesFromRenderedPage(page, url) {
  const store = storeOf(url);
  const dom = await page.evaluate(collectDomPricePairs, store);
  if (!dom || !Array.isArray(dom.pairs)) return null;

  for (const pair of dom.pairs) {
    const rule = STORE_RULES[pair.kind] || STORE_RULES.generic;
    const picked = pickSaleAndOriginal({ ...pair, ...rule });
    if (picked) {
      return {
        pageTitle: dom.pageTitle || '',
        imageUrl: dom.imageUrl && /^https?:\/\//i.test(dom.imageUrl) ? dom.imageUrl : null,
        ...picked
      };
    }
  }
  return null;
}
