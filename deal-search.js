/* ============================================================================
   PlugAzit deal search: Korean queries -> English products and brands
   (pure functions, no DOM)

   Most products and brands are stored in English. A visitor who types Korean,
   e.g. "세럼", "스핏파이어 오디오", "리버브" or "무료 피아노", should still
   find them. Two things make that work:

   1. A small dictionary of Korean words that are translations or common
      shorthand, not sound-alikes ("현악" -> strings, "무료" -> free,
      "컴프" -> compressor, "엔아이" -> Native Instruments).
   2. A sound key: both the Korean spelling and the English name are reduced
      to a rough consonant skeleton (세럼 -> srm, Serum -> srm;
      스핏파이어 -> sptp, Spitfire -> sptp), so Korean phonetic spellings of
      names that are not in the dictionary still match.

   English queries keep the old plain substring behaviour.
   Loaded in the browser as a classic <script> (window.PlugAzitSearch) and in
   Node tests through vm.
   ============================================================================ */
(function (root) {
  'use strict';

  // ---------------------------------------------------------------------------
  // Korean words -> English search terms (all lowercase). Matched against the
  // start of an English word, so "amp" finds "Amp" and "AmpliTube".
  // ---------------------------------------------------------------------------
  var DICT = {
    // price / bundles
    '무료': ['free'], '공짜': ['free'], '프리': ['free'], '번들': ['bundle'], '확장팩': ['expansion'], '익스펜션': ['expansion'],
    // instruments
    '신스': ['synth'], '신디': ['synth'], '신시': ['synth'], '신디사이저': ['synth'], '신시사이저': ['synth'],
    '피아노': ['piano'], '건반': ['piano', 'keys', 'keyboard', 'organ'], '키보드': ['keyboard', 'keys'],
    '오르간': ['organ', 'b3', 'b-3', 'hammond'], '전자피아노': ['electric keys', 'electra', 'rhodes'],
    '드럼': ['drum'], '타악기': ['percussion', 'drum'], '퍼커션': ['percussion'],
    '베이스': ['bass'], '기타': ['guitar'], '일렉기타': ['electric guitar', 'guitar'], '통기타': ['acoustic guitar'],
    '어쿠스틱': ['acoustic'], '일렉': ['electric'],
    '현악': ['strings'], '현악기': ['strings'], '스트링': ['strings'], '스트링스': ['strings'],
    '바이올린': ['violin'], '첼로': ['cello'], '비올라': ['viola'], '콰르텟': ['quartet'], '사중주': ['quartet'],
    '관악': ['brass', 'woodwind', 'horns'], '관악기': ['brass', 'woodwind', 'horns'], '금관': ['brass'], '금관악기': ['brass'],
    '목관': ['woodwind', 'oboe'], '목관악기': ['woodwind', 'oboe'], '브라스': ['brass'], '호른': ['horn'], '혼': ['horn'],
    '오케스트라': ['orchestra'], '관현악': ['orchestra'], '오케': ['orchestra'],
    '합창': ['choir'], '콰이어': ['choir'], '성가대': ['choir'], '코러스': ['chorus', 'choir'],
    '보컬': ['vocal', 'voice', 'voxbox'], '목소리': ['vocal', 'voice'],
    '샘플': ['sample'], '샘플러': ['sampler'], '루프': ['loop'], '패드': ['pad'],
    // effects / mixing
    '리버브': ['reverb', 'verb', 'plate'], '잔향': ['reverb', 'verb'], '공간계': ['reverb', 'delay', 'echo'],
    '딜레이': ['delay', 'echo'], '에코': ['echo', 'delay'],
    '컴프': ['compressor', 'comp'], '컴프레서': ['compressor'], '컴프레셔': ['compressor'], '압축': ['compressor'],
    '이큐': ['eq', 'equalizer'], '이퀄': ['eq', 'equalizer'], '이퀄라이저': ['eq', 'equalizer'], '이퀼라이저': ['eq', 'equalizer'],
    '리미터': ['limiter'], '클리퍼': ['clipper'], '게이트': ['gate'], '디에서': ['de-esser', 'deesser'],
    '마스터링': ['mastering'], '믹싱': ['mixing', 'mix'], '믹스': ['mixing', 'mix'],
    '새츄레이션': ['saturation', 'saturator'], '새추레이션': ['saturation', 'saturator'], '세츄레이션': ['saturation', 'saturator'], '포화': ['saturation'],
    '디스토션': ['distortion', 'decapitator'], '드라이브': ['drive', 'distortion'], '왜곡': ['distortion'],
    '필터': ['filter'], '플랜저': ['flanger'], '페이저': ['phaser', 'phase'], '트레몰로': ['tremolo', 'tremolator'],
    '테이프': ['tape'], '앰프': ['amp'], '프리앰프': ['preamp'], '채널스트립': ['channel strip'],
    '미터': ['meter'], '계측': ['meter', 'analyzer'], '분석기': ['analyzer'], '스펙트럼': ['spectrum'], '라우드니스': ['loudness'],
    '스테레오': ['stereo', 'wider', 'imager'], '스테레오이미저': ['imager', 'stereo'], '이미저': ['imager'],
    '로파이': ['lo-fi', 'lofi', 'vinyl', 'retro'], '빈티지': ['vintage'],
    '튜닝': ['tuner', 'melodyne'], '오토튠': ['auto-tune', 'tuner'], '피치': ['pitch', 'melodyne', 'tuner'], '음정': ['pitch', 'melodyne'],
    '시네마틱': ['cinematic', 'scoring'], '영화음악': ['cinematic', 'scoring', 'orchestra'], '스코어링': ['scoring'],
    // brand shorthand that does not sound like the brand
    '엔아이': ['native instruments'], '네이티브': ['native instruments'], '유에이': ['universal audio', 'uad'],
    '유에이디': ['uad', 'universal audio'], '유니버설오디오': ['universal audio'], '유니버셜오디오': ['universal audio'],
    '에스에스엘': ['ssl', 'solid state logic'], '아이케이': ['ik multimedia'], '아이케이멀티미디어': ['ik multimedia'],
    '티디알': ['tdr', 'tokyo dawn'], '도쿄던': ['tokyo dawn'], '비엑스': ['bx_', 'brainworx'],
    '웨이브즈': ['waves'], '웨이브스': ['waves'], '사운드토이': ['soundtoys'], '엑스퍼': ['xfer'],
    '팹필터': ['fabfilter'], '페브필터': ['fabfilter'], '아이조토프': ['izotope'], '아이조톱': ['izotope'],
    '스펙트라소닉스': ['spectrasonics'], '오디오': ['audio'], '사운드': ['sound'], '옴니스피어': ['omnisphere'], '바이탈': ['vital'], '서지': ['surge']
  };

  // Words that carry no product information in a deal search.
  var STOP = {
    '추천': 1, '플러그인': 1, '플러그': 1, '할인': 1, '세일': 1, '특가': 1, '가격': 1, '최저가': 1,
    '가상악기': 1, '악기': 1, '이펙트': 1, '이펙터': 1, '효과': 1, '더': 1
  };

  // Particles a Korean visitor may type after a word ("리버브를", "세럼이랑").
  var PARTICLES = ['이랑', '랑', '으로', '로', '에서', '을', '를', '이', '가', '은', '는', '의', '도', '와', '과', '만'];

  function hasHangul(s) { return /[\uAC00-\uD7A3\u3131-\u314E]/.test(String(s || '')); }

  // ---------------------------------------------------------------------------
  // Sound keys
  // ---------------------------------------------------------------------------
  // Hangul syllable -> sound classes: consonants k t p s n m r, every vowel "a".
  // ㅡ is the vowel Korean inserts between English consonants (스트, 브, 즈), so it drops,
  // as do a silent initial ㅇ and ㅎ.
  var INITIAL = ['k', 'k', 'n', 't', 't', 'r', 'm', 'p', 'p', 's', 's', '', 's', 's', 's', 'k', 't', 'p', ''];
  var FINAL = ['', 'k', 'k', 'k', 'n', 'n', 'n', 't', 'r', 'r', 'm', 'r', 'r', 'r', 'r', 'r',
    'm', 'p', 'p', 't', 't', 'n', 't', 't', 'k', 't', 'p', ''];
  var VOWEL_EU = 18; // ㅡ
  // A consonant still being typed ("스핏ㅍ").
  var JAMO = { 'ㄱ': 'k', 'ㄲ': 'k', 'ㄴ': 'n', 'ㄷ': 't', 'ㄸ': 't', 'ㄹ': 'r', 'ㅁ': 'm', 'ㅂ': 'p', 'ㅃ': 'p',
    'ㅅ': 's', 'ㅆ': 's', 'ㅇ': '', 'ㅈ': 's', 'ㅉ': 's', 'ㅊ': 's', 'ㅋ': 'k', 'ㅌ': 't', 'ㅍ': 'p', 'ㅎ': '' };

  function collapse(s) { return s.replace(/(.)\1+/g, '$1'); }

  function hangulKey(word) {
    var out = '';
    for (var i = 0; i < word.length; i++) {
      var ch = word.charAt(i);
      if (JAMO[ch] !== undefined) { out += JAMO[ch]; continue; }
      var code = word.charCodeAt(i) - 0xAC00;
      if (code < 0 || code > 11171) continue;
      var v = Math.floor((code % 588) / 28);
      out += INITIAL[Math.floor(code / 588)] + (v === VOWEL_EU ? '' : 'a') + FINAL[code % 28];
    }
    return collapse(out);
  }

  // English word -> the same classes, following how Korean writes loanwords:
  // f/v/b -> p, d -> t, g -> k, z/j/ch/sh -> s, l -> r, vowels (and w, y) -> a,
  // a silent final e drops, and an r that closes a syllable is silent (마스터, 스핏파이어).
  function latinKey(word) {
    var w = String(word || '').toLowerCase().replace(/[^a-z]/g, '');
    if (!w) return '';
    var isV = function (c) { return c === 'a' || c === 'e' || c === 'i' || c === 'o' || c === 'u' || c === 'y' || c === 'w'; };
    // silent final e: "native", "melodyne", "sphere", "waves" (not "free", "the")
    var silentFrom = -1;
    var m = /[^aeiouyw]e(s?)$/.exec(w);
    if (m && w.length > 3 && isV(w[w.length - (m[1] ? 4 : 3)] || '')) silentFrom = w.length - (m[1] ? 2 : 1);
    var out = '';
    for (var i = 0; i < w.length; i++) {
      var c = w[i], n = w[i + 1] || '', n2 = w[i + 2] || '';
      if (i === silentFrom) continue;
      if (isV(c)) { out += 'a'; continue; }
      if (c === 'h') continue;
      if (c === 'c') {
        if (n === 'h') { out += (n2 === 'r' || n2 === 'o' || /orch/.test(w)) ? 'k' : 's'; i++; continue; }
        if (n === 'k') { out += 'k'; i++; continue; }
        out += (n === 'e' || n === 'i' || n === 'y') ? 's' : 'k';
        continue;
      }
      if (c === 'p' && n === 'h') { out += 'p'; i++; continue; }
      if (c === 's' && n === 'h') { out += 's'; i++; continue; }
      if (c === 't' && n === 'h') { out += 's'; i++; continue; }
      if ((c === 't' && (n === 's' || n === 'z')) && i + 2 === w.length) { out += 's'; i++; continue; } // -ts -> 츠
      if (c === 'g') {
        if (n === 'h') { i++; continue; }
        out += (n === 'e' || n === 'i') && i > 0 ? 's' : 'k';
        continue;
      }
      if (c === 'q') { out += 'k'; if (n === 'u') i++; continue; }
      if (c === 'x') { out += 'ks'; continue; }
      if (c === 'r') {
        // sounded only before a sounded vowel: "serum" keeps it; "master", "fire", "berlin" do not
        if (isV(n) && n !== 'w' && i + 1 !== silentFrom) out += 'r';
        continue;
      }
      if (c === 'n' && n === 'g' && !isV(n2)) { out += 'n'; i++; continue; }
      if (c === 'k' && n === 'n' && i === 0) continue;
      out += ({ b: 'p', f: 'p', v: 'p', d: 't', j: 's', z: 's', l: 'r' })[c] || c;
    }
    return collapse(out);
  }

  function soundKey(word) { return hasHangul(word) ? hangulKey(word) : latinKey(word); }

  var EN_STOP = { the: 1, of: 1, and: 1, for: 1, a: 1, an: 1 };

  // Keys of every run of up to 3 consecutive English words, so "네이티브인스트루먼트"
  // (one Korean word) can match "Native Instruments" (two English words).
  // Community posts are long and the list is scored again on every keystroke: remember recent texts.
  var keyCache = {};
  var keyCacheSize = 0;

  function wordKeys(text) {
    var str = String(text || '');
    if (Object.prototype.hasOwnProperty.call(keyCache, str)) return keyCache[str];
    var keys = computeWordKeys(str);
    if (keyCacheSize > 3000) { keyCache = {}; keyCacheSize = 0; }
    keyCache[str] = keys;
    keyCacheSize++;
    return keys;
  }

  function computeWordKeys(text) {
    var words = String(text || '').split(/[^A-Za-z]+/).filter(function (w) { return w && !EN_STOP[w.toLowerCase()]; });
    var base = words.map(latinKey);
    // a plural "s" is usually not written in Korean (인스트루먼트, 스트링)
    var bare = words.map(function (w, i) {
      return /[^s]s$/i.test(w) && w.length > 3 ? latinKey(w.slice(0, -1)) : base[i];
    });
    var keys = [];
    for (var i = 0; i < words.length; i++) {
      var acc = '';
      for (var j = i; j < Math.min(words.length, i + 3); j++) {
        var pre = acc;
        acc = collapse(acc + base[j]);
        if (acc) keys.push(acc);
        var alt = collapse(pre + bare[j]);
        if (alt && alt !== acc) keys.push(alt);
      }
    }
    return keys;
  }

  // Edit distance, giving up (returning max + 1) once it is over max.
  function editDistance(a, b, max) {
    var la = a.length, lb = b.length;
    if (Math.abs(la - lb) > max) return max + 1;
    var prev = [], cur = [], i, j;
    for (j = 0; j <= lb; j++) prev[j] = j;
    for (i = 1; i <= la; i++) {
      cur = [i];
      var rowMin = i;
      for (j = 1; j <= lb; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (cur[j] < rowMin) rowMin = cur[j];
      }
      if (rowMin > max) return max + 1;
      prev = cur;
    }
    return prev[lb];
  }

  function consonants(key) { return collapse(key.replace(/a/g, '')); }

  // How close a Korean word's sound key is to an English word run's key. Lower is closer, 0 = no match.
  // The net is wide on purpose: the list is sorted closest first, so loose matches only fill in below.
  //   1 same sound
  //   2 the start of the name (still typing: "스핏" -> Spitfire)
  //   3 one sound off, or found inside a longer name
  //   4 two sounds off (long words), or the same consonants with different vowels
  //   5 the consonants are one off, or start the name
  function keyMatch(q, k) {
    if (!q || !k || q.length < 2) return 0;
    if (q === k) return 1;
    if (q.length >= 3 && k.indexOf(q) === 0) return 2;
    if (q.length >= 4 && (editDistance(q, k, 1) <= 1 || k.indexOf(q) > 0)) return 3;
    var qc = consonants(q), kc = consonants(k);
    if (q.length >= 6 && editDistance(q, k, 2) <= 2) return 4;
    if (qc.length >= 2 && qc === kc) return 4;
    if (qc.length >= 3 && (kc.indexOf(qc) === 0 || editDistance(qc, kc, 1) <= 1)) return 5;
    return 0;
  }

  // ---------------------------------------------------------------------------
  // Query parsing
  // ---------------------------------------------------------------------------
  function stripParticle(word) {
    if (DICT[word] || word.length < 3) return word;
    for (var i = 0; i < PARTICLES.length; i++) {
      var p = PARTICLES[i];
      if (word.length - p.length >= 2 && word.slice(-p.length) === p) return word.slice(0, -p.length);
    }
    return word;
  }

  /**
   * Split a query into words and work out what each Korean word may mean in English.
   * returns { raw, korean, tokens: [{ text, terms: [english], key, alt? }] }
   */
  function parseQuery(query) {
    var raw = String(query || '').trim().toLowerCase();
    var out = { raw: raw, korean: hasHangul(raw), tokens: [] };
    if (!raw) return out;
    // Hangul next to Latin letters or digits is split ("세럼2" -> "세럼 2", "bx컴프" -> "bx 컴프").
    var parts = raw.replace(/([\uAC00-\uD7A3])(?=[a-z0-9])|([a-z0-9])(?=[\uAC00-\uD7A3])/g, '$1$2 ')
      .replace(/[\u3131-\u318E]+/g, function (j, at, str) { // half-typed jamo: "스핏ㅍ" keeps the ㅍ, a lone "ㅋㅋ" drops
        return at > 0 && /[\uAC00-\uD7A3]/.test(str[at - 1]) ? j[0] : '';
      })
      .split(/[\s,·/+&]+/).filter(Boolean);
    var word = function (text) { return { text: text, terms: (DICT[text] || []).slice(), key: hangulKey(text) }; };
    parts.forEach(function (part) {
      if (!hasHangul(part)) { out.tokens.push({ text: part, terms: [], key: '' }); return; }
      var bare = stripParticle(part);
      if (STOP[part] || STOP[bare]) return;
      // A compound like "무료피아노" or "현악기리버브": split it into two dictionary words.
      if (!DICT[part] && !DICT[bare]) {
        for (var cut = 1; cut < bare.length; cut++) {
          var a = bare.slice(0, cut), b = bare.slice(cut);
          if (DICT[a] && DICT[b]) { out.tokens.push(word(a), word(b)); return; }
        }
      }
      var tok = word(part);
      // "리버브를" -> also try "리버브"; the word as typed is tried first ("에코보이" is a name, not "에코보" + 이).
      if (bare !== part) tok.alt = word(bare);
      out.tokens.push(tok);
    });
    return out;
  }

  function termHit(haystack, term) {
    var idx = haystack.indexOf(term);
    while (idx !== -1) {
      var before = idx === 0 ? '' : haystack[idx - 1];
      if (!/[a-z]/.test(before)) return true; // the term starts an English word
      idx = haystack.indexOf(term, idx + 1);
    }
    return false;
  }

  /**
   * How well a deal matches the query: 0 = no match, otherwise a tier where lower is better.
   * fields: { brand, title, extra } where extra is any other searchable text (category labels etc.)
   *   1  plain substring of the query as typed (also the only test for English queries,
   *      so English search behaves exactly as before), or every Korean word found through
   *      the dictionary or an exact sound match
   *   2..5  the loosest sound match among the words (see keyMatch)
   *   11+  only some of the words matched (11 = one word missing, ...)
   */
  function score(fields, parsed) {
    var p = parsed && parsed.tokens ? parsed : parseQuery(parsed);
    if (!p.raw) return 1;
    var brand = String(fields.brand || '');
    var title = String(fields.title || '');
    var all = (brand + ' ' + title + ' ' + String(fields.extra || '')).toLowerCase();
    if (all.indexOf(p.raw) !== -1) return 1;
    if (!p.korean || !p.tokens.length) return 0;

    var english = (brand + ' ' + title).toLowerCase();
    var keys = null;
    var worst = 1;
    var missed = 0;
    var keysOf = function () {
      // A title's "(...)" is a description, not a name; "the", "of" ... are not written in Korean names.
      if (!keys) keys = wordKeys(brand).concat(wordKeys(title.replace(/\([^)]*\)/g, ' ')));
      return keys;
    };
    var tierOf = function (w) {
      if (all.indexOf(w.text) !== -1) return 1;
      for (var t = 0; t < w.terms.length; t++) if (termHit(english, w.terms[t])) return 1;
      var best = 0, ks = keysOf();
      for (var k = 0; k < ks.length && best !== 1; k++) {
        var m = keyMatch(w.key, ks[k]);
        if (m && (!best || m < best)) best = m;
      }
      // A dictionary word ("베이스" = bass) also matches by sound, but below its real meaning.
      if (best && w.terms.length) best = Math.min(5, best + 1);
      return best;
    };
    for (var i = 0; i < p.tokens.length; i++) {
      var tok = p.tokens[i];
      var tier;
      if (!tok.key) tier = all.indexOf(tok.text) !== -1 ? 1 : 0; // a Latin word or a number
      else {
        tier = tierOf(tok);
        if (tier !== 1 && tok.alt) {
          var alt = tierOf(tok.alt);
          if (alt && (!tier || alt < tier)) tier = alt;
        }
      }
      if (!tier) { missed++; continue; }
      if (tier > worst) worst = tier;
    }
    if (!missed) return worst;
    // Some words found nothing: still list the deal, after every deal that matched all of them.
    return missed < p.tokens.length ? PARTIAL + missed : 0;
  }

  var PARTIAL = 10;

  function matches(fields, parsed) { return score(fields, parsed) > 0; }

  /**
   * Every item that matches, closest first; items equally close keep their order.
   * English queries are a plain substring filter, so their order never changes.
   * fieldsOf(item) -> { brand, title, extra }
   */
  function filterList(list, query, fieldsOf) {
    var p = parseQuery(query);
    if (!p.raw) return list.slice();
    var scored = [];
    for (var i = 0; i < list.length; i++) {
      var sc = score(fieldsOf(list[i]), p);
      if (sc) scored.push([list[i], sc, i]);
    }
    scored.sort(function (x, y) { return x[1] - y[1] || x[2] - y[2]; });
    return scored.map(function (x) { return x[0]; });
  }

  root.PlugAzitSearch = {
    DICT: DICT,
    hasHangul: hasHangul,
    hangulKey: hangulKey,
    latinKey: latinKey,
    soundKey: soundKey,
    wordKeys: wordKeys,
    keyMatch: keyMatch,
    parseQuery: parseQuery,
    score: score,
    matches: matches,
    editDistance: editDistance,
    filterList: filterList
  };
})(typeof window !== 'undefined' ? window : globalThis);
