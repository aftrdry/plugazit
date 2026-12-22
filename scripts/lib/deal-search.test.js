// deal-search.js is a classic browser script (window.PlugAzitSearch): load it in a vm.
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { fileURLToPath } from 'url';
import { makeChecker } from './test-helpers.js';

const { eq, done } = makeChecker();
const here = path.dirname(fileURLToPath(import.meta.url));
const sandbox = {};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
vm.runInNewContext(fs.readFileSync(path.join(here, '..', '..', 'deal-search.js'), 'utf8'), sandbox);
const S = sandbox.PlugAzitSearch;

// A slice of the live catalogue (2026-12-22).
const deals = [
  ['Native Instruments', 'Kontakt 8'], ['Native Instruments', 'Massive XL'], ['Native Instruments', 'Battery 4'],
  ['Native Instruments', 'Reaktor 6'], ['Native Instruments', 'Session Strings Pro 2'], ['Native Instruments', 'Piano Colors'],
  ['Spitfire Audio', 'Spitfire Chamber Strings'], ['Spitfire Audio', 'BBC Symphony Orchestra Discover (Free Orchestra Library)'],
  ['Soundtoys', 'Decapitator'], ['Soundtoys', 'EchoBoy'], ['Soundtoys', 'Radiator'], ['Soundtoys', 'Crystallizer'],
  ['Celemony', 'Melodyne 5 Studio Limited Time Offer'], ['Valhalla DSP', 'Valhalla Supermassive (Reverb & Delay)'],
  ['Heavyocity', 'Foundations Piano (Free Scoring Piano)'], ['Heavyocity', 'Scoring Bass'], ['Heavyocity', 'Foundations Staccato Strings (Free Cinematic Strings)'],
  ['iZotope', 'Ozone Imager (Stereo Imaging Plugin)'], ['iZotope', 'Vinyl (Lo-Fi Plugin)'], ['Output', 'Portal'],
  ['TAL Software', 'TAL-NoiseMaker (Virtual Analog Synthesizer)'], ['Orchestral Tools', 'Berlin Brass'], ['Orchestral Tools', 'Berlin Strings'],
  ['Brainworx', 'bx_townhouse Buss Compressor'], ['Brainworx', 'bx_opto'], ['Universal Audio', 'Empirical Labs EL8 Distressor Compressor'],
  ['Universal Audio', 'Neve Preamp'], ['Bettermaker', 'Bus Compressor'], ['Kilohearts', 'Kilohearts Essentials (30+ Essential FX Suite)'],
  ['Toontrack', 'The Rooms of Hansa SDX'], ['TheWaveWarden', 'Odin 2 (Semi-Modular Synthesizer)'], ['Arturia', 'Analog Lab Play (Free Synth & Keys Sound Library)']
].map(([brand, title]) => ({ brand, title }));
const find = q => S.filterList(deals, q, d => d).map(d => d.title);

// sound keys: the Korean spelling and the English name meet
eq('세럼 = Serum', S.hangulKey('세럼'), S.latinKey('Serum'));
eq('스핏파이어 = Spitfire (silent r, f -> p)', S.hangulKey('스핏파이어'), S.latinKey('Spitfire'));
eq('콘탁트 = Kontakt', S.hangulKey('콘탁트'), S.latinKey('Kontakt'));
eq('멜로다인 = Melodyne (silent final e)', S.hangulKey('멜로다인'), S.latinKey('Melodyne'));
eq('브레인웍스 = Brainworx', S.hangulKey('브레인웍스'), S.latinKey('Brainworx'));
eq('킬로하츠 = Kilohearts (-ts -> 츠)', S.hangulKey('킬로하츠'), S.latinKey('Kilohearts'));
eq('옴니스피어 = Omnisphere', S.hangulKey('옴니스피어'), S.latinKey('Omnisphere'));
eq('웨이브즈 = Waves', S.hangulKey('웨이브즈'), S.latinKey('Waves'));
eq('발할라 != Free (vowels count)', S.hangulKey('발할라') === S.latinKey('Free'), false);

// brands and products typed in Korean
eq('콘탁트 -> Kontakt only', find('콘탁트'), ['Kontakt 8']);
eq('콘탁트8 (number glued on)', find('콘탁트8'), ['Kontakt 8']);
eq('데카피테이터', find('데카피테이터'), ['Decapitator']);
eq('에코보이 is a name, not 에코보 + particle', find('에코보이'), ['EchoBoy']);
eq('멜로다인', find('멜로다인'), ['Melodyne 5 Studio Limited Time Offer']);
eq('포탈 -> Portal, not the "(Virtual ...)" description', find('포탈'), ['Portal']);
eq('오딘', find('오딘'), ['Odin 2 (Semi-Modular Synthesizer)']);
eq('스핏파이어 -> the brand', find('스핏파이어'), ['Spitfire Chamber Strings', 'BBC Symphony Orchestra Discover (Free Orchestra Library)']);
eq('스핏파이어 오디오 (two words)', find('스핏파이어 오디오').length, 2);
eq('네이티브인스트루먼트 (no space, plural s)', find('네이티브인스트루먼트').length, 6);
eq('네이티브 인스트루먼트', find('네이티브 인스트루먼트').length, 6);
eq('발할라', find('발할라'), ['Valhalla Supermassive (Reverb & Delay)']);
eq('베를린 브라스', find('베를린 브라스'), ['Berlin Brass']);
eq('세럼 (not in the slice): no loose matches', find('세럼'), []);

// Korean words for things
eq('리버브를 (particle)', find('리버브를'), ['Valhalla Supermassive (Reverb & Delay)']);
eq('무료 피아노', find('무료 피아노'), ['Foundations Piano (Free Scoring Piano)']);
eq('무료피아노 (compound)', find('무료피아노'), ['Foundations Piano (Free Scoring Piano)']);
eq('베이스 -> bass, not sound-alikes', find('베이스'), ['Scoring Bass']);
eq('현악기 -> strings', find('현악기').length, 4);
eq('유에이 컴프', find('유에이 컴프'), ['Empirical Labs EL8 Distressor Compressor']);
eq('bx컴프 (Latin + Korean)', find('bx컴프'), ['bx_townhouse Buss Compressor']);
eq('세럼 추천 (stop word dropped)', find('세럼 추천'), []);
eq('더 프리 오케스트라', find('더 프리 오케스트라'), ['BBC Symphony Orchestra Discover (Free Orchestra Library)']);

// English queries keep plain substring behaviour
eq('english substring', find('strings').length, 4);
eq('english no fuzzy', find('kontak8'), []);
eq('empty query keeps all', find('  ').length, deals.length);
eq('Korean label in extra matches as typed', S.matches({ brand: 'X', title: 'Y', extra: '공간계 리버브' }, '공간계'), true);

done();
