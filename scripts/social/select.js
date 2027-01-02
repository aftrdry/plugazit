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
import fs from 'node:fs';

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

// Scheduled posts go out only in the Korean evening peak. GitHub sometimes runs a scheduled job
// hours late (12/11 one ran at 15:49 KST); such a run must not post in the afternoon.
export const POST_WINDOW_KST = { from: 20 * 60, to: 24 * 60 }; // minutes after midnight KST: 20:00-24:00
export function inPostingWindow(now = Date.now()) {
  const d = new Date(Number(now) + 9 * 60 * 60 * 1000);
  const m = d.getUTCHours() * 60 + d.getUTCMinutes();
  return m >= POST_WINDOW_KST.from && m < POST_WINDOW_KST.to;
}

// The schedule fires several times each evening so a delayed or dropped GitHub run never costs a day;
// the first run that posts wins and the later ones see this and stop. Only tonight's evening-window
// posts count: a manual catch-up posted earlier the same KST day (e.g. 01:00 for a missed night)
// does not take the evening post's place.
export function postedToday(history, now = Date.now()) {
  const today = kstDay(now);
  return (history || []).some(h => {
    const t = Date.parse(h.posted_at);
    return Number.isFinite(t) && kstDay(t) === today && inPostingWindow(t);
  });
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
// Won amount for Korean followers: the store's USD price at the day's rate, rounded to 100 won and marked
// "약" (about), because the card company's rate, fees and VAT change what is actually charged.
export const krw = (usdAmount, rate) => `약 ₩${(Math.round((Number(usdAmount) * Number(rate)) / 100) * 100).toLocaleString('ko-KR')}`;
const usableRate = rate => Number(rate) >= 500 && Number(rate) <= 5000;
const rateLabel = rate => `1$ = ₩${Math.round(Number(rate)).toLocaleString('ko-KR')}`;

const mmdd = ms => {
  // Korean date (KST) for followers
  const d = new Date(ms + 9 * 60 * 60 * 1000);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}`;
};

export function subLabel(row) {
  const c = classifyDeal({ title: row.title, brand: row.brand, category: row.category, url: row.source_url, isFree: !!row.is_free });
  return c.paidSub || c.sub || '';
}

function groupOf(row) {
  const c = classifyDeal({ title: row.title, brand: row.brand, category: row.category, url: row.source_url, isFree: !!row.is_free });
  const cat = c.paidCat || c.cat || '';
  if (cat === 'synth' || cat === 'samples') return 'instruments';
  if (cat === 'mixing') return 'mixing';
  return 'tools';
}

// Card data shared by the image template and the caption.
// krwRate: KRW per USD on the day of the post. Without a usable rate the card carries USD only.
export function toCard(row, now = Date.now(), { krwRate = null } = {}) {
  const withKrw = !row.is_free && usableRate(krwRate);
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
    saleKrw: withKrw ? krw(row.sale_price, krwRate) : '',
    originalKrw: withKrw ? krw(row.original_price, krwRate) : '',
    until: Number.isFinite(end) ? `${mmdd(end)}까지` : '',
    sub: subLabel(row),
    group: groupOf(row),
    store: String(row.affiliate_url || row.source_url || '')
  };
}

// Korean endorsement guidelines want the advertising label where it is seen without tapping "더 보기":
// the caption's first line starts with AD_LABEL, and the closing line says what the advertising is.
// Only for a post with affiliate links (affiliate.js postNeedsAdLabel decides; ad: false drops both).
export const AD_LABEL = '[광고]';
export const AD_NOTICE = '광고 · 이 게시물에는 제휴 링크가 포함되어 있어요.';

// One plain sentence per product, written from the maker's own product page (descriptions.json keeps
// the source URL for every entry). A product without an entry gets only its type, never a guess.
const DESCRIPTIONS = (() => {
  try { return JSON.parse(fs.readFileSync(new URL('./descriptions.json', import.meta.url), 'utf8')).items || {}; } catch { return {}; }
})();
export const descriptionKey = (brand, title) => `${brand}::${title}`.toLowerCase().replace(/\s+/g, ' ').trim();
const TYPE_KO = {
  'EQ': 'EQ 플러그인', 'Compressor/Limiter': '컴프레서·리미터 플러그인', 'Reverb/Delay': '리버브·딜레이 플러그인',
  'De-Esser/Dynamic': '다이내믹 처리 플러그인', 'Saturation/Tape': '새츄레이션·테이프 플러그인', 'Mastering Chain': '마스터링 플러그인',
  'Channel Strip/Console': '채널 스트립·콘솔 플러그인', 'Analog/Synth': '신디사이저', 'Sample Library': '샘플 라이브러리',
  'Cinematic/Orchestral': '영화음악·오케스트라 음원', 'Drum/Percussion': '드럼·타악기 음원', 'Keys/Piano': '건반·피아노 음원',
  'Guitar/Bass': '기타·베이스 음원', 'Pitch/Vocal': '보컬·피치 보정 플러그인', 'Utility/Analyzer': '분석·유틸리티 플러그인',
  'Modulation': '모듈레이션 플러그인', 'Amp Sim/Guitar FX': '앰프 시뮬레이터'
};
// '이에요' after a final consonant, '예요' after a vowel (Hangul); other scripts read as consonant-final.
const copula = w => {
  const ch = w.charCodeAt(w.length - 1);
  if (ch >= 0xac00 && ch <= 0xd7a3) return (ch - 0xac00) % 28 ? '이에요' : '예요';
  return '이에요';
};
export function describe(card, descriptions = DESCRIPTIONS) {
  const hit = descriptions[descriptionKey(card.brand, card.title)];
  if (hit && hit.ko) return hit.ko;
  const type = TYPE_KO[card.sub];
  return type ? `${type}${copula(type)}.` : '';
}

const GROUPS = [
  ['mixing', '[믹싱·마스터링]'],
  ['instruments', '[가상악기·음원]'],
  ['tools', '[이펙트·유틸리티]']
];

// Instagram now counts at most five hashtags per post, so each post gets five chosen for it:
// the deal tag, the tag of its main part, one broad producer tag that rotates by day, and its top brands.
const GROUP_TAG = { mixing: '#믹싱', instruments: '#가상악기', tools: '#작곡' };
const BROAD_TAGS = ['#음악프로듀서', '#작곡', '#홈레코딩', '#미디작곡', '#VST플러그인', '#믹싱'];
const brandTag = b => `#${String(b).replace(/[^A-Za-z0-9가-힣]/g, '').toLowerCase()}`;
export function pickHashtags(kind, cards, now = Date.now()) {
  const tags = [];
  const add = t => { if (t && t.length > 2 && !tags.includes(t) && tags.length < 5) tags.push(t); };
  const counts = (key) => {
    const m = new Map();
    for (const c of cards) m.set(key(c), (m.get(key(c)) || 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]).map(e => e[0]);
  };
  if (kind === 'free') {
    add('#무료플러그인'); add('#무료VST');
  } else {
    add('#플러그인할인');
    const top = counts(c => c.group)[0];
    const cinematic = cards.filter(c => c.sub === 'Cinematic/Orchestral').length >= 2;
    add(cinematic ? '#영화음악' : GROUP_TAG[top]);
  }
  const day = Math.floor((Number(now) + 9 * 3600 * 1000) / 86400000);
  for (let i = 0; i < BROAD_TAGS.length && tags.length < 3; i++) add(BROAD_TAGS[(day + i) % BROAD_TAGS.length]);
  for (const b of counts(c => c.brand)) add(brandTag(b));
  return tags;
}

const CAPTION_MAX = 2200;

// Caption links are not clickable on Instagram, so the caption points to the profile link (no URL).
export const DEALS_CTA = '스토어 바로가기와 가격 추이는 프로필 링크에서 확인하세요';
export const FREE_CTA = '공식 다운로드 페이지는 프로필 링크에서 바로 갈 수 있어요';

// "SSL SSL G-Master Buss Compressor" → "SSL G-Master Buss Compressor": no brand twice.
export const productName = c => (!c.brand || String(c.title).toLowerCase().startsWith(`${String(c.brand).toLowerCase()} `) ? String(c.title) : `${c.brand} ${c.title}`);

function itemLine(kind, c, i) {
  if (kind === 'free') return `${i}. ${productName(c)}`;
  const until = c.until ? ` ~${c.until.replace('까지', '')}` : '';
  // Won first (what followers compare with), the store's USD price after it.
  if (c.saleKrw) return `${i}. ${productName(c)}\n−${c.rate}% ${c.saleKrw} (정가 ${c.originalKrw}) · ${c.sale}${until}`;
  return `${i}. ${productName(c)} −${c.rate}% ${c.sale} (정가 ${c.original})${c.until ? ` ~${c.until.replace('까지', '')}` : ''}`;
}

// Emoji: only the 🔥 the owner approved for the deals hook line. Add no others without asking.
// Layout: hook line, then every product on its own block (name and price, one plain description)
// with a blank line between products. Five or more products in two or more parts get part headings.
// The advertising notice closes the caption.
// intro: optional lines of the owner's own (a hand-made reel's hook), placed right under the first line.
export function buildCaption(kind, cards, { now = Date.now(), descriptions = DESCRIPTIONS, krwRate = null, intro = '', ad = true } = {}) {
  const head = [];
  const label = ad ? `${AD_LABEL} ` : '';
  // One product (a meme reel about one deal): name it instead of counting "1종".
  if (cards.length === 1) head.push(kind === 'free' ? `${label}무료 플러그인 ${productName(cards[0])}` : `${label}🔥 오늘의 할인 ${productName(cards[0])} ${cards[0].rate}% OFF`);
  else if (kind === 'free') head.push(`${label}이번 주 새로 나온 무료 플러그인 ${cards.length}종`);
  else head.push(`${label}🔥 이번 주 할인 중인 플러그인 ${cards.length}종, 최대 ${Math.max(...cards.map(c => Number(c.rate) || 0))}% OFF`);
  const introText = String(intro || '').replace(/\r/g, '').replace(/\\n/g, '\n').trim();
  // The link line sits right under the hook, so it shows before "더 보기" (the feed shows about two
  // lines). A hand-made reel's own intro keeps that place; its link line stays at the end only.
  if (introText) head.push('', introText, '');
  else head.push(kind === 'free' ? FREE_CTA : DEALS_CTA, '');

  const parts = GROUPS.map(([key, label]) => ({ label, items: cards.filter(c => (c.group || 'tools') === key) })).filter(p => p.items.length);
  const sectioned = cards.length >= 5 && parts.length >= 2;
  const ordered = sectioned ? parts : [{ label: '', items: cards }];

  const tail = [];
  if (kind === 'free') tail.push('모두 공식 사이트에서 무료로 받을 수 있는지 확인한 제품이에요.');
  else if (usableRate(krwRate) && cards.some(c => c.saleKrw)) tail.push(`가격은 ${mmdd(now)} 공식 스토어 달러 가격을 환율(${rateLabel(krwRate)})로 환산한 금액이에요. 실제 결제 금액은 카드사 환율·수수료·부가세에 따라 조금 달라질 수 있어요.`);
  else tail.push(`가격은 게시 시점(${mmdd(now)}) 공식 스토어 기준(USD, 세금 별도)이며 바뀔 수 있어요.`);
  tail.push(kind === 'free' ? FREE_CTA : DEALS_CTA, '', pickHashtags(kind, cards, now).join(' '), ...(ad ? ['', AD_NOTICE] : []));

  const render = (withDesc) => {
    const body = [];
    let n = 0;
    for (const part of ordered) {
      if (part.label) body.push(part.label, '');
      for (const c of part.items) {
        n += 1;
        body.push(itemLine(kind, c, n));
        const d = withDesc(n) ? describe(c, descriptions) : '';
        if (d) body.push(d);
        body.push('');
      }
    }
    return [...head, ...body, ...tail].join('\n');
  };
  // Instagram cuts captions at 2,200 characters: drop descriptions from the last product up if needed.
  let keep = cards.length;
  let text = render(i => i <= keep);
  while (text.length > CAPTION_MAX && keep > 0) { keep -= 1; text = render(i => i <= keep); }
  return text;
}
