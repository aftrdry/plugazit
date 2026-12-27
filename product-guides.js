/* ============================================================================
   PlugAzit Korean product guides (한국어 가이드 · 공식 매뉴얼)
   ----------------------------------------------------------------------------
   Every product can carry a short Korean guide that PlugAzit writes in its own words from the
   maker's official sources (product page, user manual), plus links to the official manual.
   Official manuals are linked, never copied or rehosted.

   Data lives in /guides:
     guides/index.json        { "byId": { "<deals.id>": "<file key>" }, "byName": { "<brand>|<title>": "<file key>" } }
     guides/data/<key>.json   one guide (see scripts/guides/README.md for the fields)
     guides/pdf/<key>.pdf     the same guide as a printable PDF

   The detail popup calls renderDealGuide(deal); it fetches the index once and the guide on demand,
   so the popup itself opens exactly as before and the guide card appears when its data arrives.
   ============================================================================ */
(function (root) {
  'use strict';

  var INDEX_URL = '/guides/index.json';
  var DATA_DIR = '/guides/data/';

  var LABELS = {
    ko: {
      title: '한국어 가이드',
      note: 'PlugAzit이 제조사 공식 자료를 바탕으로 직접 정리한 한국어 가이드예요. 정확한 사양과 최신 내용은 공식 매뉴얼을 확인하세요.',
      more: '가이드 펼쳐 보기',
      pdf: '한국어 가이드 PDF',
      manual: '공식 매뉴얼',
      sources: '출처',
      noManual: '제조사가 공개한 PDF 매뉴얼을 찾지 못했어요.',
      updated: '작성일'
    },
    en: {
      title: 'Korean guide',
      note: 'A Korean guide written by PlugAzit from the maker\'s official sources. Check the official manual for exact, current details.',
      more: 'Open the guide',
      pdf: 'Korean guide (PDF)',
      manual: 'Official manual',
      sources: 'Sources',
      noManual: 'No public PDF manual from the maker was found.',
      updated: 'Written'
    },
    ja: {
      title: '韓国語ガイド',
      note: 'メーカー公式資料をもとにPlugAzitが独自にまとめた韓国語ガイドです。正確な仕様と最新情報は公式マニュアルをご確認ください。',
      more: 'ガイドを開く',
      pdf: '韓国語ガイド PDF',
      manual: '公式マニュアル',
      sources: '出典',
      noManual: 'メーカーが公開しているPDFマニュアルは見つかりませんでした。',
      updated: '作成日'
    },
    zh: {
      title: '韓文指南',
      note: '由 PlugAzit 根據原廠官方資料自行整理的韓文指南。確切規格與最新內容請查看官方手冊。',
      more: '展開指南',
      pdf: '韓文指南 PDF',
      manual: '官方手冊',
      sources: '來源',
      noManual: '找不到原廠公開的 PDF 手冊。',
      updated: '撰寫日期'
    }
  };

  // A manual's language and format, in the site language: "공식 매뉴얼 (영문 · PDF · 120쪽)".
  var LANG_NAMES = {
    ko: { en: '영문', ko: '한국어', ja: '일본어', de: '독일어', fr: '프랑스어', es: '스페인어', zh: '중국어', ru: '러시아어', it: '이탈리아어' },
    en: { en: 'English', ko: 'Korean', ja: 'Japanese', de: 'German', fr: 'French', es: 'Spanish', zh: 'Chinese', ru: 'Russian', it: 'Italian' },
    ja: { en: '英語', ko: '韓国語', ja: '日本語', de: 'ドイツ語', fr: 'フランス語', es: 'スペイン語', zh: '中国語', ru: 'ロシア語', it: 'イタリア語' },
    zh: { en: '英文', ko: '韓文', ja: '日文', de: '德文', fr: '法文', es: '西班牙文', zh: '中文', ru: '俄文', it: '義大利文' }
  };
  var FORMAT_NAMES = {
    ko: { web: '웹', zip: 'ZIP 안에 PDF', pages: function (n) { return n + '쪽'; } },
    en: { web: 'Web', zip: 'PDF in a ZIP', pages: function (n) { return n + (n === 1 ? ' page' : ' pages'); } },
    ja: { web: 'ウェブ', zip: 'ZIP内のPDF', pages: function (n) { return n + 'ページ'; } },
    zh: { web: '網頁', zip: 'ZIP 內附 PDF', pages: function (n) { return n + ' 頁'; } }
  };

  function normalizeName(s) {
    return String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
  }

  // Which guide belongs to a deal: its database row id first, then "<brand>|<title>".
  function resolveGuideKey(index, deal) {
    if (!index || !deal) return null;
    var byId = index.byId || {};
    var byName = index.byName || {};
    var rowId = deal.dbRowId != null ? String(deal.dbRowId) : '';
    if (rowId && Object.prototype.hasOwnProperty.call(byId, rowId)) return byId[rowId];
    var nameKey = normalizeName(deal.brand) + '|' + normalizeName(deal.title);
    if (Object.prototype.hasOwnProperty.call(byName, nameKey)) return byName[nameKey];
    return null;
  }

  function isSafeLink(url) {
    var s = String(url || '');
    return /^https:\/\//i.test(s) || /^\/guides\/pdf\/[A-Za-z0-9._-]+\.pdf$/.test(s);
  }

  function manualLabel(m, L, lang) {
    var names = LANG_NAMES[lang] || LANG_NAMES.ko;
    var formats = FORMAT_NAMES[lang] || FORMAT_NAMES.ko;
    var parts = [m.label || L.manual];
    var meta = [];
    if (m.lang && names[m.lang]) meta.push(names[m.lang]);
    meta.push(m.format === 'web' ? formats.web : m.format === 'zip' ? formats.zip : 'PDF');
    if (m.pages) meta.push(formats.pages(Number(m.pages)));
    return parts[0] + ' (' + meta.join(' · ') + ')';
  }

  // Pure HTML builder so it can be tested without a browser. `esc` is the page's HTML escaper.
  function buildGuideHtml(guide, lang, esc) {
    if (!guide || typeof guide !== 'object') return '';
    var L = LABELS[lang] || LABELS.ko;
    var manuals = (Array.isArray(guide.manuals) ? guide.manuals : []).filter(function (m) { return m && isSafeLink(m.url); });
    var sources = (Array.isArray(guide.sources) ? guide.sources : []).filter(function (s) { return s && isSafeLink(s.url); });
    var sections = Array.isArray(guide.sections) ? guide.sections : [];

    var buttons = [];
    if (guide.pdf && isSafeLink(guide.pdf)) {
      buttons.push('<a class="guide-btn guide-btn-primary" href="' + esc(guide.pdf) + '" target="_blank" rel="noopener">' + esc(L.pdf) + '</a>');
    }
    manuals.forEach(function (m) {
      buttons.push('<a class="guide-btn" href="' + esc(m.url) + '" target="_blank" rel="noopener noreferrer">' + esc(manualLabel(m, L, lang)) + ' ↗</a>');
    });

    var sectionsHtml = sections.map(function (sec) {
      if (!sec || !sec.heading) return '';
      var items = Array.isArray(sec.items) ? sec.items : [];
      return '<div class="guide-section"><h5>' + esc(sec.heading) + '</h5>' +
        (sec.text ? '<p>' + esc(sec.text) + '</p>' : '') +
        (items.length ? '<ul>' + items.map(function (it) { return '<li>' + esc(it) + '</li>'; }).join('') + '</ul>' : '') +
        '</div>';
    }).join('');

    var sourcesHtml = sources.length
      ? '<div class="guide-sources"><span>' + esc(L.sources) + '</span> ' + sources.map(function (s) {
          return '<a href="' + esc(s.url) + '" target="_blank" rel="noopener noreferrer">' + esc(s.label || s.url) + '</a>';
        }).join(' · ') + '</div>'
      : '';

    return '<div class="deal-guide-card">' +
      '<div class="guide-head"><h4>' + esc(L.title) + '</h4>' +
      (guide.updated ? '<span class="guide-updated">' + esc(L.updated) + ' ' + esc(guide.updated) + '</span>' : '') + '</div>' +
      (guide.summary ? '<p class="guide-summary">' + esc(guide.summary) + '</p>' : '') +
      (buttons.length ? '<div class="guide-actions">' + buttons.join('') + '</div>' : '') +
      (!manuals.length ? '<p class="guide-muted">' + esc(L.noManual) + '</p>' : '') +
      (sectionsHtml ? '<details class="guide-details"><summary>' + esc(L.more) + '</summary>' + sectionsHtml + sourcesHtml + '</details>' : sourcesHtml) +
      '<p class="guide-note">' + esc(L.note) + '</p>' +
      '</div>';
  }

  var indexPromise = null;
  var guideCache = {};

  function fetchJson(url) {
    return fetch(url, { credentials: 'same-origin' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    });
  }

  function loadIndex() {
    if (!indexPromise) {
      indexPromise = fetchJson(INDEX_URL).catch(function () { indexPromise = null; return null; });
    }
    return indexPromise;
  }

  function loadGuide(key) {
    if (!/^[A-Za-z0-9._-]+$/.test(String(key))) return Promise.resolve(null);
    if (!guideCache[key]) {
      guideCache[key] = fetchJson(DATA_DIR + key + '.json').catch(function () { delete guideCache[key]; return null; });
    }
    return guideCache[key];
  }

  // opts: { slotId, lang, esc, isCurrent(deal) }
  function renderDealGuide(deal, opts) {
    var o = opts || {};
    var slot = root.document && root.document.getElementById(o.slotId || 'dealGuideSlot');
    if (!slot || !deal) return Promise.resolve(false);
    return loadIndex().then(function (index) {
      var key = resolveGuideKey(index, deal);
      return key ? loadGuide(key) : null;
    }).then(function (guide) {
      if (!guide || !slot.isConnected) return false;
      if (typeof o.isCurrent === 'function' && !o.isCurrent(deal)) return false;
      slot.innerHTML = buildGuideHtml(guide, o.lang || 'ko', o.esc);
      return true;
    }).catch(function () { return false; });
  }

  var api = {
    resolveGuideKey: resolveGuideKey,
    buildGuideHtml: buildGuideHtml,
    renderDealGuide: renderDealGuide,
    normalizeGuideName: normalizeName
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.PlugAzitGuides = api;
})(typeof window !== 'undefined' ? window : globalThis);
