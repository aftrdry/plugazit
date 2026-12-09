// Film score / cinematic rules: store sources (Spitfire Audio, Heavyocity, 8Dio, Native Instruments
// cinematic), classification with detail tags, and cross-store duplicates.
// Products and prices are from the stores' products.json on 2026-12-09 (fixtures/film-products.json).
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { SHOPIFY_SOURCES, shopifyCandidatesFromProducts, dedupeCandidatesByProduct, RENDER_VERIFIED_HOST_RX, BLOCKED_BRAND_SOURCES } from './brand-sources.js';
import { classifyDeal, FILM_TAGS } from './taxonomy.js';
import { makeChecker } from './test-helpers.js';

const { eq, done } = makeChecker();
const here = path.dirname(fileURLToPath(import.meta.url));
const fx = JSON.parse(fs.readFileSync(path.join(here, 'fixtures', 'film-products.json'), 'utf8'));
const src = name => SHOPIFY_SOURCES.find(s => s.name === name);
const cls = (title, brand, extra = {}) => { const r = classifyDeal({ title, brand, ...extra }); return [r.cat, r.sub, r.tag]; };

// --- sources
eq('film sources are configured', ['Spitfire Audio', 'Heavyocity', '8Dio', 'Native Instruments (Cinematic)'].map(n => !!src(n)), [true, true, true, true]);
eq('film stores are priced from the rendered page', ['https://heavyocity.com/products/gravity', 'https://8dio.com/products/x', 'https://www.native-instruments.com/products/berlin-strings', 'https://www.spitfireaudio.com/products/x'].map(u => RENDER_VERIFIED_HOST_RX.test(u)), [true, true, true, true]);

const heavy = shopifyCandidatesFromProducts(fx.heavyocity, src('Heavyocity'), { max: 20 });
eq('Heavyocity: sale items, deepest first, free items skipped', heavy.map(c => [c.title, c.brand, c.hint.sale_price, c.hint.original_price, c.hint.discount_rate]), [
  ['AEON Melodic', 'Heavyocity', 49, 299, 83],
  ['Ensemble Drums Collection', 'Heavyocity', 49, 149, 67],
  ['GRAVITY', 'Heavyocity', 179, 449, 60],
  ['Psychosis', 'Heavyocity', 329, 399, 17]
]);

const ni = shopifyCandidatesFromProducts(fx.nativeInstruments, src('Native Instruments (Cinematic)'), { max: 30 });
eq('NI: only cinematic-tagged products from standard film makers', ni.map(c => [c.title, c.brand]), [
  ['Gravity', 'Heavyocity'],
  ['Berlin Strings', 'Orchestral Tools'],
  ['Metropolis Ark 1', 'Orchestral Tools'],
  ['Symphony Series - Woodwind', 'Native Instruments']
]);
eq('NI: vendor "Heavyocity Media" is shown as Heavyocity', ni.find(c => c.title === 'Gravity').brand, 'Heavyocity');
eq('NI: store tags go to the classifier', /tag:strings/.test(ni.find(c => c.title === 'Berlin Strings').summary), true);
eq('NI: non-cinematic sale (Delay Pro) skipped', ni.some(c => c.title === 'Delay Pro'), false);
eq('NI: unknown maker skipped even if cinematic', ni.some(c => c.title === 'Runa 2 - Cinematic Articulations'), false);

const merged = dedupeCandidatesByProduct([...heavy, ...ni]);
eq('same product in two stores: the maker store is kept', merged.filter(c => /^gravity$/i.test(c.title)).map(c => c.link), ['https://heavyocity.com/products/gravity']);
eq('dedupe keeps everything else', merged.length, heavy.length + ni.length - 1);
// Heavyocity "Damage" is listed in the NI store under the vendor "Native Instruments".
const damage = { title: 'Damage', brand: 'Heavyocity', link: 'https://heavyocity.com/products/damage', reseller: false };
const niDamage = { title: 'Damage', brand: 'Native Instruments', link: 'https://www.native-instruments.com/products/damage', reseller: true };
eq('reseller copy under another vendor name is dropped', dedupeCandidatesByProduct([damage, niDamage]).map(c => c.link), [damage.link]);
eq('reseller-only product is kept', dedupeCandidatesByProduct([niDamage]).length, 1);
eq('film sources keep the store feed name (NI <h1> is a tagline)', [heavy[0].titleFromFeed, ni[0].titleFromFeed, ni[0].reseller, heavy[0].reseller], [true, true, true, false]);

// --- classification: instruments
eq('Berlin Strings -> Strings', cls('Berlin Strings', 'Orchestral Tools'), ['synth', 'Cinematic/Orchestral', 'Strings']);
eq('Metropolis Ark 1 -> Orchestra', cls('Metropolis Ark 1', 'Orchestral Tools'), ['synth', 'Cinematic/Orchestral', 'Orchestra']);
eq('Afflatus Chapter II Brass -> Brass', cls('Afflatus Chapter II Brass', 'Strezov Sampling'), ['synth', 'Cinematic/Orchestral', 'Brass']);
eq('Symphony Series - Woodwind -> Woodwinds', cls('Symphony Series - Woodwind', 'Native Instruments', { summary: 'tag:cinematic' }), ['synth', 'Cinematic/Orchestral', 'Woodwinds']);
eq('Soundiron Vocal Suite 2 -> Choir/Vocal', cls('Soundiron Vocal Suite 2', 'Soundiron'), ['synth', 'Cinematic/Orchestral', 'Choir/Vocal']);
eq('BBC Symphony Orchestra -> Orchestra', cls('BBC Symphony Orchestra Discover', 'Spitfire Audio'), ['synth', 'Cinematic/Orchestral', 'Orchestra']);
eq('Ensemble Drums -> Cinematic Percussion', cls('Ensemble Drums Collection', 'Heavyocity'), ['synth', 'Cinematic/Orchestral', 'Cinematic Percussion']);
eq('AEON Melodic -> Cinematic Synth/Hybrid', cls('AEON Melodic', 'Heavyocity'), ['synth', 'Cinematic/Orchestral', 'Cinematic Synth/Hybrid']);
eq('Scoring Guitars -> Guitar/Bass', cls('Scoring Guitars 2', 'Heavyocity'), ['synth', 'Cinematic/Orchestral', 'Guitar/Bass']);
// Ad copy says "dynamic", "compress", "tape": the generic rules would file it under mixing.
eq('film maker + ad copy is not a compressor', cls('Ethnic Drum Ensembles Collection', 'Heavyocity', { summary: 'dynamic control, compressed, tape-saturated percussion' }), ['synth', 'Cinematic/Orchestral', 'Cinematic Percussion']);
eq('film maker without evidence: no detail tag (not guessed)', cls('GRAVITY', 'Heavyocity', { summary: 'Hybrid scoring tools with dynamics' }), ['synth', 'Cinematic/Orchestral', '']);
eq('film maker effect plugin stays an effect', cls('PUNISH', 'Heavyocity')[0] !== 'synth', true);
eq('Creative FX Bundle stays an effect', cls('Creative FX Bundle', 'Heavyocity')[0], 'fx');
eq('a cinematic reverb is still a reverb', cls('Cinematic Rooms Professional', 'LiquidSonics')[1], 'Reverb/Delay');
eq('non-film synth unchanged', cls('Pigments', 'Arturia'), ['synth', 'Analog/Synth', '']);
eq('non-film mixing plugin unchanged', cls('Decapitator', 'Soundtoys'), ['mixing', 'Saturation/Tape', '']);

// --- classification: sample packs and presets
eq('trailer risers & impacts pack', cls('Trailer Risers & Impacts Vol. 2', 'Black Octopus'), ['samples', 'Sample Packs', 'Risers & Impacts']);
eq('foley library', cls('Cinematic Foley Library', 'Sonniss'), ['samples', 'Sample Packs', 'Foley & Ambience']);
eq('cinematic loops', cls('Cinematic Percussion Loops', 'Loopmasters'), ['samples', 'Drum Kits / Loops', 'Cinematic Loops']);
eq('cinematic one-shots', cls('Epic Cinematic One-Shots', 'Cymatics'), ['samples', 'Drum Kits / Loops', 'One-shots/SFX']);
eq('film/trailer presets', cls('Cinematic Serum Presets', 'ADSR Sounds'), ['samples', 'Presets', 'Film/Trailer Presets']);
eq('ambient film presets', cls('Cinematic Ambient Pads Vital Presets', 'ADSR Sounds'), ['samples', 'Presets', 'Ambient Presets']);
eq('non-film sample pack has no tag', cls('Lo-Fi Hip Hop Drum Kit', 'Cymatics')[2], '');
eq('free film item keeps its detail tag', classifyDeal({ title: 'Foundations Emotive Choir', brand: 'Heavyocity', isFree: true }).tag, 'Choir/Vocal');
eq('free film item listed under Free Synths', classifyDeal({ title: 'Foundations Emotive Choir', brand: 'Heavyocity', isFree: true }).sub, 'Free Synths');
eq('every tag is one of FILM_TAGS', [cls('Berlin Strings', 'Orchestral Tools')[2], cls('Trailer Risers & Impacts', 'X')[2], cls('Cinematic Serum Presets', 'X')[2]].every(t => [...FILM_TAGS.instruments, ...FILM_TAGS.samples, ...FILM_TAGS.presets].includes(t)), true);

// --- documented limits
eq('blocked film sources are documented', ['Orchestral Tools', 'Cinesamples', 'Output', 'ProjectSAM', 'Sonokinetic', 'Audiobro', 'Spectrasonics', 'Sample Logic', 'u-he', 'Best Service'].every(b => BLOCKED_BRAND_SOURCES.some(x => x.brand === b)), true);

done();
