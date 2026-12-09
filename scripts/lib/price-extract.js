// Shared price extraction used by both scripts/sync-deals.js and scripts/audit-prices.js.
// Both scripts must read store pages with the same rules; otherwise the audit step
// overwrites prices the sync step verified (and vice versa).

// ---------------------------------------------------------------------------
// Currencies
// ---------------------------------------------------------------------------

// The only exchange-rate table in the pipeline: every amount is converted to USD with it.
// Fixed approximations, not live rates; update them here when they drift.
// An amount in a currency missing from this table is rejected rather than read as USD.
export const USD_RATE = {
  USD: 1,
  EUR: 1.08,
  GBP: 1.27,
  CAD: 0.73,
  AUD: 0.66,
  NZD: 0.6,
  CHF: 1.13,
  JPY: 0.0067
};
export const MIN_PAID_SALE_PRICE = 4;
export const MAX_VALID_PRICE_USD = 5000;
export const MAX_REASONABLE_DISCOUNT_RATE = 92;

const DOLLAR_CURRENCIES = ['USD', 'CAD', 'AUD', 'NZD'];
const SYMBOL_TO_CODE = {
  'US$': 'USD',
  'CA$': 'CAD',
  'C$': 'CAD',
  'AU$': 'AUD',
  'A$': 'AUD',
  'NZ$': 'NZD',
  '€': 'EUR',
  '£': 'GBP',
  '¥': 'JPY'
};

const CODE_SRC = '(?<![A-Za-z])(?:USD|EUR|GBP|CAD|AUD|NZD|CHF|JPY)(?![A-Za-z])';
const PREFIX_MARK_SRC = `(?:(?<![A-Za-z])(?:US|CA|C|AU|A|NZ)\\$|\\$|€|£|¥|${CODE_SRC})`;
const SUFFIX_MARK_SRC = `(?:€|£|\\$|${CODE_SRC})`;
// "1,299.00", "1.299,00", "1 299,00", "1'299.00", "49,99", "49.99", "199".
// A separator followed by exactly three digits groups thousands; one or two digits are decimals.
// A plain space groups thousands only when a decimal comma follows ("1 299,00"),
// so "x2 149 €" is not read as 2149.
const NUM_SRC =
  "(?<![\\d.,])(?:\\d{1,3}(?:[,.'’\\u00a0\\u202f]\\d{3})+(?:[.,]\\d{1,2})?|\\d{1,3}(?: \\d{3})+,\\d{1,2}|\\d+(?:[.,]\\d{1,2})?)(?!\\d)";
// One amount with its currency marker, either side.
const MONEY_SRC = `(?:${PREFIX_MARK_SRC}\\s*${NUM_SRC}|${NUM_SRC}\\s*${SUFFIX_MARK_SRC})`;

export function round2(n) {
  return Math.round(Number(n) * 100) / 100;
}

// "$", "€", "C$", "eur" ... -> ISO code, or null when unknown.
// A bare "$" means `dollarCurrency` (the page's own currency when it is a dollar one).
export function normalizeCurrency(raw, dollarCurrency = 'USD') {
  const s = String(raw || '').trim();
  if (!s) return null;
  if (s === '$') return dollarCurrency;
  const up = s.toUpperCase();
  if (SYMBOL_TO_CODE[up]) return SYMBOL_TO_CODE[up];
  return USD_RATE[up] ? up : null;
}

// Converts to USD. Returns 0 (never a valid price) for a non-positive amount or an unknown currency.
export function convertToUsd(amount, currencyCodeOrSymbol = 'USD') {
  const num = Number(amount);
  if (!Number.isFinite(num) || num <= 0) return 0;
  const code = normalizeCurrency(currencyCodeOrSymbol);
  if (!code) return 0;
  return round2(num * USD_RATE[code]);
}

// Reads one number written in either US or European style.
// The last "." or "," is the decimal point only when one or two digits follow it.
export function parseAmount(raw) {
  const s = String(raw ?? '').trim().replace(/[\s  '’]/g, '');
  if (!/^\d[\d.,]*$/.test(s)) return NaN;
  const lastSep = Math.max(s.lastIndexOf('.'), s.lastIndexOf(','));
  if (lastSep === -1) return Number(s);
  const decimals = s.length - lastSep - 1;
  if (decimals >= 1 && decimals <= 2) {
    return Number(`${s.slice(0, lastSep).replace(/[.,]/g, '')}.${s.slice(lastSep + 1)}`);
  }
  return Number(s.replace(/[.,]/g, ''));
}

// Every amount in `text` with its currency, in the order it appears:
// [{ pos, amount, currency, usd }]. `currency` is null (and `usd` 0) when it is not one we know.
// Handles "$99", "99 €", "USD 99", "49,99 €", "1.299,00 €" and does not read "$199 $99" as three prices.
export function parseMoneyTokens(text, { dollarCurrency = 'USD' } = {}) {
  const s = String(text || '');
  const hits = [];
  const prefixSpans = [];
  // The trailing code is only looked at, not consumed, so "A$99 CAD 99" still yields "CAD 99".
  for (const m of s.matchAll(new RegExp(`(${PREFIX_MARK_SRC})\\s*(${NUM_SRC})(?=\\s*(${CODE_SRC})|)`, 'g'))) {
    prefixSpans.push([m.index, m.index + m[0].length]);
    // "$199 USD": the code after the number says which dollar it is.
    const mark = m[1] === '$' && m[3] ? m[3] : m[1];
    hits.push({ pos: m.index, amount: parseAmount(m[2]), currency: normalizeCurrency(mark, dollarCurrency) });
  }
  for (const m of s.matchAll(new RegExp(`(${NUM_SRC})\\s*(${SUFFIX_MARK_SRC})(?!\\s*\\d)`, 'g'))) {
    const start = m.index;
    const end = m.index + m[0].length;
    if (prefixSpans.some(([a, b]) => start < b && end > a)) continue;
    hits.push({ pos: start, amount: parseAmount(m[1]), currency: normalizeCurrency(m[2], dollarCurrency) });
  }
  return hits
    .sort((a, b) => a.pos - b.pos)
    .map(h => ({ ...h, usd: h.currency ? convertToUsd(h.amount, h.currency) : 0 }));
}

const isPlausibleUsd = v => v >= MIN_PAID_SALE_PRICE && v < MAX_VALID_PRICE_USD;

// Every plausible price in `text`, converted to USD, in the order it appears.
export function parseMoneyList(text, opts) {
  return parseMoneyTokens(text, opts).map(h => h.usd).filter(isPlausibleUsd);
}

// USD value of the first amount right after a keyword ("now $99", "was 149,00 €"), or 0.
// `keywordSrc` is a regex source, e.g. 'now|sale|only'.
export function findMoneyAfterKeyword(text, keywordSrc, opts) {
  const m = String(text || '').match(new RegExp(`\\b(?:${keywordSrc})\\s*:?\\s*(${MONEY_SRC})`, 'i'));
  if (!m) return 0;
  const tok = parseMoneyTokens(m[1], opts)[0];
  return tok ? tok.usd : 0;
}

// The page's own currency, from product meta tags or JSON-LD offers. null when absent or ambiguous.
// May be a code missing from USD_RATE; callers then get no price instead of a USD guess.
export function detectPageCurrency(html) {
  const s = String(html || '');
  const found = new Set();
  const metaRxs = [
    /<meta[^>]+(?:property|name|itemprop)=["'](?:product:price:currency|og:price:currency|priceCurrency)["'][^>]+content=["']([A-Za-z]{3})["']/gi,
    /<meta[^>]+content=["']([A-Za-z]{3})["'][^>]+(?:property|name|itemprop)=["'](?:product:price:currency|og:price:currency|priceCurrency)["']/gi
  ];
  for (const rx of metaRxs) for (const m of s.matchAll(rx)) found.add(m[1].toUpperCase());
  if (found.size === 0) {
    for (const m of s.matchAll(/"priceCurrency"\s*:\s*"([A-Za-z]{3})"/g)) found.add(m[1].toUpperCase());
  }
  return found.size === 1 ? [...found][0] : null;
}

// What a bare "$" means on a page: its own currency when that is a dollar one, else USD.
function dollarCurrencyOf(pageCurrency) {
  return DOLLAR_CURRENCIES.includes(pageCurrency) ? pageCurrency : 'USD';
}

// Amounts that sit next to a price but are not one: "Save $100", "$9.99/mo".
function stripNonPriceAmounts(text) {
  return String(text || '')
    .replace(new RegExp(`\\b(?:you\\s+save|save|saving|savings)\\s*:?\\s*${MONEY_SRC}`, 'gi'), ' ')
    .replace(new RegExp(`${MONEY_SRC}\\s*(?:\\/|per)\\s*(?:mo|month|yr|year)\\b`, 'gi'), ' ');
}

// One rule for turning "struck-through price" + "text around it" into a sale/original pair.
// The struck-through amounts are never taken as the sale price, and both prices must be
// in the same currency.
export function pickSaleAndOriginal({
  origText,
  saleText,
  dollarCurrency = 'USD',
  maxRatio = 35,
  minDiscount = 5,
  maxDiscount = MAX_REASONABLE_DISCOUNT_RATE,
  badgeDiscount = null,
  badgeTolerance = 15
}) {
  const opts = { dollarCurrency };
  const origArr = parseMoneyTokens(origText, opts).filter(t => isPlausibleUsd(t.usd));
  if (origArr.length === 0) return null;
  const saleArr = parseMoneyTokens(stripNonPriceAmounts(saleText), opts)
    .filter(t => isPlausibleUsd(t.usd))
    .filter(t => !origArr.some(o => o.currency === t.currency && Math.abs(o.amount - t.amount) < 0.005));
  if (saleArr.length === 0) return null;

  const saleTok = saleArr.reduce((a, b) => (b.usd < a.usd ? b : a));
  const sale = saleTok.usd;
  const origTok = origArr.find(o => o.currency === saleTok.currency && o.usd > sale && o.usd <= sale * maxRatio);
  if (!origTok) return null;
  const orig = origTok.usd;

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

// Concrete JSON-LD offer prices as [{ usd, currency }], one per distinct USD value.
function collectJsonLdPrices(html, fallbackCurrency) {
  const prices = new Map();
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
          const currency = normalizeCurrency(off.priceCurrency || fallbackCurrency);
          if (!currency) continue;
          const usd = convertToUsd(parseAmount(off.price), currency);
          if (isPlausibleUsd(usd)) prices.set(round2(usd), currency);
        }
      }
      for (const val of Object.values(node)) {
        if (val && typeof val === 'object') stack.push(val);
      }
    }
  }
  return Array.from(prices, ([usd, currency]) => ({ usd, currency }));
}

// Returns { sale_price, original_price (null when the page shows none), discount_rate } or null.
// Never guesses: if the page has no structured price, several conflicting ones, or a currency
// we have no rate for, it returns null instead of taking the cheapest number found on the page.
export function extractPricesFromStaticHtml(html) {
  if (!html || typeof html !== 'string') return null;

  const pageCurrency = detectPageCurrency(html) || 'USD';
  const opts = { dollarCurrency: dollarCurrencyOf(pageCurrency) };

  let sale = null;
  let saleCurrency = null;
  const ldPrices = collectJsonLdPrices(html, pageCurrency);
  if (ldPrices.length === 1) {
    sale = ldPrices[0].usd;
    saleCurrency = ldPrices[0].currency;
  }

  if (!sale) {
    const amtMeta =
      html.match(/<meta[^>]+(?:property|name)=["'](?:product:price:amount|og:price:amount)["'][^>]+content=["']([0-9.,]+)["']/i) ||
      html.match(/<meta[^>]+content=["']([0-9.,]+)["'][^>]+(?:property|name)=["'](?:product:price:amount|og:price:amount)["']/i);
    if (amtMeta && amtMeta[1]) {
      const usd = convertToUsd(parseAmount(amtMeta[1]), pageCurrency);
      if (isPlausibleUsd(usd)) {
        sale = usd;
        saleCurrency = normalizeCurrency(pageCurrency);
      }
    }
  }

  if (!sale) return null;

  const origCandidates = [];
  const addOrig = (text, maxRatio) => {
    for (const t of parseMoneyTokens(text, opts)) {
      if (t.currency === saleCurrency && t.usd > sale && t.usd <= sale * maxRatio) origCandidates.push(t.usd);
    }
  };

  for (const m of html.matchAll(/<(del|s|strike)\b[^>]*>([^<]{0,40})<\/\1>/gi)) {
    addOrig(m[2], 12);
  }

  const desc = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i);
  if (desc) {
    const was = desc[1].match(new RegExp(`\\bwas\\s*(${MONEY_SRC})`, 'i'));
    if (was) addOrig(was[1], 35);
  }

  const plainText = html
    .replace(/<header[\s\S]*?<\/header>/gi, ' ')
    .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<footer[\s\S]*?<\/footer>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/[ \t\r\n]+/g, ' ');
  const wasRx = new RegExp(`\\b(?:was|list(?:\\s+price)?|regular(?:\\s+price)?|msrp)\\s*:?\\s*(${MONEY_SRC})`, 'gi');
  for (const m of plainText.matchAll(wasRx)) addOrig(m[1], 35);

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
  // Keeps non-breaking spaces: they group thousands in "1 299,00 €".
  const textOf = el => (el ? (el.innerText || el.textContent || el.value || '') : '').replace(/[ \t\r\n\f\v]+/g, ' ').trim();
  const CODES = 'USD|EUR|GBP|CAD|AUD|NZD|CHF|JPY';
  const hasMoneyRx = new RegExp(`[$€£¥]\\s*\\d|\\d\\s*[$€£]|\\b(?:${CODES})\\s*\\d|\\d\\s*(?:${CODES})\\b`);
  const moneyCountRx = new RegExp(`[$€£¥]\\s*\\d|\\d(?:[.,\\u00a0\\u202f]\\d+)*\\s*(?:[$€£]|(?:${CODES})\\b)|\\b(?:${CODES})\\s*\\d`, 'g');
  const hasMoney = t => hasMoneyRx.test(t);
  const moneyCount = t => (t.match(moneyCountRx) || []).length;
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
// Pass `html` when the caller already has page.content(); it is used to find the page's currency.
// Returns { pageTitle, imageUrl, sale_price, original_price, discount_rate } or null.
export async function extractPricesFromRenderedPage(page, url, { html } = {}) {
  const store = storeOf(url);
  const pageHtml = html ?? (await page.content().catch(() => ''));
  const dollarCurrency = dollarCurrencyOf(detectPageCurrency(pageHtml));
  const dom = await page.evaluate(collectDomPricePairs, store);
  if (!dom || !Array.isArray(dom.pairs)) return null;

  for (const pair of dom.pairs) {
    const rule = STORE_RULES[pair.kind] || STORE_RULES.generic;
    const picked = pickSaleAndOriginal({ ...pair, ...rule, dollarCurrency });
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
