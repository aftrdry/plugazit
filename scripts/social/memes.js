// Meme reels: the owner-approved meme formats (2027-01-02), filled with the day's verified deals.
// Only the format is borrowed; no one else's clip, image or audio is used. Product image, name and
// price always come from the deal row (the same card the carousel uses), never from the template.
//
// Emoji: the owner approved only these for meme reels (2027-01-02). Add no others without asking.
// The caption keeps its own rule (only the 🔥 on the hook line).
export const MEME_EMOJI = ['😳', '🤫', '💸', '👀', '😭', '✅', '🎧', '🎹', '🫥', '🫨'];

import { productName } from './select.js';

const deepest = cards => [...cards].sort((a, b) => (b.rate || 0) - (a.rate || 0))[0];
const text = (lines, opts = {}) => ({ type: 'text', lines, dur: opts.dur || 1.6, tone: opts.tone || 'plain' });
const product = (card, opts = {}) => ({ type: 'product', card, dur: opts.dur || 3.4, reveal: opts.reveal !== false, over: opts.over || '' });
const list = (cards, title, opts = {}) => ({ type: 'list', cards: cards.slice(0, 3), title, dur: opts.dur || 3.6 });
const end = kind => ({ type: 'end', kind, dur: 1.8 });

// Each template: id, the owner's wording, when it fits, and its scenes. `kind` is deals or free.
export const MEME_TEMPLATES = [
  {
    id: 'pov-cart', label: 'POV: 장바구니 담을 때 나 → 결제할 때 나',
    fits: (kind) => kind === 'deals',
    scenes: (cards) => { const c = deepest(cards); return [text(['POV:', '장바구니에 담을 때 나 😳']), text(['결제 직전에', '할인 알게 된 나 💸'], { tone: 'hot' }), product(c), end('deals')]; }
  },
  {
    id: 'payday', label: '월급날 나 / 3일 후 나 → 그래도 이건 산다',
    fits: (kind) => kind === 'deals',
    scenes: (cards) => { const c = deepest(cards); return [text(['월급날 나 🎧']), text(['3일 후 나 😭'], { tone: 'sad' }), product(c, { over: '그래도 이건 산다' }), end('deals')]; }
  },
  {
    id: 'nobody-asked', label: '아무도 안 물어봤지만, 오늘 제일 많이 깎인 플러그인',
    fits: (kind) => kind === 'deals',
    scenes: (cards) => [text(['아무도 안 물어봤지만']), text(['오늘 제일 많이 깎인', '플러그인 👀'], { tone: 'hot' }), product(deepest(cards)), end('deals')]
  },
  {
    id: 'price-react', label: '정가 보고 🫥 → 할인가 보고 🫨',
    fits: (kind) => kind === 'deals',
    scenes: (cards) => { const c = deepest(cards); return [{ type: 'react', card: c, lines: ['정가 보고 🫥', '할인가 보고 🫨'], dur: 4.2 }, product(c, { reveal: false, dur: 2.6 }), end('deals')]; }
  },
  {
    id: 'guess-who', label: '누가 돌아왔게? → ○○ 할인이 돌아왔다',
    fits: (kind) => kind === 'deals',
    scenes: (cards) => { const c = deepest(cards); return [text(['누가 돌아왔게? 👀']), text([`${c.brand}`, '할인이 돌아왔다'], { tone: 'hot' }), product(c), end('deals')]; }
  },
  {
    id: 'dont-miss', label: '이거 모르면 손해 → 할인 TOP 3',
    fits: (kind, cards) => kind === 'deals' && cards.length >= 3,
    scenes: (cards) => [text(['이거 모르면 손해 ✅'], { tone: 'hot', dur: 1.4 }), list([...cards].sort((a, b) => b.rate - a.rate), '오늘 할인 TOP 3', { dur: 4.4 }), end('deals')]
  },
  {
    id: 'group-chat', label: '프로듀서 단톡방에 지금 돌고 있는 링크',
    fits: (kind) => kind === 'deals',
    scenes: (cards) => [text(['프로듀서 단톡방에', '지금 돌고 있는 링크 🤫']), product(deepest(cards)), end('deals')]
  },
  {
    id: 'mix-senior', label: '믹싱 선배가 몰래 쓰는 거',
    fits: (kind, cards) => kind === 'deals' && cards.some(c => c.group === 'mixing'),
    scenes: (cards) => [text(['믹싱 선배가', '몰래 쓰는 거 🤫']), product(deepest(cards.filter(c => c.group === 'mixing'))), end('deals')]
  },
  {
    id: 'free-secret', label: '나만 알고 싶은 무료 플러그인',
    fits: (kind, cards) => kind === 'free' && cards.length >= 1,
    scenes: (cards) => [text(['나만 알고 싶은', '무료 플러그인 🤫']), list(cards, '전부 무료', { dur: 4.4 }), end('free')]
  },
  {
    id: 'countdown', label: '이 가격이면 그냥 사 (마감 임박)',
    fits: (kind, cards) => kind === 'deals' && cards.some(c => c.until),
    scenes: (cards) => { const c = deepest(cards.filter(x => x.until)); return [text(['이 가격이면', '그냥 사 ✅'], { tone: 'hot' }), product(c, { over: `${c.until.replace('까지', '')} 마감` }), end('deals')]; }
  }
];

// One template per KST day, rotating through those that fit, so the same joke is not told two days
// running. `lastId` (the template of the previous meme reel) is skipped when another one fits.
export function pickMemeTemplate(kind, cards, { now = Date.now(), lastId = '' } = {}) {
  const fitting = MEME_TEMPLATES.filter(t => t.fits(kind, cards));
  if (!fitting.length) return null;
  const day = Math.floor((Number(now) + 9 * 3600 * 1000) / 86400000);
  let pick = fitting[day % fitting.length];
  if (pick.id === lastId && fitting.length > 1) pick = fitting[(day + 1) % fitting.length];
  return pick;
}

export function buildMeme(kind, cards, opts = {}) {
  const template = opts.templateId ? MEME_TEMPLATES.find(t => t.id === opts.templateId) : pickMemeTemplate(kind, cards, opts);
  if (!template) return null;
  const scenes = template.scenes(cards).filter(Boolean);
  const featured = [];
  for (const s of scenes) for (const c of (s.cards || (s.card ? [s.card] : []))) if (!featured.includes(c)) featured.push(c);
  return { template: template.id, label: template.label, scenes, featured, duration: scenes.reduce((n, s) => n + s.dur, 0) };
}

// Every emoji a meme reel shows, for the approved-list check.
export function memeEmoji(meme) {
  const all = JSON.stringify(meme.scenes.map(s => [s.lines, s.over, s.title]));
  return [...all.matchAll(/\p{Extended_Pictographic}/gu)].map(m => m[0]);
}

export const featuredNames = meme => meme.featured.map(productName);
