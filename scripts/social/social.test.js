import fs from 'node:fs';
// Instagram post selection, captions and slide HTML (scripts/social).
import { isStoreEndDate, isNotableDeal, selectDeals, selectFreebies, pickPostKind, postedToday, kstDay, inPostingWindow, scheduledSkipReason, toCard, buildCaption, krw, describe, descriptionKey, pickHashtags } from './select.js';
import { coverSlide, itemSlide, outroSlide } from './slides.js';
import { daysLeft } from './instagram.js';
import { cleanToken, pickGraphHost } from './instagram.js';
import { metricValues, kstDate } from './insights.js';
import { eveningPostOf } from './check-posted.js';
import { resolveMediaUrl, parseDealIds, pickNamedDeals } from './manual-reel.js';
import { makeChecker } from '../lib/test-helpers.js';

const { eq, done } = makeChecker();
const now = Date.parse('2026-12-09T10:00:00Z');
const day = 24 * 3600 * 1000;
const iso = ms => new Date(ms).toISOString();
let nextId = 1;
const deal = (brand, title, rate, extra = {}) => ({
  id: nextId++, brand, title, is_free: false, is_active: true, category: 'Effects & FX',
  discount_rate: rate, original_price: 199, sale_price: Math.round(199 * (1 - rate / 100) * 100) / 100,
  image_url: 'https://cdn.shopify.com/s/files/1/0001/products/x.png', source_url: `https://www.soundtoys.com/product/${nextId}/`,
  expires_at: iso(now + 10 * day + 123), created_at: iso(now - 5 * day), ...extra
});

// --- deadlines
eq('store end date (23:59:59, whole seconds) is shown', isStoreEndDate('2026-12-17T11:59:59.000Z'), true);
eq('store end date at midnight is shown', isStoreEndDate('2026-12-31T00:00:00+00:00'), true);
eq('default 14-day window (milliseconds left in) is not a deadline', isStoreEndDate('2026-12-23T00:35:17.092+00:00'), false);

// --- deals post
const rows = [
  deal('Soundtoys', 'Decapitator', 65),
  deal('Soundtoys', 'EchoBoy', 70),
  deal('Waves', 'CLA-76', 75),
  deal('Obscure Co', 'Thing', 85),
  deal('Heavyocity', 'GRAVITY', 60),
  deal('Valhalla DSP', 'VintageVerb', 20), // too small a discount
  deal('Eventide', 'Blackhole', 70, { image_url: 'https://i.ytimg.com/vi/abc/hqdefault.jpg' }), // video thumbnail
  deal('FabFilter', 'Pro-Q 4', 70, { expires_at: iso(now + 6 * 3600 * 1000) }), // ends in 6 h
  deal('UAD', 'Neve 1073', 60, { is_active: false })
];
const picked = selectDeals(rows, { now });
eq('deals: one per brand; known brands get a lead, a much deeper unknown deal still beats a weaker known one', picked.map(r => r.title), ['CLA-76', 'EchoBoy', 'Thing', 'GRAVITY']);
eq('deals: no small discounts, untrusted pictures, last-day deals or inactive rows',
  picked.some(r => ['VintageVerb', 'Blackhole', 'Pro-Q 4', 'Neve 1073'].includes(r.title)), false);
const history = [{ id: rows[2].id, posted_at: iso(now - 3 * day) }, { id: rows[1].id, posted_at: iso(now - 20 * day) }];
eq('deals: a deal posted in the last 14 days waits; older posts may repeat',
  selectDeals(rows, { now, history }).map(r => r.title), ['EchoBoy', 'Thing', 'GRAVITY']);

// --- freebies post
const free = (brand, title, ageDays) => deal(brand, title, 100, { is_free: true, sale_price: 0, original_price: 0, expires_at: null, created_at: iso(now - ageDays * day) });
const frees = [free('iZotope', 'Vocal Doubler', 0.2), free('iZotope', 'Trash Lite', 0.3), free('iZotope', 'Ozone Imager', 1), free('Valhalla DSP', 'Supermassive', 2), free('Xfer Records', 'OTT', 30)];
eq('free: only this week, newest first, at most 2 per brand', selectFreebies(frees, { now }).map(r => r.title), ['Vocal Doubler', 'Trash Lite', 'Supermassive']);
eq('free: a freebie is posted once', selectFreebies(frees, { now, history: [{ id: frees[0].id, posted_at: iso(now - 100 * day) }] }).map(r => r.title), ['Trash Lite', 'Ozone Imager', 'Supermassive']);
eq('kind: automatic post is paid deals even with new freebies', pickPostKind([...rows, ...frees], { now }), 'deals');
eq('kind: otherwise deals', pickPostKind(rows, { now }), 'deals');

// --- cards and caption
const card = toCard(deal('Spitfire Audio', 'BBC Symphony Orchestra Discover (Free Orchestra Library)', 82, { original_price: 3270, sale_price: 399, expires_at: '2026-12-17T11:59:59.000Z' }), now);
eq('card: parenthetical blurb dropped, thousands separator, store deadline (KST)', [card.title, card.sale, card.original, card.until], ['BBC Symphony Orchestra Discover', '$399', '$3,270', '12/17까지']);
eq('card: cents kept', toCard(deal('Waves', 'Clarity Vx', 75, { sale_price: 49.99 }), now).sale, '$49.99');
const cards = picked.map(r => toCard(r, now));
const cap = buildCaption('deals', cards, { now });
eq('caption: hook first (count and deepest cut, no name list)', /^\[광고\] 🔥 이번 주 할인 중인 플러그인 \d+종, 최대 \d+% OFF$/.test(cap.split('\n')[0]), true);
eq('caption: advertising notice closes the caption', cap.split('\n').pop(), '광고 · 이 게시물에는 제휴 링크가 포함되어 있어요.');
eq('caption: every deal listed with its price', cards.every(c => cap.includes(`${c.brand} ${c.title} −${c.rate}% ${c.sale}`)), true);
eq('caption: says prices can change and points to the profile link', /바뀔 수 있어요/.test(cap) && /프로필 링크에서 확인하세요$/m.test(cap) && !/plugazit\.com/.test(cap), true);
eq('caption: five hashtags (Instagram limit)', (cap.match(/#\S+/g) || []).length, 5);
eq('caption: under 2200 characters', cap.length <= 2200, true);
{
  const mk = (brand, title, group, sub) => ({ brand, title, group, sub, rate: 50, sale: '$49', original: '$99', until: '' });
  const few = [mk('Soundtoys', 'Decapitator', 'mixing', 'Saturation/Tape'), mk('Waves', 'CLA-2A Compressor', 'mixing', 'Compressor/Limiter')];
  const desc = { [descriptionKey('Soundtoys', 'Decapitator')]: { ko: '아날로그 장비 다섯 종을 본뜬 새츄레이션 플러그인이에요.' } };
  const c2 = buildCaption('deals', few, { now, descriptions: desc });
  eq('caption: product followed by its sourced description', c2.includes('1. Soundtoys Decapitator −50% $49 (정가 $99)\n아날로그 장비 다섯 종을 본뜬 새츄레이션 플러그인이에요.\n\n2. '), true);
  eq('caption: no entry gives only the type, never a guess', describe(few[1], desc), '컴프레서·리미터 플러그인이에요.');
  eq('caption: two products, no part headings', c2.includes('[믹싱·마스터링]'), false);
  eq('caption: type sentence ends naturally after a vowel', describe(mk('X', 'Y', 'instruments', 'Analog/Synth'), {}), '신디사이저예요.');
  const many = [...few, mk('FabFilter', 'Pro-Q 4', 'mixing', 'EQ'), mk('Spitfire Audio', 'Albion One', 'instruments', 'Cinematic/Orchestral'), mk('u-he', 'Diva', 'instruments', 'Analog/Synth')];
  const c5 = buildCaption('deals', many, { now, descriptions: desc });
  eq('caption: five products in two parts get headings', c5.includes('[믹싱·마스터링]\n\n1. ') && c5.includes('[가상악기·음원]\n\n4. '), true);
  eq('hashtags: deal tag, part tag, a broad tag, top brands', pickHashtags('deals', many, now).slice(0, 2), ['#플러그인할인', '#믹싱']);
  const long = Array.from({ length: 10 }, (_, i) => mk('Brand' + i, 'Product ' + i, 'mixing', 'EQ'));
  const bigDesc = Object.fromEntries(long.map(c => [descriptionKey(c.brand, c.title), { ko: '가'.repeat(400) }]));
  const cl = buildCaption('deals', long, { now, descriptions: bigDesc });
  eq('caption: long descriptions trimmed to fit 2200 characters, prices kept', cl.length <= 2200 && long.every(c => cl.includes(c.title)), true);
}
eq('caption: no emoji except the approved 🔥', [...cap.matchAll(/\p{Extended_Pictographic}/gu)].map(m => m[0]).join(''), '🔥');
{
  const desc = JSON.parse(fs.readFileSync(new URL('./descriptions.json', import.meta.url), 'utf8'));
  const entries = Object.entries(desc.items);
  eq('descriptions: every entry has a source page and one plain sentence', entries.every(([, v]) => /^https:\/\//.test(v.source) && /요\.$/.test(v.ko) && !/\p{Extended_Pictographic}/u.test(v.ko)), true);
}
// --- won prices (KRW first, store USD after)
eq('krw: rounded to 100 won, marked 약', [krw(34.99, 1449), krw(149, 1449.3), krw(0.99, 1449)], ['약 ₩50,700', '약 ₩215,900', '약 ₩1,400']);
{
  const row = deal('SSL', 'G-Master Buss Compressor', 77, { original_price: 149, sale_price: 34.99, expires_at: '2026-12-16T11:59:59.000Z' });
  const kc = toCard(row, now, { krwRate: 1449 });
  eq('krw card: won and USD both kept', [kc.saleKrw, kc.originalKrw, kc.sale, kc.original], ['약 ₩50,700', '약 ₩215,900', '$34.99', '$149']);
  eq('krw card: no rate or a broken rate keeps USD only', [toCard(row, now).saleKrw, toCard(row, now, { krwRate: 0 }).saleKrw, toCard(row, now, { krwRate: 1.08 }).saleKrw], ['', '', '']);
  const kcap = buildCaption('deals', [kc, { ...kc, id: 2, title: 'Bus Comp' }, { ...kc, id: 3, title: 'Channel' }], { now, krwRate: 1449 });
  eq('krw caption: name line, then won price with USD after', kcap.includes('1. SSL G-Master Buss Compressor\n−77% 약 ₩50,700 (정가 약 ₩215,900) · $34.99 ~12/16\n'), true);
  eq('krw caption: rate and payment note in the tail', /환율\(1\$ = ₩1,449\)로 환산한 금액이에요\. 실제 결제 금액은 카드사 환율·수수료·부가세에 따라 조금 달라질 수 있어요\./.test(kcap) && !/USD, 세금 별도/.test(kcap), true);
  eq('caption: brand not repeated when the title starts with it', buildCaption('deals', [toCard(deal('SSL', 'SSL G-Master Buss Compressor', 77, { original_price: 149, sale_price: 34.99 }), now, { krwRate: 1449 })], { now, krwRate: 1449 }).includes('1. SSL G-Master Buss Compressor\n'), true);
  const ucap = buildCaption('deals', [toCard(row, now)], { now });
  eq('krw caption: without a rate the old USD wording stays', /−77% \$34\.99 \(정가 \$149\)/.test(ucap) && /USD, 세금 별도/.test(ucap) && !/₩/.test(ucap), true);
  const ks = itemSlide('feed', kc, { index: 1, total: 3, logoUrl: '' });
  eq('krw slide: won big, store USD below', ks.includes('<span class="about">약</span>₩50,700') && ks.includes('스토어 가격 $34.99 (정가 $149)'), true);
  eq('krw slide: outro names the rate', outroSlide('feed', { kind: 'deals', logoUrl: '', krwRate: 1449 }).includes('1$ = ₩1,449'), true);
}
eq('caption: free post also starts with the advertising label', buildCaption('free', selectFreebies(frees, { now }).map(r => toCard(r, now)), { now }).startsWith('[광고] 이번 주 새로 나온 무료 플러그인'), true);
eq('caption: free post wording', buildCaption('free', selectFreebies(frees, { now }).map(r => toCard(r, now)), { now }).includes('무료 플러그인'), true);

// --- slides
const html = itemSlide('feed', { ...cards[0], title: '<script>x</script>' }, { index: 1, total: 4, logoUrl: 'file:///logo.png' });
eq('slide: no advertising notice on product slides', html.includes('광고 · 제휴 링크 포함'), false);
eq('slide: advertising notice on the cover (seen before swiping)', coverSlide('feed', { kind: 'deals', cards, dateLabel: 'd', logoUrl: '' }).includes('광고 · 제휴 링크 포함'), true);
eq('slide: advertising notice on the last slide', outroSlide('feed', { kind: 'deals', logoUrl: '' }).includes('광고 · 제휴 링크 포함'), true);
eq('slide: text is escaped', html.includes('<script>x</script>'), false);
eq('slide: cover lists every item', cards.every(c => coverSlide('reel', { kind: 'deals', cards, dateLabel: 'd', logoUrl: '' }).includes(c.title)), true);
{
  const dup = [{ brand: 'Waves', title: 'Waves Tune Real-Time', rate: 82 }, { brand: 'Sonnox', title: 'Sonnox Producer Power Bundle', rate: 84 }, { brand: 'Brainworx', title: 'bx_saturator V2', rate: 85 }];
  const html = coverSlide('feed', { kind: 'deals', cards: dup, dateLabel: 'd', logoUrl: '' });
  eq('slide: cover never shows the brand twice', /Waves Waves|Sonnox Sonnox/.test(html), false);
  eq('slide: cover adds the brand when the title lacks it', html.includes('Brainworx bx_saturator V2'), true);
}
eq('slide: outro points to the site', outroSlide('feed', { kind: 'deals', logoUrl: '' }).includes('plugazit.com'), true);

// access token hygiene and host choice
eq('token: quotes and line breaks stripped', cleanToken(' "IGAAxx\nyy" '), 'IGAAxxyy');
eq('token: Bearer prefix stripped', cleanToken('Bearer EAAbc'), 'EAAbc');
eq('host: Facebook Login token', pickGraphHost('EAAbc'), 'graph.facebook.com');
eq('host: Instagram Login token', pickGraphHost('IGAAbc'), 'graph.instagram.com');
eq('host: explicit variable wins', pickGraphHost('EAAbc', 'graph.instagram.com'), 'graph.instagram.com');

// notable paid deals first
eq('notable: well-known brand', isNotableDeal({ brand: 'FabFilter', discount_rate: 30, original_price: 49 }), true);
eq('notable: big cut on a flagship', isNotableDeal({ brand: 'Smalltown DSP', discount_rate: 60, original_price: 149 }), true);
eq('not notable: cheap utility', isNotableDeal({ brand: 'Smalltown DSP', discount_rate: 80, original_price: 29 }), false);
{
  const mk = (brand, title, rate, orig) => deal(brand, title, rate, { original_price: orig, sale_price: Math.round(orig * (1 - rate / 100)) });
  const pool = [mk('Tiny DSP', 'Cheap Thing', 90, 25), mk('Soundtoys', 'Decapitator', 40, 199), mk('Big Indie', 'Flagship Synth', 60, 199), mk('Other DSP', 'Small Comp', 85, 39)];
  eq('deals: notable deals lead, others only fill', selectDeals(pool, { now }).map(r => r.title), ['Flagship Synth', 'Decapitator', 'Cheap Thing', 'Small Comp']);
}

// one post per Korean day: the extra evening triggers stop once today's post is up
{
  const at = Date.parse('2026-12-10T12:30:00Z'); // 21:30 KST
  eq('kst: 23:30 UTC is the next Korean day', kstDay(Date.parse('2026-12-10T15:30:00Z')), '2026-12-11');
  eq('posted today: earlier run this evening', postedToday([{ id: 1, posted_at: '2026-12-10T11:50:00Z' }], at), true);
  eq('posted today: yesterday does not count', postedToday([{ id: 1, posted_at: '2026-12-09T12:05:00Z' }], at), false);
  eq('posted today: a 01:00 KST catch-up for last night does not count', postedToday([{ id: 1, posted_at: '2026-12-09T16:00:00Z' }], at), false);
  eq('posted today: a 23:50 KST post counts at 23:55', postedToday([{ id: 1, posted_at: '2026-12-10T14:50:00Z' }], Date.parse('2026-12-10T14:55:00Z')), true);
  eq('skip: catch-up at 01:00 KST, evening run still posts', scheduledSkipReason([{ posted_at: '2026-12-12T16:00:00Z' }], Date.parse('2026-12-13T12:07:00Z')), '');
  eq('posted today: empty history', postedToday([], at), false);
}

// scheduled posts only in the evening window (a late GitHub run must not post in the afternoon)
eq('window: 15:49 KST is outside', inPostingWindow(Date.parse('2026-12-11T06:49:00Z')), false);
eq('window: 20:43 KST is inside', inPostingWindow(Date.parse('2026-12-11T11:43:00Z')), true);
eq('window: 23:59 KST is inside', inPostingWindow(Date.parse('2026-12-11T14:59:00Z')), true);
eq('window: 00:10 KST next day is outside', inPostingWindow(Date.parse('2026-12-11T15:10:00Z')), false);
eq('skip: late afternoon run', scheduledSkipReason([], Date.parse('2026-12-11T06:49:00Z')), 'outside the 20:00-24:00 KST posting window');
eq('skip: evening, nothing posted yet', scheduledSkipReason([{ posted_at: '2026-12-10T13:26:00Z' }], Date.parse('2026-12-11T12:07:00Z')), '');
eq('skip: evening, already posted', scheduledSkipReason([{ posted_at: '2026-12-11T11:50:00Z' }], Date.parse('2026-12-11T12:29:00Z')), 'already posted today (KST)');

// --- insights parsing
eq('insights: values[] and total_value shapes both read', metricValues({ data: [
  { name: 'reach', period: 'day', values: [{ value: 3 }, { value: 7 }] },
  { name: 'profile_views', total_value: { value: 2 } },
  { name: 'saved', values: [] }
] }), { reach: 7, profile_views: 2 });
eq('insights: empty answer', metricValues({}), {});
eq('insights: KST date', [kstDate(Date.parse('2026-12-11T14:59:00Z')), kstDate(Date.parse('2026-12-11T15:00:00Z'))], ['2026-12-11', '2026-12-12']);

// --- hand-made reels
const pub = p => `https://x.supabase.co/storage/v1/object/public/social/${p}`;
eq('reel: bucket path and https URL', [resolveMediaUrl('manual/a.mp4', pub), resolveMediaUrl('/social/manual/a.mp4', pub), resolveMediaUrl('https://cdn.example.com/a.mp4', pub), resolveMediaUrl('', pub)],
  [pub('manual/a.mp4'), pub('manual/a.mp4'), 'https://cdn.example.com/a.mp4', '']);
let httpRefused = false; try { resolveMediaUrl('http://x/a.mp4', pub); } catch { httpRefused = true; }
eq('reel: plain http refused', httpRefused, true);
eq('reel: deal ids parsed in order', parseDealIds('203, 154 9x,0, 12'), [203, 154, 12]);
eq('reel: named deals keep the given order', pickNamedDeals([{ id: 1 }, { id: 2 }, { id: 3 }], [3, 1]).map(r => r.id), [3, 1]);
let missingRefused = ''; try { pickNamedDeals([{ id: 1 }], [1, 99]); } catch (e) { missingRefused = e.message; }
eq('reel: an id that is not an active deal stops the post', missingRefused, 'not active deals: 99');
{
  const ic = buildCaption('deals', cards.slice(0, 3), { now, intro: '오늘은 직접 써본 플러그인 3개!\\n솔직 후기 남겨요' });
  eq('reel: intro sits under the [광고] first line', ic.split('\n').slice(0, 5), [ic.split('\n')[0], '', '오늘은 직접 써본 플러그인 3개!', '솔직 후기 남겨요', '']);
  eq('reel: no intro, no extra lines', buildCaption('deals', cards.slice(0, 3), { now }).split('\n')[3] !== '', true);
  eq('caption: link line right under the hook (seen before 더 보기)', cap.split('\n').slice(1, 3), ['스토어 바로가기와 가격 추이는 프로필 링크에서 확인하세요', '']);
  eq('caption: free post link line under the hook', buildCaption('free', selectFreebies(frees, { now }).map(r => toCard(r, now)), { now }).split('\n')[1], '공식 다운로드 페이지는 프로필 링크에서 바로 갈 수 있어요');
  eq('caption: link line also closes the list, no URL in the caption', (cap.match(/프로필 링크에서 확인하세요/g) || []).length === 2 && !/plugazit\.com/.test(cap), true);
  eq('reel: with an intro the link line is only at the end', (ic.match(/프로필 링크에서/g) || []).length, 1);
}

// --- token expiry warning
eq('token: 0 means never expires', daysLeft(0), null);
eq('token: days left', daysLeft(Date.parse('2027-02-08T00:00:00Z') / 1000, Date.parse('2026-12-13T00:00:00Z')), 57);

// --- late-evening check (check-posted.js)
{
  const hist = [{ id: 1, posted_at: '2026-12-12T16:07:00Z' }]; // 01:07 KST 12/13, a catch-up post
  eq('check: a 01:07 catch-up post is not tonight\'s post', eveningPostOf(hist, Date.parse('2026-12-13T14:37:00Z')), null);
  const evening = { id: 2, posted_at: '2026-12-13T11:38:00Z' }; // 20:38 KST
  eq('check: the 20:38 post counts at 23:37', eveningPostOf([...hist, evening], Date.parse('2026-12-13T14:37:00Z')), evening);
  eq('check: a run GitHub starts at 01:30 checks the evening before', eveningPostOf([evening], Date.parse('2026-12-13T16:30:00Z')), evening);
  eq('check: a run GitHub starts at 14:18 the next day checks the evening before (12/14 false alarm)', eveningPostOf([evening], Date.parse('2026-12-14T05:18:00Z')), evening);
  eq('check: at 19:59 the evening before is still the one checked', eveningPostOf([evening], Date.parse('2026-12-14T10:59:00Z')), evening);
  eq('check: from 23:30 tonight is checked (no post tonight fails)', eveningPostOf([evening], Date.parse('2026-12-14T14:31:00Z')), null);
}

// --- advertising label only with affiliate links (affiliate.js reads app.js)
{
  const { readAffiliateSetup, postNeedsAdLabel, affiliateSetup } = await import('./affiliate.js');
  const live = affiliateSetup();
  eq('ad: the site setup is readable', !!live && live.hosts.some(rx => rx.test('www.adsrsounds.com')), true);
  eq('ad: PB without an ID is not an affiliate host yet', live.hosts.some(rx => rx.test('www.pluginboutique.com')), false);
  eq('ad: the popup search buttons carry the ADSR ID today, so every post is labelled', live.crossStoreTagged && postNeedsAdLabel([{ store: 'https://www.soundtoys.com/x' }], live), true);
  const app = s => `const ADSR_AFFILIATE_ID = '${s}';\nconst STORE_AFFILIATE_PROGRAMS = [\n  { host: /(^|\\.)adsrsounds\\.com$/i, params: { a_aid: ADSR_AFFILIATE_ID }, override: true },\n  { host: /(^|\\.)waves\\.com$/i, template: '' }\n];\nfunction buildCrossStoreLinks(deal) {\n  return { stores: [{ url: \`https://www.adsrsounds.com/?s=x\${ADSR_AFFILIATE_ID ? \`&a_aid=1\` : ''}\` }] };\n}\n`;
  const off = readAffiliateSetup(app(''));
  eq('ad: no ID anywhere -> no label', postNeedsAdLabel([{ store: 'https://www.adsrsounds.com/product/a' }], off), false);
  const on = readAffiliateSetup(app('plugazit'));
  eq('ad: ID set -> search buttons tagged -> label', postNeedsAdLabel([{ store: 'https://www.waves.com/a' }], on), true);
  const onlyStore = { hosts: on.hosts, crossStoreTagged: false };
  eq('ad: an ADSR product in the post -> label', postNeedsAdLabel([{ store: 'https://www.waves.com/a' }, { store: 'https://www.adsrsounds.com/product/b' }], onlyStore), true);
  eq('ad: no affiliate store in the post -> no label', postNeedsAdLabel([{ store: 'https://www.waves.com/a' }], onlyStore), false);
  eq('ad: app.js unreadable -> label (never dropped by mistake)', postNeedsAdLabel([{ store: 'https://www.waves.com/a' }], null), true);
  const plain = buildCaption('deals', cards, { now, ad: false });
  eq('ad off: no [광고] first line and no closing notice', !/광고/.test(plain) && plain.startsWith('🔥 이번 주 할인 중인 플러그인'), true);
  eq('ad on (default): label kept', buildCaption('deals', cards, { now }).startsWith('[광고] 🔥'), true);
}

// --- meme reels (memes.js, meme-video.js, beat.js)
{
  const { MEME_TEMPLATES, MEME_EMOJI, buildMeme, pickMemeTemplate, memeEmoji } = await import('./memes.js');
  const { priceParts, timeline, memeHtml } = await import('./meme-video.js');
  const { makeBeat } = await import('./beat.js');
  const mc = (id, brand, title, rate, group, extra = {}) => ({ id, brand, title, rate, group, sub: '', image: 'https://cdn.example.com/p.png', isFree: false,
    sale: '$89.00', original: '$299.00', saleKrw: '약 ₩118,800', originalKrw: '약 ₩399,200', until: '', ...extra });
  const deals = [mc(1, 'Universal Audio', 'Neve 1073', 70, 'mixing', { until: '1/8까지' }), mc(2, 'Soundtoys', 'Decapitator', 50, 'mixing'), mc(3, 'Arturia', 'Pigments 6', 40, 'instruments')];
  const frees = [mc(9, 'Vital', 'Vital', 100, 'instruments', { isFree: true, sale: 'FREE', original: '', saleKrw: '', originalKrw: '' })];
  eq('meme: ten owner-approved templates', MEME_TEMPLATES.length, 10);
  for (const tpl of MEME_TEMPLATES) {
    const kind = tpl.id === 'free-secret' ? 'free' : 'deals';
    const m = buildMeme(kind, kind === 'free' ? frees : deals, { templateId: tpl.id });
    eq(`meme ${tpl.id}: only approved emoji`, memeEmoji(m).every(e => MEME_EMOJI.includes(e)), true);
    eq(`meme ${tpl.id}: every product shown is one of the post's deals`, m.featured.length > 0 && m.featured.every(c => (kind === 'free' ? frees : deals).includes(c)), true);
    eq(`meme ${tpl.id}: 6-12 seconds`, m.duration >= 6 && m.duration <= 12, true);
    eq(`meme ${tpl.id}: ends on the profile-link scene`, m.scenes[m.scenes.length - 1].type, 'end');
    const html = memeHtml(m, { ad: false });
    eq(`meme ${tpl.id}: prices come from the card`, m.featured.every(c => html.includes(c.isFree ? '무료' : c.saleKrw)), true);
    eq(`meme ${tpl.id}: no YouTube image`, /ytimg|youtube/i.test(html), false);
  }
  eq('meme: deepest cut is the star', buildMeme('deals', deals, { templateId: 'nobody-asked' }).featured[0].id, 1);
  eq('meme: mixing template picks a mixing deal', buildMeme('deals', deals, { templateId: 'mix-senior' }).featured[0].group, 'mixing');
  eq('meme: countdown shows the store end date', JSON.stringify(buildMeme('deals', deals, { templateId: 'countdown' }).scenes).includes('1/8 마감'), true);
  eq('meme: countdown needs an end date', MEME_TEMPLATES.find(x => x.id === 'countdown').fits('deals', [deals[1]]), false);
  eq('meme: free post gets the free template', pickMemeTemplate('free', frees).id, 'free-secret');
  const d0 = Date.parse('2027-01-02T12:00:00Z');
  eq('meme: template changes day to day', pickMemeTemplate('deals', deals, { now: d0 }).id !== pickMemeTemplate('deals', deals, { now: d0 + day }).id, true);
  eq('meme: yesterday\'s template is skipped', pickMemeTemplate('deals', deals, { now: d0, lastId: pickMemeTemplate('deals', deals, { now: d0 }).id }).id !== pickMemeTemplate('deals', deals, { now: d0 }).id, true);
  eq('meme: won price counts in steps of 100', priceParts(deals[0]), { from: '약 ₩399,200', to: '약 ₩118,800', fromN: 399200, toN: 118800, won: true });
  eq('meme: USD price when there is no rate', priceParts(mc(5, 'A', 'B', 50, 'tools', { saleKrw: '', originalKrw: '', sale: '$49.00', original: '$99.00' })).toN, 49);
  const tl = timeline(buildMeme('deals', deals, { templateId: 'pov-cart' }));
  eq('meme: beat impact on the price reveal', tl.hits.length === 1 && tl.hits[0] > 3 && tl.hits[0] < tl.total, true);
  eq('meme: ad label only when asked', [memeHtml(buildMeme('deals', deals, { templateId: 'group-chat' }), { ad: true }).includes('광고 · 제휴 링크 포함'), memeHtml(buildMeme('deals', deals, { templateId: 'group-chat' }), { ad: false }).includes('광고')], [true, false]);
  const b1 = makeBeat({ seconds: 2, seed: 7 });
  const b2 = makeBeat({ seconds: 2, seed: 7 });
  eq('beat: same day, same music (made from code)', b1.L.length === 88200 && b1.L.every((v, i) => v === b2.L[i]), true);
  eq('beat: never clips', b1.L.every(v => Math.abs(v) <= 1), true);
  eq('caption: one-product reel names the product', buildCaption('deals', [deals[0]], { now: d0 }).split('\n')[0], '[광고] 🔥 오늘의 할인 Universal Audio Neve 1073 70% OFF');
  eq('caption: one free product named too', buildCaption('free', [{ ...frees[0], brand: 'Matt Tytel', title: 'Vital' }], { now: d0, ad: false }).split('\n')[0], '무료 플러그인 Matt Tytel Vital');
  eq('beat: not silent', b1.L.some(v => Math.abs(v) > 0.1), true);
}

done();
