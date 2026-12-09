// Store-currency display and store end-date countdown (deal-taxonomy.js), as the site uses them.
process.env.TZ = 'Asia/Seoul'; // visitor calendar for the D-day cases below
const { storeCurrencyOf, toStoreAmount, storeEndDDay, STORE_FX_TO_USD, classifyDeal } = await import('./taxonomy.js');
const { USD_RATE, parseStoreEndDate } = await import('./price-extract.js');
const { makeChecker } = await import('./test-helpers.js');
const { eq, done } = makeChecker();

// --- the site and the scripts convert with the same rates, so the store amount comes back exactly
eq('site rates = extractor rates', [STORE_FX_TO_USD.EUR, STORE_FX_TO_USD.GBP], [USD_RATE.EUR, USD_RATE.GBP]);
eq('Acustica sells in EUR', storeCurrencyOf('https://www.acustica-audio.com/shop/products/GAINSTATION'), 'EUR');
eq('other stores: no store currency (USD shown)', ['https://www.uaudio.com/products/x', 'https://www.pluginboutique.com/product/x', 'not a url'].map(storeCurrencyOf), ['', '', '']);
// live rows (2026-12-09) -> what acustica-audio.com shows
eq('Gainstation 2: $74.52 / $160.92 -> €69 / €149', [toStoreAmount(74.52, 'EUR'), toStoreAmount(160.92, 'EUR')], [69, 149]);
eq('ASH 2: $106.92 / $214.92 -> €99 / €199', [toStoreAmount(106.92, 'EUR'), toStoreAmount(214.92, 'EUR')], [99, 199]);
eq('RUBY 3: $117.72 / $253.80 -> €109 / €235', [toStoreAmount(117.72, 'EUR'), toStoreAmount(253.8, 'EUR')], [109, 235]);
eq('unknown currency -> null', toStoreAmount(10, 'XYZ'), null);

// --- countdown from the store's own date ("until Dec, 10")
const ends = parseStoreEndDate('(Save 54% until Dec, 10!)', new Date('2026-12-09T03:00:00Z'));
eq('stored end: end of Dec 10 in the last time zone', ends, '2026-12-11T11:59:59.000Z');
const at = iso => new Date(iso).getTime();
eq('seen on Dec 9 (KST) -> D-1, not D-3', storeEndDDay(ends, at('2026-12-09T05:00:00Z')), 1);
eq('seen on Dec 10 (KST) -> D-day', storeEndDDay(ends, at('2026-12-10T01:00:00Z')), 0);
eq('Dec 11 in Korea, store still open in the US -> stays D-day', storeEndDDay(ends, at('2026-12-10T20:00:00Z')), 0);
eq('"until Dec, 25" seen on Dec 9 -> D-16', storeEndDDay('2026-12-26T11:59:59.000Z', at('2026-12-09T05:00:00Z')), 16);
eq('default 14-day guess is not a store date', storeEndDDay('2026-12-23T05:55:42.112Z', at('2026-12-09T05:00:00Z')), null);
eq('no end date', storeEndDDay(null, at('2026-12-09T05:00:00Z')), null);

// --- Acustica product lines (names alone say nothing)
const sub = title => classifyDeal({ title, brand: 'Acustica Audio', category: 'Mixing & Mastering', url: 'https://www.acustica-audio.com/shop/products/X' }).sub;
eq('Acustica lines', ['ASH 2', 'MYSTIC 2', 'GOLD 6', 'SKY SA-1A', 'GREY PRO 2', 'SALT 2', 'RUBY 3', 'DIAMOND COLOR EQ 4', 'Taupe Studio', 'Gainstation 2', 'VEGA', 'SQUID-3', 'Alice-9 virtual synth', 'THING synth Suite'].map(sub), [
  'Mastering Chain', 'Channel Strip/Console', 'Channel Strip/Console', 'Compressor/Limiter', 'Compressor/Limiter', 'EQ', 'EQ', 'EQ',
  'Saturation/Tape', 'Saturation/Tape', 'Drum/Percussion', 'Analog/Synth', 'Analog/Synth', 'Analog/Synth'
]);
eq('line names only apply to that brand ("Ash" elsewhere)', classifyDeal({ title: 'Ash Reverb', brand: 'Other', category: 'Effects & FX' }).sub, 'Reverb/Delay');

done();
