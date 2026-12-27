// Catalog tree (deal-taxonomy.js CATALOG_TREE / placeDeal): floor > aisle > shelf, as the site's
// category bars show it. Cases from the 2026-12-21 review (composition teacher's feedback):
// Berlin series under Orchestra (not Percussion first), organs on their own shelves, bundles together.
// Simplified the same day ("simpler and more intuitive"): five floors, a third level only for orchestra and keys.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { CATALOG_TREE, placeDeal, placeLabels } from './taxonomy.js';
import { makeChecker } from './test-helpers.js';

const { eq, done } = makeChecker();
const here = path.dirname(fileURLToPath(import.meta.url));
const at = (title, brand, category = '', extra = {}) => {
  const p = placeDeal({ title, brand, category, url: '', isFree: false, ...extra });
  return [p.floor, p.aisle, p.shelf].filter(Boolean).join('/');
};

// --- tree shape: ids unique among siblings, every node labelled in all four languages
const problems = [];
const walk = (nodes, trail) => {
  const seen = new Set();
  nodes.forEach(n => {
    if (seen.has(n.id)) problems.push(`duplicate id ${trail}${n.id}`);
    seen.add(n.id);
    ['ko', 'en', 'ja', 'zh'].forEach(l => { if (!n.label[l]) problems.push(`${trail}${n.id}: no ${l} label`); });
    walk(n.children, `${trail}${n.id}/`);
  });
};
walk(CATALOG_TREE, '');
eq('tree: unique ids, labelled in ko/en/ja/zh', problems, []);
eq('tree: five floors in store order', CATALOG_TREE.map(f => f.id), ['instruments', 'mixing', 'fx', 'content', 'bundles']);

// --- orchestra: the Berlin series is orchestra first, its percussion an orchestra shelf
eq('Berlin Strings -> orchestra strings', at('Berlin Strings', 'Orchestral Tools', 'Synths & Instruments'), 'instruments/orchestra/strings');
eq('Berlin Brass -> orchestra brass', at('Berlin Brass', 'Orchestral Tools', 'Synths & Instruments'), 'instruments/orchestra/brass');
eq('Berlin Percussion -> orchestra percussion', at('Berlin Percussion', 'Orchestral Tools', 'Synths & Instruments'), 'instruments/orchestra/percussion');
eq('Metropolis Ark 2 -> full orchestra', at('Metropolis Ark 2', 'Orchestral Tools', 'Synths & Instruments'), 'instruments/orchestra/full');
eq('Choir: Omnia -> choir', at('Choir: Omnia', 'Native Instruments', 'Synths & Instruments'), 'instruments/orchestra/choir');
eq('Damage -> cinematic percussion (drums, not orchestra)', at('Damage', 'Heavyocity', 'Synths & Instruments'), 'instruments/drums');

// --- keys: organs have their own shelves, apart from pianos
eq('Hammond B-3X -> tonewheel organ', at('Hammond B-3X', 'IK Multimedia', 'Synths & Instruments'), 'instruments/keys/organ');
eq('Waterfall B3 Organ -> tonewheel organ', at('Waterfall B3 Organ', 'Universal Audio', 'Synths & Instruments'), 'instruments/keys/organ');
eq('pipe organ -> organ shelf', at('Cathedral Pipe Organ', 'Soniccouture', 'Synths & Instruments', { url: 'https://www.pluginboutique.com/product/1-Instruments/x' }), 'instruments/keys/organ');
eq('Pianoverse MAX -> acoustic piano', at('Pianoverse MAX', 'IK Multimedia', 'Synths & Instruments'), 'instruments/keys/piano');
eq('Electra 88 -> electric piano', at('Electra 88 Vintage Keyboard Studio', 'Universal Audio', 'Synths & Instruments'), 'instruments/keys/epiano');

// --- items the old sub-categories misfiled
eq('BFD 3.5 is a drum instrument, not a synth', at('BFD 3.5', 'BFD', 'Synths & Instruments'), 'instruments/drums');
eq('Yangqin is a world instrument, not a synth', at('Yangqin', 'Native Instruments', 'Synths & Instruments'), 'instruments/world');
eq('TDR Nova is a dynamic EQ, not a compressor', at('TDR Nova (Parallel Dynamic Equalizer)', 'Tokyo Dawn Labs', 'Mixing & Mastering'), 'mixing/eq');
eq('InstaComposer is a composing tool, not modulation', at('InstaComposer 4', 'W. A. Production', 'Effects & FX'), 'mixing/utility');
eq('Soundtoys 5 -> bundles', at('Soundtoys 5', 'Soundtoys', 'Effects & FX'), 'bundles');
eq('SSL Greatest Hits Bundle -> bundles', at('SSL Greatest Hits Bundle', 'Solid State Logic', 'Effects & FX'), 'bundles');
eq('an instrument bundle stays with its instrument', at('Epic Symphony Bundle', '8Dio', 'Synths & Instruments'), 'instruments/orchestra/full');
eq('EchoBoy -> effects, delay', at('EchoBoy', 'Soundtoys', 'Mixing & Mastering'), 'fx/delay');
eq('SuperPlate -> effects, reverb', at('SuperPlate', 'Soundtoys', 'Mixing & Mastering'), 'fx/reverb');
eq('Melodyne -> pitch correction', at('Melodyne 5 Studio', 'Celemony', 'Effects & FX'), 'fx/vocal');
eq('bx_crispytuner -> pitch correction', at('bx_crispytuner', 'Brainworx', 'Effects & FX'), 'fx/vocal');
// 2026-12-22 full catalog review: products that fell through to the "Mixing > EQ" fallback or a wrong keyword
eq('bx_opto is a compressor, not an EQ', at('bx_opto', 'Brainworx', 'Mixing & Mastering'), 'mixing/dynamics');
eq('bx_limiter / bx_XL -> comp & limiter', [at('bx_limiter', 'Brainworx', 'Mixing & Mastering'), at('bx_XL V3', 'Brainworx', 'Mixing & Mastering')], ['mixing/dynamics', 'mixing/dynamics']);
eq('bx_rooMS -> reverb', at('bx_rooMS', 'Brainworx', 'Mixing & Mastering'), 'fx/reverb');
eq('bx_megasingle / bx_rockrack / bx_bassdude -> guitar amps', ['bx_megasingle', 'bx_rockrack V3', 'bx_bassdude'].map(t => at(t, 'Brainworx', 'Effects & FX')), ['fx/amp', 'fx/amp', 'fx/amp']);
eq('bx_oberhausen is a synth', at('bx_oberhausen', 'Brainworx', 'Mixing & Mastering'), 'instruments/synth');
eq('bx_meter -> meters', at('bx_meter', 'Brainworx', 'Effects & FX'), 'mixing/utility');
eq('Claire / Noire / Una Corda are pianos', ['Claire', 'Noire', 'Una Corda'].map(t => at(t, 'Native Instruments', 'Synths & Instruments')), ['instruments/keys/piano', 'instruments/keys/piano', 'instruments/keys/piano']);
eq("UAD Dream '65 Reverb Amplifier is a guitar amp", at("UAD Dream '65 Reverb Amplifier", 'Universal Audio', 'Mixing & Mastering'), 'fx/amp');
eq("UAD Lion '68 is a guitar amp, whatever the DB category", at("UAD Lion '68 Super Lead Amp", 'Universal Audio', 'Synths & Instruments'), 'fx/amp');
eq("UAD Enigmatic '82 is a guitar amp, not saturation", at("UAD Enigmatic '82 Overdrive Special Amp", 'Universal Audio', 'Mixing & Mastering'), 'fx/amp');
eq('Studer A800 tape stays saturation', at('Studer A800 Multichannel Tape Recorder', 'Universal Audio', 'Mixing & Mastering'), 'mixing/saturation');
eq('Avalon VT-737 Tube Channel Strip -> channel strip', at('Avalon VT-737 Tube Channel Strip', 'Universal Audio', 'Mixing & Mastering'), 'mixing/channel');
eq('8Dioboe -> woodwinds', at('8Dioboe', '8Dio', 'Synths & Instruments'), 'instruments/orchestra/woodwinds');
eq('Hitmaker SDX -> drum expansions', at('Hitmaker SDX', 'Toontrack', 'Sample Packs & Presets'), 'content/drum-exp');

// --- free items sit on the same shelf as paid ones
eq('free orchestra on the orchestra shelf', placeDeal({ title: 'BBC Symphony Orchestra Discover (Free Orchestra Library)', brand: 'Spitfire Audio', category: 'Synths & Instruments', isFree: true }).aisle, 'orchestra');

// --- labels
eq('labels ko', placeLabels({ floor: 'instruments', aisle: 'keys', shelf: 'organ' }, 'ko'), ['가상악기', '건반', '오르간']);
eq('labels en, no shelf', placeLabels({ floor: 'bundles', aisle: '', shelf: '' }, 'en'), ['Bundles']);

// --- snapshot of the live deals (2026-12-21): each lands on its reviewed shelf, which exists in the tree
const rows = JSON.parse(fs.readFileSync(path.join(here, 'fixtures', 'catalog-deals.json'), 'utf8'));
const exists = p => {
  const [f, a, s] = p.split('/');
  const floor = CATALOG_TREE.find(n => n.id === f);
  if (!floor) return false;
  if (!a) return floor.children.length === 0;
  const aisle = floor.children.find(n => n.id === a);
  if (!aisle) return false;
  if (!s) return aisle.children.length === 0;
  return aisle.children.some(n => n.id === s);
};
const moved = [];
for (const [title, brand, category, isFree, url, want] of rows) {
  const p = placeDeal({ title, brand, category, isFree, url });
  const got = [p.floor, p.aisle, p.shelf].filter(Boolean).join('/');
  if (got !== want || !exists(got)) moved.push(`${title}: ${got} (want ${want})`);
}
eq(`live snapshot: ${rows.length} deals on their reviewed shelves`, moved, []);

done();
