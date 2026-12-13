import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { classifyDeal, DB_CATEGORIES, SUB_CATEGORIES } from './taxonomy.js';
import { makeChecker } from './test-helpers.js';

const { eq, done } = makeChecker();
const here = path.dirname(fileURLToPath(import.meta.url));
const c = (title, brand, category, extra = {}) => {
  const r = classifyDeal({ title, brand, category, isFree: false, url: '', summary: '', ...extra });
  return [r.cat, r.sub, r.dbCategory];
};

// --- effects / mixing / mastering
eq('EQ: Pro-Q 4', c('Pro-Q 4', 'FabFilter', 'Mixing & Mastering'), ['mixing', 'EQ', 'Mixing & Mastering']);
eq('Compressor before console: SSL G-Master Buss Compressor', c('SSL G-Master Buss Compressor', 'Waves', 'Mixing & Mastering'), ['mixing', 'Compressor/Limiter', 'Mixing & Mastering']);
eq('Mastering: Ozone 12 Advanced', c('Ozone 12 Advanced', 'iZotope', 'Mixing & Mastering'), ['mixing', 'Mastering Chain', 'Mixing & Mastering']);
eq('Console: Neve 1073 (UAD)', c('Neve 1073 Preamp & EQ Collection', 'Universal Audio', 'Effects & FX', { url: 'https://www.uaudio.com/products/neve-1073' }), ['mixing', 'Channel Strip/Console', 'Mixing & Mastering']);
eq('Saturation: Decapitator (Soundtoys)', c('Decapitator', 'Soundtoys', 'Effects & FX'), ['mixing', 'Saturation/Tape', 'Mixing & Mastering']);
eq('Saturation: DB-30 Drum Butter (DB said Synths)', c('DB-30 Drum Butter', 'XLN Audio', 'Synths & Instruments', { url: 'https://www.pluginboutique.com/product/2-Effects/13-Drum-FX/17009-DB-30-Drum-Butter' }), ['mixing', 'Saturation/Tape', 'Mixing & Mastering']);
eq('Pitch/Vocal: Little AlterBoy', c('Little AlterBoy', 'Soundtoys', 'Effects & FX'), ['fx', 'Pitch/Vocal', 'Effects & FX']);
eq('Utility: VISION 4X', c('VISION 4X', 'Excite Audio', 'Effects & FX'), ['fx', 'Utility/Analyzer', 'Effects & FX']);
eq('Bundle: UAD Mix Tape Pro is not saturation', c('UAD Mix Tape Pro', 'Universal Audio', 'Effects & FX'), ['fx', 'Modulation', 'Effects & FX']);

// --- found by the dry run over the brand stores (2026-12-09)
const prose = 'UAD Plug-Ins · category plugins:Compressors & Limiters · Great on vocals, drums and instruments';
eq('prose mentioning "instruments" is not an instrument tag (UA 175B)', c('UA 175B & 176 Tube Compressor Collection', 'Universal Audio', 'Effects & FX', { summary: prose }), ['mixing', 'Compressor/Limiter', 'Mixing & Mastering']);
eq('store tag "category plugins:Instruments" is (Minimoog)', c('Moog Minimoog', 'Universal Audio', 'Effects & FX', { summary: 'category plugins:Instruments' }), ['synth', 'Analog/Synth', 'Synths & Instruments']);
eq('keyboard instrument: Electra 88', c('Electra 88 Vintage Keyboard Studio', 'Universal Audio', 'Effects & FX', { summary: 'category plugins:Instruments' }), ['synth', 'Keys/Piano', 'Synths & Instruments']);
eq('filter plugin by Moog is an effect', c('Moog Multimode Filter Collection', 'Universal Audio', 'Effects & FX', { summary: 'category plugins:Special Processing' }), ['fx', 'Modulation', 'Effects & FX']);
eq('Neve 1084 Preamp & EQ is a console strip', c('Neve 1084 Preamp & EQ', 'Universal Audio', 'Effects & FX', { summary: 'category plugins:Equalizers, category plugins:Preamps & Channel Strips' }), ['mixing', 'Channel Strip/Console', 'Mixing & Mastering']);
eq('tape machine named "Mastering" is tape', c('Ampex ATR-102 Mastering Tape Recorder', 'Universal Audio', 'Effects & FX'), ['mixing', 'Saturation/Tape', 'Mixing & Mastering']);
eq('plural EQs: SALT 2', c('SALT 2', 'Acustica Audio', 'Effects & FX', { summary: 'SALT 2 - Three Analog EQs in One Plugin' }), ['mixing', 'EQ', 'Mixing & Mastering']);
eq('Plugin Alliance bx_ names: bx_saturator', c('bx_saturator V2', 'Brainworx', 'Effects & FX'), ['mixing', 'Saturation/Tape', 'Mixing & Mastering']);
eq('pitch correction: bx_crispytuner', c('bx_crispytuner', 'Brainworx', 'Effects & FX'), ['fx', 'Pitch/Vocal', 'Effects & FX']);
eq('plate reverb: SuperPlate', c('SuperPlate', 'Soundtoys', 'Effects & FX'), ['mixing', 'Reverb/Delay', 'Mixing & Mastering']);
eq('EQ: Sie-Q', c('Sie-Q', 'Soundtoys', 'Effects & FX'), ['mixing', 'EQ', 'Mixing & Mastering']);
eq('compressor: Opticom XLA-3', c('Opticom XLA-3', 'ACME Audio', 'Effects & FX'), ['mixing', 'Compressor/Limiter', 'Mixing & Mastering']);

// --- guitar: amp sims vs NAM profiles / IRs
eq('Amp sim: Neural DSP Archetype', c('Archetype: Gojira X', 'Neural DSP', 'Effects & FX'), ['fx', 'Amp Sim/Guitar FX', 'Effects & FX']);
eq('Profiles: TONE3000 NAM library is content', c('TONE3000 NAM Profiles & IR Library', 'TONE3000', 'Sample Packs & Presets'), ['samples', 'IR / Amp Profiles', 'Sample Packs & Presets']);

// --- instruments
eq('Synth: Pigments 6', c('Pigments 6', 'Arturia', 'Synths & Instruments'), ['synth', 'Analog/Synth', 'Synths & Instruments']);
eq('Keys: Keyscape', c('Keyscape', 'Spectrasonics', 'Synths & Instruments'), ['synth', 'Keys/Piano', 'Synths & Instruments']);
eq('Orchestral: BBC Symphony Orchestra Core', c('BBC Symphony Orchestra Core', 'Spitfire Audio', 'Synths & Instruments'), ['synth', 'Cinematic/Orchestral', 'Synths & Instruments']);
eq('Drums: Superior Drummer 3', c('Superior Drummer 3', 'Toontrack', 'Synths & Instruments'), ['synth', 'Drum/Percussion', 'Synths & Instruments']);
eq('Store hint: Xpand!2 under /1-Instruments/ (DB said Effects)', c('Xpand!2', 'AIR Music Technology', 'Effects & FX', { url: 'https://www.pluginboutique.com/product/1-Instruments/64-Virtual-Instruments/1560-Xpand-2' }), ['synth', 'Sample Library', 'Synths & Instruments']);

// --- sample packs / presets
eq('Presets: Serum 2 preset pack', c('Serum 2 Presets Vol. 3', 'Cymatics', 'Sample Packs & Presets'), ['samples', 'Presets', 'Sample Packs & Presets']);
eq('Loops: drum kit', c('Lo-Fi Hip Hop Drum Kit', 'Ghosthack', 'Sample Packs & Presets'), ['samples', 'Drum Kits / Loops', 'Sample Packs & Presets']);

// --- free items keep the paid category for the popup
const f = (title, brand, category) => { const r = classifyDeal({ title, brand, category, isFree: true }); return [r.cat, r.sub, r.paidCat]; };
eq('Free: Komplete Start -> Free Synths', f('Komplete Start (Free Synths, Samples & Effects Bundle)', 'Native Instruments', 'Synths & Instruments'), ['free', 'Free Synths', 'synth']);
eq('Free: Kilohearts Essentials -> Free FX', f('Kilohearts Essentials (30+ Essential FX Suite)', 'Kilohearts', 'Effects & FX'), ['free', 'Free FX', 'fx']);
eq('Free: SPAN (analyzer) -> Free Mixing', f('SPAN (Real-Time FFT Audio Spectrum Analyzer)', 'Voxengo', 'Mixing & Mastering'), ['free', 'Free Mixing', 'fx']);
eq('Free: TONE3000 -> Free Samples/Presets', f('TONE3000 NAM Profiles & IR Library', 'TONE3000', 'Sample Packs & Presets'), ['free', 'Free Samples/Presets', 'samples']);
eq('Free: Decent Sampler -> Free Synths', f('Decent Sampler (Sample Player Plugin)', 'Decent Samples', 'Synths & Instruments'), ['free', 'Free Synths', 'synth']);

// --- Native Instruments expansions (title carries the product line) are sample/preset content
const ni = t => { const r = classifyDeal({ title: t, brand: 'Native Instruments', category: '', url: 'https://www.native-instruments.com/products/x', isFree: false }); return [r.cat, r.sub, r.dbCategory]; };
eq('NI: Massive X expansion -> Presets', ni('140 Bass (Massive X Expansion)'), ['samples', 'Presets', 'Sample Packs & Presets']);
eq('NI: Leap expansion -> Drum Kits / Loops', ni('Songwriter Drums (Leap Expansion)'), ['samples', 'Drum Kits / Loops', 'Sample Packs & Presets']);
eq('NI: Maschine expansion -> Sample Packs', ni('Borough Chops (Maschine Expansion)'), ['samples', 'Sample Packs', 'Sample Packs & Presets']);
eq('NI: Massive X itself stays a synth', ni('Massive X')[0], 'synth');

// --- Toontrack expansions
const tt = t => { const r = classifyDeal({ title: t, brand: 'Toontrack', category: '', url: 'https://www.toontrack.com/product/x/', isFree: false }); return [r.cat, r.sub, r.dbCategory]; };
eq('Toontrack: SDX -> Drum Kits / Loops', tt('LA Sessions SDX'), ['samples', 'Drum Kits / Loops', 'Sample Packs & Presets']);
eq('Toontrack: EZX -> Drum Kits / Loops', tt('Drum & Bass EZX'), ['samples', 'Drum Kits / Loops', 'Sample Packs & Presets']);
eq('Toontrack: EKX -> Sample Packs', tt('Cinematic Pads EKX'), ['samples', 'Sample Packs', 'Sample Packs & Presets']);
eq('Toontrack: EBX -> Sample Packs', tt('Session Legend EBX'), ['samples', 'Sample Packs', 'Sample Packs & Presets']);
eq('Toontrack: EZdrummer 3 itself stays an instrument', tt('EZdrummer 3')[0], 'synth');

// --- IK Multimedia product lines
const ik = t => { const r = classifyDeal({ title: t, brand: 'IK Multimedia', category: '', url: 'https://ikmultimedia.com/products/x', isFree: false }); return [r.cat, r.sub]; };
eq('IK: TONEX Signature Collection -> IR / Amp Profiles', ik('TONEX - Signature Collections Vol 1'), ['samples', 'IR / Amp Profiles']);
eq('IK: TONEX 2 -> Amp Sim', ik('TONEX 2'), ['fx', 'Amp Sim/Guitar FX']);
eq('IK: MODO BASS 2 -> Guitar/Bass', ik('MODO BASS 2'), ['synth', 'Guitar/Bass']);
eq('IK: MODO DRUM -> Drum/Percussion', ik('MODO DRUM 1.5'), ['synth', 'Drum/Percussion']);
eq('IK: Pianoverse -> Keys/Piano', ik('Pianoverse - Black Pearl B200'), ['synth', 'Keys/Piano']);
eq('IK: T-RackS 6 -> Mastering Chain', ik('T-RackS 6'), ['mixing', 'Mastering Chain']);
eq('IK: T-RackS Tape Machine Collection -> Saturation/Tape', ik('T-RackS Tape Machine Collection'), ['mixing', 'Saturation/Tape']);
eq('IK: ReSing -> Pitch/Vocal', ik('ReSing'), ['fx', 'Pitch/Vocal']);
eq('IK: ReSing voices pack -> Presets', ik("ReSing Voices Vol 2 Producer's Pack"), ['samples', 'Presets']);

// --- every live deal (snapshot of the 58 active rows) gets a valid category and a listed sub
const rows = JSON.parse(fs.readFileSync(path.join(here, 'fixtures', 'current-deals.json'), 'utf8'));
const bad = [];
for (const [title, brand, category, isFree, url] of rows) {
  const r = classifyDeal({ title, brand, category, isFree, url });
  if (!Object.values(DB_CATEGORIES).includes(r.dbCategory) || !(SUB_CATEGORIES[r.cat] || []).includes(r.sub)) bad.push(`${title} -> ${r.cat}/${r.sub}/${r.dbCategory}`);
  if (isFree && r.cat !== 'free') bad.push(`${title}: free item not in free`);
}
eq(`live snapshot: ${rows.length} deals all classified into listed categories`, bad, []);

// --- MT Power Drum Kit is a drum sampler plugin, not a sample pack (2026-12-13)
eq('instrument: MT Power Drum Kit 2', c('MT Power Drum Kit 2 (Free Rock & Pop Drum Kit)', 'MT Power Drum Kit', 'Synths & Instruments'), ['synth', 'Drum/Percussion', 'Synths & Instruments']);
eq('still a sample pack: "Trap Drum Kit"', c('Trap Drum Kit Vol. 2', 'Cymatics', 'Sample Packs & Presets'), ['samples', 'Drum Kits / Loops', 'Sample Packs & Presets']);

done();
