// genre-profile.js (window.PlugAzitGenres): member genres and the genre-based recommended order.
// Loaded in a vm like deal-search.js; places come from the real taxonomy (deal-taxonomy.js).
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { fileURLToPath } from 'url';
import { placeDeal } from './taxonomy.js';
import { makeChecker } from './test-helpers.js';

const { eq, done } = makeChecker();
const here = path.dirname(fileURLToPath(import.meta.url));
const sandbox = {};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
vm.runInNewContext(fs.readFileSync(path.join(here, '..', '..', 'genre-profile.js'), 'utf8'), sandbox);
const G = sandbox.PlugAzitGenres;

// A slice of the live paid catalogue (2026-12-27): [brand, title, deals.category]
const S = 'Synths & Instruments', F = 'Effects & FX', M = 'Mixing & Mastering', P = 'Sample Packs & Presets';
const deals = [
  ['Celemony', 'Melodyne 5 Studio Limited Time Offer', F], ['Output', 'Portal', F], ['XLN Audio', 'RC-20 Retro Color v2', F],
  ['BFD', 'BFD 3.5', S], ['8Dio', 'Century Strings Normale Edition', S], ['8Dio', 'CAGE Brass Edition', S],
  ['8Dio', 'Legion Series 33 Drummers Batucada', S], ['Spitfire Audio', 'Darkstar — Haunted House', S],
  ['Spitfire Audio', 'Hainbach - Landfill Totems', S], ['Spitfire Audio', 'Nok Cultural Ensemble — Tape Percussion', S],
  ['Spitfire Audio', 'Raven Bush — Moonglades', S], ['Universal Audio', 'Studer A800 Multichannel Tape Recorder', M],
  ['Universal Audio', 'Manley Massive Passive EQ', M], ['Universal Audio', 'Shadow Hills Mastering Compressor Class A', M],
  ['Spitfire Audio', 'BBC Symphony Orchestra Professional', S], ['Spitfire Audio', 'Hans Zimmer Strings', S],
  ['Spitfire Audio', 'Spitfire Symphony Orchestra', S], ['Spitfire Audio', 'Abbey Road Two: Iconic Strings Professional', S],
  ['Spitfire Audio', 'Hans Zimmer Percussion Professional', S], ['Heavyocity', 'Damage Guitars', S],
  ['Heavyocity', 'Symphonic Destruction', S], ['8Dio', '3 Duduks', S], ['8Dio', 'Didgeridoo', S],
  ['8Dio', 'EDM Deep House Vol. 1', S], ['8Dio', 'EDM Drumstep Vol.1', S], ['Native Instruments', 'Kontakt 8', S],
  ['Native Instruments', 'Session Horns Pro', S], ['Native Instruments', 'Session Strings Pro 2', S],
  ['Native Instruments', 'Absynth 6', S], ['Native Instruments', 'Battery 4', S], ['Native Instruments', 'Guitar Rig 7 Pro', F],
  ['Native Instruments', 'Massive XL', S], ['Native Instruments', 'Reaktor 6', S], ['Native Instruments', 'Alicia\'s Electric Keys', S],
  ['Native Instruments', 'Noire', S], ['Native Instruments', 'Una Corda', S], ['Native Instruments', 'Abbey Road 50s Drummer', S],
  ['Native Instruments', 'Abbey Road 60s Drummer', S], ['IK Multimedia', 'Pianoverse - Black Diamond B280', S],
  ['IK Multimedia', 'Hammond B3X + Leslie Collection', S], ['Native Instruments', 'Jazz Hop (Leap Expansion)', P],
  ['Native Instruments', 'Trap Bells (Massive X Expansion)', P], ['Toontrack', 'Synthwave EKX', P],
  ['Toontrack', 'Death & Darkness SDX', P], ['Toontrack', 'Funk Fusion EBX', P], ['Universal Audio', 'EP-34 Tape Echo', M],
  ['Universal Audio', 'UAD Lion \'68 Super Lead Amp', S], ['Universal Audio', 'Empirical Labs EL8 Distressor Compressor', M],
  ['u-he', 'Hive 2', S], ['Pluginboutique', 'Complete Serum Presets Bundle', P], ['Cableguys', 'Snapback', F],
  ['IK Multimedia', 'AmpliTube 5', F], ['Native Instruments', 'Luxury Hip Hop (Leap Expansion)', P],
  ['Native Instruments', 'Platinum Pop (Leap Expansion)', P], ['Tokyo Dawn Labs', 'TDR Limiter 6 GE', M],
  ['MeldaProduction', 'MMultiAnalyzer', F]
].map(([brand, title, category], i) => {
  const d = { id: i + 1, brand, title, category };
  d.place = placeDeal({ title, brand, category, url: '', isFree: false });
  return d;
});
const order = genres => G.orderByGenres(deals, genres, d => d.place);
const top = (genres, n = 5) => order(genres).list.slice(0, n).map(d => d.title);
const byTitle = t => deals.find(d => d.title === t);

// --- the list: ids unique, every genre labelled in four languages and in a known group
const ids = G.GENRES.map(x => x.id);
eq('genre ids are unique', ids.length, new Set(ids).size);
eq('ids are short slugs (the database check allows [a-z0-9-], 1-24)', ids.filter(id => !/^[a-z0-9-]{1,24}$/.test(id)), []);
eq('every genre has ko/en/ja/zh labels', G.GENRES.filter(x => !['ko', 'en', 'ja', 'zh'].every(l => x.label[l])).map(x => x.id), []);
eq('every genre sits in a group', G.GENRES.filter(x => !G.GROUPS.some(gr => gr.id === x.group)).map(x => x.id), []);
eq('at least 40 genres to pick from', G.GENRES.length >= 40, true);

// --- saving: known ids only, no repeats, order kept
eq('normalizeGenres drops unknown and repeated ids', G.normalizeGenres(['edm', 'EDM', 'nope', 'film', '', null]), ['edm', 'film']);
eq('normalizeGenres of nothing', G.normalizeGenres(undefined), []);

// --- no genres: nothing moves
eq('no genres keeps the order', order([]).list.map(d => d.id), deals.map(d => d.id));

// --- each genre leads with the products it is known for
eq('film: orchestral flagships first', top(['film'], 3).every(t => /BBC|Zimmer|Spitfire Symphony|Abbey Road Two/.test(t)), true);
eq('trailer: Hans Zimmer Percussion / Damage / Symphonic Destruction lead', top(['trailer'], 3).sort(),
  ['Damage Guitars', 'Hans Zimmer Percussion Professional', 'Symphonic Destruction']);
eq('hip-hop: Battery / Kontakt / RC-20 / Luxury Hip Hop among the first 5',
  ['Battery 4', 'Kontakt 8', 'RC-20 Retro Color v2', 'Luxury Hip Hop (Leap Expansion)'].every(t => top(['hiphop']).includes(t)), true);
eq('trap: Trap Bells is a major product', order(['trap']).majorIds.includes(String(byTitle('Trap Bells (Massive X Expansion)').id)), true);
eq('metal: Death & Darkness first', top(['metal'], 1), ['Death & Darkness SDX']);
eq('synthwave: Synthwave EKX first', top(['synthwave'], 1), ['Synthwave EKX']);
eq('jazz: Abbey Road 50s Drummer and Hammond among the first 3',
  ['Abbey Road 50s Drummer', 'Hammond B3X + Leslie Collection'].every(t => top(['jazz'], 3).includes(t)), true);
eq('world: Duduks and Didgeridoo among the first 3', ['3 Duduks', 'Didgeridoo'].every(t => top(['worldmusic'], 3).includes(t)), true);

// --- accuracy: names match whole products, not look-alikes
eq('"Massive X" does not make Manley Massive Passive EQ an EDM product',
  order(['edm']).majorIds.includes(String(byTitle('Manley Massive Passive EQ').id)), false);
eq('"Haunted House" is not a house track', G.scoreDeal(byTitle('Darkstar — Haunted House'), ['house']).score <= 2, true);
eq('Tape Percussion is not a lo-fi major', G.scoreDeal(byTitle('Nok Cultural Ensemble — Tape Percussion'), ['lofi']).major, false);
eq('Abbey Road Drummer is not an orchestral major', G.scoreDeal(byTitle('Abbey Road 60s Drummer'), ['orchestral']).major, false);
eq('a plain limiter fits no genre', G.scoreDeal(byTitle('TDR Limiter 6 GE'), ['film', 'rock', 'jazz', 'metal']).score, 0);

// --- several genres: products of each come before unrelated ones, nothing is dropped
const both = order(['metal', 'film']).list;
eq('several genres: all deals still listed', both.length, deals.length);
eq('several genres: both genres show in the first 6',
  both.slice(0, 6).some(d => /Death|Lion|AmpliTube|Guitar Rig/.test(d.title)) && both.slice(0, 6).some(d => /BBC|Zimmer|Spitfire|Abbey Road Two/.test(d.title)), true);

// --- a title that names another style does not fit by shelf alone
eq('Luxury Hip Hop is not a metal product', G.scoreDeal(byTitle('Luxury Hip Hop (Leap Expansion)'), ['metal']).score, 0);
eq('Platinum Pop is not a jazz product', G.scoreDeal(byTitle('Platinum Pop (Leap Expansion)'), ['jazz']).score, 0);
eq('Luxury Hip Hop still fits hip-hop', G.scoreDeal(byTitle('Luxury Hip Hop (Leap Expansion)'), ['hiphop']).score > 0, true);
eq('Death & Darkness is not a pop product', G.scoreDeal(byTitle('Death & Darkness SDX'), ['pop']).score, 0);

// --- other sorts (price, discount, ending soon): fits first, each part keeps the chosen order
const byPrice = deals.slice().sort((a, b) => a.title.localeCompare(b.title)); // stands in for any chosen sort
const kept = G.orderByGenres(byPrice, ['metal'], d => d.place, { keepOrder: true }).list;
const fits = kept.filter(d => G.scoreDeal(d, ['metal']).score > 0);
eq('keepOrder: all fits come before the rest', kept.slice(0, fits.length).every(d => G.scoreDeal(d, ['metal']).score > 0), true);
eq('keepOrder: fits keep the chosen order', fits.map(d => d.id), byPrice.filter(d => G.scoreDeal(d, ['metal']).score > 0).map(d => d.id));
eq('keepOrder: the rest keep the chosen order', kept.slice(fits.length).map(d => d.id), byPrice.filter(d => G.scoreDeal(d, ['metal']).score === 0).map(d => d.id));
eq('keepOrder: nothing dropped', kept.length, deals.length);

done();
