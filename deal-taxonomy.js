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
    [/\b(neural\s*dsp|archetype|quad\s*cortex|guitar\s*rig|amplitube|tonex|bias\s*fx|helix\s*native|neural\s+amp\s+modeler|amp\s*sim(?:ulator)?|cab\s*sim|pedalboard|stompbox|bogren|ignite\s+amps|stl\s+tones|mesa\s*boogie|marshall|fender\s*'?\d|ampeg|darkglass|parallax|mantra|reverb\s+amplifier|dream\s*'?\s*65|(?:lion|ruby|woodrow|enigmatic|knuckles)\s*['\u2019]?\s*\d{2}|super\s+lead\s+amp|overdrive\s+special\s+amp|(?:guitar|bass)\s+amp(?:lifier)?s?)\b/i, 'fx', 'Amp Sim/Guitar FX'],
    // (UAD Lion '68, Ruby '63, Woodrow '55, Enigmatic '82, Knuckles '92: UAD guitar amp emulations, 2026-12-27)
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
    // "Tube Channel Strip": a channel strip, even though "tube" also means saturation
    [/\bchannel\s*strips?\b/i, 'mixing', 'Channel Strip/Console'],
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
      // Brainworx "bx_" names: the underscore hides the keyword from \b rules ("bx_opto" is a compressor,
      // not an EQ). Source: each product's Plugin Alliance page (checked 2026-12-22).
      brand: /\bbrainworx\b|plugin-alliance\.com\/products\/bx_/i,
      rules: [
        [/^bx_(?:opto|townhouse)\b/i, 'mixing', 'Compressor/Limiter'],     // optical compressor / buss compressor
        [/^bx_(?:limiter|xl)\b/i, 'mixing', 'Compressor/Limiter'],         // limiter / M/S mastering limiter
        [/^bx_(?:digital|hybrid|2098|paneq|cleansweep)\b/i, 'mixing', 'EQ'], // EQs and the HP/LP filter
        [/^bx_clipper\b/i, 'mixing', 'Saturation/Tape'],                   // clippers sit with saturation (rule above)
        [/^bx_shredspread\b/i, 'mixing', 'Mastering Chain'],               // stereo width tool, next to Wider / MSED
        [/^bx_meter\b/i, 'fx', 'Utility/Analyzer'],
        [/^bx_rooms\b/i, 'mixing', 'Reverb/Delay'],                        // room reverb
        [/^bx_(?:megasingle|megadual|rockrack|bassdude|ampeg|amp|tuner)\b/i, 'fx', 'Amp Sim/Guitar FX'], // amp & cab sims
        [/^bx_(?:subsynth|subfilter)\b/i, 'fx', 'Modulation'],             // subharmonic synth / filter effects
        [/^bx_oberhausen\b/i, 'synth', 'Analog/Synth']                     // polysynth
      ]
    },
    {
      // Native Instruments products whose names carry no category word (official product pages, 2026-12-22)
      brand: /\bnative\s*instruments\b|native-instruments\.com/i,
      rules: [
        [/^(?:claire|noire|una\s+corda)\b/i, 'synth', 'Keys/Piano'],      // Fazioli F308 / felt / one-string pianos
        [/^alicia'?s\s+electric\s+keys\b/i, 'synth', 'Keys/Piano'],
        [/^molekular\b/i, 'fx', 'Modulation'],                              // modular multi-effect
        [/^community\s+drive\b/i, 'samples', 'Sample Packs']               // "Free Multi-Genre Sound Pack"
      ]
    },
    {
      brand: /\bheavyocity\b/i,
      rules: [
        [/^microfx\b/i, 'fx', 'Modulation']                                 // creative effects collection
      ]
    },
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

  // ---------------------------------------------------------------------------
  // Catalog tree (store floors): floor > aisle > shelf
  // ---------------------------------------------------------------------------
  // What the site's category bars show. classifyDeal() above still decides the DB category and the
  // older cat/sub pair (sync scripts, social posts and tests use those); placeDeal() puts a deal on
  // one shelf of this tree, like a department store: floor (가상악기) > aisle (건반) > shelf (오르간).
  // Free items sit on the same shelves as paid ones; "free only" is a filter, not a floor.
  // An aisle with no shelves is its own shelf. Labels: ko / en / ja / zh (Traditional).
  function L(ko, en, ja, zh) { return { ko: ko, en: en, ja: ja, zh: zh }; }
  function node(id, label, children) { return { id: id, label: label, children: children || [] }; }

  // Kept short on purpose (owner review 2026-12-21: "simpler and more intuitive"): five floors with
  // short names; a third level only where shoppers really choose by it (orchestra sections, piano vs organ).
  var CATALOG_TREE = [
    node('instruments', L('가상악기', 'Instruments', '音源', '虛擬樂器'), [
      node('orchestra', L('오케스트라', 'Orchestra', 'オーケストラ', '管弦樂'), [
        node('full', L('앙상블', 'Ensemble', 'アンサンブル', '合奏'), []),
        node('strings', L('현악', 'Strings', '弦楽器', '弦樂'), []),
        node('brass', L('금관', 'Brass', '金管', '銅管'), []),
        node('woodwinds', L('목관', 'Woodwinds', '木管', '木管'), []),
        node('percussion', L('타악기', 'Percussion', '打楽器', '打擊樂'), []),
        node('choir', L('합창', 'Choir', '合唱', '合唱'), [])
      ]),
      node('keys', L('건반', 'Keys', '鍵盤', '鍵盤'), [
        node('piano', L('피아노', 'Piano', 'ピアノ', '鋼琴'), []),
        node('epiano', L('일렉 피아노', 'Electric Piano', 'エレピ', '電鋼琴'), []),
        node('organ', L('오르간', 'Organ', 'オルガン', '風琴'), []),
        node('other-keys', L('기타 건반', 'Other Keys', 'その他', '其他鍵盤'), [])
      ]),
      node('synth', L('신스', 'Synths', 'シンセ', '合成器'), []),
      node('drums', L('드럼', 'Drums', 'ドラム', '鼓組'), []),
      node('guitar', L('기타·베이스', 'Guitar & Bass', 'ギター/ベース', '吉他/貝斯'), []),
      node('cinematic', L('시네마틱', 'Cinematic', 'シネマティック', '電影配樂'), []),
      node('world', L('월드·보컬', 'World & Vocal', 'ワールド/ボーカル', '世界/人聲'), []),
      node('workstation', L('샘플러', 'Samplers', 'サンプラー', '取樣器'), [])
    ]),
    node('mixing', L('믹싱', 'Mixing', 'ミックス', '混音'), [
      node('eq', L('EQ', 'EQ', 'EQ', 'EQ'), []),
      node('dynamics', L('컴프·리미터', 'Comp & Limiter', 'コンプ/リミッター', '壓縮/限幅'), []),
      node('channel', L('채널스트립', 'Channel Strip', 'チャンネルストリップ', '通道條'), []),
      node('saturation', L('새츄레이션', 'Saturation', 'サチュレーション', '飽和'), []),
      node('mastering', L('마스터링', 'Mastering', 'マスタリング', '母帶'), []),
      node('utility', L('분석·유틸', 'Meters & Tools', 'メーター/ツール', '分析/工具'), [])
    ]),
    node('fx', L('이펙터', 'Effects', 'エフェクト', '效果器'), [
      node('reverb', L('리버브', 'Reverb', 'リバーブ', '殘響'), []),
      node('delay', L('딜레이', 'Delay', 'ディレイ', '延遲'), []),
      node('modulation', L('모듈레이션', 'Modulation', 'モジュレーション', '調變'), []),
      node('creative', L('크리에이티브', 'Creative', 'クリエイティブ', '創意效果'), []),
      node('vocal', L('보컬', 'Vocal', 'ボーカル', '人聲'), []),
      node('amp', L('기타 앰프', 'Guitar Amps', 'ギターアンプ', '吉他音箱'), [])
    ]),
    node('content', L('샘플·프리셋', 'Samples & Presets', 'サンプル/プリセット', '取樣/預設'), [
      node('drum-exp', L('드럼', 'Drums', 'ドラム', '鼓組'), []),
      node('keys-exp', L('건반·베이스', 'Keys & Bass', '鍵盤/ベース', '鍵盤/貝斯'), []),
      node('synth-presets', L('신스 프리셋', 'Synth Presets', 'シンセプリセット', '合成器預設'), []),
      node('loops', L('루프', 'Loops', 'ループ', '循環'), []),
      node('ir', L('IR·앰프', 'IR & Amp', 'IR/アンプ', 'IR/音箱'), [])
    ]),
    node('bundles', L('번들', 'Bundles', 'バンドル', '套裝'), [])
  ];

  // The placement rules below are finer than the tree (they tell a pipe organ from a B3, a reverb from
  // a delay); SIMPLE_SHELF folds their result onto the tree above. Keys: 'floor/aisle/shelf' or 'floor/aisle'.
  var SIMPLE_SHELF = {
    'instruments/keys/organ-tonewheel': 'instruments/keys/organ',
    'instruments/keys/organ-pipe': 'instruments/keys/organ',
    'instruments/keys/organ-combo': 'instruments/keys/organ',
    'instruments/synth': 'instruments/synth',
    'instruments/drums': 'instruments/drums',
    'instruments/guitar': 'instruments/guitar',
    'instruments/vocal-world': 'instruments/world',
    'mixing/eq': 'mixing/eq',
    'mixing/dynamics': 'mixing/dynamics',
    'mixing/mastering': 'mixing/mastering',
    'fx/space/reverb': 'fx/reverb',
    'fx/space/delay': 'fx/delay',
    'fx/modulation': 'fx/modulation',
    'fx/creative': 'fx/creative',
    'fx/vocal': 'fx/vocal',
    'utility': 'mixing/utility'
  };

  function simplifyPlace(p) {
    var full = p.filter(Boolean).join('/');
    var two = p.slice(0, 2).filter(Boolean).join('/');
    var mapped = SIMPLE_SHELF[full] || SIMPLE_SHELF[two] || SIMPLE_SHELF[p[0]] || full;
    var parts = mapped.split('/');
    return [parts[0], parts[1] || '', parts[2] || ''];
  }

  // Shelf rules for one aisle: [regex on "title brand", shelf id]; the first match wins, else the default.
  function pick(text, rules, fallback) {
    for (var i = 0; i < rules.length; i++) if (rules[i][0].test(text)) return rules[i][1];
    return fallback;
  }

  // Effect and instrument bundles: a bundle of effects is its own floor (a shop's bundle corner);
  // a bundle of one kind of instrument ("Epic Symphony Bundle") stays on that instrument's shelf.
  var BUNDLE_RX = /\b(\w*bundle|pick\s*\d+x?|greatest\s+hits|soundtoys\s*\d+|komplete\s+start)\b/i;

  // Instrument rules that win over the older sub-category (it filed BFD 3.5 and Yangqin under synths).
  var INSTRUMENT_RULES = [
    [/\b(expansions?)\b/i, 'content', 'synth-presets', ''],
    [/\b(edm|8dm)\b/i, 'instruments', 'synth', ''],                       // 8Dio EDM synth/kit instruments
    [/\b(8dioboe|oboes?|clarinets?|bassoons?|flutes?)\b/i, 'instruments', 'orchestra', 'woodwinds'],
    [/\b(aluphone|marimba|vibraphone|xylophone)\b/i, 'instruments', 'orchestra', 'percussion'],
    [/\b(session\s+horns)\b/i, 'instruments', 'orchestra', 'brass'],
    [/\b(kora|yangqin|cimbalom|dulcimer|santoor|ondes|erhu|koto|sitar|duduks?|didgeridoo|berimbau|shakuhachi|guzheng|oud|bouzouki|fables|lores|folk|ethnic\s+(?:instruments?|strings|winds))\b/i, 'instruments', 'vocal-world', 'world'],
    [/\b(ondioline|clavinet|clav\b|harpsichord|celesta|mellotron|theremin)\b/i, 'instruments', 'keys', 'other-keys'],
    [/\b(ethnic\s+drum|batucada|taiko|djembe|tabla|world\s+percussion)\b/i, 'instruments', 'drums', 'world'],
    [/\b(dm-?\d{2,3}|drum\s*machine|beat\s*machine|beatmaker|dandy|808|909|electronic\s+drums?)\b/i, 'instruments', 'drums', 'electronic'],
    [/\b(bfd\b|superior\s*drummer|ezdrummer|ssd\s*\d|steven\s+slate\s+drums|addictive\s*drums|mt\s+power\s*drum|modo\s*drum|getgood|drummer)\b/i, 'instruments', 'drums', 'acoustic'],
    [/\b(action\s+suite|ethereal\s+earth)\b/i, 'instruments', 'cinematic', ''],
    [/\b(string\s+quartet|quartet|violins?|cellos?|violas?)\b/i, 'instruments', 'orchestra', 'strings']
  ];

  function organShelf(text) {
    if (/\b(pipe|church|cathedral|baroque)\b/i.test(text)) return 'organ-pipe';
    if (/\b(combo|vox\s*continental|farfisa|compact)\b/i.test(text)) return 'organ-combo';
    return 'organ-tonewheel';
  }

  function keysShelf(text) {
    if (/\b(organ|b-?3|hammond|tonewheel)\b/i.test(text)) return organShelf(text);
    if (/\b(rhodes|wurli\w*|electra|e-?piano|electric\s+(?:piano|keys)|suitcase|stage\s+piano|vintage\s+keyboard|dx\s*e?p)\b/i.test(text)) return 'epiano';
    if (/\b(clav\w*|harpsichord|celesta|mellotron|ondioline)\b/i.test(text)) return 'other-keys';
    return 'piano';
  }

  function placeFilm(title, head, tag) {
    if (tag === 'Strings') return ['instruments', 'orchestra', 'strings'];
    if (tag === 'Brass') return ['instruments', 'orchestra', 'brass'];
    if (tag === 'Woodwinds') return ['instruments', 'orchestra', 'woodwinds'];
    if (tag === 'Choir/Vocal') return /\b(choir|choral|chant)\b/i.test(head) ? ['instruments', 'orchestra', 'choir'] : ['instruments', 'vocal-world', 'vocal'];
    if (tag === 'Cinematic Percussion' || /\b(chimes|bells|timpani|mallets?|glockenspiel)\b/i.test(title)) {
      if (/\b(orchestra\w*|berlin|lineage|timpani|symphon\w*|chimes|bells|mallets?|glockenspiel)\b/i.test(title)) return ['instruments', 'orchestra', 'percussion'];
      if (/\b(ethnic|world|batucada|taiko)\b/i.test(title)) return ['instruments', 'drums', 'world'];
      return ['instruments', 'drums', 'cinematic'];
    }
    if (tag === 'Keys/Harp/Mallets') return ['instruments', 'keys', keysShelf(head)];
    if (tag === 'Guitar/Bass') return ['instruments', 'guitar', guitarShelf(head)];
    if (/\b(organ|b-?3|hammond|pianos?|rhodes|wurli\w*|harpsichord|clavinet)\b/i.test(title)) return ['instruments', 'keys', keysShelf(head)];
    if (tag === 'Orchestra') return ['instruments', 'orchestra', 'full'];
    return ['instruments', 'cinematic', ''];
  }

  function guitarShelf(text) {
    if (/\b(bass|bassist)\b/i.test(text)) return 'bass';
    if (/\b(electric|electri\w*|shred\w*|strat\w*|les\s+paul|metal|rock)\b/i.test(text)) return 'electric';
    return 'acoustic';
  }

  function placeFromSub(cat, sub, title, head, tag) {
    if (cat === 'synth') {
      if (sub === 'Cinematic/Orchestral') return placeFilm(title, head, tag);
      if (sub === 'Keys/Piano') return ['instruments', 'keys', keysShelf(head)];
      if (sub === 'Guitar/Bass') return ['instruments', 'guitar', guitarShelf(head)];
      if (sub === 'Drum/Percussion') {
        return ['instruments', 'drums', pick(head, [
          [/\b(electronic|machine|808|909|beat|trap|hip\s*hop|dm-?\d)\b/i, 'electronic'],
          [/\b(ethnic|world|batucada|taiko)\b/i, 'world'],
          [/\b(cinematic|epic|hybrid|trailer)\b/i, 'cinematic']
        ], 'acoustic')];
      }
      if (sub === 'Sample Library') return ['instruments', 'workstation', ''];
      return ['instruments', 'synth', pick(head, [
        [/\b(fm\b|fm\d|dx7|dexed|operator)\b/i, 'fm'],
        [/\b(wavetable|serum|vital|pigments|surge|odin|hybrid|phase\s*plant|avenger|massive|hive)\b/i, 'wavetable'],
        [/\b(spectral|zebralette|morph\w*|opal|granular|additive)\b/i, 'experimental']
      ], 'analog')];
    }
    if (cat === 'mixing') {
      if (sub === 'EQ') {
        return ['mixing', 'eq', pick(head, [
          [/\b(pro-?q|slick\s*eq|digital|surgical|linear\s+phase)\b|pan\s*eq\b/i, 'digital']
        ], 'analog')];
      }
      if (sub === 'De-Esser/Dynamic') return ['mixing', 'eq', 'dynamic'];
      if (sub === 'Compressor/Limiter') {
        return ['mixing', 'dynamics', pick(head, [
          [/\b(limit\w*|maximi[sz]\w*)\b/i, 'limiter'],
          [/\b(transient)\b/i, 'transient']
        ], 'compressor')];
      }
      if (sub === 'Channel Strip/Console') return ['mixing', 'channel', ''];
      if (sub === 'Saturation/Tape') return ['mixing', 'saturation', ''];
      if (sub === 'Reverb/Delay') {
        return ['fx', 'space', /\b(reverb|verb|plate|superplate|rooms?|chamber|hall|sound\s+city|sunset\s+sound)\b/i.test(head) ? 'reverb' : 'delay'];
      }
      return ['mixing', 'mastering', 'suite'];
    }
    if (cat === 'fx') {
      if (sub === 'Amp Sim/Guitar FX') return ['fx', 'amp', ''];
      if (sub === 'Pitch/Vocal') return ['fx', 'vocal', /\b(melodyne|auto-?tune|pitch\w*)\b|tuner\b/i.test(head) ? 'pitch' : 'voice'];
      if (sub === 'Utility/Analyzer') return ['utility', /\b(rx\b|repair|de-?noise|clarity|de-?click|dialogue)\b/i.test(head) ? 'repair' : 'meter', ''];
      // 'Modulation' was the catch-all for creative effects
      if (/\b(doubl\w*)\b/i.test(head) && /\bvocal\b/i.test(head)) return ['fx', 'vocal', 'voice'];
      return pick(head, [
        [/\b(lo-?fi|vinyl|retro\s*color|rc-?20|cassette)\b/i, ['fx', 'creative', 'lofi']],
        [/\b(glitch|granular|portal|crystallizer|stutter|reverse|shaper)\b/i, ['fx', 'creative', 'glitch']],
        [/\b(filter\w*)\b/i, ['fx', 'modulation', 'filter']],
        [/\b(tremol\w*|panman|auto-?pan|pan\b)\b/i, ['fx', 'modulation', 'tremolo']],
        [/\b(chorus|flang\w*|phas\w*|microshift|space\s*modulator|doubler|vibrato|rotary|leslie)\b/i, ['fx', 'modulation', 'chorus']]
      ], ['fx', 'creative', 'multi']);
    }
    // samples
    if (sub === 'IR / Amp Profiles') return ['content', 'ir', ''];
    if (sub === 'Presets') return ['content', 'synth-presets', ''];
    if (sub === 'Drum Kits / Loops') return ['content', /\b(sdx|ezx|drums?|leap)\b/i.test(head) ? 'drum-exp' : 'loops', ''];
    if (/\b(ekx|ebx)\b/i.test(head)) return ['content', 'keys-exp', ''];
    return ['content', 'loops', ''];
  }

  // Effect rules that win over the older sub-category, by what the product does.
  var EFFECT_RULES = [
    [/(?:\b|insta)(composer|chord\w*|scaler|melody\s*sauce|captain\s+\w+|arpeggiat\w*|midi\s+(?:tool|generator))\b/i, ['utility', 'composer', '']],
    [/\b(preamp\w*|pre-?amplifier)\b/i, ['mixing', 'channel', '']],
    [/\b(mid-?side|msed|imager|stereo\s+(?:imag\w*|widen\w*)|wider)\b/i, ['mixing', 'mastering', 'stereo']],
    [/\b(dynamic\s+eq\w*|dynamic\s+equali[sz]er|tdr\s+nova|nova\b|de-?ess\w*)\b/i, ['mixing', 'eq', 'dynamic']],
    [/\b(slick\s*eq)\b/i, ['mixing', 'eq', 'digital']],
    [/\b(subfilter)\b/i, ['fx', 'modulation', 'filter']],
    [/\b(mastering\s+compressor|kotelnikov)\b/i, ['mixing', 'dynamics', 'compressor']],
    [/\b(punish|effect\s*rack|essentials|microfx|molekular)\b/i, ['fx', 'creative', 'multi']]
  ];

  /**
   * Where a deal sits in CATALOG_TREE.
   * input: same as classifyDeal (title, brand, category, summary, url, isFree)
   * returns { floor, aisle, shelf } (shelf is '' for an aisle without shelves; aisle is '' for bundles)
   */
  function placeDeal(input) {
    var o = input || {};
    var c = classifyDeal(o);
    var title = norm(o.title);
    // "bx_rooMS" -> "bx rooms": underscores would hide shelf words from the \b rules below
    var head = (title + ' ' + norm(o.brand)).toLowerCase().replace(/_/g, ' ');
    var cat = c.paidCat;
    var sub = c.paidSub;
    var p = null;

    var instrumentBundle = cat === 'synth' && !/\b(effects?|fx)\b/i.test(title) && !/\bkomplete\s+start\b/i.test(title);
    var contentBundle = cat === 'samples' || /\bexpansions?\b/i.test(title);
    if (BUNDLE_RX.test(title) && !instrumentBundle && !contentBundle) p = ['bundles', '', ''];

    if (!p && (cat === 'synth' || cat === 'samples')) {
      for (var i = 0; i < INSTRUMENT_RULES.length && !p; i++) {
        var r = INSTRUMENT_RULES[i];
        if (r[1] === 'content' && cat !== 'synth') continue;
        if (r[0].test(head)) p = [r[1], r[2], r[3]];
      }
    }
    if (!p && (cat === 'mixing' || cat === 'fx')) {
      for (var j = 0; j < EFFECT_RULES.length && !p; j++) {
        if (EFFECT_RULES[j][0].test(head)) p = EFFECT_RULES[j][1].slice();
      }
    }
    if (!p) p = placeFromSub(cat, sub, title, head, c.tag);
    p = simplifyPlace(p);
    return { floor: p[0], aisle: p[1] || '', shelf: p[2] || '' };
  }

  // Labels of a placement, in a locale ('ko' | 'en' | 'ja' | 'zh'): [floor, aisle?, shelf?]
  function placeLabels(place, locale) {
    var lang = locale || 'ko';
    var out = [];
    var level = CATALOG_TREE;
    var ids = [place && place.floor, place && place.aisle, place && place.shelf];
    for (var k = 0; k < ids.length && ids[k]; k++) {
      var found = null;
      for (var n = 0; n < level.length; n++) if (level[n].id === ids[k]) { found = level[n]; break; }
      if (!found) break;
      out.push(found.label[lang] || found.label.en);
      level = found.children;
    }
    return out;
  }

  var api = {
    DB_CATEGORIES: DB_CATEGORIES,
    SUB_CATEGORIES: SUB_CATEGORIES,
    classifyDeal: classifyDeal,
    CATALOG_TREE: CATALOG_TREE,
    placeDeal: placeDeal,
    placeLabels: placeLabels,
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
