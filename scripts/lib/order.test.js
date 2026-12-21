// Diversity caps and the recommended order (deal-order.js), shared by the sync and the site.
import {
  DEFAULT_CAPS, brandKey, seriesKey, productKey, isUpgradeOffer,
  createDiversityGate, planDiversityTrim, diversifyOrder, dailySeed
} from './order.js';
import { makeChecker } from './test-helpers.js';

const { eq, done } = makeChecker();

// --- keys
eq('brand key drops Media/Audio/DSP', ['Heavyocity Media', 'Heavyocity', 'Universal Audio', 'Valhalla DSP'].map(brandKey), ['heavyocity', 'heavyocity', 'universal', 'valhalla']);
eq('series: add-ons of one product line', ['Mosaic Keys', 'Mosaic Pluck', 'Mosaic Voices'].map(t => seriesKey('Heavyocity', t)), ['mosaic', 'mosaic', 'mosaic']);
eq('series: brand word in front is skipped', seriesKey('Soundtoys', 'Soundtoys Effect Rack'), 'effect');
eq('series: short maker prefix takes the next word', ['bx_console SSL 4000 E', 'bx_masterdesk PRO', 'bx_saturator V2'].map(t => seriesKey('Brainworx', t)), ['bx console', 'bx masterdesk', 'bx saturator']);
eq('series: model numbers stay in the line', ['CLA-2A Compressor / Limiter', 'CLA-76 Compressor / Limiter', 'RC-20 Retro Color v2'].map(t => seriesKey('Waves', t)), ['cla', 'cla', 'rc']);
eq('product key: same product from two stores', productKey('Soundtoys', 'Effect Rack') === productKey('Soundtoys', 'Soundtoys Effect Rack'), true);
eq('product key: subtitle after a colon is ignored', productKey('Native Instruments', 'Massive XL: Wavetable Synthesizer Plugin') === productKey('Native Instruments', 'Massive XL'), true);
eq('product key: different products differ', productKey('Heavyocity', 'Vocalise') === productKey('Heavyocity', 'Vocalise 2'), false);
eq('upgrade-only offers', ['RC-20 Retro Color v2 Upgrade', 'Melodyne 5 Assistant Upgrade from Melodyne Essential', 'Excite Audio Bundle Crossgrade From Any Excite Audio Product', 'Melodyne 5 Studio Limited Time Offer'].map(isUpgradeOffer), [true, true, true, false]);

// --- gate (what the sync inserts)
const mosaic = ['Bass', 'Keys', 'Leads', 'Neon', 'Pads'].map(w => ({ brand: 'Heavyocity', title: `Mosaic ${w}`, is_free: false }));
{
  const g = createDiversityGate([]);
  const took = mosaic.filter(m => { if (g.check(m)) return false; g.add(m); return true; }).map(m => m.title);
  eq('gate: at most 3 of one product line', took, ['Mosaic Bass', 'Mosaic Keys', 'Mosaic Leads']);
  eq('gate: the 4th says why', g.check(mosaic[3]), 'series cap 3 for Heavyocity "mosaic"');
}
{
  const rows = Array.from({ length: 25 }, (_, i) => ({ brand: 'Heavyocity', title: `Line${i} Library`, is_free: false }));
  const g = createDiversityGate(rows);
  eq('gate: brand cap counts the active rows', g.check({ brand: 'Heavyocity Media', title: 'Gravity', is_free: false }), 'brand cap 25 for Heavyocity Media');
  eq('gate: 24 listed still leaves a place', createDiversityGate(rows.slice(0, 24)).check({ brand: 'Heavyocity', title: 'Gravity', is_free: false }), '');
  eq('gate: freebies have their own cap', g.check({ brand: 'Heavyocity', title: 'Foundations Piano', is_free: true }), '');
  eq('gate: other brands are not affected', g.check({ brand: 'Spitfire Audio', title: 'Albion One', is_free: false }), '');
}
{
  const g = createDiversityGate([{ brand: 'Soundtoys', title: 'Decapitator', is_free: false, is_active: true }]);
  eq('gate: same product from a second store is refused', g.check({ brand: 'Soundtoys', title: 'Decapitator', is_free: false }), 'same product already listed');
  eq('gate: upgrade price refused', g.check({ brand: 'XLN Audio', title: 'RC-20 Retro Color v2 Upgrade', is_free: false }), 'upgrade-only offer');
  const free = Array.from({ length: 4 }, (_, i) => ({ brand: '8Dio', title: `Free Thing ${i}`, is_free: true }));
  const g2 = createDiversityGate(free);
  eq('gate: free cap 4 per brand', g2.check({ brand: '8Dio', title: 'Free Angels', is_free: true }), 'free cap 4 for 8Dio');
}
{
  const g = createDiversityGate([]);
  const neve = ['Neve 1073', 'Neve 1084', 'Neve 33609', 'Neve 88RS', 'Neve Preamp', 'Neve Dynamics'].map(t => ({ brand: 'Universal Audio', title: t, is_free: false }));
  const took = neve.filter(m => { if (g.check(m)) return false; g.add(m); return true; }).length;
  eq('gate: Neve emulations keep the larger line limit (5)', took, 5);
}
eq('inactive rows do not count', createDiversityGate([{ brand: 'A', title: 'X', is_free: false, is_active: false }]).check({ brand: 'A', title: 'X', is_free: false }), '');

// --- trim plan (one-off clean-up, reviewed before it is applied)
{
  const rows = [
    ...Array.from({ length: 8 }, (_, i) => ({ id: 300 + i, brand: 'Heavyocity', title: `Mosaic ${'ABCDEFGH'[i]}`, discount_rate: 58, original_price: 119 })),
    { id: 290, brand: 'Heavyocity', title: 'GRAVITY', discount_rate: 60, original_price: 449 },
    { id: 291, brand: 'Heavyocity', title: 'Foundations Piano', is_free: true, discount_rate: 100 },
    { id: 144, brand: 'Soundtoys', title: 'Decapitator', discount_rate: 65, original_price: 199, reseller: true },
    { id: 235, brand: 'Soundtoys', title: 'Decapitator', discount_rate: 65, original_price: 199 },
    { id: 143, brand: 'XLN Audio', title: 'RC-20 Retro Color v2 Upgrade', discount_rate: 51, original_price: 39 }
  ];
  const plan = planDiversityTrim(rows);
  eq('trim: 5 Mosaic add-ons over the line cap, the maker-store Decapitator kept, the upgrade dropped',
    plan.map(p => p.row.id).sort((a, b) => a - b), [143, 144, 303, 304, 305, 306, 307]);
  eq('trim: GRAVITY and the freebie stay', plan.some(p => p.row.id === 290 || p.row.id === 291), false);
}
{
  const rows = [
    ...Array.from({ length: 26 }, (_, i) => ({ id: i + 1, brand: 'Universal Audio', title: `${"ABCDEFGHIJKLMNOPQRSTUVWXYZ"[i]}line Comp`, discount_rate: 80, original_price: 299 })),
    { id: 99, brand: 'Universal Audio', title: 'Neve 1073 Preamp & EQ Collection', discount_rate: 40, original_price: 299 }
  ];
  const cut = planDiversityTrim(rows).map(p => p.row.id);
  eq('trim: brand cap keeps the Neve emulation the owner asked for', cut.includes(99), false);
  eq('trim: brand cap trims to 25', cut.length, 2);
}

// --- recommended order on the site
{
  const items = [
    ...Array.from({ length: 6 }, (_, i) => ({ brand: 'Heavyocity', title: `Mosaic ${i}`, created: `2026-12-09T0${i}:00:00Z` })),
    { brand: 'Heavyocity', title: 'GRAVITY', created: '2026-12-08T00:00:00Z' },
    { brand: 'Soundtoys', title: 'EchoBoy', created: '2026-12-09T00:00:00Z' },
    { brand: 'Waves', title: 'CLA-76', created: '2026-12-01T00:00:00Z' },
    { brand: 'UAD', title: 'Neve 1073', created: '2026-12-05T00:00:00Z' }
  ];
  const out = diversifyOrder(items, { seed: '2026-12-09' });
  eq('order: nothing lost or duplicated', out.length === items.length && new Set(out).size === items.length, true);
  eq('order: the first 4 are 4 different brands', new Set(out.slice(0, 4).map(d => d.brand)).size, 4);
  const heavy = out.filter(d => d.brand === 'Heavyocity').map(d => d.title);
  eq('order: within a brand newest first, then another line before a 2nd Mosaic', heavy.slice(0, 3), ['Mosaic 5', 'GRAVITY', 'Mosaic 4']);
  const a = diversifyOrder(items, { seed: '2026-12-09' }).map(d => d.title).join();
  eq('order: same day, same order (paging stays put)', a, out.map(d => d.title).join());
  const days = new Set(['2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12'].map(seed => diversifyOrder(items, { seed })[0].brand));
  eq('order: the first brand rotates over days', days.size > 1, true);
}
{
  // Sample packs / expansions are counted apart from a brand's plugins (contentBrandMax).
  const plugins = Array.from({ length: 25 }, (_, i) => ({ brand: 'Native Instruments', title: `Plugin${i}`, is_free: false, category: 'Synths & Instruments' }));
  const g = createDiversityGate(plugins);
  eq('content: brand cap for plugins reached', g.check({ brand: 'Native Instruments', title: 'Another Synth', is_free: false, category: 'Synths & Instruments' }), 'brand cap 25 for Native Instruments');
  eq('content: expansions still fit beside 25 plugins', g.check({ brand: 'Native Instruments', title: 'Borough Chops (Maschine Expansion)', is_free: false, category: 'Sample Packs & Presets' }), '');
  for (let i = 0; i < 12; i++) g.add({ brand: 'Native Instruments', title: `Pack${i} (Leap Expansion)`, is_free: false, category: 'Sample Packs & Presets' });
  eq('content: own cap of 12', g.check({ brand: 'Native Instruments', title: 'Extra (Leap Expansion)', is_free: false, category: 'Sample Packs & Presets' }), 'content cap 12 for Native Instruments');
}
eq('daily seed is the local date', dailySeed(new Date(2026, 11, 9, 23, 30)), '2026-12-09');
eq('default caps', [DEFAULT_CAPS.brandMax, DEFAULT_CAPS.contentBrandMax, DEFAULT_CAPS.freeBrandMax, DEFAULT_CAPS.seriesMax], [25, 12, 4, 3]);

done();
