/* ============================================================================
   PlugAzit Application Logic (app.js)
   ----------------------------------------------------------------------------
   [목차 — Cmd+F로 섹션 번호를 검색해 빠르게 이동하세요]
   - [SECTION 01] 전역 설정, 상태 변수 및 다국어·환율 상수 (Config, i18n & FX)
   - [SECTION 02] 보안, 텍스트 파싱, 통화 포맷 및 에디터 유틸리티 (Security, FX & Utils)
   - [SECTION 03] 로컬 스토리지 & 멀티 디바이스 실시간 동기화 (Storage & Cloud Sync)
   - [SECTION 04] 페이지 라우팅, 히스토리(뒤로가기) & 모달 제어 (Navigation & Modals)
   - [SECTION 05] VST 딜 데이터, UI 추출 & 가격 차트 엔진 (Deals & Price Chart)
   - [SECTION 06] 프로듀서 커뮤니티, WYSIWYG 에디터 & 댓글 시스템 (Community & Comments)
   - [SECTION 07] 키보드 연속 입력 & 에디터 줄바꿈 엔진 (Editor & Keyboard UX)
   - [SECTION 08] 마이페이지, 회원 인증(로그인/가입) & 어드민 대시보드 (Auth, MyPage & Admin)
   - [SECTION 09] 앱 초기화 부트스트랩 (App Bootstrap)
   ============================================================================ */

/* ============================================================================
   [SECTION 01] 전역 설정, 상태 변수 및 다국어·환율 상수 (Config, i18n & FX)
   ============================================================================ */
const SUPABASE_URL = "https://pxmkzyhayxsvbbftncwy.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_J0LQJ-qjr5ISX1jRKaQ7-A_GwABw8XP";
let supabaseClient = null;
const ADMIN_EMAILS = ["aftrdry@outlook.kr", "aftrdry@outlook.com", "sharpmson774@gmail.com"];
let currentUser = null;
let currentUserDaw = "Logic Pro";
let rawCommunityPosts = [];
let dealViewMode = 'card';
let currentOpenDealId = null;
let currentOpenPostId = null;
let editingPostId = null;
let originalNickname = "";
let isNicknameVerified = true;
let currentReportTarget = null;
let currentActivePage = 'deals';
let isHandlingPopState = false;
let realtimePrefSyncTimer = null;
const dealAutoImageCache = new Map();

const FX_CACHE_STORAGE_KEY = 'plugazit_fx_rates_cache_v1';
const LOCALE_STORAGE_KEY = 'plugazit_locale_pref_v1';
const FX_CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const FALLBACK_FX_RATES = { USD: 1, KRW: 1480, JPY: 154, TWD: 32.5 };
let currentFxRates = { ...FALLBACK_FX_RATES };

const LOCALE_TO_CURRENCY = {
  ko: 'KRW',
  en: 'USD',
  ja: 'JPY',
  zh: 'TWD'
};
let currentLocale = 'ko';
let currentCurrency = 'KRW';

const I18N_DICT = {
  ko: {
    heroSub: 'VST Plugin Deals & Producer Community',
    catAll: '전체',
    catMixing: '믹싱 / 마스터링',
    catSynth: '가상악기',
    catFx: '이펙터',
    catFree: 'FREE',
    catAffiliate: '브랜드 제휴 문의',
    searchPlaceholder: '플러그인명, 브랜드, 키워드 검색...',
    sortRecommended: '추천순 (기본)',
    sortPriceLow: '가격 낮은순',
    sortPriceHigh: '가격 높은순',
    sortDiscountHigh: '할인율 높은순',
    sortEndingSoon: '마감 임박순',
    viewCard: '카드형',
    viewList: '리스트형',
    buyCta: '공식 스토어 이동',
    expiredCta: '딜 종료됨',
    freeBadge: '무료 배포 (Freeware)',
    freeShort: '무료',
    periodExpired: '프로모션 종료',
    periodPerpetual: '상시 무료 배포',
    periodToday: '오늘 자정 마감 (D-1)',
    periodUrgentPrefix: '마감 임박 (D-',
    periodNormalPrefix: '세일 마감까지 D-',
    badgeExpired: '종료됨',
    badgePerpetual: '상시 진행',
    badgeToday: '오늘 마감 (D-1)',
    badgeUrgentPrefix: '마감 D-',
    badgeNormalPrefix: '마감 D-',
    detailStoreCta: '공식 스토어 구매 페이지 이동',
    detailExpiredCta: '프로모션 종료',
    ytTitle: 'YouTube에서 사운드 데모 및 리뷰 탐색',
    ytQueryPrefix: '검색어: ',
    ytBtn: 'YouTube 검색 열기 →',
    phTitle: '연도별 · 시즌별 할인 가격 추이 (2024 — 2026)',
    phDesc: '차트의 각 시즌 포인트를 터치(또는 마우스 오버)하면 당시 할인가를 확인할 수 있으며, 모바일에서는 좌우로 스크롤할 수 있습니다.',
    phAllRange: '전체 기간',
    ph1yRange: '최근 1년',
    metricMsrp: '정가 (MSRP)',
    metricLow: '역대 최저가',
    metricLowSubPrefix: '최대 ',
    metricCurrent: '현재 가격 판정',
    metricTimingLow: '역대 최저가 도달',
    metricTimingNearPrefix: '최저가 근접 (차이 ',
    metricTimingAvg: '평균 할인가',
    metricSeason: '세일 마감 / 주요 시즌',
    tooltipOffPrefix: '-',
    tooltipRegular: '정가',
    seasonFixed: '정가 유지',
    seasonOffSuffix: '% OFF',
    cartTitle: 'Deal Bag',
    cartSubDesc: '선택한 플러그인 딜의 예상 합계 금액을 확인하세요.',
    cartTotalLabel: '합계',
    cartClear: '비우기',
    cartClose: '닫기',
    cartEmpty: '비어 있습니다.',
    cartItemStore: '스토어',
    cartItemRemove: '삭제',
    noDeals: '해당되는 딜이 없습니다.',
    noSavedDeals: '저장된 항목이 없습니다.',
    footerDisclosure: 'Affiliate Disclosure: PlugAzit may earn a commission from qualifying purchases made through links on this site at no extra cost to you.',
    footerTerms: '서비스 이용약관',
    footerPrivacy: '개인정보 처리방침',
    footerInquiry: '관리자 문의'
  },
  en: {
    heroSub: 'Curated VST Plugin Deals, Freeware & Producer Insights',
    catAll: 'All',
    catMixing: 'Mixing / Mastering',
    catSynth: 'Synths & Instruments',
    catFx: 'Effects & FX',
    catFree: 'FREE',
    catAffiliate: 'Partner & Deals',
    searchPlaceholder: 'Search plugins, brands, keywords...',
    sortRecommended: 'Featured',
    sortPriceLow: 'Price: Low to High',
    sortPriceHigh: 'Price: High to Low',
    sortDiscountHigh: 'Biggest Discount',
    sortEndingSoon: 'Ending Soon',
    viewCard: 'Grid',
    viewList: 'List',
    buyCta: 'Go to Official Store',
    expiredCta: 'Deal Ended',
    freeBadge: 'Freeware',
    freeShort: 'FREE',
    periodExpired: 'Promotion Ended',
    periodPerpetual: 'Always Free',
    periodToday: 'Ends Tonight (D-1)',
    periodUrgentPrefix: 'Ending Soon (D-',
    periodNormalPrefix: 'Ends in D-',
    badgeExpired: 'Ended',
    badgePerpetual: 'Always Free',
    badgeToday: 'Ends D-1',
    badgeUrgentPrefix: 'D-',
    badgeNormalPrefix: 'D-',
    detailStoreCta: 'Open Official Store Page',
    detailExpiredCta: 'Promotion Ended',
    ytTitle: 'Explore Sound Demos & Reviews on YouTube',
    ytQueryPrefix: 'Query: ',
    ytBtn: 'Search YouTube →',
    phTitle: 'Yearly & Seasonal Price History (2024 — 2026)',
    phDesc: 'Hover or tap any season node to inspect historical pricing. Scroll horizontally on smaller screens.',
    phAllRange: 'All Time',
    ph1yRange: 'Last 1Y',
    metricMsrp: 'MSRP',
    metricLow: 'All-Time Low',
    metricLowSubPrefix: 'Up to ',
    metricCurrent: 'Current Deal Judge',
    metricTimingLow: 'At All-Time Low',
    metricTimingNearPrefix: 'Near Low (Diff ',
    metricTimingAvg: 'Average Sale Price',
    metricSeason: 'Deal Window / Peak Season',
    tooltipOffPrefix: '-',
    tooltipRegular: 'MSRP',
    seasonFixed: 'At MSRP',
    seasonOffSuffix: '% OFF',
    cartTitle: 'Deal Bag',
    cartSubDesc: 'Review estimated total for plugins in your deal bag.',
    cartTotalLabel: 'Total',
    cartClear: 'Clear',
    cartClose: 'Close',
    cartEmpty: 'Your deal bag is empty.',
    cartItemStore: 'Store',
    cartItemRemove: 'Remove',
    noDeals: 'No matching deals found.',
    noSavedDeals: 'No saved deals yet.',
    footerDisclosure: 'Affiliate Disclosure: PlugAzit may earn a commission from qualifying purchases made through links on this site at no extra cost to you.',
    footerTerms: 'Terms of Service',
    footerPrivacy: 'Privacy Policy',
    footerInquiry: 'Contact Admin'
  },
  ja: {
    heroSub: '厳選VSTプラグインセール・フリー音源・プロデューサー向け情報',
    catAll: 'すべて',
    catMixing: 'ミックス / マスタリング',
    catSynth: 'シンセ / 音源',
    catFx: 'エフェクト',
    catFree: '無料配布',
    catAffiliate: '提携・セール掲載',
    searchPlaceholder: 'プラグイン名・ブランド・キーワード検索...',
    sortRecommended: 'おすすめ順',
    sortPriceLow: '価格が安い順',
    sortPriceHigh: '価格が高い順',
    sortDiscountHigh: '割引率が高い順',
    sortEndingSoon: '終了間近順',
    viewCard: 'カード表示',
    viewList: 'リスト表示',
    buyCta: '公式ストアへ移動',
    expiredCta: 'セール終了',
    freeBadge: '無料配布 (Freeware)',
    freeShort: '無料',
    periodExpired: 'プロモーション終了',
    periodPerpetual: '常時無料配布',
    periodToday: '本日終了 (D-1)',
    periodUrgentPrefix: 'まもなく終了 (D-',
    periodNormalPrefix: '終了まであと D-',
    badgeExpired: '終了',
    badgePerpetual: '常時無料',
    badgeToday: '残り1日',
    badgeUrgentPrefix: '残 D-',
    badgeNormalPrefix: '残 D-',
    detailStoreCta: '公式ストア購入ページへ',
    detailExpiredCta: 'プロモーション終了',
    ytTitle: 'YouTubeでサウンドデモやレビューを検索',
    ytQueryPrefix: '検索ワード: ',
    ytBtn: 'YouTubeで検索 →',
    phTitle: '年別・シーズン別 セール価格推移 (2024 — 2026)',
    phDesc: '各シーズンポイントにカーソルを合わせるかタップすると当時のセール価格を確認できます。',
    phAllRange: '全期間',
    ph1yRange: '直近1年',
    metricMsrp: '通常価格 (MSRP)',
    metricLow: '過去最安値',
    metricLowSubPrefix: '最大 ',
    metricCurrent: '現在の価格評価',
    metricTimingLow: '過去最安値水準',
    metricTimingNearPrefix: '最安値圏 (差額 ',
    metricTimingAvg: '平均セール価格',
    metricSeason: '終了時期 / 主要セール期',
    tooltipOffPrefix: '-',
    tooltipRegular: '通常価格',
    seasonFixed: '通常価格',
    seasonOffSuffix: '% OFF',
    cartTitle: 'Deal Bag',
    cartSubDesc: '選択したプラグインセールの合計目安を確認できます。',
    cartTotalLabel: '合計',
    cartClear: '空にする',
    cartClose: '閉じる',
    cartEmpty: 'リストは空です。',
    cartItemStore: 'ストア',
    cartItemRemove: '削除',
    noDeals: '該当するセールがありません。',
    noSavedDeals: '保存されたアイテムはありません。',
    footerDisclosure: 'Affiliate Disclosure: PlugAzit may earn a commission from qualifying purchases made through links on this site at no extra cost to you.',
    footerTerms: '利用規約',
    footerPrivacy: 'プライバシーポリシー',
    footerInquiry: '管理者へ問い合わせ'
  },
  zh: {
    heroSub: '精選 VST 外掛優惠、免費音源與音樂製作人社群',
    catAll: '全部',
    catMixing: '混音 / 母帶',
    catSynth: '合成器 / 音源',
    catFx: '效果器',
    catFree: '免費下載',
    catAffiliate: '品牌合作洽談',
    searchPlaceholder: '搜尋外掛名稱、品牌、關鍵字...',
    sortRecommended: '精選排序',
    sortPriceLow: '價格由低到高',
    sortPriceHigh: '價格由高到低',
    sortDiscountHigh: '折扣幅度最高',
    sortEndingSoon: '即將截止',
    viewCard: '卡片檢視',
    viewList: '清單檢視',
    buyCta: '前往官方商店',
    expiredCta: '優惠已結束',
    freeBadge: '免費下載 (Freeware)',
    freeShort: '免費',
    periodExpired: '促銷已結束',
    periodPerpetual: '永久免費提供',
    periodToday: '今日截止 (D-1)',
    periodUrgentPrefix: '即將截止 (D-',
    periodNormalPrefix: '距離截止 D-',
    badgeExpired: '已結束',
    badgePerpetual: '永久免費',
    badgeToday: '剩 1 天',
    badgeUrgentPrefix: '剩 D-',
    badgeNormalPrefix: '剩 D-',
    detailStoreCta: '前往官方購買頁面',
    detailExpiredCta: '促銷已結束',
    ytTitle: '前往 YouTube 搜尋音色示範與評測',
    ytQueryPrefix: '搜尋關鍵字: ',
    ytBtn: '開啟 YouTube 搜尋 →',
    phTitle: '歷年與季節折扣價格走勢 (2024 — 2026)',
    phDesc: '滑鼠移至或點擊各季節節點即可查看當時優惠價格，小螢幕可左右滑動。',
    phAllRange: '全部期間',
    ph1yRange: '近一年',
    metricMsrp: '官方定價 (MSRP)',
    metricLow: '歷史最低價',
    metricLowSubPrefix: '最高 ',
    metricCurrent: '目前價格評估',
    metricTimingLow: '已達歷史最低價',
    metricTimingNearPrefix: '接近最低價 (價差 ',
    metricTimingAvg: '平均特價',
    metricSeason: '截止時間 / 主要檔期',
    tooltipOffPrefix: '-',
    tooltipRegular: '定價',
    seasonFixed: '維持定價',
    seasonOffSuffix: '% OFF',
    cartTitle: 'Deal Bag',
    cartSubDesc: '查看已選外掛優惠的預估總金額。',
    cartTotalLabel: '合計',
    cartClear: '清空',
    cartClose: '關閉',
    cartEmpty: '目前沒有已選項目。',
    cartItemStore: '商店',
    cartItemRemove: '移除',
    noDeals: '沒有符合條件的優惠。',
    noSavedDeals: '尚無收藏項目。',
    footerDisclosure: 'Affiliate Disclosure: PlugAzit may earn a commission from qualifying purchases made through links on this site at no extra cost to you.',
    footerTerms: '服務條款',
    footerPrivacy: '隱私權政策',
    footerInquiry: '聯繫管理員'
  }
};

function t(key) {
  const dict = I18N_DICT[currentLocale] || I18N_DICT.ko;
  return dict[key] !== undefined ? dict[key] : (I18N_DICT.ko[key] || key);
}

function loadCachedFxRates() {
  try {
    const raw = localStorage.getItem(FX_CACHE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.timestamp !== 'number' || !parsed.rates) return null;
    if (Date.now() - parsed.timestamp > FX_CACHE_TTL_MS) return null;
    const krw = Number(parsed.rates.KRW);
    const jpy = Number(parsed.rates.JPY);
    const twd = Number(parsed.rates.TWD);
    if ([krw, jpy, twd].some(n => !Number.isFinite(n) || n <= 0)) return null;
    return { USD: 1, KRW: krw, JPY: jpy, TWD: twd };
  } catch (e) {
    return null;
  }
}

async function syncFxRatesWithCache() {
  const cached = loadCachedFxRates();
  if (cached) {
    currentFxRates = { ...cached };
    return currentFxRates;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch('https://open.er-api.com/v6/latest/USD', { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) throw new Error('FX fetch failed');
    const json = await res.json();
    const r = json?.rates || {};
    const krw = Number(r.KRW);
    const jpy = Number(r.JPY);
    const twd = Number(r.TWD);
    if ([krw, jpy, twd].every(n => Number.isFinite(n) && n > 0)) {
      currentFxRates = { USD: 1, KRW: krw, JPY: jpy, TWD: twd };
      try {
        localStorage.setItem(FX_CACHE_STORAGE_KEY, JSON.stringify({
          timestamp: Date.now(),
          rates: currentFxRates
        }));
      } catch (e) {}
    }
  } catch (e) {
    currentFxRates = { ...FALLBACK_FX_RATES };
  }
  return currentFxRates;
}

function formatConvertedAmount(usdAmount, currency = currentCurrency) {
  const safeUsd = Number(usdAmount);
  const baseUsd = Number.isFinite(safeUsd) && safeUsd >= 0 ? safeUsd : 0;
  if (baseUsd === 0) {
    return t('freeBadge');
  }

  if (currency === 'USD') {
    const formatted = Number.isInteger(baseUsd) ? baseUsd.toLocaleString('en-US') : baseUsd.toFixed(2);
    return `$${formatted} USD`;
  }
  if (currency === 'KRW') {
    const rate = Number(currentFxRates.KRW) > 0 ? currentFxRates.KRW : FALLBACK_FX_RATES.KRW;
    const val = Math.round(baseUsd * rate);
    return `약 ₩${val.toLocaleString('ko-KR')}`;
  }
  if (currency === 'JPY') {
    const rate = Number(currentFxRates.JPY) > 0 ? currentFxRates.JPY : FALLBACK_FX_RATES.JPY;
    const val = Math.round(baseUsd * rate);
    return `約 ¥${val.toLocaleString('ja-JP')}`;
  }
  const rate = Number(currentFxRates.TWD) > 0 ? currentFxRates.TWD : FALLBACK_FX_RATES.TWD;
  const val = Math.round(baseUsd * rate);
  return `約 NT$${val.toLocaleString('zh-Hant-TW')}`;
}

function formatPrimaryPriceText(usdAmount, currency = currentCurrency) {
  const safeUsd = Number(usdAmount);
  const baseUsd = Number.isFinite(safeUsd) && safeUsd >= 0 ? safeUsd : 0;
  if (baseUsd === 0) {
    return t('freeShort');
  }
  if (currency === 'USD') {
    return Number.isInteger(baseUsd) ? `$${baseUsd.toLocaleString('en-US')}` : `$${baseUsd.toFixed(2)}`;
  }
  if (currency === 'KRW') {
    const rate = Number(currentFxRates.KRW) > 0 ? currentFxRates.KRW : FALLBACK_FX_RATES.KRW;
    return `₩${Math.round(baseUsd * rate).toLocaleString('ko-KR')}`;
  }
  if (currency === 'JPY') {
    const rate = Number(currentFxRates.JPY) > 0 ? currentFxRates.JPY : FALLBACK_FX_RATES.JPY;
    return `¥${Math.round(baseUsd * rate).toLocaleString('ja-JP')}`;
  }
  const rate = Number(currentFxRates.TWD) > 0 ? currentFxRates.TWD : FALLBACK_FX_RATES.TWD;
  return `NT$${Math.round(baseUsd * rate).toLocaleString('zh-Hant-TW')}`;
}

function formatSecondaryPriceText(usdAmount, currency = currentCurrency) {
  const safeUsd = Number(usdAmount);
  const baseUsd = Number.isFinite(safeUsd) && safeUsd >= 0 ? safeUsd : 0;
  if (baseUsd === 0) {
    return t('freeBadge');
  }
  if (currency === 'USD') {
    const krwRate = Number(currentFxRates.KRW) > 0 ? currentFxRates.KRW : FALLBACK_FX_RATES.KRW;
    return `약 ₩${Math.round(baseUsd * krwRate).toLocaleString('ko-KR')}`;
  }
  const usdStr = Number.isInteger(baseUsd) ? `$${baseUsd.toLocaleString('en-US')}` : `$${baseUsd.toFixed(2)}`;
  return `${formatConvertedAmount(baseUsd, currency)} (${usdStr})`;
}

function applyLocaleStaticUI() {
  document.documentElement.lang = currentLocale === 'zh' ? 'zh-Hant' : currentLocale;
  document.querySelectorAll('.locale-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.locale === currentLocale);
  });

  const heroSub = document.getElementById('heroSubDescText');
  if (heroSub) heroSub.textContent = t('heroSub');

  const dealChips = document.querySelectorAll('#dealsView .main-cat-bar .cat-chip');
  if (dealChips[0]) dealChips[0].textContent = t('catAll');
  if (dealChips[1]) dealChips[1].textContent = t('catMixing');
  if (dealChips[2]) dealChips[2].textContent = t('catSynth');
  if (dealChips[3]) dealChips[3].textContent = t('catFx');
  if (dealChips[4]) dealChips[4].textContent = t('catFree');
  const affChip = document.querySelector('#dealsView .main-cat-bar .cat-chip.affiliate');
  if (affChip) affChip.textContent = t('catAffiliate');

  const searchInput = document.getElementById('dealSearchKeyword');
  if (searchInput) searchInput.placeholder = t('searchPlaceholder');

  const sortSelect = document.getElementById('dealSortOption');
  if (sortSelect && sortSelect.options.length >= 5) {
    sortSelect.options[0].textContent = t('sortRecommended');
    sortSelect.options[1].textContent = t('sortPriceLow');
    sortSelect.options[2].textContent = t('sortPriceHigh');
    sortSelect.options[3].textContent = t('sortDiscountHigh');
    sortSelect.options[4].textContent = t('sortEndingSoon');
  }

  const cardBtn = document.getElementById('btnCardView');
  const listBtn = document.getElementById('btnListView');
  if (cardBtn) cardBtn.textContent = t('viewCard');
  if (listBtn) listBtn.textContent = t('viewList');

  const cartTitle = document.getElementById('cartModalTitle');
  const cartSubDesc = document.getElementById('cartModalSubDesc');
  const cartTotalLabel = document.getElementById('cartTotalLabel');
  const btnClearCart = document.getElementById('btnClearCart');
  const btnCloseCart = document.getElementById('btnCloseCart');
  if (cartTitle) cartTitle.textContent = t('cartTitle');
  if (cartSubDesc) cartSubDesc.textContent = t('cartSubDesc');
  if (cartTotalLabel) cartTotalLabel.textContent = t('cartTotalLabel');
  if (btnClearCart) btnClearCart.textContent = t('cartClear');
  if (btnCloseCart) btnCloseCart.textContent = t('cartClose');

  const footerDisclosure = document.getElementById('footerAffiliateText');
  const footerBtnTerms = document.getElementById('footerBtnTerms');
  const footerBtnPrivacy = document.getElementById('footerBtnPrivacy');
  const footerBtnInquiry = document.getElementById('footerBtnInquiry');
  if (footerDisclosure) footerDisclosure.textContent = t('footerDisclosure');
  if (footerBtnTerms) footerBtnTerms.textContent = t('footerTerms');
  if (footerBtnPrivacy) footerBtnPrivacy.textContent = t('footerPrivacy');
  if (footerBtnInquiry) footerBtnInquiry.textContent = t('footerInquiry');
}

function setLocaleCurrency(locale, currency, el) {
  const nextLocale = I18N_DICT[locale] ? locale : 'ko';
  const nextCurrency = LOCALE_TO_CURRENCY[nextLocale] || currency || 'KRW';
  currentLocale = nextLocale;
  currentCurrency = nextCurrency;
  try {
    localStorage.setItem(LOCALE_STORAGE_KEY, JSON.stringify({ locale: currentLocale, currency: currentCurrency }));
  } catch (e) {}
  if (el) {
    document.querySelectorAll('.locale-btn').forEach(b => b.classList.remove('active'));
    el.classList.add('active');
  }
  applyLocaleStaticUI();
  renderDeals();
  if (currentOpenDealId && document.getElementById('dealDetailModal')?.classList.contains('active')) {
    openDealDetailModal(currentOpenDealId, true);
  }
  if (document.getElementById('cartModal')?.classList.contains('active')) {
    renderCartModalContent();
  }
  if (currentActivePage === 'mypage') {
    fetchMyActivityPosts();
  }
}

if (typeof window.supabase !== 'undefined' && window.supabase.createClient) {
  supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
}

/* ============================================================================
   [SECTION 02] 보안, 텍스트 파싱, 통화 포맷 및 에디터 유틸리티 (Security, FX & Utils)
   ============================================================================ */
function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  const div = document.createElement('div');
  div.textContent = String(str);
  return div.innerHTML;
}

function sanitizeUrl(url) {
  if (!url) return '#';
  const trimmed = String(url).trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed : '#';
}

function getHeartIconSvg(filled = false) {
  const fillAttr = filled ? 'currentColor' : 'none';
  return `<svg width="14" height="14" viewBox="0 0 24 24" fill="${fillAttr}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block;"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>`;
}

function getCartIconSvg(added = false) {
  const pathMarkup = added
    ? `<polyline points="20 6 9 17 4 12"></polyline>`
    : `<circle cx="9" cy="21" r="1"></circle><circle cx="20" cy="21" r="1"></circle><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path>`;
  return `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block;">${pathMarkup}</svg>`;
}

function isDealExpired(deal) {
  if (!deal) return false;
  if (deal.discountPrice === 0 || Number(deal.daysLeft) >= 90) return false;
  if (deal.expiresAt) {
    const expTime = new Date(deal.expiresAt).getTime();
    if (!Number.isNaN(expTime) && Date.now() > expTime) return true;
  }
  return Number(deal.daysLeft) < 0;
}

function getDealPeriodInfo(deal) {
  if (isDealExpired(deal)) {
    return { label: t('periodExpired'), badge: t('badgeExpired'), urgent: false, expired: true };
  }
  const days = Number(deal.daysLeft) || 0;
  if (deal.discountPrice === 0 || days >= 90) {
    return { label: t('periodPerpetual'), badge: t('badgePerpetual'), urgent: false, expired: false };
  }
  if (days <= 1) {
    return { label: t('periodToday'), badge: t('badgeToday'), urgent: true, expired: false };
  }
  if (days <= 3) {
    return { label: `${t('periodUrgentPrefix')}${days})`, badge: `${t('badgeUrgentPrefix')}${days}`, urgent: true, expired: false };
  }
  return { label: `${t('periodNormalPrefix')}${days}`, badge: `${t('badgeNormalPrefix')}${days}`, urgent: false, expired: false };
}

function getDealBadgeLabel(deal) {
  if (!deal) return '';
  if (deal.discountPrice === 0) return t('freeShort');
  return deal.discountRate || `${deal.discountRateNum || 0}% OFF`;
}

function isValidProductImageUrl(url, deal = null) {
  const s = String(url || '').trim();
  if (!/^https?:\/\//i.test(s)) return false;
  const low = s.toLowerCase();
  if (low.includes('plugazit.png')) return false;
  if (/(favicon|avatar|og-default|share-image|gradient|backdrop|\.svg(\?|$))/i.test(low)) return false;
  if (deal && /komplete/i.test(String(deal.title || '')) && /(gradient|mesh|abstract-bg|blur)/i.test(low)) return false;
  if (deal && /bundle/i.test(String(deal.title || '')) && /(devil-?loc)/i.test(low)) return false;
  return true;
}

function renderSafeContent(rawText) {
  let safe = escapeHtml(rawText);
  safe = safe.replace(/\*\*([\s\S]+?)\*\*/g, '<b style="font-weight:800;">$1</b>');
  safe = safe.replace(/\[밑줄\]([\s\S]+?)\[\/밑줄\]/g, '<u style="text-underline-offset:4px;">$1</u>');
  safe = safe.replace(/\*{4}([^\n]+)/g, '<b style="font-weight:800;">$1</b>');
  safe = safe.replace(/\[밑줄\]\[\/밑줄\]([^\n]+)/g, '<u style="text-underline-offset:4px;">$1</u>');
  safe = safe.replace(/\*{4}/g, '').replace(/\[밑줄\]\[\/밑줄\]/g, '');
  safe = safe.replace(/\[색상[^\]]*\]|\[\/색상\]|\[형광펜[^\]]*\]|\[\/형광펜\]/g, '');

  safe = safe.replace(/!\[이미지첨부\]\((https?:\/\/[^\s)]+)\)/g, '<img src="$1" alt="첨부 이미지" referrerpolicy="no-referrer" style="max-width:100%; border-radius:8px; margin:0.8rem 0; display:block;">');
  safe = safe.replace(/\[(동영상링크|오디오링크|링크)\]\((https?:\/\/[^\s)]+)\)/g, function(match, label, url) {
    if (/soundcloud\.com\//i.test(url)) {
      const scUrl = encodeURIComponent(url);
      return `<div class="inline-media-box"><iframe width="100%" height="166" scrolling="no" frameborder="no" allow="autoplay" src="https://w.soundcloud.com/player/?url=${scUrl}&color=%23d96b6b&auto_play=false&show_comments=true"></iframe></div>`;
    }
    if (/\.(mp3|wav|ogg|flac|m4a)(\?.*)?$/i.test(url)) {
      return `<div class="inline-media-box"><div style="font-size:0.76rem; color:var(--sale-red); font-weight:600;">오디오 트랙 미리듣기</div><audio controls preload="metadata" src="${url}"></audio></div>`;
    }
    return `<a href="${url}" target="_blank" rel="noopener noreferrer" style="color:var(--sale-red); text-decoration:underline; font-weight:600;">[${label} 열기]</a>`;
  });
  return safe;
}

function serializeWysiwygEditor(rootEl) {
  if (!rootEl) return '';
  function walk(node) {
    if (node.nodeType === Node.TEXT_NODE) return node.nodeValue || '';
    if (node.nodeType !== Node.ELEMENT_NODE) return '';
    const tag = node.tagName.toLowerCase();
    if (tag === 'br') return '\n';

    let inner = '';
    node.childNodes.forEach(child => {
      inner += walk(child);
    });

    if (tag === 'b' || tag === 'strong') {
      return inner ? `**${inner}**` : '';
    }
    if (tag === 'u') {
      return inner ? `[밑줄]${inner}[/밑줄]` : '';
    }
    if (tag === 'div' || tag === 'p') {
      const prev = node.previousSibling;
      const prefix = prev ? '\n' : '';
      return prefix + inner;
    }
    return inner;
  }

  return walk(rootEl)
    .replace(/\u200B/g, '')
    .replace(/\u00A0/g, ' ')
    .replace(/\r\n/g, '\n')
    .replace(/\n{4,}/g, '\n\n\n')
    .trim();
}

function storedTextToWysiwygHtml(rawText) {
  if (!rawText) return '';
  let html = escapeHtml(rawText);
  html = html.replace(/\*\*([\s\S]+?)\*\*/g, '<b>$1</b>');
  html = html.replace(/\[밑줄\]([\s\S]+?)\[\/밑줄\]/g, '<u>$1</u>');
  html = html.replace(/\[색상[^\]]*\]|\[\/색상\]|\[형광펜[^\]]*\]|\[\/형광펜\]/g, '');
  html = html.replace(/\n/g, '<br>');
  return html;
}

const activeLocks = new Set();
async function withSubmitLock(lockKey, btnEl, asyncFn) {
  if (activeLocks.has(lockKey)) return;
  activeLocks.add(lockKey);
  const origText = btnEl ? btnEl.innerText : '';
  if (btnEl) { btnEl.disabled = true; btnEl.innerText = '처리 중...'; }
  try { await asyncFn(); }
  finally {
    activeLocks.delete(lockKey);
    if (btnEl) { btnEl.disabled = false; btnEl.innerText = origText; }
  }
}

/* ============================================================================
   [SECTION 03] 로컬 스토리지 & 멀티 디바이스 실시간 동기화 (Storage & Cloud Sync)
   ============================================================================ */
const DELETED_POSTS_STORAGE_KEY = 'plugazit_deleted_post_ids_v1';
const DELETED_DEALS_STORAGE_KEY = 'plugazit_deleted_deal_ids_v1';
const SAVED_DEALS_STORAGE_KEY = 'plugazit_saved_deal_ids_v1';
const SCRAPPED_POSTS_STORAGE_KEY = 'plugazit_scrapped_post_ids_v1';
const CART_ITEMS_STORAGE_PREFIX = 'plugazit_cart_deal_ids_v1_';
const PREFS_UPDATED_AT_KEY = 'plugazit_prefs_updated_at_v1';
const POST_META_STORAGE_KEY = 'plugazit_post_meta_v1';
const LOCAL_COMMENTS_STORAGE_KEY = 'plugazit_local_comments_v1';
const LOCAL_REPORTS_STORAGE_KEY = 'plugazit_local_reports_v1';
const LOCAL_INQUIRIES_STORAGE_KEY = 'plugazit_local_inquiries_v1';

function getCurrentCartStorageKey() {
  const accountKey = currentUser?.id ? String(currentUser.id) : (currentUser?.email ? currentUser.email.toLowerCase() : 'guest');
  return `${CART_ITEMS_STORAGE_PREFIX}${accountKey}`;
}

function getCartDealIds() {
  return getDeletedIds(getCurrentCartStorageKey());
}

function saveCartDealIds(list) {
  try {
    localStorage.setItem(getCurrentCartStorageKey(), JSON.stringify(list));
  } catch (e) {}
}

function updateCartCountBadge() {
  const badgeEl = document.getElementById('cartCountBadge');
  if (!badgeEl) return;
  const deletedDealIds = getDeletedIds(DELETED_DEALS_STORAGE_KEY);
  const validIds = getCartDealIds().filter(id => !deletedDealIds.includes(String(id)) && dealsData.some(d => String(d.id) === String(id)));
  badgeEl.innerText = validIds.length;
}

function toggleCartDeal(dealId, event) {
  if (event) event.stopPropagation();
  const list = getCartDealIds();
  const strId = String(dealId);
  const idx = list.indexOf(strId);
  if (idx >= 0) list.splice(idx, 1);
  else list.push(strId);
  saveCartDealIds(list);
  updateCartCountBadge();
  renderDeals();
  if (String(currentOpenDealId) === strId) {
    openDealDetailModal(dealId, true);
  }
  const cartModal = document.getElementById('cartModal');
  if (cartModal && cartModal.classList.contains('active')) {
    renderCartModalContent();
  }
}

function clearCartItems() {
  saveCartDealIds([]);
  updateCartCountBadge();
  renderDeals();
  renderCartModalContent();
}

function openCartModal() {
  renderCartModalContent();
  openModal('cartModal');
}

function renderCartModalContent() {
  const listEl = document.getElementById('cartItemsList');
  const totalEl = document.getElementById('cartTotalPriceText');
  if (!listEl || !totalEl) return;

  const deletedDealIds = getDeletedIds(DELETED_DEALS_STORAGE_KEY);
  const cartIds = getCartDealIds().filter(id => !deletedDealIds.includes(String(id)));
  const items = cartIds
    .map(id => dealsData.find(d => String(d.id) === String(id)))
    .filter(Boolean);

  if (items.length === 0) {
    listEl.innerHTML = `<div style="padding:1.4rem; text-align:center; color:var(--text-secondary); font-size:0.86rem; background:var(--bg-color); border:1px solid var(--silver-hairline); border-radius:3px;">${escapeHtml(t('cartEmpty'))}</div>`;
    totalEl.innerText = formatPrimaryPriceText(0, currentCurrency);
    return;
  }

  const totalUsd = items.reduce((sum, d) => sum + (Number(d.discountPrice) || 0), 0);
  totalEl.innerText = totalUsd === 0 ? t('freeBadge') : formatConvertedAmount(totalUsd, currentCurrency);

  listEl.innerHTML = items.map(d => {
    const safeDealId = typeof d.id === 'string' ? `'${d.id}'` : d.id;
    const safeStoreUrl = sanitizeUrl(d.storeUrl);
    return `
      <div style="display:flex; justify-content:space-between; align-items:center; gap:0.8rem; padding:0.8rem 1rem; background:var(--bg-color); border:1px solid var(--silver-hairline); border-radius:3px;">
        <div style="min-width:0; flex:1; cursor:pointer;" onclick="closeModal('cartModal'); openDealDetailModal(${safeDealId});">
          <div style="font-size:0.72rem; color:var(--text-secondary); font-weight:600; text-transform:uppercase;">${escapeHtml(d.brand)} · <span style="color:var(--sale-red);">${escapeHtml(getDealBadgeLabel(d))}</span></div>
          <div style="font-size:0.95rem; font-weight:700; color:var(--text-primary); margin:0.12rem 0;">${escapeHtml(d.title)}</div>
          <div style="font-size:0.84rem; color:var(--sale-red); font-weight:600; font-variant-numeric:tabular-nums;">${escapeHtml(formatPrimaryPriceText(d.discountPrice, currentCurrency))}</div>
        </div>
        <div style="display:flex; gap:0.4rem; flex-shrink:0;">
          <a href="${escapeHtml(safeStoreUrl)}" target="_blank" rel="noopener noreferrer" class="nav-btn" style="padding:0.35rem 0.65rem; font-size:0.76rem; text-decoration:none;">${escapeHtml(t('cartItemStore'))}</a>
          <button type="button" class="nav-btn danger-outline-btn" style="padding:0.35rem 0.65rem; font-size:0.76rem;" onclick="toggleCartDeal(${safeDealId}, event)">${escapeHtml(t('cartItemRemove'))}</button>
        </div>
      </div>
    `;
  }).join('');
}

function getDeletedIds(storageKey) {
  try { const raw = localStorage.getItem(storageKey); return raw ? JSON.parse(raw) : []; } catch (e) { return []; }
}
function markIdAsDeleted(storageKey, id) {
  try {
    const list = getDeletedIds(storageKey);
    const strId = String(id);
    if (!list.includes(strId)) { list.push(strId); localStorage.setItem(storageKey, JSON.stringify(list)); }
  } catch (e) {}
}

async function syncUserPreferencesToCloud() {
  if (!supabaseClient || !currentUser) return;
  try {
    const savedDeals = getSavedDealIds();
    const scrappedPosts = getScrappedPostIds();
    const nowTs = Date.now();
    localStorage.setItem(PREFS_UPDATED_AT_KEY, String(nowTs));
    await supabaseClient.auth.updateUser({
      data: {
        saved_deals: savedDeals,
        scrapped_posts: scrappedPosts,
        prefs_updated_at: nowTs
      }
    });
  } catch (e) {}
}

function applyCloudPreferencesFromUser(user) {
  if (!user || !user.user_metadata) return false;
  let changed = false;
  try {
    const cloudTs = Number(user.user_metadata.prefs_updated_at) || 0;
    const localTs = Number(localStorage.getItem(PREFS_UPDATED_AT_KEY)) || 0;
    const cloudDeals = user.user_metadata.saved_deals;
    const cloudScraps = user.user_metadata.scrapped_posts;

    if (cloudTs > 0 && cloudTs >= localTs) {
      if (Array.isArray(cloudDeals)) {
        const nextDeals = JSON.stringify(cloudDeals.map(String));
        if (localStorage.getItem(SAVED_DEALS_STORAGE_KEY) !== nextDeals) {
          localStorage.setItem(SAVED_DEALS_STORAGE_KEY, nextDeals);
          changed = true;
        }
      }
      if (Array.isArray(cloudScraps)) {
        const nextScraps = JSON.stringify(cloudScraps.map(String));
        if (localStorage.getItem(SCRAPPED_POSTS_STORAGE_KEY) !== nextScraps) {
          localStorage.setItem(SCRAPPED_POSTS_STORAGE_KEY, nextScraps);
          changed = true;
        }
      }
      localStorage.setItem(PREFS_UPDATED_AT_KEY, String(cloudTs));
    } else if (cloudTs === 0) {
      if (Array.isArray(cloudDeals)) {
        const mergedDeals = Array.from(new Set([...getSavedDealIds(), ...cloudDeals.map(String)]));
        localStorage.setItem(SAVED_DEALS_STORAGE_KEY, JSON.stringify(mergedDeals));
        changed = true;
      }
      if (Array.isArray(cloudScraps)) {
        const mergedScraps = Array.from(new Set([...getScrappedPostIds(), ...cloudScraps.map(String)]));
        localStorage.setItem(SCRAPPED_POSTS_STORAGE_KEY, JSON.stringify(mergedScraps));
        changed = true;
      }
    }
  } catch (e) {}
  return changed;
}

async function pullLatestCloudPreferences() {
  if (!supabaseClient || !currentUser) return;
  try {
    const { data, error } = await supabaseClient.auth.getUser();
    if (!error && data?.user) {
      currentUser = data.user;
      const changed = applyCloudPreferencesFromUser(data.user);
      if (changed) {
        updateSavedDealCountBadge();
        updateScrappedPostCountBadge();
        updateCartCountBadge();
        if (currentActivePage === 'deals') renderDeals();
        if (currentActivePage === 'community') renderCommunityPosts();
        if (currentActivePage === 'mypage') fetchMyActivityPosts();
      }
    }
  } catch (e) {}
}

function startRealtimePreferenceSync() {
  if (realtimePrefSyncTimer) clearInterval(realtimePrefSyncTimer);
  window.addEventListener('focus', pullLatestCloudPreferences);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') pullLatestCloudPreferences();
  });
  realtimePrefSyncTimer = setInterval(() => {
    if (document.visibilityState === 'visible' && currentUser) {
      pullLatestCloudPreferences();
    }
  }, 4000);
}

function getSavedDealIds() { return getDeletedIds(SAVED_DEALS_STORAGE_KEY); }
function toggleSaveDeal(dealId, event) {
  if (event) event.stopPropagation();
  try {
    const list = getSavedDealIds();
    const strId = String(dealId);
    const idx = list.indexOf(strId);
    if (idx >= 0) list.splice(idx, 1); else list.push(strId);
    localStorage.setItem(SAVED_DEALS_STORAGE_KEY, JSON.stringify(list));
    localStorage.setItem(PREFS_UPDATED_AT_KEY, String(Date.now()));
    updateSavedDealCountBadge();
    renderDeals();
    if (String(currentOpenDealId) === strId) {
      openDealDetailModal(dealId, true);
    }
    if (currentActivePage === 'mypage') fetchMyActivityPosts();
    syncUserPreferencesToCloud();
  } catch (e) {}
}
function updateSavedDealCountBadge() {
  const el = document.getElementById('savedDealCount');
  if (!el) return;
  const deletedDealIds = getDeletedIds(DELETED_DEALS_STORAGE_KEY);
  const validSaved = getSavedDealIds().filter(id => !deletedDealIds.includes(String(id)) && dealsData.some(d => String(d.id) === String(id)));
  el.innerText = validSaved.length;
}

function getScrappedPostIds() { return getDeletedIds(SCRAPPED_POSTS_STORAGE_KEY); }
function toggleScrapPost(postId, event) {
  if (event) event.stopPropagation();
  try {
    const list = getScrappedPostIds();
    const strId = String(postId);
    const idx = list.indexOf(strId);
    if (idx >= 0) list.splice(idx, 1); else list.push(strId);
    localStorage.setItem(SCRAPPED_POSTS_STORAGE_KEY, JSON.stringify(list));
    localStorage.setItem(PREFS_UPDATED_AT_KEY, String(Date.now()));
    updateScrappedPostCountBadge();
    const btn = document.getElementById('btnPostScrap');
    if (btn) {
      const nowScrapped = list.includes(strId);
      btn.classList.toggle('voted', nowScrapped);
      btn.innerText = nowScrapped ? '스크랩됨' : '+ 스크랩';
    }
    if (currentCommCat === 'scrapped') renderCommunityPosts();
    if (currentActivePage === 'mypage') fetchMyActivityPosts();
    syncUserPreferencesToCloud();
  } catch (e) {}
}
function updateScrappedPostCountBadge() {
  const el = document.getElementById('scrappedPostCount');
  if (!el) return;
  const deletedIds = getDeletedIds(DELETED_POSTS_STORAGE_KEY);
  const valid = getScrappedPostIds().filter(id => !deletedIds.includes(String(id)));
  el.innerText = valid.length;
}
function getLocalReportsList() {
  try { const raw = localStorage.getItem(LOCAL_REPORTS_STORAGE_KEY); return raw ? JSON.parse(raw) : []; } catch (e) { return []; }
}
function saveLocalReportsList(list) {
  try { localStorage.setItem(LOCAL_REPORTS_STORAGE_KEY, JSON.stringify(list)); } catch (e) {}
}
function getLocalInquiriesList() {
  try { const raw = localStorage.getItem(LOCAL_INQUIRIES_STORAGE_KEY); return raw ? JSON.parse(raw) : []; } catch (e) { return []; }
}
function saveLocalInquiriesList(list) {
  try { localStorage.setItem(LOCAL_INQUIRIES_STORAGE_KEY, JSON.stringify(list)); } catch (e) {}
}
function getPostMetaMap() {
  try { const raw = localStorage.getItem(POST_META_STORAGE_KEY); return raw ? JSON.parse(raw) : {}; } catch (e) { return {}; }
}
function savePostMetaMap(map) {
  try { localStorage.setItem(POST_META_STORAGE_KEY, JSON.stringify(map)); } catch (e) {}
}
function getPostStats(post) {
  const map = getPostMetaMap();
  const meta = map[String(post.id)] || {};
  const views = (Number(post.views) || 0) + (Number(meta.extraViews) || 0);
  const likes = (Number(post.likes_count) || 0) + (Number(meta.extraLikes) || 0);
  const voted = Boolean(meta.voted);
  const daw = post.author_daw || meta.daw || '';
  const pluginTag = post.plugin_tag || meta.pluginTag || '';
  return { views, likes, voted, daw, pluginTag, editedTitle: meta.editedTitle, editedContent: meta.editedContent, editedCategory: meta.editedCategory };
}
function getLocalCommentsMap() {
  try { const raw = localStorage.getItem(LOCAL_COMMENTS_STORAGE_KEY); return raw ? JSON.parse(raw) : {}; } catch (e) { return {}; }
}
function saveLocalCommentsMap(map) {
  try { localStorage.setItem(LOCAL_COMMENTS_STORAGE_KEY, JSON.stringify(map)); } catch (e) {}
}

/* ============================================================================
   [SECTION 04] 페이지 라우팅, 히스토리(뒤로가기) & 모달 제어 (Navigation & Modals)
   ============================================================================ */
function togglePasswordVisibility(inputId, btnEl) {
  const input = document.getElementById(inputId);
  if (!input) return;
  if (input.type === 'password') { input.type = 'text'; btnEl.innerText = '숨기기'; }
  else { input.type = 'password'; btnEl.innerText = '보기'; }
}
function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme');
  const next = current === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  try { localStorage.setItem('plugazit_theme', next); } catch (e) {}
}
function resetToHome() {
  currentMainCat = 'all';
  currentSubCat = '';
  document.getElementById('dealSearchKeyword').value = '';
  document.getElementById('dealSortOption').value = 'recommended';
  const allBtn = document.getElementById('btnMainCatAll');
  if (allBtn) {
    document.querySelectorAll('#dealsView .main-cat-bar .cat-chip').forEach(c => c.classList.remove('active'));
    allBtn.classList.add('active');
  }
  renderSubCategories();
  renderDeals();
  showPage('deals');
}
function isUserAdmin(user) {
  const role = user?.app_metadata?.role || user?.user_metadata?.role || '';
  if (String(role).toLowerCase() === 'admin') return true;
  return Boolean(user && user.email && ADMIN_EMAILS.includes(user.email.toLowerCase()));
}

function pushAppHistoryState(stateObj) {
  if (isHandlingPopState) return;
  try {
    window.history.pushState(stateObj, '', window.location.pathname);
  } catch (e) {}
}

function showPage(page, skipHistory = false) {
  if (page === 'admin' && !isUserAdmin(currentUser)) {
    alert('관리자 권한이 필요한 페이지입니다.');
    showPage('deals', true);
    return;
  }
  currentActivePage = page;
  document.getElementById('dealsView').style.display = page === 'deals' ? 'block' : 'none';
  document.getElementById('communityView').style.display = page === 'community' ? 'block' : 'none';
  document.getElementById('adminView').style.display = page === 'admin' ? 'block' : 'none';
  document.getElementById('myPageView').style.display = page === 'mypage' ? 'block' : 'none';
  document.getElementById('postWriteView').style.display = page === 'postWrite' ? 'block' : 'none';
  document.getElementById('postDetailView').style.display = page === 'postDetail' ? 'block' : 'none';
  document.getElementById('navDealsBtn').classList.toggle('active', page === 'deals');
  document.getElementById('navCommBtn').classList.toggle('active', page === 'community' || page === 'postWrite' || page === 'postDetail');
  const adminBtn = document.getElementById('navAdminBtn');
  if (adminBtn) {
    adminBtn.style.display = isUserAdmin(currentUser) ? 'block' : 'none';
    adminBtn.classList.toggle('active', page === 'admin');
  }

  if (!skipHistory) {
    pushAppHistoryState({ page, postId: page === 'postDetail' ? currentOpenPostId : null, modalId: null });
  }

  pullLatestCloudPreferences();
  if (page === 'community') fetchCommunityPosts();
  else if (page === 'mypage') initMyPageData();
  else if (page === 'admin') renderAdminDashboard();
}

function navigateToDealCategory(cat) {
  showPage('deals');
  const chips = Array.from(document.querySelectorAll('#dealsView .main-cat-bar .cat-chip'));
  const targetChip = chips.find(btn => (btn.getAttribute('onclick') || '').includes(`'${cat}'`));
  setMainCategory(cat, targetChip || null);
}

function navigateToCommunityCategory(cat) {
  showPage('community');
  const chips = Array.from(document.querySelectorAll('#communityView .main-cat-bar .cat-chip'));
  const targetChip = chips.find(btn => (btn.getAttribute('onclick') || '').includes(`'${cat}'`));
  setCommunityCategory(cat, targetChip || null);
}

function openModal(id, skipHistory = false) {
  const modal = document.getElementById(id);
  if (!modal) return;
  modal.classList.add('active');
  if (!skipHistory) {
    pushAppHistoryState({ page: currentActivePage, postId: currentOpenPostId, modalId: id, dealId: currentOpenDealId });
  }
}

function closeModal(id) {
  const modal = document.getElementById(id);
  if (!modal) return;
  modal.classList.remove('active');
  if (id === 'dealDetailModal') {
    currentOpenDealId = null;
  }
}

function checkModalBackdropClose(event, modalId) {
  if (event.target.id === modalId || event.target.classList.contains('modal-overlay')) {
    closeModal(modalId);
  }
}

window.addEventListener('popstate', (event) => {
  isHandlingPopState = true;
  try {
    const activeModals = document.querySelectorAll('.modal-overlay.active');
    if (activeModals.length > 0) {
      activeModals.forEach(m => closeModal(m.id));
      isHandlingPopState = false;
      return;
    }
    const st = event.state;
    if (st && st.page) {
      if (st.page === 'postDetail' && st.postId) {
        openPostDetail(st.postId, true);
      } else {
        showPage(st.page, true);
      }
      if (st.modalId) {
        if (st.modalId === 'dealDetailModal' && st.dealId) {
          openDealDetailModal(st.dealId, true);
        } else {
          openModal(st.modalId, true);
        }
      }
    } else {
      showPage('deals', true);
    }
  } finally {
    isHandlingPopState = false;
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    document.querySelectorAll('.modal-overlay.active').forEach(modal => closeModal(modal.id));
  }
});
function openLegalModal(tabType) { switchLegalTab(tabType || 'terms'); openModal('termsModal'); }
function switchLegalTab(tabType) {
  const isTerms = tabType === 'terms';
  document.getElementById('tabBtnTerms')?.classList.toggle('active', isTerms);
  document.getElementById('tabBtnPrivacy')?.classList.toggle('active', !isTerms);
  const termsEl = document.getElementById('legalTermsContent');
  const privEl = document.getElementById('legalPrivacyContent');
  if (termsEl) termsEl.style.display = isTerms ? 'block' : 'none';
  if (privEl) privEl.style.display = isTerms ? 'none' : 'block';
}
function setDealViewMode(mode) {
  dealViewMode = mode;
  document.getElementById('btnCardView').classList.toggle('active', mode === 'card');
  document.getElementById('btnListView').classList.toggle('active', mode === 'list');
  const container = document.getElementById('dealsContainer');
  if (mode === 'list') container.classList.add('list-mode');
  else container.classList.remove('list-mode');
  renderDeals();
}

/* ============================================================================
   [SECTION 05] VST 딜 데이터, UI 추출 & 가격 차트 엔진 (Deals & Price Chart)
   ============================================================================ */
const subCategories = {
  all: [],
  saved: ["전체 보기"],
  mixing: ["전체", "EQ", "Compressor/Limiter", "Reverb/Delay", "De-Esser/Dynamic", "Saturation/Tape", "Mastering Chain"],
  synth: ["전체", "Analog/Synth", "Sample Library", "Cinematic/Orchestral", "Drum/Percussion"],
  fx: ["전체", "Pitch/Vocal", "Utility/Analyzer", "Modulation"],
  free: ["전체", "Free Synths", "Free FX"]
};

const dealsData = [
  {
    id: 1, brand: "FabFilter", title: "Pro-Q 4 Equalizer", cat: "mixing", sub: "EQ",
    desc: "",
    original: 199, discountPrice: 149, discountRateNum: 25, discountRate: "25% OFF",
    storeUrl: "https://www.fabfilter.com/products/pro-q-4-equalizer-plug-in", daysLeft: 18, expiresAt: "2026-12-20T23:59:59Z",
    imgUrl: "", backupImgUrl: "",
    ytQuery: "FabFilter Pro-Q 4 demo", bestSeasonLabel: "Black Friday (11월) / Holiday (12월)",
    seasonality: [
      { name: "Spring (3~4월)", avgOff: 0, note: "정가 유지" },
      { name: "Summer (7~8월)", avgOff: 20, note: "시즌 프로모션" },
      { name: "Black Friday (11월)", avgOff: 25, note: "연례 할인" },
      { name: "Year-End (12월)", avgOff: 25, note: "홀리데이 프로모션" }
    ],
    priceHistory: [
      { date: "2025.01", season: "Release", price: 199 }, { date: "2025.07", season: "Summer", price: 159 },
      { date: "2025.11", season: "Black Friday", price: 149 }, { date: "2026.06", season: "Mid-Year", price: 169 },
      { date: "2026.11", season: "Black Friday", price: 149 }, { date: "2026.12", season: "Holiday Deal", price: 149 }
    ]
  },
  {
    id: 2, brand: "oeksound", title: "soothe2 Resonance Suppressor", cat: "mixing", sub: "De-Esser/Dynamic",
    desc: "",
    original: 219, discountPrice: 149, discountRateNum: 32, discountRate: "32% OFF",
    storeUrl: "https://oeksound.com/plugins/soothe2/", daysLeft: 14, expiresAt: "2026-12-15T23:59:59Z",
    imgUrl: "", backupImgUrl: "",
    ytQuery: "oeksound soothe2 walkthrough", bestSeasonLabel: "Easter (4월) / Black Friday (11월)",
    seasonality: [
      { name: "Easter (3~4월)", avgOff: 27, note: "스프링 프로모션" },
      { name: "Summer (6~8월)", avgOff: 0, note: "정가 유지" },
      { name: "Black Friday (11월)", avgOff: 32, note: "연중 최저가 구간" },
      { name: "Year-End (12월)", avgOff: 25, note: "연말 프로모션" }
    ],
    priceHistory: [
      { date: "2024.04", season: "Easter Sale", price: 159 }, { date: "2024.11", season: "Black Friday", price: 139 },
      { date: "2025.04", season: "Spring Sale", price: 159 }, { date: "2025.11", season: "Black Friday", price: 149 },
      { date: "2026.11", season: "Black Friday", price: 149 }, { date: "2026.12", season: "Holiday Deal", price: 149 }
    ]
  },
  {
    id: 3, brand: "Soundtoys", title: "Soundtoys 5 Bundle", cat: "fx", sub: "Modulation",
    desc: "",
    original: 499, discountPrice: 249, discountRateNum: 50, discountRate: "50% OFF",
    storeUrl: "https://www.soundtoys.com/product/soundtoys-5/", daysLeft: 21, expiresAt: "2026-12-22T23:59:59Z",
    imgUrl: "", backupImgUrl: "",
    ytQuery: "Soundtoys 5 demo", bestSeasonLabel: "Black Friday (11월) / Holiday (12월)",
    seasonality: [
      { name: "Spring (3~4월)", avgOff: 40, note: "스프링 세일" },
      { name: "Summer (6~7월)", avgOff: 50, note: "서머 세일" },
      { name: "Black Friday (11월)", avgOff: 50, note: "블랙프라이데이" },
      { name: "Year-End (12월)", avgOff: 50, note: "홀리데이 딜" }
    ],
    priceHistory: [
      { date: "2024.07", season: "Summer", price: 249 }, { date: "2024.11", season: "Black Friday", price: 229 },
      { date: "2025.07", season: "Summer", price: 249 }, { date: "2025.11", season: "Black Friday", price: 229 },
      { date: "2026.11", season: "Black Friday", price: 249 }, { date: "2026.12", season: "Holiday Deal", price: 249 }
    ]
  },
  {
    id: 4, brand: "Universal Audio", title: "UAD Spark Annual", cat: "mixing", sub: "Compressor/Limiter",
    desc: "",
    original: 199, discountPrice: 99, discountRateNum: 50, discountRate: "50% OFF",
    storeUrl: "https://www.uaudio.com/products/uad-spark", daysLeft: 25, expiresAt: "2026-12-26T23:59:59Z",
    imgUrl: "", backupImgUrl: "",
    ytQuery: "Universal Audio UAD Spark", bestSeasonLabel: "Half-Year (6월) / Holiday (12월)",
    seasonality: [
      { name: "Spring (3~4월)", avgOff: 30, note: "스프링 프로모션" },
      { name: "Summer (6~7월)", avgOff: 50, note: "서머 세일" },
      { name: "Black Friday (11월)", avgOff: 50, note: "블랙프라이데이" },
      { name: "Year-End (12월)", avgOff: 50, note: "홀리데이 세일" }
    ],
    priceHistory: [
      { date: "2024.06", season: "Summer", price: 99 }, { date: "2024.11", season: "Black Friday", price: 99 },
      { date: "2025.06", season: "Summer", price: 99 }, { date: "2025.11", season: "Black Friday", price: 99 },
      { date: "2026.11", season: "Black Friday", price: 99 }, { date: "2026.12", season: "Holiday Deal", price: 99 }
    ]
  },
  {
    id: 5, brand: "Vital Audio", title: "Vital Spectral Synth", cat: "free", sub: "Free Synths",
    desc: "",
    original: 80, discountPrice: 0, discountRateNum: 100, discountRate: "100% FREE",
    storeUrl: "https://vital.audio/", daysLeft: 99,
    imgUrl: "", backupImgUrl: "",
    ytQuery: "Vital Audio synth preview", bestSeasonLabel: "상시 무료 배포 (Perpetual Free)",
    seasonality: [
      { name: "Spring (3~4월)", avgOff: 100, note: "무료 플랜" },
      { name: "Summer (6~7월)", avgOff: 100, note: "무료 플랜" },
      { name: "Black Friday (11월)", avgOff: 100, note: "무료 플랜" },
      { name: "Year-End (12월)", avgOff: 100, note: "무료 플랜" }
    ],
    priceHistory: [
      { date: "2024.01", season: "Free", price: 0 }, { date: "2025.01", season: "Free", price: 0 },
      { date: "2026.01", season: "Free", price: 0 }, { date: "2026.12", season: "Current Deal", price: 0 }
    ]
  },
  {
    id: 6, brand: "Valhalla DSP", title: "Valhalla Delay", cat: "fx", sub: "Reverb/Delay",
    desc: "",
    original: 50, discountPrice: 50, discountRateNum: 0, discountRate: "MSRP",
    storeUrl: "https://valhalladsp.com/shop/delay/valhalla-delay/", daysLeft: 30, expiresAt: "2026-12-31T23:59:59Z",
    imgUrl: "", backupImgUrl: "",
    ytQuery: "Valhalla Delay sound demo", bestSeasonLabel: "Fixed MSRP ($50)",
    seasonality: [
      { name: "Spring (3~4월)", avgOff: 0, note: "정가 유지" },
      { name: "Summer (6~7월)", avgOff: 0, note: "정가 유지" },
      { name: "Black Friday (11월)", avgOff: 0, note: "정가 유지" },
      { name: "Year-End (12월)", avgOff: 0, note: "정가 유지" }
    ],
    priceHistory: [
      { date: "2024.11", season: "MSRP", price: 50 }, { date: "2025.11", season: "MSRP", price: 50 },
      { date: "2026.12", season: "Current Price", price: 50 }
    ]
  },
  {
    id: 7, brand: "Arturia", title: "Pigments Polychrome Synth", cat: "synth", sub: "Analog/Synth",
    desc: "",
    original: 199, discountPrice: 99, discountRateNum: 50, discountRate: "50% OFF",
    storeUrl: "https://www.arturia.com/products/software-instruments/pigments/overview", daysLeft: 19, expiresAt: "2026-12-21T23:59:59Z",
    imgUrl: "", backupImgUrl: "",
    ytQuery: "Arturia Pigments sound demo", bestSeasonLabel: "Black Friday (11월) / Holiday (12월)",
    seasonality: [
      { name: "Spring (3~4월)", avgOff: 30, note: "스프링 세일" },
      { name: "Summer (6~7월)", avgOff: 40, note: "서머 세일" },
      { name: "Black Friday (11월)", avgOff: 50, note: "블랙프라이데이" },
      { name: "Year-End (12월)", avgOff: 50, note: "홀리데이 딜" }
    ],
    priceHistory: [
      { date: "2024.11", season: "Black Friday", price: 99 }, { date: "2025.06", season: "Summer", price: 119 },
      { date: "2025.11", season: "Black Friday", price: 99 }, { date: "2026.12", season: "Holiday Deal", price: 99 }
    ]
  },
  {
    id: 8, brand: "iZotope", title: "Ozone 11 Advanced", cat: "mixing", sub: "Mastering Chain",
    desc: "",
    original: 399, discountPrice: 199, discountRateNum: 50, discountRate: "50% OFF",
    storeUrl: "https://www.izotope.com/en/products/ozone.html", daysLeft: 16, expiresAt: "2026-12-17T23:59:59Z",
    imgUrl: "", backupImgUrl: "",
    ytQuery: "iZotope Ozone 11 walkthrough", bestSeasonLabel: "Summer (6월) / Holiday (12월)",
    seasonality: [
      { name: "Spring (3~4월)", avgOff: 30, note: "스프링 세일" },
      { name: "Summer (6~7월)", avgOff: 50, note: "서머 세일" },
      { name: "Black Friday (11월)", avgOff: 50, note: "블랙프라이데이" },
      { name: "Year-End (12월)", avgOff: 50, note: "홀리데이 세일" }
    ],
    priceHistory: [
      { date: "2024.06", season: "Summer", price: 199 }, { date: "2024.11", season: "Black Friday", price: 179 },
      { date: "2025.11", season: "Black Friday", price: 199 }, { date: "2026.12", season: "Holiday Deal", price: 199 }
    ]
  },
  {
    id: 9, brand: "Arturia", title: "Analog Lab Play", cat: "free", sub: "Free Synths",
    desc: "",
    original: 99, discountPrice: 0, discountRateNum: 100, discountRate: "100% FREE",
    storeUrl: "https://www.arturia.com/products/software-instruments/analoglab-v/overview", daysLeft: 99,
    imgUrl: "", backupImgUrl: "",
    ytQuery: "Arturia Analog Lab sound demo", bestSeasonLabel: "상시 무료 배포 (Perpetual Free)",
    seasonality: [
      { name: "Spring (3~4월)", avgOff: 100, note: "상시 무료" },
      { name: "Summer (6~7월)", avgOff: 100, note: "상시 무료" },
      { name: "Black Friday (11월)", avgOff: 100, note: "상시 무료" },
      { name: "Year-End (12월)", avgOff: 100, note: "상시 무료" }
    ],
    priceHistory: [
      { date: "2024.11", season: "Free", price: 0 }, { date: "2025.11", season: "Free", price: 0 },
      { date: "2026.12", season: "Current Deal", price: 0 }
    ]
  },
  {
    id: 10, brand: "Minimal Audio", title: "Current", cat: "synth", sub: "Analog/Synth",
    desc: "",
    original: 199, discountPrice: 129, discountRateNum: 35, discountRate: "35% OFF",
    storeUrl: "https://www.minimal.audio/products/current", daysLeft: 12, expiresAt: "2026-12-14T23:59:59Z",
    imgUrl: "", backupImgUrl: "",
    ytQuery: "Minimal Audio Current synth review", bestSeasonLabel: "Black Friday (11월) / Holiday (12월)",
    seasonality: [
      { name: "Spring (3~4월)", avgOff: 20, note: "스프링 세일" },
      { name: "Summer (6~7월)", avgOff: 25, note: "서머 세일" },
      { name: "Black Friday (11월)", avgOff: 35, note: "블랙프라이데이" },
      { name: "Year-End (12월)", avgOff: 35, note: "홀리데이 딜" }
    ],
    priceHistory: [
      { date: "2025.01", season: "Release", price: 199 }, { date: "2025.11", season: "Black Friday", price: 129 },
      { date: "2026.11", season: "Black Friday", price: 129 }, { date: "2026.12", season: "Holiday Deal", price: 129 }
    ]
  },
  {
    id: 11, brand: "Kilohearts", title: "Phase Plant", cat: "synth", sub: "Analog/Synth",
    desc: "",
    original: 199, discountPrice: 119, discountRateNum: 40, discountRate: "40% OFF",
    storeUrl: "https://kilohearts.com/products/phase_plant", daysLeft: 15, expiresAt: "2026-12-17T23:59:59Z",
    imgUrl: "", backupImgUrl: "",
    ytQuery: "Kilohearts Phase Plant synth demo", bestSeasonLabel: "Black Friday (11월) / Holiday (12월)",
    seasonality: [
      { name: "Spring (3~4월)", avgOff: 25, note: "스프링 세일" },
      { name: "Summer (6~7월)", avgOff: 30, note: "서머 세일" },
      { name: "Black Friday (11월)", avgOff: 40, note: "블랙프라이데이" },
      { name: "Year-End (12월)", avgOff: 40, note: "홀리데이 딜" }
    ],
    priceHistory: [
      { date: "2024.11", season: "Black Friday", price: 119 }, { date: "2025.11", season: "Black Friday", price: 119 },
      { date: "2026.12", season: "Holiday Deal", price: 119 }
    ]
  },
  {
    id: 12, brand: "U-he", title: "Diva Analog Synth", cat: "synth", sub: "Analog/Synth",
    desc: "",
    original: 179, discountPrice: 129, discountRateNum: 28, discountRate: "28% OFF",
    storeUrl: "https://u-he.com/products/diva/", daysLeft: 17, expiresAt: "2026-12-19T23:59:59Z",
    imgUrl: "", backupImgUrl: "",
    ytQuery: "u-he Diva analog synth demo", bestSeasonLabel: "Year-End (12월)",
    seasonality: [
      { name: "Spring (3~4월)", avgOff: 0, note: "정가 유지" },
      { name: "Summer (6~7월)", avgOff: 0, note: "정가 유지" },
      { name: "Black Friday (11월)", avgOff: 0, note: "정가 유지" },
      { name: "Year-End (12월)", avgOff: 28, note: "연말 세일" }
    ],
    priceHistory: [
      { date: "2024.12", season: "Year-End", price: 129 }, { date: "2025.06", season: "MSRP", price: 179 },
      { date: "2025.12", season: "Year-End", price: 129 }, { date: "2026.12", season: "Holiday Deal", price: 129 }
    ]
  },
  {
    id: 13, brand: "Spitfire Audio", title: "LABS Free Library", cat: "free", sub: "Free Synths",
    desc: "",
    original: 49, discountPrice: 0, discountRateNum: 100, discountRate: "100% FREE",
    storeUrl: "https://labs.spitfireaudio.com/", daysLeft: 99,
    imgUrl: "", backupImgUrl: "",
    ytQuery: "Spitfire Audio LABS sounds", bestSeasonLabel: "상시 무료 배포 (Perpetual Free)",
    seasonality: [
      { name: "Spring (3~4월)", avgOff: 100, note: "상시 무료" },
      { name: "Summer (6~7월)", avgOff: 100, note: "상시 무료" },
      { name: "Black Friday (11월)", avgOff: 100, note: "상시 무료" },
      { name: "Year-End (12월)", avgOff: 100, note: "상시 무료" }
    ],
    priceHistory: [
      { date: "2024.01", season: "Free", price: 0 }, { date: "2025.01", season: "Free", price: 0 },
      { date: "2026.12", season: "Free", price: 0 }
    ]
  },
  {
    id: 14, brand: "Cherry Audio", title: "Voltage Modular Ignite", cat: "free", sub: "Free Synths",
    desc: "",
    original: 79, discountPrice: 0, discountRateNum: 100, discountRate: "100% FREE",
    storeUrl: "https://cherryaudio.com/products/voltage-modular-ignite", daysLeft: 99,
    imgUrl: "", backupImgUrl: "",
    ytQuery: "Cherry Audio Voltage Modular Ignite", bestSeasonLabel: "상시 무료 배포 (Perpetual Free)",
    seasonality: [
      { name: "Spring (3~4월)", avgOff: 100, note: "상시 무료" },
      { name: "Summer (6~7월)", avgOff: 100, note: "상시 무료" },
      { name: "Black Friday (11월)", avgOff: 100, note: "상시 무료" },
      { name: "Year-End (12월)", avgOff: 100, note: "상시 무료" }
    ],
    priceHistory: [
      { date: "2024.01", season: "Free", price: 0 }, { date: "2025.01", season: "Free", price: 0 },
      { date: "2026.12", season: "Free", price: 0 }
    ]
  },
  {
    id: 15, brand: "Tone Empire", title: "Locust & Hidden Gems Bundle", cat: "fx", sub: "Saturation/Tape",
    desc: "",
    original: 129, discountPrice: 39, discountRateNum: 70, discountRate: "70% OFF",
    storeUrl: "https://tone-empire.com/", daysLeft: 9, expiresAt: "2026-12-11T23:59:59Z",
    imgUrl: "", backupImgUrl: "",
    ytQuery: "Tone Empire plugin saturation demo", bestSeasonLabel: "Flash / Holiday Deal",
    seasonality: [
      { name: "Spring (3~4월)", avgOff: 50, note: "스프링 세일" },
      { name: "Summer (6~7월)", avgOff: 60, note: "서머 세일" },
      { name: "Black Friday (11월)", avgOff: 70, note: "블랙프라이데이" },
      { name: "Year-End (12월)", avgOff: 70, note: "홀리데이 딜" }
    ],
    priceHistory: [
      { date: "2024.11", season: "Black Friday", price: 39 }, { date: "2025.06", season: "MSRP", price: 129 },
      { date: "2025.11", season: "Black Friday", price: 39 }, { date: "2026.12", season: "Holiday Deal", price: 39 }
    ]
  },
  {
    id: 16, brand: "Baby Audio", title: "Transit 2 Multi-FX", cat: "fx", sub: "Modulation",
    desc: "",
    original: 99, discountPrice: 59, discountRateNum: 40, discountRate: "40% OFF",
    storeUrl: "https://babyaud.io/products/transit", daysLeft: 13, expiresAt: "2026-12-15T23:59:59Z",
    imgUrl: "", backupImgUrl: "",
    ytQuery: "Baby Audio Transit 2 demo", bestSeasonLabel: "Black Friday (11월) / Holiday (12월)",
    seasonality: [
      { name: "Spring (3~4월)", avgOff: 25, note: "스프링 세일" },
      { name: "Summer (6~7월)", avgOff: 30, note: "서머 세일" },
      { name: "Black Friday (11월)", avgOff: 40, note: "블랙프라이데이" },
      { name: "Year-End (12월)", avgOff: 40, note: "홀리데이 딜" }
    ],
    priceHistory: [
      { date: "2024.11", season: "Black Friday", price: 59 }, { date: "2025.11", season: "Black Friday", price: 59 },
      { date: "2026.12", season: "Holiday Deal", price: 59 }
    ]
  },
  {
    id: 17, brand: "Goodhertz", title: "Vulf Compressor & Lossy Suite", cat: "mixing", sub: "Compressor/Limiter",
    desc: "",
    original: 199, discountPrice: 129, discountRateNum: 35, discountRate: "35% OFF",
    storeUrl: "https://goodhertz.com/plugins/", daysLeft: 15, expiresAt: "2026-12-17T23:59:59Z",
    imgUrl: "", backupImgUrl: "",
    ytQuery: "Goodhertz Vulf Compressor demo", bestSeasonLabel: "Black Friday (11월) / Holiday (12월)",
    seasonality: [
      { name: "Spring (3~4월)", avgOff: 20, note: "스프링 세일" },
      { name: "Summer (6~7월)", avgOff: 25, note: "서머 세일" },
      { name: "Black Friday (11월)", avgOff: 35, note: "블랙프라이데이" },
      { name: "Year-End (12월)", avgOff: 35, note: "홀리데이 딜" }
    ],
    priceHistory: [
      { date: "2024.11", season: "Black Friday", price: 129 }, { date: "2025.11", season: "Black Friday", price: 129 },
      { date: "2026.12", season: "Holiday Deal", price: 129 }
    ]
  },
  {
    id: 18, brand: "Eventide", title: "Blackhole Reverb", cat: "fx", sub: "Reverb/Delay",
    desc: "",
    original: 199, discountPrice: 49, discountRateNum: 75, discountRate: "75% OFF",
    storeUrl: "https://www.eventideaudio.com/plug-ins/blackhole/", daysLeft: 11, expiresAt: "2026-12-13T23:59:59Z",
    imgUrl: "", backupImgUrl: "",
    ytQuery: "Eventide Blackhole reverb sound demo", bestSeasonLabel: "Black Friday (11월) / Holiday (12월)",
    seasonality: [
      { name: "Spring (3~4월)", avgOff: 60, note: "스프링 세일" },
      { name: "Summer (6~7월)", avgOff: 70, note: "서머 세일" },
      { name: "Black Friday (11월)", avgOff: 75, note: "블랙프라이데이" },
      { name: "Year-End (12월)", avgOff: 75, note: "홀리데이 딜" }
    ],
    priceHistory: [
      { date: "2024.11", season: "Black Friday", price: 49 }, { date: "2025.11", season: "Black Friday", price: 49 },
      { date: "2026.12", season: "Holiday Deal", price: 49 }
    ]
  }
];

function buildDefaultSeasonalityAndHistory(orig, disc, rateNum) {
  return {
    bestSeasonLabel: "Holiday (12월) / Black Friday (11월)",
    seasonality: [
      { name: "Spring (3~4월)", avgOff: Math.round(rateNum * 0.5), note: "시즌 프로모션" },
      { name: "Summer (6~7월)", avgOff: rateNum, note: "정기 세일" },
      { name: "Black Friday (11월)", avgOff: rateNum, note: "블랙프라이데이" },
      { name: "Year-End (12월)", avgOff: rateNum, note: "홀리데이 세일" }
    ],
    priceHistory: [
      { date: "2025.11", season: "Black Friday", price: disc },
      { date: "2026.06", season: "Regular", price: orig || disc },
      { date: "2026.11", season: "Black Friday", price: disc },
      { date: "2026.12", season: "Current Deal", price: disc }
    ]
  };
}

async function fetchOfficialProductImage(targetUrl, deal = null) {
  const cleanUrl = String(targetUrl || '').trim();
  if (!/^https?:\/\//i.test(cleanUrl)) return '';
  const cacheKey = `${cleanUrl}::${deal?.title || ''}`;
  if (dealAutoImageCache.has(cacheKey)) {
    return dealAutoImageCache.get(cacheKey);
  }

  let resolvedUrl = '';

  if (supabaseClient) {
    try {
      const { data, error } = await supabaseClient.functions.invoke('fetch-og-image', {
        body: { url: cleanUrl, title: deal?.title || '', brand: deal?.brand || '' }
      });
      if (!error && data && isValidProductImageUrl(data.imageUrl, deal)) {
        resolvedUrl = data.imageUrl.trim();
      }
    } catch (e) {}
  }

  if (!resolvedUrl) {
    try {
      const apiEndpoint = `https://api.microlink.io/?url=${encodeURIComponent(cleanUrl)}&meta=true`;
      const res = await fetch(apiEndpoint);
      if (res.ok) {
        const json = await res.json();
        const candidate = json?.data?.image?.url || '';
        if (isValidProductImageUrl(candidate, deal)) {
          resolvedUrl = candidate.trim();
        }
      }
    } catch (e) {}
  }

  dealAutoImageCache.set(cacheKey, resolvedUrl);
  return resolvedUrl;
}

async function hydrateMissingDealImages() {
  const targets = dealsData.filter(d => !isValidProductImageUrl(d.imgUrl, d) && /^https?:\/\//i.test(String(d.storeUrl || '')));
  if (!targets.length) return;

  let anyUpdated = false;
  await Promise.all(targets.map(async (deal) => {
    const fetchedImg = await fetchOfficialProductImage(deal.storeUrl, deal);
    if (!fetchedImg) return;

    deal.imgUrl = fetchedImg;
    anyUpdated = true;

    if (deal.dbRowId && supabaseClient) {
      try {
        await supabaseClient
          .from('deals')
          .update({ img_url: fetchedImg })
          .eq('id', deal.dbRowId);
      } catch (e) {}
    }
  }));

  if (anyUpdated) {
    renderDeals();
    if (currentOpenDealId && document.getElementById('dealDetailModal')?.classList.contains('active')) {
      openDealDetailModal(currentOpenDealId, true);
    }
  }
}

async function autoFetchDealOgImage() {
  const urlInput = document.getElementById('dealUrl');
  const imgInput = document.getElementById('dealImgUrl');
  const statusEl = document.getElementById('dealImgFetchStatus');
  const btn = document.getElementById('btnAutoFetchDealImg');

  const storeUrl = urlInput ? urlInput.value.trim() : '';
  if (!/^https?:\/\//i.test(storeUrl)) {
    if (statusEl) {
      statusEl.style.color = 'var(--sale-red)';
      statusEl.textContent = '먼저 하단의 [공식 스토어 / 제휴 링크 URL]을 입력해 주세요.';
    }
    if (urlInput) urlInput.focus();
    return;
  }

  if (btn) {
    btn.disabled = true;
    btn.textContent = '추출 중...';
  }
  if (statusEl) {
    statusEl.style.color = 'var(--text-secondary)';
    statusEl.textContent = '공식 스토어 페이지에서 제품 UI 이미지를 추출하는 중입니다...';
  }

  try {
    const draftDeal = {
      brand: document.getElementById('dealBrand')?.value.trim() || '',
      title: document.getElementById('dealTitle')?.value.trim() || ''
    };
    const fetched = await fetchOfficialProductImage(storeUrl, draftDeal);
    if (fetched) {
      if (imgInput) imgInput.value = fetched;
      if (statusEl) {
        statusEl.style.color = '#38b778';
        statusEl.textContent = '공식 제품 UI 이미지 추출 완료!';
      }
    } else {
      if (statusEl) {
        statusEl.style.color = 'var(--sale-red)';
        statusEl.textContent = '자동 추출 가능한 UI 스크린샷이 없어 기본 제품 타이틀 카드가 표시됩니다. (직접 URL 입력 가능)';
      }
    }
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'UI 자동 추출';
    }
  }
}

async function fetchDealsFromSupabase() {
  if (!supabaseClient) {
    hydrateMissingDealImages();
    return;
  }
  const deletedDealIds = getDeletedIds(DELETED_DEALS_STORAGE_KEY);
  try {
    const { data, error } = await supabaseClient.from('deals').select('*').order('created_at', { ascending: false });
    if (!error && Array.isArray(data)) {
      data.forEach(row => {
        const dbDealId = `db_${row.id}`;
        if (deletedDealIds.includes(dbDealId) || dealsData.some(d => String(d.id) === dbDealId)) return;
        const orig = Number(row.original_price) || 0;
        const disc = Number(row.discount_price) || 0;
        const rateNum = orig > 0 ? Math.round(((orig - disc) / orig) * 100) : (disc === 0 ? 100 : 0);
        const rateStr = disc === 0 ? "100% FREE" : `${rateNum}% OFF`;
        const ytInput = String(row.youtube_id || row.youtube_url || "").trim();
        const defaults = buildDefaultSeasonalityAndHistory(orig, disc, rateNum);
        const rawImg = row.img_url || "";
        const mappedDeal = {
          id: dbDealId, dbRowId: row.id, brand: row.brand || "Brand", title: row.title || "Plugin Deal",
          cat: row.cat || "mixing", sub: row.sub || "전체", desc: "",
          original: orig, discountPrice: disc, discountRateNum: rateNum, discountRate: rateStr,
          storeUrl: row.store_url || "https://www.plugazit.com", daysLeft: Number(row.days_left) || 7,
          expiresAt: row.expires_at || null,
          imgUrl: isValidProductImageUrl(rawImg) ? rawImg : "",
          backupImgUrl: "",
          ytQuery: ytInput || `${row.brand || ""} ${row.title || ""} demo`.trim(),
          bestSeasonLabel: defaults.bestSeasonLabel,
          seasonality: row.seasonality || defaults.seasonality,
          priceHistory: row.price_history || defaults.priceHistory
        };
        dealsData.unshift(mappedDeal);
      });
    }
    updateSavedDealCountBadge();
    updateCartCountBadge();
    renderDeals();
    hydrateMissingDealImages();
  } catch (err) {
    console.error(err);
    hydrateMissingDealImages();
  }
}

let currentMainCat = 'all';
let currentSubCat = '';

function setMainCategory(cat, el) {
  document.querySelectorAll('#dealsView .main-cat-bar .cat-chip').forEach(c => c.classList.remove('active'));
  if (el) el.classList.add('active');
  currentMainCat = cat;
  const subs = subCategories[cat] || [];
  currentSubCat = subs.length > 0 ? subs[0] : '';
  renderSubCategories();
  renderDeals();
}

function renderSubCategories() {
  const subBar = document.getElementById('subCatBar');
  const subs = subCategories[currentMainCat] || [];
  subBar.innerHTML = subs.map(s => `<button type="button" class="sub-chip ${s === currentSubCat ? 'active' : ''}" onclick="setSubCategory('${s}', this)">${escapeHtml(s)}</button>`).join('');
}

function setSubCategory(sub, el) {
  document.querySelectorAll('.sub-chip').forEach(c => c.classList.remove('active'));
  if (el) el.classList.add('active');
  currentSubCat = sub;
  renderDeals();
}

function onDealFilterChange() { renderDeals(); }

function verifyImageNotDummy(imgEl, dealId) {
  if (imgEl.naturalWidth > 0 && imgEl.naturalWidth <= 120) handleImgError(imgEl, dealId);
}

function handleImgError(imgEl, dealId) {
  const deal = dealsData.find(d => String(d.id) === String(dealId));
  const step = parseInt(imgEl.dataset.fallbackStep || '0', 10);
  if (deal && step === 0 && deal.backupImgUrl && imgEl.src !== deal.backupImgUrl) {
    imgEl.dataset.fallbackStep = '1';
    imgEl.src = deal.backupImgUrl;
    return;
  }
  imgEl.style.display = 'none';
  const fallback = imgEl.parentElement?.querySelector('.plugin-ui-fallback');
  if (fallback) fallback.style.display = 'flex';
}

function renderDeals() {
  const container = document.getElementById('dealsContainer');
  if (!container) return;
  const searchKeyword = (document.getElementById('dealSearchKeyword')?.value || '').trim().toLowerCase();
  const sortOption = document.getElementById('dealSortOption')?.value || 'recommended';
  const deletedDealIds = getDeletedIds(DELETED_DEALS_STORAGE_KEY);
  const savedDealIds = getSavedDealIds();
  const cartDealIds = getCartDealIds();

  let filtered = dealsData.filter(d => !deletedDealIds.includes(String(d.id)));
  if (currentMainCat !== 'all') {
    if (currentMainCat === 'free') filtered = filtered.filter(d => d.discountPrice === 0);
    else if (currentMainCat === 'saved') filtered = filtered.filter(d => savedDealIds.includes(String(d.id)));
    else filtered = filtered.filter(d => d.cat === currentMainCat);
  }
  if (currentSubCat && currentSubCat !== '전체' && currentSubCat !== '전체 보기') {
    filtered = filtered.filter(d => d.sub === currentSubCat);
  }
  if (searchKeyword !== '') {
    filtered = filtered.filter(d => d.brand.toLowerCase().includes(searchKeyword) || d.title.toLowerCase().includes(searchKeyword) || d.sub.toLowerCase().includes(searchKeyword));
  }

  filtered.sort((a, b) => {
    const aExp = isDealExpired(a) ? 1 : 0;
    const bExp = isDealExpired(b) ? 1 : 0;
    if (aExp !== bExp) return aExp - bExp;
    if (sortOption === 'priceLow') return a.discountPrice - b.discountPrice;
    if (sortOption === 'priceHigh') return b.discountPrice - a.discountPrice;
    if (sortOption === 'discountHigh') return b.discountRateNum - a.discountRateNum;
    if (sortOption === 'endingSoon') return (Number(a.daysLeft) || 999) - (Number(b.daysLeft) || 999);
    return 0;
  });

  if (filtered.length === 0) {
    const emptyMsg = currentMainCat === 'saved' ? t('noSavedDeals') : t('noDeals');
    container.innerHTML = `<div style="grid-column: 1/-1; text-align: center; padding: 3rem; color: var(--text-secondary);">${escapeHtml(emptyMsg)}</div>`;
    return;
  }

  container.innerHTML = filtered.map(d => {
    const primaryPrice = formatPrimaryPriceText(d.discountPrice, currentCurrency);
    const secondaryPrice = formatSecondaryPriceText(d.discountPrice, currentCurrency);
    const origPrice = d.original && d.discountPrice > 0 ? formatPrimaryPriceText(d.original, currentCurrency) : '';
    const tagClass = d.discountPrice === 0 ? 'tag-free' : 'tag-discount';
    const badgeText = getDealBadgeLabel(d);
    const safeDealId = typeof d.id === 'string' ? `'${d.id}'` : d.id;
    const safeStoreUrl = sanitizeUrl(d.storeUrl);
    const isSaved = savedDealIds.includes(String(d.id));
    const isInCart = cartDealIds.includes(String(d.id));
    const periodInfo = getDealPeriodInfo(d);
    const expiredStyle = periodInfo.expired ? 'opacity:0.55;' : '';
    const ctaLabel = periodInfo.expired ? t('expiredCta') : t('buyCta');
    const ctaAction = periodInfo.expired
      ? 'event.stopPropagation();'
      : `event.stopPropagation(); window.open('${escapeHtml(safeStoreUrl)}', '_blank', 'noopener,noreferrer')`;
    const hasImg = isValidProductImageUrl(d.imgUrl, d);

    return `
      <div class="deal-card" style="${expiredStyle}" onclick="openDealDetailModal(${safeDealId})">
        <button type="button" class="bookmark-toggle-btn ${isSaved ? 'saved' : ''}" aria-label="${isSaved ? '관심 해제' : '관심 등록'}" onclick="toggleSaveDeal(${safeDealId}, event)">
          ${getHeartIconSvg(isSaved)}
        </button>
        <div class="plugin-img-wrapper">
          <div class="plugin-ui-fallback" style="display:${hasImg ? 'none' : 'flex'};">${escapeHtml(d.brand)}<span>${escapeHtml(d.title)}</span></div>
          ${hasImg ? `<img data-deal-img-id="${escapeHtml(d.id)}" src="${escapeHtml(d.imgUrl.trim())}" alt="${escapeHtml(d.brand)} ${escapeHtml(d.title)} UI" referrerpolicy="no-referrer" loading="lazy" onload="verifyImageNotDummy(this, ${safeDealId})" onerror="handleImgError(this, ${safeDealId})">` : ''}
        </div>
        <div class="deal-card-body">
          <div class="deal-info-col">
            <div class="card-header">
              <div style="display:flex; align-items:center; gap:0.45rem; flex-wrap:wrap;">
                <span class="brand-name">${escapeHtml(d.brand)}</span>
                <span class="deal-period-badge ${periodInfo.urgent ? 'urgent' : ''}">${escapeHtml(periodInfo.badge)}</span>
              </div>
              <span class="tag-badge ${tagClass}">${escapeHtml(badgeText)}</span>
            </div>
            <div class="deal-title">${escapeHtml(d.title)}</div>
            <div class="sub-cat-tag"># ${escapeHtml(d.sub)}</div>
          </div>
          <div class="deal-action-col">
            <div class="price-box">
              <div>
                ${origPrice ? `<span class="original-price">${escapeHtml(origPrice)}</span>` : ''}
                <span class="discount-price">${escapeHtml(primaryPrice)}</span>
              </div>
              <div class="krw-price">${escapeHtml(secondaryPrice)}</div>
            </div>
            <div style="display:flex; gap:0.45rem; width:100%;">
              <button type="button" class="nav-btn ${isInCart ? 'active' : ''}" style="padding:0.76rem 0.78rem; display:inline-flex; align-items:center; justify-content:center;" aria-label="${isInCart ? '견적함에서 제거' : '견적함에 담기'}" title="Deal Bag" onclick="toggleCartDeal(${safeDealId}, event)">${getCartIconSvg(isInCart)}</button>
              <button type="button" class="btn-buy" style="flex:1;" ${periodInfo.expired ? 'disabled' : ''} onclick="${ctaAction}">${escapeHtml(ctaLabel)}</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

function buildPriceChartSvg(deal, rangeMode = 'all') {
  const fullHistory = deal.priceHistory || [
    { date: "2025.11", season: "Black Friday", price: deal.discountPrice },
    { date: "2026.06", season: "Regular", price: deal.original || deal.discountPrice },
    { date: "2026.11", season: "Black Friday", price: deal.discountPrice },
    { date: "2026.12", season: "Current Deal", price: deal.discountPrice }
  ];
  const pointsData = rangeMode === '1y' ? fullHistory.slice(-5) : fullHistory;
  const svgW = Math.max(680, pointsData.length * 84);
  const svgH = 220, padL = 50, padR = 30, padT = 24, padB = 38;
  const plotW = svgW - padL - padR, plotH = svgH - padT - padB;
  const prices = pointsData.map(p => Number(p.price) || 0);
  const maxVal = Math.max(Number(deal.original) || 100, ...prices);
  const topBound = maxVal === 0 ? 100 : Math.ceil(maxVal * 1.12);
  const valSpan = Math.max(1, topBound);
  const getX = (idx) => pointsData.length <= 1 ? padL + plotW / 2 : padL + (idx / (pointsData.length - 1)) * plotW;
  const getY = (val) => padT + plotH - (val / valSpan) * plotH;

  let gridLinesHtml = '';
  for (let i = 0; i <= 3; i++) {
    const gVal = Math.round((valSpan * i) / 3);
    const gy = getY(gVal).toFixed(1);
    gridLinesHtml += `<line x1="${padL}" y1="${gy}" x2="${svgW - padR}" y2="${gy}" stroke="var(--border-color)" stroke-width="1" /><text x="${padL - 8}" y="${Number(gy) + 4}" fill="var(--text-secondary)" font-size="11" text-anchor="end">$${gVal}</text>`;
  }

  const coords = pointsData.map((pt, idx) => ({ x: Number(getX(idx).toFixed(1)), y: Number(getY(Number(pt.price) || 0).toFixed(1)), ...pt }));
  const polylinePoints = coords.map(c => `${c.x},${c.y}`).join(' ');
  const areaPath = coords.length > 1 ? `M ${coords[0].x} ${padT + plotH} L ` + coords.map(c => `${c.x} ${c.y}`).join(' L ') + ` L ${coords[coords.length - 1].x} ${padT + plotH} Z` : '';
  const minPriceVal = Math.min(...prices);
  const safeDealId = typeof deal.id === 'string' ? `'${deal.id}'` : deal.id;

  const nodesHtml = coords.map((c, idx) => {
    const priceNum = Number(c.price) || 0;
    const isCurrent = idx === coords.length - 1;
    const isLowest = priceNum === minPriceVal;
    const dotColor = isCurrent ? 'var(--sale-red)' : (isLowest ? '#a3a3a3' : 'var(--text-primary)');
    const offRate = deal.original > 0 ? Math.round(((deal.original - priceNum) / deal.original) * 100) : 0;
    const showLabel = pointsData.length <= 6 || idx % 2 === 0 || isCurrent;
    return `<g>${showLabel ? `<text x="${c.x}" y="${svgH - 8}" fill="var(--text-secondary)" font-size="10.5" text-anchor="middle">${escapeHtml(c.date)}</text>` : ''}<circle class="ph-node-point" cx="${c.x}" cy="${c.y}" r="${isCurrent ? 5.5 : 4.5}" fill="${dotColor}" stroke="var(--card-bg)" stroke-width="2" onmouseenter="updatePriceChartTooltip(${safeDealId}, '${escapeHtml(c.date)}', '${escapeHtml(c.season)}', ${priceNum}, ${offRate})" onclick="updatePriceChartTooltip(${safeDealId}, '${escapeHtml(c.date)}', '${escapeHtml(c.season)}', ${priceNum}, ${offRate})" /></g>`;
  }).join('');

  return `<svg class="ph-svg-chart" style="min-width:${svgW}px;" viewBox="0 0 ${svgW} ${svgH}" preserveAspectRatio="xMidYMid meet"><defs><linearGradient id="phAreaGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="var(--sale-red)" stop-opacity="0.22" /><stop offset="100%" stop-color="var(--sale-red)" stop-opacity="0.0" /></linearGradient></defs>${gridLinesHtml}<path d="${areaPath}" fill="url(#phAreaGrad)" /><polyline fill="none" stroke="var(--sale-red)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" points="${polylinePoints}" />${nodesHtml}</svg>`;
}

function switchPriceChartRange(dealId, rangeMode, btnEl) {
  const deal = dealsData.find(d => String(d.id) === String(dealId));
  if (!deal) return;
  document.querySelectorAll('.ph-range-tabs .ph-range-btn').forEach(b => b.classList.remove('active'));
  if (btnEl) btnEl.classList.add('active');
  const container = document.getElementById('phSvgChartContainer');
  if (container) container.innerHTML = buildPriceChartSvg(deal, rangeMode);
}

function updatePriceChartTooltip(dealId, dateStr, seasonStr, priceVal, offRate) {
  const box = document.getElementById('phInteractiveTooltip');
  if (!box) return;
  const convertedStr = formatConvertedAmount(priceVal, currentCurrency);
  const rateBadge = offRate > 0 ? `${t('tooltipOffPrefix')}${offRate}%` : t('tooltipRegular');
  box.innerHTML = `<div><span class="ph-tooltip-date">${escapeHtml(dateStr)}</span><span class="ph-tooltip-season">${escapeHtml(seasonStr)}</span></div><div class="ph-tooltip-price">$${escapeHtml(priceVal)} <span style="color:var(--sale-red); margin-left:0.35rem;">(${escapeHtml(rateBadge)} · ${escapeHtml(convertedStr)})</span></div>`;
}

function openDealDetailModal(id, skipHistory = false) {
  const deal = dealsData.find(d => String(d.id) === String(id));
  if (!deal) return;
  currentOpenDealId = deal.id;
  const detailContent = document.getElementById('dealDetailContent');
  const primaryDealPrice = formatPrimaryPriceText(deal.discountPrice, currentCurrency);
  const convertedDealPrice = formatConvertedAmount(deal.discountPrice, currentCurrency);
  const origPriceFormatted = deal.original && deal.discountPrice > 0 ? formatPrimaryPriceText(deal.original, currentCurrency) : '';
  const safeDealId = typeof deal.id === 'string' ? `'${deal.id}'` : deal.id;
  const safeStoreUrl = sanitizeUrl(deal.storeUrl);
  const periodInfo = getDealPeriodInfo(deal);
  const isInCart = getCartDealIds().includes(String(deal.id));
  const isSaved = getSavedDealIds().includes(String(deal.id));
  const hasDetailImg = isValidProductImageUrl(deal.imgUrl, deal);
  const queryText = (deal.ytQuery && deal.ytQuery.trim()) || `${deal.brand} ${deal.title}`;
  const ytSearchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(queryText)}`;

  const historyArr = deal.priceHistory || [{ date: "2026.12", season: "Current Deal", price: deal.discountPrice }];
  const allTimeLow = Math.min(...historyArr.map(h => Number(h.price) || 0));
  const allTimeLowEntry = historyArr.find(h => (Number(h.price) || 0) === allTimeLow) || historyArr[historyArr.length - 1];
  const avgSaleUsd = historyArr.reduce((acc, cur) => acc + (Number(cur.price) || 0), 0) / Math.max(1, historyArr.length);
  const maxDiscountPct = deal.original > 0 ? Math.round(((deal.original - allTimeLow) / deal.original) * 100) : 100;
  const diffLowFormatted = formatPrimaryPriceText(Math.max(0, deal.discountPrice - allTimeLow), currentCurrency);
  const timingEvaluation = deal.discountPrice <= allTimeLow
    ? t('metricTimingLow')
    : (deal.discountPrice <= allTimeLow * 1.1 ? `${t('metricTimingNearPrefix')}${diffLowFormatted})` : t('metricTimingAvg'));
  const latestPoint = historyArr[historyArr.length - 1];
  const latestPriceVal = Number(latestPoint.price) || 0;
  const latestOffRate = deal.original > 0 ? Math.round(((deal.original - latestPriceVal) / deal.original) * 100) : 0;
  const latestConverted = formatConvertedAmount(latestPriceVal, currentCurrency);

  const seasonalityList = deal.seasonality || [];
  const seasonalityHtml = seasonalityList.map(s => `
    <div class="ph-season-item">
      <div class="ph-season-name">${escapeHtml(s.name)}</div>
      <div class="ph-season-rate">${s.avgOff > 0 ? `${escapeHtml(s.avgOff)}${escapeHtml(t('seasonOffSuffix'))}` : escapeHtml(t('seasonFixed'))}</div>
      <div class="ph-season-bar-track"><div class="ph-season-bar-fill" style="width:${Math.min(100, Number(s.avgOff) || 0)}%;"></div></div>
    </div>
  `).join('');

  const adminDeleteBtnHtml = isUserAdmin(currentUser)
    ? `<button type="button" class="nav-btn danger-outline-btn" style="padding:0.32rem 0.7rem; font-size:0.76rem; white-space:nowrap;" onclick="deleteDealItem(${safeDealId})">딜 삭제</button>`
    : '';

  const storeCtaHtml = periodInfo.expired
    ? `<span class="btn-buy" style="flex:1; padding:0.88rem; font-size:0.92rem; opacity:0.55; pointer-events:none;">${escapeHtml(t('detailExpiredCta'))}</span>`
    : `<a href="${escapeHtml(safeStoreUrl)}" target="_blank" rel="noopener noreferrer" class="btn-buy" style="flex:1; padding:0.88rem; font-size:0.92rem;">${escapeHtml(t('detailStoreCta'))}</a>`;

  const youtubeLinkCardHtml = `
    <div class="youtube-search-card">
      <div>
        <div style="font-size:0.92rem; font-weight:600; color:var(--text-primary);">${escapeHtml(t('ytTitle'))}</div>
        <div style="font-size:0.78rem; color:var(--text-secondary); margin-top:0.15rem;">${escapeHtml(t('ytQueryPrefix'))}"${escapeHtml(queryText)}"</div>
      </div>
      <a href="${escapeHtml(ytSearchUrl)}" target="_blank" rel="noopener noreferrer" class="youtube-search-link-btn">${escapeHtml(t('ytBtn'))}</a>
    </div>
  `;

  detailContent.innerHTML = `
    <div class="detail-top-header">
      <div>
        <div class="detail-brand-tag">${escapeHtml(deal.brand)} · ${escapeHtml(deal.sub)}</div>
        <h2 class="detail-main-title">${escapeHtml(deal.title)}</h2>
      </div>
      <div style="display:flex; align-items:center; gap:0.45rem; flex-shrink:0; flex-wrap:wrap;">
        ${adminDeleteBtnHtml}
        <button type="button" class="nav-btn ${isSaved ? 'active' : ''}" style="padding:0.32rem 0.58rem;" aria-label="${isSaved ? '관심 해제' : '관심 등록'}" onclick="toggleSaveDeal(${safeDealId}, event)">${getHeartIconSvg(isSaved)}</button>
        <span class="deal-period-badge ${periodInfo.urgent ? 'urgent' : ''}" style="font-size:0.76rem; padding:0.3rem 0.6rem;">${escapeHtml(periodInfo.label)}</span>
        <span class="tag-badge tag-discount" style="font-size:0.82rem; padding:0.34rem 0.72rem;">${escapeHtml(getDealBadgeLabel(deal))}</span>
      </div>
    </div>

    <div class="detail-hero-grid">
      <div class="plugin-img-wrapper detail-hero-img">
        <div class="plugin-ui-fallback" style="display:${hasDetailImg ? 'none' : 'flex'};">${escapeHtml(deal.brand)}<span>${escapeHtml(deal.title)}</span></div>
        ${hasDetailImg ? `<img data-deal-img-id="${escapeHtml(deal.id)}" src="${escapeHtml(deal.imgUrl.trim())}" alt="${escapeHtml(deal.brand)} ${escapeHtml(deal.title)} UI" referrerpolicy="no-referrer" style="object-fit:contain;" onload="verifyImageNotDummy(this, ${safeDealId})" onerror="handleImgError(this, ${safeDealId})">` : ''}
      </div>
      <div class="detail-summary-panel">
        <div>
          <div class="detail-price-strip" style="border-top:none; padding-top:0;">
            <div>
              ${origPriceFormatted ? `<span class="original-price" style="font-size:0.9rem;">${escapeHtml(origPriceFormatted)}</span>` : ''}
              <span class="discount-price" style="font-size:1.75rem; margin-left:0.35rem;">${escapeHtml(primaryDealPrice)}</span>
            </div>
            <div class="krw-price" style="font-size:0.92rem;">${escapeHtml(convertedDealPrice)}</div>
          </div>
          <div style="display:flex; gap:0.55rem; margin-top:1.1rem;">
            <button type="button" class="nav-btn ${isInCart ? 'active' : ''}" style="padding:0.88rem 1rem; display:inline-flex; align-items:center; justify-content:center;" aria-label="${isInCart ? '견적함에서 제거' : '견적함에 담기'}" title="Deal Bag" onclick="toggleCartDeal(${safeDealId}, event)">${getCartIconSvg(isInCart)}</button>
            ${storeCtaHtml}
          </div>
        </div>
      </div>
    </div>

    <div class="price-history-section">
      <div class="ph-header-bar">
        <div class="ph-title-group">
          <h4>${escapeHtml(t('phTitle'))}</h4>
          <p>${escapeHtml(t('phDesc'))}</p>
        </div>
        <div class="ph-range-tabs">
          <button type="button" class="ph-range-btn active" onclick="switchPriceChartRange(${safeDealId}, 'all', this)">${escapeHtml(t('phAllRange'))}</button>
          <button type="button" class="ph-range-btn" onclick="switchPriceChartRange(${safeDealId}, '1y', this)">${escapeHtml(t('ph1yRange'))}</button>
        </div>
      </div>

      <div class="ph-metrics-grid">
        <div class="ph-metric-card">
          <div class="ph-metric-label">${escapeHtml(t('metricMsrp'))}</div>
          <div class="ph-metric-value">${escapeHtml(formatPrimaryPriceText(deal.original, currentCurrency))}</div>
          <div class="ph-metric-sub">${escapeHtml(formatConvertedAmount(deal.original, currentCurrency))}</div>
        </div>
        <div class="ph-metric-card">
          <div class="ph-metric-label">${escapeHtml(t('metricLow'))}</div>
          <div class="ph-metric-value" style="color:var(--sale-red);">${escapeHtml(formatPrimaryPriceText(allTimeLow, currentCurrency))}</div>
          <div class="ph-metric-sub">${escapeHtml(t('metricLowSubPrefix'))}${maxDiscountPct}% (${escapeHtml(allTimeLowEntry.date)})</div>
        </div>
        <div class="ph-metric-card">
          <div class="ph-metric-label">${escapeHtml(t('metricCurrent'))}</div>
          <div class="ph-metric-value">${escapeHtml(formatPrimaryPriceText(avgSaleUsd, currentCurrency))}</div>
          <div class="ph-metric-sub">${escapeHtml(timingEvaluation)}</div>
        </div>
        <div class="ph-metric-card">
          <div class="ph-metric-label">${escapeHtml(t('metricSeason'))}</div>
          <div class="ph-metric-value" style="font-size:0.86rem; line-height:1.35;">${escapeHtml(periodInfo.label)}</div>
          <div class="ph-metric-sub">${escapeHtml(deal.bestSeasonLabel || 'Holiday (12월)')}</div>
        </div>
      </div>

      <div class="ph-chart-wrapper">
        <div class="ph-chart-scroll-box" id="phSvgChartContainer">${buildPriceChartSvg(deal, 'all')}</div>
        <div class="ph-tooltip-box" id="phInteractiveTooltip">
          <div><span class="ph-tooltip-date">${escapeHtml(latestPoint.date)}</span><span class="ph-tooltip-season">${escapeHtml(latestPoint.season)}</span></div>
          <div class="ph-tooltip-price">$${escapeHtml(latestPriceVal)} <span style="color:var(--sale-red); margin-left:0.35rem;">(${latestOffRate > 0 ? `${escapeHtml(t('tooltipOffPrefix'))}${latestOffRate}%` : escapeHtml(t('tooltipRegular'))} · ${escapeHtml(latestConverted)})</span></div>
        </div>
      </div>

      <div class="ph-seasonality-grid">${seasonalityHtml}</div>
    </div>

    ${youtubeLinkCardHtml}
  `;
  openModal('dealDetailModal', skipHistory);
}

async function deleteDealItem(dealId) {
  if (!isUserAdmin(currentUser)) { alert('관리자 권한이 없습니다.'); return; }
  if (!confirm('이 딜 상품을 목록에서 삭제하시겠습니까?')) return;
  const target = dealsData.find(d => String(d.id) === String(dealId));
  markIdAsDeleted(DELETED_DEALS_STORAGE_KEY, dealId);
  saveCartDealIds(getCartDealIds().filter(id => String(id) !== String(dealId)));
  if (target && target.dbRowId && supabaseClient) {
    try { await supabaseClient.from('deals').delete().eq('id', target.dbRowId); } catch (e) {}
  }
  closeModal('dealDetailModal');
  updateSavedDealCountBadge();
  updateCartCountBadge();
  renderDeals();
  alert('해당 딜이 삭제되었습니다.');
}

function filterCategory(cat) {
  if (cat === 'affiliate') openInquiryModal('브랜드 제휴 및 광고 문의');
}

/* ============================================================================
   [SECTION 06] 프로듀서 커뮤니티, WYSIWYG 에디터 & 댓글 시스템 (Community & Comments)
   ============================================================================ */
let currentCommCat = 'all';
let postCommentsCache = {};

function setCommunityCategory(cat, el) {
  document.querySelectorAll('#communityView .main-cat-bar .cat-chip').forEach(c => c.classList.remove('active'));
  if (el) el.classList.add('active');
  currentCommCat = cat;
  renderCommunityPosts();
}

function getCommentCountForPost(postId) {
  const strId = String(postId);
  const dbComments = postCommentsCache[strId] || [];
  const localComments = (getLocalCommentsMap())[strId] || [];
  const combinedIds = new Set();
  let count = 0;
  dbComments.concat(localComments).forEach(c => {
    const key = String(c.id || c.created_at);
    if (!combinedIds.has(key)) { combinedIds.add(key); count++; }
  });
  return count;
}

async function fetchAllCommentsSummary() {
  if (!supabaseClient) return;
  try {
    const { data, error } = await supabaseClient.from('comments').select('*').order('created_at', { ascending: true });
    if (!error && data) {
      const grouped = {};
      data.forEach(c => {
        const pid = String(c.post_id);
        if (!grouped[pid]) grouped[pid] = [];
        grouped[pid].push(c);
      });
      postCommentsCache = grouped;
    }
  } catch (e) {}
}

async function fetchCommunityPosts() {
  const listEl = document.getElementById('communityList');
  const deletedIds = getDeletedIds(DELETED_POSTS_STORAGE_KEY);
  await fetchAllCommentsSummary();
  if (!supabaseClient) {
    if (rawCommunityPosts.length === 0) {
      rawCommunityPosts = [
        { id: 1, category: "공지사항", author_nickname: "@aftrdry", author_daw: "Logic Pro", plugin_tag: "PlugAzit", title: "PlugAzit 공식 아지트 개설 및 커뮤니티 이용 안내", content: "프로듀서들을 위한 VST 딜 큐레이션 및 사운드 커뮤니티 공간에 오신 것을 환영합니다.", views: 42, likes_count: 12, created_at: new Date().toISOString() },
        { id: 2, category: "믹싱/마스터링", author_nickname: "@aftrdry", author_daw: "Ableton Live", plugin_tag: "Pro-Q 4", title: "FabFilter Pro-Q 4 Dynamic EQ로 보컬-악기 마스킹 잡는 실전 팁", content: "보컬 핵심 대역인 2.5kHz와 중저역 250Hz 영역에 Sidechain 연동 후 Dynamic EQ를 걸어주면 보컬이 선명하게 앞으로 나옵니다.", views: 28, likes_count: 9, created_at: new Date().toISOString() }
      ];
    }
    rawCommunityPosts = rawCommunityPosts.filter(p => !deletedIds.includes(String(p.id)));
    updateScrappedPostCountBadge();
    renderCommunityPosts();
    return;
  }
  try {
    const { data, error } = await supabaseClient.from('posts').select('*').order('created_at', { ascending: false });
    if (error) {
      listEl.innerHTML = `<div style="text-align: center; padding: 2.5rem; color: var(--text-secondary);">게시글 목록을 불러오지 못했습니다.</div>`;
    } else {
      rawCommunityPosts = (data || []).filter(p => !deletedIds.includes(String(p.id)));
      updateScrappedPostCountBadge();
      renderCommunityPosts();
    }
  } catch (err) { console.error(err); }
}

function renderCommunityPosts() {
  const listEl = document.getElementById('communityList');
  const keyword = document.getElementById('commSearchKeyword').value.trim().toLowerCase();
  const sortBy = document.getElementById('commSortOption')?.value || 'latest';
  const deletedIds = getDeletedIds(DELETED_POSTS_STORAGE_KEY);
  const scrappedIds = getScrappedPostIds();

  let enriched = rawCommunityPosts.filter(p => !deletedIds.includes(String(p.id))).map(p => {
    const stats = getPostStats(p);
    return {
      ...p,
      title: stats.editedTitle || p.title,
      content: stats.editedContent || p.content,
      category: stats.editedCategory || p.category,
      _views: stats.views, _likes: stats.likes, _daw: stats.daw, _pluginTag: stats.pluginTag,
      _comments: getCommentCountForPost(p.id)
    };
  });

  if (currentCommCat !== 'all') {
    if (currentCommCat === 'scrapped') enriched = enriched.filter(p => scrappedIds.includes(String(p.id)));
    else enriched = enriched.filter(p => p.category === currentCommCat);
  }
  if (keyword !== '') {
    enriched = enriched.filter(p => (p.title && p.title.toLowerCase().includes(keyword)) || (p.content && p.content.toLowerCase().includes(keyword)) || (p.author_nickname && p.author_nickname.toLowerCase().includes(keyword)) || (p._daw && p._daw.toLowerCase().includes(keyword)) || (p._pluginTag && p._pluginTag.toLowerCase().includes(keyword)));
  }
  enriched.sort((a, b) => {
    const aNotice = a.category === '공지사항' ? 1 : 0;
    const bNotice = b.category === '공지사항' ? 1 : 0;
    if (aNotice !== bNotice) return bNotice - aNotice;
    if (sortBy === 'popular') return b._likes - a._likes;
    if (sortBy === 'comments') return b._comments - a._comments;
    if (sortBy === 'views') return b._views - a._views;
    return new Date(b.created_at) - new Date(a.created_at);
  });

  if (enriched.length === 0) {
    const emptyMsg = currentCommCat === 'scrapped' ? '스크랩한 커뮤니티 게시글이 없습니다.' : '조건에 해당하는 게시글이 없습니다.';
    listEl.innerHTML = `<div style="text-align: center; padding: 3rem; color: var(--text-secondary); background: var(--card-bg); border-radius: 10px; border: 1px solid var(--border-color);">${emptyMsg}</div>`;
    return;
  }

  listEl.innerHTML = enriched.map(p => {
    const isNotice = p.category === '공지사항';
    const cardClass = isNotice ? 'comm-card notice-card' : 'comm-card';
    const badgeClass = isNotice ? 'comm-category-badge notice' : 'comm-category-badge';
    const dateStr = new Date(p.created_at).toLocaleDateString('ko-KR', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    const safeId = typeof p.id === 'string' ? `'${p.id}'` : p.id;
    const plainPreview = String(p.content || '').replace(/\[밑줄\]|\[\/밑줄\]|\[색상[^\]]*\]|\[\/색상\]|\[형광펜[^\]]*\]|\[\/형광펜\]|\*\*/g, '');
    const isScrapped = scrappedIds.includes(String(p.id));
    return `
      <div class="${cardClass}" onclick="openPostDetail(${safeId})">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.4rem; margin-bottom:0.4rem;">
          <div style="display:flex; align-items:center; flex-wrap:wrap; gap:0.2rem;">
            <span class="${badgeClass}">${escapeHtml(p.category || '자유수다')}</span>
            <span class="comm-author">${escapeHtml(p.author_nickname)}</span>
            ${p._daw ? `<span class="comm-daw-badge">${escapeHtml(p._daw)}</span>` : ''}
            ${p._pluginTag ? `<span class="comm-plugin-tag"># ${escapeHtml(p._pluginTag)}</span>` : ''}
          </div>
          <span style="font-size:0.76rem; color:var(--text-secondary);">${escapeHtml(dateStr)}</span>
        </div>
        <h4 style="margin:0.4rem 0 0.35rem 0; font-size:1.06rem; color:var(--text-primary); font-weight:600;">${escapeHtml(p.title)}</h4>
        <p style="font-size:0.86rem; color:var(--text-secondary); font-weight:400; line-height:1.55; white-space: pre-wrap; overflow:hidden; text-overflow:ellipsis; display:-webkit-box; -webkit-line-clamp:2; line-clamp:2; -webkit-box-orient:vertical;">${escapeHtml(plainPreview)}</p>
        <div class="comm-card-footer">
          <div class="comm-stats-group">
            <span>추천 ${p._likes}</span>
            <span>댓글 ${p._comments}</span>
            <span>조회 ${p._views}</span>
            ${isScrapped ? `<span style="color:var(--sale-red);">스크랩됨</span>` : ''}
          </div>
          <span style="color:var(--accent-gold);">상세 보기</span>
        </div>
      </div>
    `;
  }).join('');
}

/* ============================================================================
   [SECTION 07] 키보드 연속 입력 & 에디터 줄바꿈 엔진 (Editor & Keyboard UX)
   ============================================================================ */
function setupEnhancedEditorAndEffects() {
  ['btnToolColor', 'btnToolHighlight', 'editorTextColorSelect', 'editorHighlightSelect'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.remove();
  });

  const editorEl = document.getElementById('writeContentEditor');
  if (editorEl && !editorEl.dataset.enterBound) {
    editorEl.dataset.enterBound = '1';
    editorEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.isComposing && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        if (!document.execCommand('insertLineBreak', false, null)) {
          document.execCommand('insertHTML', false, '<br><br>');
        }
        handleEditorTyping();
      }
    });
  }

  let holdRepeatTimer = null;
  let holdLastKey = '';
  let holdNativeRepeatFired = false;

  document.addEventListener('keydown', (e) => {
    const target = e.target;
    if (!target) return;
    if (target.id === 'writeContentEditor' && e.key === 'Enter') return;
    const isEditable = target.isContentEditable || target.tagName === 'TEXTAREA' || target.tagName === 'INPUT';
    if (!isEditable) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    if (e.repeat) {
      holdNativeRepeatFired = true;
      return;
    }

    if (e.key && e.key.length === 1) {
      holdLastKey = e.key;
      holdNativeRepeatFired = false;
      clearInterval(holdRepeatTimer);
      const startTime = Date.now();
      holdRepeatTimer = setInterval(() => {
        if (holdNativeRepeatFired) {
          clearInterval(holdRepeatTimer);
          return;
        }
        if (Date.now() - startTime < 350) return;
        if (document.activeElement !== target) {
          clearInterval(holdRepeatTimer);
          return;
        }
        if (target.isContentEditable) {
          document.execCommand('insertText', false, holdLastKey);
          handleEditorTyping();
        } else if (typeof target.selectionStart === 'number') {
          const st = target.selectionStart;
          const en = target.selectionEnd;
          target.value = target.value.slice(0, st) + holdLastKey + target.value.slice(en);
          target.selectionStart = target.selectionEnd = st + holdLastKey.length;
        }
      }, 45);
    }
  });

  ['keyup', 'blur'].forEach(ev => {
    window.addEventListener(ev, () => {
      clearInterval(holdRepeatTimer);
      holdRepeatTimer = null;
    });
  });
}

function showPostWritePage(editPostObj = null) {
  if (!currentUser && supabaseClient) {
    alert('로그인이 필요한 기능입니다.');
    openModal('loginModal');
    return;
  }
  const form = document.getElementById('standalonePostForm');
  form.reset();
  document.getElementById('writeOptNotice').style.display = isUserAdmin(currentUser) ? 'block' : 'none';
  const headingEl = document.getElementById('postWriteHeading');
  const submitBtn = document.getElementById('btnSubmitPost');
  const editorEl = document.getElementById('writeContentEditor');

  if (editPostObj) {
    editingPostId = editPostObj.id;
    const stats = getPostStats(editPostObj);
    if (headingEl) headingEl.innerText = '커뮤니티 게시글 수정';
    if (submitBtn) submitBtn.innerText = '수정 내용 저장';
    document.getElementById('writeCategorySelect').value = stats.editedCategory || editPostObj.category || '자유수다';
    if (document.getElementById('writePluginTag')) document.getElementById('writePluginTag').value = stats.pluginTag || '';
    document.getElementById('writeTitle').value = stats.editedTitle || editPostObj.title || '';
    const rawBody = stats.editedContent || editPostObj.content || '';
    if (editorEl) editorEl.innerHTML = storedTextToWysiwygHtml(rawBody);
    document.getElementById('editorGuideOverlay').style.opacity = '0';
  } else {
    editingPostId = null;
    if (headingEl) headingEl.innerText = '프로듀서 커뮤니티 글 작성';
    if (submitBtn) submitBtn.innerText = '작성 완료 및 등록';
    if (editorEl) editorEl.innerHTML = '';
    document.getElementById('editorGuideOverlay').style.opacity = '0.8';
  }
  updateToolbarActiveState();
  showPage('postWrite');
}

function cancelPostWrite() { editingPostId = null; showPage('community'); }

function handleEditorTyping() {
  const editorEl = document.getElementById('writeContentEditor');
  const overlay = document.getElementById('editorGuideOverlay');
  if (!editorEl || !overlay) return;
  const textLen = (editorEl.innerText || '').replace(/\u200B/g, '').trim().length;
  overlay.style.opacity = textLen > 0 ? '0' : '0.8';
  updateToolbarActiveState();
}

function updateToolbarActiveState() {
  try {
    const boldBtn = document.getElementById('btnToolBold');
    const underBtn = document.getElementById('btnToolUnderline');
    if (boldBtn) boldBtn.classList.toggle('active', document.queryCommandState('bold'));
    if (underBtn) underBtn.classList.toggle('active', document.queryCommandState('underline'));
  } catch (e) {}
}

function formatEditorText(command) {
  const editorEl = document.getElementById('writeContentEditor');
  if (!editorEl) return;
  editorEl.focus();
  if (command === 'bold' || command === 'underline') {
    document.execCommand(command, false, null);
  }
  handleEditorTyping();
}

function insertTextAtEditorCursor(text) {
  const editorEl = document.getElementById('writeContentEditor');
  if (!editorEl) return;
  editorEl.focus();
  if (!document.execCommand('insertText', false, text)) {
    editorEl.innerHTML += escapeHtml(text).replace(/\n/g, '<br>');
  }
  handleEditorTyping();
}

function insertEditorLink() {
  const url = prompt('삽입할 웹 링크 URL을 입력하세요 (https:// 포함):', 'https://');
  if (!url || !/^https?:\/\//i.test(url.trim())) return;
  insertTextAtEditorCursor(` [링크](${url.trim()}) `);
}

function insertEditorMedia(type) {
  let label = '이미지 URL';
  if (type === 'video') label = '유튜브 영상 URL';
  if (type === 'audio') label = 'SoundCloud 링크 또는 오디오(.mp3/.wav) URL';
  const url = prompt(`첨부할 ${label}을 입력하세요 (https:// 포함):`, 'https://');
  if (!url || !/^https?:\/\//i.test(url.trim())) return;
  if (type === 'image') insertTextAtEditorCursor(`\n![이미지첨부](${url.trim()})\n`);
  else if (type === 'audio') insertTextAtEditorCursor(`\n[오디오링크](${url.trim()})\n`);
  else insertTextAtEditorCursor(`\n[동영상링크](${url.trim()})\n`);
}

async function handleStandalonePostSubmit(e) {
  e.preventDefault();
  const btn = document.getElementById('btnSubmitPost');
  await withSubmitLock('postSubmit', btn, async () => {
    const category = document.getElementById('writeCategorySelect').value;
    const pluginTag = document.getElementById('writePluginTag')?.value.trim() || '';
    const title = document.getElementById('writeTitle').value.trim();
    const editorEl = document.getElementById('writeContentEditor');
    const content = serializeWysiwygEditor(editorEl);

    if (!content) { alert('본문 내용을 입력해 주세요.'); editorEl?.focus(); return; }
    if (category === '공지사항' && !isUserAdmin(currentUser)) { alert('공지사항은 관리자만 작성할 수 있습니다.'); return; }

    if (editingPostId !== null) {
      const metaMap = getPostMetaMap();
      const key = String(editingPostId);
      metaMap[key] = { ...(metaMap[key] || {}), editedCategory: category, editedTitle: title, editedContent: content, pluginTag, daw: currentUserDaw };
      savePostMetaMap(metaMap);
      if (supabaseClient) {
        try {
          const numId = !isNaN(Number(editingPostId)) ? Number(editingPostId) : editingPostId;
          await supabaseClient.from('posts').update({ category, title, content }).eq('id', numId);
        } catch (err) {}
      }
      const target = rawCommunityPosts.find(p => String(p.id) === String(editingPostId));
      if (target) { target.category = category; target.title = title; target.content = content; }
      const finishedId = editingPostId;
      editingPostId = null;
      alert('게시글이 수정되었습니다.');
      openPostDetail(finishedId);
      return;
    }

    if (!supabaseClient) {
      rawCommunityPosts.unshift({
        id: Date.now(), category, author_nickname: originalNickname || '@aftrdry',
        author_daw: currentUserDaw, plugin_tag: pluginTag, title, content,
        views: 1, likes_count: 0, created_at: new Date().toISOString()
      });
      alert('게시글이 등록되었습니다.');
      showPage('community');
      return;
    }

    const { data: { session } } = await supabaseClient.auth.getSession();
    if (!session) { alert('로그인이 만료되었습니다.'); openModal('loginModal'); return; }
    const user = session.user;
    const nickname = originalNickname || user.user_metadata?.nickname || '@' + user.email.split('@')[0];
    const { data: insertedData, error } = await supabaseClient.from('posts').insert([{ user_id: user.id, author_nickname: nickname, category, title, content }]).select().maybeSingle();
    if (error) {
      alert('게시글 작성 실패: ' + error.message);
    } else {
      if (insertedData && insertedData.id) {
        const metaMap = getPostMetaMap();
        metaMap[String(insertedData.id)] = { daw: currentUserDaw, pluginTag, extraViews: 1, extraLikes: 0 };
        savePostMetaMap(metaMap);
      }
      alert('게시글이 등록되었습니다.');
      showPage('community');
      await fetchCommunityPosts();
    }
  });
}

function isUserOwnerOfPost(post) {
  if (!currentUser || !post) return false;
  const emailPrefix = currentUser.email ? currentUser.email.split('@')[0] : '';
  const userNick = originalNickname || currentUser.user_metadata?.nickname || (emailPrefix ? '@' + emailPrefix : '');
  if (isUserAdmin(currentUser)) return true;
  if (post.user_id && String(currentUser.id) === String(post.user_id)) return true;
  if (post.author_nickname) {
    const cleanAuthor = post.author_nickname.replace(/^@/, '');
    const cleanUser = userNick.replace(/^@/, '');
    if (cleanAuthor === cleanUser || cleanAuthor === emailPrefix) return true;
  }
  return false;
}

function openPostDetail(id, skipHistory = false) {
  const post = rawCommunityPosts.find(p => String(p.id) === String(id));
  if (!post) return;
  currentOpenPostId = post.id;
  const metaMap = getPostMetaMap();
  const strId = String(post.id);
  metaMap[strId] = { ...(metaMap[strId] || {}), extraViews: ((metaMap[strId] && metaMap[strId].extraViews) || 0) + 1 };
  savePostMetaMap(metaMap);

  const stats = getPostStats(post);
  const displayCategory = stats.editedCategory || post.category;
  const displayTitle = stats.editedTitle || post.title;
  const displayContent = stats.editedContent || post.content;
  const container = document.getElementById('postDetailContainer');
  const actionBtns = document.getElementById('postDetailActionBtns');
  const dateStr = new Date(post.created_at).toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  const isMyPost = isUserOwnerOfPost(post);
  const safeId = typeof post.id === 'string' ? `'${post.id}'` : post.id;
  const isScrapped = getScrappedPostIds().includes(strId);

  actionBtns.innerHTML = `
    <button type="button" class="nav-btn" onclick="openReportModal('post', ${safeId}, '${escapeHtml(displayTitle)}')">신고하기</button>
    ${isMyPost ? `<button type="button" class="nav-btn" onclick="triggerEditCurrentPost(${safeId})">수정하기</button>` : ''}
    ${isMyPost ? `<button type="button" class="nav-btn danger-outline-btn" onclick="deletePost(${safeId})">삭제하기</button>` : ''}
  `;
  container.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.5rem; margin-bottom:1.1rem;">
      <div style="display:flex; align-items:center; flex-wrap:wrap; gap:0.35rem;">
        <span class="comm-category-badge ${displayCategory === '공지사항' ? 'notice' : ''}">${escapeHtml(displayCategory)}</span>
        <span class="comm-author" style="font-size:0.95rem;">${escapeHtml(post.author_nickname)}</span>
        ${stats.daw ? `<span class="comm-daw-badge">${escapeHtml(stats.daw)}</span>` : ''}
        ${stats.pluginTag ? `<span class="comm-plugin-tag"># ${escapeHtml(stats.pluginTag)}</span>` : ''}
      </div>
      <div style="font-size:0.8rem; color:var(--text-secondary);">
        <span>조회 ${stats.views}</span> · <span>${escapeHtml(dateStr)}</span>
      </div>
    </div>
    <h2 style="font-size:1.6rem; font-weight:700; margin-bottom:1.1rem; color:var(--text-primary); line-height:1.4;">${escapeHtml(displayTitle)}</h2>
    <div style="font-size:0.96rem; color:var(--text-primary); font-weight:400; line-height:1.85; white-space: pre-wrap; word-break: break-word; padding: 1.4rem 0; border-top:1px solid var(--border-color);">${renderSafeContent(displayContent)}</div>
    <div class="post-upvote-bar">
      <div style="display:flex; gap:0.55rem; flex-wrap:wrap;">
        <button type="button" id="btnPostUpvote" class="upvote-action-btn ${stats.voted ? 'voted' : ''}" onclick="togglePostUpvote(${safeId})">
          <span>유익한 글 추천</span>
          <span id="postUpvoteCountText" style="color:var(--sale-red);">${stats.likes}</span>
        </button>
        <button type="button" id="btnPostScrap" class="upvote-action-btn ${isScrapped ? 'voted' : ''}" onclick="toggleScrapPost(${safeId}, event)">
          ${isScrapped ? '스크랩됨' : '+ 스크랩'}
        </button>
      </div>
      <span style="font-size:0.8rem; color:var(--text-secondary);">도움이 되었다면 추천 또는 스크랩해 두세요.</span>
    </div>
  `;
  renderPostComments(post.id);
  showPage('postDetail', skipHistory);
}

function triggerEditCurrentPost(id) {
  const post = rawCommunityPosts.find(p => String(p.id) === String(id));
  if (post) showPostWritePage(post);
}

function togglePostUpvote(postId) {
  const post = rawCommunityPosts.find(p => String(p.id) === String(postId));
  if (!post) return;
  const map = getPostMetaMap();
  const key = String(post.id);
  const current = map[key] || {};
  const nextVoted = !current.voted;
  map[key] = { ...current, voted: nextVoted, extraLikes: Math.max(0, (Number(current.extraLikes) || 0) + (nextVoted ? 1 : -1)) };
  savePostMetaMap(map);
  const stats = getPostStats(post);
  document.getElementById('btnPostUpvote')?.classList.toggle('voted', stats.voted);
  const countEl = document.getElementById('postUpvoteCountText');
  if (countEl) countEl.innerText = stats.likes;
}

async function renderPostComments(postId) {
  const listEl = document.getElementById('postCommentsList');
  const badgeEl = document.getElementById('postCommentCountBadge');
  if (!listEl) return;
  const strPostId = String(postId);
  if (supabaseClient) {
    try {
      const numId = !isNaN(Number(postId)) ? Number(postId) : postId;
      const { data, error } = await supabaseClient.from('comments').select('*').eq('post_id', numId).order('created_at', { ascending: true });
      if (!error && data) postCommentsCache[strPostId] = data;
    } catch (e) {}
  }
  const dbList = postCommentsCache[strPostId] || [];
  const localList = (getLocalCommentsMap())[strPostId] || [];
  const merged = [];
  const seen = new Set();
  dbList.concat(localList).forEach(c => {
    const key = String(c.id || c.created_at);
    if (!seen.has(key)) { seen.add(key); merged.push(c); }
  });
  if (badgeEl) badgeEl.innerText = merged.length;
  if (merged.length === 0) {
    listEl.innerHTML = `<div style="padding:1.4rem; text-align:center; color:var(--text-secondary); font-size:0.85rem; background:var(--bg-color); border:1px solid var(--border-color); border-radius:8px;">등록된 댓글이 없습니다.</div>`;
    return;
  }
  listEl.innerHTML = merged.map(c => {
    const cDate = new Date(c.created_at).toLocaleDateString('ko-KR', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    const emailPrefix = currentUser?.email ? currentUser.email.split('@')[0] : '';
    const userNick = originalNickname || currentUser?.user_metadata?.nickname || (emailPrefix ? '@' + emailPrefix : '');
    const canDelete = currentUser && (isUserAdmin(currentUser) || (c.user_id && String(c.user_id) === String(currentUser.id)) || (c.author_nickname && c.author_nickname.replace(/^@/, '') === userNick.replace(/^@/, '')));
    const safeCommentId = typeof c.id === 'string' ? `'${c.id}'` : c.id;
    const shortSnippet = String(c.content || '').substring(0, 30);
    return `
      <div class="comm-comment-item">
        <div class="comm-comment-top">
          <div>
            <span class="comm-author" style="font-size:0.86rem;">${escapeHtml(c.author_nickname)}</span>
            ${c.author_daw ? `<span class="comm-daw-badge">${escapeHtml(c.author_daw)}</span>` : ''}
            <span style="font-size:0.74rem; color:var(--text-secondary);">${escapeHtml(cDate)}</span>
          </div>
          <div style="display:flex; gap:0.35rem;">
            <button type="button" class="nav-btn" style="padding:0.2rem 0.58rem; font-size:0.73rem;" onclick="openReportModal('comment', ${safeCommentId}, '${escapeHtml(shortSnippet)}')">신고</button>
            ${canDelete ? `<button type="button" class="nav-btn danger-outline-btn" style="padding:0.2rem 0.58rem; font-size:0.73rem;" onclick="deleteCommentItem('${escapeHtml(strPostId)}', ${safeCommentId})">삭제</button>` : ''}
          </div>
        </div>
        <div class="comm-comment-body">${renderSafeContent(c.content)}</div>
      </div>
    `;
  }).join('');
}

async function handleCommentSubmit(e) {
  e.preventDefault();
  if (!currentUser && supabaseClient) { alert('댓글을 작성하려면 로그인이 필요합니다.'); openModal('loginModal'); return; }
  if (currentOpenPostId === null) return;
  const btn = document.getElementById('btnSubmitComment');
  await withSubmitLock('commentSubmit', btn, async () => {
    const inputEl = document.getElementById('commentInputText');
    const content = inputEl.value.trim();
    if (!content) return;
    const strPostId = String(currentOpenPostId);
    const emailPrefix = currentUser?.email ? currentUser.email.split('@')[0] : 'producer';
    const nickname = originalNickname || currentUser?.user_metadata?.nickname || '@' + emailPrefix;
    let savedDbComment = null;
    if (supabaseClient && currentUser) {
      try {
        const numPostId = !isNaN(Number(currentOpenPostId)) ? Number(currentOpenPostId) : currentOpenPostId;
        const { data, error } = await supabaseClient.from('comments').insert([{ post_id: numPostId, user_id: currentUser.id, author_nickname: nickname, author_daw: currentUserDaw, content }]).select().maybeSingle();
        if (!error && data) savedDbComment = data;
      } catch (err) {}
    }
    if (!savedDbComment) {
      const localMap = getLocalCommentsMap();
      if (!localMap[strPostId]) localMap[strPostId] = [];
      localMap[strPostId].push({ id: 'local_' + Date.now(), post_id: currentOpenPostId, user_id: currentUser?.id || 'local', author_nickname: nickname, author_daw: currentUserDaw, content, created_at: new Date().toISOString() });
      saveLocalCommentsMap(localMap);
    }
    inputEl.value = '';
    await renderPostComments(currentOpenPostId);
  });
}

async function deleteCommentItem(postId, commentId) {
  if (!confirm('이 댓글을 삭제하시겠습니까?')) return;
  const strPostId = String(postId);
  const localMap = getLocalCommentsMap();
  if (localMap[strPostId]) {
    localMap[strPostId] = localMap[strPostId].filter(c => String(c.id) !== String(commentId));
    saveLocalCommentsMap(localMap);
  }
  if (postCommentsCache[strPostId]) {
    postCommentsCache[strPostId] = postCommentsCache[strPostId].filter(c => String(c.id) !== String(commentId));
  }
  if (supabaseClient && !String(commentId).startsWith('local_')) {
    try {
      const numCid = !isNaN(Number(commentId)) ? Number(commentId) : commentId;
      await supabaseClient.from('comments').delete().eq('id', numCid);
    } catch (e) {}
  }
  if (currentOpenPostId && String(currentOpenPostId) === strPostId) await renderPostComments(postId);
}

async function deletePost(id) {
  if (!confirm('정말 이 게시글을 삭제하시겠습니까?')) return;
  markIdAsDeleted(DELETED_POSTS_STORAGE_KEY, id);
  rawCommunityPosts = rawCommunityPosts.filter(p => String(p.id) !== String(id));
  if (supabaseClient) {
    try {
      const { data: { session } } = await supabaseClient.auth.getSession();
      if (session) {
        const numId = !isNaN(Number(id)) ? Number(id) : id;
        const { data, error } = await supabaseClient.from('posts').delete().eq('id', numId).select();
        if (!error && (!data || data.length === 0)) {
          await supabaseClient.from('posts').delete().match({ id: numId, user_id: session.user.id });
        }
      }
    } catch (err) {}
  }
  alert('게시글이 삭제되었습니다.');
  updateScrappedPostCountBadge();
  showPage('community');
  renderCommunityPosts();
}

/* ============================================================================
   [SECTION 08] 마이페이지, 회원 인증(로그인/가입) & 어드민 대시보드 (Auth, MyPage & Admin)
   ============================================================================ */
function switchMyPageTab(tabName, el) {
  document.querySelectorAll('#myPageView .cat-chip').forEach(c => c.classList.remove('active'));
  if (el) el.classList.add('active');
  document.getElementById('mpTabProfile').style.display = tabName === 'profile' ? 'block' : 'none';
  document.getElementById('mpTabSecurity').style.display = tabName === 'security' ? 'block' : 'none';
  document.getElementById('mpTabActivity').style.display = tabName === 'activity' ? 'block' : 'none';
  if (tabName === 'activity') {
    pullLatestCloudPreferences().then(() => fetchMyActivityPosts());
  }
}

async function initMyPageData() {
  if (!supabaseClient) {
    originalNickname = '@aftrdry';
    document.getElementById('myPageEmail').value = 'aftrdry@outlook.kr';
    document.getElementById('myPageNickname').value = originalNickname;
    document.getElementById('myPageDaw').value = currentUserDaw;
    onNicknameInputChanged();
    return;
  }
  try {
    const { data: { session } } = await supabaseClient.auth.getSession();
    if (!session) return;
    currentUser = session.user;
    document.getElementById('myPageEmail').value = currentUser.email || '';
    const { data } = await supabaseClient.from('profiles').select('nickname, main_daw').eq('id', currentUser.id).maybeSingle();
    if (data && data.nickname) {
      originalNickname = data.nickname;
      document.getElementById('myPageNickname').value = originalNickname;
      if (data.main_daw) { currentUserDaw = data.main_daw; document.getElementById('myPageDaw').value = data.main_daw; }
    } else {
      originalNickname = currentUser.user_metadata?.nickname || '@' + currentUser.email.split('@')[0];
      document.getElementById('myPageNickname').value = originalNickname;
    }
    onNicknameInputChanged();
    if (document.getElementById('mpTabActivity')?.style.display !== 'none') {
      fetchMyActivityPosts();
    }
  } catch (err) {}
}

function onNicknameInputChanged() {
  const inputVal = document.getElementById('myPageNickname').value.trim();
  const msgEl = document.getElementById('nicknameCheckMsg');
  const saveBtn = document.getElementById('btnSaveProfile');
  if (inputVal === originalNickname) {
    isNicknameVerified = true;
    msgEl.style.color = 'var(--text-secondary)';
    msgEl.innerText = '현재 본인의 닉네임입니다.';
    saveBtn.disabled = false; saveBtn.style.opacity = '1'; saveBtn.style.cursor = 'pointer';
  } else {
    isNicknameVerified = false;
    msgEl.style.color = 'var(--sale-red)';
    msgEl.innerText = '닉네임 변경 시 [중복 확인] 버튼을 눌러주세요.';
    saveBtn.disabled = true; saveBtn.style.opacity = '0.5'; saveBtn.style.cursor = 'not-allowed';
  }
}

async function checkNicknameDuplicate() {
  const nickname = document.getElementById('myPageNickname').value.trim();
  const msgEl = document.getElementById('nicknameCheckMsg');
  const saveBtn = document.getElementById('btnSaveProfile');
  if (!nickname) { alert('닉네임을 입력해 주세요.'); return; }
  if (nickname === originalNickname || !supabaseClient) {
    isNicknameVerified = true;
    msgEl.style.color = 'var(--text-primary)';
    msgEl.innerText = '사용 가능한 닉네임입니다.';
    saveBtn.disabled = false; saveBtn.style.opacity = '1'; saveBtn.style.cursor = 'pointer';
    return;
  }
  const { data } = await supabaseClient.from('profiles').select('id').eq('nickname', nickname).maybeSingle();
  if (data) {
    isNicknameVerified = false;
    msgEl.style.color = 'var(--sale-red)';
    msgEl.innerText = '이미 사용 중인 닉네임입니다.';
    saveBtn.disabled = true; saveBtn.style.opacity = '0.5'; saveBtn.style.cursor = 'not-allowed';
  } else {
    isNicknameVerified = true;
    msgEl.style.color = 'var(--text-primary)';
    msgEl.innerText = '사용 가능한 닉네임입니다.';
    saveBtn.disabled = false; saveBtn.style.opacity = '1'; saveBtn.style.cursor = 'pointer';
  }
}

async function handleProfileUpdateSubmit(e) {
  e.preventDefault();
  const saveBtn = document.getElementById('btnSaveProfile');
  await withSubmitLock('profileUpdate', saveBtn, async () => {
    const nickname = document.getElementById('myPageNickname').value.trim();
    const main_daw = document.getElementById('myPageDaw').value;
    currentUserDaw = main_daw;
    try { localStorage.setItem('plugazit_user_daw', main_daw); } catch (err) {}
    if (!isNicknameVerified) { alert('닉네임 중복 확인을 완료해 주세요.'); return; }
    if (!supabaseClient) { alert('프로필이 저장되었습니다.'); return; }
    const { data: { session } } = await supabaseClient.auth.getSession();
    if (!session) return;
    const { error } = await supabaseClient.from('profiles').upsert({ id: session.user.id, email: session.user.email, nickname, main_daw, updated_at: new Date() });
    if (error) alert('저장 실패: ' + error.message);
    else { alert('프로필 정보가 저장되었습니다.'); originalNickname = nickname; }
  });
}

async function handlePasswordChangeSubmit(e) {
  e.preventDefault();
  const btn = document.getElementById('btnChangePw');
  await withSubmitLock('pwChange', btn, async () => {
    const newPassword = document.getElementById('newPassword').value;
    const confirmNewPw = document.getElementById('confirmNewPassword').value;
    if (newPassword !== confirmNewPw) { alert('새 비밀번호가 일치하지 않습니다.'); return; }
    if (newPassword.length < 6) { alert('비밀번호는 6자리 이상이어야 합니다.'); return; }
    if (!supabaseClient) { alert('비밀번호가 변경되었습니다.'); return; }
    const { error } = await supabaseClient.auth.updateUser({ password: newPassword });
    if (error) alert('비밀번호 변경 실패: ' + error.message);
    else { alert('비밀번호가 변경되었습니다.'); e.target.reset(); }
  });
}

async function handleAccountDeleteRequest() {
  if (!confirm('정말 회원 탈퇴를 진행하시겠습니까?\n탈퇴 즉시 데이터가 파기되며 복구할 수 없습니다.')) return;
  if (supabaseClient) {
    try {
      const { data: { session } } = await supabaseClient.auth.getSession();
      if (session) {
        await supabaseClient.from('posts').delete().eq('user_id', session.user.id);
        await supabaseClient.from('profiles').delete().eq('id', session.user.id);
        await supabaseClient.auth.signOut();
      }
    } catch (err) {}
  }
  alert('회원 탈퇴 처리가 완료되었습니다.');
  location.reload();
}

async function fetchMyActivityPosts() {
  const savedDealsEl = document.getElementById('mySavedDealsList');
  const listEl = document.getElementById('myActivityList');
  const scrapEl = document.getElementById('myScrappedList');
  const deletedIds = getDeletedIds(DELETED_POSTS_STORAGE_KEY);
  const deletedDealIds = getDeletedIds(DELETED_DEALS_STORAGE_KEY);
  const scrappedIds = getScrappedPostIds();
  const savedDealIds = getSavedDealIds();

  if (savedDealsEl) {
    const mySavedDeals = dealsData.filter(d => savedDealIds.includes(String(d.id)) && !deletedDealIds.includes(String(d.id)));
    savedDealsEl.innerHTML = mySavedDeals.length === 0
      ? `<p style="color:var(--text-secondary); text-align:center; padding: 1.5rem;">관심 등록한 딜 상품이 없습니다.</p>`
      : mySavedDeals.map(d => {
          const safeDealId = typeof d.id === 'string' ? `'${d.id}'` : d.id;
          return `
            <div class="comm-card" style="display:flex; justify-content:space-between; align-items:center; gap:0.85rem; flex-wrap:nowrap;" onclick="openDealDetailModal(${safeDealId})">
              <div style="min-width:0; flex:1;">
                <div style="display:flex; align-items:center; gap:0.4rem; flex-wrap:wrap;">
                  <span class="brand-name">${escapeHtml(d.brand)}</span>
                  <span class="tag-badge tag-discount">${escapeHtml(getDealBadgeLabel(d))}</span>
                </div>
                <h4 style="margin:0.3rem 0 0.15rem 0; font-size:1.02rem; font-weight:700; word-break:keep-all;">${escapeHtml(d.title)}</h4>
                <p style="font-size:0.84rem; color:var(--sale-red); font-weight:600;">${escapeHtml(formatConvertedAmount(d.discountPrice, currentCurrency))}</p>
              </div>
              <button type="button" class="nav-btn danger-outline-btn" style="padding:0.38rem 0.72rem; font-size:0.76rem; white-space:nowrap; flex-shrink:0;" onclick="toggleSaveDeal(${safeDealId}, event)">관심 해제</button>
            </div>
          `;
        }).join('');
  }

  if (rawCommunityPosts.length === 0) await fetchCommunityPosts();

  const myPosts = rawCommunityPosts.filter(p => isUserOwnerOfPost(p) && !deletedIds.includes(String(p.id)));
  if (listEl) {
    listEl.innerHTML = myPosts.length === 0
      ? `<p style="color:var(--text-secondary); text-align:center; padding: 1.5rem;">작성한 게시글이 없습니다.</p>`
      : myPosts.map(p => {
          const safeId = typeof p.id === 'string' ? `'${p.id}'` : p.id;
          const stats = getPostStats(p);
          return `<div class="comm-card" onclick="openPostDetail(${safeId})"><span class="comm-category-badge">${escapeHtml(stats.editedCategory || p.category)}</span><h4 style="margin:0.35rem 0; font-size:1rem; font-weight:600;">${escapeHtml(stats.editedTitle || p.title)}</h4><p style="font-size:0.8rem; color:var(--text-secondary);">${escapeHtml(new Date(p.created_at).toLocaleDateString('ko-KR'))} · 추천 ${stats.likes} · 조회 ${stats.views}</p></div>`;
        }).join('');
  }

  if (scrapEl) {
    const myScrapped = rawCommunityPosts.filter(p => scrappedIds.includes(String(p.id)) && !deletedIds.includes(String(p.id)));
    scrapEl.innerHTML = myScrapped.length === 0
      ? `<p style="color:var(--text-secondary); text-align:center; padding: 1.5rem;">스크랩한 게시글이 없습니다.</p>`
      : myScrapped.map(p => {
          const safeId = typeof p.id === 'string' ? `'${p.id}'` : p.id;
          const stats = getPostStats(p);
          return `<div class="comm-card" onclick="openPostDetail(${safeId})"><span class="comm-category-badge">${escapeHtml(stats.editedCategory || p.category)}</span><span class="comm-author">${escapeHtml(p.author_nickname)}</span><h4 style="margin:0.35rem 0; font-size:1rem; font-weight:600;">${escapeHtml(stats.editedTitle || p.title)}</h4></div>`;
        }).join('');
  }
}

async function checkUserSession() {
  if (!supabaseClient) return;
  const { data: { session } } = await supabaseClient.auth.getSession();
  currentUser = session?.user || null;
  updateUIAuthStatus(currentUser);
  updateCartCountBadge();
  if (currentUser) {
    await pullLatestCloudPreferences();
    updateSavedDealCountBadge();
    updateScrappedPostCountBadge();
    updateCartCountBadge();
    renderDeals();
    startRealtimePreferenceSync();
    try {
      const { data } = await supabaseClient.from('profiles').select('nickname, main_daw').eq('id', currentUser.id).maybeSingle();
      if (data?.nickname) originalNickname = data.nickname;
      if (data?.main_daw) currentUserDaw = data.main_daw;
    } catch (e) {}
  }
}

function updateUIAuthStatus(user) {
  currentUser = user;
  document.getElementById('authNav').style.display = user ? 'none' : 'flex';
  document.getElementById('userNav').style.display = user ? 'flex' : 'none';
  const adminBtn = document.getElementById('navAdminBtn');
  const isAdmin = isUserAdmin(user);
  if (adminBtn) adminBtn.style.display = isAdmin ? 'block' : 'none';
  if (!isAdmin && currentActivePage === 'admin') {
    showPage('deals', true);
  }
  updateCartCountBadge();
}

async function handleLoginSubmit(e) {
  e.preventDefault();
  const btn = document.getElementById('btnLoginSubmit');
  await withSubmitLock('login', btn, async () => {
    const email = document.getElementById('loginEmail').value.trim();
    const password = document.getElementById('loginPassword').value;
    if (!supabaseClient) { closeModal('loginModal'); updateUIAuthStatus({ email }); alert('환영합니다.'); return; }
    const { error } = await supabaseClient.auth.signInWithPassword({ email, password });
    if (error) alert('로그인 실패: 이메일 또는 비밀번호를 확인해 주세요.');
    else { closeModal('loginModal'); await checkUserSession(); alert('로그인되었습니다.'); }
  });
}

async function handleSignupSubmit(e) {
  e.preventDefault();
  const btn = document.getElementById('btnSignupSubmit');
  await withSubmitLock('signup', btn, async () => {
    const nickname = document.getElementById('signupNickname').value.trim();
    const email = document.getElementById('signupEmail').value.trim().toLowerCase();
    const password = document.getElementById('signupPassword').value;
    if (!supabaseClient) { closeModal('signupModal'); alert('회원가입 완료.'); return; }

    try {
      const { data: existingEmail } = await supabaseClient.from('profiles').select('id').ilike('email', email).maybeSingle();
      if (existingEmail) {
        alert('이미 가입된 이메일 계정입니다. 로그인 창에서 로그인해 주세요.');
        return;
      }
      const { data: existingNick } = await supabaseClient.from('profiles').select('id').eq('nickname', nickname).maybeSingle();
      if (existingNick) {
        alert('이미 사용 중인 프로듀서 닉네임입니다. 다른 닉네임을 입력해 주세요.');
        return;
      }
    } catch (err) {}

    const { data, error } = await supabaseClient.auth.signUp({ email, password, options: { data: { nickname } } });
    if (error) {
      if (/already registered|already exists/i.test(error.message)) {
        alert('이미 가입된 이메일 계정입니다. 로그인해 주세요.');
      } else {
        alert('회원가입 실패: ' + error.message);
      }
      return;
    }

    if (data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      alert('이미 가입된 이메일 계정입니다. 로그인하거나 비밀번호 재설정을 이용해 주세요.');
      return;
    }

    closeModal('signupModal');
    alert('가입 완료. 이메일 인증 확인 후 로그인해 주세요.');
  });
}

async function handleResetPasswordSubmit(e) {
  e.preventDefault();
  const email = document.getElementById('resetEmail').value.trim();
  if (!supabaseClient) { alert('재설정 메일 발송됨.'); closeModal('resetPwModal'); return; }
  const { error } = await supabaseClient.auth.resetPasswordForEmail(email, { redirectTo: 'https://www.plugazit.com' });
  if (error) alert('요청 실패: ' + error.message);
  else { alert('비밀번호 재설정 메일이 발송되었습니다.'); closeModal('resetPwModal'); }
}

async function handleFindEmailSubmit(e) {
  e.preventDefault();
  const nickname = document.getElementById('findNickname').value.trim();
  if (!supabaseClient) { alert('이메일 힌트: af***@outlook.kr'); closeModal('findEmailModal'); return; }
  const { data } = await supabaseClient.from('profiles').select('email, nickname').eq('nickname', nickname).maybeSingle();
  if (!data) alert('해당 닉네임의 회원을 찾을 수 없습니다.');
  else {
    const parts = data.email.split('@');
    const masked = parts[0].substring(0, 2) + '*'.repeat(Math.max(2, parts[0].length - 2)) + '@' + parts[1];
    alert(`가입 이메일 힌트: [ ${masked} ]`);
    closeModal('findEmailModal');
  }
}

async function handleLogout() {
  if (supabaseClient) await supabaseClient.auth.signOut();
  alert('로그아웃 되었습니다.');
  location.reload();
}

async function handleDealSubmit(e) {
  e.preventDefault();
  if (!isUserAdmin(currentUser) && supabaseClient) { alert('관리자 권한이 없습니다.'); return; }
  const btn = document.getElementById('btnSubmitDeal');
  await withSubmitLock('dealSubmit', btn, async () => {
    const brand = document.getElementById('dealBrand').value.trim();
    const title = document.getElementById('dealTitle').value.trim();
    const cat = document.getElementById('dealMainCat').value;
    const sub = document.getElementById('dealSubCat')?.value.trim() || "전체";
    const orig = parseFloat(document.getElementById('dealOrigPrice').value) || 0;
    const disc = parseFloat(document.getElementById('dealDiscPrice').value) || 0;
    const desc = "";
    const storeUrl = document.getElementById('dealUrl').value.trim();
    let customImg = document.getElementById('dealImgUrl')?.value.trim() || "";
    const ytInput = document.getElementById('dealYoutubeInput')?.value.trim() || "";
    const rateNum = orig > 0 ? Math.round(((orig - disc) / orig) * 100) : (disc === 0 ? 100 : 0);
    const rateStr = disc === 0 ? "100% FREE" : `${rateNum}% OFF`;
    const defaults = buildDefaultSeasonalityAndHistory(orig, disc, rateNum);
    let insertedRowId = null;

    if (!isValidProductImageUrl(customImg, { brand, title }) && /^https?:\/\//i.test(storeUrl)) {
      const autoFetched = await fetchOfficialProductImage(storeUrl, { brand, title });
      if (autoFetched) customImg = autoFetched;
    }

    if (supabaseClient) {
      const { data: { session } } = await supabaseClient.auth.getSession();
      if (!session || !isUserAdmin(session.user)) { alert('관리자 세션이 유효하지 않습니다.'); return; }
      const { data, error } = await supabaseClient.from('deals').insert([{
        brand, title, cat, sub, description: desc, original_price: orig, discount_price: disc,
        store_url: storeUrl, img_url: customImg || null, youtube_id: ytInput || null, days_left: 14,
        seasonality: defaults.seasonality, price_history: defaults.priceHistory, created_by: session.user.id
      }]).select().maybeSingle();
      if (error) { alert('DB 저장 실패: ' + error.message); return; }
      if (data && data.id) insertedRowId = data.id;
    }

    const newDeal = {
      id: insertedRowId ? `db_${insertedRowId}` : (dealsData.length + 1), dbRowId: insertedRowId,
      brand, title, cat, sub, desc, original: orig, discountPrice: disc, discountRateNum: rateNum, discountRate: rateStr,
      storeUrl, daysLeft: 14, imgUrl: customImg, backupImgUrl: "",
      ytQuery: ytInput || `${brand} ${title} demo`.trim(),
      bestSeasonLabel: defaults.bestSeasonLabel, seasonality: defaults.seasonality, priceHistory: defaults.priceHistory
    };
    dealsData.unshift(newDeal);
    updateSavedDealCountBadge();
    updateCartCountBadge();
    renderDeals();
    alert('새로운 딜 정보가 등록되었습니다.');
    e.target.reset();
    showPage('deals');
  });
}

function openReportModal(targetType, targetId, targetTitle) {
  if (!currentUser && supabaseClient) { alert('신고 기능을 이용하려면 로그인이 필요합니다.'); openModal('loginModal'); return; }
  currentReportTarget = { targetType, targetId, targetTitle };
  const summaryEl = document.getElementById('reportTargetSummary');
  if (summaryEl) summaryEl.innerText = `신고 대상 (${targetType === 'comment' ? '댓글' : '게시글'}): ${targetTitle}`;
  document.getElementById('reportForm')?.reset();
  openModal('reportModal');
}

async function handleReportSubmit(e) {
  e.preventDefault();
  if (!currentReportTarget) return;
  const btn = document.getElementById('btnSubmitReport');
  await withSubmitLock('reportSubmit', btn, async () => {
    const reason = document.getElementById('reportReasonSelect').value;
    const detail = document.getElementById('reportDetailInput').value.trim();
    const reporterEmail = currentUser?.email || 'guest@plugazit.com';
    const newReport = {
      id: 'rep_' + Date.now(), targetType: currentReportTarget.targetType, targetId: currentReportTarget.targetId,
      targetTitle: currentReportTarget.targetTitle, postId: currentOpenPostId, reason, detail, reporterEmail,
      created_at: new Date().toISOString()
    };
    if (supabaseClient && currentUser) {
      try {
        await supabaseClient.from('reports').insert([{
          target_type: newReport.targetType, target_id: String(newReport.targetId),
          target_title: newReport.targetTitle, reason: newReport.reason, detail: newReport.detail, reporter_email: newReport.reporterEmail
        }]);
      } catch (err) {}
    }
    const reportList = getLocalReportsList();
    reportList.unshift(newReport);
    saveLocalReportsList(reportList);
    closeModal('reportModal');
    alert('신고가 접수되었습니다.');
  });
}

function openInquiryModal(defaultCategory = '') {
  const form = document.getElementById('inquiryForm');
  if (form) form.reset();
  const catSelect = document.getElementById('inquiryCategory');
  if (catSelect && defaultCategory) catSelect.value = defaultCategory;
  const emailInput = document.getElementById('inquiryReplyEmail');
  if (emailInput && currentUser?.email) emailInput.value = currentUser.email;
  openModal('inquiryModal');
}

async function handleInquirySubmit(e) {
  e.preventDefault();
  const btn = document.getElementById('btnSubmitInquiry');
  await withSubmitLock('inquirySubmit', btn, async () => {
    const category = document.getElementById('inquiryCategory').value;
    const replyEmail = document.getElementById('inquiryReplyEmail').value.trim();
    const title = document.getElementById('inquiryTitle').value.trim();
    const content = document.getElementById('inquiryContent').value.trim();
    if (!replyEmail || !title || !content) return;
    const newInquiry = {
      id: 'inq_' + Date.now(), category, replyEmail, title, content,
      userNickname: originalNickname || currentUser?.user_metadata?.nickname || 'Guest',
      created_at: new Date().toISOString()
    };
    if (supabaseClient) {
      try {
        await supabaseClient.from('inquiries').insert([{
          category: newInquiry.category, reply_email: newInquiry.replyEmail,
          title: newInquiry.title, content: newInquiry.content, user_nickname: newInquiry.userNickname
        }]);
      } catch (err) {}
    }
    const list = getLocalInquiriesList();
    list.unshift(newInquiry);
    saveLocalInquiriesList(list);
    closeModal('inquiryModal');
    alert('관리자에게 1:1 문의가 접수되었습니다.');
  });
}

async function renderAdminDashboard() {
  if (!isUserAdmin(currentUser)) return;
  await fetchCommunityPosts();

  const reportsEl = document.getElementById('adminReportsList');
  const inquiriesEl = document.getElementById('adminInquiriesList');
  const allPostsEl = document.getElementById('adminAllPostsList');
  const allCommentsEl = document.getElementById('adminAllCommentsList');
  let reports = getLocalReportsList();
  let inquiries = getLocalInquiriesList();

  if (supabaseClient) {
    try {
      const { data: dbReports } = await supabaseClient.from('reports').select('*').order('created_at', { ascending: false });
      if (dbReports) {
        const seen = new Set(reports.map(r => String(r.id)));
        dbReports.forEach(r => {
          const key = 'db_rep_' + r.id;
          if (!seen.has(key)) reports.push({ id: key, targetType: r.target_type || 'post', targetId: r.target_id, targetTitle: r.target_title || '', reason: r.reason || '', detail: r.detail || '', reporterEmail: r.reporter_email || '', created_at: r.created_at });
        });
      }
    } catch (e) {}
    try {
      const { data: dbInq } = await supabaseClient.from('inquiries').select('*').order('created_at', { ascending: false });
      if (dbInq) {
        const seen = new Set(inquiries.map(i => String(i.id)));
        dbInq.forEach(i => {
          const key = 'db_inq_' + i.id;
          if (!seen.has(key)) inquiries.push({ id: key, category: i.category || '문의', replyEmail: i.reply_email || '', title: i.title || '', content: i.content || '', userNickname: i.user_nickname || '', created_at: i.created_at });
        });
      }
    } catch (e) {}
  }

  const repCountEl = document.getElementById('adminReportCount');
  const inqCountEl = document.getElementById('adminInquiryCount');
  if (repCountEl) repCountEl.innerText = reports.length;
  if (inqCountEl) inqCountEl.innerText = inquiries.length;

  if (reportsEl) {
    reportsEl.innerHTML = reports.length === 0
      ? `<div style="padding:1.2rem; text-align:center; color:var(--text-secondary); font-size:0.84rem;">접수된 신고 내역이 없습니다.</div>`
      : reports.map(r => {
          const safeTargetId = typeof r.targetId === 'string' ? `'${r.targetId}'` : r.targetId;
          const safePostId = typeof r.postId === 'string' ? `'${r.postId}'` : (r.postId || safeTargetId);
          return `<div class="admin-ticket-card"><div class="admin-ticket-top"><span class="tag-badge" style="background:var(--sale-red-bg); color:var(--sale-red); border-color:var(--sale-red-border);">[${r.targetType === 'comment' ? '댓글' : '게시글'}] ${escapeHtml(r.reason)}</span><span style="font-size:0.74rem; color:var(--text-secondary);">${escapeHtml(new Date(r.created_at).toLocaleDateString('ko-KR'))}</span></div><div style="font-size:0.88rem; font-weight:600; margin:0.35rem 0;">대상: ${escapeHtml(r.targetTitle)}</div>${r.detail ? `<div style="font-size:0.8rem; color:var(--text-secondary); margin-bottom:0.4rem;">상세: ${escapeHtml(r.detail)}</div>` : ''}<div style="display:flex; gap:0.4rem; flex-wrap:wrap; margin-top:0.5rem;">${r.targetType === 'post' ? `<button type="button" class="nav-btn" style="padding:0.25rem 0.65rem; font-size:0.75rem;" onclick="openPostDetail(${safeTargetId})">글 보기</button><button type="button" class="nav-btn danger-outline-btn" style="padding:0.25rem 0.65rem; font-size:0.75rem;" onclick="adminForceDeletePost(${safeTargetId}, '${escapeHtml(r.id)}')">게시글 삭제</button>` : `<button type="button" class="nav-btn danger-outline-btn" style="padding:0.25rem 0.65rem; font-size:0.75rem;" onclick="adminForceDeleteComment(${safePostId}, ${safeTargetId}, '${escapeHtml(r.id)}')">댓글 삭제</button>`}<button type="button" class="nav-btn" style="padding:0.25rem 0.65rem; font-size:0.75rem;" onclick="resolveAdminReport('${escapeHtml(r.id)}')">처리 완료</button></div></div>`;
        }).join('');
  }

  if (inquiriesEl) {
    inquiriesEl.innerHTML = inquiries.length === 0
      ? `<div style="padding:1.2rem; text-align:center; color:var(--text-secondary); font-size:0.84rem;">접수된 문의 내역이 없습니다.</div>`
      : inquiries.map(inq => `<div class="admin-ticket-card"><div class="admin-ticket-top"><span class="tag-badge tag-discount">${escapeHtml(inq.category)}</span><span style="font-size:0.74rem; color:var(--text-secondary);">${escapeHtml(new Date(inq.created_at).toLocaleDateString('ko-KR'))}</span></div><div style="font-size:0.9rem; font-weight:600; margin:0.35rem 0;">${escapeHtml(inq.title)}</div><div style="font-size:0.82rem; color:var(--text-primary); white-space:pre-wrap; margin-bottom:0.5rem;">${escapeHtml(inq.content)}</div><div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.4rem;"><span style="font-size:0.75rem; color:var(--accent-gold); font-weight:600;">${escapeHtml(inq.replyEmail)} (${escapeHtml(inq.userNickname)})</span><div style="display:flex; gap:0.4rem;"><a href="mailto:${escapeHtml(inq.replyEmail)}?subject=${encodeURIComponent('[PlugAzit 답변] ' + inq.title)}" class="nav-btn" style="padding:0.25rem 0.65rem; font-size:0.75rem; text-decoration:none;">메일 답장</a><button type="button" class="nav-btn" style="padding:0.25rem 0.65rem; font-size:0.75rem;" onclick="resolveAdminInquiry('${escapeHtml(inq.id)}')">답변 완료</button></div></div></div>`).join('');
  }

  const deletedPostIds = getDeletedIds(DELETED_POSTS_STORAGE_KEY);
  const activePosts = rawCommunityPosts.filter(p => !deletedPostIds.includes(String(p.id)));
  const allPostsCountEl = document.getElementById('adminAllPostsCount');
  if (allPostsCountEl) allPostsCountEl.innerText = activePosts.length;
  if (allPostsEl) {
    allPostsEl.innerHTML = activePosts.length === 0
      ? `<div style="padding:1.2rem; text-align:center; color:var(--text-secondary); font-size:0.84rem;">등록된 게시글이 없습니다.</div>`
      : activePosts.map(p => {
          const stats = getPostStats(p);
          const safeId = typeof p.id === 'string' ? `'${p.id}'` : p.id;
          return `<div class="admin-ticket-card" style="display:flex; justify-content:space-between; align-items:center; gap:0.6rem;"><div style="overflow:hidden;"><div style="font-size:0.74rem; color:var(--accent-gold); font-weight:600;">[${escapeHtml(stats.editedCategory || p.category)}] ${escapeHtml(p.author_nickname)}</div><div style="font-size:0.86rem; font-weight:600; color:var(--text-primary); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(stats.editedTitle || p.title)}</div></div><div style="display:flex; gap:0.35rem; flex-shrink:0;"><button type="button" class="nav-btn" style="padding:0.25rem 0.6rem; font-size:0.74rem;" onclick="openPostDetail(${safeId})">열람</button><button type="button" class="nav-btn danger-outline-btn" style="padding:0.25rem 0.6rem; font-size:0.74rem;" onclick="adminForceDeletePost(${safeId})">삭제</button></div></div>`;
        }).join('');
  }

  const allComments = [];
  const seenCommentKeys = new Set();
  const localMap = getLocalCommentsMap();
  [postCommentsCache, localMap].forEach(sourceMap => {
    Object.keys(sourceMap).forEach(pid => {
      (sourceMap[pid] || []).forEach(c => {
        const k = String(c.id || c.created_at);
        if (!seenCommentKeys.has(k)) { seenCommentKeys.add(k); allComments.push({ ...c, _postId: pid }); }
      });
    });
  });

  const allCommentsCountEl = document.getElementById('adminAllCommentsCount');
  if (allCommentsCountEl) allCommentsCountEl.innerText = allComments.length;
  if (allCommentsEl) {
    allCommentsEl.innerHTML = allComments.length === 0
      ? `<div style="padding:1.2rem; text-align:center; color:var(--text-secondary); font-size:0.84rem;">등록된 댓글이 없습니다.</div>`
      : allComments.map(c => {
          const safeCid = typeof c.id === 'string' ? `'${c.id}'` : c.id;
          const safePid = typeof c._postId === 'string' ? `'${c._postId}'` : c._postId;
          return `<div class="admin-ticket-card" style="display:flex; justify-content:space-between; align-items:center; gap:0.6rem;"><div style="overflow:hidden;"><div style="font-size:0.74rem; color:var(--accent-gold); font-weight:600;">${escapeHtml(c.author_nickname)}</div><div style="font-size:0.84rem; color:var(--text-primary); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(c.content)}</div></div><div style="display:flex; gap:0.35rem; flex-shrink:0;"><button type="button" class="nav-btn" style="padding:0.25rem 0.6rem; font-size:0.74rem;" onclick="openPostDetail(${safePid})">원문</button><button type="button" class="nav-btn danger-outline-btn" style="padding:0.25rem 0.6rem; font-size:0.74rem;" onclick="adminForceDeleteComment(${safePid}, ${safeCid})">삭제</button></div></div>`;
        }).join('');
  }
}

async function adminForceDeletePost(postId, reportId = null) {
  await deletePost(postId);
  if (reportId) resolveAdminReport(reportId);
  showPage('admin');
}

async function adminForceDeleteComment(postId, commentId, reportId = null) {
  await deleteCommentItem(postId, commentId);
  if (reportId) resolveAdminReport(reportId);
  renderAdminDashboard();
}

function resolveAdminReport(reportId) {
  saveLocalReportsList(getLocalReportsList().filter(r => String(r.id) !== String(reportId)));
  renderAdminDashboard();
}

function resolveAdminInquiry(inquiryId) {
  saveLocalInquiriesList(getLocalInquiriesList().filter(i => String(i.id) !== String(inquiryId)));
  renderAdminDashboard();
}

/* ============================================================================
   [SECTION 09] 앱 초기화 부트스트랩 (App Bootstrap)
   ============================================================================ */
document.addEventListener('DOMContentLoaded', async () => {
  try {
    const savedTheme = localStorage.getItem('plugazit_theme');
    if (savedTheme === 'light' || savedTheme === 'dark') document.documentElement.setAttribute('data-theme', savedTheme);
    const savedDaw = localStorage.getItem('plugazit_user_daw');
    if (savedDaw) currentUserDaw = savedDaw;
    const savedLocaleRaw = localStorage.getItem(LOCALE_STORAGE_KEY);
    if (savedLocaleRaw) {
      const parsedLocale = JSON.parse(savedLocaleRaw);
      if (parsedLocale && I18N_DICT[parsedLocale.locale]) {
        currentLocale = parsedLocale.locale;
        currentCurrency = LOCALE_TO_CURRENCY[currentLocale] || parsedLocale.currency || 'KRW';
      }
    }
    window.history.replaceState({ page: 'deals', postId: null, modalId: null }, '', window.location.pathname);
  } catch (e) {}

  await syncFxRatesWithCache();
  applyLocaleStaticUI();
  setupEnhancedEditorAndEffects();
  renderSubCategories();
  updateSavedDealCountBadge();
  updateScrappedPostCountBadge();
  updateCartCountBadge();
  renderDeals();
  await checkUserSession();
  await fetchDealsFromSupabase();
});