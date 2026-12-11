// What goes into an Instagram post, and its caption. Pure functions (tested in social.test.js).
//
// Two kinds of post:
// - 'deals': the day's best paid deals, one per brand, never a deal posted in the last 14 days.
// - 'free':  freebies listed in the last 7 days that were never posted. Only on request (--kind free):
//            freebies are mostly permanent and familiar, so the daily post is always about paid deals.
// Paid deals are "notable" first: a well-known brand, or a big cut on a full-priced product
// (isNotableDeal). Lesser deals only fill a post that would otherwise have fewer than 3 items.
//
// Captions open with the advertising notice (Korean FTC endorsement guideline: at the start, visible
// without "more"). Prices are the store's USD prices as stored by the sync and checked every 6 h by
// the price audit; the caption says they can change.
import { isTrustedProductImage, classifyDeal } from '../lib/taxonomy.js';
import { createDiversityGate } from '../lib/order.js';

const DAY = 24 * 60 * 60 * 1000;
export const REPOST_AFTER_DAYS = 14;
export const NEW_FREEBIE_DAYS = 7;
export const MIN_DISCOUNT = 30;

const t = v => { const n = Date.parse(v || ''); return Number.isFinite(n) ? n : NaN; };

// The sync stores the store's own end date when the page shows one (whole seconds, usually :59:59 or
// midnight); otherwise a default 14-day window computed from "now" (milliseconds left in). Only a store
// date is shown to followers as a deadline.
export function isStoreEndDate(iso) {
  const ms = t(iso);
  if (!Number.isFinite(ms)) return false;
  const d = new Date(ms);
  if (d.getUTCMilliseconds() !== 0) return false;
  return d.getUTCSeconds() === 59 || (d.getUTCHours() === 0 && d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0);
}

function postedRecently(history, id, now, days = REPOST_AFTER_DAYS) {
  return (history || []).some(h => String(h.id) === String(id) && now - t(h.posted_at) < days * DAY);
}

function usable(row, now) {
  if (!row || row.is_active === false) return false;
  if (!String(row.source_url || row.affiliate_url || '').startsWith('https://')) return false;
  if (!isTrustedProductImage(row.image_url)) return false; // a card without the product's picture is not posted
  const end = t(row.expires_at);
  if (Number.isFinite(end) && end - now < DAY) return false; // ends within a day: too late to post
  return true;
}

// Brands most producers know: a post leads with them (a -70% Soundtoys deal draws more than a -85%
// plugin nobody has heard of). Others still appear when their deal is clearly better.
const WELL_KNOWN_RX = /^(?:soundtoys|waves|universal audio|uad|fabfilter|izotope|native instruments|arturia|spitfire audio|heavyocity|orchestral tools|valhalla dsp|xfer records|u-he|output|slate digital|softube|eventide|xln audio|celemony|brainworx|plugin alliance|ssl|solid state logic|neural dsp|ik multimedia|toontrack|spectrasonics|kilohearts|baby audio|acustica audio|8dio|eastwest|cherry audio|tokyo dawn labs)$/i;

export function scoreDeal(row, now) {
  const rate = Number(row.discount_rate) || 0;
  const orig = Number(row.original_price) || 0;
  const ageDays = (now - t(row.created_at)) / DAY;
  const fresh = Number.isFinite(ageDays) && ageDays <= 3 ? 8 : 0;
  const known = WELL_KNOWN_RX.test(String(row.brand || '').trim()) ? 15 : 0;
  return rate + Math.min(10, Math.log10(Math.max(orig, 1)) * 4) + fresh + known;
}

export const isWellKnownBrand = brand => WELL_KNOWN_RX.test(String(brand || '').trim());

// Worth a follower's attention: a brand producers know, or at least 50% off a product that normally
// costs $99 or more (a flagship, not a $19 utility).
export function isNotableDeal(row) {
  if (isWellKnownBrand(row.brand)) return true;
  return Number(row.discount_rate) >= 50 && Number(row.original_price) >= 99;
}

export function selectDeals(rows, { now = Date.now(), history = [], count = 5, minDiscount = MIN_DISCOUNT } = {}) {
  const gate = createDiversityGate([], { brandMax: 1, seriesMax: 1 }); // one per brand in a post
  const ranked = (rows || [])
    .filter(r => !r.is_free && usable(r, now))
    .filter(r => Number(r.discount_rate) >= minDiscount && Number(r.sale_price) > 0 && Number(r.original_price) > Number(r.sale_price))
    .filter(r => !postedRecently(history, r.id, now))
    .sort((a, b) => (isNotableDeal(b) - isNotableDeal(a)) || scoreDeal(b, now) - scoreDeal(a, now) || Number(a.id) - Number(b.id));
  const out = [];
  for (const r of ranked) {
    if (out.length >= count) break;
    const item = { brand: r.brand, title: r.title, is_free: false };
    if (gate.check(item)) continue;
    gate.add(item);
    out.push(r);
  }
  return out;
}

export function selectFreebies(rows, { now = Date.now(), history = [], count = 5 } = {}) {
  const gate = createDiversityGate([], { freeBrandMax: 2 });
  const ranked = (rows || [])
    .filter(r => r.is_free && usable(r, now))
    .filter(r => now - t(r.created_at) <= NEW_FREEBIE_DAYS * DAY)
    .filter(r => !postedRecently(history, r.id, now, 3650)) // a freebie is posted once
    .sort((a, b) => t(b.created_at) - t(a.created_at) || Number(a.id) - Number(b.id));
  const out = [];
  for (const r of ranked) {
    if (out.length >= count) break;
    const item = { brand: r.brand, title: r.title, is_free: true };
    if (gate.check(item)) continue;
    gate.add(item);
    out.push(r);
  }
  return out;
}

// The automatic post is always paid deals; a freebie roundup is made only with --kind free.
// Korean calendar day (KST) of a timestamp, e.g. '2026-12-10'.
export function kstDay(ms) {
  return new Date(Number(ms) + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

// The schedule fires several times each evening so a delayed or dropped GitHub run never costs a day;
// the first run that posts wins and the later ones see this and stop.
export function postedToday(history, now = Date.now()) {
  const today = kstDay(now);
  return (history || []).some(h => Number.isFinite(Date.parse(h.posted_at)) && kstDay(Date.parse(h.posted_at)) === today);
}

// Scheduled posts go out only in the Korean evening peak. GitHub sometimes runs a scheduled job
// hours late (12/11 one ran at 15:49 KST); such a run must not post in the afternoon.
export const POST_WINDOW_KST = { from: 20 * 60, to: 24 * 60 }; // minutes after midnight KST: 20:00-24:00
export function inPostingWindow(now = Date.now()) {
  const d = new Date(Number(now) + 9 * 60 * 60 * 1000);
  const m = d.getUTCHours() * 60 + d.getUTCMinutes();
  return m >= POST_WINDOW_KST.from && m < POST_WINDOW_KST.to;
}

// Why a scheduled run should not post now, or '' when it may.
export function scheduledSkipReason(history, now = Date.now()) {
  if (!inPostingWindow(now)) return 'outside the 20:00-24:00 KST posting window';
  if (postedToday(history, now)) return 'already posted today (KST)';
  return '';
}

export function pickPostKind() {
  return 'deals';
}

const usd = n => {
  const v = Number(n);
  return `$${v.toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 })}`;
};
const mmdd = ms => {
  // Korean date (KST) for followers
  const d = new Date(ms + 9 * 60 * 60 * 1000);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}`;
};

export function subLabel(row) {
  const c = classifyDeal({ title: row.title, brand: row.brand, category: row.category, url: row.source_url, isFree: !!row.is_free });
  return c.paidSub || c.sub || '';
}

// Card data shared by the image template and the caption.
export function toCard(row, now = Date.now()) {
  const end = isStoreEndDate(row.expires_at) ? t(row.expires_at) : NaN;
  return {
    id: row.id,
    brand: String(row.brand || '').trim(),
    title: String(row.title || '').replace(/\s*\((?:free[^)]*|[^)]*library[^)]*)\)\s*$/i, '').trim(),
    image: String(row.image_url || '').replace(/&amp;/g, '&').replace(/^http:\/\//, 'https://'),
    isFree: !!row.is_free,
    rate: Math.round(Number(row.discount_rate) || 0),
    sale: row.is_free ? 'FREE' : usd(row.sale_price),
    original: row.is_free ? '' : usd(row.original_price),
    until: Number.isFinite(end) ? `${mmdd(end)}까지` : '',
    sub: subLabel(row)
  };
}

const HASHTAGS = {
  deals: ['#플러그인할인', '#VST플러그인', '#작곡', '#믹싱', '#마스터링', '#홈레코딩', '#음악프로듀서', '#가상악기', '#미디작곡', '#pluginsale', '#vstplugins', '#musicproducer'],
  free: ['#무료플러그인', '#무료VST', '#VST플러그인', '#작곡', '#믹싱', '#홈레코딩', '#음악프로듀서', '#가상악기', '#freeplugins', '#freevst', '#musicproducer']
};

export const AD_NOTICE = '광고 · 이 게시물에는 제휴 링크가 포함되어 있어요.';

// The first line is what the feed shows before "more": it names the count, the deepest cut and the
// products themselves. The advertising notice closes the caption.
export function buildCaption(kind, cards, { now = Date.now() } = {}) {
  const names = cards.map(c => c.title);
  const teaser = names.length > 2 ? `${names.slice(0, 2).join(', ')} 외 ${names.length - 2}종` : names.join(', ');
  const lines = [];
  if (kind === 'free') {
    lines.push(`🎁 이번 주 새로 나온 무료 플러그인 ${cards.length}종 | ${teaser}`, '');
    cards.forEach((c, i) => lines.push(`${i + 1}. ${c.brand} ${c.title}${c.sub ? ` · ${c.sub}` : ''}`));
    lines.push('', '모두 공식 사이트에서 무료로 받을 수 있는지 확인한 제품이에요.');
  } else {
    const maxRate = Math.max(...cards.map(c => Number(c.rate) || 0));
    lines.push(`🔥 이번 주 할인 중인 플러그인 ${cards.length}종, 최대 ${maxRate}% OFF | ${teaser}`, '');
    cards.forEach((c, i) => lines.push(`${i + 1}. ${c.brand} ${c.title} −${c.rate}% ${c.sale} (정가 ${c.original})${c.until ? ` ~${c.until.replace('까지', '')}` : ''}`));
    lines.push('', `가격은 게시 시점(${mmdd(now)}) 공식 스토어 기준(USD, 세금 별도)이며 바뀔 수 있어요.`);
  }
  lines.push('전체 딜과 가격 추이는 프로필 링크 plugazit.com 에서 확인하세요 👉', '');
  const brandTags = [...new Set(cards.map(c => `#${c.brand.replace(/[^A-Za-z0-9가-힣]/g, '').toLowerCase()}`))].filter(h => h.length > 2);
  const tags = [...HASHTAGS[kind === 'free' ? 'free' : 'deals'], ...brandTags].slice(0, 20); // Instagram allows 30
  lines.push(tags.join(' '), '', AD_NOTICE);
  return lines.join('\n');
}
