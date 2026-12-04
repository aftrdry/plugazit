// Auto-split from app.js
const PLUGIN_BRAND_PATTERNS = [
  { rx: /\b(vocalsynth|ozone|neutron|nectar|rx\s*\d+|trash|iris|stutter\s*edit|neoverb|vea|izotope)\b/i, brand: 'iZotope' },
  { rx: /\b(echoboy|decapitator|little\s*alterboy|alterboy|crystallizer|microshift|panman|radiator|devil-?loc|filterfreak|phase\s*mistress|tremolator|effect\s*rack|soundtoys)\b/i, brand: 'Soundtoys' },
  { rx: /\b(melodyne|celemony)\b/i, brand: 'Celemony' },
  { rx: /\b(addictive\s*drums|addictive\s*keys|xo|rc-?20|life|xln\s*audio)\b/i, brand: 'XLN Audio' },
  { rx: /\b(minimoog|polymax|opal|waterfall|la-?2a|1176|pultec|studer|capitol|lexicon|manley|distressor|universal\s*audio|uad)\b/i, brand: 'Universal Audio' },
  { rx: /\b(virtual\s*pianist|virtual\s*guitarist|virtual\s*bassist|virtual\s*drummer|beatmaker|symphonic\s*elements|usynth|finisher|ujam)\b/i, brand: 'UJAM' },
  { rx: /\b(oxford\s*inflator|oxford\s*eq|oxford\s*dynamics|envolution|transmod|claro|sonnox)\b/i, brand: 'Sonnox' },
  { rx: /\b(scaler\s*\d*|plugin\s*boutique)\b/i, brand: 'Plugin Boutique' },
  { rx: /\b(speldosa|crystalline|taip|spaced\s*out|smooth\s*operator|ihny-?2|ba-?1|transit|atoms|baby\s*audio)\b/i, brand: 'BABY Audio' },
  { rx: /\b(total\s*vi|total\s*studio|sampletank|syntronik|miroslav|amplitube|t-?racks|modo\s*bass|modo\s*drum|tonex|ik\s*multimedia)\b/i, brand: 'IK Multimedia' },
  { rx: /\b(drum\s*butter|db-?30|vibe\s*analog|thenatan)\b/i, brand: 'Thenatan' },
  { rx: /\b(pro-?q|pro-?l|pro-?c|pro-?r|pro-?mb|saturn|timeless|volcano|twin\s*3|fabfilter)\b/i, brand: 'FabFilter' },
  { rx: /\b(serum|ott|lfo\s*tool|cthulhu|xfer)\b/i, brand: 'Xfer Records' },
  { rx: /\b(kontakt|massive|absynth|maschine|reaktor|komplete|battery|guitar\s*rig|native\s*instruments)\b/i, brand: 'Native Instruments' },
  { rx: /\b(pigments|analog\s*lab|v\s*collection|fx\s*collection|arturia)\b/i, brand: 'Arturia' },
  { rx: /\b(oeksound|soothe\s*2?|spiff|bloom)\b/i, brand: 'oeksound' },
  { rx: /\b(spitfire\s*audio|albion|bbc\s*symphony|labs)\b/i, brand: 'Spitfire Audio' },
  { rx: /\b(eventide|spliteq|blackhole|h910|h3000|omnipressor|shimmerverb)\b/i, brand: 'Eventide' },
  { rx: /\b(kilohearts|phase\s*plant|multipass|snap\s*heap)\b/i, brand: 'Kilohearts' },
  { rx: /\b(u-he|diva|zebra|hive|repro|satin|tyrelln6)\b/i, brand: 'u-he' },
  { rx: /\b(cableguys|shaperbox|kickstart)\b/i, brand: 'Cableguys' },
  { rx: /\b(excite\s*audio|lifeline|vision\s*4x)\b/i, brand: 'Excite Audio' },
  { rx: /\b(sonible|pure:smooth|pure:comp|pure:eq|pure:limit|pure:reverb|smart:eq|smart:comp|smart:limit|smart:reverb)\b/i, brand: 'sonible' },
  { rx: /\b(uvi|falcon|key\s*suite|vintage\s*vault)\b/i, brand: 'UVI' },
  { rx: /\b(minimal\s*audio|current|rift|morph\s*eq)\b/i, brand: 'Minimal Audio' },
  { rx: /\b(goodhertz|vulf\s*compressor|canopener|midside)\b/i, brand: 'Goodhertz' },
  { rx: /\b(vital)\b/i, brand: 'Vital Audio' },
  { rx: /\b(surge\s*xt)\b/i, brand: 'Surge Synth Team' },
  { rx: /\b(ample\s*guitar|ample\s*bass)\b/i, brand: 'Ample Sound' },
  { rx: /\b(dexed)\b/i, brand: 'Digital Suburban' },
  { rx: /\b(helm)\b/i, brand: 'Matt Tytel' }
];

function mapDbCategoryToFrontend(row, isFreeDeal) {
  const raw = `${row.category || ''} ${row.sub || ''} ${row.title || ''}`.toLowerCase();

  if (isFreeDeal) {
    return {
      cat: 'free',
      sub: /\b(synth|synthesizer|kontakt|piano|pianist|guitar|guitarist|bassist|drum|drums|drummer|orchestral|sample|library|instrument|minimoog|speldosa|total\s*vi|vital|surge|dexed|helm|tyrelln6|bbc\s*symphony|labs)\b/.test(raw)
        ? 'Free Synths'
        : 'Free FX'
    };
  }

  if (row.cat && ['mixing', 'synth', 'fx', 'free'].includes(row.cat) && row.sub && row.sub !== '전체') {
    return { cat: row.cat, sub: row.sub };
  }

  if (/\b(melodyne|vocalsynth|alterboy|little\s*alterboy|pitch|vocal|autotune|auto-?tune|harmonizer|formant)\b/.test(raw)) {
    return { cat: 'fx', sub: 'Pitch/Vocal' };
  }
  if (/\b(drum|drums|drummer|percussion|beatmaker|drum\s*butter)\b/.test(raw)) {
    return { cat: 'synth', sub: 'Drum/Percussion' };
  }
  if (/\b(orchestral|cinematic|symphonic|cinedream|speldosa|strings|brass)\b/.test(raw)) {
    return { cat: 'synth', sub: 'Cinematic/Orchestral' };
  }
  if (/\b(kontakt|sample|library|piano|pianist|guitarist|bassist|total\s*vi|vibe)\b/.test(raw)) {
    return { cat: 'synth', sub: 'Sample Library' };
  }
  if (/\b(synth|synthesizer|minimoog|analog\s*machines|instrument|serum|pigments|massive|polymax)\b/.test(raw)) {
    return { cat: 'synth', sub: 'Analog/Synth' };
  }
  if (/\b(mastering|ozone|inflator|oxford\s*inflator|maximizer)\b/.test(raw)) {
    return { cat: 'mixing', sub: 'Mastering Chain' };
  }
  if (/\b(saturat|tape|decapitator|distort|warmth|tube|console|fusion)\b/.test(raw)) {
    return { cat: 'mixing', sub: 'Saturation/Tape' };
  }
  if (/\b(reverb|delay|echoboy|crystalline|echo|space)\b/.test(raw)) {
    return { cat: 'mixing', sub: 'Reverb/Delay' };
  }
  if (/\b(comp|compressor|limiter|dynamic|1176|la-?2a|distressor)\b/.test(raw)) {
    return { cat: 'mixing', sub: 'Compressor/Limiter' };
  }
  if (/\b(eq|equalizer|pro-?q|pultec)\b/.test(raw)) {
    return { cat: 'mixing', sub: 'EQ' };
  }
  if (/\b(scaler|analyzer|meter|utility|midi|chord)\b/.test(raw)) {
    return { cat: 'fx', sub: 'Utility/Analyzer' };
  }

  return { cat: 'fx', sub: 'Modulation' };
}
