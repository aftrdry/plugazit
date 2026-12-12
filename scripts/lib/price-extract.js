// Shared price extraction used by both scripts/sync-deals.js and scripts/audit-prices.js.
// Both scripts must read store pages with the same rules; otherwise the audit step
// overwrites prices the sync step verified (and vice versa).

import { pickProductImage } from './taxonomy.js';

export const USD_RATE = { USD: 1, EUR: 1.08, GBP: 1.27 };
export const MIN_PAID_SALE_PRICE = 4;
export const MAX_VALID_PRICE_USD = 5000;
export const MAX_REASONABLE_DISCOUNT_RATE = 92;

const NUM = '([0-9]+(?:,[0-9]{3})*(?:\\.[0-9]{1,2})?)';

export function round2(n) {
  return Math.round(Number(n) * 100) / 100;
}

// Discount rate as stores show it: whole percent, rounded down (99 off 199 -> 50%, 29 off 149 -> 80%).
export function discountRate(original, sale) {
  const o = Number(original);
  const s = Number(sale);
  if (!(o > 0) || !(s >= 0) || s >= o) return 0;
  return Math.floor(((o - s) / o) * 100 + 1e-9);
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

  // The store's own badge wins (stores differ in how they round); without one, round down.
  const computed = discountRate(orig, sale);
  if (badgeDiscount && Math.abs(badgeDiscount - computed) > badgeTolerance) return null;
  const rate = badgeDiscount || computed;
  if (rate < minDiscount || rate > maxDiscount) return null;

  return { sale_price: round2(sale), original_price: round2(orig), discount_rate: rate };
}

const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };

// "65% off until Jan 05" -> ISO time when the sale ends, or null.
// A date without a time is taken as over once that day has ended everywhere
// (23:59:59 at UTC-12), so a deal is never dropped while the store still shows it.
// A date without a year is the next such date, unless it passed within the last 60 days.
export function parseStoreEndDate(text, now = new Date()) {
  // "until Jan 05", "until Dec, 25" (Acustica), "ends March 3rd, 2027"
  const m = String(text || '').match(/\b(?:until|ends?|expires?|through)\s+([A-Za-z]{3,9})\.?,?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?\b/i);
  if (!m) return null;
  const month = MONTHS[m[1].slice(0, 3).toLowerCase()];
  const day = Number(m[2]);
  if (month === undefined || day < 1 || day > 31) return null;

  const endOf = year => Date.UTC(year, month, day, 23, 59, 59) + 12 * 60 * 60 * 1000;
  let ts;
  if (m[3]) {
    ts = endOf(Number(m[3]));
  } else {
    const nowMs = now.getTime();
    const year = now.getUTCFullYear();
    ts = endOf(year);
    if (ts < nowMs - 60 * 24 * 60 * 60 * 1000) ts = endOf(year + 1);
    else if (ts > nowMs + 300 * 24 * 60 * 60 * 1000) ts = endOf(year - 1);
  }
  return Number.isNaN(ts) ? null : new Date(ts).toISOString();
}

// Price history as stored in deals.price_history: [{ date: 'YYYY-MM-DD', price, season? }].
// - drops readings above the original price (impossible: a misread bundle or other product)
//   and below 40% of the current sale price (misreads of other amounts on the page);
// - several readings on one date keep the original-price marker and that date's last reading;
// - the current sale price is always the last point.
export function cleanPriceHistory(history, currentSale, currentOriginal, todayIsoDate, maxPoints = 16) {
  const sale = round2(currentSale);
  const orig = Number(currentOriginal) > sale ? round2(currentOriginal) : sale;
  const floor = Math.max(MIN_PAID_SALE_PRICE, round2(sale * 0.4));
  const isMsrp = price => orig > sale && Math.abs(price - orig) < 0.005;

  const list = (Array.isArray(history) ? history : [])
    .filter(pt => pt && Number.isFinite(Number(pt.price)))
    .map(pt => ({
      date: /^\d{4}-\d{2}-\d{2}$/.test(String(pt.date)) ? String(pt.date) : String(pt.date || '').replace(/\./g, '-'),
      price: round2(Number(pt.price)),
      ...(pt.season ? { season: String(pt.season) } : {})
    }))
    .filter(pt => /^\d{4}-\d{2}-\d{2}$/.test(pt.date) && pt.price >= floor && pt.price <= orig + 0.005);

  const out = [];
  for (let i = 0; i < list.length; ) {
    let j = i;
    while (j < list.length && list[j].date === list[i].date) j++;
    const sameDay = list.slice(i, j);
    const last = sameDay[sameDay.length - 1];
    const marker = sameDay.slice(0, -1).find(pt => isMsrp(pt.price));
    if (marker && !isMsrp(last.price)) out.push(marker);
    const prev = out[out.length - 1];
    if (!prev || prev.date !== last.date || Math.abs(prev.price - last.price) >= 0.005) out.push(last);
    i = j;
  }

  const lastPt = out[out.length - 1];
  if (!lastPt || Math.abs(lastPt.price - sale) >= 0.005) out.push({ date: todayIsoDate, price: sale });
  return out.slice(-maxPoints);
}

// Store pages that pick a currency from the visitor's location.
export function withStoreCurrencyHint(url) {
  // Spitfire and IK Multimedia price by visitor region; ?currency=USD shows the USD prices.
  if (/spitfireaudio\.com|ikmultimedia\.com/i.test(url) && !/[?&]currency=/i.test(url)) {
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
// Toontrack (WooCommerce theme): the product's own price block reads "Regular USD 89 · Sale USD 71",
// with the regular price in <del class="sale_price_stroke">. Its JSON-LD offers carry the same numbers
// under the wrong currencies ("143 EUR", "1356 SEK"), so the generic reader must not be used there.
// Returns the pair, { sale = original, discount 0 } when the block shows one price, or null when the
// page has no such block (every other store).
function toontrackPanelPrices(html) {
  const start = html.indexOf('class="product-submenu-price');
  if (start === -1) return null;
  const block = html.slice(start, start + 4000)
    .replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/\s+/g, ' ');
  const amount = label => {
    const m = block.match(new RegExp(`${label}\\s+USD\\s*${NUM}`, 'i'));
    return m ? toNumber(m[1]) : NaN;
  };
  const regular = amount('Regular');
  const sale = amount('Sale');
  if (Number.isFinite(regular) && Number.isFinite(sale)) {
    if (!(sale >= MIN_PAID_SALE_PRICE) || !(regular > sale) || regular >= MAX_VALID_PRICE_USD) return null;
    return { sale_price: round2(sale), original_price: round2(regular), discount_rate: discountRate(regular, sale) };
  }
  // No sale: the block shows a single "USD 89" and no Regular / Sale labels.
  const head = block.slice(0, 300);
  const only = head.match(new RegExp(`USD\\s*${NUM}`, 'i'));
  if (only && !/\b(?:Regular|Sale)\b/i.test(head)) {
    const price = toNumber(only[1]);
    if (price >= MIN_PAID_SALE_PRICE && price < MAX_VALID_PRICE_USD) return { sale_price: round2(price), original_price: round2(price), discount_rate: 0 };
  }
  return null;
}

export function extractPricesFromStaticHtml(html) {
  if (!html || typeof html !== 'string') return null;
  const toontrack = toontrackPanelPrices(html);
  if (toontrack) return toontrack;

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
  return { sale_price: round2(sale), original_price: orig ? round2(orig) : null, discount_rate: orig ? discountRate(orig, sale) : 0 };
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
  // Soundtoys shows the regular price as <span class="full-price saledisplay">$199</span>
  // next to "On Sale $69", without a line-through: it uses the generic rule with that span
  // counted as the struck price.
  if (/soundtoys\.com/i.test(url)) return 'soundtoys';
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
    const m = t.match(/(\d{1,2})\s*%\s*off/i) || t.match(/\bsave\s*(\d{1,2})\s*%/i);
    return m ? Number(m[1]) : null;
  };
  const EXCLUDE = "[class*='bundle'], [class*='related'], [class*='upsell'], [class*='free-gift'], [class*='recommend'], footer, nav, header";

  const h1 = Array.from(document.querySelectorAll('h1')).find(isVis) || document.querySelector('h1');
  // Pages without an h1 (Acustica): the product name from og:title / <title>, before " | ".
  const ogTitle = document.querySelector("meta[property='og:title']");
  // "MYSTIC 2 - Tube Channel Strip with NOVA | Acustica Audio" -> "MYSTIC 2"; "SQUID-3 by Acustica Audio" -> "SQUID-3";
  // "THING synth Suite: 80s polysynth power ..." -> "THING synth Suite"
  const pageTitle = textOf(h1) || String((ogTitle && ogTitle.getAttribute('content')) || document.title || '')
    .split(/\s+[|–—-]\s+|:\s+/)[0].replace(/\s+by\s+[A-Z][\w .&-]{1,40}$/, '').trim();
  // What the store says the product is, for categories (never for prices).
  const metaDesc = document.querySelector("meta[name='description'], meta[property='og:description']");
  const pageDescription = `${document.title || ''} ${(metaDesc && metaDesc.getAttribute('content')) || ''}`.replace(/\s+/g, ' ').trim().slice(0, 400);
  // Maker shown next to the product name (Plugin Boutique: <a href="/manufacturers/89-XLN-Audio">).
  let brandName = '';
  for (let cur = h1 && h1.parentElement, i = 0; cur && i < 4 && !brandName; i++, cur = cur.parentElement) {
    const a = cur.querySelector("a[href*='/manufacturers/']");
    if (a) brandName = textOf(a);
  }
  // Every share image the page declares, in order; Node picks the first product image (pickProductImage).
  const imageUrl = Array.from(document.querySelectorAll("meta[property='og:image'], meta[property='og:image:secure_url'], meta[name='twitter:image'], meta[property='twitter:image']"))
    .map(m => (m.getAttribute('content') || '').trim())
    .filter(u => /^https?:\/\//i.test(u));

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
  // Soundtoys: the product header (.product-info) is the purchase panel; the rest of the page lists
  // bundles with their own prices. A plugin "Not sold individually" has no price of its own.
  if (store === 'soundtoys' && h1 && h1.closest('.product-info')) {
    panel = h1.closest('.product-info');
    if (/not\s+sold\s+individually/i.test(textOf(panel))) {
      return { pageTitle, brandName, pageDescription, imageUrl, pairs: [], panelText: '', panelHasStrike: false };
    }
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
    : "del, s, strike, .line-through, .oldPrice, [class*='line-through'], [class*='strike'], [class*='was'], [class*='regular']"
      + (store === 'soundtoys' ? ", .full-price.saledisplay" : "");

  // Generic stores: also prices struck through by CSS only (Heavyocity: <span class="tif-ml-5"> with
  // text-decoration: line-through; Native Instruments: .compare-at-price).
  const cssStruck = scope => store !== 'generic' ? [] : Array.from(scope.querySelectorAll('span, div, p, small, s, del, bdi'))
    .filter(el => el.children.length === 0 && /line-through/.test(window.getComputedStyle(el).textDecorationLine || ''));
  const strikesIn = scope => Array.from(new Set(Array.from(scope.querySelectorAll(strikeSel)).concat(cssStruck(scope))));

  const fromStrikes = (scope, kind) => {
    const strikes = strikesIn(scope)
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
        // "You save $332.80" is not a price: a box needs two prices of its own (Native Instruments).
        if (boxTxt.length < 260 && moneyCount(boxTxt.replace(/\b(?:you\s+save|save|savings?)\s*:?\s*[$€£]\s*[\d.,]+/gi, ' ')) >= 2) {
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
  // Plugin Boutique and Soundtoys pages list many other products; only trust the main panel there.
  if ((store !== 'pluginboutique' && store !== 'soundtoys') || !panel) fromStrikes(document.body, genericKind);

  const panelHasStrike = !!panel && strikesIn(panel)
    .some(el => isVis(el) && !el.closest(EXCLUDE) && hasMoney(textOf(el)));
  return { pageTitle, brandName, pageDescription, imageUrl, pairs: pairs.slice(0, 40), panelText: panel ? textOf(panel).slice(0, 2000) : '', panelHasStrike };
}

// Reads the sale/original pair shown in the main purchase panel of an already-loaded page.
// Returns { pageTitle, imageUrl, sale_price, original_price, discount_rate, ends_at } or null.
// When the panel shows one price and nothing struck through, the product is not on sale:
// that comes back as sale_price === original_price with discount_rate 0.
export async function extractPricesFromRenderedPage(page, url) {
  const store = storeOf(url);
  const dom = await page.evaluate(collectDomPricePairs, store);
  if (!dom || !Array.isArray(dom.pairs)) return null;
  // A 404 page can still list other products with prices (Native Instruments' "Page not found").
  if (/^(?:page\s+not\s+found|404\b|not\s+found)/i.test(String(dom.pageTitle || '').trim())) return null;

  for (const pair of dom.pairs) {
    const rule = STORE_RULES[pair.kind] || STORE_RULES.generic;
    const picked = pickSaleAndOriginal({ ...pair, ...rule });
    if (picked) {
      return {
        pageTitle: dom.pageTitle || '',
        brandName: dom.brandName && dom.brandName.length <= 60 ? dom.brandName : '',
        pageDescription: dom.pageDescription || '',
        imageUrl: pickProductImage([].concat(dom.imageUrl || [])),
        ends_at: parseStoreEndDate(pair.saleText) || parseStoreEndDate(dom.panelText),
        ...picked
      };
    }
  }

  if (dom.panelText && !dom.panelHasStrike) {
    const amounts = Array.from(new Set(parseMoneyList(stripNonPriceAmounts(dom.panelText)).map(round2)));
    if (amounts.length === 1) {
      return {
        pageTitle: dom.pageTitle || '',
        brandName: dom.brandName && dom.brandName.length <= 60 ? dom.brandName : '',
        pageDescription: dom.pageDescription || '',
        imageUrl: pickProductImage([].concat(dom.imageUrl || [])),
        ends_at: null,
        sale_price: amounts[0],
        original_price: amounts[0],
        discount_rate: 0
      };
    }
  }
  return null;
}

// True when a page loaded in the browser shows (next to) nothing: the product is gone.
// Only for rendered pages: a plain fetch of a bot-protected store can also come back empty.
export async function isRenderedPageEmpty(page) {
  const len = await page.evaluate(() => (document.body ? (document.body.innerText || '').replace(/\s+/g, ' ').trim().length : 0));
  return len < 40;
}
