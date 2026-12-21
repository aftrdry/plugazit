import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  SHOPIFY_SOURCES, LISTING_SOURCES, BLOCKED_BRAND_SOURCES, RENDER_VERIFIED_HOST_RX,
  productsJsonUrl, shopifyCandidatesFromProducts, wooCandidatesFromProducts, WOO_SOURCES, STATIC_VERIFIED_HOST_RX, shopifyFreebiesFromProducts, listingCandidatesFromAnchors, hintMismatch, dedupeCandidatesByProduct
} from './brand-sources.js';
import { makeChecker } from './test-helpers.js';

const { eq, done } = makeChecker();
const here = path.dirname(fileURLToPath(import.meta.url));
// Trimmed from the stores' real products.json on 2026-12-09.
const fx = JSON.parse(fs.readFileSync(path.join(here, 'fixtures', 'shopify-products.json'), 'utf8'));
const src = name => SHOPIFY_SOURCES.find(s => s.name === name);
const brief = list => list.map(c => [c.title, c.brand, c.hint.sale_price, c.hint.original_price, c.hint.discount_rate]);

eq('products.json url', productsJsonUrl(src('Universal Audio'), 2), 'https://www.uaudio.com/collections/plug-ins-on-sale/products.json?limit=250&page=2');

// UAD: "Pick Any" bundles are skipped; deepest discount first, but Neve is kept as a priority pick.
const ua = shopifyCandidatesFromProducts(fx.uaudio, src('Universal Audio'), { max: 3 });
eq('UAD: Neve first (priority), then deepest discounts, cap 3', brief(ua), [
  ['Neve Preamp', 'Universal Audio', 79, 99, 20],
  ['UAD Sound City Studios Plug-In', 'Universal Audio', 49, 249, 80],
  ['Ocean Way Microphone Collection', 'Universal Audio', 49, 149, 67]
]);
eq('UAD: product url from the handle', ua[1].link, 'https://www.uaudio.com/products/uad-sound-city-studios-plug-in');
eq('UAD: pick-any bundle skipped', shopifyCandidatesFromProducts(fx.uaudio, src('Universal Audio'), { max: 20 }).some(c => /Mix Tape/.test(c.title)), false);

// Plugin Alliance: brand is the product's vendor; discount rounded down (49.75% -> 49).
const pa = shopifyCandidatesFromProducts(fx.pluginAlliance, src('Plugin Alliance'), { max: 10 });
eq('Plugin Alliance: vendor as brand, best first', brief(pa), [
  ['HG-Q', 'Black Box Analog Design', 29.99, 125, 76],
  ['bx_megadual', 'Brainworx', 19.99, 75, 73],
  ['Metric AB', 'ADPTR AUDIO', 39.99, 140, 71],
  ['ecliptic', 'Manley', 99.99, 199, 49]
]);

// Filters
const base = { handle: 'x', vendor: 'V', product_type: '', tags: [], variants: [{ price: '10.00', compare_at_price: '20.00' }] };
const one = p => shopifyCandidatesFromProducts([{ ...base, ...p }], src('Plugin Alliance')).length;
eq('kept: plain sale', one({ title: 'Plain Plugin' }), 1);
eq('skipped: no compare_at price (not on sale)', one({ title: 'A', variants: [{ price: '10.00', compare_at_price: null }] }), 0);
eq('skipped: compare_at equal to price', one({ title: 'A', variants: [{ price: '10.00', compare_at_price: '10.00' }] }), 0);
eq('skipped: gift card', one({ title: 'Gift Card' }), 0);
eq('skipped: upgrade', one({ title: 'Ozone 12 Advanced Upgrade from Standard' }), 0);
eq('skipped: subscription', one({ title: 'All Access Subscription' }), 0);
eq('skipped: hardware', one({ title: 'Apollo Twin X DUO' }), 0);
eq('skipped: discontinued tag', one({ title: 'Old Thing', tags: ['discontinued'] }), 0);
eq('skipped: first variant unavailable', one({ title: 'A', variants: [{ price: '10', compare_at_price: '20', available: false }] }), 0);
eq('skipped: duplicate handle', shopifyCandidatesFromProducts([{ ...base, title: 'A' }, { ...base, title: 'A again' }], src('Plugin Alliance')).length, 1);

// Listing pages (Soundtoys, Acustica): only product pages, no upgrades/gift cards, no duplicates.
const st = LISTING_SOURCES.find(s => s.name === 'Soundtoys');
const stAnchors = [
  { href: 'https://www.soundtoys.com/product/decapitator/', text: 'Decapitator' },
  { href: 'https://www.soundtoys.com/product/decapitator/#heroCarousel', text: '' },
  { href: 'https://www.soundtoys.com/product/little-alterboy/', text: '$99 On Sale $49' },
  { href: 'https://www.soundtoys.com/product/upgrades/', text: 'Upgrades' },
  { href: 'https://www.soundtoys.com/product/gift-card/', text: 'Gift Card' },
  { href: 'https://www.soundtoys.com/blog/decapitator-tips/', text: 'Tips' }
];
eq('Soundtoys listing', listingCandidatesFromAnchors(stAnchors, st).map(c => [c.title, c.link, c.brand]), [
  ['Decapitator', 'https://www.soundtoys.com/product/decapitator/', 'Soundtoys'],
  ['Little Alterboy', 'https://www.soundtoys.com/product/little-alterboy/', 'Soundtoys']
]);
const ac = LISTING_SOURCES.find(s => s.name === 'Acustica Audio');
eq('Acustica listing', listingCandidatesFromAnchors([
  { href: 'https://www.acustica-audio.com/shop/products/VEGA', text: '' },
  { href: 'https://www.acustica-audio.com/shop/products/SKYSA1A?x=1', text: 'Sky SA-1A' },
  { href: 'https://www.acustica-audio.com/store', text: 'Store' }
], ac).map(c => [c.title, c.link]), [
  ['VEGA', 'https://www.acustica-audio.com/shop/products/VEGA'],
  ['Sky SA-1A', 'https://www.acustica-audio.com/shop/products/SKYSA1A']
]);

// The rendered page is the price of record; the JSON only flags a difference.
eq('hint: same price -> nothing to report', hintMismatch({ sale_price: 49, original_price: 249 }, { sale_price: 49, original_price: 249 }), null);
eq('hint: page differs -> reported', hintMismatch({ sale_price: 49, original_price: 249 }, { sale_price: 53.9, original_price: 273.9 }), 'store JSON 49/249 vs page 53.9/273.9');

// Every brand store is priced from the rendered page.
eq('render-verified hosts', ['https://www.uaudio.com/products/x', 'https://www.plugin-alliance.com/products/x', 'https://www.izotope.com/products/x',
  'https://www.soundtoys.com/product/x/', 'https://www.acustica-audio.com/shop/products/X', 'https://www.pluginboutique.com/product/x', 'https://example.com/x']
  .map(u => RENDER_VERIFIED_HOST_RX.test(u)), [true, true, true, true, true, true, false]);
eq('documented blocked sources (mixing brands first)', BLOCKED_BRAND_SOURCES.map(b => b.brand).slice(0, 4), ['FabFilter', 'Neural DSP', 'Valhalla DSP', 'TONE3000']);
eq('every blocked source says why', BLOCKED_BRAND_SOURCES.every(b => b.url && b.status && b.reason.length > 20), true);

// --- one product line does not fill a store's candidates (2026-12-09: eight Mosaic add-ons at -58%)
{
  const prod = (handle, title, price, compare, extra = {}) => ({ handle, title, vendor: 'Heavyocity Media', product_type: '', tags: [], variants: [{ price: String(price), compare_at_price: compare == null ? null : String(compare), available: true }], ...extra });
  const products = [
    ...['Bass', 'Keys', 'Leads', 'Neon', 'Pads', 'Pluck', 'Tape', 'Voices'].map(w => prod(`mosaic-${w.toLowerCase()}`, `Mosaic ${w}`, 49, 119)),
    prod('gravity', 'GRAVITY', 179, 449),
    prod('rc-upgrade', 'Vocalise 2 Upgrade', 19, 39)
  ];
  const src = { name: 'Heavyocity', origin: 'https://heavyocity.com', collection: 'all', brand: 'Heavyocity' };
  const titles = shopifyCandidatesFromProducts(products, src, { max: 20 }).map(c => c.title);
  eq('store candidates: 3 Mosaic add-ons at most, other lines kept', titles, ['GRAVITY', 'Mosaic Bass', 'Mosaic Keys', 'Mosaic Leads']); // deepest discount first
}

// --- NI expansions (trimmed from the real native-instruments.com feed, 2026-12-12)
{
  const prod = (handle, title, tag, published, vendor = 'Native Instruments', price = 24.5, compare = 49) => ({ handle, title, vendor, product_type: '', tags: [tag, 'sounds'], published_at: published, variants: [{ price: String(price), compare_at_price: String(compare), available: true }] });
  const products = [
    prod('amplified-funk', 'Amplified Funk', 'maschine-expansions', '2020-01-01T00:00:00Z'),
    prod('borough-chops', 'Borough Chops', 'maschine-expansions', '2025-06-01T00:00:00Z'),
    prod('anima-ascent', 'Anima Ascent', 'maschine-expansions', '2021-01-01T00:00:00Z'),
    prod('140-bass', '140 Bass', 'massive-x-expansions', '2023-01-01T00:00:00Z', 'Native Instruments', 7.5, 15),
    prod('songwriter-drums', 'Songwriter Drums', 'leap-expansions', '2024-01-01T00:00:00Z', 'Native Instruments', 9.5, 19),
    prod('60s-guitar', '60s Guitar', 'leap-expansions', '2025-09-01T00:00:00Z', 'Image Sounds', 19.5, 39),
    prod('analog-dreams-mpc', 'Analog Dreams MPC Edition', 'mpc-editions', '2025-09-01T00:00:00Z', 'Native Instruments', 14.5, 29),
    prod('italo-disco-bundle', 'Italo Disco Bundle', 'leap-expansions', '2026-01-01T00:00:00Z', 'Native Instruments', 44.5, 117),
    prod('damage', 'Damage', 'cinematic', '2019-01-01T00:00:00Z', 'Native Instruments', 99, 299)
  ];
  const titles = shopifyCandidatesFromProducts(products, src('Native Instruments (Expansions)'), { max: 4 }).map(c => c.title);
  eq('NI expansions: NI-made only, no bundles, lines take turns, newest first, product line in the title',
    titles, ['Borough Chops (Maschine Expansion)', 'Songwriter Drums (Leap Expansion)', '140 Bass (Massive X Expansion)', 'Anima Ascent (Maschine Expansion)']);
  const cine = shopifyCandidatesFromProducts([...products, { ...products[0], tags: ['maschine-expansions', 'cinematic'] }], src('Native Instruments (Cinematic)'), { max: 10 }).map(c => c.title);
  eq('NI cinematic source leaves expansions to the expansions source', cine, ['Damage']);
}

// --- NI instruments & effects, Brainworx pass (shapes from the real feeds, 2026-12-21)
{
  const ni = (handle, title, tags, vendor = 'Native Instruments', price = 99.5, compare = 199) => ({ handle, title, vendor, product_type: 'KOMPLETE Instrument', tags, variants: [{ price: String(price), compare_at_price: String(compare), available: true }] });
  const products = [
    ni('massive-x', 'Massive X', ['instruments', 'synthesizers']),
    ni('guitar-rig-7-pro', 'Guitar Rig 7 Pro', ['effects', 'guitar']),
    ni('kontakt-8', 'Kontakt 8', ['instruments', 'samplers']),
    ni('damage', 'Damage', ['cinematic', 'drums', 'instruments']), // Heavyocity's, listed under NI: left to the cinematic source
    ni('amplified-funk', 'Amplified Funk', ['maschine-expansions', 'instruments']),
    ni('komplete-15-select', 'Komplete 15 Select', ['instruments', 'bundles']),
    ni('abbey-road-drummer-collection', 'Abbey Road Drummer Collection', ['instruments', 'drums']),
    ni('traktor-kontrol-s4', 'Traktor Kontrol S4', ['hardware', 'instruments']),
    ni('soniccouture-pan-drums', 'Pan Drums', ['instruments'], 'Soniccouture')
  ];
  const titles = shopifyCandidatesFromProducts(products, src('Native Instruments (Instruments & Effects)'), { max: 30 }).map(c => c.title).sort();
  eq('NI instruments & effects: NI-made, no cinematic, expansions, bundles or hardware', titles, ['Guitar Rig 7 Pro', 'Kontakt 8', 'Massive X']);
  eq('NI instruments & effects: brand is Native Instruments', shopifyCandidatesFromProducts(products, src('Native Instruments (Instruments & Effects)'), { max: 30 }).every(c => c.brand === 'Native Instruments'), true);

  const pab = (handle, title, vendor, rate) => ({ handle, title, vendor, product_type: 'Plugin', tags: [], variants: [{ price: String(100 - rate), compare_at_price: '100', available: true }] });
  const pa = [pab('bx-opto', 'bx_opto', 'Brainworx', 80), pab('spl-iron', 'SPL IRON', 'SPL', 90), pab('bx-limiter', 'bx_limiter', 'Brainworx', 70)];
  eq('Brainworx pass: only Brainworx products, as brand Brainworx',
    shopifyCandidatesFromProducts(pa, src('Plugin Alliance (Brainworx)'), { max: 30 }).map(c => `${c.brand}:${c.title}`), ['Brainworx:bx_opto', 'Brainworx:bx_limiter']);
  eq('Brainworx pass: the same product from both passes is listed once',
    dedupeCandidatesByProduct([...shopifyCandidatesFromProducts(pa, src('Plugin Alliance'), { max: 30 }), ...shopifyCandidatesFromProducts(pa, src('Plugin Alliance (Brainworx)'), { max: 30 })]).length, 3);
}
{
  const at = name => src(name).max;
  eq('sources at the brand cap read deeper than the cap (25)', ['Universal Audio', 'Spitfire Audio', 'Heavyocity', '8Dio'].map(at), [40, 40, 40, 40]);
  eq('IK reads up to 30 a run', at('IK Multimedia'), 30);
  eq('expansion sources read past the content cap (12)', [at('Native Instruments (Expansions)'), WOO_SOURCES[0].max], [16, 16]);
}

// --- Toontrack Store API (trimmed from the real /wp-json/wc/store/v1/products feed, 2026-12-12)
{
  const wp = (slug, name, cats, sale, regular, extra = {}) => ({ name, permalink: `https://www.toontrack.com/product/${slug}/`, is_purchasable: true,
    categories: cats.map(c => ({ slug: c })), prices: { currency_code: 'USD', currency_minor_unit: 2, sale_price: String(sale * 100), regular_price: String(regular * 100), price: String(sale * 100) }, ...extra });
  const products = [
    wp('la-sessions-sdx', 'LA Sessions SDX', ['sdx', 'superiorline'], 143, 179),
    wp('drum-bass-ezx', 'Drum &#038; Bass EZX', ['ezdrummerline', 'ezx'], 71, 89),
    wp('alchemy-of-pop-ezx', 'Alchemy of Pop EZX', ['ezdrummerline', 'ezx'], 53, 89),
    wp('felt-piano-ekx', 'Felt Piano EKX', ['ekx', 'ezkeysline'], 71, 89),
    wp('session-legend-ebx', 'Session Legend EBX', ['ebx', 'ezbassline'], 71, 89),
    wp('breakbeats-midi', 'Breakbeats MIDI', ['midipacks'], 23, 29),
    wp('lead-guitar-ezmix-pack', 'Lead Guitar EZmix Pack', ['ezmixline', 'ezmix-packs'], 23, 39),
    wp('eur-ezx', 'Euro EZX', ['ezx'], 71, 89, { prices: { currency_code: 'EUR', currency_minor_unit: 2, sale_price: '7100', regular_price: '8900' } }),
    wp('nemesis-ezx', 'Nemesis EZX', ['ezx'], 89, 89)
  ];
  const c = wooCandidatesFromProducts(products, WOO_SOURCES[0], { max: 10 });
  eq('Toontrack: expansions only, lines take turns, deepest discount first, USD only, entities decoded',
    c.map(x => `${x.title} ${x.hint.sale_price}/${x.hint.original_price}`),
    ['LA Sessions SDX 143/179', 'Alchemy of Pop EZX 53/89', 'Felt Piano EKX 71/89', 'Session Legend EBX 71/89', 'Drum & Bass EZX 71/89']);
  eq('Toontrack: candidates are priced from the page HTML', [c[0].staticPriced, STATIC_VERIFIED_HOST_RX.test(c[0].link), STATIC_VERIFIED_HOST_RX.test('https://www.native-instruments.com/products/x')], [true, true, false]);
}

// --- IK Multimedia store (trimmed from the real ikmultimedia.com feed, 2026-12-12)
{
  const ikp = (handle, title, type, price, compare) => ({ handle, title, vendor: 'IK Multimedia', product_type: type, tags: [], variants: [{ price: String(price), compare_at_price: String(compare), available: true }] });
  const products = [
    ikp('amplitube5', 'AmpliTube 5', 'Software', 29.99, 199.99),
    ikp('tonex-signature-vol1', 'TONEX - Signature Collections Vol 1', 'Software', 129.99, 299.99),
    ikp('tonex-pedal', 'TONEX Pedal', 'Hardware', 299.99, 429.99),
    ikp('iloud-stand', 'iLoud Stand', 'Accessories', 49.99, 69.99),
    ikp('resing-addon', 'Unlimited Model Generation Add-on for ReSing', 'Software', 99.99, 149.99),
    ikp('total-studio-5-max', 'Total Studio 5 MAX', 'Software', 299.99, 599.99)
  ];
  eq('IK: page price must match the feed', shopifyCandidatesFromProducts(products, src('IK Multimedia'), { max: 20 }).every(c => c.requireHintMatch === true), true);
  eq('IK: software only, no add-ons or Total Studio', shopifyCandidatesFromProducts(products, src('IK Multimedia'), { max: 20 }).map(c => c.title).sort(),
    ['AmpliTube 5', 'TONEX - Signature Collections Vol 1']);
}

// --- free products in store feeds (trimmed from the real 8dio.com and native-instruments.com feeds, 2026-12-09)
{
  const prod = (handle, title, extra = {}) => ({ handle, title, vendor: 'Native Instruments', product_type: '', tags: [], published_at: '2025-01-01T00:00:00Z', variants: [{ price: '0.00', compare_at_price: null, available: true }], ...extra });
  const ni = { name: 'Native Instruments (Cinematic)', origin: 'https://www.native-instruments.com', collection: 'all', brand: null, vendors: /^(?:native instruments|heavyocity media)$/i, vendorAlias: { 'heavyocity media': 'Heavyocity' } };
  const products = [
    prod('yangqin', 'Yangqin', { tags: ['free', 'instruments', 'percussion'], published_at: '2026-11-01T00:00:00Z' }),
    prod('kontakt-player', 'Kontakt Player', { tags: ['free', 'samplers'] }),
    prod('komplete-kontrol', 'Komplete Kontrol', { tags: ['free', 'midi-keyboards'] }),
    prod('creative-chords', 'Creative Chords', { tags: ['free', 'massive-x-expansions', 'sounds'] }),
    prod('raum', 'Raum', { tags: ['effects', 'free'] }),
    prod('cheap', 'Parked Bundle Part', { tags: ['instruments'] }), // $0 but not marked free
    prod('paid', 'Paid Thing', { tags: ['free'], variants: [{ price: '49.00', available: true }] }),
    prod('lilac', 'DADO - Lilac Alloy', { vendor: 'Tonal Forms', tags: ['cinematic', 'free'] }) // vendor not in the list
  ];
  const free = shopifyFreebiesFromProducts(products, ni, { max: 10 });
  eq('store freebies: marked free, $0, no players/hosts/expansions, newest first', free.map(f => f.title), ['Yangqin', 'Raum']);
  eq('store freebies: permanent, product URL, maker brand', [free[0].kind, free[0].url, free[0].brand, free[0].auto], ['permanent', 'https://www.native-instruments.com/products/yangqin', 'Native Instruments', true]);
  const d8 = { name: '8Dio', origin: 'https://8dio.com', collection: 'all', brand: '8Dio' };
  const d8products = [
    prod('free-angels', 'Free Angels', { vendor: '8dio.com', product_type: 'FREE', tags: ['8Dio', 'Ambience'] }),
    prod('free-asmr', 'Free ASMR', { vendor: '8dio.com', product_type: 'Instrument' }),
    prod('mapping', 'Prophet X Series Mapping Utility', { vendor: '8dio.com', product_type: 'Prophet Add-On' }),
    prod('copperphone', 'Copperphone', { vendor: '8dio.com', product_type: 'PERCUSSION', tags: ['8Dio Sale'] })
  ];
  eq('store freebies: 8Dio FREE type or "Free" in the name; $0 sale items are not freebies',
    shopifyFreebiesFromProducts(d8products, d8, { max: 10 }).map(f => f.title).sort(), ['Free ASMR', 'Free Angels']);
}

done();
