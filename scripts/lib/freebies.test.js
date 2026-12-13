import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  CURATED_FREEBIES, validateFreebie, dedupeFreebies, checkFreebiePage, freebieToDealRow,
  normalizeFreebieUrl, normalizeFreebieTitle, isBlockedFreebieUrl, FREEBIE_DOMAINS, pickAutoFreebiesForRun, AUTO_FREEBIES_PER_RUN, isCuratedFreebieUrl
} from './freebies.js';
import { classifyDeal } from './taxonomy.js';
import { makeChecker } from './test-helpers.js';

const { eq, done } = makeChecker();
const here = path.dirname(fileURLToPath(import.meta.url));
const now = new Date('2026-12-09T00:00:00Z');
const ok = it => validateFreebie(it, now).reason || 'ok';
const good = { brand: 'Valhalla DSP', title: 'Valhalla Supermassive', category: 'Effects & FX', url: 'https://valhalladsp.com/shop/reverb/valhalla-supermassive/', kind: 'permanent' };

// --- the curated list itself meets the rules and has no internal duplicates
eq('curated list: every item valid', CURATED_FREEBIES.map(it => [it.title, ok(it)]).filter(([, r]) => r !== 'ok'), []);
eq('curated list: no duplicates inside it', dedupeFreebies(CURATED_FREEBIES, []).dupes.map(d => d.title), []);

// --- rules
eq('valid permanent freebie', ok(good), 'ok');
eq('limited freebie needs an end date', ok({ ...good, kind: 'limited' }), 'limited freebie without an end date');
eq('limited freebie already over', ok({ ...good, kind: 'limited', expires_at: '2026-12-01T00:00:00Z' }), 'limited freebie already ended');
eq('limited freebie with a future end date', ok({ ...good, kind: 'limited', expires_at: '2026-12-31T23:59:59Z' }), 'ok');
eq('permanent freebie must not carry an end date', ok({ ...good, expires_at: '2026-12-31T00:00:00Z' }), 'permanent freebie with an end date');
eq('conditional: free with purchase', ok({ ...good, title: 'Free Reverb with any purchase' }), 'conditional offer');
eq('conditional: free gift when you spend', ok({ ...good, title: 'Bonus synth', note: 'free gift when you spend $50' }), 'conditional offer');
eq('trial is not free', ok({ ...good, title: 'Pro Suite free trial' }), 'conditional offer');
eq('spam', ok({ ...good, title: 'Serum cracked torrent' }), 'spam');
eq('untrusted domain', ok({ ...good, url: 'https://free-vst-downloads.example/plugin/x' }), 'untrusted domain free-vst-downloads.example');
eq('root page is not a product page', ok({ ...good, url: 'https://vital.audio/' }), 'root page, not a product page');
eq('blog post is not a product page', ok({ ...good, url: 'https://valhalladsp.com/blog/supermassive-tips/' }), 'not a product page');
eq('http rejected', ok({ ...good, url: 'http://valhalladsp.com/shop/reverb/valhalla-supermassive/' }), 'not https');
eq('unknown category', ok({ ...good, category: 'Misc' }), 'unknown category Misc');
// Airwindows: removed at the owner's request and never listed again, whatever the page says.
eq('blocked domain', ok({ ...good, brand: 'Airwindows', title: 'Airwindows Consolidated', url: 'https://www.airwindows.com/consolidated/' }), 'blocked domain airwindows.com');
eq('blocked domain is not in the curated list', CURATED_FREEBIES.filter(f => isBlockedFreebieUrl(f.url)).length, 0);
eq('blocked domain is not a trusted freebie domain', FREEBIE_DOMAINS.includes('airwindows.com'), false);

// --- duplicates against the DB (snapshot of the 9 free rows live on 2026-12-09)
eq('url normalization', normalizeFreebieUrl('https://www.izotope.com/en/products/vinyl.html'), 'izotope.com/en/products/vinyl');
eq('title normalization', normalizeFreebieTitle('TDR Nova (Parallel Dynamic Equalizer) - FREE VST'), 'tdr nova');
const liveFree = JSON.parse(fs.readFileSync(path.join(here, 'fixtures', 'free-deals.json'), 'utf8'));
const { fresh, dupes } = dedupeFreebies(CURATED_FREEBIES, liveFree);
eq('already listed freebies are not added again', dupes.length, liveFree.length);
eq('new freebies to add', fresh.map(f => f.title), [
  'Valhalla Supermassive (Reverb & Delay)', 'Valhalla Freq Echo (Frequency Shifter & Echo)', 'Valhalla Space Modulator (Flanger & Doubler)',
  'Neural Amp Modeler (NAM Amp Sim Plugin)', 'TONE3000 NAM Profiles & IR Library', 'MFreeFXBundle (37 Free Effects)',
  'Saturation Knob (Saturation Plugin)', 'Decent Sampler (Sample Player Plugin)',
  'Vinyl (Lo-Fi Plugin)', 'Ozone Imager (Stereo Imaging Plugin)', 'VISTA (Audio & Plugin Analyzer)',
  'Analog Lab Play (Free Synth & Keys Sound Library)', 'Podolski (Virtual Analog Synthesizer)', 'Zebralette (Spectral Synthesizer)',
  'Protoverb (Experimental Reverb)', 'TDR VOS SlickEQ (Mixing & Mastering EQ)', 'OldSkoolVerb (Vintage Algorithmic Reverb)',
  'MSED (Mid-Side Encoder/Decoder)',
  'BBC Symphony Orchestra Discover (Free Orchestra Library)', 'Berlin Free Orchestra (Free Orchestral Library for SINE)',
  'Foundations Staccato Strings (Free Cinematic Strings)', 'Foundations Staccato Brass (Free Cinematic Brass)',
  'Foundations Emotive Choir (Free Choir Library)', 'Foundations Piano (Free Scoring Piano)',
  'LUX Orchestral Strings Elements (Free Orchestral Strings)', 'The Free Orchestra (Free Cinematic Orchestra Library)',
  'The Free Orchestra 2 (Free Cinematic Orchestra Library)', 'Lineage Percussion Free (Free Orchestral Percussion)',
  'Ample Guitar M Lite (Free Acoustic Guitar)', 'Ample Bass P Lite (Free Electric Bass)', 'Shreddage 3 Stratus FREE (Free Electric Guitar)',
  'SSD 5.5 Free (Free Drum Sampler)', 'MT Power Drum Kit 2 (Free Rock & Pop Drum Kit)', 'Surge XT (Open-Source Hybrid Synthesizer)',
  'Dexed (DX7 FM Synthesizer)', 'TAL-NoiseMaker (Virtual Analog Synthesizer)', 'Odin 2 (Semi-Modular Synthesizer)'
]);
eq('same product under another url is a duplicate', dedupeFreebies([{ ...good, title: 'TDR Nova', url: 'https://www.pluginboutique.com/product/x/tdr-nova' }], liveFree).dupes.length, 1);
eq('a deactivated row still blocks re-adding', dedupeFreebies([good], [{ title: 'Valhalla Supermassive', source_url: good.url, is_free: true, is_active: false }]).fresh.length, 0);

// --- page check (status + what the page says)
const page = (status, text) => checkFreebiePage({ status, text });
const filler = ' Lorem ipsum dolor sit amet. '.repeat(10);
eq('page: says free', page(200, `Valhalla Supermassive Free! GO TO DOWNLOADS${filler}`).reason || 'ok', 'ok');
eq('page: $0.00', page(200, `Decent Sampler $0.00 Download${filler}`).reason || 'ok', 'ok');
eq('page: 404', page(404, `Not found${filler}`).reason, 'HTTP 404');
eq('page: empty', page(200, 'Loading…').reason, 'empty page');
eq('page: gone', page(200, `This product is no longer available${filler}`).reason, 'product gone');
eq('page: free but needs the paid full Kontakt (8Dio Free Angels)', page(200, `Free Angels Free Requirements: Full Retail version of Kontakt 5.8.1 or later required. Not Compatible with the Free Kontakt Player${filler}`).reason, 'needs a paid host (full Kontakt)');
eq('page: free Kontakt Player is fine (Heavyocity Foundations)', page(200, `Foundations Staccato Strings $0.00 FREE. Cinematic strings plugin powered by the FREE Kontakt Player${filler}`).reason || 'ok', 'ok');
eq('page: no sign of free', page(200, `Buy now $149${filler}`).reason, 'page does not say it is free');

// --- the row that is inserted, and where the site lists it
const row = freebieToDealRow(CURATED_FREEBIES.find(f => /Supermassive/.test(f.title)), '2026-12-09T10:00:00.000Z', '2026-12-09');
eq('row: permanent freebie', [row.is_free, row.sale_price, row.original_price, row.discount_rate, row.expires_at, row.source_url === row.affiliate_url], [true, 0, 0, 100, null, true]);
const lim = freebieToDealRow({ ...good, kind: 'limited', expires_at: '2026-12-31T23:59:59Z' }, '2026-12-09T10:00:00.000Z', '2026-12-09');
eq('row: limited freebie keeps its end date', lim.expires_at, '2026-12-31T23:59:59.000Z');
const where = title => { const it = CURATED_FREEBIES.find(f => f.title.startsWith(title)); const r = classifyDeal({ title: it.title, brand: it.brand, category: it.category, isFree: true, url: it.url }); return r.sub; };
const film = title => { const it = CURATED_FREEBIES.find(f => f.title.startsWith(title)); const r = classifyDeal({ title: it.title, brand: it.brand, category: it.category, isFree: true, url: it.url }); return [r.sub, r.tag]; };
eq('site: film freebies under Free Synths with their detail tag',
  ['BBC Symphony', 'Berlin Free Orchestra', 'Foundations Staccato Strings', 'Foundations Staccato Brass', 'Foundations Emotive Choir', 'Foundations Piano'].map(film),
  [['Free Synths', 'Orchestra'], ['Free Synths', 'Orchestra'], ['Free Synths', 'Strings'], ['Free Synths', 'Brass'], ['Free Synths', 'Choir/Vocal'], ['Free Synths', 'Keys/Harp/Mallets']]);
eq('film freebies do not duplicate Komplete Start or each other', dedupeFreebies(CURATED_FREEBIES.filter(f => /Foundations|Discover|Berlin Free/.test(f.title)), liveFree).fresh.length, 6);
eq('site: free subs of the new freebies',
  ['Neural Amp Modeler', 'TONE3000', 'Decent Sampler', 'Ozone Imager', 'MFreeFXBundle'].map(where),
  ['Free FX', 'Free Samples/Presets', 'Free Synths', 'Free Mixing', 'Free FX']);

// --- store-feed freebies: a few per run, the window moves every 6 h run
{
  const items = Array.from({ length: 14 }, (_, i) => ({ title: `F${i}` }));
  const H6 = 6 * 60 * 60 * 1000;
  const seen = new Set();
  for (let run = 0; run < 3; run++) pickAutoFreebiesForRun(items, run * H6).forEach(it => seen.add(it.title));
  eq('auto freebies: per run limit', pickAutoFreebiesForRun(items, 0).length, AUTO_FREEBIES_PER_RUN);
  eq('auto freebies: every item checked within 3 runs (18 h)', seen.size, 14);
  eq('auto freebies: short list all at once', pickAutoFreebiesForRun(items.slice(0, 3), 123).length, 3);
}
eq('auto freebies: 8Dio is a trusted freebie domain (page check still applies)',
  validateFreebie({ brand: '8Dio', title: 'Free ASMR', category: 'Sample Packs & Presets', url: 'https://8dio.com/products/free-asmr', kind: 'permanent' }).ok, true);

// 8Dio store-feed freebies (2026-12-09): the requirement is written "Kontakt 5.8.1 Full Retail (or later) Required"
for (const [name, req] of [
  ['Smiley Drum', 'Additional convolutions impulses 0.17GB Kontakt 5.8.1 Full Retail (or later) Required READ MORE SMILE!'],
  ['Free You', 'Delivered by Download Kontakt 5.8.1 Full Retail (or later) Required READ MORE FREE TONAL'],
  ['older wording', 'Kontakt 6 Full Retail Version Required']
]) {
  eq(`page: needs the full Kontakt (${name})`, page(200, `${name} Free $0 ${req}${filler}`).reason, 'needs a paid host (full Kontakt)');
}
eq('page: works in the free Kontakt Player is fine', page(200, `Yangqin Free download. Works in the free Kontakt Player 7.${filler}`).ok, true);
eq('curated freebie URLs are known', [isCuratedFreebieUrl('https://xferrecords.com/freeware'), isCuratedFreebieUrl('https://8dio.com/products/smiley-drum')], [true, false]);

// 2026-12-13 additions: Arturia's free edition is Analog Lab Play (Analog Lab V is paid).
{
  const byUrl = u => CURATED_FREEBIES.find(f => f.url === u);
  const alp = byUrl('https://www.arturia.com/products/software-instruments/analoglab/free');
  eq('Analog Lab Play is curated and valid', !!alp && validateFreebie(alp).ok, true);
  eq('Analog Lab Play row carries its trusted product image', freebieToDealRow(alp, '2026-12-13T00:00:00Z', '2026-12-13').image_url, alp.image);
  eq('a YouTube thumbnail given as image is dropped',
    'image_url' in freebieToDealRow({ ...alp, image: 'https://i.ytimg.com/vi/abc/hqdefault.jpg' }, '2026-12-13T00:00:00Z', '2026-12-13'), false);
  eq('entries without image get no image_url (sync fills og:image)', 'image_url' in freebieToDealRow(byUrl('https://u-he.com/products/podolski/'), 'x', 'y'), false);
  for (const u of ['https://u-he.com/products/zebralette/', 'https://u-he.com/products/protoverb/', 'https://www.tokyodawn.net/tdr-vos-slickeq/',
    'https://www.voxengo.com/product/oldskoolverb/', 'https://www.voxengo.com/product/msed/']) eq(`curated and valid: ${u}`, !!byUrl(u) && validateFreebie(byUrl(u)).ok, true);
  const perBrand = {};
  for (const f of CURATED_FREEBIES) perBrand[f.brand] = (perBrand[f.brand] || 0) + 1;
  eq('no brand has more than 4 curated freebies', Object.entries(perBrand).filter(([, n]) => n > 4), []);
  eq('no PA or airwindows entries', CURATED_FREEBIES.filter(f => /plugin-alliance|airwindows/.test(f.url)), []);
}

// 2026-12-13: Sonuscore LUX Orchestral Strings Elements and ProjectSAM free libraries (free Kontakt Player).
{
  const urls = ['https://www.sonuscore.com/shop/lux-orchestral-strings-elements/', 'https://projectsam.com/libraries/the-free-orchestra',
    'https://projectsam.com/libraries/the-free-orchestra-2', 'https://projectsam.com/libraries/lineage-percussion-free'];
  for (const u of urls) {
    const f = CURATED_FREEBIES.find(x => x.url === u);
    eq(`curated and valid: ${u}`, !!f && validateFreebie(f).ok, true);
    eq(`row carries its trusted product image: ${u}`, freebieToDealRow(f, 'x', 'y').image_url, f.image);
  }
  eq('page: LUX Elements text passes', page(200, `$US 0.00 LUX ORCHESTRAL STRINGS ELEMENTS Free Orchestral Strings Instrument. Is this really free? Yes. Runs with the free Native Instruments Kontakt Player. Requires the free Native Instruments Kontakt Player 7.10.9 or higher.${filler}`).ok, true);
  eq('page: ProjectSAM text passes', page(200, `Tech specs Library size 1.8 GB Works with free Kontakt Player Yes. GET IT NOW The Free Orchestra 100% free. FREE Get now${filler}`).ok, true);
}

// 2026-12-13: band instruments (Ample Sound, Impact Soundworks, Slate, MT Power Drum Kit) and free synths.
{
  eq('url normalization keeps a product id in the query',
    [normalizeFreebieUrl('https://www.amplesound.net/en/pro-pd.asp?id=7'), normalizeFreebieUrl('https://x.com/p?utm_source=a')],
    ['amplesound.net/en/pro-pd.asp?id=7', 'x.com/p']);
  const ample = CURATED_FREEBIES.filter(f => f.brand === 'Ample Sound');
  eq('two Ample Sound pages are not duplicates of each other', dedupeFreebies(ample, []).fresh.length, 2);
  for (const u of ['https://www.amplesound.net/en/pro-pd.asp?id=7', 'https://www.amplesound.net/en/pro-pd.asp?id=19',
    'https://impactsoundworks.com/product/shreddage-3-stratus-free-kp/', 'https://stevenslatedrums.com/ssd5/free',
    'https://www.powerdrumkit.com/download76187.php', 'https://surge-synth-team.org/surge-xt/', 'https://asb2m10.github.io/dexed/',
    'https://tal-software.com/products/tal-noisemaker', 'https://thewavewarden.com/pages/odin-2']) {
    const f = CURATED_FREEBIES.find(x => x.url === u);
    eq(`curated and valid: ${u}`, !!f && validateFreebie(f).ok, true);
  }
  eq('page: Kontakt Player 6.7+ required is not a paid host', page(200, `Shreddage 3 Stratus FREE. MSRP $0. This library is now compatible with the free Kontakt Player. Kontakt Player 6.7+ required.${filler}`).ok, true);
}

done();
