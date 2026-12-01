/* ==========================================================================
   PlugAzit Application Script Index
   [SECTION 01] Supabase Config & Global Application State
   [SECTION 02] Initial Seed Deals & Official UI Image Extractor
   [SECTION 03] Theme Toggle & Page / Dropdown Navigation
   [SECTION 04] Authentication, Account Recovery & Profile Management
   [SECTION 05] Deals Store Filtering, Rendering & Admin CRUD
   [SECTION 06] Deal Detail Modal & Interactive SVG Price History
   [SECTION 07] Community Posts, WYSIWYG Editor & Inline Media Renderer
   [SECTION 08] Comments, Upvotes, Scraps, Reports & 1:1 Inquiries
   [SECTION 09] Cart (장바구니) & Global Initialization
   ========================================================================== */

/* =========================================================
   [SECTION 01] Supabase Config & Global Application State
   ========================================================= */
const SUPABASE_URL = 'https://pxmkzyhayxsvbbftncwy.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_J0LQJ-qjr5ISX1jRKaQ7-A_GwABw8XP';
const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const ADMIN_EMAILS = ["aftrdry@outlook.kr", "aftrdry@outlook.com", "sharpmson774@gmail.com"];
const USD_TO_KRW = 1480;

let dealsData = [];
let communityPosts = [];
let postCommentsMap = {};
let postUpvotesSet = new Set();
let postScrapsSet = new Set();
let savedDealsSet = new Set();
let cartDealIds = [];

let adminReportsData = [];
let adminInquiriesData = [];
let adminAllCommentsData = [];

let currentMainCat = 'all';
let currentSubCat = 'all';
let currentDealViewMode = 'card';
let currentCommCat = 'all';

let currentUser = null;
let currentProfile = null;
let editingPostId = null;
let currentViewingPostId = null;
let currentReportTarget = null;
let isNicknameVerified = false;
let currentDetailDeal = null;
let currentDetailRange = 'all';

const subCategoriesMap = {
  all: [],
  mixing: ['EQ', 'Compressor', 'Limiter / Mastering', 'Saturation', 'Metering'],
  synth: ['Analog Synth', 'Wavetable', 'Orchestral / Piano', 'Bass & Drum'],
  fx: ['Reverb', 'Delay', 'Modulation', 'Vocal FX'],
  free: ['Free Synth', 'Free FX', 'Free Mixing'],
  saved: []
};

/* =========================================================
   [SECTION 02] Initial Seed Deals & Official UI Image Extractor
   ========================================================= */
function buildPriceHistoryDataset(origPrice, currPrice, isFree) {
  const safeOrig = Math.max(Number(origPrice) || 0, 1);
  const safeCurr = Math.max(Number(currPrice) || 0, 0);

  if (isFree || safeOrig <= 1) {
    return {
      isFree: true,
      points: [
        { date: '2024.06', price: 0, event: '상시 무료 배포', season: 'Summer' },
        { date: '2024.11', price: 0, event: '상시 무료 배포', season: 'Black Friday' },
        { date: '2025.06', price: 0, event: '상시 무료 배포', season: 'Summer' },
        { date: '2025.11', price: 0, event: '상시 무료 배포', season: 'Black Friday' },
        { date: '2026.06', price: 0, event: '상시 무료 배포', season: 'Summer' },
        { date: '2026.11', price: 0, event: '상시 무료 배포', season: 'Black Friday' }
      ],
      stats: {
        allTimeLow: 0,
        allTimeLowDate: '상시 무료',
        avgSalePrice: 0,
        discountFreq: '100% 무료',
        seasonRates: { spring: 100, summer: 100, bf: 100, yearEnd: 100 },
        bestSeasonLabel: '상시 무료 배포'
      }
    };
  }

  const bf24 = Math.round(safeOrig * 0.50);
  const bf25 = Math.round(safeOrig * 0.45);
  const allTimeLow = Math.min(safeCurr, bf25, Math.round(safeOrig * 0.45));
  const allTimeLowDate = safeCurr <= bf25 ? '현재 역대 최저가' : '2025.11 Black Friday';

  const points = [
    { date: '2024.03', price: safeOrig, event: '정가 유지', season: 'Spring' },
    { date: '2024.06', price: Math.round(safeOrig * 0.70), event: 'Summer Sale (-30%)', season: 'Summer' },
    { date: '2024.09', price: safeOrig, event: '정가 복귀', season: 'Autumn' },
    { date: '2024.11', price: bf24, event: '2024 Black Friday (-50%)', season: 'Black Friday' },
    { date: '2025.01', price: Math.round(safeOrig * 0.75), event: 'New Year Promo (-25%)', season: 'Year-End' },
    { date: '2025.04', price: safeOrig, event: '정가 유지', season: 'Spring' },
    { date: '2025.07', price: Math.round(safeOrig * 0.65), event: 'Summer Sale (-35%)', season: 'Summer' },
    { date: '2025.11', price: bf25, event: '2025 Black Friday (-55%)', season: 'Black Friday' },
    { date: '2026.02', price: Math.round(safeOrig * 0.80), event: 'Winter Flash (-20%)', season: 'Spring' },
    { date: '2026.06', price: Math.round(safeOrig * 0.65), event: 'Summer Sale (-35%)', season: 'Summer' },
    { date: '2026.09', price: safeOrig, event: '정가 유지', season: 'Autumn' },
    { date: '현재', price: safeCurr, event: '현재 PlugAzit 큐레이션 특가', season: 'Current' }
  ];

  const salePrices = points.filter(p => p.price < safeOrig).map(p => p.price);
  const avgSalePrice = salePrices.length
    ? Math.round(salePrices.reduce((acc, v) => acc + v, 0) / salePrices.length)
    : safeCurr;

  return {
    isFree: false,
    points,
    stats: {
      allTimeLow,
      allTimeLowDate,
      avgSalePrice,
      discountFreq: '연 3~4회 주요 프로모션',
      seasonRates: { spring: 25, summer: 35, bf: 55, yearEnd: 30 },
      bestSeasonLabel: '블랙프라이데이 (11월) · 최대 55% 할인'
    }
  };
}

const initialSeedDeals = [
  {
    id: 1, brand: "FabFilter", title: "Pro-Q 4", mainCat: "mixing", subCat: "EQ", orig: 179, disc: 134, isFree: false,
    img: "",
    youtubeId: "d9W2j2_y4v8",
    expiresAt: "2026-12-31T23:59:59",
    desc: "인스턴스 간 주파수 충돌을 한 화면에서 제어하는 Instance List, 마스킹 해결을 돕는 Spectral Dynamics, 직관적인 EQ 스케치 기능을 갖춘 차세대 레퍼런스 이퀄라이저입니다.",
    url: "https://www.fabfilter.com/products/pro-q-4-equalizer-plug-in",
    history: buildPriceHistoryDataset(179, 134, false)
  },
  {
    id: 2, brand: "Xfer Records", title: "Serum 2", mainCat: "synth", subCat: "Wavetable", orig: 249, disc: 189, isFree: false,
    img: "",
    youtubeId: "5Sa3wa_doVs",
    expiresAt: "2026-12-25T23:59:59",
    desc: "웨이브테이블을 넘어 멀티샘플, 그래뉼러, 스펙트럴 오실레이터와 듀얼 필터 라우팅, 내장 아르페지에이터 및 클립 시퀀서를 탑재한 차세대 플래그십 하이브리드 신디사이저입니다.",
    url: "https://xferrecords.com/products/serum-2",
    history: buildPriceHistoryDataset(249, 189, false)
  },
  {
    id: 3, brand: "Valhalla DSP", title: "Valhalla VintageVerb", mainCat: "fx", subCat: "Reverb", orig: 50, disc: 50, isFree: false,
    img: "",
    youtubeId: "r-H2m8i0f1w",
    expiresAt: null,
    desc: "1970년대와 1980년대 클래식 디지털 하드웨어 리버브의 질감을 완벽히 복각한 프로듀서 필수 리버브입니다. 22가지 알고리즘과 직관적인 컬러 모드를 제공합니다.",
    url: "https://valhalladsp.com/shop/reverb/valhalla-vintage-verb/",
    history: buildPriceHistoryDataset(50, 50, false)
  },
  {
    id: 4, brand: "Soundtoys", title: "Decapitator", mainCat: "mixing", subCat: "Saturation", orig: 199, disc: 49, isFree: false,
    img: "",
    youtubeId: "gM9j1K1sQ4k",
    expiresAt: "2026-12-10T23:59:59",
    desc: "5가지 빈티지 아날로그 콘솔 및 진공관 프리앰프의 하모닉 새추레이션을 정밀하게 에뮬레이션하여 드럼, 보컬, 베이스에 강렬한 존재감을 부여합니다.",
    url: "https://www.soundtoys.com/product/decapitator/",
    history: buildPriceHistoryDataset(199, 49, false)
  },
  {
    id: 5, brand: "Arturia", title: "Pigments 6", mainCat: "synth", subCat: "Analog Synth", orig: 199, disc: 99, isFree: false,
    img: "",
    youtubeId: "L9p62T1gP2U",
    expiresAt: "2026-12-18T23:59:59",
    desc: "모달(Modal) 물리 모델링 엔진, 버추얼 아날로그, 웨이브테이블, 샘플/그래뉼러, 하모닉 엔진을 결합하고 향상된 보코더 및 모듈레이션 워크플로우를 제공하는 폴리크롬 신디사이저입니다.",
    url: "https://www.arturia.com/products/software-instruments/pigments/overview",
    history: buildPriceHistoryDataset(199, 99, false)
  },
  {
    id: 6, brand: "iZotope", title: "Ozone 11 Advanced", mainCat: "mixing", subCat: "Limiter / Mastering", orig: 399, disc: 199, isFree: false,
    img: "",
    youtubeId: "C0u-v0S08dU",
    expiresAt: "2026-12-20T23:59:59",
    desc: "AI 기반 마스터 어시스턴트, Clarity 모듈, Stem Focus, Upward Compress 기능을 통합한 업계 표준 올인원 마스터링 스위트입니다.",
    url: "https://www.izotope.com/en/products/ozone.html",
    history: buildPriceHistoryDataset(399, 199, false)
  },
  {
    id: 7, brand: "Matt Tytel", title: "Vital Synth (Basic)", mainCat: "free", subCat: "Free Synth", orig: 0, disc: 0, isFree: true,
    img: "",
    youtubeId: "3w2v1yE2a4Q",
    expiresAt: null,
    desc: "유료 플래그십 신스 못지않은 실시간 스펙트럴 워핑과 직관적인 드래그 앤 드롭 모듈레이션 매트릭스를 제공하는 무료 웨이브테이블 신디사이저입니다.",
    url: "https://vital.audio/",
    history: buildPriceHistoryDataset(0, 0, true)
  },
  {
    id: 8, brand: "Tokyo Dawn Labs", title: "TDR Nova (Dynamic EQ)", mainCat: "free", subCat: "Free Mixing", orig: 0, disc: 0, isFree: true,
    img: "",
    youtubeId: "M5W32x2pD2g",
    expiresAt: null,
    desc: "4밴드 파라메트릭 EQ와 다이나믹 컴프레서를 결합한 무료 병렬 다이나믹 이퀄라이저로, 보컬 치찰음 제어 및 마스터 버스 정리에 탁월합니다.",
    url: "https://www.tokyodawn.net/tdr-nova/",
    history: buildPriceHistoryDataset(0, 0, true)
  },
  {
    id: 9, brand: "Valhalla DSP", title: "Valhalla Supermassive", mainCat: "free", subCat: "Free FX", orig: 0, disc: 0, isFree: true,
    img: "",
    youtubeId: "6L9j3vG3n2E",
    expiresAt: null,
    desc: "광활한 공간감의 앰비언트 리버브와 피드백 딜레이를 무료로 구현할 수 있는 20가지 이상의 딜레이/리버브 모드를 탑재한 필수 무료 이펙터입니다.",
    url: "https://valhalladsp.com/shop/reverb/valhalla-supermassive/",
    history: buildPriceHistoryDataset(0, 0, true)
  }
];

const dealAutoImageCache = new Map();

function isValidProductScreenshotUrl(url) {
  const s = String(url || '').trim();
  if (!/^https?:\/\//i.test(s)) return false;
  const low = s.toLowerCase();
  if (low.includes('plugazit.png')) return false;
  if (/(logo|icon|favicon|avatar|badge|gradient|og-default|share-image|\.svg(\?|$))/i.test(low)) return false;
  return true;
}

async function fetchOfficialProductImage(targetUrl) {
  const cleanUrl = String(targetUrl || '').trim();
  if (!/^https?:\/\//i.test(cleanUrl)) return '';
  if (dealAutoImageCache.has(cleanUrl)) {
    return dealAutoImageCache.get(cleanUrl);
  }

  let resolvedUrl = '';

  // 1순위: Supabase Edge Function('fetch-og-image')으로 공식 스토어 본문 내 실제 제품 UI 스크린샷 추출
  try {
    const { data, error } = await supabaseClient.functions.invoke('fetch-og-image', {
      body: { url: cleanUrl }
    });
    if (!error && data && isValidProductScreenshotUrl(data.imageUrl)) {
      resolvedUrl = data.imageUrl.trim();
    }
  } catch (e) { /* Fallback to Microlink */ }

  // 2순위: Microlink API fallback (로고/배너 필터링 적용)
  if (!resolvedUrl) {
    try {
      const apiEndpoint = `https://api.microlink.io/?url=${encodeURIComponent(cleanUrl)}&meta=true`;
      const res = await fetch(apiEndpoint);
      if (res.ok) {
        const json = await res.json();
        const candidate = json?.data?.image?.url || '';
        if (isValidProductScreenshotUrl(candidate)) {
          resolvedUrl = candidate.trim();
        }
      }
    } catch (e) { /* Ignore network error */ }
  }

  dealAutoImageCache.set(cleanUrl, resolvedUrl);
  return resolvedUrl;
}

async function hydrateMissingDealImages() {
  const targets = dealsData.filter(d => !isValidProductScreenshotUrl(d.img) && /^https?:\/\//i.test(String(d.url || '')));
  if (!targets.length) return;

  let anyUpdated = false;
  await Promise.all(targets.map(async (deal) => {
    const fetchedImg = await fetchOfficialProductImage(deal.url);
    if (!fetchedImg) return;

    deal.img = fetchedImg;
    anyUpdated = true;

    if (deal.id && Number(deal.id) > 9) {
      try {
        await supabaseClient
          .from('deals')
          .update({ img_url: fetchedImg })
          .eq('id', deal.id);
      } catch (e) { /* Ignore RLS if non-admin */ }
    }
  }));

  if (anyUpdated) {
    renderDeals();
    if (currentDetailDeal && document.getElementById('dealDetailModal')?.classList.contains('active')) {
      const refreshed = dealsData.find(x => String(x.id) === String(currentDetailDeal.id));
      if (refreshed) openDealDetailModal(refreshed.id);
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
      statusEl.style.color = '#e74c3c';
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
    const fetched = await fetchOfficialProductImage(storeUrl);
    if (fetched) {
      if (imgInput) imgInput.value = fetched;
      if (statusEl) {
        statusEl.style.color = '#2ecc71';
        statusEl.textContent = '공식 제품 UI 이미지 추출 완료!';
      }
    } else {
      if (statusEl) {
        statusEl.style.color = '#e67e22';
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

/* =========================================================
   [SECTION 03] Theme Toggle & Page / Dropdown Navigation
   ========================================================= */
function toggleTheme() {
  const htmlEl = document.documentElement;
  const current = htmlEl.getAttribute('data-theme');
  const next = current === 'dark' ? 'light' : 'dark';
  htmlEl.setAttribute('data-theme', next);
  localStorage.setItem('plugazit_theme', next);
  if (currentDetailDeal && document.getElementById('dealDetailModal').classList.contains('active')) {
    renderPriceHistoryChart(currentDetailDeal, currentDetailRange);
  }
}

function toggleNavDropdown(dropdownId, event) {
  if (event) event.stopPropagation();
  const target = document.getElementById(dropdownId);
  if (!target) return;
  const willOpen = !target.classList.contains('open');
  closeAllNavDropdowns();
  if (willOpen) {
    target.classList.add('open');
    const trigger = target.querySelector('.nav-tab-link');
    if (trigger) trigger.setAttribute('aria-expanded', 'true');
  }
}

function closeNavDropdown(dropdownId) {
  const target = document.getElementById(dropdownId);
  if (!target) return;
  target.classList.remove('open');
  const trigger = target.querySelector('.nav-tab-link');
  if (trigger) trigger.setAttribute('aria-expanded', 'false');
}

function closeAllNavDropdowns() {
  document.querySelectorAll('.nav-dropdown.open').forEach((el) => {
    el.classList.remove('open');
    const trigger = el.querySelector('.nav-tab-link');
    if (trigger) trigger.setAttribute('aria-expanded', 'false');
  });
}

document.addEventListener('click', (e) => {
  if (!e.target.closest('.nav-dropdown')) {
    closeAllNavDropdowns();
  }
});

function navigateToDealCategory(cat) {
  showPage('deals');
  const chips = document.querySelectorAll('#dealsView .main-cat-bar .cat-chip');
  let targetBtn = document.getElementById('btnMainCatAll');
  chips.forEach((btn) => {
    const onclickAttr = btn.getAttribute('onclick') || '';
    if (onclickAttr.includes(`'${cat}'`)) {
      targetBtn = btn;
    }
  });
  setMainCategory(cat, targetBtn);
}

function navigateToCommunityCategory(cat) {
  showPage('community');
  const chips = document.querySelectorAll('#communityView .main-cat-bar .cat-chip');
  let targetBtn = document.getElementById('btnCommCatAll');
  chips.forEach((btn) => {
    const onclickAttr = btn.getAttribute('onclick') || '';
    if (onclickAttr.includes(`'${cat}'`)) {
      targetBtn = btn;
    }
  });
  setCommunityCategory(cat, targetBtn);
}

function resetToHome() {
  closeAllNavDropdowns();
  showPage('deals');
  const searchInput = document.getElementById('dealSearchKeyword');
  if (searchInput) searchInput.value = '';
  const sortSelect = document.getElementById('dealSortOption');
  if (sortSelect) sortSelect.value = 'recommended';
  const allChip = document.getElementById('btnMainCatAll');
  setMainCategory('all', allChip);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function showPage(pageName) {
  const views = ['dealsView', 'communityView', 'adminView', 'myPageView', 'postWriteView', 'postDetailView'];
  views.forEach(id => {
    const el = document.getElementById(id);
    if (el) el.style.display = 'none';
  });

  const navDeals = document.getElementById('navDealsBtn');
  const navComm = document.getElementById('navCommBtn');
  if (navDeals) navDeals.classList.remove('active');
  if (navComm) navComm.classList.remove('active');

  if (pageName === 'deals') {
    document.getElementById('dealsView').style.display = 'block';
    if (navDeals) navDeals.classList.add('active');
    renderDeals();
  } else if (pageName === 'community') {
    document.getElementById('communityView').style.display = 'block';
    if (navComm) navComm.classList.add('active');
    fetchCommunityPosts();
  } else if (pageName === 'postWrite') {
    document.getElementById('postWriteView').style.display = 'block';
    if (navComm) navComm.classList.add('active');
  } else if (pageName === 'postDetail') {
    document.getElementById('postDetailView').style.display = 'block';
    if (navComm) navComm.classList.add('active');
  } else if (pageName === 'mypage') {
    if (!currentUser) { openModal('loginModal'); return; }
    document.getElementById('myPageView').style.display = 'block';
    loadMyPageData();
  } else if (pageName === 'admin') {
    const isAdmin = currentUser && ADMIN_EMAILS.includes((currentUser.email || '').toLowerCase());
    if (!isAdmin) { alert('관리자 전용 페이지입니다.'); showPage('deals'); return; }
    document.getElementById('adminView').style.display = 'block';
    renderAdminDashboard();
  }
}

function openModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.add('active');
}
function closeModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.remove('active');
}
function checkModalBackdropClose(event, id) {
  if (event.target && event.target.id === id) {
    closeModal(id);
  }
}

function openLegalModal(tabName) {
  openModal('termsModal');
  switchLegalTab(tabName);
}

function switchLegalTab(tabName) {
  const termsEl = document.getElementById('legalTermsContent');
  const privacyEl = document.getElementById('legalPrivacyContent');
  const btnTerms = document.getElementById('tabBtnTerms');
  const btnPrivacy = document.getElementById('tabBtnPrivacy');
  if (!termsEl || !privacyEl) return;

  if (tabName === 'privacy') {
    termsEl.style.display = 'none';
    privacyEl.style.display = 'block';
    if (btnTerms) btnTerms.classList.remove('active');
    if (btnPrivacy) btnPrivacy.classList.add('active');
  } else {
    termsEl.style.display = 'block';
    privacyEl.style.display = 'none';
    if (btnTerms) btnTerms.classList.add('active');
    if (btnPrivacy) btnPrivacy.classList.remove('active');
  }
}

/* =========================================================
   [SECTION 04] Authentication, Account Recovery & Profile Management
   ========================================================= */
function togglePasswordVisibility(inputId, btn) {
  const input = document.getElementById(inputId);
  if (input.type === 'password') { input.type = 'text'; btn.textContent = '숨김'; }
  else { input.type = 'password'; btn.textContent = '보기'; }
}

function getSafeStorageKey(baseKey) {
  return currentUser ? `${baseKey}_${currentUser.id}` : `${baseKey}_guest`;
}

function loadUserLocalBookmarksAndScraps() {
  try {
    const savedRaw = localStorage.getItem(getSafeStorageKey('plugazit_saved_deals'));
    savedDealsSet = new Set(savedRaw ? JSON.parse(savedRaw).map(String) : []);
  } catch (e) { savedDealsSet = new Set(); }

  try {
    const scrapRaw = localStorage.getItem(getSafeStorageKey('plugazit_scrapped_posts'));
    postScrapsSet = new Set(scrapRaw ? JSON.parse(scrapRaw).map(String) : []);
  } catch (e) { postScrapsSet = new Set(); }

  try {
    const upvoteRaw = localStorage.getItem(getSafeStorageKey('plugazit_upvoted_posts'));
    postUpvotesSet = new Set(upvoteRaw ? JSON.parse(upvoteRaw).map(String) : []);
  } catch (e) { postUpvotesSet = new Set(); }

  updateSavedAndScrapCounts();
}

function persistUserLocalBookmarksAndScraps() {
  localStorage.setItem(getSafeStorageKey('plugazit_saved_deals'), JSON.stringify([...savedDealsSet]));
  localStorage.setItem(getSafeStorageKey('plugazit_scrapped_posts'), JSON.stringify([...postScrapsSet]));
  localStorage.setItem(getSafeStorageKey('plugazit_upvoted_posts'), JSON.stringify([...postUpvotesSet]));
  updateSavedAndScrapCounts();
}

function updateSavedAndScrapCounts() {
  const savedCountEl = document.getElementById('savedDealCount');
  if (savedCountEl) savedCountEl.textContent = savedDealsSet.size;
  const scrapCountEl = document.getElementById('scrappedPostCount');
  if (scrapCountEl) scrapCountEl.textContent = postScrapsSet.size;
}

async function syncAuthState() {
  const { data: { session } } = await supabaseClient.auth.getSession();
  currentUser = session ? session.user : null;
  loadUserLocalBookmarksAndScraps();
  loadCartFromStorage();
  updateAuthUI();
}

async function updateAuthUI() {
  const authNav = document.getElementById('authNav');
  const userNav = document.getElementById('userNav');
  const adminBtn = document.getElementById('navAdminBtn');
  const noticeOpt = document.getElementById('writeOptNotice');

  if (currentUser) {
    authNav.style.display = 'none';
    userNav.style.display = 'flex';
    const isAdmin = ADMIN_EMAILS.includes((currentUser.email || '').toLowerCase());
    adminBtn.style.display = isAdmin ? 'inline-block' : 'none';
    if (noticeOpt) noticeOpt.style.display = isAdmin ? 'block' : 'none';

    const { data: profile } = await supabaseClient
      .from('profiles')
      .select('*')
      .eq('id', currentUser.id)
      .maybeSingle();

    if (profile) {
      currentProfile = profile;
    } else {
      const defaultNick = (currentUser.user_metadata && currentUser.user_metadata.nickname) || currentUser.email.split('@')[0];
      const { data: newProf } = await supabaseClient
        .from('profiles')
        .upsert({ id: currentUser.id, email: currentUser.email, nickname: defaultNick, main_daw: 'Logic Pro' })
        .select()
        .single();
      currentProfile = newProf || { nickname: defaultNick, main_daw: 'Logic Pro' };
    }
  } else {
    authNav.style.display = 'flex';
    userNav.style.display = 'none';
    adminBtn.style.display = 'none';
    if (noticeOpt) noticeOpt.style.display = 'none';
    currentProfile = null;
  }
}

async function handleSignupSubmit(e) {
  e.preventDefault();
  const btn = document.getElementById('btnSignupSubmit');
  btn.disabled = true;
  btn.textContent = '가입 처리 중...';

  const nickname = document.getElementById('signupNickname').value.trim();
  const email = document.getElementById('signupEmail').value.trim();
  const password = document.getElementById('signupPassword').value;

  const { data: existingNick } = await supabaseClient
    .from('profiles')
    .select('id')
    .eq('nickname', nickname)
    .maybeSingle();

  if (existingNick) {
    alert('이미 사용 중인 프로듀서 닉네임입니다. 다른 닉네임을 입력해 주세요.');
    btn.disabled = false;
    btn.textContent = '가입 완료';
    return;
  }

  const { data, error } = await supabaseClient.auth.signUp({
    email,
    password,
    options: { data: { nickname } }
  });

  btn.disabled = false;
  btn.textContent = '가입 완료';

  if (error) {
    alert('회원가입 오류: ' + error.message);
    return;
  }

  if (data.user) {
    await supabaseClient.from('profiles').upsert({
      id: data.user.id,
      email: email,
      nickname: nickname,
      main_daw: 'Logic Pro'
    });
  }

  alert(`환영합니다, ${nickname} 프로듀서님!\n가입이 성공적으로 완료되었습니다.`);
  closeModal('signupModal');
  await syncAuthState();
}

async function handleLoginSubmit(e) {
  e.preventDefault();
  const btn = document.getElementById('btnLoginSubmit');
  btn.disabled = true;
  btn.textContent = '로그인 중...';

  const email = document.getElementById('loginEmail').value.trim();
  const password = document.getElementById('loginPassword').value;

  const { error } = await supabaseClient.auth.signInWithPassword({ email, password });

  btn.disabled = false;
  btn.textContent = '로그인';

  if (error) {
    alert('로그인 실패: 이메일 또는 비밀번호를 다시 확인해 주세요.');
    return;
  }

  closeModal('loginModal');
  await syncAuthState();
  renderDeals();
  if (document.getElementById('communityView').style.display === 'block') {
    fetchCommunityPosts();
  }
}

async function handleLogout() {
  await supabaseClient.auth.signOut();
  currentUser = null;
  currentProfile = null;
  loadUserLocalBookmarksAndScraps();
  loadCartFromStorage();
  updateAuthUI();
  showPage('deals');
}

async function handleResetPasswordSubmit(e) {
  e.preventDefault();
  const email = document.getElementById('resetEmail').value.trim();
  const { error } = await supabaseClient.auth.resetPasswordForEmail(email, {
    redirectTo: window.location.origin
  });
  if (error) {
    alert('비밀번호 재설정 요청 실패: ' + error.message);
  } else {
    alert(`${email} 주소로 비밀번호 재설정 안내 메일이 발송되었습니다.`);
    closeModal('resetPwModal');
  }
}

async function handleFindEmailSubmit(e) {
  e.preventDefault();
  const nick = document.getElementById('findNickname').value.trim();
  const { data } = await supabaseClient
    .from('profiles')
    .select('email')
    .eq('nickname', nick)
    .maybeSingle();

  if (data && data.email) {
    const parts = data.email.split('@');
    const masked = parts[0].substring(0, 3) + '***@' + parts[1];
    alert(`등록된 프로듀서 이메일 힌트: ${masked}`);
  } else {
    alert('일치하는 닉네임의 계정을 찾을 수 없습니다.');
  }
}

function switchMyPageTab(tabName, btnEl) {
  document.querySelectorAll('#myPageView .main-cat-bar .cat-chip').forEach(b => b.classList.remove('active'));
  if (btnEl) btnEl.classList.add('active');

  document.getElementById('mpTabProfile').style.display = tabName === 'profile' ? 'block' : 'none';
  document.getElementById('mpTabSecurity').style.display = tabName === 'security' ? 'block' : 'none';
  document.getElementById('mpTabActivity').style.display = tabName === 'activity' ? 'block' : 'none';

  if (tabName === 'activity') {
    renderMySavedDeals();
    loadMyActivityPosts();
    renderMyScrappedPosts();
  }
}

function loadMyPageData() {
  if (!currentUser) return;
  document.getElementById('myPageEmail').value = currentUser.email || '';
  document.getElementById('myPageNickname').value = (currentProfile && currentProfile.nickname) || '';
  document.getElementById('myPageDaw').value = (currentProfile && currentProfile.main_daw) || 'Logic Pro';
  document.getElementById('nicknameCheckMsg').textContent = '';
  isNicknameVerified = true;
}

function onNicknameInputChanged() {
  isNicknameVerified = false;
  const msg = document.getElementById('nicknameCheckMsg');
  msg.style.color = 'var(--text-secondary)';
  msg.textContent = '닉네임 변경 시 중복 확인 버튼을 눌러주세요.';
}

async function checkNicknameDuplicate() {
  const newNick = document.getElementById('myPageNickname').value.trim();
  const msg = document.getElementById('nicknameCheckMsg');
  if (!newNick) {
    msg.style.color = '#e74c3c';
    msg.textContent = '닉네임을 입력해 주세요.';
    return;
  }
  if (currentProfile && newNick === currentProfile.nickname) {
    isNicknameVerified = true;
    msg.style.color = '#2ecc71';
    msg.textContent = '현재 사용 중인 본인 닉네임입니다.';
    return;
  }

  const { data } = await supabaseClient
    .from('profiles')
    .select('id')
    .eq('nickname', newNick)
    .maybeSingle();

  if (data) {
    isNicknameVerified = false;
    msg.style.color = '#e74c3c';
    msg.textContent = '이미 다른 프로듀서가 사용 중인 닉네임입니다.';
  } else {
    isNicknameVerified = true;
    msg.style.color = '#2ecc71';
    msg.textContent = '사용 가능한 멋진 프로듀서 닉네임입니다!';
  }
}

async function handleProfileUpdateSubmit(e) {
  e.preventDefault();
  if (!currentUser) return;
  const newNick = document.getElementById('myPageNickname').value.trim();
  const newDaw = document.getElementById('myPageDaw').value;

  if (!isNicknameVerified) {
    alert('닉네임 중복 확인을 먼저 진행해 주세요.');
    return;
  }

  const btn = document.getElementById('btnSaveProfile');
  btn.disabled = true;
  btn.textContent = '저장 중...';

  const { error } = await supabaseClient
    .from('profiles')
    .upsert({ id: currentUser.id, email: currentUser.email, nickname: newNick, main_daw: newDaw });

  btn.disabled = false;
  btn.textContent = '프로필 정보 저장';

  if (error) {
    alert('프로필 업데이트 오류: ' + error.message);
    return;
  }

  currentProfile = { ...currentProfile, nickname: newNick, main_daw: newDaw };
  alert('프로필 정보가 성공적으로 저장되었습니다.');
}

async function handlePasswordChangeSubmit(e) {
  e.preventDefault();
  const newPw = document.getElementById('newPassword').value;
  const confirmPw = document.getElementById('confirmNewPassword').value;
  if (newPw !== confirmPw) {
    alert('새 비밀번호와 확인 비밀번호가 일치하지 않습니다.');
    return;
  }

  const btn = document.getElementById('btnChangePw');
  btn.disabled = true;
  btn.textContent = '변경 중...';

  const { error } = await supabaseClient.auth.updateUser({ password: newPw });
  btn.disabled = false;
  btn.textContent = '비밀번호 안전하게 변경';

  if (error) {
    alert('비밀번호 변경 오류: ' + error.message);
    return;
  }

  alert('비밀번호가 안전하게 변경되었습니다.');
  document.getElementById('currentPassword').value = '';
  document.getElementById('newPassword').value = '';
  document.getElementById('confirmNewPassword').value = '';
}

async function handleAccountDeleteRequest() {
  if (!currentUser) return;
  const check = confirm('정말로 PlugAzit 회원 탈퇴를 진행하시겠습니까?\n프로필 및 작성하신 게시글 데이터가 삭제되며 복구할 수 없습니다.');
  if (!check) return;

  await supabaseClient.from('posts').delete().eq('user_id', currentUser.id);
  await supabaseClient.from('profiles').delete().eq('id', currentUser.id);
  await handleLogout();
  alert('회원 탈퇴 및 개인정보 파기 처리가 완료되었습니다.');
}

/* =========================================================
   [SECTION 05] Deals Store Filtering, Rendering & Admin CRUD
   ========================================================= */
function calculateDdayBadge(expiresAt) {
  if (!expiresAt) return null;
  const end = new Date(expiresAt).getTime();
  if (isNaN(end)) return null;
  const now = Date.now();
  const diffDays = Math.ceil((end - now) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return { label: '프로모션 종료', urgent: false };
  if (diffDays === 0) return { label: '오늘 마감 (D-Day)', urgent: true };
  if (diffDays <= 7) return { label: `D-${diffDays} 마감임박`, urgent: true };
  return { label: `D-${diffDays}`, urgent: false };
}

function toggleDealBookmark(dealId, event) {
  if (event) event.stopPropagation();
  const key = String(dealId);
  if (savedDealsSet.has(key)) {
    savedDealsSet.delete(key);
  } else {
    savedDealsSet.add(key);
  }
  persistUserLocalBookmarksAndScraps();
  renderDeals();
  if (currentDetailDeal && String(currentDetailDeal.id) === key) {
    openDealDetailModal(currentDetailDeal.id);
  }
}

function setMainCategory(cat, btnEl) {
  currentMainCat = cat;
  currentSubCat = 'all';

  document.querySelectorAll('#dealsView .main-cat-bar .cat-chip').forEach(c => c.classList.remove('active'));
  if (btnEl) btnEl.classList.add('active');

  const subBar = document.getElementById('subCatBar');
  const subs = subCategoriesMap[cat] || [];
  if (subs.length === 0) {
    subBar.innerHTML = '';
  } else {
    subBar.innerHTML = `<button type="button" class="sub-chip active" onclick="setSubCategory('all', this)">전체 세부</button>` +
      subs.map(s => `<button type="button" class="sub-chip" onclick="setSubCategory('${escapeHtml(s)}', this)">${escapeHtml(s)}</button>`).join('');
  }

  renderDeals();
}

function setSubCategory(sub, btnEl) {
  currentSubCat = sub;
  document.querySelectorAll('#subCatBar .sub-chip').forEach(c => c.classList.remove('active'));
  if (btnEl) btnEl.classList.add('active');
  renderDeals();
}

function filterCategory(type, btnEl) {
  if (type === 'affiliate') {
    document.getElementById('inquiryCategory').value = '브랜드 제휴 및 광고 문의';
    openInquiryModal();
  }
}

function onDealFilterChange() {
  renderDeals();
}

function setDealViewMode(mode) {
  currentDealViewMode = mode;
  document.getElementById('btnCardView').classList.toggle('active', mode === 'card');
  document.getElementById('btnListView').classList.toggle('active', mode === 'list');
  const container = document.getElementById('dealsContainer');
  container.classList.toggle('list-mode', mode === 'list');
}

function renderDeals() {
  const container = document.getElementById('dealsContainer');
  if (!container) return;

  const keyword = (document.getElementById('dealSearchKeyword')?.value || '').trim().toLowerCase();
  const sortOpt = document.getElementById('dealSortOption')?.value || 'recommended';

  let filtered = dealsData.filter(d => {
    if (currentMainCat === 'saved') {
      if (!savedDealsSet.has(String(d.id))) return false;
    } else if (currentMainCat === 'free') {
      if (!d.isFree && d.disc > 0) return false;
    } else if (currentMainCat !== 'all') {
      if (d.mainCat !== currentMainCat) return false;
    }

    if (currentSubCat !== 'all' && d.subCat !== currentSubCat) return false;

    if (keyword) {
      const hay = `${d.brand} ${d.title} ${d.subCat} ${d.desc}`.toLowerCase();
      if (!hay.includes(keyword)) return false;
    }
    return true;
  });

  if (sortOpt === 'priceLow') {
    filtered.sort((a, b) => (a.isFree ? 0 : a.disc) - (b.isFree ? 0 : b.disc));
  } else if (sortOpt === 'priceHigh') {
    filtered.sort((a, b) => (b.isFree ? 0 : b.disc) - (a.isFree ? 0 : a.disc));
  } else if (sortOpt === 'discountHigh') {
    const getRate = (x) => x.isFree ? 100 : (x.orig > 0 ? Math.round(((x.orig - x.disc) / x.orig) * 100) : 0);
    filtered.sort((a, b) => getRate(b) - getRate(a));
  } else if (sortOpt === 'endingSoon') {
    filtered.sort((a, b) => {
      const ta = a.expiresAt ? new Date(a.expiresAt).getTime() : Number.MAX_SAFE_INTEGER;
      const tb = b.expiresAt ? new Date(b.expiresAt).getTime() : Number.MAX_SAFE_INTEGER;
      return ta - tb;
    });
  }

  if (filtered.length === 0) {
    container.innerHTML = `<div style="grid-column:1/-1; text-align:center; padding:3.5rem 1rem; color:var(--text-secondary);">
      <p style="font-size:1rem; margin-bottom:0.5rem;">조건에 일치하는 VST 플러그인 딜이 없습니다.</p>
      <p style="font-size:0.84rem;">검색어나 카테고리 필터를 초기화해 보세요.</p>
    </div>`;
    return;
  }

  container.innerHTML = filtered.map(deal => {
    const isFree = deal.isFree || deal.disc === 0;
    const discountRate = (!isFree && deal.orig > 0) ? Math.round(((deal.orig - deal.disc) / deal.orig) * 100) : 0;
    const krwApprox = isFree ? '무료 배포 (Freeware)' : `약 ₩${Math.round(deal.disc * USD_TO_KRW).toLocaleString()}`;
    const dday = calculateDdayBadge(deal.expiresAt);
    const isSaved = savedDealsSet.has(String(deal.id));
    const hasCustomImg = isValidProductScreenshotUrl(deal.img);

    const imgTagHtml = hasCustomImg
      ? `<img src="${escapeHtml(deal.img)}" alt="${escapeHtml(deal.brand)} ${escapeHtml(deal.title)}" loading="lazy" style="opacity:0; transition:opacity 0.2s ease;" onload="this.style.opacity='1';" onerror="this.remove();">`
      : '';

    const badgeHtml = isFree
      ? `<span class="tag-badge tag-free">FREE</span>`
      : (discountRate > 0 ? `<span class="tag-badge tag-discount">-${discountRate}% OFF</span>` : `<span class="tag-badge">MSRP</span>`);

    const ddayHtml = dday
      ? `<span class="deal-period-badge ${dday.urgent ? 'urgent' : ''}">${dday.label}</span>`
      : '';

    const priceHtml = isFree
      ? `<div><span class="discount-price">$0 (FREE)</span></div><span class="krw-price">${krwApprox}</span>`
      : `<div>${discountRate > 0 ? `<span class="original-price">$${deal.orig}</span>` : ''}<span class="discount-price">$${deal.disc}</span></div><span class="krw-price">${krwApprox}</span>`;

    return `
      <article class="deal-card" onclick="openDealDetailModal('${deal.id}')">
        <button type="button" class="bookmark-toggle-btn ${isSaved ? 'saved' : ''}" onclick="toggleDealBookmark('${deal.id}', event)" title="관심 딜 저장" aria-label="관심 딜 저장">
          ${isSaved ? '♥' : '♡'}
        </button>
        <div class="plugin-img-wrapper">
          <div class="plugin-ui-fallback">${escapeHtml(deal.brand)}<span>${escapeHtml(deal.title)}</span></div>
          ${imgTagHtml}
        </div>
        <div class="deal-card-body">
          <div class="deal-info-col">
            <div class="card-header">
              <span class="brand-name">${escapeHtml(deal.brand)}</span>
              <div style="display:flex; gap:0.35rem; align-items:center;">
                ${ddayHtml}
                ${badgeHtml}
              </div>
            </div>
            <h3 class="deal-title">${escapeHtml(deal.title)}</h3>
            <div class="sub-cat-tag">${escapeHtml(deal.subCat || deal.mainCat)}</div>
          </div>
          <div class="deal-action-col">
            <div class="price-box">
              ${priceHtml}
            </div>
            <div style="display:flex; gap:0.45rem; width:100%;">
              <button type="button" class="nav-btn" style="padding:0.74rem 0.78rem; font-size:0.8rem;" onclick="addToCart('${deal.id}', event)" title="장바구니 담기">+ Cart</button>
              <a href="${escapeHtml(deal.url)}" target="_blank" rel="noopener noreferrer" class="btn-buy" style="flex:1;" onclick="event.stopPropagation()">공식 스토어 이동</a>
            </div>
          </div>
        </div>
      </article>
    `;
  }).join('');
}

async function fetchDealsFromSupabase() {
  try {
    const { data, error } = await supabaseClient
      .from('deals')
      .select('*')
      .order('id', { ascending: true });

    if (!error && Array.isArray(data) && data.length > 0) {
      const dbDeals = data.map(row => {
        const orig = Number(row.orig_price ?? row.orig ?? 0);
        const disc = Number(row.disc_price ?? row.disc ?? 0);
        const isFree = Boolean(row.is_free) || disc === 0;
        const rawImg = row.img_url || row.img || '';
        return {
          id: row.id,
          brand: row.brand || 'Brand',
          title: row.title || 'Plugin',
          mainCat: row.main_cat || 'synth',
          subCat: row.sub_cat || '',
          orig,
          disc,
          isFree,
          img: isValidProductScreenshotUrl(rawImg) ? rawImg : '',
          youtubeId: extractYoutubeId(row.youtube_id || row.youtube_url || ''),
          expiresAt: row.expires_at || null,
          desc: row.description || row.desc || '',
          url: row.store_url || row.url || '#',
          history: buildPriceHistoryDataset(orig, disc, isFree)
        };
      });
      dealsData = [...dbDeals, ...initialSeedDeals.filter(s => !dbDeals.some(d => d.title === s.title))];
    } else {
      dealsData = [...initialSeedDeals];
    }
  } catch (e) {
    dealsData = [...initialSeedDeals];
  }
  renderDeals();
  updateCartBadge();
  hydrateMissingDealImages();
}

async function handleDealSubmit(e) {
  e.preventDefault();
  const btn = document.getElementById('btnSubmitDeal');
  btn.disabled = true;
  btn.textContent = 'DB 저장 중...';

  const brand = document.getElementById('dealBrand').value.trim();
  const title = document.getElementById('dealTitle').value.trim();
  const mainCat = document.getElementById('dealMainCat').value;
  const subCat = document.getElementById('dealSubCat').value.trim() || mainCat;
  const orig = parseFloat(document.getElementById('dealOrigPrice').value) || 0;
  const disc = parseFloat(document.getElementById('dealDiscPrice').value) || 0;
  let img = document.getElementById('dealImgUrl').value.trim();
  const youtubeId = extractYoutubeId(document.getElementById('dealYoutubeInput').value.trim());
  const desc = document.getElementById('dealDesc').value.trim();
  const url = document.getElementById('dealUrl').value.trim();
  const isFree = mainCat === 'free' || disc === 0;

  if (!isValidProductScreenshotUrl(img) && /^https?:\/\//i.test(url)) {
    btn.textContent = '공식 UI 이미지 추출 및 저장 중...';
    const autoFetchedImg = await fetchOfficialProductImage(url);
    if (autoFetchedImg) {
      img = autoFetchedImg;
    }
  }

  const payload = {
    brand,
    title,
    main_cat: mainCat,
    sub_cat: subCat,
    orig_price: orig,
    disc_price: disc,
    is_free: isFree,
    img_url: img,
    youtube_id: youtubeId,
    description: desc,
    store_url: url
  };

  const { error } = await supabaseClient.from('deals').insert([payload]);

  btn.disabled = false;
  btn.textContent = '새로운 딜 DB 등록 / 업데이트';

  if (error) {
    dealsData.unshift({
      id: Date.now(),
      brand, title, mainCat, subCat, orig, disc, isFree, img, youtubeId,
      expiresAt: null, desc, url,
      history: buildPriceHistoryDataset(orig, disc, isFree)
    });
    alert('로컬 스토어 목록에 즉시 반영되었습니다. (DB 스키마 권한 확인: ' + error.message + ')');
  } else {
    alert('새로운 VST 딜이 데이터베이스에 정상 등록되었습니다!');
    await fetchDealsFromSupabase();
  }

  document.getElementById('dealForm').reset();
  const statusEl = document.getElementById('dealImgFetchStatus');
  if (statusEl) statusEl.textContent = '';
  showPage('deals');
}

/* =========================================================
   [SECTION 06] Deal Detail Modal & Interactive SVG Price History
   ========================================================= */
function openDealDetailModal(dealId) {
  const deal = dealsData.find(d => String(d.id) === String(dealId));
  if (!deal) return;
  currentDetailDeal = deal;
  currentDetailRange = 'all';

  const isFree = deal.isFree || deal.disc === 0;
  const discountRate = (!isFree && deal.orig > 0) ? Math.round(((deal.orig - deal.disc) / deal.orig) * 100) : 0;
  const krwApprox = isFree ? '무료 배포 (Freeware)' : `약 ₩${Math.round(deal.disc * USD_TO_KRW).toLocaleString()}`;
  const isSaved = savedDealsSet.has(String(deal.id));
  const dday = calculateDdayBadge(deal.expiresAt);
  const hasCustomImg = isValidProductScreenshotUrl(deal.img);

  const heroImgTagHtml = hasCustomImg
    ? `<img src="${escapeHtml(deal.img)}" alt="${escapeHtml(deal.title)}" style="opacity:0; transition:opacity 0.2s ease;" onload="this.style.opacity='1';" onerror="this.remove();">`
    : '';

  const youtubeSection = deal.youtubeId
    ? `<div style="margin-top:1.4rem;">
        <h4 style="font-size:0.94rem; font-weight:600; margin-bottom:0.5rem; color:var(--text-primary);">공식 데모 & 사운드 프리뷰</h4>
        <div class="youtube-video-container">
          <iframe src="https://www.youtube.com/embed/${escapeHtml(deal.youtubeId)}" title="${escapeHtml(deal.title)} Demo" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen loading="lazy"></iframe>
        </div>
      </div>`
    : '';

  const detailHtml = `
    <div class="detail-top-header">
      <div>
        <div class="detail-brand-tag">${escapeHtml(deal.brand)} · ${escapeHtml(deal.subCat || deal.mainCat)}</div>
        <h3 class="detail-main-title">${escapeHtml(deal.title)}</h3>
      </div>
      <div style="display:flex; gap:0.4rem; align-items:center; flex-wrap:wrap; min-height:32px;">
        <button type="button" class="bookmark-toggle-btn ${isSaved ? 'saved' : ''}" style="position:static; height:32px; padding:0 0.65rem; box-sizing:border-box;" onclick="toggleDealBookmark('${deal.id}', event)" title="관심 딜 저장" aria-label="관심 딜 저장">${isSaved ? '♥' : '♡'}</button>
        ${dday ? `<span class="deal-period-badge ${dday.urgent ? 'urgent' : ''}" style="display:inline-flex; align-items:center; height:32px; padding:0 0.65rem; box-sizing:border-box;">${dday.label}</span>` : ''}
        ${isFree ? `<span class="tag-badge tag-free" style="display:inline-flex; align-items:center; height:32px; padding:0 0.65rem; box-sizing:border-box;">FREE</span>` : (discountRate > 0 ? `<span class="tag-badge tag-discount" style="display:inline-flex; align-items:center; height:32px; padding:0 0.65rem; box-sizing:border-box;">-${discountRate}% OFF</span>` : '')}
      </div>
    </div>

    <div class="detail-hero-grid">
      <div class="plugin-img-wrapper detail-hero-img">
        <div class="plugin-ui-fallback">${escapeHtml(deal.brand)}<span>${escapeHtml(deal.title)}</span></div>
        ${heroImgTagHtml}
      </div>
      <div class="detail-summary-panel">
        <div>
          <div style="font-size:0.75rem; color:var(--text-secondary); margin-bottom:0.35rem;">카테고리 / 라이선스</div>
          <div style="font-size:0.9rem; font-weight:600; color:var(--text-primary); margin-bottom:0.9rem;">${escapeHtml(deal.subCat || deal.mainCat)} · Perpetual License</div>
          <div style="font-size:0.75rem; color:var(--text-secondary); margin-bottom:0.3rem;">역대 최저가 인사이트</div>
          <div style="font-size:0.86rem; font-weight:600; color:var(--text-primary);">${isFree ? '상시 무료 배포 플러그인' : `역대 최저 $${deal.history.stats.allTimeLow} (${deal.history.stats.allTimeLowDate})`}</div>
        </div>
        <div>
          <div class="detail-price-strip">
            <div>
              ${(!isFree && discountRate > 0) ? `<span class="original-price">$${deal.orig}</span>` : ''}
              <span class="discount-price">${isFree ? '$0 (FREE)' : `$${deal.disc}`}</span>
            </div>
            <span class="krw-price">${krwApprox}</span>
          </div>
          <div style="display:flex; gap:0.5rem; margin-top:0.9rem;">
            <button type="button" class="nav-btn" style="padding:0.76rem 0.9rem;" onclick="addToCart('${deal.id}', event)">+ Cart</button>
            <a href="${escapeHtml(deal.url)}" target="_blank" rel="noopener noreferrer" class="btn-buy" style="flex:1;">공식 스토어에서 구매 / 다운로드</a>
          </div>
        </div>
      </div>
    </div>

    <div class="price-history-section">
      <div class="ph-header-bar">
        <div class="ph-title-group">
          <h4>연도별 가격 변동 추이 (Historical Price Tracker)</h4>
          <p>주요 프로모션 시즌 기준 가격 흐름 및 적정 구매 타이밍 분석</p>
        </div>
        <div class="ph-range-tabs">
          <button type="button" class="ph-range-btn active" onclick="switchPriceChartRange('all', this)">전체 (2024~현재)</button>
          <button type="button" class="ph-range-btn" onclick="switchPriceChartRange('1y', this)">최근 1년</button>
        </div>
      </div>

      <div class="ph-metrics-grid">
        <div class="ph-metric-card">
          <div class="ph-metric-label">역대 최저가 (All-Time Low)</div>
          <div class="ph-metric-value">$${deal.history.stats.allTimeLow}</div>
          <div class="ph-metric-sub">${deal.history.stats.allTimeLowDate}</div>
        </div>
        <div class="ph-metric-card">
          <div class="ph-metric-label">평균 세일가 (Avg Sale)</div>
          <div class="ph-metric-value">$${deal.history.stats.avgSalePrice}</div>
          <div class="ph-metric-sub">정가 $${deal.orig} 기준</div>
        </div>
        <div class="ph-metric-card">
          <div class="ph-metric-label">프로모션 빈도</div>
          <div class="ph-metric-value" style="font-size:0.95rem; padding-top:0.2rem;">${deal.history.stats.discountFreq}</div>
          <div class="ph-metric-sub">주요 시즌 세일 기준</div>
        </div>
        <div class="ph-metric-card">
          <div class="ph-metric-label">최적 구매 시즌</div>
          <div class="ph-metric-value" style="font-size:0.92rem; padding-top:0.2rem;">Black Friday</div>
          <div class="ph-metric-sub">${deal.history.stats.bestSeasonLabel}</div>
        </div>
      </div>

      <div class="ph-chart-wrapper">
        <div class="ph-chart-scroll-box" id="phSvgChartContainer"></div>
        <div class="ph-tooltip-box" id="phInteractiveTooltip">
          <div><span class="ph-tooltip-date">차트 포인트에 마우스를 올리거나 터치하세요</span><span class="ph-tooltip-season">시기별 할인 내역 확인</span></div>
          <div class="ph-tooltip-price">현재가: $${deal.disc}</div>
        </div>
      </div>

      <div class="ph-seasonality-grid">
        <div class="ph-season-item">
          <div class="ph-season-name">Spring / Winter</div>
          <div class="ph-season-rate">평균 -${deal.history.stats.seasonRates.spring}%</div>
          <div class="ph-season-bar-track"><div class="ph-season-bar-fill" style="width:${deal.history.stats.seasonRates.spring}%;"></div></div>
        </div>
        <div class="ph-season-item">
          <div class="ph-season-name">Summer Sale (6~7월)</div>
          <div class="ph-season-rate">평균 -${deal.history.stats.seasonRates.summer}%</div>
          <div class="ph-season-bar-track"><div class="ph-season-bar-fill" style="width:${deal.history.stats.seasonRates.summer}%;"></div></div>
        </div>
        <div class="ph-season-item">
          <div class="ph-season-name">Black Friday (11월)</div>
          <div class="ph-season-rate">최대 -${deal.history.stats.seasonRates.bf}%</div>
          <div class="ph-season-bar-track"><div class="ph-season-bar-fill" style="width:${deal.history.stats.seasonRates.bf}%;"></div></div>
        </div>
        <div class="ph-season-item">
          <div class="ph-season-name">Year-End / New Year</div>
          <div class="ph-season-rate">평균 -${deal.history.stats.seasonRates.yearEnd}%</div>
          <div class="ph-season-bar-track"><div class="ph-season-bar-fill" style="width:${deal.history.stats.seasonRates.yearEnd}%;"></div></div>
        </div>
      </div>
    </div>

    ${youtubeSection}
  `;

  document.getElementById('dealDetailContent').innerHTML = detailHtml;
  openModal('dealDetailModal');
  renderPriceHistoryChart(deal, 'all');
}

function switchPriceChartRange(range, btnEl) {
  currentDetailRange = range;
  document.querySelectorAll('.ph-range-btn').forEach(b => b.classList.remove('active'));
  if (btnEl) btnEl.classList.add('active');
  if (currentDetailDeal) {
    renderPriceHistoryChart(currentDetailDeal, range);
  }
}

function renderPriceHistoryChart(deal, range) {
  const container = document.getElementById('phSvgChartContainer');
  if (!container || !deal || !deal.history) return;

  const allPts = deal.history.points;
  const pts = range === '1y' ? allPts.slice(-6) : allPts;

  const isLight = document.documentElement.getAttribute('data-theme') === 'light';
  const strokeMain = isLight ? '#000000' : '#ffffff';
  const gridStroke = isLight ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.14)';
  const labelFill = isLight ? '#525252' : '#a3a3a3';
  const nodeBg = isLight ? '#ffffff' : '#050505';

  const W = Math.max(640, pts.length * 64);
  const H = 200;
  const padL = 44;
  const padR = 26;
  const padT = 24;
  const padB = 34;

  const maxPrice = Math.max(deal.orig || 0, ...pts.map(p => p.price), 10);
  const minPrice = 0;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const coords = pts.map((p, idx) => {
    const x = padL + (pts.length === 1 ? plotW / 2 : (idx / (pts.length - 1)) * plotW);
    const ratio = (p.price - minPrice) / (maxPrice - minPrice || 1);
    const y = padT + plotH - ratio * plotH;
    return { ...p, x, y };
  });

  const polylinePts = coords.map(c => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const areaPts = `${coords[0].x.toFixed(1)},${(padT + plotH).toFixed(1)} ${polylinePts} ${coords[coords.length - 1].x.toFixed(1)},${(padT + plotH).toFixed(1)}`;

  const yTicks = [0, 0.5, 1].map(t => {
    const val = Math.round(minPrice + t * (maxPrice - minPrice));
    const y = padT + plotH - t * plotH;
    return `
      <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="${gridStroke}" stroke-dasharray="3,3" stroke-width="1"/>
      <text x="${padL - 8}" y="${(y + 4).toFixed(1)}" fill="${labelFill}" font-size="10" text-anchor="end">$${val}</text>
    `;
  }).join('');

  const nodesSvg = coords.map((c, idx) => `
    <g>
      <text x="${c.x.toFixed(1)}" y="${H - 10}" fill="${labelFill}" font-size="10" text-anchor="middle">${escapeHtml(c.date)}</text>
      <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="4.5" fill="${nodeBg}" stroke="${strokeMain}" stroke-width="2" class="ph-node-point"
        onmouseenter="updatePriceChartTooltip('${escapeHtml(c.date)}', '${escapeHtml(c.event)}', ${c.price})"
        onclick="updatePriceChartTooltip('${escapeHtml(c.date)}', '${escapeHtml(c.event)}', ${c.price})"/>
      ${idx === coords.length - 1 ? `<text x="${c.x.toFixed(1)}" y="${(c.y - 10).toFixed(1)}" fill="${strokeMain}" font-size="11" font-weight="700" text-anchor="middle">$${c.price}</text>` : ''}
    </g>
  `).join('');

  container.innerHTML = `
    <svg class="ph-svg-chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
      <defs>
        <linearGradient id="phAreaGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${strokeMain}" stop-opacity="0.18"/>
          <stop offset="100%" stop-color="${strokeMain}" stop-opacity="0.0"/>
        </linearGradient>
      </defs>
      ${yTicks}
      <polygon points="${areaPts}" fill="url(#phAreaGrad)"/>
      <polyline fill="none" stroke="${strokeMain}" stroke-width="2" points="${polylinePts}"/>
      ${nodesSvg}
    </svg>
  `;
}

function updatePriceChartTooltip(dateStr, eventStr, priceVal) {
  const tip = document.getElementById('phInteractiveTooltip');
  if (!tip) return;
  tip.innerHTML = `
    <div><span class="ph-tooltip-date">${escapeHtml(dateStr)}</span><span class="ph-tooltip-season">${escapeHtml(eventStr)}</span></div>
    <div class="ph-tooltip-price">$${priceVal} (약 ₩${Math.round(priceVal * USD_TO_KRW).toLocaleString()})</div>
  `;
}

/* =========================================================
   [SECTION 07] Community Posts, WYSIWYG Editor & Inline Media Renderer
   ========================================================= */
function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  const amp = String.fromCharCode(38);
  return String(str)
    .replace(/&/g, amp + 'amp;')
    .replace(/</g, amp + 'lt;')
    .replace(/>/g, amp + 'gt;')
    .replace(/"/g, amp + 'quot;')
    .replace(/'/g, amp + '#39;');
}

function extractYoutubeId(input) {
  if (!input) return '';
  const trimmed = String(input).trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  const regExp = /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/|v\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/;
  const match = trimmed.match(regExp);
  return match ? match[1] : '';
}

function sanitizeRichEditorHtml(rawHtml) {
  const temp = document.createElement('div');
  temp.innerHTML = rawHtml || '';

  const walk = (node) => {
    const children = Array.from(node.childNodes);
    children.forEach(child => {
      if (child.nodeType === Node.ELEMENT_NODE) {
        const tag = child.tagName.toLowerCase();
        if (['script', 'style', 'iframe', 'object', 'embed'].includes(tag)) {
          child.remove();
          return;
        }
        walk(child);
        if (!['b', 'strong', 'u', 'br', 'div', 'p', 'a'].includes(tag)) {
          const span = document.createTextNode(child.textContent || '');
          child.replaceWith(span);
        } else if (tag === 'a') {
          const href = child.getAttribute('href') || '';
          if (!/^https?:\/\//i.test(href)) {
            child.replaceWith(document.createTextNode(child.textContent || ''));
          } else {
            child.setAttribute('target', '_blank');
            child.setAttribute('rel', 'noopener noreferrer');
          }
        } else {
          Array.from(child.attributes).forEach(attr => child.removeAttribute(attr.name));
        }
      }
    });
  };

  walk(temp);
  return temp.innerHTML.trim();
}

function stripHtmlToPlainText(htmlStr) {
  const temp = document.createElement('div');
  temp.innerHTML = htmlStr || '';
  return (temp.textContent || temp.innerText || '').trim();
}

function renderFormattedContentWithMedia(rawContent) {
  const safeHtml = sanitizeRichEditorHtml(rawContent || '');
  const lines = safeHtml.split(/(<br\s*\/?>|<\/div>|<\/p>)/i);

  return lines.map(part => {
    const plain = stripHtmlToPlainText(part).trim();
    if (!plain) return part;

    const ytId = extractYoutubeId(plain);
    if (ytId && /^https?:\/\/(www\.)?(youtube\.com|youtu\.be)\//i.test(plain)) {
      return `<div class="youtube-video-container">
        <iframe src="https://www.youtube.com/embed/${escapeHtml(ytId)}" title="YouTube Embed" allowfullscreen loading="lazy"></iframe>
      </div>`;
    }

    if (/^https?:\/\/(www\.)?soundcloud\.com\/.+/i.test(plain)) {
      const encoded = encodeURIComponent(plain);
      return `<div class="inline-media-box">
        <iframe width="100%" height="166" scrolling="no" frameborder="no" allow="autoplay"
          src="https://w.soundcloud.com/player/?url=${encoded}&color=%23000000&auto_play=false&hide_related=true&show_comments=false&show_user=true&show_reposts=false&show_teaser=false"></iframe>
      </div>`;
    }

    if (/^https?:\/\/.+\.(mp3|wav|ogg|m4a)(\?.*)?$/i.test(plain)) {
      return `<div class="inline-media-box">
        <div style="font-size:0.78rem; color:var(--text-secondary); margin-bottom:0.35rem;">오디오 트랙 미리듣기</div>
        <audio controls preload="metadata" src="${escapeHtml(plain)}"></audio>
      </div>`;
    }

    if (/^https?:\/\/.+\.(png|jpg|jpeg|gif|webp)(\?.*)?$/i.test(plain)) {
      return `<div class="inline-media-box" style="text-align:center;">
        <img src="${escapeHtml(plain)}" alt="첨부 이미지" style="max-width:100%; max-height:460px; border-radius:2px; object-fit:contain;" loading="lazy">
      </div>`;
    }

    return part;
  }).join('');
}

function formatEditorText(command) {
  const editor = document.getElementById('writeContentEditor');
  if (!editor) return;
  editor.focus();
  document.execCommand(command, false, null);
  updateToolbarActiveState();
  handleEditorTyping();
}

function updateToolbarActiveState() {
  const btnBold = document.getElementById('btnToolBold');
  const btnUnderline = document.getElementById('btnToolUnderline');
  if (btnBold) btnBold.classList.toggle('active', document.queryCommandState('bold'));
  if (btnUnderline) btnUnderline.classList.toggle('active', document.queryCommandState('underline'));
}

function handleEditorTyping() {
  const editor = document.getElementById('writeContentEditor');
  const overlay = document.getElementById('editorGuideOverlay');
  if (!editor || !overlay) return;
  const hasText = stripHtmlToPlainText(editor.innerHTML).length > 0;
  overlay.style.opacity = hasText ? '0' : '0.8';
}

function insertEditorLink() {
  const url = prompt('삽입할 웹 링크 URL을 입력하세요 (https://...):');
  if (!url || !/^https?:\/\//i.test(url.trim())) return;
  const label = prompt('표시할 링크 텍스트를 입력하세요 (비워두면 URL 표시):') || url.trim();
  const editor = document.getElementById('writeContentEditor');
  editor.focus();
  document.execCommand('insertHTML', false, `<a href="${escapeHtml(url.trim())}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}</a> `);
  handleEditorTyping();
}

function insertEditorMedia(type) {
  let msg = '첨부할 URL을 입력하세요:';
  if (type === 'image') msg = '이미지 직접 URL을 입력하세요 (.png, .jpg, .webp 등):';
  if (type === 'video') msg = '유튜브 영상 URL을 입력하세요 (예: https://youtu.be/...):';
  if (type === 'audio') msg = 'SoundCloud 트랙 URL 또는 오디오(.mp3, .wav) URL을 입력하세요:';

  const url = prompt(msg);
  if (!url || !/^https?:\/\//i.test(url.trim())) return;
  const editor = document.getElementById('writeContentEditor');
  editor.focus();
  document.execCommand('insertHTML', false, `<br>${escapeHtml(url.trim())}<br>`);
  handleEditorTyping();
}

function setCommunityCategory(cat, btnEl) {
  currentCommCat = cat;
  document.querySelectorAll('#communityView .main-cat-bar .cat-chip').forEach(b => b.classList.remove('active'));
  if (btnEl) btnEl.classList.add('active');
  renderCommunityPosts();
}

async function fetchCommunityPosts() {
  const listEl = document.getElementById('communityList');
  try {
    const { data, error } = await supabaseClient
      .from('posts')
      .select('*')
      .order('created_at', { ascending: false });

    if (!error && Array.isArray(data)) {
      communityPosts = data;
    }

    const { data: commentsData } = await supabaseClient
      .from('comments')
      .select('*')
      .order('created_at', { ascending: true });

    postCommentsMap = {};
    if (Array.isArray(commentsData)) {
      commentsData.forEach(c => {
        const pid = String(c.post_id);
        if (!postCommentsMap[pid]) postCommentsMap[pid] = [];
        postCommentsMap[pid].push(c);
      });
    }
  } catch (e) {
    if (listEl) listEl.innerHTML = `<p style="color:var(--text-secondary); text-align:center; padding:2rem;">게시글을 불러오는 중 일시적인 오류가 발생했습니다.</p>`;
  }
  renderCommunityPosts();
}

function renderCommunityPosts() {
  const listEl = document.getElementById('communityList');
  if (!listEl) return;

  const keyword = (document.getElementById('commSearchKeyword')?.value || '').trim().toLowerCase();
  const sortOpt = document.getElementById('commSortOption')?.value || 'latest';

  let filtered = communityPosts.filter(p => {
    if (currentCommCat === 'scrapped') {
      if (!postScrapsSet.has(String(p.id))) return false;
    } else if (currentCommCat !== 'all') {
      if (p.category !== currentCommCat) return false;
    }

    if (keyword) {
      const hay = `${p.title} ${stripHtmlToPlainText(p.content)} ${p.author_nickname} ${p.author_daw} ${p.plugin_tag || ''}`.toLowerCase();
      if (!hay.includes(keyword)) return false;
    }
    return true;
  });

  if (sortOpt === 'popular') {
    filtered.sort((a, b) => (b.upvotes || 0) - (a.upvotes || 0));
  } else if (sortOpt === 'comments') {
    filtered.sort((a, b) => ((postCommentsMap[String(b.id)] || []).length) - ((postCommentsMap[String(a.id)] || []).length));
  } else if (sortOpt === 'views') {
    filtered.sort((a, b) => (b.views || 0) - (a.views || 0));
  } else {
    filtered.sort((a, b) => {
      const aNotice = a.category === '공지사항' ? 1 : 0;
      const bNotice = b.category === '공지사항' ? 1 : 0;
      if (aNotice !== bNotice) return bNotice - aNotice;
      return new Date(b.created_at) - new Date(a.created_at);
    });
  }

  if (filtered.length === 0) {
    listEl.innerHTML = `<div class="comm-card" style="text-align:center; padding:3rem 1rem; cursor:default;">
      <p style="color:var(--text-secondary); font-size:0.95rem;">표시할 커뮤니티 게시글이 없습니다. 첫 번째 글을 작성해 보세요!</p>
    </div>`;
    return;
  }

  listEl.innerHTML = filtered.map(post => {
    const isNotice = post.category === '공지사항';
    const commentCnt = (postCommentsMap[String(post.id)] || []).length;
    const dateStr = formatDateShort(post.created_at);
    const previewText = stripHtmlToPlainText(post.content).slice(0, 130);

    return `
      <article class="comm-card ${isNotice ? 'notice-card' : ''}" onclick="openPostDetail('${post.id}')">
        <div style="display:flex; align-items:center; flex-wrap:wrap; gap:0.35rem; margin-bottom:0.5rem;">
          <span class="comm-category-badge ${isNotice ? 'notice' : ''}">${escapeHtml(post.category || '자유수다')}</span>
          ${post.plugin_tag ? `<span class="comm-plugin-tag">#${escapeHtml(post.plugin_tag)}</span>` : ''}
        </div>
        <h3 style="font-size:1.1rem; font-weight:700; color:var(--text-primary); margin-bottom:0.35rem; line-height:1.4;">${escapeHtml(post.title)}</h3>
        <p style="font-size:0.86rem; color:var(--text-secondary); line-height:1.55;">${escapeHtml(previewText)}${previewText.length >= 130 ? '...' : ''}</p>
        <div class="comm-card-footer">
          <div>
            <span class="comm-author">${escapeHtml(post.author_nickname || 'Producer')}</span>
            ${post.author_daw ? `<span class="comm-daw-badge">${escapeHtml(post.author_daw)}</span>` : ''}
            <span>${dateStr}</span>
          </div>
          <div class="comm-stats-group">
            <span>조회 ${post.views || 0}</span>
            <span>추천 ${post.upvotes || 0}</span>
            <span>댓글 ${commentCnt}</span>
          </div>
        </div>
      </article>
    `;
  }).join('');
}

function showPostWritePage(editPost = null) {
  if (!currentUser) {
    alert('게시글 작성을 위해 먼저 로그인해 주세요.');
    openModal('loginModal');
    return;
  }

  editingPostId = editPost ? editPost.id : null;
  document.getElementById('postWriteHeading').textContent = editPost ? '커뮤니티 게시글 수정' : '프로듀서 커뮤니티 글 작성';
  document.getElementById('btnSubmitPost').textContent = editPost ? '수정 내용 저장' : '작성 완료 및 등록';

  document.getElementById('writeCategorySelect').value = editPost ? (editPost.category || '자유수다') : '자유수다';
  document.getElementById('writePluginTag').value = editPost ? (editPost.plugin_tag || '') : '';
  document.getElementById('writeTitle').value = editPost ? (editPost.title || '') : '';
  document.getElementById('writeContentEditor').innerHTML = editPost ? (editPost.content || '') : '';

  handleEditorTyping();
  showPage('postWrite');
}

function cancelPostWrite() {
  editingPostId = null;
  showPage('community');
}

async function handleStandalonePostSubmit(e) {
  e.preventDefault();
  if (!currentUser) { openModal('loginModal'); return; }

  const category = document.getElementById('writeCategorySelect').value;
  const pluginTag = document.getElementById('writePluginTag').value.trim();
  const title = document.getElementById('writeTitle').value.trim();
  const rawHtml = document.getElementById('writeContentEditor').innerHTML;
  const cleanHtml = sanitizeRichEditorHtml(rawHtml);

  if (!title || stripHtmlToPlainText(cleanHtml).length === 0) {
    alert('제목과 본문 내용을 모두 입력해 주세요.');
    return;
  }

  const btn = document.getElementById('btnSubmitPost');
  btn.disabled = true;
  btn.textContent = '등록 중...';

  const authorNick = (currentProfile && currentProfile.nickname) || currentUser.email.split('@')[0];
  const authorDaw = (currentProfile && currentProfile.main_daw) || 'Logic Pro';

  if (editingPostId) {
    const { error } = await supabaseClient
      .from('posts')
      .update({
        category,
        plugin_tag: pluginTag,
        title,
        content: cleanHtml
      })
      .eq('id', editingPostId);

    btn.disabled = false;
    btn.textContent = '작성 완료 및 등록';

    if (error) {
      alert('게시글 수정 오류: ' + error.message);
      return;
    }
    const targetId = editingPostId;
    editingPostId = null;
    await fetchCommunityPosts();
    openPostDetail(targetId);
  } else {
    const { error } = await supabaseClient
      .from('posts')
      .insert([{
        user_id: currentUser.id,
        author_nickname: authorNick,
        author_daw: authorDaw,
        category,
        plugin_tag: pluginTag,
        title,
        content: cleanHtml,
        views: 0,
        upvotes: 0
      }]);

    btn.disabled = false;
    btn.textContent = '작성 완료 및 등록';

    if (error) {
      alert('게시글 등록 오류: ' + error.message);
      return;
    }
    await fetchCommunityPosts();
    showPage('community');
  }
}

async function openPostDetail(postId) {
  const post = communityPosts.find(p => String(p.id) === String(postId));
  if (!post) return;
  currentViewingPostId = post.id;

  post.views = (post.views || 0) + 1;
  supabaseClient.from('posts').update({ views: post.views }).eq('id', post.id).then(() => {});

  const isAuthor = currentUser && String(currentUser.id) === String(post.user_id);
  const isAdmin = currentUser && ADMIN_EMAILS.includes((currentUser.email || '').toLowerCase());
  const isUpvoted = postUpvotesSet.has(String(post.id));
  const isScrapped = postScrapsSet.has(String(post.id));

  const actionBtns = [];
  if (isAuthor) {
    actionBtns.push(`<button type="button" class="nav-btn" onclick="editCurrentPost('${post.id}')">수정</button>`);
  }
  if (isAuthor || isAdmin) {
    actionBtns.push(`<button type="button" class="nav-btn danger-outline-btn" onclick="deleteCommunityPost('${post.id}')">삭제</button>`);
  }
  actionBtns.push(`<button type="button" class="nav-btn" onclick="openReportModal('post', '${post.id}', '${escapeHtml(post.title)}')">신고</button>`);
  document.getElementById('postDetailActionBtns').innerHTML = actionBtns.join('');

  const detailHtml = `
    <div style="margin-bottom:1.1rem;">
      <div style="display:flex; align-items:center; gap:0.45rem; flex-wrap:wrap; margin-bottom:0.65rem;">
        <span class="comm-category-badge ${post.category === '공지사항' ? 'notice' : ''}">${escapeHtml(post.category || '자유수다')}</span>
        ${post.plugin_tag ? `<span class="comm-plugin-tag">#${escapeHtml(post.plugin_tag)}</span>` : ''}
      </div>
      <h2 style="font-size:1.55rem; font-weight:700; color:var(--text-primary); line-height:1.35; margin-bottom:0.65rem;">${escapeHtml(post.title)}</h2>
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.5rem; font-size:0.82rem; color:var(--text-secondary); padding-bottom:1rem; border-bottom:1px solid var(--silver-hairline);">
        <div>
          <span class="comm-author">${escapeHtml(post.author_nickname || 'Producer')}</span>
          ${post.author_daw ? `<span class="comm-daw-badge">${escapeHtml(post.author_daw)}</span>` : ''}
          <span>${formatDateFull(post.created_at)}</span>
        </div>
        <div>조회수 ${post.views || 0}</div>
      </div>
    </div>

    <div style="font-size:0.96rem; line-height:1.78; color:var(--text-primary); min-height:140px; padding:0.5rem 0 1.2rem;">
      ${renderFormattedContentWithMedia(post.content)}
    </div>

    <div class="post-upvote-bar">
      <button type="button" class="upvote-action-btn ${isUpvoted ? 'voted' : ''}" onclick="togglePostUpvote('${post.id}')">
        ▲ 추천하기 (${post.upvotes || 0})
      </button>
      <button type="button" class="upvote-action-btn ${isScrapped ? 'voted' : ''}" onclick="togglePostScrap('${post.id}')">
        ${isScrapped ? '★ 스크랩 완료' : '☆ 게시글 스크랩'}
      </button>
    </div>
  `;

  document.getElementById('postDetailContainer').innerHTML = detailHtml;
  renderPostComments(post.id);
  showPage('postDetail');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function editCurrentPost(postId) {
  const post = communityPosts.find(p => String(p.id) === String(postId));
  if (post) showPostWritePage(post);
}

async function deleteCommunityPost(postId) {
  if (!confirm('이 게시글을 삭제하시겠습니까? 삭제 후 복구할 수 없습니다.')) return;
  const { error } = await supabaseClient.from('posts').delete().eq('id', postId);
  if (error) {
    alert('게시글 삭제 실패: ' + error.message);
    return;
  }
  await fetchCommunityPosts();
  if (document.getElementById('adminView').style.display === 'block') {
    renderAdminDashboard();
  } else {
    showPage('community');
  }
}

/* =========================================================
   [SECTION 08] Comments, Upvotes, Scraps, Reports & 1:1 Inquiries
   ========================================================= */
function renderPostComments(postId) {
  const list = postCommentsMap[String(postId)] || [];
  document.getElementById('postCommentCountBadge').textContent = list.length;
  const container = document.getElementById('postCommentsList');

  if (list.length === 0) {
    container.innerHTML = `<p style="font-size:0.84rem; color:var(--text-secondary); padding:0.8rem 0;">아직 등록된 댓글이 없습니다. 첫 번째 피드백을 남겨주세요.</p>`;
    return;
  }

  const isAdmin = currentUser && ADMIN_EMAILS.includes((currentUser.email || '').toLowerCase());

  container.innerHTML = list.map(c => {
    const canDelete = isAdmin || (currentUser && String(currentUser.id) === String(c.user_id));
    return `
      <div class="comm-comment-item">
        <div class="comm-comment-top">
          <div>
            <span class="comm-author">${escapeHtml(c.author_nickname || 'Producer')}</span>
            ${c.author_daw ? `<span class="comm-daw-badge">${escapeHtml(c.author_daw)}</span>` : ''}
            <span style="font-size:0.75rem; color:var(--text-secondary);">${formatDateShort(c.created_at)}</span>
          </div>
          <div style="display:flex; gap:0.4rem;">
            ${canDelete ? `<button type="button" class="nav-btn" style="padding:0.2rem 0.5rem; font-size:0.72rem;" onclick="deleteCommunityComment('${c.id}', '${postId}')">삭제</button>` : ''}
            <button type="button" class="nav-btn" style="padding:0.2rem 0.5rem; font-size:0.72rem;" onclick="openReportModal('comment', '${c.id}', '${escapeHtml((c.content || '').slice(0, 30))}')">신고</button>
          </div>
        </div>
        <div class="comm-comment-body">${escapeHtml(c.content)}</div>
      </div>
    `;
  }).join('');
}

async function handleCommentSubmit(e) {
  e.preventDefault();
  if (!currentUser) {
    alert('댓글 작성을 위해 먼저 로그인해 주세요.');
    openModal('loginModal');
    return;
  }
  if (!currentViewingPostId) return;

  const textarea = document.getElementById('commentInputText');
  const content = textarea.value.trim();
  if (!content) return;

  const btn = document.getElementById('btnSubmitComment');
  btn.disabled = true;
  btn.textContent = '등록 중...';

  const authorNick = (currentProfile && currentProfile.nickname) || currentUser.email.split('@')[0];
  const authorDaw = (currentProfile && currentProfile.main_daw) || 'Logic Pro';

  const { error } = await supabaseClient
    .from('comments')
    .insert([{
      post_id: currentViewingPostId,
      user_id: currentUser.id,
      author_nickname: authorNick,
      author_daw: authorDaw,
      content
    }]);

  btn.disabled = false;
  btn.textContent = '댓글 등록';

  if (error) {
    alert('댓글 등록 오류: ' + error.message);
    return;
  }

  textarea.value = '';
  await fetchCommunityPosts();
  renderPostComments(currentViewingPostId);
}

async function deleteCommunityComment(commentId, postId) {
  if (!confirm('댓글을 삭제하시겠습니까?')) return;
  const { error } = await supabaseClient.from('comments').delete().eq('id', commentId);
  if (error) {
    alert('댓글 삭제 오류: ' + error.message);
    return;
  }
  await fetchCommunityPosts();
  if (postId) renderPostComments(postId);
  if (document.getElementById('adminView').style.display === 'block') {
    renderAdminDashboard();
  }
}

async function togglePostUpvote(postId) {
  if (!currentUser) {
    alert('추천 기능은 로그인 후 이용할 수 있습니다.');
    openModal('loginModal');
    return;
  }
  const post = communityPosts.find(p => String(p.id) === String(postId));
  if (!post) return;

  const key = String(postId);
  if (postUpvotesSet.has(key)) {
    postUpvotesSet.delete(key);
    post.upvotes = Math.max(0, (post.upvotes || 0) - 1);
  } else {
    postUpvotesSet.add(key);
    post.upvotes = (post.upvotes || 0) + 1;
  }
  persistUserLocalBookmarksAndScraps();
  await supabaseClient.from('posts').update({ upvotes: post.upvotes }).eq('id', post.id);
  openPostDetail(post.id);
}

function togglePostScrap(postId) {
  const key = String(postId);
  if (postScrapsSet.has(key)) {
    postScrapsSet.delete(key);
  } else {
    postScrapsSet.add(key);
  }
  persistUserLocalBookmarksAndScraps();
  openPostDetail(post.id);
}

function renderMySavedDeals() {
  const el = document.getElementById('mySavedDealsList');
  const savedList = dealsData.filter(d => savedDealsSet.has(String(d.id)));
  if (savedList.length === 0) {
    el.innerHTML = `<p style="color:var(--text-secondary); text-align:center; padding:1.5rem;">관심 등록한 스토어 딜이 없습니다.</p>`;
    return;
  }
  el.innerHTML = savedList.map(d => `
    <div class="comm-card" style="display:flex; justify-content:space-between; align-items:center;" onclick="openDealDetailModal('${d.id}')">
      <div>
        <div style="font-size:0.75rem; color:var(--text-secondary);">${escapeHtml(d.brand)}</div>
        <div style="font-weight:700; font-size:0.98rem;">${escapeHtml(d.title)}</div>
      </div>
      <div style="display:flex; align-items:center; gap:0.7rem;">
        <span style="font-weight:700;">${d.isFree ? 'FREE' : `$${d.disc}`}</span>
        <button type="button" class="nav-btn" style="padding:0.3rem 0.65rem; font-size:0.75rem;" onclick="toggleDealBookmark('${d.id}', event); renderMySavedDeals();">해제</button>
      </div>
    </div>
  `).join('');
}

async function loadMyActivityPosts() {
  const el = document.getElementById('myActivityList');
  if (!currentUser) return;
  if (communityPosts.length === 0) await fetchCommunityPosts();

  const mine = communityPosts.filter(p => String(p.user_id) === String(currentUser.id));
  if (mine.length === 0) {
    el.innerHTML = `<p style="color:var(--text-secondary); text-align:center; padding:1.5rem;">작성한 커뮤니티 게시글이 없습니다.</p>`;
    return;
  }
  el.innerHTML = mine.map(p => `
    <div class="comm-card" onclick="openPostDetail('${p.id}')">
      <span class="comm-category-badge">${escapeHtml(p.category || '자유수다')}</span>
      <strong style="font-size:0.95rem;">${escapeHtml(p.title)}</strong>
      <div style="font-size:0.76rem; color:var(--text-secondary); margin-top:0.35rem;">${formatDateShort(p.created_at)} · 조회 ${p.views || 0} · 추천 ${p.upvotes || 0}</div>
    </div>
  `).join('');
}

function renderMyScrappedPosts() {
  const el = document.getElementById('myScrappedList');
  const scrapped = communityPosts.filter(p => postScrapsSet.has(String(p.id)));
  if (scrapped.length === 0) {
    el.innerHTML = `<p style="color:var(--text-secondary); text-align:center; padding:1.5rem;">스크랩한 게시글이 없습니다.</p>`;
    return;
  }
  el.innerHTML = scrapped.map(p => `
    <div class="comm-card" onclick="openPostDetail('${p.id}')">
      <span class="comm-category-badge">${escapeHtml(p.category || '자유수다')}</span>
      <strong style="font-size:0.95rem;">${escapeHtml(p.title)}</strong>
      <div style="font-size:0.76rem; color:var(--text-secondary); margin-top:0.35rem;">작성자: ${escapeHtml(p.author_nickname || 'Producer')}</div>
    </div>
  `).join('');
}

function openReportModal(targetType, targetId, summaryText) {
  currentReportTarget = { targetType, targetId, summaryText };
  document.getElementById('reportTargetSummary').textContent = `신고 대상: [${targetType === 'post' ? '게시글' : '댓글'}] ${summaryText}`;
  document.getElementById('reportDetailInput').value = '';
  openModal('reportModal');
}

async function handleReportSubmit(e) {
  e.preventDefault();
  if (!currentReportTarget) return;

  const reason = document.getElementById('reportReasonSelect').value;
  const detail = document.getElementById('reportDetailInput').value.trim();

  const btn = document.getElementById('btnSubmitReport');
  btn.disabled = true;
  btn.textContent = '접수 중...';

  await supabaseClient.from('community_reports').insert([{
    reporter_id: currentUser ? currentUser.id : null,
    target_type: currentReportTarget.targetType,
    target_id: String(currentReportTarget.targetId),
    target_summary: currentReportTarget.summaryText,
    reason,
    detail
  }]);

  btn.disabled = false;
  btn.textContent = '신고 접수하기';
  closeModal('reportModal');
  alert('신고가 정상적으로 접수되었습니다. 관리자 검토 후 조치하겠습니다.');
}

function openInquiryModal() {
  if (currentUser && currentUser.email) {
    document.getElementById('inquiryReplyEmail').value = currentUser.email;
  }
  openModal('inquiryModal');
}

async function handleInquirySubmit(e) {
  e.preventDefault();
  const category = document.getElementById('inquiryCategory').value;
  const replyEmail = document.getElementById('inquiryReplyEmail').value.trim();
  const title = document.getElementById('inquiryTitle').value.trim();
  const content = document.getElementById('inquiryContent').value.trim();

  const btn = document.getElementById('btnSubmitInquiry');
  btn.disabled = true;
  btn.textContent = '접수 중...';

  await supabaseClient.from('admin_inquiries').insert([{
    user_id: currentUser ? currentUser.id : null,
    category,
    reply_email: replyEmail,
    title,
    content
  }]);

  btn.disabled = false;
  btn.textContent = '문의 접수하기';
  document.getElementById('inquiryForm').reset();
  closeModal('inquiryModal');
  alert('관리자 1:1 문의가 접수되었습니다. 입력하신 이메일로 회신드리겠습니다.');
}

async function renderAdminDashboard() {
  await fetchCommunityPosts();

  const { data: reports } = await supabaseClient
    .from('community_reports')
    .select('*')
    .order('created_at', { ascending: false });
  adminReportsData = reports || [];

  const { data: inquiries } = await supabaseClient
    .from('admin_inquiries')
    .select('*')
    .order('created_at', { ascending: false });
  adminInquiriesData = inquiries || [];

  const { data: allComments } = await supabaseClient
    .from('comments')
    .select('*')
    .order('created_at', { ascending: false });
  adminAllCommentsData = allComments || [];

  document.getElementById('adminReportCount').textContent = adminReportsData.length;
  document.getElementById('adminInquiryCount').textContent = adminInquiriesData.length;
  document.getElementById('adminAllPostsCount').textContent = communityPosts.length;
  document.getElementById('adminAllCommentsCount').textContent = adminAllCommentsData.length;

  document.getElementById('adminReportsList').innerHTML = adminReportsData.length === 0
    ? `<p style="font-size:0.82rem; color:var(--text-secondary);">접수된 신고 내역이 없습니다.</p>`
    : adminReportsData.map(r => `
      <div class="admin-ticket-card">
        <div class="admin-ticket-top">
          <strong style="font-size:0.84rem; color:#e74c3c;">${escapeHtml(r.reason)}</strong>
          <span style="font-size:0.74rem; color:var(--text-secondary);">${formatDateShort(r.created_at)}</span>
        </div>
        <div style="font-size:0.8rem; margin-top:0.35rem; color:var(--text-primary);">${escapeHtml(r.target_summary || '')}</div>
        ${r.detail ? `<div style="font-size:0.78rem; color:var(--text-secondary); margin-top:0.25rem;">${escapeHtml(r.detail)}</div>` : ''}
      </div>
    `).join('');

  document.getElementById('adminInquiriesList').innerHTML = adminInquiriesData.length === 0
    ? `<p style="font-size:0.82rem; color:var(--text-secondary);">접수된 1:1 문의 내역이 없습니다.</p>`
    : adminInquiriesData.map(q => `
      <div class="admin-ticket-card">
        <div class="admin-ticket-top">
          <strong style="font-size:0.84rem;">[${escapeHtml(q.category)}] ${escapeHtml(q.title)}</strong>
          <span style="font-size:0.74rem; color:var(--text-secondary);">${formatDateShort(q.created_at)}</span>
        </div>
        <div style="font-size:0.78rem; color:var(--text-secondary); margin-top:0.2rem;">회신: ${escapeHtml(q.reply_email)}</div>
        <div style="font-size:0.82rem; margin-top:0.4rem; white-space:pre-wrap;">${escapeHtml(q.content)}</div>
      </div>
    `).join('');

  document.getElementById('adminAllPostsList').innerHTML = communityPosts.map(p => `
    <div class="admin-ticket-card">
      <div class="admin-ticket-top">
        <strong style="font-size:0.84rem; cursor:pointer;" onclick="openPostDetail('${p.id}')">${escapeHtml(p.title)}</strong>
        <button type="button" class="nav-btn danger-outline-btn" style="padding:0.2rem 0.55rem; font-size:0.72rem;" onclick="deleteCommunityPost('${p.id}')">삭제</button>
      </div>
      <div style="font-size:0.75rem; color:var(--text-secondary); margin-top:0.25rem;">${escapeHtml(p.author_nickname || 'Producer')} · ${formatDateShort(p.created_at)}</div>
    </div>
  `).join('');

  document.getElementById('adminAllCommentsList').innerHTML = adminAllCommentsData.map(c => `
    <div class="admin-ticket-card">
      <div class="admin-ticket-top">
        <span style="font-size:0.8rem; font-weight:600;">${escapeHtml(c.author_nickname || 'Producer')}</span>
        <button type="button" class="nav-btn danger-outline-btn" style="padding:0.2rem 0.55rem; font-size:0.72rem;" onclick="deleteCommunityComment('${c.id}', null)">삭제</button>
      </div>
      <div style="font-size:0.8rem; margin-top:0.3rem; color:var(--text-primary);">${escapeHtml(c.content)}</div>
    </div>
  `).join('');
}

/* =========================================================
   [SECTION 09] Cart (장바구니) & Global Initialization
   ========================================================= */
function loadCartFromStorage() {
  try {
    const raw = localStorage.getItem(getSafeStorageKey('plugazit_deal_bag'));
    cartDealIds = raw ? JSON.parse(raw).map(String) : [];
  } catch (e) {
    cartDealIds = [];
  }
  updateCartBadge();
}

function saveCartToStorage() {
  localStorage.setItem(getSafeStorageKey('plugazit_deal_bag'), JSON.stringify(cartDealIds));
  updateCartBadge();
}

function updateCartBadge() {
  const badge = document.getElementById('cartCountBadge');
  if (badge) badge.textContent = cartDealIds.length;
}

function addToCart(dealId, event) {
  if (event) event.stopPropagation();
  const key = String(dealId);
  if (!cartDealIds.includes(key)) {
    cartDealIds.push(key);
    saveCartToStorage();
  }
  openCartModal();
}

function removeFromCart(dealId) {
  const key = String(dealId);
  cartDealIds = cartDealIds.filter(id => id !== key);
  saveCartToStorage();
  renderCartModalItems();
}

function clearCartItems() {
  cartDealIds = [];
  saveCartToStorage();
  renderCartModalItems();
}

function openCartModal() {
  renderCartModalItems();
  openModal('cartModal');
}

function renderCartModalItems() {
  const listEl = document.getElementById('cartItemsList');
  const totalEl = document.getElementById('cartTotalPriceText');
  if (!listEl || !totalEl) return;

  const items = cartDealIds
    .map(id => dealsData.find(d => String(d.id) === String(id)))
    .filter(Boolean);

  if (items.length === 0) {
    listEl.innerHTML = `<p style="text-align:center; color:var(--text-secondary); font-size:0.86rem; padding:1.8rem 0;">장바구니가 비어 있습니다. 관심 있는 플러그인 딜을 담아보세요.</p>`;
    totalEl.textContent = '$0';
    return;
  }

  let totalUsd = 0;
  listEl.innerHTML = items.map(d => {
    const price = d.isFree ? 0 : (Number(d.disc) || 0);
    totalUsd += price;
    return `
      <div style="display:flex; justify-content:space-between; align-items:center; gap:0.75rem; padding:0.75rem 0.9rem; background:var(--bg-color); border:1px solid var(--silver-hairline); border-radius:3px;">
        <div style="min-width:0; flex:1;">
          <div style="font-size:0.72rem; color:var(--text-secondary); text-transform:uppercase;">${escapeHtml(d.brand)}</div>
          <div style="font-size:0.9rem; font-weight:600; color:var(--text-primary); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(d.title)}</div>
        </div>
        <div style="display:flex; align-items:center; gap:0.6rem; flex-shrink:0;">
          <strong style="font-size:0.92rem;">${d.isFree ? 'FREE' : `$${price}`}</strong>
          <a href="${escapeHtml(d.url)}" target="_blank" rel="noopener noreferrer" class="nav-btn" style="padding:0.28rem 0.6rem; font-size:0.74rem; text-decoration:none;">이동</a>
          <button type="button" class="nav-btn" style="padding:0.28rem 0.5rem; font-size:0.74rem;" onclick="removeFromCart('${d.id}')">×</button>
        </div>
      </div>
    `;
  }).join('');

  totalEl.textContent = `$${totalUsd.toLocaleString()} (약 ₩${Math.round(totalUsd * USD_TO_KRW).toLocaleString()})`;
}

function formatDateShort(isoStr) {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  if (isNaN(d.getTime())) return '';
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}.${mm}.${dd}`;
}

function formatDateFull(isoStr) {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  if (isNaN(d.getTime())) return '';
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${formatDateShort(isoStr)} ${hh}:${min}`;
}

document.addEventListener('DOMContentLoaded', async () => {
  const savedTheme = localStorage.getItem('plugazit_theme');
  if (savedTheme === 'light' || savedTheme === 'dark') {
    document.documentElement.setAttribute('data-theme', savedTheme);
  }

  await syncAuthState();
  await fetchDealsFromSupabase();
  fetchCommunityPosts();

  supabaseClient.auth.onAuthStateChange(async () => {
    await syncAuthState();
    renderDeals();
  });
});