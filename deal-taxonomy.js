/* ============================================================================
   PlugAzit deal taxonomy (shared by the site and the sync scripts)
   ----------------------------------------------------------------------------
   Loaded in the browser as a classic <script> (defines window.PlugAzitTaxonomy)
   and in Node through vm (scripts/lib/taxonomy.js). Keep it plain ES2017 with
   no imports or DOM access.

   Site categories (cat) and their sub-categories (sub):
     mixing  : EQ, Compressor/Limiter, Reverb/Delay, De-Esser/Dynamic,
               Saturation/Tape, Mastering Chain, Channel Strip/Console
     synth   : Analog/Synth, Sample Library, Cinematic/Orchestral,
               Drum/Percussion, Keys/Piano, Guitar/Bass
     fx      : Pitch/Vocal, Utility/Analyzer, Modulation, Amp Sim/Guitar FX
     samples : Sample Packs, Presets, Drum Kits / Loops, IR / Amp Profiles
     free    : Free Synths, Free FX, Free Mixing, Free Samples/Presets
   DB category (deals.category) stays one of the four stored values below.
   ============================================================================ */
(function (root) {
  'use strict';

  var DB_CATEGORIES = {
    mixing: 'Mixing & Mastering',
    synth: 'Synths & Instruments',
    fx: 'Effects & FX',
    samples: 'Sample Packs & Presets'
  };

  var SUB_CATEGORIES = {
    mixing: ['EQ', 'Compressor/Limiter', 'Reverb/Delay', 'De-Esser/Dynamic', 'Saturation/Tape', 'Mastering Chain', 'Channel Strip/Console'],
    synth: ['Analog/Synth', 'Sample Library', 'Cinematic/Orchestral', 'Drum/Percussion', 'Keys/Piano', 'Guitar/Bass'],
    fx: ['Pitch/Vocal', 'Utility/Analyzer', 'Modulation', 'Amp Sim/Guitar FX'],
    samples: ['Sample Packs', 'Presets', 'Drum Kits / Loops', 'IR / Amp Profiles'],
    free: ['Free Synths', 'Free FX', 'Free Mixing', 'Free Samples/Presets']
  };

  // Known products and brands first: they beat the generic keyword rules below.
  // Each rule: [regex tested on "title brand", cat, sub]
  var PRODUCT_RULES = [
    // samples / presets / IRs / amp profiles (not plugins)
    [/\b(nam\s+(?:profile|capture|model)s?|neural\s+amp\s+modeler\s+(?:profile|capture)s?|tone3000\s+(?:tone|profile)s?|impulse\s+responses?|cab(?:inet)?\s+irs?|\birs?\s+pack|tonex\s+(?:tone|capture)s?)\b/i, 'samples', 'IR / Amp Profiles'],
    // amp sims & guitar FX
    [/\b(neural\s*dsp|archetype|quad\s*cortex|guitar\s*rig|amplitube|tonex|bias\s*fx|helix\s*native|neural\s+amp\s+modeler|amp\s*sim(?:ulator)?|cab\s*sim|pedalboard|stompbox|bogren|ignite\s+amps|stl\s+tones|mesa\s*boogie|marshall|fender\s*'?\d|ampeg|darkglass|parallax|mantra)\b/i, 'fx', 'Amp Sim/Guitar FX'],
    // pitch / vocal
    [/\b(melodyne|auto-?tune|waves\s*tune|vocal\s*tune|topline\s+vocal|little\s*alterboy|alterboy|vocalsynth|harmony|harmonizer|formant|nectar|vocal\s*rider|clarity\s*vx|soothe\s*vox|cla\s*vocals|silk\s*vocal|bx_crispytuner|crispytuner|pitch\s*correct\w*)\b/i, 'fx', 'Pitch/Vocal'],
    // tape machines ("Ampex ATR-102 Mastering Tape Recorder" is a tape plugin, not a mastering chain)
    [/\b(ampex|atr-?102|tape\s+(?:recorder|machine)|studer\s*a\d+)\b/i, 'mixing', 'Saturation/Tape'],
    // mastering
    [/\b(ozone|mastering|maximi[sz]er|l[1-4]\s+ultramaximizer|pro-?l\s*2|inflator|oxford\s+inflator|elevate|limitless|tonal\s+balance|bx_masterdesk|master\s*desk|mastering\s+the\s+mix)\b/i, 'mixing', 'Mastering Chain'],
    // repair / utility / analysis / MIDI tools
    [/\b(rx\s*\d*|repair|de-?noise|de-?click|de-?reverb|dialogue|insight|span|analy[sz]er|meter|metering|loudness|lufs|tuner|scaler|chord|midi\s+(?:tool|generator)|melody\s+sauce|captain\s+chords|spectral\s+analy\w*|vision\s*4x|traktor|dj\s+software|sync\s*vx|metric\s*ab|vista)\b/i, 'fx', 'Utility/Analyzer'],
    // bundles that name instruments first ("Free Synths, Samples & Effects Bundle", "Keys and Synths Bundle")
    [/\b(?:synths?|instruments?)\b[^()]{0,40}\b(?:bundle|collection)\b/i, 'synth', 'Sample Library'],
    // multi-effect bundles named after tape/console words
    [/\b(mix\s*tape\s*(?:pro)?|effect\s*rack|fx\s*bundle|effects\s*bundle)\b/i, 'fx', 'Modulation'],
    // "Tube Compressor", "Vari-Mu Compressor": a compressor, even though "tube" also means saturation
    [/\b(?:tube|valve|vari-?mu|opto)\s+(?:compress\w*|limit\w*)/i, 'mixing', 'Compressor/Limiter'],
    // saturation / tape
    [/\b(saturat\w*|tape|decapitator|devil-?loc|radiator|distort\w*|warmth|tube|fuzz|overdrive|bit\s*crush\w*|rc-?20|retro\s*color|saturn|trash|heat|ampex|studer|j37|kramer|drum\s*butter|db-?30|bx_saturator|taupe|gainstation|clipper)\b/i, 'mixing', 'Saturation/Tape'],
    // reverb / delay
    [/\b(reverb|verb|delay|echo|echoboy|primal\s*tap|h-?delay|timeless|supermassive|vintage\s*verb|plate\s+reverb|valhalla\s+room|shimmer|space\s*echo|galaxy\s*tape|crystalline|neoverb|atlas\s+reverb|ocean\s+way|capitol\s+chambers|sound\s+city|superplate|little\s*plate|plate\s+reverb|hitsville\s+reverb|cinematic\s+rooms|seventh\s+heaven)\b/i, 'mixing', 'Reverb/Delay'],
    // de-esser / dynamic EQ / resonance
    [/\b(de-?ess\w*|dynamic\s*eq|soothe|pure:?smooth|resonance\s+suppress\w*|multiband|pro-?mb|pro-?ds|splitq|spliteq|f6\b|bx_dyneq|dyneq)\b/i, 'mixing', 'De-Esser/Dynamic'],
    // compressor / limiter / transient
    [/\b(compress\w*|limiter|1176|la-?2a|la-?3a|fairchild|distressor|cla-?76|cla-?2a|renaissance\s+(?:vox|comp)|vca|opto|glue|bus\s*comp|ssl\s+g-?master|pro-?c\s*\d?|transient|dynamics?|bern\s+unit|kotelnikov|dc1a|ott|opticom|xla-?3|sa-?1a|175b|grey\s*pro)\b/i, 'mixing', 'Compressor/Limiter'],
    // console / channel strip / preamp
    [/\b(channel\s*strip|console|preamp|ssl\s*(?:e|g|4000|9000)|neve\s*\d{3,4}|api\s*vision|cla\s*mixdown|bx_console|gold\s*\d|aquarius|1073|88rs|vision\s+channel)\b/i, 'mixing', 'Channel Strip/Console'],
    // EQ
    [/\b(eqs?\b|eq\d|equali[sz]er|sie-?q|pro-?q|pultec|curves\s*aq|nova\b|filter\s*bank|passive\s+eq|hg-?q|eq4)\b/i, 'mixing', 'EQ'],
    // modulation / creative FX
    [/\b(chorus|flanger|phaser|tremolo|modulat\w*|uber\s*mod|space\s*modulator|microshift|vibe\b|vibe\s+analog|wider|stereo\s*width|imager|filter|volcano|crystallizer|portal|glitch|stutter|multi-?fx|multi-?effect|effect\s*rack|kilohearts\s+essentials|creative\s+fx|lofi|lo-?fi)\b/i, 'fx', 'Modulation'],
    // instruments
    [/\b(drum\s*(?:kit\s+)?(?:plugin|instrument|sampler|machine)|mt\s+power\s*drum\s*kit|addictive\s*drums|superior\s*drummer|ezdrummer|steven\s+slate\s+drums|getgood\s+drums|ggd|battery|drum\s*butter|db-?30|percussion|beatmaker|drum\s*replac\w*|intrigger)\b/i, 'synth', 'Drum/Percussion'],
    [/\b(piano|keyscape|rhodes|wurli\w*|organ|b-?3|clavinet|addictive\s*keys|grand|upright|felt|keyboard\s+studio|electra\s*88|ravel)\b/i, 'synth', 'Keys/Piano'],
    [/\b(guitar\s+(?:instrument|library|vst)|ample\s+(?:guitar|bass)|bass\s+(?:instrument|library)|trilian|shreddage|electri\w+\s+(?:guitar|bass)|bassist|guitarist)\b/i, 'synth', 'Guitar/Bass'],
    [/\b(orchestra\w*|cinematic|symphon\w*|strings|brass|woodwinds|choir|labs|bbc\s+symphony|speldosa|hans\s+zimmer|albion|cinedream|scoring|epic\s+percussion)\b/i, 'synth', 'Cinematic/Orchestral'],
    [/\b(kontakt|sample\s*library|rompler|komplete|decent\s*sampler|pianobook|omnisphere|instrument\s+library|total\s*vi|xpand\s*!?\s*2|analog\s+lab|sampletank|uvi\s+workstation|falcon)\b/i, 'synth', 'Sample Library'],
    [/\b(synth\w*|minimoog|moog|pigments|serum|vital\b|massive|absynth|diva|repro|zebra|hive|tyrell\w*|surge(?:\s*xt)?|dexed|polymax|jupiter|juno|prophet|ob-?x\w*|wavetable|fm\s+synth|analog\s+machines|virtual\s+analog|mini\s*v|cs-?80|dx7|vocoder)\b/i, 'synth', 'Analog/Synth']
  ];

  // Product lines whose names say nothing on their own ("ASH 2", "SALT 2"), by brand.
  // Tested on the title only, before the generic rules. Source: each product's store page title.
  var BRAND_LINE_RULES = [
    {
      brand: /\bacustica\b/i,
      rules: [
        [/^ash\b/i, 'mixing', 'Mastering Chain'],                // ASH 2 - Advanced Mastering Clipper
        [/^(?:mystic|gold)\b/i, 'mixing', 'Channel Strip/Console'], // tube channel strip / British console strip
        [/^(?:sky|grey)\b/i, 'mixing', 'Compressor/Limiter'],     // SA-1A / VCA compressors
        [/^(?:salt|ruby|diamond)\b/i, 'mixing', 'EQ'],            // analog EQs / VT-5 tube EQ / Color EQ
        [/^(?:taupe|gainstation)\b/i, 'mixing', 'Saturation/Tape'], // tape / distortion
        [/^vega\b/i, 'synth', 'Drum/Percussion'],                 // drum replacement & layering
        [/^(?:squid|alice|thing)\b/i, 'synth', 'Analog/Synth'],   // hybrid / sample-based / polysynth
        [/^vista\b/i, 'fx', 'Utility/Analyzer']                   // analyzer
      ]
    },
    {
      // IK Multimedia product lines (official store names, checked 2026-12-12)
      brand: /\bik\s*multimedia\b|ikmultimedia\.com/i,
      rules: [
        [/^tonex\b.*\bcollections?\b/i, 'samples', 'IR / Amp Profiles'], // TONEX Signature Collections: tone-model packs
        [/^(?:tonex|amplitube)\b/i, 'fx', 'Amp Sim/Guitar FX'],
        [/^leslie\b/i, 'fx', 'Modulation'],                              // rotary speaker effects
        [/^(?:hammond|pianoverse)\b/i, 'synth', 'Keys/Piano'],
        [/^modo\s*drum\b/i, 'synth', 'Drum/Percussion'],
        [/^modo\b/i, 'synth', 'Guitar/Bass'],                             // MODO BASS, MODO MAX
        [/^sampletank\b/i, 'synth', 'Sample Library'],
        [/^sinphonica\b/i, 'synth', 'Cinematic/Orchestral'],
        [/^resing\b.*\bvoices?\b.*\bpack\b/i, 'samples', 'Presets'],     // voice models for ReSing
        [/^resing\b/i, 'fx', 'Pitch/Vocal'],
        [/^(?:t-?racks|lurssen)\b.*\btape\b|^tascam\b/i, 'mixing', 'Saturation/Tape'],
        [/^(?:t-?racks|lurssen)\b/i, 'mixing', 'Mastering Chain'],
        [/^sunset\s+sound\b/i, 'mixing', 'Reverb/Delay']
      ]
    }
  ];

  // Stores that sell in their own currency only. The DB keeps USD, converted at STORE_FX_TO_USD
  // (the same rates as scripts/lib/price-extract.js USD_RATE), so the store's own amount is exact:
  // 74.52 USD / 1.08 = 69 EUR.
  var STORE_CURRENCIES = [
    { host: 'acustica-audio.com', currency: 'EUR' }
  ];
  var STORE_FX_TO_USD = { EUR: 1.08, GBP: 1.27 };

  function storeCurrencyOf(url) {
    var host = '';
    try { host = new URL(String(url || '')).hostname.toLowerCase(); } catch (e) { return ''; }
    for (var i = 0; i < STORE_CURRENCIES.length; i++) {
      var h = STORE_CURRENCIES[i].host;
      if (host === h || host.slice(-(h.length + 1)) === '.' + h) return STORE_CURRENCIES[i].currency;
    }
    return '';
  }

  // USD as stored -> the amount the store shows, in its currency (null when unknown).
  function toStoreAmount(usd, currency) {
    var rate = STORE_FX_TO_USD[currency];
    var n = Number(usd);
    if (!rate || !isFinite(n)) return null;
    return Math.round((n / rate) * 100) / 100;
  }

  // D-day of a store's own end date: 0 = ends today, 1 = tomorrow, ... in the visitor's calendar.
  // Store end dates ("until Dec 10") are saved as the end of that day in the last time zone
  // (Dec 11 11:59:59 UTC; scripts/lib/price-extract.js parseStoreEndDate) so a deal is never dropped
  // while the store still shows it. Returns null for other end dates (e.g. the sync's 14-day default).
  function storeEndDDay(expRaw, nowMs) {
    var expMs = new Date(expRaw).getTime();
    if (!expRaw || isNaN(expMs)) return null;
    var exp = new Date(expMs);
    if (!(exp.getUTCHours() === 11 && exp.getUTCMinutes() === 59 && exp.getUTCSeconds() === 59)) return null;
    var DAY = 24 * 60 * 60 * 1000;
    var storeDay = Date.UTC(exp.getUTCFullYear(), exp.getUTCMonth(), exp.getUTCDate()) - DAY;
    var now = new Date(nowMs == null ? Date.now() : nowMs);
    var today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.max(0, Math.round((storeDay - today) / DAY));
  }

  // ---------------------------------------------------------------------------
  // Product images
  // ---------------------------------------------------------------------------
  // A product image must show the product. Video thumbnails (a store's og:image can be its YouTube
  // demo: https://i.ytimg.com/vi/<id>/hqdefault.jpg) and a site's generic share banner or logo
  // ("Soundtoys_PREVIEW-IMAGE.png", "/assets/logo-<hash>.png", "og-logo-ham.jpg") are not, so they
  // are never stored or shown; the card falls back to its placeholder instead. Language-switch flags
  // ("flag_en.png", picked up from the MT Power Drum Kit page), icons, sprites and payment marks too.
  var VIDEO_IMAGE_HOST_RX = /(^|\.)(ytimg\.com|youtube\.com|youtube-nocookie\.com|youtu\.be|ggpht\.com|vimeocdn\.com|vimeo\.com)$/i;
  var GENERIC_IMAGE_FILE_RX = /(preview[-_]?image|homepage[-_]?hero|og[-_]?(?:logo|default)|default[-_]?(?:og|share|social)|share[-_]?image|social[-_]?share|site[-_]?(?:image|preview)|placeholder|no[-_]?image|(?:^|[-_.])logo(?:[-_.]|$)|favicon|apple-touch-icon|(?:^|[-_.])(?:flags?|icons?|sprites?|lang|language)(?:[-_.]|$)|^flag[-_]|(?:^|[-_.])(?:paypal|visa|mastercard|amex|apple-pay)(?:[-_.]|$))/i;

  // "&amp;" left over from HTML attributes breaks Shopify image parameters.
  function cleanImageUrl(url) {
    return String(url == null ? '' : url).trim().replace(/&amp;/gi, '&');
  }

  // Returns a reason ('video-thumbnail' | 'generic-banner' | 'invalid') or '' when the image is usable.
  function untrustedImageReason(url) {
    var u;
    try { u = new URL(cleanImageUrl(url)); } catch (e) { return 'invalid'; }
    if (!/^https?:$/.test(u.protocol)) return 'invalid';
    if (VIDEO_IMAGE_HOST_RX.test(u.hostname)) return 'video-thumbnail';
    if (/\/vi(?:_webp)?\/[A-Za-z0-9_-]{11}\/(?:hq|mq|sd|maxres)?default\b/i.test(u.pathname)) return 'video-thumbnail';
    var file = decodeURIComponent(u.pathname.split('/').pop() || '');
    if (GENERIC_IMAGE_FILE_RX.test(file)) return 'generic-banner';
    return '';
  }

  function isTrustedProductImage(url) {
    return !!url && untrustedImageReason(url) === '';
  }

  // First usable image of a page: og:image, then twitter:image, then others (Soundtoys pages give a
  // generic og:image but a product-specific twitter:image).
  function pickProductImage(candidates) {
    var list = Array.isArray(candidates) ? candidates : [];
    for (var i = 0; i < list.length; i++) {
      if (isTrustedProductImage(list[i])) return cleanImageUrl(list[i]).replace(/^http:\/\//i, 'https://');
    }
    return null;
  }

  // ---------------------------------------------------------------------------
  // Film score / cinematic (Film Score, Cinematic, Trailer, Underscore)
  // ---------------------------------------------------------------------------
  // Makers whose catalogue is (almost) all orchestral / cinematic libraries. Their instruments go to
  // synth / 'Cinematic/Orchestral' even when the product name says nothing ("AEON", "GRAVITY", "Eternity"),
  // unless the name says it is an effect plugin (Heavyocity PUNISH, "Creative FX Bundle").
  var FILM_LIBRARY_BRAND_RX = /\b(spitfire(?:\s+audio)?|heavyocity|8dio|orchestral\s+tools|cinesamples|projectsam|sonokinetic|strezov(?:\s+sampling)?|soundiron|sonuscore|soniccouture|audiobro|sample\s+logic|impact\s+soundworks|evolution\s+series|sonixinema|audio\s+imperia|vienna\s+symphonic\s+library|vsl|eastwest|cinematique\s+instruments)\b/i;
  var FILM_WORD_RX = /\b(cinematic|cinema|film\s*scor\w*|scoring|trailer|underscore|orchestra\w*|symphon\w*|epic|choir|choral)\b/i;
  var FILM_STORE_TAG_RX = /\btag:(?:cinematic|genre-cinematic|genre-orchestral|orchestral|trailer)\b/i;
  var FILM_FX_RX = /\b(punish|fx\s+(?:bundle|collection)|creative\s+fx|microfx|effects?\s+(?:plugin|bundle|suite)|reverb|delay|compressor|saturat\w*|eq)\b/i;

  // Detail tag shown next to the sub-category: instruments, then sample packs, then presets.
  var FILM_INSTRUMENT_TAGS = [
    [/\b(choir|choral|voices?|vocal\w*|soprano|alto|tenor|chant\w*)\b/i, 'Choir/Vocal'],
    [/\b(strings?|violins?|violas?|cellos?|contrabass\w*|double\s+bass|spiccato|pizzicato)\b/i, 'Strings'],
    [/\b(brass|horns?|trumpets?|trombones?|tubas?|cimbasso)\b/i, 'Brass'],
    [/\b(woodwinds?|flutes?|clarinets?|oboes?|bassoons?|piccolo|whistles?)\b/i, 'Woodwinds'],
    [/\b(percussion|drums?|taiko|timpani|metals|woods|hits?|damage|toms?)\b/i, 'Cinematic Percussion'],
    [/\b(synth\w*|hybrid|pads?|pulses?|textures?|ambient|atmos\w*|drones?|soundscapes?|evolve|aeon|mosaic|sound\s+design|modular|leads?|plucks?)\b/i, 'Cinematic Synth/Hybrid'],
    [/\b(guitars?|bass|basses|banjo|mandolin|ukulele|bouzouki)\b/i, 'Guitar/Bass'],
    [/\b(pianos?|keys|celesta|harps?|mallets?|marimba|vibraphone|glockenspiel|music\s+box|bells?)\b/i, 'Keys/Harp/Mallets'],
    [/\b(orchestra\w*|symphon\w*|ensembles?|ark|scoring)\b/i, 'Orchestra']
  ];
  var FILM_SAMPLE_TAGS = [
    [/\b(risers?|impacts?|hits?|braams?|whooshe?s?|swells?|stingers?|booms?|transitions?)\b/i, 'Risers & Impacts'],
    [/\b(foley|ambien\w*|atmospheres?|field\s+recordings?|room\s+tones?|backgrounds?|nature|environments?)\b/i, 'Foley & Ambience'],
    [/\b(loops?|construction\s+kits?|grooves?|rhythms?|stems?)\b/i, 'Cinematic Loops'],
    [/\b(one[-\s]?shots?|sfx|sound\s+effects?)\b/i, 'One-shots/SFX']
  ];
  var FILM_PRESET_TAGS = [
    [/\b(ambient|atmos\w*|drones?|soundscapes?|pads?)\b/i, 'Ambient Presets'],
    [/[\s\S]*/, 'Film/Trailer Presets']
  ];

  function firstTag(rules, text) {
    for (var i = 0; i < rules.length; i++) if (rules[i][0].test(text)) return rules[i][1];
    return '';
  }

  // isFilm: a film-score product; byBrand: made by a film-library maker.
  function filmProfile(head, brand, summary) {
    var byBrand = FILM_LIBRARY_BRAND_RX.test(brand) || FILM_LIBRARY_BRAND_RX.test(head);
    var byWords = FILM_WORD_RX.test(head) || FILM_STORE_TAG_RX.test(summary);
    // The store itself files it as cinematic/orchestral (tag:cinematic from a Shopify source).
    var byStoreTag = FILM_STORE_TAG_RX.test(summary);
    return { isFilm: byBrand || byWords, byBrand: byBrand, byStoreTag: byStoreTag };
  }

  var SAMPLE_PACK_RX = /\b(sample\s*packs?|preset\s*(?:pack|bank)s?|presets?\s+for|serum\s+presets?|vital\s+presets?|sound\s*banks?|soundsets?|construction\s*kits?|loop\s*packs?|loops?\b|one[-\s]?shots?|drum\s*kits?|midi\s*packs?|wav\s+samples|stems?\s+pack|vocal\s+(?:pack|chops|samples)|foley\s+pack|foley\s+library|sound\s+effects?\s+(?:library|pack|collection)|sfx\s+(?:library|pack|collection)|risers?\s+(?:&|and)\s+impacts?|trailer\s+(?:sfx|hits|toolkit)|cymatics|loopmasters|loopcloud|producer\s*loops|prime\s*loops|sample\s*magic|black\s*octopus|ghosthack|unison\s+(?:pack|drum)|splice\s+pack|(?:maschine|massive\s*x|leap|battery|komplete)\s+expansions?|ezx|sdx|ekx|ebx)\b/i;
  // Instrument plugins whose names say "drum kit" (MT Power Drum Kit is a free drum sampler plugin, not a sample pack).
  var PLUGIN_SIGNAL_RX = /\b(plug-?in|vst3?|aax|\bau\b|clap|standalone|synth(?:esizer)?\s+plugin|effect\s+plugin|instrument\s+plugin|mt\s+power\s*drum\s*kit)\b/i;

  function norm(s) {
    return String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  }

  function sampleSub(text) {
    if (/\b(nam|neural\s+amp\s+modeler|tone3000|impulse\s+responses?|cab(?:inet)?\s+irs?|\birs?\b|tonex\s+(?:tone|capture)s?|amp\s+(?:profile|capture)s?)\b/i.test(text)) return 'IR / Amp Profiles';
    // NI expansions: Massive X ones are synth presets, Leap ones loop kits, Maschine ones kits + samples.
    if (/\bmassive\s*x\s+expansions?\b/i.test(text)) return 'Presets';
    if (/\bleap\s+expansions?\b/i.test(text)) return 'Drum Kits / Loops';
    if (/\bmaschine\s+expansions?\b/i.test(text)) return 'Sample Packs';
    // Toontrack expansions: SDX / EZX are drum kits (Superior Drummer, EZdrummer); EKX / EBX are
    // keys and bass libraries (EZkeys, EZbass).
    if (/\b(?:sdx|ezx)\b/i.test(text)) return 'Drum Kits / Loops';
    if (/\b(?:ekx|ebx)\b/i.test(text)) return 'Sample Packs';
    if (/\b(preset|presets|serum|vital|wavetables?|sound\s*banks?|soundsets?|patch(?:es)?)\b/i.test(text)) return 'Presets';
    if (/\b(drum\s*kits?|loops?|loop\s*packs?|one[-\s]?shots?|808s?|percussion|breaks?|midi\s*packs?)\b/i.test(text)) return 'Drum Kits / Loops';
    return 'Sample Packs';
  }

  function dbCategoryToCat(dbCategory) {
    var c = norm(dbCategory).toLowerCase();
    if (/sample|preset/.test(c)) return 'samples';
    if (/synth|instrument/.test(c)) return 'synth';
    if (/mix|master/.test(c)) return 'mixing';
    if (/effect|fx/.test(c)) return 'fx';
    return '';
  }

  function freeSubFor(cat, sub) {
    if (cat === 'synth') return 'Free Synths';
    if (cat === 'samples') return 'Free Samples/Presets';
    if (cat === 'mixing') return 'Free Mixing';
    if (sub === 'Utility/Analyzer') return 'Free Mixing';
    return 'Free FX';
  }

  /**
   * Classify a deal.
   * input: { title, brand, category (DB), summary (tags/description), url, isFree }
   * returns { cat, sub, dbCategory, paidCat, paidSub }
   *   cat/sub     : where the site lists it ('free' for free items)
   *   paidCat/Sub : the product's own category, also for free items
   *   dbCategory  : value for deals.category
   */
  function classifyDeal(input) {
    var o = input || {};
    var title = norm(o.title);
    var brand = norm(o.brand);
    var summary = norm(o.summary);
    var url = norm(o.url);
    var head = (title + ' ' + brand).toLowerCase();
    var all = (head + ' ' + summary + ' ' + url).toLowerCase();

    var cat = '';
    var sub = '';

    // Sample packs, presets and IR/profile packs are content, not plugins.
    var looksLikeContent = SAMPLE_PACK_RX.test(head) || /\/(sample-packs?|samples|presets?|loops?)\//i.test(url)
      || /\b(nam\s+(?:profile|capture)s?|impulse\s+responses?|tonex\s+(?:tone|capture)s?)\b/i.test(head);
    var looksLikePlugin = PLUGIN_SIGNAL_RX.test(head);
    if (looksLikeContent && !looksLikePlugin) {
      cat = 'samples';
      sub = sampleSub(head + ' ' + summary);
    }

    // Store hints: Plugin Boutique URLs carry the store's own section, Shopify tags a category.
    var hint = '';
    // Only the store's own category tags count ("category plugins:Instruments"), not prose that mentions instruments.
    if (/\/1-instruments\//i.test(url) || /\bcategory(?:\s+plugins)?:\s*(?:instruments?|virtual\s+instruments?|synths?)\b/i.test(summary)) hint = 'instrument';
    if (/\/2-effects\//i.test(url) || /\/(?:3-studio-tools|effects?)\//i.test(url)) hint = 'effect';
    var allowed = function (ruleCat) {
      if (hint === 'effect') return ruleCat !== 'synth';
      if (hint === 'instrument') return ruleCat === 'synth' || ruleCat === 'samples';
      return true;
    };

    // Film-library makers: instruments are 'Cinematic/Orchestral' unless the name says effect plugin.
    // Their descriptions are ad copy ("dynamic", "tape"), so the generic keyword rules would misfile
    // them (Heavyocity "Ethnic Drum Ensembles" is not a compressor).
    var film = filmProfile(head, brand, summary);
    if (!cat && (film.byBrand || film.byStoreTag) && hint !== 'effect' && !FILM_FX_RX.test(title)) {
      cat = 'synth';
      sub = 'Cinematic/Orchestral';
    }

    if (!cat) {
      for (var b = 0; b < BRAND_LINE_RULES.length && !cat; b++) {
        if (!BRAND_LINE_RULES[b].brand.test(brand + ' ' + url)) continue;
        var lines = BRAND_LINE_RULES[b].rules;
        for (var k = 0; k < lines.length; k++) {
          if (lines[k][0].test(title)) { cat = lines[k][1]; sub = lines[k][2]; break; }
        }
      }
    }
    if (!cat) {
      for (var i = 0; i < PRODUCT_RULES.length; i++) {
        var r = PRODUCT_RULES[i];
        if (allowed(r[1]) && r[0].test(head)) { cat = r[1]; sub = r[2]; break; }
      }
    }
    if (!cat) {
      for (var j = 0; j < PRODUCT_RULES.length; j++) {
        var r2 = PRODUCT_RULES[j];
        if (r2[1] === 'samples' || !allowed(r2[1])) continue;
        if (r2[0].test(all)) { cat = r2[1]; sub = r2[2]; break; }
      }
    }
    if (!cat && hint === 'instrument') { cat = 'synth'; sub = 'Analog/Synth'; }
    if (!cat) {
      // Fall back to the stored DB category, then to a neutral default.
      var fromDb = dbCategoryToCat(o.category);
      if (hint === 'effect' && fromDb === 'synth') fromDb = 'fx';
      if (fromDb === 'samples') { cat = 'samples'; sub = sampleSub(all); }
      else if (fromDb === 'synth') { cat = 'synth'; sub = 'Analog/Synth'; }
      else if (fromDb === 'mixing') { cat = 'mixing'; sub = 'EQ'; }
      else { cat = 'fx'; sub = 'Modulation'; }
    }

    // Detail tag for film-score products (card: "# Cinematic/Orchestral · Strings").
    var tag = '';
    // Evidence: the product name, then the store's own tags ("tag:strings"); never ad copy. No evidence, no tag.
    var storeTags = (summary.match(/\btag:[^\s]+/gi) || []).join(' ').replace(/tag:/gi, '').replace(/-/g, ' ');
    var tagText = title + ' ' + storeTags;
    if (cat === 'synth' && sub === 'Cinematic/Orchestral') {
      tag = firstTag(FILM_INSTRUMENT_TAGS, title) || firstTag(FILM_INSTRUMENT_TAGS, storeTags);
    } else if (cat === 'samples' && sub !== 'IR / Amp Profiles' && film.isFilm) {
      tag = sub === 'Presets' ? firstTag(FILM_PRESET_TAGS, tagText) : (firstTag(FILM_SAMPLE_TAGS, tagText) || 'Cinematic Samples');
    } else if (cat === 'samples' && sub !== 'IR / Amp Profiles' && /\b(risers?|impacts?|braams?|foley|trailer)\b/i.test(title)) {
      tag = firstTag(FILM_SAMPLE_TAGS, title);
    }

    var result = {
      cat: cat,
      sub: sub,
      paidCat: cat,
      paidSub: sub,
      tag: tag,
      film: !!(film.isFilm || tag),
      dbCategory: DB_CATEGORIES[cat] || DB_CATEGORIES.fx
    };
    if (o.isFree) {
      result.cat = 'free';
      result.sub = freeSubFor(cat, sub);
    }
    return result;
  }

  var api = {
    DB_CATEGORIES: DB_CATEGORIES,
    SUB_CATEGORIES: SUB_CATEGORIES,
    classifyDeal: classifyDeal,
    dbCategoryToCat: dbCategoryToCat,
    STORE_FX_TO_USD: STORE_FX_TO_USD,
    storeCurrencyOf: storeCurrencyOf,
    toStoreAmount: toStoreAmount,
    storeEndDDay: storeEndDDay,
    untrustedImageReason: untrustedImageReason,
    isTrustedProductImage: isTrustedProductImage,
    pickProductImage: pickProductImage,
    cleanImageUrl: cleanImageUrl,
    FILM_TAGS: {
      instruments: FILM_INSTRUMENT_TAGS.map(function (r) { return r[1]; }),
      samples: FILM_SAMPLE_TAGS.map(function (r) { return r[1]; }).concat(['Cinematic Samples']),
      presets: FILM_PRESET_TAGS.map(function (r) { return r[1]; })
    }
  };
  root.PlugAzitTaxonomy = api;
})(typeof window !== 'undefined' ? window : globalThis);
