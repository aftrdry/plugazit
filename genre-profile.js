/* ============================================================================
   PlugAzit music genres (회원 장르) and genre-based recommendations
   ----------------------------------------------------------------------------
   Members pick the genres they make (sign-up and My Page, several at once, changeable any time).
   They are stored as ids in profiles.favorite_genres. With the recommended sort, deals that fit
   those genres come first, the well-known products of each genre ahead of the rest.

   Each genre has:
     - paths:  catalog places (deal-taxonomy.js CATALOG_TREE, 'floor/aisle[/shelf]') the genre leans on.
               First entry list = core (+2), second = side (+1). Shared tools every genre uses
               (EQ, compressors, meters) are left out on purpose, or every deal would match.
     - words:  title words that name the genre ("Trap Bells", "EDM Deep House", "Synthwave EKX") (+3).
     - majors: the products a producer of that genre is most likely to know, best first (+4).
               Matched as whole words against "<title> <brand>", like deal-featured.js.
   Ids are stored in the database: add new ones freely, but do not rename or remove an id in use.
   ============================================================================ */
(function (root) {
  'use strict';

  function L(ko, en, ja, zh) { return { ko: ko, en: en, ja: ja, zh: zh }; }

  var SYN = 'instruments/synth', SPRE = 'content/synth-presets', DRM = 'instruments/drums',
    DEXP = 'content/drum-exp', LOOPS = 'content/loops', VOX = 'fx/vocal', ORCH = 'instruments/orchestra',
    CINE = 'instruments/cinematic', PIANO = 'instruments/keys/piano', EP = 'instruments/keys/epiano',
    ORGAN = 'instruments/keys/organ', GTR = 'instruments/guitar', AMP = 'fx/amp', IR = 'content/ir',
    WORLD = 'instruments/world', CREATIVE = 'fx/creative', SAT = 'mixing/saturation', REV = 'fx/reverb',
    DLY = 'fx/delay', MOD = 'fx/modulation', SAMPLER = 'instruments/workstation', KEXP = 'content/keys-exp',
    CHOIR = 'instruments/orchestra/choir', STRINGS = 'instruments/orchestra/strings',
    BRASS = 'instruments/orchestra/brass', PERC = 'instruments/orchestra/percussion';

  var GROUPS = [
    { id: 'pop-urban', label: L('팝·어반', 'Pop & Urban', 'ポップ/アーバン', '流行/都會') },
    { id: 'electronic', label: L('일렉트로닉', 'Electronic', 'エレクトロニック', '電子') },
    { id: 'media', label: L('영상·게임', 'Film & Games', '映像/ゲーム', '影視/遊戲') },
    { id: 'band', label: L('밴드·라이브', 'Band & Live', 'バンド/ライブ', '樂團/現場') },
    { id: 'world', label: L('월드·기타', 'World & More', 'ワールド/その他', '世界/其他') }
  ];

  function g(id, group, label, paths, words, majors) {
    return { id: id, group: group, label: label, core: paths[0] || [], side: paths[1] || [], words: words || null, majors: majors || [] };
  }

  var GENRES = [
    // ---------------------------------------------------------------- pop & urban
    g('pop', 'pop-urban', L('팝', 'Pop', 'ポップ', '流行'),
      [[SYN, SPRE, VOX], [PIANO, DRM, DEXP, LOOPS, REV]], /\bpop\b/i,
      ['Serum', 'Omnisphere', 'Nexus', 'Keyscape', 'Auto-Tune', 'Melodyne', 'Pro-Q', 'Ozone', 'Platinum Pop']),
    g('kpop', 'pop-urban', L('K-팝', 'K-Pop', 'K-POP', 'K-POP'),
      [[SYN, SPRE, VOX], [DRM, DEXP, PIANO, STRINGS, LOOPS]], /\bk-?pop\b/i,
      ['Serum', 'Nexus', 'Omnisphere', 'Sylenth1', 'Spire', 'Keyscape', 'Melodyne', 'Auto-Tune', 'Ozone']),
    g('ballad', 'pop-urban', L('발라드', 'Ballad', 'バラード', '抒情'),
      [[PIANO, STRINGS, VOX], [EP, REV, GTR]], /\bballad/i,
      ['Keyscape', 'Noire', 'Una Corda', 'Pianoverse', 'Alicia\'s Keys', 'Session Strings', 'Melodyne', 'Valhalla']),
    g('rnb', 'pop-urban', L('R&B·소울', 'R&B / Soul', 'R&B/ソウル', 'R&B/靈魂'),
      [[EP, VOX, SYN], [PIANO, ORGAN, DRM, DEXP, SAT, KEXP]], /\b(r\s?&\s?b|rnb|soul|neo[\s-]?soul)\b/i,
      ['Keyscape', 'Alicia\'s Electric Keys', 'Electra 88', 'Scarbee', 'Lounge Lizard', 'Omnisphere', 'RC-20', 'Auto-Tune', 'Melodyne']),
    g('hiphop', 'pop-urban', L('힙합', 'Hip-Hop', 'ヒップホップ', '嘻哈'),
      [[DRM, DEXP, SAMPLER, LOOPS], [SYN, SPRE, VOX, SAT, EP]], /\b(hip[\s-]?hop|rap|808s?|beat\s*maker)\b/i,
      ['Serum', 'Omnisphere', 'Nexus', 'Battery', 'Kontakt', 'RC-20', 'Decapitator', 'Auto-Tune', 'Luxury Hip Hop', 'Keyscape']),
    g('trap', 'pop-urban', L('트랩', 'Trap', 'トラップ', '陷阱'),
      [[DRM, DEXP, SYN, SPRE], [VOX, LOOPS, SAMPLER, SAT]], /\b(trap|808s?)\b/i,
      ['Serum', 'Omnisphere', 'Nexus', 'Battery', 'Auto-Tune', 'Trap Bells', 'Gross Beat', 'Massive X', 'Massive XL']),
    g('boombap', 'pop-urban', L('붐뱁', 'Boom Bap', 'ブーンバップ', 'Boom Bap'),
      [[DRM, DEXP, SAMPLER, LOOPS], [SAT, EP, KEXP]], /\b(boom[\s-]?bap|jazz\s*hop|sp-?1200|mpc)\b/i,
      ['Battery', 'RC-20', 'Decapitator', 'Jazz Hop', 'Kontakt', 'Studer']),
    g('drill', 'pop-urban', L('드릴', 'Drill', 'ドリル', 'Drill'),
      [[DRM, DEXP, SYN, SPRE], [VOX, LOOPS]], /\bdrill\b/i,
      ['Serum', 'Omnisphere', 'Nexus', 'Battery', 'Auto-Tune']),
    g('lofi', 'pop-urban', L('로파이', 'Lo-fi', 'ローファイ', 'Lo-fi'),
      [[SAT, EP, KEXP, LOOPS], [PIANO, DRM, DEXP, SAMPLER, MOD]], /\b(lo-?fi|chillhop|jazz\s*hop|cassette|vinyl)\b/i,
      ['RC-20', 'Jazz Hop', 'Noire', 'Piano Colors', 'Una Corda', 'Studer', 'Keyscape']),
    g('citypop', 'pop-urban', L('시티팝', 'City Pop', 'シティポップ', '城市流行'),
      [[EP, SYN, BRASS], [GTR, DRM, DEXP, MOD]], /\b(city\s*pop|80s|eighties)\b/i,
      ['Keyscape', 'Electra 88', 'Scarbee', 'Alicia\'s Electric Keys', 'Diva', 'Session Horns', 'MODO BASS', 'Studer']),
    g('jpop', 'pop-urban', L('J-팝·애니송', 'J-Pop / Anime', 'J-POP/アニソン', 'J-POP/動漫'),
      [[SYN, PIANO, STRINGS], [GTR, DRM, DEXP, VOX, SPRE]], /\b(j-?pop|anime|anisong|vocaloid)\b/i,
      ['Serum', 'Omnisphere', 'Keyscape', 'Superior Drummer', 'Session Strings', 'Melodyne', 'Nexus']),
    g('phonk', 'pop-urban', L('퐁크', 'Phonk', 'フォンク', 'Phonk'),
      [[DRM, DEXP, SAT, SPRE], [SYN, SAMPLER, LOOPS]], /\bphonk\b/i,
      ['Serum', 'RC-20', 'Decapitator', 'Trap Bells', 'Battery']),
    g('afrobeats', 'pop-urban', L('아프로비츠·아마피아노', 'Afrobeats / Amapiano', 'アフロビーツ', '非洲節奏'),
      [[DRM, DEXP, LOOPS, SYN], [SPRE, PERC, WORLD]], /\b(afro\w*|amapiano|log\s*drum)\b/i,
      ['Serum', 'Battery', 'Omnisphere', 'Nexus']),
    g('latin', 'pop-urban', L('라틴·레게톤', 'Latin / Reggaeton', 'ラテン/レゲトン', '拉丁/雷鬼動'),
      [[DRM, DEXP, LOOPS, SYN], [SPRE, VOX, BRASS, PERC]], /\b(latin\w*|reggaeton|dembow|salsa|bossa|batucada|samba)\b/i,
      ['Serum', 'Battery', 'Auto-Tune', 'Session Horns', 'Batucada']),
    g('reggae', 'pop-urban', L('레게·댄스홀', 'Reggae / Dancehall', 'レゲエ', '雷鬼'),
      [[DLY, DRM, ORGAN], [REV, SAT, GTR, DEXP]], /\b(reggae|dub|dancehall|ska)\b/i,
      ['EP-34', 'Space Echo', 'EchoBoy', 'Hammond', 'MODO BASS']),

    // ---------------------------------------------------------------- electronic
    g('edm', 'electronic', L('EDM', 'EDM', 'EDM', 'EDM'),
      [[SYN, SPRE, DEXP], [DRM, LOOPS, CREATIVE, SAT]], /\b(edm|festival|big\s*room|electro\s*house)\b/i,
      ['Serum', 'Sylenth1', 'Spire', 'Vital', 'Avenger', 'Massive X', 'Massive XL', 'Pigments', 'Nexus', 'OTT', 'Pro-L', 'Kickstart', 'Snapback']),
    g('house', 'electronic', L('하우스', 'House', 'ハウス', '浩室'),
      [[SYN, SPRE, DEXP, DRM], [LOOPS, EP, ORGAN, CREATIVE]], /^(?!.*\bhaunted\s+house\b).*\bhouse\b/i,
      ['Serum', 'Diva', 'Massive X', 'Massive XL', 'Avenger', 'Sylenth1', 'Kickstart', 'Snapback']),
    g('deephouse', 'electronic', L('딥하우스', 'Deep House', 'ディープハウス', '深浩室'),
      [[SYN, SPRE, EP, DEXP], [DRM, LOOPS, ORGAN, REV]], /\bdeep\s*house\b/i,
      ['Diva', 'Serum', 'EDM Deep House', 'Keyscape', 'Massive X', 'Massive XL']),
    g('techhouse', 'electronic', L('테크하우스', 'Tech House', 'テックハウス', '科技浩室'),
      [[DRM, DEXP, SYN, LOOPS], [SPRE, CREATIVE]], /\btech\s*house\b/i,
      ['Serum', 'Massive X', 'Massive XL', 'Avenger', 'Kickstart']),
    g('techno', 'electronic', L('테크노', 'Techno', 'テクノ', '鐵克諾'),
      [[SYN, DRM, DEXP, CREATIVE], [SPRE, LOOPS, SAT, DLY, MOD]], /\b(techno|industrial|minimal|acid)\b/i,
      ['Reaktor', 'Diva', 'Bazille', 'Pigments', 'Massive X', 'Massive XL', 'Dark Industrial', 'Portal']),
    g('trance', 'electronic', L('트랜스', 'Trance', 'トランス', '迷幻舞曲'),
      [[SYN, SPRE], [DEXP, REV, DLY, LOOPS]], /\b(trance|psy\w*)\b/i,
      ['Sylenth1', 'Spire', 'Serum', 'Avenger', 'Nexus', 'Valhalla']),
    g('dubstep', 'electronic', L('덥스텝·베이스뮤직', 'Dubstep / Bass', 'ダブステップ/ベース', '回響貝斯'),
      [[SYN, SPRE, CREATIVE], [DEXP, SAT, DRM]], /\b(dubstep|drumstep|riddim|bass\s*music|neuro)\b/i,
      ['Serum', 'Vital', 'Phase Plant', 'Massive X', 'Massive XL', 'Pigments', 'Trash', 'OTT']),
    g('dnb', 'electronic', L('드럼앤베이스', 'Drum & Bass', 'ドラムンベース', '鼓打貝斯'),
      [[SYN, DEXP, DRM, SPRE], [LOOPS, SAT, CREATIVE]], /\b(drum\s*(?:&|and|n)\s*bass|dnb|jungle|liquid)\b/i,
      ['Serum', 'Massive X', 'Massive XL', 'Phase Plant', 'Vital', 'Battery']),
    g('futurebass', 'electronic', L('퓨처베이스', 'Future Bass', 'フューチャーベース', '未來貝斯'),
      [[SYN, SPRE], [DEXP, VOX, LOOPS, CREATIVE]], /\bfuture\s*bass\b/i,
      ['Serum', 'Vital', 'Nexus', 'Spire', 'Kickstart', 'Snapback']),
    g('hardstyle', 'electronic', L('하드스타일', 'Hardstyle', 'ハードスタイル', '硬派舞曲'),
      [[SYN, SPRE, DEXP], [SAT, DRM]], /\b(hardstyle|hardcore|hard\s*dance|gabber)\b/i,
      ['Serum', 'Spire', 'Avenger', 'Sylenth1']),
    g('synthwave', 'electronic', L('신스웨이브', 'Synthwave', 'シンセウェイブ', '合成器浪潮'),
      [[SYN, SPRE], [DRM, DEXP, MOD, REV, KEXP]], /\b(synthwave|retrowave|outrun|80s)\b/i,
      ['Diva', 'Repro', 'Synthwave', 'TAL-U-NO', 'Jupiter', 'Juno', 'Prophet', 'OB-Xd']),
    g('electronica', 'electronic', L('일렉트로니카·IDM', 'Electronica / IDM', 'エレクトロニカ/IDM', '電子樂/IDM'),
      [[SYN, CREATIVE, SAMPLER], [MOD, DLY, DRM, LOOPS]], /\b(idm|electronica|glitch|granular|modular)\b/i,
      ['Reaktor', 'Absynth', 'Pigments', 'Phase Plant', 'Portal', 'Molekular', 'Kontakt']),
    g('ambient', 'electronic', L('앰비언트', 'Ambient', 'アンビエント', '氛圍'),
      [[REV, CREATIVE, SYN], [DLY, MOD, PIANO, CINE]], /\b(ambient|drone|texture\w*|soundscape\w*|atmospher\w*)\b/i,
      ['Valhalla Supermassive', 'Omnisphere', 'Portal', 'Absynth', 'Crystallizer', 'Valhalla', 'Moonglades']),
    g('chillout', 'electronic', L('칠아웃·다운템포', 'Chillout / Downtempo', 'チルアウト', '沙發/慢板'),
      [[SYN, EP, SAT], [REV, DLY, LOOPS, KEXP]], /\b(chill\w*|downtempo|lounge|trip[\s-]?hop)\b/i,
      ['RC-20', 'Omnisphere', 'Keyscape', 'Solar Breeze', 'Diva']),

    // ---------------------------------------------------------------- film & games
    g('film', 'media', L('영화·드라마 음악', 'Film / TV Score', '劇伴/映画音楽', '影視配樂'),
      [[ORCH, CINE], [PIANO, CHOIR, REV, WORLD]], /\b(cinematic|film|scor\w*|soundtrack|underscore)\b/i,
      ['BBC Symphony Orchestra', 'Spitfire Symphony Orchestra', 'Hans Zimmer Strings', 'Cinematic Studio', 'Berlin Strings', 'Metropolis Ark', 'Abbey Road One', 'Hans Zimmer Percussion', 'Albion', 'Symphony Series']),
    g('trailer', 'media', L('트레일러·에픽', 'Trailer / Epic', 'トレーラー/エピック', '預告片/史詩'),
      [[CINE, PERC, BRASS], [ORCH, CHOIR, CREATIVE, SYN]], /\b(trailer|epic|hybrid|action|impacts?|risers?)\b/i,
      ['Hans Zimmer Percussion', 'Damage', 'Symphonic Destruction', 'GRAVITY', 'Blockbuster', 'Metropolis Ark', 'Action Strings', 'Aggression']),
    g('game', 'media', L('게임 음악', 'Game Music', 'ゲーム音楽', '遊戲音樂'),
      [[ORCH, CINE, SYN], [SPRE, PERC, CHOIR, WORLD]], /\b(game|chiptune|8-?bit|rpg)\b/i,
      ['BBC Symphony Orchestra', 'Spitfire Symphony Orchestra', 'Omnisphere', 'Kontakt', 'Serum', 'Berlin Strings']),
    g('orchestral', 'media', L('클래식·오케스트라 작곡', 'Classical / Orchestral', 'クラシック/オーケストラ', '古典/管弦樂'),
      [[ORCH, PIANO], [CHOIR, REV]], /\b(orchestra\w*|symphon\w*|classical|chamber|quartet)\b/i,
      ['BBC Symphony Orchestra', 'Spitfire Symphony Orchestra', 'Berlin Strings', 'Abbey Road One', 'Abbey Road Two', 'Cinematic Studio', 'Chamber Strings', 'Stradivari', 'Cremona Quartet', 'Synchron', 'Garritan']),
    g('newage', 'media', L('뉴에이지·피아노', 'New Age / Piano', 'ニューエイジ/ピアノ', '新世紀/鋼琴'),
      [[PIANO, REV], [STRINGS, CREATIVE, DLY]], /\b(new\s*age|piano|felt|meditat\w*)\b/i,
      ['Noire', 'Una Corda', 'Keyscape', 'Pianoverse', 'Piano Colors', 'Garritan CFX', 'Ravel', 'Valhalla']),
    g('musical', 'media', L('뮤지컬', 'Musical Theatre', 'ミュージカル', '音樂劇'),
      [[ORCH, PIANO, BRASS], [STRINGS, VOX, CHOIR]], /\b(musical|broadway|big\s*band|showtune)\b/i,
      ['Session Strings', 'Session Horns', 'BBC Symphony Orchestra', 'Keyscape', 'Spitfire Symphony Orchestra']),

    // ---------------------------------------------------------------- band & live
    g('rock', 'band', L('록', 'Rock', 'ロック', '搖滾'),
      [[DRM, DEXP, GTR, AMP], [IR, SAT, ORGAN]], /\b(rock|grunge|garage)\b/i,
      ['Superior Drummer', 'EZdrummer', 'Addictive Drums', 'BFD', 'SSD', 'AmpliTube', 'Guitar Rig', 'Neural DSP', 'MODO BASS', 'Distressor', 'Lion \'68']),
    g('metal', 'band', L('메탈', 'Metal', 'メタル', '金屬'),
      [[DRM, DEXP, AMP, IR], [GTR, SAT]], /\b(metal\w*|djent|death|darkness|doom|thrash|core)\b/i,
      ['Superior Drummer', 'Death & Darkness', 'SSD', 'GGD', 'Neural DSP', 'AmpliTube', 'Guitar Rig', 'Lion \'68', 'Shreddage']),
    g('indie', 'band', L('인디·얼터너티브', 'Indie / Alternative', 'インディー/オルタナ', '獨立/另類'),
      [[DRM, DEXP, GTR, AMP], [SAT, MOD, DLY, SYN, KEXP]], /\b(indie|alternative|shoegaze|dream\s*pop|bedroom)\b/i,
      ['EZdrummer', 'Abbey Road 60s Drummer', 'Session Guitarist', 'RC-20', 'Decapitator', 'EchoBoy', 'Studer']),
    g('funk', 'band', L('펑크·디스코', 'Funk / Disco', 'ファンク/ディスコ', '放克/迪斯可'),
      [[EP, BRASS, GTR, DRM], [ORGAN, DEXP, MOD, KEXP]], /\b(funk\w*|disco|nu[\s-]?disco|clav\w*)\b/i,
      ['Funk Fusion', 'Scarbee', 'Session Horns', 'MODO BASS', 'Studio Drummer', 'Hammond', 'Leslie', 'Electra 88']),
    g('jazz', 'band', L('재즈', 'Jazz', 'ジャズ', '爵士'),
      [[PIANO, EP, ORGAN, BRASS], [DRM, DEXP, GTR, KEXP]], /\b(jazz\w*|swing|bebop|fusion|upright)\b/i,
      ['Abbey Road 50s Drummer', 'Hammond', 'Keyscape', 'MODO BASS', 'Session Horns', 'Scarbee', 'Garritan', 'Ravel']),
    g('blues', 'band', L('블루스', 'Blues', 'ブルース', '藍調'),
      [[GTR, AMP, ORGAN], [DRM, DEXP, IR, EP]], /\bblues\b/i,
      ['Hammond', 'Leslie', 'AmpliTube', 'Guitar Rig', 'Dream \'65', 'Neural DSP']),
    g('gospel', 'band', L('가스펠·CCM', 'Gospel / Worship', 'ゴスペル/CCM', '福音/敬拜'),
      [[ORGAN, PIANO, CHOIR], [EP, DRM, DEXP, REV, SYN]], /\b(gospel|worship|church|ccm|praise|choir)\b/i,
      ['Hammond', 'Leslie', 'VB3', 'Keyscape', 'Eric Whitacre Choir', 'Omnisphere']),
    g('country', 'band', L('컨트리·포크', 'Country / Folk', 'カントリー/フォーク', '鄉村/民謠'),
      [[GTR, DRM, DEXP], [AMP, PIANO, WORLD, STRINGS]], /\b(country|folk|americana|bluegrass|banjo|pedal\s*steel|nashville)\b/i,
      ['Session Guitarist', 'Ample Guitar', 'EZdrummer', 'Studio Drummer', 'MODO BASS']),
    g('acoustic', 'band', L('어쿠스틱·싱어송라이터', 'Acoustic / Singer-songwriter', 'アコースティック/SSW', '原聲/創作歌手'),
      [[GTR, PIANO, VOX], [STRINGS, DRM, REV]], /\b(acoustic|singer[\s-]?songwriter|unplugged)\b/i,
      ['Session Guitarist', 'Ample Guitar', 'Noire', 'Una Corda', 'Keyscape', 'Session Strings', 'Melodyne']),

    // ---------------------------------------------------------------- world & more
    g('trot', 'world', L('트로트', 'Trot', 'トロット', '韓國演歌'),
      [[BRASS, VOX, DRM], [SYN, GTR, STRINGS, DEXP]], /\btrot\b/i,
      ['Session Horns', 'Keyscape', 'Session Strings', 'Auto-Tune', 'Melodyne']),
    g('gugak', 'world', L('국악·퓨전국악', 'Korean Traditional', '韓国伝統音楽', '韓國傳統音樂'),
      [[WORLD], [PERC, STRINGS, REV]], /\b(gugak|korean|gayageum|haegeum|daegeum|janggu|geomungo)\b/i,
      []),
    g('worldmusic', 'world', L('월드뮤직', 'World Music', 'ワールドミュージック', '世界音樂'),
      [[WORLD, PERC], [STRINGS, CINE, LOOPS]], /\b(world|ethni\w*|ethno|duduks?|didgeridoo|berimbau|cimbalom|oud|sitar|tabla|koto|erhu|celtic|middle\s*east\w*|asian)\b/i,
      ['Ethno World', 'Ethno']),
    g('experimental', 'world', L('실험음악·사운드디자인', 'Experimental / Sound Design', '実験音楽/サウンドデザイン', '實驗/聲音設計'),
      [[CREATIVE, SYN, SAMPLER], [MOD, DLY, REV, CINE]], /\b(experimental|sound\s*design|granular|glitch|noise|tape\s*loops?|found\s*sound)\b/i,
      ['Portal', 'Reaktor', 'Absynth', 'Molekular', 'Crystallizer', 'Landfill Totems', 'Phase Plant', 'Kontakt'])
  ];

  // Titles that name a style outright ("Luxury Hip Hop", "Platinum Pop", "Death & Darkness"). Such a deal
  // fits through its catalog place only for members of one of the listed genres: a hip-hop drum expansion
  // sits on the same shelf as metal drums, but it is not a metal product.
  var NAMED_STYLES = [
    [/\bhip[\s-]?hop\b/i, ['hiphop', 'boombap', 'trap', 'drill', 'lofi', 'rnb', 'phonk']],
    [/\bjazz\s*hop\b/i, ['lofi', 'boombap', 'hiphop', 'jazz', 'chillout']],
    [/\bpop\b/i, ['pop', 'kpop', 'jpop', 'citypop', 'ballad', 'indie', 'edm', 'futurebass']],
    [/\btrap\b/i, ['trap', 'hiphop', 'drill', 'phonk', 'edm', 'futurebass']],
    [/\bedm\b/i, ['edm', 'house', 'deephouse', 'techhouse', 'trance', 'dubstep', 'dnb', 'futurebass', 'hardstyle']],
    [/^(?!.*\bhaunted\s+house\b).*\bhouse\b/i, ['house', 'deephouse', 'techhouse', 'edm', 'chillout']],
    [/\b(?:dub|drum)step\b/i, ['dubstep', 'dnb', 'edm', 'futurebass', 'hardstyle']],
    [/\bsynthwave\b/i, ['synthwave', 'electronica', 'citypop', 'edm', 'game']],
    [/\b(?:funk\w*|disco)\b/i, ['funk', 'citypop', 'rnb', 'house', 'jazz']],
    [/\b(?:metal\w*|death|darkness)\b/i, ['metal', 'rock', 'trailer']],
    [/\bindustrial\b/i, ['techno', 'metal', 'electronica', 'experimental', 'trailer']]
  ];

  function namedForOthers(title, ids) {
    for (var i = 0; i < NAMED_STYLES.length; i++) {
      if (!NAMED_STYLES[i][0].test(title)) continue;
      var owners = NAMED_STYLES[i][1];
      var mine = false;
      for (var j = 0; j < ids.length; j++) if (owners.indexOf(ids[j]) >= 0) { mine = true; break; }
      if (!mine) return true;
    }
    return false;
  }

  var BY_ID = {};
  GENRES.forEach(function (x) { BY_ID[x.id] = x; });

  var MAX_GENRES = GENRES.length;

  // Valid, known, unique ids in list order (what gets saved). Unknown ids (renamed or typed) are dropped.
  function normalizeGenres(list) {
    var out = [];
    (Array.isArray(list) ? list : []).forEach(function (id) {
      var k = String(id || '').trim().toLowerCase();
      if (BY_ID[k] && out.indexOf(k) < 0) out.push(k);
    });
    return out.slice(0, MAX_GENRES);
  }

  function genreLabel(id, locale) {
    var x = BY_ID[id];
    if (!x) return String(id || '');
    return x.label[locale] || x.label.ko;
  }

  function groupLabel(id, locale) {
    for (var i = 0; i < GROUPS.length; i++) if (GROUPS[i].id === id) return GROUPS[i].label[locale] || GROUPS[i].label.ko;
    return id;
  }

  function escRx(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  var nameRxCache = {};
  function nameRx(name) {
    if (!nameRxCache[name]) nameRxCache[name] = new RegExp('(^|[^a-z0-9])' + escRx(name) + '($|[^a-z0-9])', 'i');
    return nameRxCache[name];
  }

  function majorRank(genre, text) {
    for (var i = 0; i < genre.majors.length; i++) if (nameRx(genre.majors[i]).test(text)) return i;
    return -1;
  }

  function pathOf(place) {
    if (!place) return '';
    return [place.floor, place.aisle, place.shelf].filter(Boolean).join('/');
  }

  function underAny(path, list) {
    for (var i = 0; i < list.length; i++) {
      if (path === list[i] || path.indexOf(list[i] + '/') === 0) return true;
    }
    return false;
  }

  // How well one deal fits the member's genres.
  //   deal: { title, brand, place: { floor, aisle, shelf } }
  //   returns { score, major } — score 0 = no fit; major = a well-known product of one of the genres.
  // A deal's score is its best genre's score plus a small bonus for each further genre it fits, so a
  // product that serves several of the member's genres climbs a little without drowning the rest.
  function scoreDeal(deal, genres) {
    var ids = normalizeGenres(genres);
    if (!ids.length || !deal) return { score: 0, major: false };
    // "Trap Bells (Massive X Expansion)" is a preset pack for Massive X, not Massive X itself.
    var text = String(deal.title || '').replace(/\([^)]*\b(?:expansion|presets?|for)\b[^)]*\)/gi, ' ') + ' ' + String(deal.brand || '');
    var title = String(deal.title || '');
    var path = pathOf(deal.place);
    var best = 0, extra = 0, major = false, bestMajorRank = 99;
    var byPlace = !namedForOthers(title, ids);
    ids.forEach(function (id) {
      var x = BY_ID[id];
      var s = 0;
      var r = majorRank(x, text);
      if (r >= 0) { s += 4; major = true; if (r < bestMajorRank) bestMajorRank = r; }
      if (x.words && x.words.test(title)) s += 3;
      if (byPlace && path && underAny(path, x.core)) s += 2;
      else if (byPlace && path && underAny(path, x.side)) s += 1;
      if (s > best) { extra += best ? 1 : 0; best = s; } else if (s > 0) extra += 1;
    });
    var score = best ? best + Math.min(extra, 3) * 0.5 : 0;
    return { score: score, major: major, majorRank: major ? bestMajorRank : -1 };
  }

  // Recommended order for a member: deals are moved, never removed. The list comes in already in the
  // site's recommended order (brands taking turns); deals with the same fit keep that order, so a
  // genre's well-known products lead, and one brand still does not fill a page.
  //   placeOf(deal) -> { floor, aisle, shelf }
  //   opts.keepOrder: for the other sorts (price, discount, ending soon). Deals that fit the genres come
  //     first and deals that don't follow; each part stays in the sort the member chose.
  function orderByGenres(list, genres, placeOf, opts) {
    var keepOrder = !!(opts && opts.keepOrder);
    var ids = normalizeGenres(genres);
    if (!ids.length || !Array.isArray(list)) return { list: list, majorIds: [] };
    var scored = list.map(function (d, i) {
      var s = scoreDeal({ title: d.title, brand: d.brand, place: placeOf ? placeOf(d) : d.place }, ids);
      return { d: d, i: i, s: s.score + (s.major ? 10 : 0), major: s.major };
    });
    scored.sort(function (a, b) {
      if (keepOrder) return (Number(b.s > 0) - Number(a.s > 0)) || (a.i - b.i);
      return (b.s - a.s) || (a.i - b.i);
    });
    return {
      list: scored.map(function (x) { return x.d; }),
      majorIds: scored.filter(function (x) { return x.major; }).map(function (x) { return String(x.d.id); })
    };
  }

  root.PlugAzitGenres = {
    GROUPS: GROUPS,
    GENRES: GENRES,
    MAX_GENRES: MAX_GENRES,
    normalizeGenres: normalizeGenres,
    genreLabel: genreLabel,
    groupLabel: groupLabel,
    scoreDeal: scoreDeal,
    orderByGenres: orderByGenres
  };
})(typeof window !== 'undefined' ? window : globalThis);
