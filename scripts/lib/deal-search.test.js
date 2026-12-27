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
// The net is wide and sorted closest first: check what comes first.
const top = (q, n = 1) => find(q).slice(0, n);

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

// brands and products typed in Korean: the right product comes first
eq('콘탁트 -> Kontakt first', top('콘탁트'), ['Kontakt 8']);
eq('컨택트 (other spelling)', top('컨택트'), ['Kontakt 8']);
eq('콘탁트8 (number glued on)', top('콘탁트8'), ['Kontakt 8']);
eq('데카피테이터', top('데카피테이터'), ['Decapitator']);
eq('에코보이 is a name, not 에코보 + particle', top('에코보이'), ['EchoBoy']);
eq('멜로다인', top('멜로다인'), ['Melodyne 5 Studio Limited Time Offer']);
eq('멜로다잉 (typo)', top('멜로다잉'), ['Melodyne 5 Studio Limited Time Offer']);
eq('포탈 -> Portal first', top('포탈'), ['Portal']);
eq('포털 (other spelling)', top('포털'), ['Portal']);
eq('오딘', top('오딘'), ['Odin 2 (Semi-Modular Synthesizer)']);
eq('스핏파이어 -> the brand first', top('스핏파이어', 2), ['Spitfire Chamber Strings', 'BBC Symphony Orchestra Discover (Free Orchestra Library)']);
eq('스핏 (still typing)', top('스핏', 2), ['Spitfire Chamber Strings', 'BBC Symphony Orchestra Discover (Free Orchestra Library)']);
eq('스핏ㅍ (half-typed letter)', top('스핏ㅍ', 2), ['Spitfire Chamber Strings', 'BBC Symphony Orchestra Discover (Free Orchestra Library)']);
eq('스핏파이어 오디오 (two words)', top('스핏파이어 오디오', 2), ['Spitfire Chamber Strings', 'BBC Symphony Orchestra Discover (Free Orchestra Library)']);
eq('네이티브인스트루먼트 (no space, plural s): all six first', top('네이티브인스트루먼트', 6).every(t => deals.find(d => d.title === t).brand === 'Native Instruments'), true);
eq('발할라', top('발할라'), ['Valhalla Supermassive (Reverb & Delay)']);
eq('발하라 (typo)', top('발하라'), ['Valhalla Supermassive (Reverb & Delay)']);
eq('해비오시티 (typo) -> Heavyocity first', top('해비오시티', 3).every(t => deals.find(d => d.title === t).brand === 'Heavyocity'), true);
eq('베를린 브라스', top('베를린 브라스'), ['Berlin Brass']);
eq('베를린 브라스: Berlin Strings still listed (one word matches)', find('베를린 브라스').includes('Berlin Strings'), true);
eq('세럼 (not in the slice): still offers the nearest sounds', find('세럼').length > 0, true);

// Korean words for things
eq('리버브를 (particle)', top('리버브를'), ['Valhalla Supermassive (Reverb & Delay)']);
eq('무료 피아노', top('무료 피아노'), ['Foundations Piano (Free Scoring Piano)']);
eq('무료피아노 (compound)', top('무료피아노'), ['Foundations Piano (Free Scoring Piano)']);
eq('무료 피아노: other pianos and free items follow', find('무료 피아노').includes('Piano Colors'), true);
eq('베이스 -> bass first', top('베이스'), ['Scoring Bass']);
eq('현악기 -> strings first', top('현악기', 4).every(t => /strings/i.test(t)), true);
eq('유에이 컴프', top('유에이 컴프'), ['Empirical Labs EL8 Distressor Compressor']);
eq('bx컴프 (Latin + Korean)', top('bx컴프'), ['bx_townhouse Buss Compressor']);
eq('더 프리 오케스트라', top('더 프리 오케스트라'), ['BBC Symphony Orchestra Discover (Free Orchestra Library)']);
eq('ㅋㅋ alone finds nothing', find('ㅋㅋ'), []);

// sound distance helpers
eq('editDistance', S.editDistance('kantakt', 'kantak', 2), 1);
eq('keyMatch exact < prefix < loose', [S.keyMatch('spatpa', 'spatpa'), S.keyMatch('spat', 'spatpa'), S.keyMatch('kantakt', 'kantak')], [1, 2, 3]);

// community posts: Korean text with English plugin names, scored with the same logic
const posts = [
  { title: '가상악기 Drum 2황', content: '요즘 드럼 가상악기 뭐 쓰세요?', tag: '' },
  { title: 'guitar rig 7 단품 말고', content: '번들로 사는 게 나을까요', tag: 'Guitar Rig' },
  { title: '믹싱 질문', content: 'Soundtoys Decapitator 걸면 너무 지저분해져요', tag: '' },
  { title: '할인 정보', content: '유료 플러그인 할인 루트', tag: '' }
];
const findPost = q => S.filterList(posts, q, p => ({ brand: p.tag, title: p.title + ' ' + p.content, extra: '' })).map(p => p.title);
eq('community: 기타 -> the Guitar Rig post', findPost('기타')[0], 'guitar rig 7 단품 말고');
eq('community: 기타릭 (two words glued)', findPost('기타릭')[0], 'guitar rig 7 단품 말고');
eq('community: 데카피테이터 found in the body', findPost('데카피테이터')[0], '믹싱 질문');
eq('community: Korean text as typed still matches', findPost('가상악기')[0], '가상악기 Drum 2황');
eq('community: a stop word typed alone still matches literally', findPost('플러그인'), ['할인 정보']);
eq('wordKeys remembers a text', S.wordKeys('Guitar Rig') === S.wordKeys('Guitar Rig'), true);

// English queries keep plain substring behaviour
eq('english substring', find('strings').length, 4);
eq('english no fuzzy', find('kontak8'), []);
eq('english keeps list order', find('s').slice(0, 2), deals.filter(d => (d.brand + ' ' + d.title).toLowerCase().includes('s')).slice(0, 2).map(d => d.title));
eq('empty query keeps all', find('  ').length, deals.length);
eq('Korean label in extra matches as typed', S.matches({ brand: 'X', title: 'Y', extra: '공간계 리버브' }, '공간계'), true);

done();
