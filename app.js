
/**
 * Plugin Boutique shows visitors in Korea prices with Korea's 10% VAT included
 * (e.g. $29 -> $31.90, $149 -> $163.90). The DB keeps the pre-tax USD price the
 * scripts read; the site shows the price the visitor will see on the store page.
 * Only stores whose VAT-inclusive display has been checked are listed here.
 */
const STORE_DISPLAYED_VAT_BY_COUNTRY = {
  'pluginboutique.com': { KR: 0.10 }
};

function detectVisitorCountry() {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    if (tz === 'Asia/Seoul') return 'KR';
  } catch (e) { /* ignore */ }
  return '';
}

const VISITOR_COUNTRY = detectVisitorCountry();

function getStoreDisplayedVatRate(url) {
  if (!VISITOR_COUNTRY) return 0;
  let host = '';
  try { host = new URL(url).hostname.toLowerCase(); } catch (e) { return 0; }
  for (const domain of Object.keys(STORE_DISPLAYED_VAT_BY_COUNTRY)) {
    if (host === domain || host.endsWith(`.${domain}`)) {
      return Number(STORE_DISPLAYED_VAT_BY_COUNTRY[domain][VISITOR_COUNTRY]) || 0;
    }
  }
  return 0;
}

function applyDisplayedVat(amount, vatRate) {
  const n = Number(amount);
  if (!Number.isFinite(n) || !vatRate) return n;
  return Math.round(n * (1 + vatRate) * 100 + 1e-6) / 100;
}

function hasValidDiscountPair(deal) {
  if (!deal || isFreeDealItem(deal)) return false;
  const orig = Number(deal.original);
  const sale = Number(deal.discountPrice);
  return Number.isFinite(orig) && Number.isFinite(sale) && sale > 0 && orig > sale;
}

/* ============================================================================
   PlugAzit Application Logic (app.js)
   ----------------------------------------------------------------------------
   [목차 — Cmd+F로 섹션 번호를 검색해 빠르게 이동하세요]
   - [SECTION 01] 전역 설정, 상태 변수 및 다국어·환율 상수 (Config, i18n & FX)
   - [SECTION 02] 보안, 텍스트 파싱, 통화 포맷 및 에디터 유틸리티 (Security, FX & Utils)
   - [SECTION 03] 로컬 스토리지 & 멀티 디바이스 실시간 동기화 (Storage & Cloud Sync)
   - [SECTION 04] 페이지 라우팅, 히스토리(뒤로가기) & 모달 제어 (Navigation & Modals)
   - [SECTION 05] VST 딜 데이터, UI 추출, 교차 스토어 비교 & 가격 차트 엔진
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
// Keep in sync with the admin e-mail list in the Supabase RLS policies (supabase/migrations).
const ADMIN_EMAILS = ["sharpmson774@gmail.com"];
let currentUser = null;
let currentUserDaw = "Logic Pro";
// Genres the member makes (profiles.favorite_genres, ids from genre-profile.js); [] for guests.
let currentUserGenres = [];
let rawCommunityPosts = [];
let dealViewMode = 'card';
let currentOpenDealId = null;
let editingDealId = null;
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
const FALLBACK_FX_RATES = { USD: 1, KRW: 1450, JPY: 152, TWD: 32.5, EUR: 0.926 };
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
    fabShort: 'KO',
    navLogin: '로그인',
    navSignup: '회원가입',
    navMore: '더보기',
    navAccount: '내 계정',
    navTheme: '화면 모드',
    loginNoAccount: '아직 계정이 없으신가요?',
    navMyPage: '마이페이지',
    navLogout: '로그아웃',
    catAll: '전체',
    catMixing: '믹싱 / 마스터링',
    catSynth: '가상악기',
    catFx: '이펙터',
    catSamples: '샘플팩 / 프리셋',
    catFree: 'FREE',
    browseByCategory: '종류별 보기',
    browseByBrand: '브랜드별 보기',
    allBrands: '전체 브랜드',
    moreBrands: '브랜드 더보기',
    fewerBrands: '접기',
    flagshipMark: '대표',
    genrePickMark: '내 장르',
    labelGenres: '내가 하는 음악 장르 (여러 개 선택 가능)',
    labelGenresOptional: '내가 하는 음악 장르 (선택, 여러 개 가능)',
    genrePickerNote: '고른 장르에 맞춰 추천순 목록에서 대표 상품부터 보여 드립니다. 언제든 바꿀 수 있어요.',
    genreRecoLink: '관심장르',
    catAffiliate: '브랜드 제휴 문의',
    searchPlaceholder: '플러그인명, 브랜드 검색...',
    sortRecommended: '추천순',
    sortPriceLow: '가격 낮은순',
    sortPriceHigh: '가격 높은순',
    sortDiscountHigh: '할인율 높은순',
    sortEndingSoon: '마감 임박순',
    viewCard: '카드형',
    viewList: '리스트형',
    buyCta: '스토어 이동',
    expiredCta: '종료됨',
    freeBadge: '무료',
    freeShort: '무료',
    periodExpired: '종료됨',
    periodPerpetual: '상시 무료',
    periodToday: 'D-1 마감',
    periodUrgentPrefix: '마감 D-',
    periodNormalPrefix: 'D-',
    badgeExpired: '종료',
    badgePerpetual: '무료',
    badgeToday: 'D-1',
    badgeUrgentPrefix: 'D-',
    badgeNormalPrefix: 'D-',
    detailStoreCta: '공식 스토어 이동',
    detailExpiredCta: '종료됨',
    compareTitle: '타 스토어 교차 최저가 비교',
    ytTitle: 'YouTube 데모 · 리뷰',
    ytQueryPrefix: '',
    ytBtn: '검색 →',
    relatedDealTitle: '관련 딜',
    relatedDealBtn: '딜 보기',
    relatedPostsTitle: '이 플러그인 관련 커뮤니티 글',
    phTitle: '가격 추이',
    phDesc: '',
    phAllRange: '전체',
    ph1yRange: '1년',
    metricMsrp: '정가',
    metricLow: '최저가',
    metricLowSubPrefix: '',
    metricCurrent: '가격 분석',
    metricTimingLow: '역대 최저가',
    metricTimingNearPrefix: '최저가 근접 (+',
    metricTimingAvg: '현재 세일가',
    metricAvgSaleSub: '평균 할인가 ',
    metricInitialTrack: '신규 등록 딜',
    metricSeason: '마감 / 시즌',
    tooltipOffPrefix: '-',
    tooltipRegular: '정가',
    seasonFixed: '정가',
    seasonOffSuffix: '% OFF',
    cartTitle: 'Deal Bag',
    cartSubDesc: '',
    cartTotalLabel: '합계',
    cartClear: '비우기',
    cartClose: '닫기',
    cartEmpty: '비어 있습니다.',
    cartItemStore: '스토어',
    cartItemRemove: '삭제',
    noDeals: '딜이 없습니다.',
    pagePrev: '이전',
    pageNext: '다음',
    pageStatus: '{total}개 중 {start}–{end}',
    pageNavLabel: '딜 목록 페이지',
    freeLimited: '기간 한정 무료',
    storeCurrencyNote: '오늘 환율 기준 추정',
    noSavedDeals: '저장된 항목이 없습니다.',
    commWriteBtn: '글쓰기',
    commCatAll: '전체',
    commCatNotice: '공지',
    commCatMixing: '믹싱/마스터링',
    commCatSynth: 'VST/신스',
    commCatFree: '자유',
    commCatFeedback: '곡 피드백',
    commCatScrappedLabel: '스크랩',
    commSearchPlaceholder: '제목, 내용, 작성자, DAW 검색...',
    commSortLatest: '최신순',
    commSortPopular: '추천순',
    commSortComments: '댓글순',
    commSortViews: '조회순',
    commLoading: '불러오는 중...',
    commEmpty: '게시글이 없습니다.',
    commEmptyScrap: '스크랩한 글이 없습니다.',
    commUpvoteLabel: '추천',
    commCommentLabel: '댓글',
    commViewLabel: '조회',
    commScrappedBadge: '스크랩됨',
    commReadMore: '보기',
    backToList: '목록',
    backToStore: '스토어',
    writeHeading: '글 작성',
    editHeading: '글 수정',
    writeCatLabel: '카테고리',
    writeTagLabel: '태그 (선택)',
    writeTagPlaceholder: 'Pro-Q 4, Serum',
    writeTitleLabel: '제목',
    writeTitlePlaceholder: '제목',
    writeContentLabel: '본문',
    toolBold: '굵게',
    toolUnderline: '밑줄',
    toolLink: '링크',
    toolImage: '이미지',
    toolVideo: '유튜브',
    toolAudio: '오디오',
    editorGuideTitle: '커뮤니티 안내',
    editorGuideBody: '불법 크랙 공유 및 스팸은 삭제됩니다.',
    editorMediaHint: 'YouTube 링크는 영상으로, 다른 링크는 바로 연결돼요. 이미지·오디오·파일은 버튼, 끌어다 놓기, 붙여넣기로 올리고 첨부는 끌어서 옮길 수 있어요.',
    attachUploading: '업로드 중',
    attachFailed: '업로드 실패',
    toolFile: '파일',
    attachMoveUp: '위로 이동',
    attachMoveDown: '아래로 이동',
    attachDrag: '끌어서 위치 이동',
    audioPlay: '재생',
    audioSeek: '재생 위치',
    fileOpen: '열기',
    fileDownload: '다운로드',
    attachRemove: '첨부 삭제',
    attachTooLarge: '{mb}MB 이하만 올릴 수 있어요.',
    attachBadType: '이미지, 오디오, PDF·zip·프리셋·MIDI 파일만 올릴 수 있어요.',
    attachEmpty: '빈 파일이에요.',
    attachTooMany: '한 번에 {n}개까지 올릴 수 있어요.',
    attachWait: '첨부 파일 업로드가 끝난 뒤 등록해 주세요.',
    writeSubmitBtn: '등록',
    editSubmitBtn: '저장',
    btnCancel: '취소',
    btnConfirm: '확인',
    btnReport: '신고',
    btnReportShort: '신고',
    weeklyBestTitle: '이번 주 인기글',
    hiddenBadge: '신고 누적 숨김',
    hiddenNotice: '신고가 누적되어 다른 사용자에게는 보이지 않는 글입니다. 관리자가 확인하면 다시 공개될 수 있습니다.',
    hiddenRestore: '복구',
    fbGenreLabel: '장르',
    fbGenrePlaceholder: '예: Lo-fi, 트랩, 발라드',
    fbBpmLabel: 'BPM',
    fbFocusLabel: '듣고 싶은 피드백',
    fbGenreShort: '장르',
    fbFocusShort: '피드백 요청',
    fbFocus_mix: '믹스 밸런스',
    fbFocus_low: '로우엔드',
    fbFocus_vocal: '보컬',
    fbFocus_sound: '사운드 디자인',
    fbFocus_arrange: '편곡',
    fbFocus_master: '마스터링·음압',
    replyBtn: '답글',
    replyPlaceholder: '답글을 입력하세요.',
    replyCancel: '취소',
    replySubmit: '답글 등록',
    replyFailed: '답글을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.',
    navNotif: '알림',
    notifHeading: '알림',
    notifEmpty: '새 알림이 없습니다.',
    notifComment: "{name}님이 내 글 '{title}'에 댓글을 남겼어요",
    notifReply: '{name}님이 내 댓글에 답글을 남겼어요',
    commDawAll: '모든 DAW',
    btnEdit: '수정',
    btnDelete: '삭제',
    btnDeleteShort: '삭제',
    postUpvoteBtn: '추천',
    postScrapBtn: '+ 스크랩',
    postHelpfulHint: '',
    commentsTitle: '댓글',
    commentsEmpty: '댓글이 없습니다.',
    commentPlaceholder: '댓글을 입력하세요.',
    commentSubmitBtn: '등록',
    mpHeading: '마이페이지',
    mpTabProfile: '프로필',
    mpTabSecurity: '보안',
    mpTabActivity: '활동',
    labelEmail: '이메일',
    labelNickname: '닉네임',
    labelPassword: '비밀번호',
    labelSignupPw: '비밀번호 (6자리 이상)',
    btnCheckDup: '중복 확인',
    labelDaw: '주 사용 DAW',
    btnSaveProfile: '저장',
    labelCurPw: '현재 비밀번호',
    labelNewPw: '새 비밀번호 (6자리 이상)',
    labelConfirmPw: '새 비밀번호 확인',
    btnShowPw: '보기',
    btnHidePw: '숨기기',
    btnChangePw: '비밀번호 변경',
    dangerTitle: '회원 탈퇴',
    dangerDesc: '계정과 프로필 정보가 삭제되며 복구할 수 없습니다.',
    btnDeleteAccount: '회원 탈퇴',
    deleteModalTitle: '정말 탈퇴하시겠어요?',
    deleteModalItem1: '이메일, 닉네임, DAW, 장르 등 프로필 정보와 로그인 계정이 바로 삭제됩니다.',
    deleteModalItem2: '누른 좋아요, 보낸 신고와 문의, 찜·스크랩 목록도 함께 삭제됩니다.',
    deleteModalItem3: '커뮤니티에 남긴 글과 댓글은 지워지지 않고, 작성자가 "탈퇴한 회원"으로 표시됩니다. 지우고 싶은 글은 탈퇴 전에 직접 삭제해 주세요.',
    deleteModalItem4: '삭제된 계정은 복구할 수 없습니다.',
    deleteConfirmWord: '탈퇴',
    deleteConfirmLabel: '확인을 위해 "{word}"를 입력해 주세요.',
    btnDeleteAccountConfirm: '탈퇴하기',
    alertAccountDeleted: '탈퇴가 완료되었습니다. 그동안 이용해 주셔서 감사합니다.',
    withdrawnMember: '(탈퇴한 회원)',
    alertNickReserved: '사용할 수 없는 닉네임입니다.',
    mpSavedDealsTitle: '관심 딜',
    mpNoSavedDeals: '관심 딜이 없습니다.',
    mpSavedRemove: '해제',
    mpMyPostsTitle: '작성글',
    mpNoPosts: '작성글이 없습니다.',
    mpScrappedTitle: '스크랩 글',
    mpNoScraps: '스크랩 글이 없습니다.',
    reportHeading: '신고',
    reportReasonLabel: '신고 사유',
    reportOptCrack: '불법 복제(크랙/시리얼) 공유',
    reportOptSpam: '도배/스팸/홍보',
    reportOptAbuse: '비방/욕설',
    reportOptCopyright: '저작권 침해',
    reportOptOther: '기타 위반',
    reportDetailLabel: '상세 사유 (선택)',
    reportDetailPlaceholder: '상세 사유',
    reportSubmitBtn: '신고 접수',
    inqHeading: '1:1 문의',
    inqDesc: '',
    inqCatLabel: '문의 유형',
    inqOptGeneral: '이용/계정 문의',
    inqOptDeal: '딜 제보',
    inqOptBug: '오류/건의',
    inqOptPartner: '제휴/광고',
    inqEmailLabel: '회신 이메일',
    inqTitleLabel: '제목',
    inqContentLabel: '내용',
    inqContentPlaceholder: '문의 내용',
    inqSubmitBtn: '접수',
    linkFindEmail: '이메일 힌트',
    linkResetPw: '비밀번호 재설정',
    resetPwDesc: '비밀번호 재설정 링크를 발송합니다.',
    resetPwBtn: '메일 발송',
    findEmailHeading: '이메일 힌트',
    findEmailDesc: '닉네임으로 가입 이메일 힌트를 조회합니다.',
    findEmailBtn: '조회',
    signupTermsConsent: '[필수] 만 14세 이상이며 약관 및 개인정보 처리방침에 동의합니다.',
    signupSubmitBtn: '가입 완료',
    signupNextBtn: '다음',
    signupSkipBtn: '건너뛰기',
    signupDoneBtn: '완료',
    signupBackBtn: '이전',
    legalHeading: '약관 및 정책',
    footerDisclosure: '일부 스토어 링크는 제휴 링크로,\n구매 시 PlugAzit가 수수료를 받을 수 있습니다(구매 가격 동일).',
    footerTerms: '서비스 이용약관',
    footerPrivacy: '개인정보 처리방침',
    footerInquiry: '관리자 문의',
    confirmDelete: '삭제하시겠습니까?',
    alertSaved: '저장되었습니다.',
    alertSubmitted: '접수되었습니다.',
    alertSubmitFailed: '전송하지 못했습니다. 잠시 후 다시 시도해 주세요.',
    alertNotFound: '일치하는 정보가 없습니다.',
    alertNickAvailable: '사용 가능한 닉네임입니다.',
    alertNickUnavailable: '이미 사용 중인 닉네임입니다.',
    alertEmailExists: '이미 가입된 이메일입니다.',
    alertPwnedPassword: '이 비밀번호는 다른 사이트 해킹으로 유출된 적이 있어 사용할 수 없습니다. 다른 비밀번호를 입력해 주세요.',
    recoveryHeading: '새 비밀번호 설정',
    recoveryDesc: '재설정 링크로 들어오셨어요. 앞으로 사용할 새 비밀번호를 입력해 주세요.',
    alertPwMismatch: '새 비밀번호가 서로 일치하지 않습니다.',
    alertPwChanged: '비밀번호가 변경되었습니다.',
    // About page
    aboutTitle1: "음악인을 위한",
    aboutTitle2: "아지트",
    aboutLead: "PlugAzit는 해외 곳곳에 흩어진 음악 소프트웨어(플러그인) 할인 정보를 한곳에 모아, 누구나 쉽고 편하게 확인할 수 있도록 만든 플랫폼입니다.",
    aboutStory1: "혼자 음악을 해온 시간이 길었습니다.",
    aboutStory2: "대학에서는 행정학을 전공했지만, 음악에 대한 갈망은 늘 컸고 막막한 날도 많았습니다. 그 갈망이 제 삶을 음악으로 이끌었고, 돌이켜보니 어느새 제 음악을 응원해 주는 좋은 사람들이 곁에 많이 생겼습니다.",
    aboutStory3: "플러그아지트(PlugAzit)는 과거의 저처럼 혼자 음악 하는 사람들을 위해 만들었습니다. 우리의 창작물이 세상으로 나가기 전, 그 준비 과정에서 혼자가 아니라는 의미를 담아 <strong>‘아지트’</strong>라고 이름 지었습니다.",
    aboutStory4: "개인이 해외 곳곳에 흩어진 정보를 일일이 챙기기 어려운 구조에서 문제의식을 느꼈습니다. 그래서 브랜드마다 흩어진 소프트웨어 할인 정보를 한곳에 모아, 누구나 쉽고 편리하게 확인할 수 있는 플랫폼을 만들었습니다.",
    aboutStory5: "플러그아지트가 음악인들에게 작은 보탬이자 든든한 안식처가 되었으면 좋겠습니다. 동시에, 미래를 도모하는 열정 넘치는 창작자들의 발판이 되었으면 좋겠습니다.",
    aboutStory6: "감사합니다.",
    aboutSign: "<span>PlugAzit</span>박건후 드림",
    ceoName: "박건후",
    aboutVal1T: "정확함",
    aboutVal1D: "모든 정보는 정확함을 기반으로 합니다. 가격은 판매처에서 직접 확인하고 계속 점검합니다.",
    aboutVal2T: "접근성",
    aboutVal2D: "브랜드마다 흩어진 할인 정보를 한곳에 모아, 처음 시작하는 사람도 쉽게 찾을 수 있게 합니다.",
    aboutVal3T: "절약",
    aboutVal3D: "정가와 할인가, 그동안의 가격 흐름을 보여 드려 꼭 필요한 순간에 지갑을 열 수 있게 돕습니다.",
    aboutVal4T: "교류",
    aboutVal4D: "유용한 정보를 나누고 함께 작업하며, 서로 교류할 수 있는 양질의 공간으로 키워 갑니다.",
    aboutStep1T: "둘러보기",
    aboutStep1D: "VST Vault에서 종류별·브랜드별로 둘러보거나, 제품명과 브랜드로 검색합니다.",
    aboutStep2T: "비교하기",
    aboutStep2D: "제품을 누르면 정가와 할인가, 가격 추이, 다른 스토어 가격, 유튜브 데모를 한 화면에서 봅니다.",
    aboutStep3T: "구매하기",
    aboutStep3D: "마음에 들면 공식 스토어로 이동해 구매합니다. PlugAzit에서 직접 결제하지는 않습니다.",
    aboutFaq1Q: "처음 보는 단어가 많아요",
    aboutGlossDaw: "컴퓨터로 음악을 만드는 기본 프로그램입니다. Logic Pro, Cubase, FL Studio, Ableton Live 등이 있습니다.",
    aboutGlossPluginT: "플러그인 (VST)",
    aboutGlossPluginD: "DAW 안에 끼워 쓰는 추가 프로그램입니다. 스마트폰에 앱을 설치하듯 필요한 악기나 효과를 더해 씁니다.",
    aboutGlossInstT: "가상악기",
    aboutGlossInstD: "피아노, 오케스트라, 드럼, 신디사이저 같은 악기 소리를 컴퓨터에서 연주할 수 있게 만든 플러그인입니다.",
    aboutGlossFxT: "이펙터",
    aboutGlossFxD: "소리에 울림, 메아리, 찌그러짐 같은 효과를 입히는 플러그인입니다.",
    aboutGlossMixT: "믹싱 / 마스터링",
    aboutGlossMixD: "여러 소리의 크기와 음색을 다듬어 완성된 곡으로 만드는 마무리 작업입니다.",
    aboutFaq2Q: "원화 가격은 정확한가요?",
    aboutFaq2A: "대부분의 스토어는 달러로 판매합니다. 원화 가격은 오늘 환율로 계산한 추정치이고, 실제 결제 금액은 카드사 환율과 수수료에 따라 조금 달라질 수 있습니다.",
    aboutFaq3Q: "회원가입을 해야 하나요?",
    aboutFaq3A: "딜을 보고 스토어로 이동하는 데에는 가입이 필요 없습니다. 커뮤니티에 글이나 댓글을 쓰거나, 저장한 딜을 다른 기기에서도 보려면 가입해 주세요.",
    aboutFaq4Q: "PlugAzit는 어떻게 운영되나요?",
    aboutFaq4A: "일부 스토어 링크는 제휴 링크라서, 그 링크로 구매하면 PlugAzit가 수수료를 받을 수 있습니다. 구매하시는 가격은 똑같습니다.",
    aboutCtaDeals: "딜 둘러보기",
    aboutCtaCommunity: "커뮤니티 가기",
    phNicknameExample: "예: @aftrdry"
  },
  en: {
    fabShort: 'EN',
    navLogin: 'Log In',
    navSignup: 'Sign Up',
    navMore: 'More',
    navAccount: 'Account',
    navTheme: 'Theme',
    loginNoAccount: "Don't have an account?",
    navMyPage: 'My Page',
    navLogout: 'Log Out',
    catAll: 'All',
    catMixing: 'Mixing / Mastering',
    catSynth: 'Synths & Instruments',
    catFx: 'Effects & FX',
    catSamples: 'Samples & Presets',
    catFree: 'FREE',
    browseByCategory: 'By category',
    browseByBrand: 'By brand',
    allBrands: 'All brands',
    moreBrands: 'More brands',
    fewerBrands: 'Show less',
    flagshipMark: 'Flagship',
    genrePickMark: 'Your genre',
    labelGenres: 'Genres you make (pick any)',
    labelGenresOptional: 'Genres you make (optional, pick any)',
    genrePickerNote: 'The recommended list shows the best-known products for these genres first. Change them any time.',
    genreRecoLink: 'My genres',
    catAffiliate: 'Partner & Deals',
    searchPlaceholder: 'Search plugins, brands...',
    sortRecommended: 'Featured',
    sortPriceLow: 'Price: Low to High',
    sortPriceHigh: 'Price: High to Low',
    sortDiscountHigh: 'Biggest Discount',
    sortEndingSoon: 'Ending Soon',
    viewCard: 'Grid',
    viewList: 'List',
    buyCta: 'Official Store',
    expiredCta: 'Ended',
    freeBadge: 'Freeware',
    freeShort: 'FREE',
    periodExpired: 'Ended',
    periodPerpetual: 'Always Free',
    periodToday: 'Ends D-1',
    periodUrgentPrefix: 'Ends D-',
    periodNormalPrefix: 'D-',
    badgeExpired: 'Ended',
    badgePerpetual: 'FREE',
    badgeToday: 'D-1',
    badgeUrgentPrefix: 'D-',
    badgeNormalPrefix: 'D-',
    detailStoreCta: 'Open Official Store',
    detailExpiredCta: 'Ended',
    compareTitle: 'Cross-Store Price Comparison',
    ytTitle: 'YouTube Demos & Reviews',
    ytQueryPrefix: '',
    ytBtn: 'Search →',
    relatedDealTitle: 'Related deal',
    relatedDealBtn: 'View deal',
    relatedPostsTitle: 'Community posts about this plugin',
    phTitle: 'Price History',
    phDesc: '',
    phAllRange: 'All',
    ph1yRange: '1Y',
    metricMsrp: 'MSRP',
    metricLow: 'Lowest',
    metricLowSubPrefix: '',
    metricCurrent: 'Price Status',
    metricTimingLow: 'All-Time Low',
    metricTimingNearPrefix: 'Near Low (+',
    metricTimingAvg: 'Promo Price',
    metricAvgSaleSub: 'Avg Sale ',
    metricInitialTrack: 'Newly Tracked',
    metricSeason: 'Ends / Season',
    tooltipOffPrefix: '-',
    tooltipRegular: 'MSRP',
    seasonFixed: 'MSRP',
    seasonOffSuffix: '% OFF',
    cartTitle: 'Deal Bag',
    cartSubDesc: '',
    cartTotalLabel: 'Total',
    cartClear: 'Clear',
    cartClose: 'Close',
    cartEmpty: 'Empty.',
    cartItemStore: 'Store',
    cartItemRemove: 'Remove',
    noDeals: 'No deals found.',
    pagePrev: 'Prev',
    pageNext: 'Next',
    pageStatus: '{start}–{end} of {total}',
    pageNavLabel: 'Deal list pages',
    freeLimited: 'Free for a limited time',
    storeCurrencyNote: 'estimate at today\'s rate',
    noSavedDeals: 'No saved items.',
    commWriteBtn: 'Write',
    commCatAll: 'All',
    commCatNotice: 'Notice',
    commCatMixing: 'Mixing/Mastering',
    commCatSynth: 'VST/Synths',
    commCatFree: 'General',
    commCatFeedback: 'Feedback',
    commCatScrappedLabel: 'Saved',
    commSearchPlaceholder: 'Search title, content, author, DAW...',
    commSortLatest: 'Latest',
    commSortPopular: 'Top',
    commSortComments: 'Comments',
    commSortViews: 'Views',
    commLoading: 'Loading...',
    commEmpty: 'No posts found.',
    commEmptyScrap: 'No saved posts.',
    commUpvoteLabel: 'Likes',
    commCommentLabel: 'Comments',
    commViewLabel: 'Views',
    commScrappedBadge: 'Saved',
    commReadMore: 'Open',
    backToList: 'Back',
    backToStore: 'Store',
    writeHeading: 'New Post',
    editHeading: 'Edit Post',
    writeCatLabel: 'Category',
    writeTagLabel: 'Tag (Optional)',
    writeTagPlaceholder: 'Pro-Q 4, Serum',
    writeTitleLabel: 'Title',
    writeTitlePlaceholder: 'Title',
    writeContentLabel: 'Content',
    toolBold: 'Bold',
    toolUnderline: 'Underline',
    toolLink: 'Link',
    toolImage: 'Image',
    toolVideo: 'YouTube',
    toolAudio: 'Audio',
    editorGuideTitle: 'Guidelines',
    editorGuideBody: 'No pirated software or spam.',
    editorMediaHint: 'YouTube links become players and other links connect automatically. Add images, audio or files with the buttons, drag and drop, or paste, and drag attachments to move them.',
    attachUploading: 'Uploading',
    attachFailed: 'Upload failed',
    toolFile: 'File',
    attachMoveUp: 'Move up',
    attachMoveDown: 'Move down',
    attachDrag: 'Drag to move',
    audioPlay: 'Play',
    audioSeek: 'Playback position',
    fileOpen: 'Open',
    fileDownload: 'Download',
    attachRemove: 'Remove attachment',
    attachTooLarge: 'Files must be {mb}MB or smaller.',
    attachBadType: 'Only images, audio, PDF, zip, preset and MIDI files can be uploaded.',
    attachEmpty: 'The file is empty.',
    attachTooMany: 'You can upload up to {n} files at once.',
    attachWait: 'Please wait for uploads to finish before posting.',
    writeSubmitBtn: 'Publish',
    editSubmitBtn: 'Save',
    btnCancel: 'Cancel',
    btnConfirm: 'Confirm',
    btnReport: 'Report',
    btnReportShort: 'Report',
    weeklyBestTitle: 'Popular this week',
    hiddenBadge: 'Hidden after reports',
    hiddenNotice: 'This was hidden from other users after several reports. An admin may restore it after review.',
    hiddenRestore: 'Restore',
    fbGenreLabel: 'Genre',
    fbGenrePlaceholder: 'e.g. Lo-fi, Trap, Ballad',
    fbBpmLabel: 'BPM',
    fbFocusLabel: 'Feedback wanted on',
    fbGenreShort: 'Genre',
    fbFocusShort: 'Wants feedback on',
    fbFocus_mix: 'Mix balance',
    fbFocus_low: 'Low end',
    fbFocus_vocal: 'Vocals',
    fbFocus_sound: 'Sound design',
    fbFocus_arrange: 'Arrangement',
    fbFocus_master: 'Mastering & loudness',
    replyBtn: 'Reply',
    replyPlaceholder: 'Write a reply.',
    replyCancel: 'Cancel',
    replySubmit: 'Post reply',
    replyFailed: 'Could not save the reply. Please try again shortly.',
    navNotif: 'Alerts',
    notifHeading: 'Notifications',
    notifEmpty: 'No notifications yet.',
    notifComment: "{name} commented on your post '{title}'",
    notifReply: '{name} replied to your comment',
    commDawAll: 'All DAWs',
    btnEdit: 'Edit',
    btnDelete: 'Delete',
    btnDeleteShort: 'Delete',
    postUpvoteBtn: 'Like',
    postScrapBtn: '+ Save',
    postHelpfulHint: '',
    commentsTitle: 'Comments',
    commentsEmpty: 'No comments.',
    commentPlaceholder: 'Write a comment.',
    commentSubmitBtn: 'Post',
    mpHeading: 'My Page',
    mpTabProfile: 'Profile',
    mpTabSecurity: 'Security',
    mpTabActivity: 'Activity',
    labelEmail: 'Email',
    labelNickname: 'Nickname',
    labelPassword: 'Password',
    labelSignupPw: 'Password (6+ chars)',
    btnCheckDup: 'Check',
    labelDaw: 'Primary DAW',
    btnSaveProfile: 'Save',
    labelCurPw: 'Current Password',
    labelNewPw: 'New Password (6+ chars)',
    labelConfirmPw: 'Confirm Password',
    btnShowPw: 'Show',
    btnHidePw: 'Hide',
    btnChangePw: 'Change Password',
    dangerTitle: 'Delete Account',
    dangerDesc: 'Your account and profile are deleted for good.',
    btnDeleteAccount: 'Delete Account',
    deleteModalTitle: 'Delete your account?',
    deleteModalItem1: 'Your sign-in and profile (email, nickname, DAW, genres) are deleted right away.',
    deleteModalItem2: 'Your likes, the reports and inquiries you sent, and your saved deals and scraps are deleted too.',
    deleteModalItem3: 'Your community posts and comments stay, shown as by "Deleted member". Delete any you want gone before you leave.',
    deleteModalItem4: 'A deleted account cannot be restored.',
    deleteConfirmWord: 'DELETE',
    deleteConfirmLabel: 'Type "{word}" to confirm.',
    btnDeleteAccountConfirm: 'Delete my account',
    alertAccountDeleted: 'Your account has been deleted. Thanks for being here.',
    withdrawnMember: '(Deleted member)',
    alertNickReserved: 'This nickname cannot be used.',
    mpSavedDealsTitle: 'Saved Deals',
    mpNoSavedDeals: 'No saved deals.',
    mpSavedRemove: 'Remove',
    mpMyPostsTitle: 'My Posts',
    mpNoPosts: 'No posts.',
    mpScrappedTitle: 'Saved Posts',
    mpNoScraps: 'No saved posts.',
    reportHeading: 'Report',
    reportReasonLabel: 'Reason',
    reportOptCrack: 'Pirated software / crack',
    reportOptSpam: 'Spam / promotion',
    reportOptAbuse: 'Harassment / abuse',
    reportOptCopyright: 'Copyright',
    reportOptOther: 'Other',
    reportDetailLabel: 'Details (Optional)',
    reportDetailPlaceholder: 'Details',
    reportSubmitBtn: 'Submit',
    inqHeading: 'Contact',
    inqDesc: '',
    inqCatLabel: 'Type',
    inqOptGeneral: 'General / Account',
    inqOptDeal: 'Deal Tip',
    inqOptBug: 'Bug / Request',
    inqOptPartner: 'Partnership',
    inqEmailLabel: 'Reply Email',
    inqTitleLabel: 'Subject',
    inqContentLabel: 'Message',
    inqContentPlaceholder: 'Message',
    inqSubmitBtn: 'Send',
    linkFindEmail: 'Email Hint',
    linkResetPw: 'Reset Password',
    resetPwDesc: 'Send password reset link.',
    resetPwBtn: 'Send Link',
    findEmailHeading: 'Email Hint',
    findEmailDesc: 'Look up email hint by nickname.',
    findEmailBtn: 'Check',
    signupTermsConsent: '[Required] I am 14+ and agree to Terms and Privacy Policy.',
    signupSubmitBtn: 'Sign Up',
    signupNextBtn: 'Next',
    signupSkipBtn: 'Skip',
    signupDoneBtn: 'Done',
    signupBackBtn: 'Back',
    legalHeading: 'Terms & Privacy',
    footerDisclosure: 'Some store links are affiliate links;\nPlugAzit may earn a commission at no extra cost to you.',
    footerTerms: 'Terms of Service',
    footerPrivacy: 'Privacy Policy',
    footerInquiry: 'Contact Admin',
    confirmDelete: 'Are you sure you want to delete this?',
    alertSaved: 'Saved successfully.',
    alertSubmitted: 'Submitted successfully.',
    alertSubmitFailed: 'Could not submit. Please try again later.',
    alertNotFound: 'No matching record found.',
    alertNickAvailable: 'Nickname is available.',
    alertNickUnavailable: 'Nickname is already in use.',
    alertEmailExists: 'Email is already registered.',
    alertPwnedPassword: 'This password has appeared in a known data breach and can\'t be used. Please choose a different password.',
    recoveryHeading: 'Set a New Password',
    recoveryDesc: 'You opened a password reset link. Enter the new password you want to use.',
    alertPwMismatch: 'The new passwords do not match.',
    alertPwChanged: 'Your password has been changed.',
    // About page
    aboutTitle1: "A hideout for",
    aboutTitle2: "music makers",
    aboutLead: "PlugAzit gathers music software (plugin) deals scattered across stores around the world in one place, so anyone can check them easily.",
    aboutStory1: "For a long time, I made music on my own.",
    aboutStory2: "I majored in public administration at university, but my longing for music was always strong, and there were many days when I felt lost. That longing led my life to music, and looking back, I now have many good people around me who support my music.",
    aboutStory3: "I built PlugAzit for people who make music alone, as I once did. Before our work goes out into the world, no one should have to get it ready alone, so I named it <strong>“Azit”</strong>, a Korean word for a hideout.",
    aboutStory4: "It struck me as a problem that each of us has to keep track of information scattered across stores abroad on our own. So I built a platform that gathers every brand’s software deals in one place, where anyone can check them easily.",
    aboutStory5: "I hope PlugAzit can be a small help and a steady refuge for musicians, and at the same time a stepping stone for passionate creators building their future.",
    aboutStory6: "Thank you.",
    aboutSign: "<span>PlugAzit</span>Geonhoo Park",
    ceoName: "Geonhoo Park",
    aboutVal1T: "Accuracy",
    aboutVal1D: "Everything starts from accurate information. We check prices at the seller directly and keep checking them.",
    aboutVal2T: "Easy to reach",
    aboutVal2D: "We gather deals scattered across brands in one place, so even beginners can find them easily.",
    aboutVal3T: "Saving",
    aboutVal3D: "We show the list price, the sale price and the price history, so you can spend when it really counts.",
    aboutVal4T: "Connection",
    aboutVal4D: "We share useful information, work together and grow a quality space where we can connect with each other.",
    aboutStep1T: "Browse",
    aboutStep1D: "Browse the VST Vault by type or by brand, or search by product name and brand.",
    aboutStep2T: "Compare",
    aboutStep2D: "Tap a product to see the list price, the sale price, the price history, other stores’ prices and YouTube demos on one screen.",
    aboutStep3T: "Buy",
    aboutStep3D: "If you like it, go to the official store and buy it there. PlugAzit doesn’t take payments itself.",
    aboutFaq1Q: "There are a lot of words I don’t know",
    aboutGlossDaw: "The main program for making music on a computer, such as Logic Pro, Cubase, FL Studio or Ableton Live.",
    aboutGlossPluginT: "Plugin (VST)",
    aboutGlossPluginD: "An add-on program used inside a DAW. Like installing apps on a phone, you add the instruments or effects you need.",
    aboutGlossInstT: "Virtual instrument",
    aboutGlossInstD: "A plugin that lets you play the sound of instruments such as piano, orchestra, drums or synthesizers on a computer.",
    aboutGlossFxT: "Effect",
    aboutGlossFxD: "A plugin that adds effects such as reverb, echo or distortion to a sound.",
    aboutGlossMixT: "Mixing / Mastering",
    aboutGlossMixD: "The finishing work of balancing the volume and tone of many sounds into a finished track.",
    aboutFaq2Q: "Are the prices exact?",
    aboutFaq2A: "Most stores sell in US dollars. Prices shown in other currencies are estimates at today’s exchange rate, and the amount you actually pay can differ a little with your card’s exchange rate and fees.",
    aboutFaq3Q: "Do I need to sign up?",
    aboutFaq3A: "You don’t need an account to browse deals and go to the stores. Sign up to write posts or comments in the community, or to see your saved deals on other devices.",
    aboutFaq4Q: "How does PlugAzit keep running?",
    aboutFaq4A: "Some store links are affiliate links, so PlugAzit may earn a commission when you buy through them. The price you pay is the same.",
    aboutCtaDeals: "Browse deals",
    aboutCtaCommunity: "Go to the community",
    phNicknameExample: "e.g. @aftrdry"
  },
  ja: {
    fabShort: 'JA',
    navLogin: 'ログイン',
    navSignup: '新規登録',
    navMore: 'その他',
    navAccount: 'アカウント',
    navTheme: '表示モード',
    loginNoAccount: 'アカウントをお持ちでない方',
    navMyPage: 'マイページ',
    navLogout: 'ログアウト',
    catAll: 'すべて',
    catMixing: 'ミックス / マスタリング',
    catSynth: 'シンセ / 音源',
    catFx: 'エフェクト',
    catSamples: 'サンプル・プリセット',
    catFree: '無料配布',
    browseByCategory: 'カテゴリ別',
    browseByBrand: 'ブランド別',
    allBrands: 'すべてのブランド',
    moreBrands: 'ブランドをもっと見る',
    fewerBrands: '閉じる',
    flagshipMark: '定番',
    genrePickMark: 'マイジャンル',
    labelGenres: '制作している音楽ジャンル（複数選択可）',
    labelGenresOptional: '制作している音楽ジャンル（任意・複数選択可）',
    genrePickerNote: 'おすすめ順で、選んだジャンルの定番製品から表示します。いつでも変更できます。',
    genreRecoLink: '関心ジャンル',
    catAffiliate: '提携・セール掲載',
    searchPlaceholder: 'プラグイン名・ブランド検索...',
    sortRecommended: 'おすすめ',
    sortPriceLow: '安い順',
    sortPriceHigh: '高い順',
    sortDiscountHigh: '割引率順',
    sortEndingSoon: '終了間近',
    viewCard: 'カード',
    viewList: 'リスト',
    buyCta: 'ストアへ',
    expiredCta: '終了',
    freeBadge: '無料',
    freeShort: '無料',
    periodExpired: '終了',
    periodPerpetual: '常時無料',
    periodToday: 'D-1 終了',
    periodUrgentPrefix: '残 D-',
    periodNormalPrefix: 'D-',
    badgeExpired: '終了',
    badgePerpetual: '無料',
    badgeToday: 'D-1',
    badgeUrgentPrefix: 'D-',
    badgeNormalPrefix: 'D-',
    detailStoreCta: '公式ストアへ',
    detailExpiredCta: '終了',
    compareTitle: '他ストア最安値比較',
    ytTitle: 'YouTube デモ・レビュー',
    ytQueryPrefix: '',
    ytBtn: '検索 →',
    relatedDealTitle: '関連ディール',
    relatedDealBtn: 'ディールを見る',
    relatedPostsTitle: 'このプラグインのコミュニティ投稿',
    phTitle: '価格推移',
    phDesc: '',
    phAllRange: '全期間',
    ph1yRange: '1年',
    metricMsrp: '通常価格',
    metricLow: '最安値',
    metricLowSubPrefix: '',
    metricCurrent: '価格分析',
    metricTimingLow: '過去最安値',
    metricTimingNearPrefix: '最安値圏 (+',
    metricTimingAvg: 'セール価格',
    metricAvgSaleSub: '平均セール ',
    metricInitialTrack: '新規追跡中',
    metricSeason: '終了 / 時期',
    tooltipOffPrefix: '-',
    tooltipRegular: '通常価格',
    seasonFixed: '通常価格',
    seasonOffSuffix: '% OFF',
    cartTitle: 'Deal Bag',
    cartSubDesc: '',
    cartTotalLabel: '合計',
    cartClear: '空にする',
    cartClose: '閉じる',
    cartEmpty: '空です。',
    cartItemStore: 'ストア',
    cartItemRemove: '削除',
    noDeals: 'セールがありません。',
    pagePrev: '前へ',
    pageNext: '次へ',
    pageStatus: '{total}件中 {start}–{end}',
    pageNavLabel: 'ディール一覧のページ',
    freeLimited: '期間限定無料',
    storeCurrencyNote: '本日のレートによる目安',
    noSavedDeals: '保存された項目はありません。',
    commWriteBtn: '投稿',
    commCatAll: 'すべて',
    commCatNotice: 'お知らせ',
    commCatMixing: 'ミックス/マスタリング',
    commCatSynth: 'VST/シンセ',
    commCatFree: '雑談',
    commCatFeedback: 'フィードバック',
    commCatScrappedLabel: '保存済み',
    commSearchPlaceholder: 'タイトル・本文・投稿者・DAW検索...',
    commSortLatest: '新着',
    commSortPopular: '人気',
    commSortComments: 'コメント',
    commSortViews: '閲覧',
    commLoading: '読み込み中...',
    commEmpty: '投稿がありません。',
    commEmptyScrap: '保存された投稿はありません。',
    commUpvoteLabel: 'いいね',
    commCommentLabel: 'コメント',
    commViewLabel: '閲覧',
    commScrappedBadge: '保存済み',
    commReadMore: '詳細',
    backToList: '戻る',
    backToStore: 'ストア',
    writeHeading: '新規投稿',
    editHeading: '投稿編集',
    writeCatLabel: 'カテゴリー',
    writeTagLabel: 'タグ (任意)',
    writeTagPlaceholder: 'Pro-Q 4, Serum',
    writeTitleLabel: 'タイトル',
    writeTitlePlaceholder: 'タイトル',
    writeContentLabel: '本文',
    toolBold: '太字',
    toolUnderline: '下線',
    toolLink: 'リンク',
    toolImage: '画像',
    toolVideo: 'YouTube',
    toolAudio: '音声',
    editorGuideTitle: 'ガイドライン',
    editorGuideBody: '不正コピーやスパムは禁止です。',
    editorMediaHint: 'YouTubeリンクは動画に、その他のリンクは自動でリンクになります。画像・音声・ファイルはボタン、ドラッグ＆ドロップ、貼り付けで追加でき、添付はドラッグで移動できます。',
    attachUploading: 'アップロード中',
    attachFailed: 'アップロード失敗',
    toolFile: 'ファイル',
    attachMoveUp: '上へ移動',
    attachMoveDown: '下へ移動',
    attachDrag: 'ドラッグで移動',
    audioPlay: '再生',
    audioSeek: '再生位置',
    fileOpen: '開く',
    fileDownload: 'ダウンロード',
    attachRemove: '添付を削除',
    attachTooLarge: '{mb}MB以下のファイルのみアップロードできます。',
    attachBadType: '画像・音声・PDF・zip・プリセット・MIDIファイルのみアップロードできます。',
    attachEmpty: '空のファイルです。',
    attachTooMany: '一度に{n}件までアップロードできます。',
    attachWait: 'アップロード完了後に投稿してください。',
    writeSubmitBtn: '投稿する',
    editSubmitBtn: '保存',
    btnCancel: 'キャンセル',
    btnConfirm: '確認',
    btnReport: '通報',
    btnReportShort: '通報',
    weeklyBestTitle: '今週の人気投稿',
    hiddenBadge: '通報により非表示',
    hiddenNotice: '複数の通報により他のユーザーには表示されていません。管理者の確認後に再公開されることがあります。',
    hiddenRestore: '復元',
    fbGenreLabel: 'ジャンル',
    fbGenrePlaceholder: '例: Lo-fi、トラップ、バラード',
    fbBpmLabel: 'BPM',
    fbFocusLabel: '聞きたいフィードバック',
    fbGenreShort: 'ジャンル',
    fbFocusShort: 'フィードバック希望',
    fbFocus_mix: 'ミックスバランス',
    fbFocus_low: 'ローエンド',
    fbFocus_vocal: 'ボーカル',
    fbFocus_sound: 'サウンドデザイン',
    fbFocus_arrange: 'アレンジ',
    fbFocus_master: 'マスタリング・音圧',
    replyBtn: '返信',
    replyPlaceholder: '返信を入力してください。',
    replyCancel: 'キャンセル',
    replySubmit: '返信する',
    replyFailed: '返信を保存できませんでした。しばらくしてから再度お試しください。',
    navNotif: '通知',
    notifHeading: '通知',
    notifEmpty: '新しい通知はありません。',
    notifComment: '{name}さんがあなたの投稿「{title}」にコメントしました',
    notifReply: '{name}さんがあなたのコメントに返信しました',
    commDawAll: 'すべてのDAW',
    btnEdit: '編集',
    btnDelete: '削除',
    btnDeleteShort: '削除',
    postUpvoteBtn: 'いいね',
    postScrapBtn: '+ 保存',
    postHelpfulHint: '',
    commentsTitle: 'コメント',
    commentsEmpty: 'コメントはありません。',
    commentPlaceholder: 'コメントを入力してください。',
    commentSubmitBtn: '送信',
    mpHeading: 'マイページ',
    mpTabProfile: 'プロフィール',
    mpTabSecurity: 'セキュリティ',
    mpTabActivity: 'アクティビティ',
    labelEmail: 'メール',
    labelNickname: 'ニックネーム',
    labelPassword: 'パスワード',
    labelSignupPw: 'パスワード (6文字以上)',
    btnCheckDup: '確認',
    labelDaw: 'メインDAW',
    btnSaveProfile: '保存',
    labelCurPw: '現在のパスワード',
    labelNewPw: '新しいパスワード (6文字以上)',
    labelConfirmPw: 'パスワード確認',
    btnShowPw: '表示',
    btnHidePw: '隠す',
    btnChangePw: 'パスワード変更',
    dangerTitle: '退会',
    dangerDesc: 'アカウントとプロフィール情報が削除され、復元できません。',
    btnDeleteAccount: '退会する',
    deleteModalTitle: '本当に退会しますか？',
    deleteModalItem1: 'メール、ニックネーム、DAW、ジャンルなどのプロフィール情報とログインアカウントがすぐに削除されます。',
    deleteModalItem2: 'いいね、送信した通報・お問い合わせ、お気に入り・スクラップも削除されます。',
    deleteModalItem3: 'コミュニティの投稿とコメントは残り、投稿者は「退会したメンバー」と表示されます。消したい投稿は退会前に削除してください。',
    deleteModalItem4: '削除したアカウントは復元できません。',
    deleteConfirmWord: '退会',
    deleteConfirmLabel: '確認のため「{word}」と入力してください。',
    btnDeleteAccountConfirm: '退会する',
    alertAccountDeleted: '退会が完了しました。ご利用ありがとうございました。',
    withdrawnMember: '(退会したメンバー)',
    alertNickReserved: 'このニックネームは使用できません。',
    mpSavedDealsTitle: 'お気に入りセール',
    mpNoSavedDeals: 'ありません。',
    mpSavedRemove: '解除',
    mpMyPostsTitle: '投稿一覧',
    mpNoPosts: 'ありません。',
    mpScrappedTitle: '保存した投稿',
    mpNoScraps: 'ありません。',
    reportHeading: '通報',
    reportReasonLabel: '理由',
    reportOptCrack: '不正コピー共有',
    reportOptSpam: 'スパム・宣伝',
    reportOptAbuse: '誹謗中傷',
    reportOptCopyright: '著作権侵害',
    reportOptOther: 'その他',
    reportDetailLabel: '詳細 (任意)',
    reportDetailPlaceholder: '詳細',
    reportSubmitBtn: '送信',
    inqHeading: '問い合わせ',
    inqDesc: '',
    inqCatLabel: '種別',
    inqOptGeneral: '利用・アカウント',
    inqOptDeal: 'セール情報',
    inqOptBug: '不具合・要望',
    inqOptPartner: '提携・広告',
    inqEmailLabel: '返信メール',
    inqTitleLabel: '件名',
    inqContentLabel: '内容',
    inqContentPlaceholder: '内容',
    inqSubmitBtn: '送信',
    linkFindEmail: 'メールヒント',
    linkResetPw: 'パスワード再設定',
    resetPwDesc: '再設定リンクを送信します。',
    resetPwBtn: '送信',
    findEmailHeading: 'メールヒント',
    findEmailDesc: 'ニックネームからヒントを確認します。',
    findEmailBtn: '確認',
    signupTermsConsent: '[必須] 14歳以上であり、利用規約とプライバシーポリシーに同意します。',
    signupSubmitBtn: '登録完了',
    signupNextBtn: '次へ',
    signupSkipBtn: 'スキップ',
    signupDoneBtn: '完了',
    signupBackBtn: '戻る',
    legalHeading: '利用規約・ポリシー',
    footerDisclosure: '一部のストアリンクはアフィリエイトリンクで、\n購入時にPlugAzitが手数料を受け取る場合があります（価格は同じです）。',
    footerTerms: '利用規約',
    footerPrivacy: 'プライバシーポリシー',
    footerInquiry: '管理者へ問い合わせ',
    confirmDelete: '削除してもよろしいですか？',
    alertSaved: '保存しました。',
    alertSubmitted: '送信しました。',
    alertSubmitFailed: '送信できませんでした。しばらくしてからもう一度お試しください。',
    alertNotFound: '該当する情報が見つかりません。',
    alertNickAvailable: '使用可能なニックネームです。',
    alertNickUnavailable: '既に使用されているニックネームです。',
    alertEmailExists: '既に登録されているメールアドレスです。',
    alertPwnedPassword: 'このパスワードは過去のデータ漏洩で流出しているため使用できません。別のパスワードを入力してください。',
    recoveryHeading: '新しいパスワードの設定',
    recoveryDesc: '再設定リンクから開きました。今後使用する新しいパスワードを入力してください。',
    alertPwMismatch: '新しいパスワードが一致しません。',
    alertPwChanged: 'パスワードを変更しました。',
    // About page
    aboutTitle1: "音楽人のための",
    aboutTitle2: "アジト",
    aboutLead: "PlugAzitは、海外のあちこちに散らばった音楽ソフトウェア(プラグイン)のセール情報を一か所に集め、誰でも手軽に確認できるようにしたプラットフォームです。",
    aboutStory1: "長いあいだ、ひとりで音楽を続けてきました。",
    aboutStory2: "大学では行政学を専攻しましたが、音楽への渇望はいつも大きく、途方に暮れる日も少なくありませんでした。その渇望が私の人生を音楽へと導き、振り返れば、いつの間にか私の音楽を応援してくれる素敵な人たちがたくさんそばにいました。",
    aboutStory3: "PlugAzit(プラグアジト)は、かつての私のようにひとりで音楽をする人たちのために作りました。私たちの作品が世に出る前、その準備の過程でひとりではないという思いを込めて<strong>「アジト」</strong>と名付けました。",
    aboutStory4: "個人が海外のあちこちに散らばった情報をいちいち追いかけるのは難しい。その構造に問題意識を感じました。そこで、ブランドごとに散らばったソフトウェアのセール情報を一か所に集め、誰でも簡単に確認できるプラットフォームを作りました。",
    aboutStory5: "PlugAzitが音楽をする人たちにとって小さな助けとなり、心強い拠り所になれたら嬉しいです。同時に、未来を切り拓く情熱あふれるクリエイターたちの足がかりになれたらと願っています。",
    aboutStory6: "ありがとうございます。",
    aboutSign: "<span>PlugAzit</span>Geonhoo Park",
    ceoName: "Geonhoo Park",
    aboutVal1T: "正確さ",
    aboutVal1D: "すべての情報は正確さを土台にしています。価格は販売元で直接確認し、継続してチェックしています。",
    aboutVal2T: "見つけやすさ",
    aboutVal2D: "ブランドごとに散らばったセール情報を一か所に集め、初めての人でも簡単に見つけられるようにします。",
    aboutVal3T: "節約",
    aboutVal3D: "定価とセール価格、これまでの価格の推移をお見せして、本当に必要なタイミングで購入できるようお手伝いします。",
    aboutVal4T: "交流",
    aboutVal4D: "役立つ情報を分かち合い、一緒に制作し、互いに交流できる質の高い場所に育てていきます。",
    aboutStep1T: "見て回る",
    aboutStep1D: "VST Vaultで種類別・ブランド別に見て回るか、製品名やブランドで検索します。",
    aboutStep2T: "比べる",
    aboutStep2D: "製品をタップすると、定価とセール価格、価格の推移、他ストアの価格、YouTubeデモを一画面で確認できます。",
    aboutStep3T: "購入する",
    aboutStep3D: "気に入ったら公式ストアへ移動して購入します。PlugAzitで直接決済することはありません。",
    aboutFaq1Q: "知らない言葉がたくさんあります",
    aboutGlossDaw: "パソコンで音楽を作るための基本となるソフトです。Logic Pro、Cubase、FL Studio、Ableton Liveなどがあります。",
    aboutGlossPluginT: "プラグイン (VST)",
    aboutGlossPluginD: "DAWの中に組み込んで使う追加ソフトです。スマートフォンにアプリを入れるように、必要な楽器やエフェクトを追加して使います。",
    aboutGlossInstT: "ソフト音源",
    aboutGlossInstD: "ピアノ、オーケストラ、ドラム、シンセサイザーなどの楽器の音をパソコンで演奏できるようにしたプラグインです。",
    aboutGlossFxT: "エフェクト",
    aboutGlossFxD: "音に響き、やまびこ、歪みなどの効果を加えるプラグインです。",
    aboutGlossMixT: "ミキシング / マスタリング",
    aboutGlossMixD: "複数の音の大きさや音色を整え、完成した曲に仕上げる最終工程です。",
    aboutFaq2Q: "円での価格は正確ですか？",
    aboutFaq2A: "ほとんどのストアはドルで販売しています。円の価格は今日の為替レートで計算した目安で、実際の決済額はカード会社のレートや手数料によって多少異なる場合があります。",
    aboutFaq3Q: "会員登録は必要ですか？",
    aboutFaq3A: "セールを見てストアへ移動するだけなら登録は不要です。コミュニティに投稿やコメントをしたり、保存したセールを他の端末でも見たりするには登録してください。",
    aboutFaq4Q: "PlugAzitはどのように運営されていますか？",
    aboutFaq4A: "一部のストアリンクはアフィリエイトリンクのため、そのリンクから購入するとPlugAzitが手数料を受け取ることがあります。お支払いいただく価格は変わりません。",
    aboutCtaDeals: "セールを見る",
    aboutCtaCommunity: "コミュニティへ",
    phNicknameExample: "例: @aftrdry"
  },
  zh: {
    fabShort: 'ZH',
    navLogin: '登入',
    navSignup: '註冊',
    navMore: '更多',
    navAccount: '我的帳號',
    navTheme: '顯示模式',
    loginNoAccount: '還沒有帳號嗎？',
    navMyPage: '個人中心',
    navLogout: '登出',
    catAll: '全部',
    catMixing: '混音 / 母帶',
    catSynth: '合成器 / 音源',
    catFx: '效果器',
    catSamples: '取樣包與預設',
    catFree: '免費下載',
    browseByCategory: '依類別',
    browseByBrand: '依品牌',
    allBrands: '所有品牌',
    moreBrands: '更多品牌',
    fewerBrands: '收合',
    flagshipMark: '代表',
    genrePickMark: '我的曲風',
    labelGenres: '我創作的音樂類型（可複選）',
    labelGenresOptional: '我創作的音樂類型（選填，可複選）',
    genrePickerNote: '推薦排序會先顯示這些類型的代表產品，隨時可以修改。',
    genreRecoLink: '關注類型',
    catAffiliate: '品牌合作洽談',
    searchPlaceholder: '搜尋外掛、品牌...',
    sortRecommended: '精選',
    sortPriceLow: '價格低至高',
    sortPriceHigh: '價格高至低',
    sortDiscountHigh: '折扣最高',
    sortEndingSoon: '即將截止',
    viewCard: '卡片',
    viewList: '清單',
    buyCta: '前往商店',
    expiredCta: '已結束',
    freeBadge: '免費',
    freeShort: '免費',
    periodExpired: '已結束',
    periodPerpetual: '永久免費',
    periodToday: 'D-1 截止',
    periodUrgentPrefix: '剩 D-',
    periodNormalPrefix: 'D-',
    badgeExpired: '已結束',
    badgePerpetual: '免費',
    badgeToday: 'D-1',
    badgeUrgentPrefix: 'D-',
    badgeNormalPrefix: 'D-',
    detailStoreCta: '前往官方商店',
    detailExpiredCta: '已結束',
    compareTitle: '跨商店最低價比較',
    ytTitle: 'YouTube 音色與評測',
    ytQueryPrefix: '',
    ytBtn: '搜尋 →',
    relatedDealTitle: '相關優惠',
    relatedDealBtn: '查看優惠',
    relatedPostsTitle: '此外掛的社群文章',
    phTitle: '價格走勢',
    phDesc: '',
    phAllRange: '全部',
    ph1yRange: '1年',
    metricMsrp: '定價',
    metricLow: '最低價',
    metricLowSubPrefix: '',
    metricCurrent: '價格分析',
    metricTimingLow: '歷史最低價',
    metricTimingNearPrefix: '接近最低價 (+',
    metricTimingAvg: '特價中',
    metricAvgSaleSub: '平均特價 ',
    metricInitialTrack: '新追蹤優惠',
    metricSeason: '截止 / 檔期',
    tooltipOffPrefix: '-',
    tooltipRegular: '定價',
    seasonFixed: '定價',
    seasonOffSuffix: '% OFF',
    cartTitle: 'Deal Bag',
    cartSubDesc: '',
    cartTotalLabel: '合計',
    cartClear: '清空',
    cartClose: '關閉',
    cartEmpty: '目前沒有項目。',
    cartItemStore: '商店',
    cartItemRemove: '移除',
    noDeals: '沒有優惠。',
    pagePrev: '上一頁',
    pageNext: '下一頁',
    pageStatus: '共 {total} 筆，第 {start}–{end} 筆',
    pageNavLabel: '優惠列表分頁',
    freeLimited: '限時免費',
    storeCurrencyNote: '依今日匯率估算',
    noSavedDeals: '尚無收藏。',
    commWriteBtn: '發文',
    commCatAll: '全部',
    commCatNotice: '公告',
    commCatMixing: '混音/母帶',
    commCatSynth: 'VST/合成器',
    commCatFree: '閒聊',
    commCatFeedback: '回饋',
    commCatScrappedLabel: '收藏',
    commSearchPlaceholder: '搜尋標題、內容、作者、DAW...',
    commSortLatest: '最新',
    commSortPopular: '推薦',
    commSortComments: '留言',
    commSortViews: '瀏覽',
    commLoading: '載入中...',
    commEmpty: '沒有文章。',
    commEmptyScrap: '尚無收藏文章。',
    commUpvoteLabel: '推薦',
    commCommentLabel: '留言',
    commViewLabel: '瀏覽',
    commScrappedBadge: '已收藏',
    commReadMore: '詳情',
    backToList: '返回',
    backToStore: '商店',
    writeHeading: '發表文章',
    editHeading: '編輯文章',
    writeCatLabel: '分類',
    writeTagLabel: '標籤 (選填)',
    writeTagPlaceholder: 'Pro-Q 4, Serum',
    writeTitleLabel: '標題',
    writeTitlePlaceholder: '標題',
    writeContentLabel: '內容',
    toolBold: '粗體',
    toolUnderline: '底線',
    toolLink: '連結',
    toolImage: '圖片',
    toolVideo: 'YouTube',
    toolAudio: '音訊',
    editorGuideTitle: '發文規範',
    editorGuideBody: '禁止盜版軟體與垃圾廣告。',
    editorMediaHint: 'YouTube 連結會顯示為影片，其他連結會自動變成超連結。圖片、音訊與檔案可用按鈕、拖放或貼上上傳，附件可拖曳移動。',
    attachUploading: '上傳中',
    attachFailed: '上傳失敗',
    toolFile: '檔案',
    attachMoveUp: '上移',
    attachMoveDown: '下移',
    attachDrag: '拖曳移動',
    audioPlay: '播放',
    audioSeek: '播放位置',
    fileOpen: '開啟',
    fileDownload: '下載',
    attachRemove: '移除附件',
    attachTooLarge: '檔案需小於 {mb}MB。',
    attachBadType: '僅能上傳圖片、音訊、PDF、zip、預設檔與 MIDI 檔。',
    attachEmpty: '檔案是空的。',
    attachTooMany: '一次最多上傳 {n} 個檔案。',
    attachWait: '請等附件上傳完成後再發文。',
    writeSubmitBtn: '發佈',
    editSubmitBtn: '儲存',
    btnCancel: '取消',
    btnConfirm: '確認',
    btnReport: '檢舉',
    btnReportShort: '檢舉',
    weeklyBestTitle: '本週熱門',
    hiddenBadge: '因檢舉隱藏',
    hiddenNotice: '因多次檢舉，其他使用者看不到這篇內容。管理員確認後可能會重新公開。',
    hiddenRestore: '復原',
    fbGenreLabel: '曲風',
    fbGenrePlaceholder: '例: Lo-fi、Trap、抒情',
    fbBpmLabel: 'BPM',
    fbFocusLabel: '想聽的回饋',
    fbGenreShort: '曲風',
    fbFocusShort: '想要回饋',
    fbFocus_mix: '混音平衡',
    fbFocus_low: '低頻',
    fbFocus_vocal: '人聲',
    fbFocus_sound: '音色設計',
    fbFocus_arrange: '編曲',
    fbFocus_master: '母帶與響度',
    replyBtn: '回覆',
    replyPlaceholder: '請輸入回覆。',
    replyCancel: '取消',
    replySubmit: '送出回覆',
    replyFailed: '無法儲存回覆，請稍後再試。',
    navNotif: '通知',
    notifHeading: '通知',
    notifEmpty: '目前沒有新通知。',
    notifComment: '{name} 在你的文章「{title}」留言了',
    notifReply: '{name} 回覆了你的留言',
    commDawAll: '所有 DAW',
    btnEdit: '編輯',
    btnDelete: '刪除',
    btnDeleteShort: '刪除',
    postUpvoteBtn: '推薦',
    postScrapBtn: '+ 收藏',
    postHelpfulHint: '',
    commentsTitle: '留言',
    commentsEmpty: '尚無留言。',
    commentPlaceholder: '輸入留言...',
    commentSubmitBtn: '送出',
    mpHeading: '個人中心',
    mpTabProfile: '資料',
    mpTabSecurity: '安全',
    mpTabActivity: '動態',
    labelEmail: '信箱',
    labelNickname: '暱稱',
    labelPassword: '密碼',
    labelSignupPw: '密碼 (6位數以上)',
    btnCheckDup: '檢查',
    labelDaw: '常用 DAW',
    btnSaveProfile: '儲存',
    labelCurPw: '目前密碼',
    labelNewPw: '新密碼 (6位數以上)',
    labelConfirmPw: '確認新密碼',
    btnShowPw: '顯示',
    btnHidePw: '隱藏',
    btnChangePw: '變更密碼',
    dangerTitle: '刪除帳號',
    dangerDesc: '帳號與個人資料將被刪除，且無法復原。',
    btnDeleteAccount: '刪除帳號',
    deleteModalTitle: '確定要刪除帳號嗎？',
    deleteModalItem1: '電子郵件、暱稱、DAW、曲風等個人資料與登入帳號會立即刪除。',
    deleteModalItem2: '你按的讚、送出的檢舉與詢問、收藏與剪藏清單也會一併刪除。',
    deleteModalItem3: '社群中的文章與留言會保留，作者顯示為「已退出的會員」。想刪除的文章請在退出前自行刪除。',
    deleteModalItem4: '刪除的帳號無法復原。',
    deleteConfirmWord: '刪除',
    deleteConfirmLabel: '請輸入「{word}」以確認。',
    btnDeleteAccountConfirm: '刪除帳號',
    alertAccountDeleted: '帳號已刪除，感謝你的使用。',
    withdrawnMember: '(已退出的會員)',
    alertNickReserved: '此暱稱無法使用。',
    mpSavedDealsTitle: '收藏優惠',
    mpNoSavedDeals: '尚無項目。',
    mpSavedRemove: '取消',
    mpMyPostsTitle: '我的文章',
    mpNoPosts: '尚無文章。',
    mpScrappedTitle: '收藏文章',
    mpNoScraps: '尚無項目。',
    reportHeading: '檢舉',
    reportReasonLabel: '原因',
    reportOptCrack: '盜版軟體 / 破解',
    reportOptSpam: '垃圾訊息 / 廣告',
    reportOptAbuse: '人身攻擊 / 謾罵',
    reportOptCopyright: '版權侵害',
    reportOptOther: '其他違規',
    reportDetailLabel: '詳細說明 (選填)',
    reportDetailPlaceholder: '詳細原因',
    reportSubmitBtn: '送出',
    inqHeading: '聯繫',
    inqDesc: '',
    inqCatLabel: '類型',
    inqOptGeneral: '使用 / 帳號',
    inqOptDeal: '優惠情報',
    inqOptBug: '錯誤 / 建議',
    inqOptPartner: '合作 / 廣告',
    inqEmailLabel: '回覆信箱',
    inqTitleLabel: '主旨',
    inqContentLabel: '內容',
    inqContentPlaceholder: '內容',
    inqSubmitBtn: '送出',
    linkFindEmail: '信箱提示',
    linkResetPw: '重設密碼',
    resetPwDesc: '寄送密碼重設連結至信箱。',
    resetPwBtn: '寄送',
    findEmailHeading: '信箱提示',
    findEmailDesc: '輸入暱稱查詢信箱提示。',
    findEmailBtn: '查詢',
    signupTermsConsent: '[必填] 年滿 14 歲並同意服務條款與隱私權政策。',
    signupSubmitBtn: '完成註冊',
    signupNextBtn: '下一步',
    signupSkipBtn: '略過',
    signupDoneBtn: '完成',
    signupBackBtn: '上一步',
    legalHeading: '條款與政策',
    footerDisclosure: '部分商店链接为联盟链接，\n购买时 PlugAzit 可能获得佣金（价格不变）。',
    footerTerms: '服務條款',
    footerPrivacy: '隱私權政策',
    footerInquiry: '聯繫',
    confirmDelete: '確定要刪除嗎？',
    alertSaved: '已儲存。',
    alertSubmitted: '已送出。',
    alertSubmitFailed: '無法送出，請稍後再試。',
    alertNotFound: '查無相符資料。',
    alertNickAvailable: '此暱稱可以使用。',
    alertNickUnavailable: '此暱稱已被使用。',
    alertEmailExists: '此信箱已註冊。',
    alertPwnedPassword: '此密碼曾出現在已知的資料外洩事件中，無法使用。請改用其他密碼。',
    recoveryHeading: '設定新密碼',
    recoveryDesc: '您是透過密碼重設連結開啟的，請輸入要使用的新密碼。',
    alertPwMismatch: '兩次輸入的新密碼不一致。',
    alertPwChanged: '密碼已變更。',
    // About page
    aboutTitle1: "音樂人的",
    aboutTitle2: "秘密基地",
    aboutLead: "PlugAzit 將散落在海外各處的音樂軟體(外掛)折扣資訊集中在一處，讓每個人都能輕鬆查看。",
    aboutStory1: "有很長一段時間，我都是一個人做音樂。",
    aboutStory2: "我在大學主修行政學，但對音樂的渴望一直很強烈，也有過許多茫然的日子。這份渴望把我的人生帶向了音樂，回頭一看，身邊不知不覺多了許多支持我音樂的好朋友。",
    aboutStory3: "PlugAzit 是為了像過去的我一樣獨自做音樂的人而打造的。希望我們的作品走向世界之前，準備的過程中不再孤單，因此取名為<strong>「Azit」</strong>，也就是韓文裡「秘密基地」的意思。",
    aboutStory4: "我意識到，個人很難一一追蹤散落在海外各處的資訊。因此，我打造了一個平台，把各品牌分散的軟體折扣資訊集中在一起，讓任何人都能輕鬆方便地查看。",
    aboutStory5: "希望 PlugAzit 能成為音樂人的一點幫助、一個可靠的避風港，同時也成為熱情創作者們邁向未來的墊腳石。",
    aboutStory6: "謝謝。",
    aboutSign: "<span>PlugAzit</span>Geonhoo Park",
    ceoName: "Geonhoo Park",
    aboutVal1T: "準確",
    aboutVal1D: "所有資訊都以準確為基礎。價格直接向販售商確認，並持續檢查。",
    aboutVal2T: "容易上手",
    aboutVal2D: "將各品牌分散的折扣資訊集中一處，讓新手也能輕鬆找到。",
    aboutVal3T: "節省",
    aboutVal3D: "呈現原價、特價與過往價格走勢，幫助你在最需要的時候才出手。",
    aboutVal4T: "交流",
    aboutVal4D: "分享實用資訊、一起創作，打造一個能彼此交流的優質空間。",
    aboutStep1T: "瀏覽",
    aboutStep1D: "在 VST Vault 依類別或品牌瀏覽，或以產品名稱與品牌搜尋。",
    aboutStep2T: "比較",
    aboutStep2D: "點選產品，即可在同一畫面查看原價、特價、價格走勢、其他商店價格與 YouTube 示範。",
    aboutStep3T: "購買",
    aboutStep3D: "喜歡的話，就前往官方商店購買。PlugAzit 本身不收取任何付款。",
    aboutFaq1Q: "有很多沒看過的詞",
    aboutGlossDaw: "在電腦上製作音樂的基本程式，例如 Logic Pro、Cubase、FL Studio、Ableton Live。",
    aboutGlossPluginT: "外掛 (VST)",
    aboutGlossPluginD: "在 DAW 裡加掛使用的附加程式。就像在手機上安裝 App，加入需要的樂器或效果來使用。",
    aboutGlossInstT: "虛擬樂器",
    aboutGlossInstD: "讓你能在電腦上彈奏鋼琴、管弦樂、鼓、合成器等樂器聲音的外掛。",
    aboutGlossFxT: "效果器",
    aboutGlossFxD: "為聲音加上殘響、回音、破音等效果的外掛。",
    aboutGlossMixT: "混音 / 母帶處理",
    aboutGlossMixD: "調整多個聲音的音量與音色，完成一首作品的最後步驟。",
    aboutFaq2Q: "新台幣價格準確嗎？",
    aboutFaq2A: "大多數商店以美元販售。新台幣價格是依今日匯率換算的估計值，實際付款金額可能因發卡機構的匯率與手續費而略有不同。",
    aboutFaq3Q: "需要註冊會員嗎？",
    aboutFaq3A: "瀏覽折扣、前往商店不需要註冊。若要在社群發文或留言，或在其他裝置查看收藏的折扣，請註冊會員。",
    aboutFaq4Q: "PlugAzit 如何營運？",
    aboutFaq4A: "部分商店連結為聯盟行銷連結，透過這些連結購買時，PlugAzit 可能獲得佣金。你支付的價格完全相同。",
    aboutCtaDeals: "瀏覽折扣",
    aboutCtaCommunity: "前往社群",
    phNicknameExample: "例如：@aftrdry"
  }
};

// Terms and privacy policy translations live in legal-i18n.js (the Korean original is in index.html).
if (typeof window !== 'undefined' && window.PLUGAZIT_LEGAL_I18N) {
  Object.keys(window.PLUGAZIT_LEGAL_I18N).forEach(loc => {
    if (I18N_DICT[loc]) Object.assign(I18N_DICT[loc], window.PLUGAZIT_LEGAL_I18N[loc]);
  });
}

// Elements marked data-i18n-html hold markup (bold words, line breaks). Their first HTML is kept as
// the fallback, so a key with no Korean entry (the terms, the privacy policy) shows index.html's text.
const i18nHtmlOriginals = new WeakMap();
function applyI18nHtml(el) {
  const key = el.getAttribute('data-i18n-html');
  if (!key) return;
  if (!i18nHtmlOriginals.has(el)) i18nHtmlOriginals.set(el, el.innerHTML);
  const dict = I18N_DICT[currentLocale] || I18N_DICT.ko;
  const html = dict[key] !== undefined ? dict[key] : (I18N_DICT.ko[key] !== undefined ? I18N_DICT.ko[key] : i18nHtmlOriginals.get(el));
  if (el.innerHTML !== html) el.innerHTML = html;
}

function t(key) {
  const dict = I18N_DICT[currentLocale] || I18N_DICT.ko;
  return dict[key] !== undefined ? dict[key] : (I18N_DICT.ko[key] || key);
}

function getLocaleTag() {
  if (currentLocale === 'ko') return 'ko-KR';
  if (currentLocale === 'ja') return 'ja-JP';
  if (currentLocale === 'zh') return 'zh-TW';
  return 'en-US';
}

function toggleLocaleSpread(event) {
  if (event) event.stopPropagation();
  const cluster = document.getElementById('floatingActionCluster');
  if (!cluster) return;
  cluster.classList.toggle('open');
}

document.addEventListener('click', (e) => {
  const cluster = document.getElementById('floatingActionCluster');
  if (cluster && cluster.classList.contains('open') && !cluster.contains(e.target)) {
    cluster.classList.remove('open');
  }
});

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
    const eur = Number(parsed.rates.EUR);
    return { USD: 1, KRW: krw, JPY: jpy, TWD: twd, EUR: eur > 0 ? eur : FALLBACK_FX_RATES.EUR };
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
      const eur = Number(r.EUR);
      currentFxRates = { USD: 1, KRW: krw, JPY: jpy, TWD: twd, EUR: eur > 0 ? eur : FALLBACK_FX_RATES.EUR };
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
  if (baseUsd === 0) return t('freeBadge');

  if (currency === 'USD') {
    const formatted = Number.isInteger(baseUsd) ? baseUsd.toLocaleString('en-US') : baseUsd.toFixed(2);
    return `$${formatted} USD`;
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

// Stores that sell only in their own currency (Acustica Audio: EUR) are shown in that currency,
// exactly as on the store page; the visitor's currency is given as an estimate next to it.
const STORE_CURRENCY_SYMBOL = { EUR: '€', GBP: '£' };

function formatStoreAmount(amount, code) {
  const n = Number(amount) || 0;
  const num = Number.isInteger(n) ? n.toLocaleString('en-US') : n.toFixed(2);
  return `${STORE_CURRENCY_SYMBOL[code] || ''}${num}`;
}

function getStoreNativeAmount(deal, usdAmount) {
  const code = deal && deal.storeCurrency;
  const tax = window.PlugAzitTaxonomy;
  if (!code || !tax || typeof tax.toStoreAmount !== 'function') return null;
  return tax.toStoreAmount(usdAmount, code);
}

// "≈ ₩100,000" for a deal priced in the store's own currency, at today's exchange rate.
function formatStoreApproxText(deal, usdAmount, currency = currentCurrency) {
  const native = getStoreNativeAmount(deal, usdAmount);
  if (native === null || !(native > 0)) return '';
  const perUsd = Number(currentFxRates[deal.storeCurrency]) > 0 ? Number(currentFxRates[deal.storeCurrency]) : Number(FALLBACK_FX_RATES[deal.storeCurrency]);
  if (!(perUsd > 0)) return '';
  return `≈ ${formatPrimaryPriceText(native / perUsd, currency)}`;
}

function formatPrimaryPriceText(usdAmount, currency = currentCurrency, deal = null) {
  const safeUsd = Number(usdAmount);
  const baseUsd = Number.isFinite(safeUsd) && safeUsd >= 0 ? safeUsd : 0;
  if (baseUsd === 0) return t('freeShort');
  const native = deal ? getStoreNativeAmount(deal, baseUsd) : null;
  if (native !== null) return formatStoreAmount(native, deal.storeCurrency);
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


function applyLocaleStaticUI() {
  document.documentElement.lang = currentLocale;

  const fabLabel = document.getElementById('currentLocaleFabLabel');
  if (fabLabel) fabLabel.textContent = t('fabShort');

  document.querySelectorAll('.locale-spread-item').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.locale === currentLocale);
  });

  document.querySelectorAll('[data-i18n]').forEach(el => {
    const key = el.getAttribute('data-i18n');
    if (key) el.textContent = t(key);
  });

  document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
    const key = el.getAttribute('data-i18n-placeholder');
    if (key) el.placeholder = t(key);
  });

  // our own dictionary text, never user input
  document.querySelectorAll('[data-i18n-html]').forEach(applyI18nHtml);

  document.querySelectorAll('[data-i18n-aria]').forEach(el => {
    const key = el.getAttribute('data-i18n-aria');
    if (!key) return;
    el.setAttribute('aria-label', t(key));
    if (el.hasAttribute('title')) el.title = t(key);
  });

  // The About story lights up word by word: split the new words again (about-motion.js).
  if (window.PlugAzitAboutMotion) window.PlugAzitAboutMotion.refresh();

  const allDealsChip = document.getElementById('btnMainCatAll');
  if (allDealsChip) allDealsChip.textContent = t('catAll');
  const freeDealsChip = document.getElementById('btnMainCatFree');
  if (freeDealsChip) freeDealsChip.textContent = t('catFree');
  // floor / aisle / shelf chips carry their own labels per language
  if (typeof renderCategoryBars === 'function' && document.getElementById('floorChipSlot')) renderCategoryBars();
  const affChip = document.querySelector('#dealsView .main-cat-bar .cat-chip.affiliate');
  if (affChip) affChip.textContent = t('catAffiliate');

  const searchInput = document.getElementById('dealSearchKeyword');
  if (searchInput) searchInput.placeholder = t('searchPlaceholder');
  if (typeof refreshGenrePickers === 'function') refreshGenrePickers();

  const sortSelect = document.getElementById('dealSortOption');
  if (sortSelect && sortSelect.options.length >= 5) {
    sortSelect.options[0].textContent = t('sortRecommended');
    sortSelect.options[1].textContent = t('sortPriceLow');
    sortSelect.options[2].textContent = t('sortPriceHigh');
    sortSelect.options[3].textContent = t('sortDiscountHigh');
    sortSelect.options[4].textContent = t('sortEndingSoon');
  }

  const commSearchInput = document.getElementById('commSearchKeyword');
  if (commSearchInput) commSearchInput.placeholder = t('commSearchPlaceholder');

  const commSortSelect = document.getElementById('commSortOption');
  if (commSortSelect && commSortSelect.options.length >= 4) {
    commSortSelect.options[0].textContent = t('commSortLatest');
    commSortSelect.options[1].textContent = t('commSortPopular');
    commSortSelect.options[2].textContent = t('commSortComments');
    commSortSelect.options[3].textContent = t('commSortViews');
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
  if (cartSubDesc) {
    cartSubDesc.textContent = t('cartSubDesc');
    cartSubDesc.style.display = t('cartSubDesc') ? 'block' : 'none';
  }
  if (cartTotalLabel) cartTotalLabel.textContent = t('cartTotalLabel');
  if (btnClearCart) btnClearCart.textContent = t('cartClear');
  if (btnCloseCart) btnCloseCart.textContent = t('cartClose');

  const footerDisclosure = document.getElementById('footerAffiliateText');
  const footerBtnTerms = document.getElementById('footerBtnTerms');
  const footerBtnPrivacy = document.getElementById('footerBtnPrivacy');
  const footerBtnInquiry = document.getElementById('footerBtnInquiry');
  if (footerDisclosure) {
    // Two parts: one line on wide screens, a clean break at the "\n" on phones (style.css .fd-line).
    footerDisclosure.textContent = '';
    const parts = t('footerDisclosure').split('\n');
    parts.forEach((part, i) => {
      // a space after "," or ";" (Korean, English); none after the CJK comma (Japanese, Chinese)
      if (i) footerDisclosure.append(/[,;]$/.test(parts[i - 1]) ? ' ' : '');
      const span = document.createElement('span');
      span.className = 'fd-line';
      span.textContent = part;
      footerDisclosure.append(span);
    });
  }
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
    document.querySelectorAll('.locale-spread-item').forEach(b => b.classList.remove('active'));
    el.classList.add('active');
  }
  const cluster = document.getElementById('floatingActionCluster');
  if (cluster) cluster.classList.remove('open');

  applyLocaleStaticUI();
  if (typeof updateNotifBadge === 'function') updateNotifBadge();
  renderDeals();
  if (currentOpenDealId && document.getElementById('dealDetailModal')?.classList.contains('active')) {
    openDealDetailModal(currentOpenDealId, true);
  }
  if (document.getElementById('cartModal')?.classList.contains('active')) {
    renderCartModalContent();
  }
  if (document.getElementById('accountDeleteModal')?.classList.contains('active')) {
    fillAccountDeleteConfirmText();
  }
  if (currentActivePage === 'community') {
    renderCommunityPosts();
  }
  if (currentActivePage === 'postDetail' && currentOpenPostId !== null) {
    openPostDetail(currentOpenPostId, true);
  }
  if (currentActivePage === 'mypage') {
    fetchMyActivityPosts();
  }
}

if (typeof window.supabase !== 'undefined' && window.supabase.createClient) {
  supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
}

// Password reset links land here as #access_token=…&type=recovery. Remember that before the URL is
// cleaned up on load, and open the "set a new password" form once the recovery session is in.
let passwordRecoveryPending = /(^#|&)type=recovery(&|$)/.test(window.location.hash || '');
if (supabaseClient) {
  supabaseClient.auth.onAuthStateChange((event) => {
    if (event !== 'PASSWORD_RECOVERY') return;
    passwordRecoveryPending = true;
    // Run outside the auth callback: auth calls made inside it can wait on the callback itself.
    setTimeout(openPasswordRecoveryModal, 0);
  });
}

function openPasswordRecoveryModal() {
  if (!passwordRecoveryPending) return;
  const modal = document.getElementById('recoveryPwModal');
  if (!modal || modal.classList.contains('active')) return;
  ['recoveryNewPassword', 'recoveryConfirmPassword'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
  openModal('recoveryPwModal', true);
}

/* ============================================================================
   [SECTION 02] 보안, 텍스트 파싱, 통화 포맷 및 에디터 유틸리티 (Security, FX & Utils)
   ============================================================================ */
function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * A value as a JavaScript literal for an inline handler attribute, e.g.
 * onclick="openPostDetail(${jsArg(id)})". The browser decodes HTML entities in the
 * attribute before running it, so HTML escaping alone cannot keep user text inside a
 * JS string; a JSON literal (then HTML-escaped for the attribute) can.
 */
function jsArg(value) {
  return escapeHtml(JSON.stringify(value === undefined ? null : value));
}

function parseSafeHttpUrl(rawUrl) {
  if (!rawUrl) return null;
  const trimmed = String(rawUrl).trim();
  if (!/^https?:\/\//i.test(trimmed)) return null;
  if (/[\s"'<>]/.test(trimmed)) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.href;
  } catch (e) {
    return null;
  }
}

function sanitizeUrl(url) {
  return parseSafeHttpUrl(url) || '#';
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

function hasPositivePaidPriceInDeal(deal) {
  const txt = `${deal?.title || ''} ${deal?.desc || ''}`;
  const matches = [...txt.matchAll(/(?:[$€£])\s*(\d+(?:\.\d{1,2})?)/g)];
  return matches.some(m => {
    const val = parseFloat(m[1]);
    return Number.isFinite(val) && val > 0;
  });
}

function isFreeDealItem(deal) {
  if (!deal) return false;
  if (hasPositivePaidPriceInDeal(deal) && Number(deal.discountPrice) > 0) return false;
  return Boolean(deal.isFree) || Number(deal.discountPrice) === 0;
}

function isDealExpired(deal) {
  if (!deal) return true;
  if (deal.isActive === false) return true;
  if (isFreeDealItem(deal) || Number(deal.daysLeft) >= 90) return false;
  if (deal.expiresAt) {
    const expTime = new Date(deal.expiresAt).getTime();
    if (!Number.isNaN(expTime) && Date.now() >= expTime) return true;
  }
  return Number(deal.daysLeft) <= 0;
}

// D-day of a store's own end date (0 = ends today); see deal-taxonomy.js storeEndDDay.
function computeStoreDDay(expRaw, nowMs = Date.now()) {
  const tax = window.PlugAzitTaxonomy;
  return tax && typeof tax.storeEndDDay === 'function' ? tax.storeEndDDay(expRaw, nowMs) : null;
}

function getDealPeriodInfo(deal) {
  if (isDealExpired(deal)) {
    return { label: t('periodExpired'), badge: t('badgeExpired'), urgent: false, expired: true };
  }
  const days = Number(deal.daysLeft) || 0;
  if (isFreeDealItem(deal) && deal.freeType === 'limited' && days < 90) {
    const n = Math.max(1, days);
    return { label: `${t('freeLimited')} · ${t('periodNormalPrefix')}${n}`, badge: `${t('badgeNormalPrefix')}${n}`, urgent: n <= 3, expired: false };
  }
  if (isFreeDealItem(deal) || days >= 90) {
    return { label: t('periodPerpetual'), badge: t('badgePerpetual'), urgent: false, expired: false };
  }
  const dDay = deal.storeDDay;
  if (Number.isInteger(dDay)) {
    if (dDay === 0) return { label: t('periodToday'), badge: t('badgeToday'), urgent: true, expired: false };
    const prefix = dDay <= 3 ? 'Urgent' : 'Normal';
    return { label: `${t(`period${prefix}Prefix`)}${dDay}`, badge: `${t(`badge${prefix}Prefix`)}${dDay}`, urgent: dDay <= 3, expired: false };
  }
  if (days <= 1) {
    return { label: t('periodToday'), badge: t('badgeToday'), urgent: true, expired: false };
  }
  if (days <= 3) {
    return { label: `${t('periodUrgentPrefix')}${days}`, badge: `${t('badgeUrgentPrefix')}${days}`, urgent: true, expired: false };
  }
  return { label: `${t('periodNormalPrefix')}${days}`, badge: `${t('badgeNormalPrefix')}${days}`, urgent: false, expired: false };
}

const DEAL_CAT_LABEL_KEYS = { mixing: 'catMixing', synth: 'catSynth', fx: 'catFx', samples: 'catSamples', free: 'catFree' };

// Main category label for a deal; free items show their product category (e.g. Mixing) rather than "FREE".
function getDealCategoryLabel(deal) {
  if (!deal) return '';
  const key = DEAL_CAT_LABEL_KEYS[deal.paidCat] || (deal.cat !== 'free' ? DEAL_CAT_LABEL_KEYS[deal.cat] : '');
  return key ? t(key) : '';
}

// Sub-category as shown on a card or in the popup. Free items already say "무료"/"FREE" in their badge and price,
// so the "Free " prefix of the free sub-categories is dropped here (the filter chips keep it).
function getDealSubLabel(deal) {
  const sub = String((deal && deal.sub) || '').trim();
  const shown = sub.replace(/^Free\s+/i, '');
  return shown === 'Synths' ? 'Instruments' : shown;
}

function getDealBadgeLabel(deal) {
  if (!deal) return '';
  if (isFreeDealItem(deal)) return t('freeShort');
  return deal.discountRate || `${deal.discountRateNum || 0}% OFF`;
}

function isValidProductImageUrl(url, deal = null) {
  const safeHref = parseSafeHttpUrl(url);
  if (!safeHref) return false;
  const low = safeHref.toLowerCase();
  if (low.includes('plugazit.png')) return false;
  // Video thumbnails and generic site banners/logos are not product images (deal-taxonomy.js).
  const tax = window.PlugAzitTaxonomy;
  if (tax && typeof tax.isTrustedProductImage === 'function' && !tax.isTrustedProductImage(safeHref)) return false;
  if (/(favicon|avatar|og-default|share-image|gradient|backdrop|\.svg(\?|$))/i.test(low)) return false;
  if (deal && /komplete/i.test(String(deal.title || '')) && /(gradient|mesh|abstract-bg|blur)/i.test(low)) return false;
  if (deal && /bundle/i.test(String(deal.title || '')) && /(devil-?loc)/i.test(low)) return false;
  return true;
}

// Post and comment bodies: escaping, links and players live in community-media.js.
function renderSafeContent(rawText) {
  return window.PlugAzitMedia.renderContent(rawText, {
    play: t('audioPlay'), seek: t('audioSeek'), audio: t('toolAudio'), open: t('fileOpen'), download: t('fileDownload')
  });
}

function serializeWysiwygEditor(rootEl) {
  if (!rootEl) return '';
  function walk(node) {
    if (node.nodeType === Node.TEXT_NODE) return node.nodeValue || '';
    if (node.nodeType !== Node.ELEMENT_NODE) return '';
    const tag = node.tagName.toLowerCase();
    if (tag === 'br') return '\n';
    // Attachment cards: their stored token, or nothing while uploading / after a failed upload.
    if (node.classList && node.classList.contains('editor-embed')) {
      return node.dataset.token ? `\u0001${node.dataset.token}\u0001` : '';
    }
    if (tag === 'button' || tag === 'iframe' || tag === 'audio' || tag === 'img') return '';

    let inner = '';
    node.childNodes.forEach(child => {
      inner += walk(child);
    });

    if (tag === 'b' || tag === 'strong') return inner ? `**${inner}**` : '';
    if (tag === 'u') return inner ? `[밑줄]${inner}[/밑줄]` : '';
    if (tag === 'div' || tag === 'p') {
      const prev = node.previousSibling;
      return (prev ? '\n' : '') + inner;
    }
    return inner;
  }

  return walk(rootEl)
    .replace(/\u200B/g, '')
    .replace(/\n?\u0001([^\u0001]*)\u0001\n?/g, '\u0003$1\u0003')
    .replace(/\u0003+/g, '\n')
    .replace(/\u00A0/g, ' ')
    .replace(/\r\n/g, '\n')
    .replace(/\n{4,}/g, '\n\n\n')
    .trim();
}

function storedTextToWysiwygHtml(rawText) {
  if (!rawText) return '';
  return window.PlugAzitMedia.storedToEditorHtml(rawText, editorLabels());
}

const activeLocks = new Set();
async function withSubmitLock(lockKey, btnEl, asyncFn) {
  if (activeLocks.has(lockKey)) return;
  activeLocks.add(lockKey);
  const origText = btnEl ? btnEl.innerText : '';
  if (btnEl) { btnEl.disabled = true; btnEl.innerText = '...'; }
  try { await asyncFn(); }
  finally {
    activeLocks.delete(lockKey);
    if (btnEl) { btnEl.disabled = false; btnEl.innerText = origText; }
  }
}

/* ============================================================================
   [SECTION 03] 로컬 스토리지 & 멀티 디바이스 실시간 동기화 (Storage & Cloud Sync)
   ============================================================================ */
const SAVED_DEALS_STORAGE_KEY = 'plugazit_saved_deal_ids_v1';
const SCRAPPED_POSTS_STORAGE_KEY = 'plugazit_scrapped_post_ids_v1';
const CART_ITEMS_STORAGE_PREFIX = 'plugazit_cart_deal_ids_v1_';
const PREFS_UPDATED_AT_KEY = 'plugazit_prefs_updated_at_v1';

const sessionDeletedPosts = new Set();
const sessionDeletedDeals = new Set();
const sessionPostMeta = new Map();
const sessionLocalComments = new Map();
const sessionLocalReports = [];
// posts the signed-in user has upvoted (from post_likes) and posts already counted as viewed this visit
const likedPostIds = new Set();
const viewedPostIdsThisVisit = new Set();
const sessionLocalInquiries = [];

function getIdList(storageKey) {
  try {
    const raw = localStorage.getItem(storageKey);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch (e) {
    return [];
  }
}

function getCurrentCartStorageKey() {
  const accountKey = currentUser?.id ? String(currentUser.id) : (currentUser?.email ? currentUser.email.toLowerCase() : 'guest');
  return `${CART_ITEMS_STORAGE_PREFIX}${accountKey}`;
}

function getCartDealIds() { return getIdList(getCurrentCartStorageKey()); }
function saveCartDealIds(list) {
  try { localStorage.setItem(getCurrentCartStorageKey(), JSON.stringify(list)); } catch (e) {}
}

function updateCartCountBadge() {
  const badgeEl = document.getElementById('cartCountBadge');
  if (!badgeEl) return;
  const validIds = getCartDealIds().filter(id => !sessionDeletedDeals.has(String(id)) && dealsData.some(d => !isDealExpired(d) && String(d.id) === String(id)));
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
  if (String(currentOpenDealId) === strId) openDealDetailModal(dealId, true);
  if (document.getElementById('cartModal')?.classList.contains('active')) renderCartModalContent();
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

  const cartIds = getCartDealIds().filter(id => !sessionDeletedDeals.has(String(id)));
  const items = cartIds
    .map(id => dealsData.find(d => !isDealExpired(d) && String(d.id) === String(id)))
    .filter(Boolean);

  if (items.length === 0) {
    listEl.innerHTML = `<div style="padding:1.4rem; text-align:center; color:var(--text-secondary); font-size:0.86rem; background:var(--bg-color); border:1px solid var(--silver-hairline); border-radius:3px;">${escapeHtml(t('cartEmpty'))}</div>`;
    totalEl.innerText = formatPrimaryPriceText(0, currentCurrency);
    return;
  }

  const totalUsd = items.reduce((sum, d) => sum + (isFreeDealItem(d) ? 0 : (Number(d.discountPrice) || 0)), 0);
  totalEl.innerText = totalUsd === 0 ? t('freeBadge') : formatConvertedAmount(totalUsd, currentCurrency);

  listEl.innerHTML = items.map(d => {
    const safeDealId = jsArg(d.id);
    const safeStoreUrl = sanitizeUrl(d.storeUrl);
    const effectivePrice = isFreeDealItem(d) ? 0 : d.discountPrice;
    return `
      <div style="display:flex; justify-content:space-between; align-items:center; gap:0.8rem; padding:0.8rem 1rem; background:var(--bg-color); border:1px solid var(--silver-hairline); border-radius:3px;">
        <div style="min-width:0; flex:1; cursor:pointer;" onclick="closeModal('cartModal'); openDealDetailModal(${safeDealId});">
          <div style="font-size:0.72rem; color:var(--text-secondary); font-weight:600; text-transform:uppercase;">${escapeHtml(d.brand)} · <span style="color:var(--sale-red);">${escapeHtml(getDealBadgeLabel(d))}</span></div>
          <div style="font-size:0.95rem; font-weight:700; color:var(--text-primary); margin:0.12rem 0;">${escapeHtml(d.title)}</div>
          <div style="font-size:0.84rem; color:var(--sale-red); font-weight:600; font-variant-numeric:tabular-nums;">${escapeHtml(formatPrimaryPriceText(effectivePrice, currentCurrency))}</div>
        </div>
        <div style="display:flex; gap:0.4rem; flex-shrink:0;">
          <a href="${escapeHtml(safeStoreUrl)}" target="_blank" rel="sponsored noopener" class="nav-btn" style="padding:0.35rem 0.65rem; font-size:0.76rem; text-decoration:none;">${escapeHtml(t('cartItemStore'))}</a>
          <button type="button" class="nav-btn danger-outline-btn" style="padding:0.35rem 0.65rem; font-size:0.76rem;" onclick="toggleCartDeal(${safeDealId}, event)">${escapeHtml(t('cartItemRemove'))}</button>
        </div>
      </div>
    `;
  }).join('');
}

async function syncUserPreferencesToCloud() {
  if (!supabaseClient || !currentUser) return;
  try {
    const savedDeals = getSavedDealIds();
    const scrappedPosts = getScrappedPostIds();
    const nowTs = Date.now();
    localStorage.setItem(PREFS_UPDATED_AT_KEY, String(nowTs));
    await supabaseClient.auth.updateUser({
      data: { saved_deals: savedDeals, scrapped_posts: scrappedPosts, prefs_updated_at: nowTs }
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

// Saved deals and scraps follow the account across devices. This used to ask the auth server every
// 4 seconds and add another set of focus/visibility listeners on every session check; on a phone coming back
// from the background that meant a burst of parallel requests racing the token refresh. Now: one request at a
// time, at most once per PREFS_PULL_MIN_MS unless forced, listeners added once, and a slow minute timer.
const PREFS_PULL_MIN_MS = 30000;
const PREFS_PULL_INTERVAL_MS = 60000;
let prefsPullInFlight = null;
let prefsLastPulledAt = 0;
let realtimePrefSyncStarted = false;

function pullLatestCloudPreferences(force = false) {
  if (!supabaseClient || !currentUser) return Promise.resolve();
  if (prefsPullInFlight) return prefsPullInFlight;
  if (!force && Date.now() - prefsLastPulledAt < PREFS_PULL_MIN_MS) return Promise.resolve();
  if (!force && typeof navigator !== 'undefined' && navigator.onLine === false) return Promise.resolve();
  prefsPullInFlight = (async () => {
    try {
      const { data, error } = await supabaseClient.auth.getUser();
      if (!error && data?.user) {
        prefsLastPulledAt = Date.now();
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
    } catch (e) {
    } finally {
      prefsPullInFlight = null;
    }
  })();
  return prefsPullInFlight;
}

function startRealtimePreferenceSync() {
  if (realtimePrefSyncStarted) return;
  realtimePrefSyncStarted = true;
  window.addEventListener('focus', () => pullLatestCloudPreferences());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') pullLatestCloudPreferences();
  });
  realtimePrefSyncTimer = setInterval(() => {
    if (document.visibilityState === 'visible' && currentUser) pullLatestCloudPreferences();
  }, PREFS_PULL_INTERVAL_MS);
}

function getSavedDealIds() { return getIdList(SAVED_DEALS_STORAGE_KEY); }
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
    if (String(currentOpenDealId) === strId) openDealDetailModal(dealId, true);
    if (currentActivePage === 'mypage') fetchMyActivityPosts();
    syncUserPreferencesToCloud();
  } catch (e) {}
}
function updateSavedDealCountBadge() {
  const el = document.getElementById('savedDealCount');
  if (!el) return;
  const validSaved = getSavedDealIds().filter(id => !sessionDeletedDeals.has(String(id)) && dealsData.some(d => !isDealExpired(d) && String(d.id) === String(id)));
  el.innerText = validSaved.length;
}

function getScrappedPostIds() { return getIdList(SCRAPPED_POSTS_STORAGE_KEY); }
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
      btn.innerText = nowScrapped ? t('commScrappedBadge') : t('postScrapBtn');
    }
    if (currentCommCat === 'scrapped') renderCommunityPosts();
    if (currentActivePage === 'mypage') fetchMyActivityPosts();
    syncUserPreferencesToCloud();
  } catch (e) {}
}
function updateScrappedPostCountBadge() {
  const el = document.getElementById('scrappedPostCount');
  if (!el) return;
  const valid = getScrappedPostIds().filter(id => !sessionDeletedPosts.has(String(id)));
  el.innerText = valid.length;
}

function getLocalReportsList() { return [...sessionLocalReports]; }
function saveLocalReportsList(list) {
  sessionLocalReports.length = 0;
  if (Array.isArray(list)) sessionLocalReports.push(...list);
}
function getLocalInquiriesList() { return [...sessionLocalInquiries]; }
function saveLocalInquiriesList(list) {
  sessionLocalInquiries.length = 0;
  if (Array.isArray(list)) sessionLocalInquiries.push(...list);
}
function getPostMetaMap() {
  return Object.fromEntries(sessionPostMeta.entries());
}
function savePostMetaMap(map) {
  sessionPostMeta.clear();
  if (map && typeof map === 'object') {
    Object.keys(map).forEach(k => sessionPostMeta.set(String(k), map[k]));
  }
}
function getPostStats(post) {
  const meta = sessionPostMeta.get(String(post.id)) || {};
  const views = Number(post.views) || 0;
  const likes = Math.max(0, Number(post.likes_count) || 0);
  const voted = likedPostIds.has(String(post.id));
  const daw = post.author_daw || meta.daw || '';
  const pluginTag = post.plugin_tag || meta.pluginTag || '';
  return { views, likes, voted, daw, pluginTag, editedTitle: meta.editedTitle, editedContent: meta.editedContent, editedCategory: meta.editedCategory };
}
function getLocalCommentsMap() {
  return Object.fromEntries(sessionLocalComments.entries());
}
function saveLocalCommentsMap(map) {
  sessionLocalComments.clear();
  if (map && typeof map === 'object') {
    Object.keys(map).forEach(k => sessionLocalComments.set(String(k), map[k]));
  }
}

/* ============================================================================
   [SECTION 04] 페이지 라우팅, 히스토리(뒤로가기) & 모달 제어 (Navigation & Modals)
   ============================================================================ */
function togglePasswordVisibility(inputId, btnEl) {
  const input = document.getElementById(inputId);
  if (!input) return;
  if (input.type === 'password') { input.type = 'text'; btnEl.innerText = t('btnHidePw'); }
  else { input.type = 'password'; btnEl.innerText = t('btnShowPw'); }
}
function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme');
  const next = current === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  try { localStorage.setItem('plugazit_theme', next); } catch (e) {}
}
function resetToHome() {
  currentBrowseMode = 'category';
  currentBrand = '';
  currentMainCat = 'all';
  currentAisle = '';
  currentShelf = '';
  freeOnly = false;
  document.getElementById('dealSearchKeyword').value = '';
  document.getElementById('dealSortOption').value = 'recommended';
  // The logo always lands on the first page of all deals, at the very top, whatever page was open.
  currentDealPage = 1;
  renderDeals();
  showPage('deals');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
function isUserAdmin(user) {
  const role = user?.app_metadata?.role || user?.user_metadata?.role || '';
  if (String(role).toLowerCase() === 'admin') return true;
  return Boolean(user && user.email && ADMIN_EMAILS.includes(user.email.toLowerCase()));
}

let sharedDealIdFromUrl = null;

function pushAppHistoryState(stateObj) {
  if (isHandlingPopState) return;
  // An open deal popup gets its own address (/?deal=123), so it can be copied, shared and reopened.
  const dealQuery = stateObj && stateObj.modalId === 'dealDetailModal' && stateObj.dealId != null
    ? `?deal=${encodeURIComponent(String(stateObj.dealId).replace(/^db_/, ''))}` : '';
  try { window.history.pushState(stateObj, '', window.location.pathname + dealQuery); } catch (e) {}
}

// Soft motion: a page, a popup or a fresh list fades in over a short beat instead of snapping in.
const PAGE_VIEW_IDS = {
  deals: 'dealsView', community: 'communityView', about: 'aboutView', admin: 'adminView',
  mypage: 'myPageView', postWrite: 'postWriteView', postDetail: 'postDetailView'
};
const MODAL_CLOSE_MS = 360; // matches --motion-quick in style.css

function softEnter(el) {
  if (!el) return;
  // Already rising from this same click: let that one motion finish instead of starting over.
  if (el.classList.contains('soft-enter') && performance.now() - (el._softEnterAt || 0) < 150) return;
  el._softEnterAt = performance.now();
  el.classList.remove('soft-enter');
  void el.offsetWidth; // restart the animation when the same view is entered again
  el.classList.add('soft-enter');
}
document.addEventListener('animationend', (e) => {
  if (e.animationName === 'softEnter' && e.target.classList) e.target.classList.remove('soft-enter');
});

function softEnterDeals() { softEnter(document.getElementById('dealsContainer')); }

// When a phone reloads the tab on its own (the OS reclaimed it in the background, a pull-to-refresh), the
// visitor used to land back on the deal list whatever they were reading. Remember the page in this tab's
// sessionStorage and reopen it after a reload or back/forward load. A deal popup already keeps ?deal= in the URL.
const RELOAD_VIEW_KEY = 'plugazit_reload_view';
const RELOAD_RESTORABLE_PAGES = ['community', 'about', 'mypage', 'postDetail'];

function rememberViewForReload(page) {
  try {
    const view = { page, postId: page === 'postDetail' ? currentOpenPostId : null, at: Date.now() };
    sessionStorage.setItem(RELOAD_VIEW_KEY, JSON.stringify(view));
  } catch (e) {}
}

function readViewToRestoreAfterReload() {
  try {
    const nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
    const type = nav ? nav.type : (performance.navigation && performance.navigation.type === 1 ? 'reload' : 'navigate');
    if (type !== 'reload' && type !== 'back_forward') return null;
    const view = JSON.parse(sessionStorage.getItem(RELOAD_VIEW_KEY) || 'null');
    if (!view || !RELOAD_RESTORABLE_PAGES.includes(view.page)) return null;
    if (view.page === 'postDetail' && view.postId == null) return null;
    return view;
  } catch (e) {
    return null;
  }
}

async function restoreViewAfterReload(view) {
  if (!view) return;
  try {
    if (view.page === 'mypage') {
      if (currentUser) showPage('mypage');
      return;
    }
    if (view.page === 'postDetail') {
      showPage('community');
      await fetchCommunityPosts();
      if (currentActivePage === 'community') openPostDetail(view.postId);
      return;
    }
    showPage(view.page);
  } catch (e) {}
}

function showPage(page, skipHistory = false) {
  if (page === 'admin' && !isUserAdmin(currentUser)) {
    showPage('deals', true);
    return;
  }
  currentActivePage = page;
  rememberViewForReload(page);
  document.getElementById('dealsView').style.display = page === 'deals' ? 'block' : 'none';
  document.getElementById('communityView').style.display = page === 'community' ? 'block' : 'none';
  document.getElementById('aboutView').style.display = page === 'about' ? 'block' : 'none';
  document.getElementById('adminView').style.display = page === 'admin' ? 'block' : 'none';
  document.getElementById('myPageView').style.display = page === 'mypage' ? 'block' : 'none';
  document.getElementById('postWriteView').style.display = page === 'postWrite' ? 'block' : 'none';
  document.getElementById('postDetailView').style.display = page === 'postDetail' ? 'block' : 'none';
  softEnter(document.getElementById(PAGE_VIEW_IDS[page]));
  document.getElementById('navDealsBtn').classList.toggle('active', page === 'deals');
  document.getElementById('navCommBtn').classList.toggle('active', page === 'community' || page === 'postWrite' || page === 'postDetail');
  document.getElementById('navAboutBtn').classList.toggle('active', page === 'about');
  closeNavMenus();
  const adminBtn = document.getElementById('navAdminBtn');
  if (adminBtn) {
    adminBtn.style.display = isUserAdmin(currentUser) ? 'block' : 'none';
    adminBtn.classList.toggle('active', page === 'admin');
  }

  if (!skipHistory) {
    pushAppHistoryState({ page, postId: page === 'postDetail' ? currentOpenPostId : null, modalId: null });
  }

  pullLatestCloudPreferences();
  if (page === 'community') { fetchCommunityPosts(); loadCommentNotifications(); }
  else if (page === 'mypage') initMyPageData();
  else if (page === 'admin') renderAdminDashboard();
}

// iOS Safari applies :active (the short press highlight on 회원가입 buttons) only when a touch listener exists.
document.addEventListener('touchstart', () => {}, { passive: true });

function openModal(id, skipHistory = false) {
  const modal = document.getElementById(id);
  if (!modal) return;
  clearTimeout(modal._softCloseTimer);
  modal.classList.remove('is-closing');
  modal.classList.add('active');
  if (id === 'signupModal') showSignupStep('account');
  if (!skipHistory) {
    pushAppHistoryState({ page: currentActivePage, postId: currentOpenPostId, modalId: id, dealId: currentOpenDealId });
  }
}

function closeModal(id) {
  const modal = document.getElementById(id);
  if (!modal) return;
  if (modal.classList.contains('active')) {
    // Keep it painted for a short fade-out; 'active' goes at once, so every check on open popups stays as before.
    modal.classList.add('is-closing');
    clearTimeout(modal._softCloseTimer);
    modal._softCloseTimer = setTimeout(() => modal.classList.remove('is-closing'), MODAL_CLOSE_MS);
  }
  modal.classList.remove('active');
  if (id === 'dealDetailModal') {
    currentOpenDealId = null;
    // Closed by ×, backdrop or Esc: drop ?deal= from the address, so a reload or a copied link shows the list.
    if (!isHandlingPopState && /[?&]deal=/.test(window.location.search)) {
      const st = window.history.state || {};
      try { window.history.replaceState({ ...st, modalId: null, dealId: null }, '', window.location.pathname); } catch (e) {}
    }
  }
}

function checkModalBackdropClose(event, modalId) {
  if (event.target.id === modalId || event.target.classList.contains('modal-overlay')) closeModal(modalId);
}

window.addEventListener('popstate', (event) => {
  isHandlingPopState = true;
  try {
    const activeModals = document.querySelectorAll('.modal-overlay.active');
    if (activeModals.length > 0) {
      activeModals.forEach(m => closeModal(m.id));
      return;
    }
    const st = event.state;
    if (st && st.page) {
      if (st.page === 'postDetail' && st.postId) openPostDetail(st.postId, true);
      else showPage(st.page, true);
      if (st.modalId) {
        if (st.modalId === 'dealDetailModal' && st.dealId) openDealDetailModal(st.dealId, true);
        else openModal(st.modalId, true);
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

// Header dropdowns (더보기, 내 계정): one open at a time; a click outside or Escape closes them.
function closeNavMenus(exceptId) {
  document.querySelectorAll('.nav-menu').forEach(menu => {
    if (menu.id === exceptId) return;
    const panel = menu.querySelector('.nav-menu-panel');
    const toggle = menu.querySelector('.nav-menu-toggle');
    if (panel) panel.hidden = true;
    if (toggle) toggle.setAttribute('aria-expanded', 'false');
    menu.classList.remove('open');
  });
}

function toggleNavMenu(id, event) {
  if (event) event.stopPropagation();
  const menu = document.getElementById(id);
  if (!menu) return;
  const panel = menu.querySelector('.nav-menu-panel');
  const toggle = menu.querySelector('.nav-menu-toggle');
  // opened by hovering with a mouse: a click on the button keeps it open rather than closing it under the pointer.
  // Touch screens keep a "sticky" :hover after a tap, so there a second tap always closes the menu.
  if (panel && !panel.hidden && canHoverMenus() && menu.matches && menu.matches(':hover')) return;
  const willOpen = !!(panel && panel.hidden);
  closeNavMenus(id);
  if (panel) panel.hidden = !willOpen;
  if (toggle) toggle.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
  menu.classList.toggle('open', willOpen);
}

function canHoverMenus() {
  return typeof window.matchMedia === 'function' && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
}

// With a mouse, the menus open on hover too (a short delay on leaving lets the pointer reach the panel).
function setupNavMenuHover() {
  if (!canHoverMenus()) return;
  document.querySelectorAll('.nav-menu').forEach(menu => {
    let closeTimer = null;
    const setOpen = (open) => {
      const panel = menu.querySelector('.nav-menu-panel');
      const toggle = menu.querySelector('.nav-menu-toggle');
      if (open) closeNavMenus(menu.id);
      if (panel) panel.hidden = !open;
      if (toggle) toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      menu.classList.toggle('open', open);
    };
    menu.addEventListener('mouseenter', () => { clearTimeout(closeTimer); setOpen(true); });
    menu.addEventListener('mouseleave', () => { clearTimeout(closeTimer); closeTimer = setTimeout(() => setOpen(false), 160); });
  });
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setupNavMenuHover);
else setupNavMenuHover();

document.addEventListener('click', (e) => {
  if (!e.target.closest || !e.target.closest('.nav-menu')) closeNavMenus();
  // links and page items inside a menu close it once used (the theme item stays open to show the switch)
  else if (e.target.closest('a.nav-menu-item')) closeNavMenus();
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeNavMenus(); });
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
  softEnterDeals();
}

/* ============================================================================
   [SECTION 05] VST 딜 데이터, UI 추출, 교차 스토어 비교 & 가격 차트 엔진
   ============================================================================ */
const subCategories = {
  all: [],
  saved: ["All"],
  mixing: ["전체", "EQ", "Compressor/Limiter", "Reverb/Delay", "De-Esser/Dynamic", "Saturation/Tape", "Mastering Chain", "Channel Strip/Console"],
  synth: ["전체", "Analog/Synth", "Sample Library", "Cinematic/Orchestral", "Drum/Percussion", "Keys/Piano", "Guitar/Bass"],
  fx: ["전체", "Pitch/Vocal", "Utility/Analyzer", "Modulation", "Amp Sim/Guitar FX"],
  free: ["전체", "Free Synths", "Free FX", "Free Mixing", "Free Samples/Presets"],
  samples: ["전체", "Sample Packs", "Presets", "Drum Kits / Loops", "IR / Amp Profiles"]
};

const EXCLUDED_BROKEN_URLS = [
  /cherryaudio\.com/i,
  /babyaud\.io/i,
  /airwindows\.com/i // not a recognised store (owner request, 2026-12-09)
];

function isExcludedBrokenStoreUrl(url) {
  const s = String(url || '').trim();
  if (!s) return false;
  return EXCLUDED_BROKEN_URLS.some(rx => rx.test(s));
}

const dealsData = [];

const PLUGIN_BRAND_PATTERNS = [
  { rx: /\b(vocalsynth|ozone|neutron|nectar|rx\s*\d+|trash|iris|stutter\s*edit|neoverb|vea|izotope)\b/i, brand: 'iZotope' },
  { rx: /\b(echoboy|decapitator|little\s*alterboy|alterboy|crystallizer|microshift|panman|radiator|devil-?loc|filterfreak|phase\s*mistress|tremolator|effect\s*rack|soundtoys)\b/i, brand: 'Soundtoys' },
  { rx: /\b(melodyne|celemony)\b/i, brand: 'Celemony' },
  { rx: /\b(addictive\s*drums|addictive\s*keys|xo|rc-?20|life|drum\s*butter|db-?30|xln\s*audio)\b/i, brand: 'XLN Audio' },
  { rx: /\b(minimoog|polymax|opal|waterfall|vibe\s*analog|la-?2a|1176|pultec|studer|capitol|lexicon|manley|distressor|universal\s*audio|uad)\b/i, brand: 'Universal Audio' },
  { rx: /\b(virtual\s*pianist|virtual\s*guitarist|virtual\s*bassist|virtual\s*drummer|beatmaker|symphonic\s*elements|usynth|finisher|ujam)\b/i, brand: 'UJAM' },
  { rx: /\b(oxford\s*inflator|oxford\s*eq|oxford\s*dynamics|envolution|transmod|claro|sonnox)\b/i, brand: 'Sonnox' },
  { rx: /\b(scaler\s*\d*)\b/i, brand: 'Scaler Music' },
  { rx: /\b(melody\s*sauce|evabeat)\b/i, brand: 'EVAbeat' },
  { rx: /\b(xpand!?\s*2|air\s*music)\b/i, brand: 'AIR Music Technology' },
  { rx: /\b(portal|arcade|movement|thermal|output)\b/i, brand: 'Output' },
  { rx: /\b(speldosa|crystalline|taip|spaced\s*out|smooth\s*operator|ihny-?2|ba-?1|transit|atoms|baby\s*audio)\b/i, brand: 'BABY Audio' },
  { rx: /\b(total\s*vi|total\s*studio|sampletank|syntronik|miroslav|amplitube|t-?racks|modo\s*bass|modo\s*drum|tonex|ik\s*multimedia)\b/i, brand: 'IK Multimedia' },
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
  { rx: /\b(helm)\b/i, brand: 'Matt Tytel' },
  { rx: /\b(loopmasters)\b/i, brand: 'Loopmasters' }
];

function resolveManufacturerBrand(rawBrand, title) {
  const cleanBrand = String(rawBrand || '').trim();
  const isGenericDistributor = !cleanBrand || /^(audio\s*brand|plugin\s*boutique|adsr\s*sounds|audio\s*plugin\s*deals|jrr\s*shop|sweetwater|thomann|bedroom\s*producers\s*blog|bpb|rekkerd|rekkerd\s*deals)$/i.test(cleanBrand);
  if (!isGenericDistributor) return cleanBrand;

  const titleStr = String(title || '');
  for (const entry of PLUGIN_BRAND_PATTERNS) {
    if (entry.rx.test(titleStr)) return entry.brand;
  }

  const prefixMatch = titleStr.match(/^([A-Z][A-Za-z0-9&.\-]+(?:\s+[A-Z][A-Za-z0-9&.\-]+){0,3})\s+(?:offers?|releases?|introduces?|launches?|gives?\s+away|drops?|updates?)\b/i);
  if (prefixMatch && prefixMatch[1]) {
    const candidate = prefixMatch[1].trim();
    if (!/^(audio\s*brand|plugin\s*boutique|adsr\s*sounds|audio\s*plugin\s*deals|jrr\s*shop|bedroom\s*producers\s*blog|bpb|rekkerd)$/i.test(candidate)) {
      return candidate;
    }
  }

  return cleanBrand || 'Audio Brand';
}

// Discount rate as stores show it: whole percent, rounded down (29 off 149 -> 80%, not 81%).
function computeDisplayDiscountRate(origUsd, saleUsd) {
  const o = Number(origUsd);
  const p = Number(saleUsd);
  if (!(o > 0) || !(p >= 0) || p >= o) return 0;
  return Math.floor(((o - p) / o) * 100 + 1e-9);
}

// Rate shown next to a price in the history chart and detail metrics. The current price
// uses the deal's own rate (the store's badge), so it always matches the card.
function getDealOffRateForPrice(deal, priceUsd) {
  const price = Number(priceUsd) || 0;
  const current = Number(deal && deal.discountPrice);
  if (Number.isFinite(current) && Math.abs(price - current) < 0.005 && Number(deal.discountRateNum) > 0) {
    return Number(deal.discountRateNum);
  }
  return computeDisplayDiscountRate(deal && deal.original, price);
}

// Only recorded prices are shown: no invented points. Readings above the original price
// are impossible and dropped; several readings on one date keep the original-price marker
// and that date's last reading; the current price is always the last point.
function normalizePriceHistoryPoints(rawHistory, origUsd, discUsd, createdIso) {
  const currentPrice = Number(discUsd) >= 0 ? Number(discUsd) : 0;
  const msrpPrice = Number(origUsd) > currentPrice ? Number(origUsd) : currentPrice;
  const isMsrp = price => msrpPrice > currentPrice && Math.abs(price - msrpPrice) < 0.005;

  const valid = Array.isArray(rawHistory)
    ? rawHistory
        .filter(item => item && typeof item.date === 'string' && Number.isFinite(Number(item.price)))
        .map(item => ({ date: item.date, season: item.season || '', price: Number(item.price) }))
        .filter(item => item.price >= 0 && item.price <= msrpPrice + 0.005)
    : [];

  const points = [];
  for (let i = 0; i < valid.length; ) {
    let j = i;
    while (j < valid.length && valid[j].date === valid[i].date) j++;
    const sameDay = valid.slice(i, j);
    const last = sameDay[sameDay.length - 1];
    const marker = sameDay.slice(0, -1).find(item => isMsrp(item.price));
    if (marker && !isMsrp(last.price)) points.push(marker);
    points.push(last);
    i = j;
  }

  const lastPoint = points[points.length - 1];
  if (!lastPoint || Math.abs(lastPoint.price - currentPrice) > 0.005) {
    points.push({ date: new Date().toISOString().slice(0, 10), season: '', price: currentPrice });
  }

  return points.map((item, idx) => ({
    ...item,
    season: item.season || (idx === points.length - 1 ? 'Current' : (isMsrp(item.price) ? 'MSRP' : 'Sale'))
  }));
}

function buildDefaultSeasonalityAndHistory(orig, disc, rateNum) {
  // A new deal's history is what is known today: its original price and its current price.
  const today = new Date().toISOString().slice(0, 10);
  const current = Number(disc) >= 0 ? Number(disc) : 0;
  const history = Number(orig) > current
    ? [{ date: today, season: 'MSRP', price: Number(orig) }, { date: today, season: 'Current', price: current }]
    : [{ date: today, season: 'Current', price: current }];
  return {
    bestSeasonLabel: "Promo",
    seasonality: null,
    priceHistory: history
  };
}

function extractCleanPluginSearchKeyword(deal) {
  const brand = String(deal?.brand || '').trim();
  let title = String(deal?.title || '').trim();

  title = title
    .replace(/\b\d{1,2}\s*%\s*(?:off|discount|save)\b/gi, '')
    .replace(/\b(?:free|freebie|freeware|sale|deal|promo|promotion|special\s+offer|limited\s+time|bundle\s+deal|flash\s+sale|exclusive|save\s+\$?\d+)\b/gi, '')
    .replace(/\b(?:at|on|via)\s+(?:plugin\s+boutique|adsr\s*sounds|audio\s+plugin\s*deals|jrr\s*shop|sweetwater|thomann)\b/gi, '')
    .replace(/\(\s*\)|\[\s*\]/g, '')
    .replace(/[-–—:|]+\s*$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  const lowerTitle = title.toLowerCase();
  const lowerBrand = brand.toLowerCase();
  const ignoreBrand = !brand || /^(audio brand|plugin boutique|audio plugin deals|bedroom producers blog|rekkerd)$/i.test(brand);

  if (!ignoreBrand && !lowerTitle.includes(lowerBrand)) return `${brand} ${title}`.trim();
  return title || brand || 'VST Plugin';
}

// Affiliate tags for the store links (buy buttons, detail CTA, cart). Fill a store in when its
// programme approves PlugAzit; until then the plain store URL is used (no made-up IDs).
//   params: query parameters added to the product URL (Post Affiliate Pro stores use a_aid)
//   template: a tracking redirect, {url} = the encoded product URL (Impact, Partnerize, ...)
// ADSR Sounds (Post Affiliate Pro, adsr.postaffiliatepro.com): the affiliate ID from the
// affiliate panel. Every ADSR link on the site (product, cart, detail CTA, cross-store search)
// reads it from here, so a new ID is changed in this one place.
const ADSR_AFFILIATE_ID = 'plugazit';
const STORE_AFFILIATE_PROGRAMS = [
  { host: /(^|\.)adsrsounds\.com$/i, params: { a_aid: ADSR_AFFILIATE_ID }, override: true },
  { host: /(^|\.)pluginboutique\.com$/i, params: null },
  { host: /(^|\.)native-instruments\.com$/i, template: '' },
  { host: /(^|\.)waves\.com$/i, template: '' },
  { host: /(^|\.)uaudio\.com$/i, template: '' },
  { host: /(^|\.)plugin-alliance\.com$/i, template: '' },
  { host: /(^|\.)izotope\.com$/i, template: '' },
  { host: /(^|\.)soundtoys\.com$/i, template: '' },
  { host: /(^|\.)spitfireaudio\.com$/i, template: '' },
  { host: /(^|\.)heavyocity\.com$/i, template: '' }
];

function withAffiliateTag(rawUrl) {
  const url = String(rawUrl || '').trim();
  let u;
  try { u = new URL(url); } catch { return url; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return url;
  const prog = STORE_AFFILIATE_PROGRAMS.find(p => p.host.test(u.hostname));
  if (!prog) return url;
  if (prog.template && prog.template.includes('{url}')) return prog.template.replace('{url}', encodeURIComponent(url));
  if (prog.params) {
    let changed = false;
    for (const [k, v] of Object.entries(prog.params)) {
      // override: replace an ID already in the stored URL (older rows carry an older ID)
      if (v && (prog.override ? u.searchParams.get(k) !== v : !u.searchParams.has(k))) { u.searchParams.set(k, v); changed = true; }
    }
    return changed ? u.toString() : url;
  }
  return url;
}

const SAMPLE_PACK_AFFILIATE_IDS = {
  adsr: ADSR_AFFILIATE_ID,
  loopmasters: '',
  producerLoops: '',
  pluginBoutique: ''
};

function buildCrossStoreLinks(deal) {
  const keyword = extractCleanPluginSearchKeyword(deal);
  const encoded = encodeURIComponent(keyword);
  const isSample = deal?.cat === 'samples' || /\b(sample\s*pack|preset|presets|serum|vital|drum\s*kit|loops|cymatics|loopmasters|producer\s*loops)\b/i.test(`${deal?.title || ''} ${deal?.sub || ''} ${deal?.brand || ''}`);

  if (isSample) {
    const adsrQ = SAMPLE_PACK_AFFILIATE_IDS.adsr ? `&a_aid=${encodeURIComponent(SAMPLE_PACK_AFFILIATE_IDS.adsr)}` : '';
    const lmQ = SAMPLE_PACK_AFFILIATE_IDS.loopmasters ? `&ref=${encodeURIComponent(SAMPLE_PACK_AFFILIATE_IDS.loopmasters)}` : '';
    const plQ = SAMPLE_PACK_AFFILIATE_IDS.producerLoops ? `&aff=${encodeURIComponent(SAMPLE_PACK_AFFILIATE_IDS.producerLoops)}` : '';
    const pbQ = SAMPLE_PACK_AFFILIATE_IDS.pluginBoutique ? `&a_aid=${encodeURIComponent(SAMPLE_PACK_AFFILIATE_IDS.pluginBoutique)}` : '';
    return {
      keyword,
      stores: [
        { name: 'ADSR Sounds', url: `https://www.adsrsounds.com/?s=${encoded}${adsrQ}` },
        { name: 'Loopmasters', url: `https://www.loopmasters.com/search?utf8=%E2%9C%93&q=${encoded}${lmQ}` },
        { name: 'Producer Loops', url: `https://www.producerloops.com/search.html?q=${encoded}${plQ}` },
        { name: 'Plugin Boutique', url: `https://www.pluginboutique.com/search?qs=match&q=${encoded}${pbQ}` }
      ]
    };
  }

  return {
    keyword,
    stores: [
      { name: 'ADSR Sounds', url: `https://www.adsrsounds.com/?s=${encoded}${ADSR_AFFILIATE_ID ? `&a_aid=${encodeURIComponent(ADSR_AFFILIATE_ID)}` : ''}` },
      { name: 'Plugin Boutique', url: `https://www.pluginboutique.com/search?qs=match&q=${encoded}` },
      { name: 'Audio Plugin Deals', url: `https://audioplugindeals.com/?s=${encoded}&post_type=product` },
      { name: 'JRR Shop', url: `https://www.jrrshop.com/catalogsearch/result/?q=${encoded}` }
    ]
  };
}

// Category for a DB row: the shared taxonomy (deal-taxonomy.js) when it is loaded,
// otherwise the older keyword rules below. Returns { cat, sub, paidCat }.
function mapDbCategoryToFrontend(row, isFreeDeal) {
  if (row.cat && ['mixing', 'synth', 'fx', 'free', 'samples'].includes(row.cat) && row.sub && row.sub !== '전체') {
    return { cat: row.cat, sub: row.sub, paidCat: row.cat === 'free' ? '' : row.cat };
  }
  const tax = typeof window !== 'undefined' ? window.PlugAzitTaxonomy : null;
  if (tax && typeof tax.classifyDeal === 'function') {
    const r = tax.classifyDeal({
      title: row.title, brand: row.brand || row.distributor, category: row.category,
      url: row.source_url || row.affiliate_url || '', summary: row.tags || '', isFree: isFreeDeal
    });
    return { cat: r.cat, sub: r.sub, paidCat: r.paidCat, tag: r.tag || '' };
  }
  return { ...legacyMapDbCategoryToFrontend(row, isFreeDeal), paidCat: '', tag: '' };
}

function legacyMapDbCategoryToFrontend(row, isFreeDeal) {
  const raw = `${row.category || ''} ${row.sub || ''} ${row.title || ''}`.toLowerCase();

  if (isFreeDeal) {
    return {
      cat: 'free',
      sub: /\b(synth|synthesizer|kontakt|piano|pianist|guitar|guitarist|bassist|drum|drums|drummer|orchestral|sample|library|instrument|minimoog|speldosa|total\s*vi|vital|surge|dexed|helm|tyrelln6|bbc\s*symphony|labs)\b/.test(raw)
        ? 'Free Synths'
        : 'Free FX'
    };
  }

  if (row.cat && ['mixing', 'synth', 'fx', 'free', 'samples'].includes(row.cat) && row.sub && row.sub !== '전체') {
    return { cat: row.cat, sub: row.sub };
  }

  const isPluginTool = /\b(sequencer|synthesizer|synth\s*plugin|vst3?|au|aax|effect\s*plugin|compressor|equalizer|reverb|delay)\b/.test(raw) && !/\b(preset|presets|sample\s*pack|loop\s*pack|drum\s*kit)\b/.test(raw);
  const isSampleText = !isPluginTool && /\b(sample\s*pack|preset|presets|serum\s*preset|vital\s*preset|drum\s*kit|loop\s*pack|loops|wav\s*samples|cymatics|loopmasters|loopcloud|producer\s*loops|prime\s*loops|sample\s*magic|black\s*octopus|ghosthack|unison)\b/.test(raw);
  if (isSampleText && !isFreeDeal) {
    if (/\b(preset|presets|serum|vital)\b/.test(raw)) return { cat: 'samples', sub: 'Presets' };
    if (/\b(drum\s*kit|drum\s*kits|loop\s*pack|loops|one[-\s]?shots|808)\b/.test(raw)) return { cat: 'samples', sub: 'Drum Kits / Loops' };
    return { cat: 'samples', sub: 'Sample Packs' };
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

async function fetchOfficialProductImage(targetUrl, deal = null) {
  const cleanUrl = parseSafeHttpUrl(targetUrl);
  if (!cleanUrl) return '';
  const cacheKey = `${cleanUrl}::${deal?.title || ''}`;
  if (dealAutoImageCache.has(cacheKey)) return dealAutoImageCache.get(cacheKey);

  let resolvedUrl = '';
  if (supabaseClient) {
    try {
      const { data, error } = await supabaseClient.functions.invoke('fetch-og-image', {
        body: { url: cleanUrl, title: deal?.title || '', brand: deal?.brand || '' }
      });
      if (!error && data && isValidProductImageUrl(data.imageUrl, deal)) resolvedUrl = data.imageUrl.trim();
    } catch (e) {}
  }

  if (!resolvedUrl) {
    try {
      const res = await fetch(`https://api.microlink.io/?url=${encodeURIComponent(cleanUrl)}&meta=true`);
      if (res.ok) {
        const json = await res.json();
        const candidate = json?.data?.image?.url || '';
        if (isValidProductImageUrl(candidate, deal)) resolvedUrl = candidate.trim();
      }
    } catch (e) {}
  }

  dealAutoImageCache.set(cacheKey, resolvedUrl);
  return resolvedUrl;
}

async function hydrateMissingDealImages() {
  const targets = dealsData.filter(d => !isDealExpired(d) && !isValidProductImageUrl(d.imgUrl, d) && parseSafeHttpUrl(d.storeUrl));
  if (!targets.length) return;

  let anyUpdated = false;
  await Promise.all(targets.map(async (deal) => {
    const fetchedImg = await fetchOfficialProductImage(deal.storeUrl, deal);
    if (!fetchedImg) return;
    deal.imgUrl = fetchedImg;
    anyUpdated = true;
    if (deal.dbRowId && supabaseClient) {
      try { await supabaseClient.from('deals').update({ image_url: fetchedImg }).eq('id', deal.dbRowId); } catch (e) {}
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
  if (!parseSafeHttpUrl(storeUrl)) {
    if (statusEl) { statusEl.style.color = 'var(--sale-red)'; statusEl.textContent = 'URL'; }
    urlInput?.focus();
    return;
  }

  if (btn) { btn.disabled = true; btn.textContent = '...'; }
  try {
    const draftDeal = {
      brand: document.getElementById('dealBrand')?.value.trim() || '',
      title: document.getElementById('dealTitle')?.value.trim() || ''
    };
    const fetched = await fetchOfficialProductImage(storeUrl, draftDeal);
    if (fetched) {
      if (imgInput) imgInput.value = fetched;
      if (statusEl) { statusEl.style.color = '#38b778'; statusEl.textContent = 'OK'; }
    } else if (statusEl) {
      statusEl.style.color = 'var(--sale-red)';
      statusEl.textContent = 'N/A';
    }
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'UI'; }
  }
}

// A phone that just woke up, switched from Wi-Fi to LTE or sits on a weak signal often fails the first
// request. Try the deal list a few more times before giving up, and if it still could not load, load it
// again as soon as the connection is back or the visitor returns to the tab, instead of leaving it empty.
const DEALS_RETRY_DELAYS_MS = [1200, 3000, 6000];
let dealsReloadPending = false;

async function queryActiveDealsWithRetry() {
  let last = { data: null, error: new Error('not loaded') };
  for (let attempt = 0; attempt <= DEALS_RETRY_DELAYS_MS.length; attempt++) {
    if (attempt > 0) await new Promise(r => setTimeout(r, DEALS_RETRY_DELAYS_MS[attempt - 1]));
    try {
      last = await supabaseClient
        .from('deals')
        .select('*')
        .eq('is_active', true)
        .order('updated_at', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false });
    } catch (err) {
      last = { data: null, error: err };
    }
    if (!last.error && Array.isArray(last.data)) return last;
  }
  return last;
}

function scheduleDealsReloadWhenBack() {
  if (dealsReloadPending) return;
  dealsReloadPending = true;
  const retry = () => {
    if (!dealsReloadPending) return;
    if (navigator.onLine === false || document.visibilityState !== 'visible') return;
    dealsReloadPending = false;
    window.removeEventListener('online', retry);
    document.removeEventListener('visibilitychange', retry);
    fetchDealsFromSupabase();
  };
  window.addEventListener('online', retry);
  document.addEventListener('visibilitychange', retry);
}

async function fetchDealsFromSupabase() {
  dealsData.length = 0;
  if (!supabaseClient) { renderDeals(); return; }
  const nowMs = Date.now();

  try {
    const { data, error } = await queryActiveDealsWithRetry();
    if (error || !Array.isArray(data)) scheduleDealsReloadWhenBack();

    if (!error && Array.isArray(data)) {
      data.forEach(row => {
        if (row.is_active === false) return;
        const rawTitle = String(row.title || '').trim();
        if (!rawTitle || /^by:\s*/i.test(rawTitle)) return;

        const resolvedUrl = String(row.affiliate_url || row.source_url || row.store_url || '').trim();
        if (!resolvedUrl || !parseSafeHttpUrl(resolvedUrl) || isExcludedBrokenStoreUrl(resolvedUrl)) return;
        try {
          const uObj = new URL(resolvedUrl);
          const cleanPath = (uObj.pathname || '/').replace(/\/+$/, '');
          if (!cleanPath || cleanPath === '/' || /\/(tutorial|tutorials|blog|news|article|articles|category|categories|tag|tags|free-downloads|free-download-vault|free_sample_packs)/i.test(cleanPath)) return;
        } catch (e) { return; }
        if (/\b(tutorial|power\s+tips?|how\s+to|top\s+\d+|\d+\s+essential|stuck\s+in\s+a|arrangement|complete\s+overview)\b/i.test(rawTitle)) return;

        const baseOrig = Number(row.original_price) || 0;
        const baseDiscRaw = row.sale_price !== null && row.sale_price !== undefined
          ? Number(row.sale_price)
          : Number(row.discount_price);
        const baseDisc = Number.isFinite(baseDiscRaw) && baseDiscRaw >= 0 ? Math.round(baseDiscRaw * 100) / 100 : 0;
        // Show the price the visitor sees on the store page (e.g. Plugin Boutique adds VAT for Korea).
        const vatRate = getStoreDisplayedVatRate(resolvedUrl);
        const rawOrig = applyDisplayedVat(baseOrig, vatRate);
        const disc = applyDisplayedVat(baseDisc, vatRate);
        const orig = rawOrig > disc ? Math.round(rawOrig * 100) / 100 : disc;
        const priceHistoryInput = vatRate && Array.isArray(row.price_history)
          ? row.price_history.map(p => (p && Number.isFinite(Number(p.price)) ? { ...p, price: applyDisplayedVat(p.price, vatRate) } : p))
          : row.price_history;

        const paidInTextMatches = [...rawTitle.matchAll(/(?:[$€£])\s*(\d+(?:\.\d{1,2})?)/g)];
        const hasPositivePaidPrice = paidInTextMatches.some(m => parseFloat(m[1]) > 0);
        const isFreeDeal = (Boolean(row.is_free) || disc === 0) && !(hasPositivePaidPrice && disc > 0);

        const expRaw = row.end_date || row.expires_at || null;
        let computedDaysLeft = isFreeDeal ? 99 : (Number(row.days_left) || 14);
        // Free items with an end date are limited-time giveaways: count them down and drop them once over.
        if (expRaw) {
          const expMs = new Date(expRaw).getTime();
          if (!Number.isNaN(expMs)) {
            if (expMs <= nowMs) return;
            computedDaysLeft = Math.max(1, Math.ceil((expMs - nowMs) / (1000 * 60 * 60 * 24)));
          }
        }
        if (!isFreeDeal && computedDaysLeft <= 0) return;

        const dbDealId = `db_${row.id}`;
        if (sessionDeletedDeals.has(dbDealId) || dealsData.some(d => String(d.id) === dbDealId)) return;

        const dbRate = Number(row.discount_rate);
        const rateNum = isFreeDeal
          ? 100
          : (Number.isFinite(dbRate) && dbRate > 0
              ? Math.round(dbRate)
              : computeDisplayDiscountRate(orig, disc));
        const rateStr = isFreeDeal ? "100% FREE" : (rateNum > 0 ? `${rateNum}% OFF` : "DEAL");

        const { cat, sub, paidCat, tag: filmTag } = mapDbCategoryToFrontend(row, isFreeDeal);
        const resolvedBrand = resolveManufacturerBrand(row.brand || row.distributor, rawTitle);
        const ytInput = String(row.youtube_id || row.youtube_url || "").trim();
        const defaults = buildDefaultSeasonalityAndHistory(orig, isFreeDeal ? 0 : disc, rateNum);
        // "&amp;" left in Shopify image URLs and http:// images (mixed content) are normalized first.
        const rawImg = String(row.image_url || row.img_url || "").trim().replace(/&amp;/gi, "&").replace(/^http:\/\//i, "https://");
        const normalizedHistory = normalizePriceHistoryPoints(
          priceHistoryInput,
          orig,
          isFreeDeal ? 0 : disc,
          row.created_at
        );
        const validSeasonality = Array.isArray(row.seasonality) && row.seasonality.length > 0
          ? row.seasonality
          : null;

        dealsData.push({
          id: dbDealId,
          dbRowId: row.id,
          brand: resolvedBrand,
          title: rawTitle,
          cat,
          sub,
          filmTag: filmTag || '',
          paidCat: paidCat || '',
          dbCategory: row.category || '',
          freeType: isFreeDeal ? (expRaw ? 'limited' : 'permanent') : '',
          desc: "",
          original: orig,
          discountPrice: isFreeDeal ? 0 : disc,
          // pre-tax store prices as stored in the DB (used by the admin edit form)
          baseOriginal: baseOrig > baseDisc ? Math.round(baseOrig * 100) / 100 : baseDisc,
          baseDiscountPrice: isFreeDeal ? 0 : baseDisc,
          displayedVatRate: vatRate,
          isFree: isFreeDeal,
          discountRateNum: rateNum,
          discountRate: rateStr,
          storeUrl: withAffiliateTag(resolvedUrl),
          storeCurrency: (window.PlugAzitTaxonomy && typeof window.PlugAzitTaxonomy.storeCurrencyOf === 'function')
            ? window.PlugAzitTaxonomy.storeCurrencyOf(resolvedUrl) : '',
          daysLeft: computedDaysLeft,
          created: row.created_at || '',
          storeDDay: expRaw ? computeStoreDDay(expRaw, nowMs) : null,
          expiresAt: expRaw,
          isActive: row.is_active !== false,
          imgUrl: isValidProductImageUrl(rawImg) ? rawImg : "",
          backupImgUrl: "",
          ytQuery: ytInput || `${resolvedBrand} ${rawTitle}`.trim(),
          bestSeasonLabel: isFreeDeal ? t('periodPerpetual') : defaults.bestSeasonLabel,
          seasonality: validSeasonality,
          priceHistory: normalizedHistory
        });
      });
    }
    updateSavedDealCountBadge();
    updateCartCountBadge();
    renderDeals();
    hydrateMissingDealImages();
  } catch (err) {
    console.error(err);
    renderDeals();
  }
}

// ---------------------------------------------------------------------------
// Catalog browsing: floor > aisle > shelf (deal-taxonomy.js CATALOG_TREE), or by brand.
// currentMainCat is 'all', 'saved' or a floor id; FREE is the "free only" filter, not a floor.
// ---------------------------------------------------------------------------
let currentMainCat = 'all';
let currentAisle = '';
let currentShelf = '';
let currentBrowseMode = 'category'; // 'category' | 'brand'
let currentBrand = '';
let freeOnly = false;
let brandListExpanded = false;
// Brand view stays short: the brands with the most deals, then 더보기 for the rest (A to Z).
const BRAND_CHIPS_COLLAPSED = 8;
// Brand logos: each brand's own logo from its official website (sources in images/brands/SOURCES.md),
// redrawn as a single-colour mark so the bar reads as one calm row. [file, width / height, 1 = mark has no name in it]
const BRAND_LOGOS = {
  "8Dio": ["8dio", 6.31],
  "AIR Music Technology": ["air-music-technology", 3.73],
  "Acustica Audio": ["acustica-audio", 4.0],
  "Ample Sound": ["ample-sound", 3.34],
  "Arturia": ["arturia", 1.0, 1],
  "BFD": ["bfd", 3.31],
  "Bettermaker": ["bettermaker", 4.66],
  "Brainworx": ["brainworx", 5.47],
  "Celemony": ["celemony", 6.03],
  "Decent Samples": ["decent-samples", 5.66],
  "Excite Audio": ["excite-audio", 2.83],
  "Heavyocity": ["heavyocity", 4.39],
  "IK Multimedia": ["ik-multimedia", 3.59],
  "Impact Soundworks": ["impact-soundworks", 2.95],
  "Kilohearts": ["kilohearts", 2.19],
  "Knif Audio": ["knif-audio", 3.5],
  "Lindell Audio": ["lindell-audio", 4.56],
  "MT Power Drum Kit": ["mt-power-drum-kit", 7.08],
  "Maor Appelbaum Mastering & Hendyamps": ["maor-appelbaum-mastering-hendyamps", 6.81],
  "MeldaProduction": ["meldaproduction", 4.88],
  "Native Instruments": ["native-instruments", 8.98],
  "Neural Amp Modeler": ["neural-amp-modeler", 3.67],
  "Orchestral Tools": ["orchestral-tools", 5.44],
  "Output": ["output", 6.53],
  "Polyverse Music": ["polyverse-music", 5.34],
  "ProjectSAM": ["projectsam", 7.95],
  "Softube": ["softube", 3.3],
  "Solid State Logic": ["solid-state-logic", 4.8],
  "Soniccouture": ["soniccouture", 7.36],
  "Sonuscore": ["sonuscore", 3.08],
  "Soundiron": ["soundiron", 6.02],
  "Soundtoys": ["soundtoys", 4.97],
  "Spitfire Audio": ["spitfire-audio", 13.06],
  "Steven Slate Drums": ["steven-slate-drums", 6.09],
  "Strezov Sampling": ["strezov-sampling", 8.73],
  "Surge Synth Team": ["surge-synth-team", 6.53],
  "TAL Software": ["tal-software", 4.03],
  "TONE3000": ["tone3000", 6.62],
  "TheWaveWarden": ["thewavewarden", 0.84, 1],
  "Tokyo Dawn Labs": ["tokyo-dawn-labs", 1.58, 1],
  "Toontrack": ["toontrack", 5.78],
  "UJAM": ["ujam", 2.06],
  "Universal Audio": ["universal-audio", 1.36, 1],
  "Valhalla DSP": ["valhalla-dsp", 8.55],
  "Vengeance Sound": ["vengeance-sound", 1.08, 1],
  "Voxengo": ["voxengo", 4.31],
  "W. A. Production": ["w-a-production", 1.33],
  "XLN Audio": ["xln-audio", 4.31],
  "Youlean": ["youlean", 1.0, 1],
  "iZotope": ["izotope", 2.66],
  "u-he": ["u-he", 2.19],
};
// Optical sizing: wide wordmarks get shorter, compact marks taller, so every logo carries the same visual weight.
function brandLogoSize(ratio) {
  let h = Math.max(10, Math.min(22, Math.sqrt(1050 / ratio)));
  let w = h * ratio;
  if (w > 116) { w = 116; h = w / ratio; }
  return [Math.round(w), Math.round(h * 10) / 10];
}
function brandLabelHtml(brand) {
  const logo = BRAND_LOGOS[brand];
  if (!logo) return `<span class="brand-chip-name">${escapeHtml(brand)}</span>`;
  const [w, h] = brandLogoSize(logo[1]);
  const img = `<img class="brand-mark" src="/images/brands/${logo[0]}.png" alt="" width="${w}" height="${h}" style="--w:${w}px;--h:${h}px" loading="lazy" decoding="async">`;
  return img + (logo[2] ? `<span class="brand-chip-name">${escapeHtml(brand)}</span>` : '');
}
const FEATURED_MAX = 4;

function catalogTree() {
  const tax = typeof window !== 'undefined' ? window.PlugAzitTaxonomy : null;
  return (tax && Array.isArray(tax.CATALOG_TREE)) ? tax.CATALOG_TREE : [];
}

function treeLabel(nodeItem) {
  if (!nodeItem || !nodeItem.label) return '';
  return nodeItem.label[currentLocale] || nodeItem.label.en || nodeItem.label.ko || nodeItem.id;
}

function findTreeNode(floorId, aisleId, shelfId) {
  const floor = catalogTree().find(f => f.id === floorId);
  if (!floor || !aisleId) return floor || null;
  const aisle = floor.children.find(a => a.id === aisleId);
  if (!aisle || !shelfId) return aisle || null;
  return aisle.children.find(s => s.id === shelfId) || null;
}

// Where a deal sits in the tree; worked out once per deal.
function getDealPlace(deal) {
  if (!deal) return { floor: '', aisle: '', shelf: '' };
  // cached per title/brand/category, so an admin edit of those moves the deal
  const cacheKey = `${deal.title}|${deal.brand}|${deal.paidCat || deal.cat}|${isFreeDealItem(deal) ? 1 : 0}`;
  if (deal.place && deal.place.floor && deal.placeKey === cacheKey) return deal.place;
  const tax = window.PlugAzitTaxonomy;
  let place = { floor: '', aisle: '', shelf: '' };
  if (tax && typeof tax.placeDeal === 'function') {
    const dbCat = deal.dbCategory || (tax.DB_CATEGORIES && tax.DB_CATEGORIES[deal.paidCat || deal.cat]) || '';
    place = tax.placeDeal({ title: deal.title, brand: deal.brand, category: dbCat, url: deal.storeUrl || '', isFree: isFreeDealItem(deal) });
  }
  deal.place = place;
  deal.placeKey = cacheKey;
  return place;
}

function getDealPlaceLabels(deal) {
  const p = getDealPlace(deal);
  const floor = findTreeNode(p.floor);
  const out = floor ? [treeLabel(floor)] : [];
  const aisle = p.aisle ? findTreeNode(p.floor, p.aisle) : null;
  if (aisle) out.push(treeLabel(aisle));
  const shelf = p.shelf ? findTreeNode(p.floor, p.aisle, p.shelf) : null;
  if (shelf) out.push(treeLabel(shelf));
  return out;
}

// Deals a visitor can see at all (not expired, not removed, not from a dropped store).
function getListableDeals() {
  return dealsData.filter(d => !isDealExpired(d) && !sessionDeletedDeals.has(String(d.id)) && !isExcludedBrokenStoreUrl(d.storeUrl));
}

// Paid and free deals are listed apart: the main list shows paid deals only, and free ones are on the
// FREE page (the FREE chip, in category and brand view alike). Saved deals and search results show both,
// so a saved freebie or a search such as "무료 피아노" still finds them.
function passesPriceSide(d, opts = {}) {
  if (freeOnly) return isFreeDealItem(d);
  if (currentMainCat === 'saved' || opts.searching) return true;
  return !isFreeDealItem(d);
}

// The pool the chips count: the paid/free side and the chosen brand apply, the tree position does not.
function getChipPool() {
  let pool = getListableDeals();
  if (currentMainCat === 'saved') {
    const saved = getSavedDealIds();
    pool = pool.filter(d => saved.includes(String(d.id)));
  }
  pool = pool.filter(d => passesPriceSide(d));
  if (currentBrowseMode === 'brand' && currentBrand) pool = pool.filter(d => d.brand === currentBrand);
  return pool;
}

function countBy(list, keyOf) {
  const m = new Map();
  list.forEach(d => { const k = keyOf(d); if (k) m.set(k, (m.get(k) || 0) + 1); });
  return m;
}

// Item counts are shown on brand chips only; category chips stay plain (owner review 2026-12-21).
function chipCountHtml(n) {
  return `<span class="chip-count">${escapeHtml(String(n))}</span>`;
}

function setBrowseMode(mode) {
  currentBrowseMode = mode === 'brand' ? 'brand' : 'category';
  currentBrand = '';
  currentAisle = '';
  currentShelf = '';
  if (currentMainCat !== 'saved') currentMainCat = 'all';
  logSiteEvent('category_view', { category: `mode:${currentBrowseMode}` });
  renderDeals();
  softEnterDeals();
}

function setMainCategory(cat, el) {
  if (cat === 'free') {
    // The FREE chip: every free item, each on its own shelf. In brand view it is an on/off switch for the
    // chosen brand's freebies (that view has no "all" chip to go back with), and the brand stays chosen.
    freeOnly = currentBrowseMode === 'brand' ? !freeOnly : true;
    currentMainCat = 'all';
  } else {
    if (cat === 'all') freeOnly = false;
    currentMainCat = cat;
  }
  currentAisle = '';
  currentShelf = '';
  logSiteEvent('category_view', { category: cat });
  renderDeals();
  softEnterDeals();
}

function setAisle(aisle) {
  currentAisle = aisle || '';
  currentShelf = '';
  if (currentAisle) logSiteEvent('category_view', { category: `${currentMainCat}/${currentAisle}` });
  renderDeals();
  softEnterDeals();
}

function setShelf(shelf) {
  currentShelf = shelf || '';
  if (currentShelf) logSiteEvent('category_view', { category: `${currentMainCat}/${currentAisle}/${currentShelf}` });
  renderDeals();
  softEnterDeals();
}

// Brand view: a brand, then optionally one "floor › aisle" of it.
function setBrand(brand) {
  currentBrand = brand || '';
  currentMainCat = currentMainCat === 'saved' ? 'saved' : 'all';
  currentAisle = '';
  currentShelf = '';
  if (currentBrand) logSiteEvent('category_view', { category: `brand:${currentBrand}` });
  renderDeals();
  softEnterDeals();
}

function setBrandAisle(floor, aisle) {
  currentMainCat = floor || 'all';
  currentAisle = aisle || '';
  currentShelf = '';
  renderDeals();
  softEnterDeals();
}

function toggleBrandList() {
  brandListExpanded = !brandListExpanded;
  renderCategoryBars();
}

function renderCategoryBars() {
  const isBrandMode = currentBrowseMode === 'brand';
  const tree = catalogTree();
  const pool = getChipPool();
  const mainBar = document.getElementById('mainCatBar');
  const brandBar = document.getElementById('brandBar');
  const aisleBar = document.getElementById('subCatBar');
  const shelfBar = document.getElementById('shelfCatBar');

  document.getElementById('btnBrowseCategory')?.classList.toggle('active', !isBrandMode);
  document.getElementById('btnBrowseBrand')?.classList.toggle('active', isBrandMode);

  // Floors (category mode) or brands (brand mode)
  const floorSlot = document.getElementById('floorChipSlot');
  if (floorSlot) {
    const floorCounts = countBy(pool, d => getDealPlace(d).floor);
    floorSlot.innerHTML = isBrandMode ? '' : tree.filter(f => floorCounts.get(f.id) || f.id === currentMainCat).map(f =>
      `<button type="button" class="cat-chip ${currentMainCat === f.id ? 'active' : ''}" onclick="setMainCategory(${jsArg(f.id)}, this)">${escapeHtml(treeLabel(f))}</button>`
    ).join('');
  }
  const allBtn = document.getElementById('btnMainCatAll');
  if (allBtn) allBtn.classList.toggle('active', currentMainCat === 'all' && !freeOnly);
  const freeChip = document.getElementById('btnMainCatFree');
  // lit whenever free items are listed, also inside a category of the FREE page
  if (freeChip) {
    freeChip.classList.toggle('active', freeOnly);
    freeChip.setAttribute('aria-pressed', freeOnly ? 'true' : 'false');
  }
  document.getElementById('btnMainCatSaved')?.classList.toggle('active', currentMainCat === 'saved');
  if (mainBar) {
    mainBar.querySelectorAll('#btnMainCatAll').forEach(b => { b.hidden = isBrandMode; });
  }

  if (brandBar) {
    brandBar.hidden = !isBrandMode;
    if (isBrandMode) {
      const brandPool = getListableDeals().filter(d => passesPriceSide(d) && (currentMainCat !== 'saved' || getSavedDealIds().includes(String(d.id))));
      const brands = Array.from(countBy(brandPool, d => d.brand)).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
      const top = brands.slice(0, BRAND_CHIPS_COLLAPSED);
      // a chosen brand outside the top stays visible as a chip while the list is folded
      if (!brandListExpanded && currentBrand && !top.some(([b]) => b === currentBrand)) {
        const chosen = brands.find(([b]) => b === currentBrand);
        if (chosen) top.push(chosen);
      }
      const chip = (b) => `<button type="button" class="cat-chip brand-chip ${b === currentBrand ? 'active' : ''}" onclick="setBrand(${jsArg(b)})" title="${escapeHtml(b)}" aria-label="${escapeHtml(b)}">${brandLabelHtml(b)}</button>`;
      // unfolded: every other brand as a plain A to Z text list, not another wall of boxes
      const rest = brandListExpanded
        ? brands.filter(([b]) => !top.some(([x]) => x === b)).sort((x, y) => x[0].localeCompare(y[0], 'en', { sensitivity: 'base' }))
        : [];
      brandBar.innerHTML = `<button type="button" class="cat-chip ${!currentBrand ? 'active' : ''}" onclick="setBrand('')">${escapeHtml(t('allBrands'))}</button>`
        + top.map(([b]) => chip(b)).join('')
        + (rest.length ? `<div class="brand-index">${rest.map(([b]) => `<button type="button" class="brand-index-item ${b === currentBrand ? 'active' : ''}" onclick="setBrand(${jsArg(b)})" title="${escapeHtml(b)}" aria-label="${escapeHtml(b)}">${brandLabelHtml(b)}</button>`).join('')}</div>` : '')
        + (brands.length > BRAND_CHIPS_COLLAPSED ? `<button type="button" class="sub-chip brand-more-btn" onclick="toggleBrandList()">${escapeHtml(brandListExpanded ? t('fewerBrands') : t('moreBrands'))}</button>` : '');
    }
  }

  // Aisles: of the chosen floor, or "floor › aisle" of the chosen brand
  if (aisleBar) {
    let html = '';
    if (isBrandMode) {
      if (currentBrand) {
        const counts = countBy(pool, d => { const p = getDealPlace(d); return `${p.floor}/${p.aisle}`; });
        const paths = [];
        tree.forEach(f => {
          if (!f.children.length) { if (counts.get(`${f.id}/`)) paths.push([f, null, counts.get(`${f.id}/`)]); return; }
          f.children.forEach(a => { const n = counts.get(`${f.id}/${a.id}`); if (n) paths.push([f, a, n]); });
        });
        if (paths.length > 1) {
          html = `<button type="button" class="sub-chip ${currentMainCat === 'all' || currentMainCat === 'saved' ? 'active' : ''}" onclick="setBrandAisle('all', '')">${escapeHtml(t('catAll'))}</button>`
            + paths.map(([f, a, n]) => {
              const active = currentMainCat === f.id && currentAisle === (a ? a.id : '');
              const label = a ? treeLabel(a) : treeLabel(f);
              return `<button type="button" class="sub-chip ${active ? 'active' : ''}" onclick="setBrandAisle(${jsArg(f.id)}, ${jsArg(a ? a.id : '')})">${escapeHtml(label)}</button>`;
            }).join('');
        }
      }
    } else {
      const floor = tree.find(f => f.id === currentMainCat);
      if (floor && floor.children.length) {
        const inFloor = pool.filter(d => getDealPlace(d).floor === floor.id);
        const counts = countBy(inFloor, d => getDealPlace(d).aisle);
        html = `<button type="button" class="sub-chip ${!currentAisle ? 'active' : ''}" onclick="setAisle('')">${escapeHtml(t('catAll'))}</button>`
          + floor.children.filter(a => counts.get(a.id) || a.id === currentAisle).map(a =>
            `<button type="button" class="sub-chip ${currentAisle === a.id ? 'active' : ''}" onclick="setAisle(${jsArg(a.id)})">${escapeHtml(treeLabel(a))}</button>`
          ).join('');
      }
    }
    aisleBar.innerHTML = html;
  }

  // Shelves of the chosen aisle (category mode only)
  if (shelfBar) {
    let html = '';
    const aisle = !isBrandMode && currentAisle ? findTreeNode(currentMainCat, currentAisle) : null;
    if (aisle && aisle.children.length) {
      const inAisle = pool.filter(d => { const p = getDealPlace(d); return p.floor === currentMainCat && p.aisle === currentAisle; });
      const counts = countBy(inAisle, d => getDealPlace(d).shelf);
      const shelves = aisle.children.filter(s => counts.get(s.id) || s.id === currentShelf);
      if (shelves.length > 1 || currentShelf) {
        html = `<button type="button" class="shelf-chip ${!currentShelf ? 'active' : ''}" onclick="setShelf('')">${escapeHtml(t('catAll'))}</button>`
          + shelves.map(s => `<button type="button" class="shelf-chip ${currentShelf === s.id ? 'active' : ''}" onclick="setShelf(${jsArg(s.id)})">${escapeHtml(treeLabel(s))}</button>`).join('');
      }
    }
    shelfBar.innerHTML = html;
  }
}

// Tree order of a deal (floor, aisle, shelf as listed in CATALOG_TREE), for grouping a brand's items.
function getDealTreeOrder(deal) {
  const p = getDealPlace(deal);
  const tree = catalogTree();
  const fi = tree.findIndex(f => f.id === p.floor);
  const floor = tree[fi];
  const ai = floor ? floor.children.findIndex(a => a.id === p.aisle) : -1;
  const aisle = floor && ai >= 0 ? floor.children[ai] : null;
  const si = aisle ? aisle.children.findIndex(s => s.id === p.shelf) : -1;
  return (fi + 1) * 10000 + (ai + 1) * 100 + (si + 1);
}

// 대표 제품 (flagships): the products a corner is known for, listed in deal-featured.js. Inside a
// category, with the recommended sort, those on sale come first, marked "대표"; nothing else changes.
// (Replaced the separate featured row on 2026-12-21: its pick rule was unclear and it scrolled sideways on phones.)
function getFlagshipNames() {
  const feat = window.PlugAzitFeatured;
  if (!feat || typeof feat.featuredNamesFor !== 'function') return [];
  if (currentBrowseMode !== 'category' || currentMainCat === 'all' || currentMainCat === 'saved') return [];
  return feat.featuredNamesFor([currentMainCat, currentAisle, currentShelf].filter(Boolean).join('/'));
}

function flagshipRank(names, deal) {
  const feat = window.PlugAzitFeatured;
  return (names.length && feat && typeof feat.featuredRank === 'function') ? feat.featuredRank(names, deal.title, deal.brand) : -1;
}

function onDealFilterChange() { renderDeals(); }

// Card thumbnails: Shopify-hosted product images (about half the deals) are served at full size, up to
// 1.3MB each. Shopify's image CDN resizes on request, so cards ask for 640px wide (still sharp on 2x screens).
// Only cards use this; the detail popup keeps the original image.
const CARD_IMAGE_WIDTH = 640;
function cardImageUrl(rawUrl) {
  const url = String(rawUrl || '').trim();
  try {
    const u = new URL(url);
    const isShopify = u.hostname === 'cdn.shopify.com' || u.pathname.startsWith('/cdn/shop/');
    if (!isShopify || u.searchParams.has('width')) return url;
    u.searchParams.set('width', String(CARD_IMAGE_WIDTH));
    return u.toString();
  } catch (e) {
    return url;
  }
}

function verifyImageNotDummy(imgEl, dealId) {
  // Tiny images are icons, flags or tracking pixels, not product shots (a language flag is 135x70).
  const w = imgEl.naturalWidth, h = imgEl.naturalHeight;
  if (w > 0 && (w <= 160 || h <= 60)) handleImgError(imgEl, dealId);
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

const DEALS_PAGE_SIZE = 24;
let currentDealPage = 1;
let lastDealFilterSignature = '';

// Anything that changes which deals are listed, or how they are ordered, starts again at page 1.
// Currency and language are left out on purpose: switching them only re-labels prices and text
// (price sorts compare the stored USD amounts), so the visitor stays on the page they were reading.
function getDealFilterSignature() {
  return JSON.stringify([
    currentBrowseMode, currentBrand, currentMainCat, currentAisle, currentShelf, freeOnly,
    (document.getElementById('dealSearchKeyword')?.value || '').trim().toLowerCase(),
    document.getElementById('dealSortOption')?.value || 'recommended'
  ]);
}

function paginateDeals(total, page) {
  const pager = typeof window !== 'undefined' ? window.PlugAzitPagination : null;
  if (pager) return pager.paginate(total, page, DEALS_PAGE_SIZE);
  return { page: 1, totalPages: 1, start: 0, end: total, pageSize: total, total };
}

let lastDealsPagination = null;
let dealsPaginationResizeTimer = null;
// Screen width decides how many page numbers fit: lay the row out again after a resize/rotation.
if (typeof window !== 'undefined') {
  window.addEventListener('resize', () => {
    clearTimeout(dealsPaginationResizeTimer);
    dealsPaginationResizeTimer = setTimeout(() => { if (lastDealsPagination) renderDealsPagination(lastDealsPagination); }, 150);
  }, { passive: true });
}

function renderDealsPagination(pg) {
  const nav = document.getElementById('dealsPagination');
  if (!nav) return;
  lastDealsPagination = pg;
  if (!pg || pg.totalPages <= 1) {
    nav.innerHTML = '';
    nav.hidden = true;
    return;
  }
  nav.hidden = false;
  nav.setAttribute('aria-label', t('pageNavLabel'));
  const pager = window.PlugAzitPagination;
  const isNarrow = typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 768px)').matches;
  const isTiny = typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 380px)').matches;
  // Fit the row to the screen: every page number when there is room (9 pages fit on a phone
  // without the arrows), otherwise the shortened list.
  const remPx = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const layout = pager && typeof pager.choosePageLayout === 'function'
    ? pager.choosePageLayout(pg.totalPages, nav.clientWidth || (nav.parentElement && nav.parentElement.clientWidth) || 0,
        (isTiny ? 2.05 : isNarrow ? 2.4 : 2.75) * remPx, { allowHideArrows: isNarrow, maxSiblings: 1 })
    : { siblings: isNarrow ? 0 : 1, arrows: true };
  const pages = pager ? pager.buildPageList(pg.page, pg.totalPages, layout.siblings) : [pg.page];
  const status = t('pageStatus')
    .replace('{start}', String(pg.start + 1))
    .replace('{end}', String(pg.end))
    .replace('{total}', String(pg.total));
  const btn = (label, target, opts = {}) => `<button type="button" class="page-btn${opts.active ? ' active' : ''}${opts.nav ? ' page-nav' : ''}"${opts.disabled ? ' disabled' : ''}${opts.active ? ' aria-current="page"' : ''}${opts.aria ? ` aria-label="${escapeHtml(opts.aria)}"` : ''} onclick="goToDealPage(${jsArg(target)})">${escapeHtml(label)}</button>`;
  nav.innerHTML = `
    <div class="page-btns">
      ${layout.arrows ? btn('‹', pg.page - 1, { nav: true, disabled: pg.page <= 1, aria: t('pagePrev') }) : ''}
      ${pages.map(p => (p === '…' ? '<span class="page-gap" aria-hidden="true">…</span>' : btn(String(p), p, { active: p === pg.page }))).join('')}
      ${layout.arrows ? btn('›', pg.page + 1, { nav: true, disabled: pg.page >= pg.totalPages, aria: t('pageNext') }) : ''}
    </div>
    <div class="page-status">${escapeHtml(status)}</div>`;
}

function goToDealPage(page) {
  const next = Number(page);
  if (!Number.isFinite(next)) return;
  currentDealPage = next;
  renderDeals();
  softEnterDeals();
  const anchor = document.querySelector('#dealsView .filter-control-bar') || document.getElementById('dealsContainer');
  if (anchor && typeof anchor.scrollIntoView === 'function') {
    anchor.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function renderDeals() {
  const container = document.getElementById('dealsContainer');
  if (!container) return;
  renderCategoryBars();
  const searchKeyword = (document.getElementById('dealSearchKeyword')?.value || '').trim().toLowerCase();
  const sortOption = document.getElementById('dealSortOption')?.value || 'recommended';
  const savedDealIds = getSavedDealIds();
  const cartDealIds = getCartDealIds();

  const isBrandMode = currentBrowseMode === 'brand';
  let filtered = getListableDeals();
  if (currentMainCat === 'saved') filtered = filtered.filter(d => savedDealIds.includes(String(d.id)));
  filtered = filtered.filter(d => passesPriceSide(d, { searching: searchKeyword !== '' }));
  if (isBrandMode && currentBrand) filtered = filtered.filter(d => d.brand === currentBrand);
  if (currentMainCat !== 'all' && currentMainCat !== 'saved') filtered = filtered.filter(d => getDealPlace(d).floor === currentMainCat);
  if (currentAisle) filtered = filtered.filter(d => getDealPlace(d).aisle === currentAisle);
  if (currentShelf) filtered = filtered.filter(d => getDealPlace(d).shelf === currentShelf);
  // Korean queries also find English names by meaning and sound ("세럼", "스핏파이어", "무료 피아노"), with a wide
  // net sorted closest first; see deal-search.js. The recommended order then keeps that ranking.
  const dealSearch = window.PlugAzitSearch;
  const rankedSearch = !!(searchKeyword && dealSearch && dealSearch.hasHangul(searchKeyword));
  if (searchKeyword !== '') {
    const searchFields = d => ({ brand: d.brand, title: d.title, extra: [d.sub, d.filmTag || '', getDealPlaceLabels(d).join(' ')].join(' ') });
    filtered = dealSearch
      ? dealSearch.filterList(filtered, searchKeyword, searchFields)
      : filtered.filter(d => d.brand.toLowerCase().includes(searchKeyword) || d.title.toLowerCase().includes(searchKeyword) || d.sub.toLowerCase().includes(searchKeyword) || String(d.filmTag || '').toLowerCase().includes(searchKeyword)
        || getDealPlaceLabels(d).join(' ').toLowerCase().includes(searchKeyword));
  }

  filtered.sort((a, b) => {
    const priceA = isFreeDealItem(a) ? 0 : a.discountPrice;
    const priceB = isFreeDealItem(b) ? 0 : b.discountPrice;
    if (sortOption === 'priceLow') return priceA - priceB;
    if (sortOption === 'priceHigh') return priceB - priceA;
    // Biggest discount: paid deals first, so freebies (which have their own page and the "free only" switch)
    // do not fill the first pages. Free items follow at the end, in the same discount order among themselves.
    if (sortOption === 'discountHigh') {
      return (Number(isFreeDealItem(a)) - Number(isFreeDealItem(b))) || (b.discountRateNum - a.discountRateNum);
    }
    if (sortOption === 'endingSoon') return (Number(a.daysLeft) || 999) - (Number(b.daysLeft) || 999);
    return 0;
  });
  // Recommended: brands take turns (newest first within a brand, one per product line before a second),
  // and the brand order changes daily, so one maker's many items do not fill the first pages.
  if (sortOption === 'recommended' && !rankedSearch && window.PlugAzitOrder && typeof window.PlugAzitOrder.diversifyOrder === 'function') {
    filtered = window.PlugAzitOrder.diversifyOrder(filtered, {
      seed: window.PlugAzitOrder.dailySeed(new Date()),
      scoreOf: d => Number(d.discountRateNum) || 0
    });
  }

  // Member genres (genre-profile.js): with no search, deals that fit the genres
  // the member makes come first, the well-known ones of those genres leading. Nothing is hidden. Not on a
  // brand's page (tree order) or the saved list. A category's own flagships below still lead their corner.
  // Every sort uses them (owner, 2026-12-27): recommended puts the best fits first; price, discount and
  // ending-soon list the deals that fit first, each part in the chosen order.
  const genreOrderOn = searchKeyword === '' && !isBrandMode && currentMainCat !== 'saved';
  let genrePickIds = new Set();
  if (genreOrderOn && currentUserGenres.length && genreApi()) {
    const res = genreApi().orderByGenres(filtered, currentUserGenres, getDealPlace, { keepOrder: sortOption !== 'recommended' });
    filtered = res.list;
    genrePickIds = new Set(res.majorIds);
  }
  renderGenreRecoHint(genreOrderOn);

  // A brand's own page lists its products in tree order (floor, aisle, shelf), best-first within a shelf,
  // under one heading per floor.
  const groupByShelf = isBrandMode && !!currentBrand && sortOption === 'recommended' && !rankedSearch;
  if (groupByShelf) {
    const pos = new Map(filtered.map((d, i) => [d, i]));
    filtered.sort((a, b) => getDealTreeOrder(a) - getDealTreeOrder(b) || pos.get(a) - pos.get(b));
  }

  const flagshipNames = (sortOption === 'recommended' && searchKeyword === '') ? getFlagshipNames() : [];
  if (flagshipNames.length) {
    const ranked = filtered.map(d => [d, flagshipRank(flagshipNames, d)]);
    const flagships = ranked.filter(([, r]) => r >= 0).sort((a, b) => a[1] - b[1]).map(([d]) => d);
    if (flagships.length) filtered = flagships.concat(ranked.filter(([, r]) => r < 0).map(([d]) => d));
  }
  const flagshipIds = new Set(flagshipNames.length ? filtered.filter(d => flagshipRank(flagshipNames, d) >= 0).map(d => String(d.id)) : []);

  const filterSignature = getDealFilterSignature();
  if (filterSignature !== lastDealFilterSignature) {
    currentDealPage = 1;
    lastDealFilterSignature = filterSignature;
  }
  const pg = paginateDeals(filtered.length, currentDealPage);
  currentDealPage = pg.page;
  renderDealsPagination(pg);

  if (filtered.length === 0) {
    const emptyMsg = currentMainCat === 'saved' ? t('noSavedDeals') : t('noDeals');
    container.innerHTML = `<div style="grid-column: 1/-1; text-align: center; padding: 3rem; color: var(--text-secondary);">${escapeHtml(emptyMsg)}</div>`;
    return;
  }

  let lastGroupKey = '';
  container.innerHTML = filtered.slice(pg.start, pg.end).map(d => {
    let groupHead = '';
    if (groupByShelf) {
      // one heading per floor; the aisle chips above narrow it further
      const key = getDealPlaceLabels(d)[0] || '';
      if (key !== lastGroupKey) {
        lastGroupKey = key;
        groupHead = `<div class="deal-group-head">${escapeHtml(key)}</div>`;
      }
    }
    const isFree = isFreeDealItem(d);
    const effectivePrice = isFree ? 0 : d.discountPrice;
    const primaryPrice = formatPrimaryPriceText(effectivePrice, currentCurrency, d);
    // A free card already reads "무료" in its price; a second "무료" beside it says nothing new.
    const secondaryPrice = isFree ? '' : formatStoreApproxText(d, effectivePrice);
    const origPrice = d.original && !isFree ? formatPrimaryPriceText(d.original, currentCurrency, d) : '';
    const tagClass = isFree ? 'tag-free' : 'tag-discount';
    const badgeText = getDealBadgeLabel(d);
    const safeDealId = jsArg(d.id);
    const safeStoreUrl = sanitizeUrl(d.storeUrl);
    const isSaved = savedDealIds.includes(String(d.id));
    const isInCart = cartDealIds.includes(String(d.id));
    const periodInfo = getDealPeriodInfo(d);
    const hasImg = isValidProductImageUrl(d.imgUrl, d);

    return `${groupHead}
      <div class="deal-card" onclick="openDealDetailModal(${safeDealId})">
        <button type="button" class="bookmark-toggle-btn ${isSaved ? 'saved' : ''}" aria-label="Save" onclick="toggleSaveDeal(${safeDealId}, event)">
          ${getHeartIconSvg(isSaved)}
        </button>
        <div class="plugin-img-wrapper">
          <div class="plugin-ui-fallback" style="display:${hasImg ? 'none' : 'flex'};">${escapeHtml(d.brand)}<span>${escapeHtml(d.title)}</span></div>
          ${hasImg ? `<img data-deal-img-id="${escapeHtml(d.id)}" src="${escapeHtml(cardImageUrl(d.imgUrl))}" alt="${escapeHtml(d.brand)} ${escapeHtml(d.title)}" referrerpolicy="no-referrer" loading="lazy" decoding="async" onload="verifyImageNotDummy(this, ${safeDealId})" onerror="handleImgError(this, ${safeDealId})">` : ''}
        </div>
        <div class="deal-card-body">
          <div class="deal-info-col">
            <div class="card-header">
              <div class="card-brand-row">
                <span class="brand-name">${escapeHtml(d.brand)}</span>
                ${flagshipIds.has(String(d.id)) ? `<span class="flagship-mark">${escapeHtml(t('flagshipMark'))}</span>` : (genrePickIds.has(String(d.id)) ? `<span class="flagship-mark genre-mark">${escapeHtml(t('genrePickMark'))}</span>` : '')}
              </div>
              <div class="card-badge-row">
                ${isFree && periodInfo.badge === t('badgePerpetual') ? '' : `<span class="deal-period-badge ${periodInfo.urgent ? 'urgent' : ''}">${escapeHtml(periodInfo.badge)}</span>`}
                <span class="tag-badge ${tagClass}">${escapeHtml(badgeText)}</span>
              </div>
            </div>
            <div class="deal-title">${escapeHtml(d.title)}</div>
            <div class="sub-cat-tag"># ${escapeHtml(getDealPlaceLabels(d).join(' › ') || getDealSubLabel(d))}</div>
          </div>
          <div class="deal-action-col">
            <div class="price-box">
              <div>
                ${origPrice ? `<span class="original-price">${escapeHtml(origPrice)}</span>` : ''}
                <span class="discount-price">${escapeHtml(primaryPrice)}</span>
              </div>
              ${secondaryPrice ? `<div class="krw-price">${escapeHtml(secondaryPrice)}</div>` : ''}
            </div>
            <div style="display:flex; gap:0.45rem; width:100%;">
              <button type="button" class="nav-btn ${isInCart ? 'active' : ''}" style="padding:0.76rem 0.78rem; display:inline-flex; align-items:center; justify-content:center;" title="Deal Bag" onclick="toggleCartDeal(${safeDealId}, event)">${getCartIconSvg(isInCart)}</button>
              <button type="button" class="btn-buy" style="flex:1;" onclick="event.stopPropagation(); logStoreClick(${safeDealId}, ${jsArg(safeStoreUrl)}); window.open(${jsArg(safeStoreUrl)}, '_blank', 'noopener')">${escapeHtml(t('buyCta'))}</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

function formatAxisPriceText(usdAmount, currencyCode, deal = null) {
  const num = Number(usdAmount) || 0;
  const native = deal ? getStoreNativeAmount(deal, num) : null;
  if (native !== null) return `${STORE_CURRENCY_SYMBOL[deal.storeCurrency] || ''}${Math.round(native)}`;
  const code = currencyCode || currentCurrency;
  if (code === 'KRW') return `₩${Math.round(num * currentFxRates.KRW).toLocaleString('ko-KR')}`;
  if (code === 'JPY') return `¥${Math.round(num * currentFxRates.JPY).toLocaleString('ja-JP')}`;
  if (code === 'TWD') return `NT$${Math.round(num * currentFxRates.TWD).toLocaleString('zh-TW')}`;
  return `$${Math.round(num)}`;
}

function buildPriceChartSvg(deal, rangeMode = 'all') {
  const effectivePrice = isFreeDealItem(deal) ? 0 : deal.discountPrice;
  const fullHistory = normalizePriceHistoryPoints(deal.priceHistory, deal.original, effectivePrice, null);
  const pointsData = rangeMode === '1y' ? fullHistory.slice(-6) : fullHistory;
  const svgW = Math.max(660, pointsData.length * 88);
  const svgH = 220;
  const padL = currentCurrency === 'KRW' ? 74 : (currentCurrency === 'TWD' ? 66 : 58);
  const padR = 46;
  const padT = 24;
  const padB = 38;
  const plotW = svgW - padL - padR, plotH = svgH - padT - padB;
  const prices = pointsData.map(p => Number(p.price) || 0);
  // A free item has no price to scale against: draw its flat line and label only the 0 line,
  // instead of a made-up $100 axis (which read as ₩163,850 in KRW).
  const allZero = !(Number(deal.original) > 0) && prices.every(v => v === 0);
  const maxVal = allZero ? 0 : Math.max(Number(deal.original) || 100, ...prices);
  const topBound = maxVal === 0 ? 100 : Math.ceil(maxVal * 1.12);
  const valSpan = Math.max(1, topBound);
  const getX = (idx) => pointsData.length <= 1 ? padL + plotW / 2 : padL + (idx / (pointsData.length - 1)) * plotW;
  const getY = (val) => padT + plotH - (val / valSpan) * plotH;

  let gridLinesHtml = '';
  for (let i = 0; i <= 3; i++) {
    const gVal = (valSpan * i) / 3;
    const gy = getY(gVal).toFixed(1);
    const axisLabel = allZero ? (i === 0 ? t('freeShort') : '') : formatAxisPriceText(gVal, currentCurrency, deal);
    gridLinesHtml += `<line x1="${padL}" y1="${gy}" x2="${svgW - padR}" y2="${gy}" stroke="var(--border-color)" stroke-width="1" /><text x="${padL - 8}" y="${Number(gy) + 4}" fill="var(--text-secondary)" font-size="10.5" text-anchor="end">${escapeHtml(axisLabel)}</text>`;
  }

  const coords = pointsData.map((pt, idx) => ({ x: Number(getX(idx).toFixed(1)), y: Number(getY(Number(pt.price) || 0).toFixed(1)), ...pt }));
  const polylinePoints = coords.map(c => `${c.x},${c.y}`).join(' ');
  const areaPath = coords.length > 1 ? `M ${coords[0].x} ${padT + plotH} L ` + coords.map(c => `${c.x} ${c.y}`).join(' L ') + ` L ${coords[coords.length - 1].x} ${padT + plotH} Z` : '';
  const minPriceVal = Math.min(...prices);
  const safeDealId = jsArg(deal.id);

  const nodesHtml = coords.map((c, idx) => {
    const priceNum = Number(c.price) || 0;
    const isCurrent = idx === coords.length - 1;
    const isLowest = priceNum === minPriceVal;
    const dotColor = isCurrent ? 'var(--sale-red)' : (isLowest ? '#a3a3a3' : 'var(--text-primary)');
    const offRate = getDealOffRateForPrice(deal, priceNum);
    const showLabel = pointsData.length <= 6 || idx % 2 === 0 || isCurrent;
    const textAnchor = idx === 0 && coords.length > 1 ? 'start' : (isCurrent && coords.length > 1 ? 'end' : 'middle');
    return `<g>${showLabel ? `<text x="${c.x}" y="${svgH - 8}" fill="var(--text-secondary)" font-size="10.5" text-anchor="${textAnchor}">${escapeHtml(c.date)}</text>` : ''}<circle class="ph-node-point" cx="${c.x}" cy="${c.y}" r="${isCurrent ? 5.5 : 4.5}" fill="${dotColor}" stroke="var(--card-bg)" stroke-width="2" onmouseenter="updatePriceChartTooltip(${safeDealId}, '${escapeHtml(c.date)}', '${escapeHtml(c.season)}', ${priceNum}, ${offRate})" onclick="updatePriceChartTooltip(${safeDealId}, ${jsArg(c.date)}, ${jsArg(c.season)}, ${priceNum}, ${offRate})" /></g>`;
  }).join('');

  return `<svg class="ph-svg-chart" style="width:100%; min-width:520px;" viewBox="0 0 ${svgW} ${svgH}" preserveAspectRatio="xMidYMid meet"><defs><linearGradient id="phAreaGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="var(--sale-red)" stop-opacity="0.22" /><stop offset="100%" stop-color="var(--sale-red)" stop-opacity="0.0" /></linearGradient></defs>${gridLinesHtml}<path d="${areaPath}" fill="url(#phAreaGrad)" /><polyline fill="none" stroke="var(--sale-red)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" points="${polylinePoints}" />${nodesHtml}</svg>`;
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
  const rateBadge = offRate > 0 ? `${t('tooltipOffPrefix')}${offRate}%` : t('tooltipRegular');
  const tipDeal = dealsData.find(d => String(d.id) === String(dealId)) || null;
  box.innerHTML = `<div><span class="ph-tooltip-date">${escapeHtml(dateStr)}</span><span class="ph-tooltip-season">${escapeHtml(seasonStr)}</span></div><div class="ph-tooltip-price">${escapeHtml(formatPrimaryPriceText(priceVal, currentCurrency, tipDeal))} <span style="color:var(--sale-red); margin-left:0.35rem;">(${escapeHtml(rateBadge)})</span></div>`;
}

function openDealDetailModal(id, skipHistory = false) {
  const deal = dealsData.find(d => String(d.id) === String(id));
  if (!deal || isDealExpired(deal)) return;
  if (!skipHistory) logSiteEvent('deal_open', { dealId: deal.dbRowId ?? deal.id, category: deal.cat });
  currentOpenDealId = deal.id;
  const isFree = isFreeDealItem(deal);
  const effectivePrice = isFree ? 0 : deal.discountPrice;
  const detailContent = document.getElementById('dealDetailContent');
  const primaryDealPrice = formatPrimaryPriceText(effectivePrice, currentCurrency, deal);
  const origPriceFormatted = deal.original && !isFree ? formatPrimaryPriceText(deal.original, currentCurrency, deal) : '';
  const storeApproxText = isFree ? '' : formatStoreApproxText(deal, effectivePrice);
  const safeDealId = jsArg(deal.id);
  const safeStoreUrl = sanitizeUrl(deal.storeUrl);
  const periodInfo = getDealPeriodInfo(deal);
  const isInCart = getCartDealIds().includes(String(deal.id));
  const isSaved = getSavedDealIds().includes(String(deal.id));
  const hasDetailImg = isValidProductImageUrl(deal.imgUrl, deal);
  const queryText = (deal.ytQuery && deal.ytQuery.trim()) || `${deal.brand} ${deal.title}`;
  const ytSearchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(queryText)}`;

  const historyArr = normalizePriceHistoryPoints(deal.priceHistory, deal.original, effectivePrice, null);
  const hasRichHistory = historyArr.length >= 3;
  const saleOnlyPoints = historyArr.filter(h => (Number(h.price) || 0) < (Number(deal.original) || Infinity));
  const refPoints = saleOnlyPoints.length > 0 ? saleOnlyPoints : historyArr;

  const allTimeLow = Math.min(...historyArr.map(h => Number(h.price) || 0));
  const allTimeLowEntry = historyArr.find(h => (Number(h.price) || 0) === allTimeLow) || historyArr[historyArr.length - 1];
  const avgSaleUsd = refPoints.reduce((acc, cur) => acc + (Number(cur.price) || 0), 0) / Math.max(1, refPoints.length);
  const maxDiscountPct = deal.original > 0 ? getDealOffRateForPrice(deal, allTimeLow) : 100;
  const diffLowFormatted = formatPrimaryPriceText(Math.max(0, effectivePrice - allTimeLow), currentCurrency, deal);
  const timingEvaluation = !hasRichHistory
    ? t('metricTimingAvg')
    : (effectivePrice <= allTimeLow
        ? t('metricTimingLow')
        : (effectivePrice <= allTimeLow * 1.15 ? `${t('metricTimingNearPrefix').replace(/\s+\(\+$/, '\u00a0(+')}\u2060${diffLowFormatted})` : t('metricTimingAvg')));

  const statusCardMainValue = timingEvaluation;
  const statusCardSubValue = hasRichHistory
    ? `${t('metricAvgSaleSub')}${formatPrimaryPriceText(avgSaleUsd, currentCurrency, deal)}`
    : t('metricInitialTrack');

  const latestPoint = historyArr[historyArr.length - 1];
  const latestPriceVal = Number(latestPoint.price) || 0;
  const latestOffRate = deal.original > 0 ? getDealOffRateForPrice(deal, latestPriceVal) : 0;

  const seasonalityList = Array.isArray(deal.seasonality) && deal.seasonality.length > 0 ? deal.seasonality : [];
  const seasonalityBlockHtml = seasonalityList.length > 0
    ? `<div class="ph-seasonality-grid">${seasonalityList.map(s => `
        <div class="ph-season-item">
          <div class="ph-season-name">${escapeHtml(s.name)}</div>
          <div class="ph-season-rate">${s.avgOff > 0 ? `${escapeHtml(s.avgOff)}${escapeHtml(t('seasonOffSuffix'))}` : escapeHtml(t('seasonFixed'))}</div>
          <div class="ph-season-bar-track"><div class="ph-season-bar-fill" style="width:${Math.min(100, Number(s.avgOff) || 0)}%;"></div></div>
        </div>
      `).join('')}</div>`
    : '';

  const adminDeleteBtnHtml = isUserAdmin(currentUser)
    ? `<div style="display:flex; gap:0.35rem; align-items:center;"><button type="button" class="nav-btn" style="padding:0.32rem 0.7rem; font-size:0.76rem; white-space:nowrap;" onclick="startEditDealItem(${safeDealId})">수정</button><button type="button" class="nav-btn danger-outline-btn" style="padding:0.32rem 0.7rem; font-size:0.76rem; white-space:nowrap;" onclick="deleteDealItem(${safeDealId})">${escapeHtml(t('btnDeleteShort'))}</button></div>`
    : '';

  const storeCtaHtml = `<a href="${escapeHtml(safeStoreUrl)}" target="_blank" rel="sponsored noopener" onclick="logStoreClick(${safeDealId}, this.href)" class="btn-buy" style="flex:1; padding:0.88rem; font-size:0.92rem;">${escapeHtml(t('detailStoreCta'))}</a>`;

  const crossStoreData = buildCrossStoreLinks(deal);
  const crossStoreButtonsHtml = crossStoreData.stores.map(st => `
    <a href="${escapeHtml(st.url)}" target="_blank" rel="sponsored noopener" onclick="logStoreClick(${safeDealId}, this.href)" class="nav-btn" style="padding:0.62rem 0.85rem; text-decoration:none; text-align:center; font-weight:600;">${escapeHtml(st.name)} →</a>
  `).join('');

  const crossStoreCompareHtml = `
    <div style="margin-top:1.25rem; padding:1rem 1.1rem; background:var(--card-bg); border:1px solid var(--border-color); border-radius:4px;">
      <div style="display:flex; justify-content:space-between; align-items:baseline; flex-wrap:wrap; gap:0.4rem; margin-bottom:0.75rem;">
        <h4 style="margin:0; font-size:0.92rem; font-weight:700; color:var(--text-primary);">${escapeHtml(t('compareTitle'))}</h4>
        <span style="font-size:0.74rem; color:var(--text-secondary);">${escapeHtml(crossStoreData.keyword)}</span>
      </div>
      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(145px, 1fr)); gap:0.5rem;">
        ${crossStoreButtonsHtml}
      </div>
    </div>
  `;

  const youtubeLinkCardHtml = `
    <div class="youtube-search-card">
      <div>
        <div style="font-size:0.9rem; font-weight:600; color:var(--text-primary);">${escapeHtml(t('ytTitle'))}</div>
      </div>
      <a href="${escapeHtml(ytSearchUrl)}" target="_blank" rel="noopener noreferrer" class="youtube-search-link-btn">${escapeHtml(t('ytBtn'))}</a>
    </div>
  `;

  detailContent.innerHTML = `
    <div class="detail-top-header">
      <div>
        <div class="detail-brand-tag">${escapeHtml(deal.brand)}${getDealCategoryLabel(deal) ? ` · ${escapeHtml(getDealCategoryLabel(deal))}` : ''} · ${escapeHtml(getDealSubLabel(deal))}${deal.filmTag ? ` · ${escapeHtml(deal.filmTag)}` : ''}</div>
        <h2 class="detail-main-title">${escapeHtml(deal.title)}</h2>
      </div>
      <div style="display:flex; align-items:center; gap:0.45rem; flex-shrink:0; flex-wrap:wrap;">
        ${adminDeleteBtnHtml}
        <button type="button" class="nav-btn ${isSaved ? 'active' : ''}" style="padding:0.32rem 0.58rem;" aria-label="Save" onclick="toggleSaveDeal(${safeDealId}, event)">${getHeartIconSvg(isSaved)}</button>
        <span class="deal-period-badge ${periodInfo.urgent ? 'urgent' : ''}" style="font-size:0.76rem; padding:0.3rem 0.6rem;">${escapeHtml(periodInfo.label)}</span>
        <span class="tag-badge ${isFree ? 'tag-free' : 'tag-discount'}" style="font-size:0.82rem; padding:0.34rem 0.72rem;">${escapeHtml(getDealBadgeLabel(deal))}</span>
      </div>
    </div>

    <div class="detail-hero-grid">
      <div class="plugin-img-wrapper detail-hero-img">
        <div class="plugin-ui-fallback" style="display:${hasDetailImg ? 'none' : 'flex'};">${escapeHtml(deal.brand)}<span>${escapeHtml(deal.title)}</span></div>
        ${hasDetailImg ? `<img data-deal-img-id="${escapeHtml(deal.id)}" src="${escapeHtml(deal.imgUrl.trim())}" alt="${escapeHtml(deal.brand)} ${escapeHtml(deal.title)}" referrerpolicy="no-referrer" style="object-fit:contain;" onload="verifyImageNotDummy(this, ${safeDealId})" onerror="handleImgError(this, ${safeDealId})">` : ''}
      </div>
      <div class="detail-summary-panel">
        <div>
          <div class="detail-price-strip" style="border-top:none; padding-top:0;">
            <div>
              ${origPriceFormatted ? `<span class="original-price" style="font-size:0.9rem;">${escapeHtml(origPriceFormatted)}</span>` : ''}
              <span class="discount-price" style="font-size:1.75rem; margin-left:0.35rem;">${escapeHtml(primaryDealPrice)}</span>
            </div>
          </div>
          ${storeApproxText ? `<div class="krw-price" style="margin-top:0.4rem;">${escapeHtml(storeApproxText)} <span style="opacity:0.7;">(${escapeHtml(t('storeCurrencyNote'))})</span></div>` : ''}
          <div style="display:flex; gap:0.55rem; margin-top:1.1rem;">
            <button type="button" class="nav-btn ${isInCart ? 'active' : ''}" style="padding:0.88rem 1rem; display:inline-flex; align-items:center; justify-content:center;" title="Deal Bag" onclick="toggleCartDeal(${safeDealId}, event)">${getCartIconSvg(isInCart)}</button>
            ${storeCtaHtml}
          </div>
        </div>
      </div>
    </div>

    <div class="price-history-section">
      <div class="ph-header-bar">
        <div class="ph-title-group">
          <h4>${escapeHtml(t('phTitle'))}</h4>
        </div>
        <div class="ph-range-tabs">
          <button type="button" class="ph-range-btn active" onclick="switchPriceChartRange(${safeDealId}, 'all', this)">${escapeHtml(t('phAllRange'))}</button>
          <button type="button" class="ph-range-btn" onclick="switchPriceChartRange(${safeDealId}, '1y', this)">${escapeHtml(t('ph1yRange'))}</button>
        </div>
      </div>

      <div class="ph-metrics-grid">
        <div class="ph-metric-card">
          <div class="ph-metric-label">${escapeHtml(t('metricMsrp'))}</div>
          <div class="ph-metric-value">${escapeHtml(formatPrimaryPriceText(deal.original, currentCurrency, deal))}</div>
        </div>
        <div class="ph-metric-card">
          <div class="ph-metric-label">${escapeHtml(t('metricLow'))}</div>
          <div class="ph-metric-value" style="color:var(--sale-red);">${escapeHtml(formatPrimaryPriceText(allTimeLow, currentCurrency, deal))}</div>
          <div class="ph-metric-sub">${isFree && !(deal.original > 0) ? escapeHtml(allTimeLowEntry.date) : `${maxDiscountPct}% (${escapeHtml(allTimeLowEntry.date)})`}</div>
        </div>
        <div class="ph-metric-card">
          <div class="ph-metric-label">${escapeHtml(t('metricCurrent'))}</div>
          <div class="ph-metric-value" style="font-size:0.88rem; line-height:1.35; color:var(--text-primary);">${escapeHtml(statusCardMainValue)}</div>
          <div class="ph-metric-sub">${escapeHtml(statusCardSubValue)}</div>
        </div>
        <div class="ph-metric-card">
          <div class="ph-metric-label">${escapeHtml(t('metricSeason'))}</div>
          <div class="ph-metric-value" style="font-size:0.86rem; line-height:1.35;">${escapeHtml(periodInfo.label)}</div>
          <div class="ph-metric-sub">${escapeHtml(deal.bestSeasonLabel || 'Promo')}</div>
        </div>
      </div>

      <div class="ph-chart-wrapper">
        <div class="ph-chart-scroll-box" id="phSvgChartContainer">${buildPriceChartSvg(deal, 'all')}</div>
        <div class="ph-tooltip-box" id="phInteractiveTooltip">
          <div><span class="ph-tooltip-date">${escapeHtml(latestPoint.date)}</span><span class="ph-tooltip-season">${escapeHtml(latestPoint.season)}</span></div>
          <div class="ph-tooltip-price">${escapeHtml(formatPrimaryPriceText(latestPriceVal, currentCurrency, deal))} <span style="color:var(--sale-red); margin-left:0.35rem;">(${latestOffRate > 0 ? `${escapeHtml(t('tooltipOffPrefix'))}${latestOffRate}%` : escapeHtml(t('tooltipRegular'))})</span></div>
        </div>
      </div>

      ${seasonalityBlockHtml}
    </div>

    <div id="dealGuideSlot"></div>
    ${crossStoreCompareHtml}
    ${youtubeLinkCardHtml}
    <div id="dealRelatedPostsSlot"></div>
  `;
  openModal('dealDetailModal', skipHistory);
  renderDealGuideCard(deal);
  renderDealRelatedPosts(deal);
}



function mapUiCategoryToDbCategory(uiCat, titleOrBrand = "") {
  const raw = String(uiCat || "").trim().toLowerCase();
  if (raw === "synth" || raw === "synths" || raw === "instrument" || raw === "instruments" || raw === "가상악기") {
    return "Synths & Instruments";
  }
  if (raw === "mixing" || raw === "mastering" || raw === "믹싱" || raw === "마스터링") {
    return "Mixing & Mastering";
  }
  if (raw === "sample" || raw === "samples" || raw === "preset" || raw === "presets" || raw === "샘플" || raw === "프리셋") {
    return "Sample Packs & Presets";
  }
  if (raw === "fx" || raw === "effect" || raw === "effects" || raw === "이펙트") {
    return "Effects & FX";
  }
  if (typeof inferCategory === "function") {
    return inferCategory(titleOrBrand);
  }
  return "Effects & FX";
}

function resetDealEditorState() {
  editingDealId = null;
  const submitBtn = document.getElementById('btnSubmitDeal');
  if (submitBtn) submitBtn.textContent = '새로운 딜 DB 등록 / 업데이트';
}

function startEditDealItem(dealId) {
  if (!isUserAdmin(currentUser)) return;
  const deal = dealsData.find(d => String(d.id) === String(dealId));
  if (!deal) return;

  editingDealId = deal.id;
  closeModal('dealDetailModal');
  if (typeof showPage === 'function') showPage('admin');

  const setVal = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.value = val ?? '';
  };

  setVal('dealBrand', deal.brand || '');
  setVal('dealTitle', deal.title || '');
  setVal('dealMainCat', deal.cat || 'fx');
  setVal('dealSubCat', deal.sub || '전체');
  setVal('dealOrigPrice', deal.baseOriginal ?? deal.original ?? 0);
  setVal('dealDiscPrice', isFreeDealItem(deal) ? 0 : (deal.baseDiscountPrice ?? deal.discountPrice ?? 0));
  setVal('dealUrl', deal.storeUrl || '');
  setVal('dealImgUrl', deal.imgUrl || '');
  setVal('dealYoutubeInput', deal.ytQuery || deal.youtube_id || '');

  const submitBtn = document.getElementById('btnSubmitDeal');
  if (submitBtn) submitBtn.textContent = '선택한 딜 수정 저장';

  const formEl = document.getElementById('dealBrand')?.closest('form');
  if (formEl) formEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function deleteDealItem(dealId) {
  if (!isUserAdmin(currentUser)) return;
  if (!confirm(t('confirmDelete'))) return;
  const target = dealsData.find(d => String(d.id) === String(dealId));
  sessionDeletedDeals.add(String(dealId));
  saveCartDealIds(getCartDealIds().filter(id => String(id) !== String(dealId)));
  if (target && target.dbRowId && supabaseClient) {
    try { await supabaseClient.from('deals').delete().eq('id', target.dbRowId); } catch (e) {}
  }
  closeModal('dealDetailModal');
  updateSavedDealCountBadge();
  updateCartCountBadge();
  renderDeals();
}

function filterCategory(cat) {
  if (cat === 'affiliate') openInquiryModal(t('inqOptPartner'));
}

/* ============================================================================
   [SECTION 06] 프로듀서 커뮤니티, WYSIWYG 에디터 & 댓글 시스템 (Community & Comments)
   ============================================================================ */
let currentCommCat = 'all';
let postCommentsCache = {};

function getCategoryDisplayLabel(cat) {
  const map = {
    '공지사항': 'commCatNotice',
    '믹싱/마스터링': 'commCatMixing',
    'VST/신스': 'commCatSynth',
    '자유수다': 'commCatFree',
    '곡피드백': 'commCatFeedback'
  };
  return map[cat] ? t(map[cat]) : (cat || t('commCatFree'));
}

// 카테고리 배지 색상용 클래스 (style.css 의 .comm-category-badge.cat-*)
function getCategoryBadgeClass(cat) {
  const map = {
    '공지사항': 'notice',
    '믹싱/마스터링': 'cat-mixing',
    'VST/신스': 'cat-synth',
    '자유수다': 'cat-free',
    '곡피드백': 'cat-feedback'
  };
  return map[cat] || 'cat-free';
}

function setCommunityCategory(cat, el) {
  document.querySelectorAll('#communityView .main-cat-bar .cat-chip').forEach(c => c.classList.remove('active'));
  if (el) el.classList.add('active');
  currentCommCat = cat;
  renderCommunityPosts();
}

function getCommentCountForPost(postId) {
  const strId = String(postId);
  // The list only needs counts: use the full comment list when this post's comments were loaded,
  // otherwise the per-post count from fetchCommentCounts (plus comments kept locally this session).
  if (!postCommentsCache[strId]) {
    const localCount = (sessionLocalComments.get(strId) || []).length;
    return (commentCountsByPost[strId] || 0) + localCount;
  }
  const dbComments = postCommentsCache[strId] || [];
  const localComments = sessionLocalComments.get(strId) || [];
  const combinedIds = new Set();
  let count = 0;
  dbComments.concat(localComments).forEach(c => {
    const key = String(c.id || c.created_at);
    if (!combinedIds.has(key)) { combinedIds.add(key); count++; }
  });
  return count;
}

let commentCountsByPost = {};
// Community list: fetch only each comment's post id (not its content) and count them per post.
async function fetchCommentCounts() {
  if (!supabaseClient) return;
  try {
    const { data, error } = await supabaseClient.from('comments').select('post_id');
    if (!error && Array.isArray(data)) {
      const counts = {};
      data.forEach(c => { const pid = String(c.post_id); counts[pid] = (counts[pid] || 0) + 1; });
      commentCountsByPost = counts;
      // Drop stale full lists so the fresh counts win; an opened post reloads its own comments.
      postCommentsCache = {};
    }
  } catch (e) {}
}

// Admin dashboard: every comment with its content.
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
  await fetchCommentCounts();
  if (!supabaseClient) {
    rawCommunityPosts = rawCommunityPosts.filter(p => !sessionDeletedPosts.has(String(p.id)));
    updateScrappedPostCountBadge();
    renderCommunityPosts();
    return;
  }
  try {
    const { data, error } = await supabaseClient.from('posts').select('*').order('created_at', { ascending: false });
    if (error) {
      if (listEl) listEl.innerHTML = `<div style="text-align: center; padding: 2.5rem; color: var(--text-secondary);">${escapeHtml(t('commEmpty'))}</div>`;
    } else {
      rawCommunityPosts = (data || []).filter(p => !sessionDeletedPosts.has(String(p.id)));
      await loadMyPostLikes();
      updateScrappedPostCountBadge();
      renderCommunityPosts();
    }
  } catch (err) { console.error(err); }
}

async function loadMyPostLikes() {
  likedPostIds.clear();
  if (!supabaseClient || !currentUser) return;
  try {
    const { data, error } = await supabaseClient.from('post_likes').select('post_id').eq('user_id', currentUser.id);
    if (!error && Array.isArray(data)) data.forEach(r => likedPostIds.add(String(r.post_id)));
  } catch (e) { /* likes are optional */ }
}

function recordPostView(post) {
  const key = String(post.id);
  if (viewedPostIdsThisVisit.has(key)) return;
  viewedPostIdsThisVisit.add(key);
  post.views = (Number(post.views) || 0) + 1;
  if (supabaseClient && /^\d+$/.test(key)) {
    supabaseClient.rpc('increment_post_view', { p_post_id: Number(key) }).then(() => {}, () => {});
  }
}

/* ----------------------------------------------------------------------------
   Weekly best: up to 3 posts from the last 7 days with the most upvotes and comments.
   Shown above the list on 전체 with no search; a post needs at least one upvote or comment.
   ---------------------------------------------------------------------------- */
const WEEKLY_BEST_DAYS = 7;
const WEEKLY_BEST_COUNT = 3;

function pickWeeklyBest(posts, nowMs = Date.now()) {
  const since = nowMs - WEEKLY_BEST_DAYS * 24 * 60 * 60 * 1000;
  return posts
    .filter(p => p.category !== '공지사항' && new Date(p.created_at).getTime() >= since && (p._likes > 0 || p._comments > 0))
    .map(p => ({ p, score: p._likes * 3 + p._comments * 2 + Math.min(p._views, 500) * 0.02 }))
    .sort((a, b) => b.score - a.score || new Date(b.p.created_at) - new Date(a.p.created_at))
    .slice(0, WEEKLY_BEST_COUNT)
    .map(x => x.p);
}

function renderWeeklyBest(enrichedAll, suppressed) {
  const box = document.getElementById('communityWeeklyBest');
  if (!box) return;
  const picks = currentCommCat === 'all' && !suppressed ? pickWeeklyBest(enrichedAll) : [];
  if (picks.length === 0) { box.innerHTML = ''; box.hidden = true; return; }
  box.hidden = false;
  box.innerHTML = `
    <div class="weekly-best-head">${escapeHtml(t('weeklyBestTitle'))}</div>
    ${picks.map((p, i) => `
      <button type="button" class="weekly-best-item" onclick="openPostDetail(${jsArg(p.id)})">
        <span class="weekly-best-rank">${i + 1}</span>
        <span class="comm-category-badge ${getCategoryBadgeClass(p.category)}">${escapeHtml(getCategoryDisplayLabel(p.category))}</span>
        <span class="weekly-best-title">${escapeHtml(p.title)}</span>
        <span class="weekly-best-stats">${escapeHtml(t('commUpvoteLabel'))} ${p._likes} · ${escapeHtml(t('commCommentLabel'))} ${p._comments}</span>
      </button>
    `).join('')}
  `;
}

const COMM_PAGE_SIZE = 15;
let currentCommPage = 1;
let lastCommFilterSignature = '';
let lastCommPagination = null;

function paginateCommunityPosts(total, page) {
  const pager = typeof window !== 'undefined' ? window.PlugAzitPagination : null;
  if (pager) return pager.paginate(total, page, COMM_PAGE_SIZE);
  return { page: 1, totalPages: 1, start: 0, end: total, pageSize: total, total };
}

if (typeof window !== 'undefined') {
  let commPaginationResizeTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(commPaginationResizeTimer);
    commPaginationResizeTimer = setTimeout(() => { if (lastCommPagination) renderCommunityPagination(lastCommPagination); }, 150);
  }, { passive: true });
}

// Same page row as the deal list (deal-pagination.js), in its own nav under the post list.
function renderCommunityPagination(pg) {
  const nav = document.getElementById('communityPagination');
  if (!nav) return;
  lastCommPagination = pg;
  if (!pg || pg.totalPages <= 1) {
    nav.innerHTML = '';
    nav.hidden = true;
    return;
  }
  nav.hidden = false;
  nav.setAttribute('aria-label', t('pageNavLabel'));
  const pager = window.PlugAzitPagination;
  const isNarrow = typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 768px)').matches;
  const isTiny = typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 380px)').matches;
  const remPx = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const layout = pager && typeof pager.choosePageLayout === 'function'
    ? pager.choosePageLayout(pg.totalPages, nav.clientWidth || (nav.parentElement && nav.parentElement.clientWidth) || 0,
        (isTiny ? 2.05 : isNarrow ? 2.4 : 2.75) * remPx, { allowHideArrows: isNarrow, maxSiblings: 1 })
    : { siblings: isNarrow ? 0 : 1, arrows: true };
  const pages = pager ? pager.buildPageList(pg.page, pg.totalPages, layout.siblings) : [pg.page];
  const status = t('pageStatus')
    .replace('{start}', String(pg.start + 1))
    .replace('{end}', String(pg.end))
    .replace('{total}', String(pg.total));
  const btn = (label, target, opts = {}) => `<button type="button" class="page-btn${opts.active ? ' active' : ''}${opts.nav ? ' page-nav' : ''}"${opts.disabled ? ' disabled' : ''}${opts.active ? ' aria-current="page"' : ''}${opts.aria ? ` aria-label="${escapeHtml(opts.aria)}"` : ''} onclick="goToCommunityPage(${jsArg(target)})">${escapeHtml(label)}</button>`;
  nav.innerHTML = `
    <div class="page-btns">
      ${layout.arrows ? btn('‹', pg.page - 1, { nav: true, disabled: pg.page <= 1, aria: t('pagePrev') }) : ''}
      ${pages.map(p => (p === '…' ? '<span class="page-gap" aria-hidden="true">…</span>' : btn(String(p), p, { active: p === pg.page }))).join('')}
      ${layout.arrows ? btn('›', pg.page + 1, { nav: true, disabled: pg.page >= pg.totalPages, aria: t('pageNext') }) : ''}
    </div>
    <div class="page-status">${escapeHtml(status)}</div>`;
}

function goToCommunityPage(page) {
  const next = Number(page);
  if (!Number.isFinite(next)) return;
  currentCommPage = next;
  renderCommunityPosts();
  const anchor = document.querySelector('#communityView .main-cat-bar') || document.getElementById('communityList');
  if (anchor && typeof anchor.scrollIntoView === 'function') anchor.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function renderCommunityPosts() {
  const listEl = document.getElementById('communityList');
  if (!listEl) return;
  const keyword = (document.getElementById('commSearchKeyword')?.value || '').trim().toLowerCase();
  const sortBy = document.getElementById('commSortOption')?.value || 'latest';
  const dawFilter = document.getElementById('commDawFilter')?.value || '';
  const scrappedIds = getScrappedPostIds();

  let enriched = rawCommunityPosts.filter(p => !sessionDeletedPosts.has(String(p.id))).map(p => {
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

  const weeklyBestSource = enriched;
  if (currentCommCat !== 'all') {
    if (currentCommCat === 'scrapped') enriched = enriched.filter(p => scrappedIds.includes(String(p.id)));
    else enriched = enriched.filter(p => p.category === currentCommCat);
  }
  if (dawFilter) enriched = enriched.filter(p => p._daw === dawFilter);
  // Korean searches also find English plugin names and words by meaning and sound, closest first,
  // with the same logic as the deal search (deal-search.js).
  const postSearch = window.PlugAzitSearch;
  const rankedSearch = !!(keyword && postSearch && postSearch.hasHangul(keyword));
  const searchRank = new Map();
  if (keyword !== '') {
    enriched = postSearch
      ? postSearch.filterList(enriched, keyword, p => ({
        brand: [p._pluginTag, p._daw].filter(Boolean).join(' '),
        title: [p.title, p.content].filter(Boolean).join(' '),
        extra: p.author_nickname || ''
      }))
      : enriched.filter(p => (p.title && p.title.toLowerCase().includes(keyword)) || (p.content && p.content.toLowerCase().includes(keyword)) || (p.author_nickname && p.author_nickname.toLowerCase().includes(keyword)) || (p._daw && p._daw.toLowerCase().includes(keyword)) || (p._pluginTag && p._pluginTag.toLowerCase().includes(keyword)));
    enriched.forEach((p, i) => searchRank.set(p, i));
  }
  enriched.sort((a, b) => {
    const aNotice = a.category === '공지사항' ? 1 : 0;
    const bNotice = b.category === '공지사항' ? 1 : 0;
    if (aNotice !== bNotice) return bNotice - aNotice;
    if (rankedSearch && sortBy === 'latest') return searchRank.get(a) - searchRank.get(b);
    if (sortBy === 'popular') return b._likes - a._likes;
    if (sortBy === 'comments') return b._comments - a._comments;
    if (sortBy === 'views') return b._views - a._views;
    return new Date(b.created_at) - new Date(a.created_at);
  });

  const filterSignature = JSON.stringify([currentCommCat, keyword, sortBy, dawFilter]);
  if (filterSignature !== lastCommFilterSignature) { lastCommFilterSignature = filterSignature; currentCommPage = 1; }
  const pg = paginateCommunityPosts(enriched.length, currentCommPage);
  currentCommPage = pg.page;
  renderCommunityPagination(pg);
  enriched = enriched.slice(pg.start, pg.end);
  // Weekly best sits above the first page of 전체 only, with no search or DAW filter.
  renderWeeklyBest(weeklyBestSource, Boolean(keyword || dawFilter || pg.page > 1));

  if (enriched.length === 0) {
    const emptyMsg = currentCommCat === 'scrapped' ? t('commEmptyScrap') : t('commEmpty');
    listEl.innerHTML = `<div style="text-align: center; padding: 3rem; color: var(--text-secondary); background: var(--card-bg); border-radius: 10px; border: 1px solid var(--border-color);">${escapeHtml(emptyMsg)}</div>`;
    return;
  }

  const locTag = getLocaleTag();

  listEl.innerHTML = enriched.map(p => {
    const isNotice = p.category === '공지사항';
    const cardClass = isNotice ? 'comm-card notice-card' : 'comm-card';
    const badgeClass = 'comm-category-badge ' + getCategoryBadgeClass(p.category);
    const dateStr = new Date(p.created_at).toLocaleDateString(locTag, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    const safeId = jsArg(p.id);
    const plainPreview = String(p.content || '').replace(/\[밑줄\]|\[\/밑줄\]|\[색상[^\]]*\]|\[\/색상\]|\[형광펜[^\]]*\]|\[\/형광펜\]|\*\*/g, '');
    const isScrapped = scrappedIds.includes(String(p.id));
    return `
      <div class="${cardClass}" onclick="openPostDetail(${safeId})">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.4rem; margin-bottom:0.4rem;">
          <div style="display:flex; align-items:center; flex-wrap:wrap; gap:0.2rem;">
            <span class="${badgeClass}">${escapeHtml(getCategoryDisplayLabel(p.category))}</span>
            <span class="comm-author">${escapeHtml(getAuthorDisplayName(p))}</span>
            ${p._daw ? `<span class="comm-daw-badge">${escapeHtml(p._daw)}</span>` : ''}
            ${p._pluginTag ? `<span class="comm-plugin-tag"># ${escapeHtml(p._pluginTag)}</span>` : ''}
            ${p.hidden_at ? `<span class="comm-hidden-badge">${escapeHtml(t('hiddenBadge'))}</span>` : ''}
          </div>
          <span class="comm-card-date">${escapeHtml(dateStr)}</span>
        </div>
        <h4 class="comm-card-title">${escapeHtml(p.title)}</h4>
        ${p.category === '곡피드백' ? buildFeedbackInfoHtml(p.feedback_info) : ''}
        <p class="comm-card-preview">${escapeHtml(plainPreview)}</p>
        <div class="comm-card-footer">
          <div class="comm-stats-group">
            <span>${escapeHtml(t('commUpvoteLabel'))} ${p._likes}</span>
            <span>${escapeHtml(t('commCommentLabel'))} ${p._comments}</span>
            <span>${escapeHtml(t('commViewLabel'))} ${p._views}</span>
            ${isScrapped ? `<span style="color:var(--sale-red);">${escapeHtml(t('commScrappedBadge'))}</span>` : ''}
          </div>
          <span class="comm-card-more">${escapeHtml(t('commReadMore'))}</span>
        </div>
      </div>
    `;
  }).join('');
}

/* ----------------------------------------------------------------------------
   Report auto-hide: after 3 different users report a post or comment, the database hides it
   from everyone but its author and admins (hidden_at). Admins can restore it.
   ---------------------------------------------------------------------------- */
function buildHiddenNoticeHtml(type, id) {
  const canRestore = isUserAdmin(currentUser);
  return `<div class="comm-hidden-notice">
    <span>${escapeHtml(t('hiddenNotice'))}</span>
    ${canRestore ? `<button type="button" class="nav-btn" onclick="restoreReportedTarget(${jsArg(type)}, ${jsArg(id)})">${escapeHtml(t('hiddenRestore'))}</button>` : ''}
  </div>`;
}

async function restoreReportedTarget(type, id) {
  if (!supabaseClient || !isUserAdmin(currentUser) || !/^\d+$/.test(String(id))) return;
  const { error } = await supabaseClient.rpc('restore_reported_target', { p_type: type, p_id: Number(id) });
  if (error) { alert(t('alertSubmitFailed')); return; }
  if (type === 'post') {
    const post = rawCommunityPosts.find(p => String(p.id) === String(id));
    if (post) post.hidden_at = null;
    if (currentActivePage === 'postDetail' && String(currentOpenPostId) === String(id)) openPostDetail(id, true);
    else renderCommunityPosts();
  } else if (currentOpenPostId !== null) {
    await renderPostComments(currentOpenPostId);
  }
}

/* ----------------------------------------------------------------------------
   곡 피드백 posts: genre, BPM and what the writer wants feedback on (posts.feedback_info).
   ---------------------------------------------------------------------------- */
const FEEDBACK_FOCUS_KEYS = ['mix', 'low', 'vocal', 'sound', 'arrange', 'master'];

function normalizeFeedbackInfo(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const genre = String(raw.genre || '').trim().slice(0, 30);
  const bpmNum = Math.round(Number(raw.bpm));
  const bpm = Number.isFinite(bpmNum) && bpmNum >= 40 && bpmNum <= 300 ? bpmNum : null;
  const focus = Array.isArray(raw.focus) ? FEEDBACK_FOCUS_KEYS.filter(k => raw.focus.includes(k)) : [];
  if (!genre && bpm === null && focus.length === 0) return null;
  return { genre, bpm, focus };
}

function updateFeedbackFieldsVisibility() {
  const box = document.getElementById('feedbackFields');
  if (!box) return;
  box.hidden = document.getElementById('writeCategorySelect')?.value !== '곡피드백';
}

function readFeedbackInfoFromForm(category) {
  if (category !== '곡피드백') return null;
  return normalizeFeedbackInfo({
    genre: document.getElementById('writeFbGenre')?.value,
    bpm: document.getElementById('writeFbBpm')?.value,
    focus: [...document.querySelectorAll('#feedbackFields input[name="fbFocus"]:checked')].map(el => el.value)
  });
}

function fillFeedbackForm(info) {
  const fb = normalizeFeedbackInfo(info) || { genre: '', bpm: null, focus: [] };
  const genreEl = document.getElementById('writeFbGenre');
  const bpmEl = document.getElementById('writeFbBpm');
  if (genreEl) genreEl.value = fb.genre;
  if (bpmEl) bpmEl.value = fb.bpm === null ? '' : String(fb.bpm);
  document.querySelectorAll('#feedbackFields input[name="fbFocus"]').forEach(el => { el.checked = fb.focus.includes(el.value); });
  updateFeedbackFieldsVisibility();
}

function buildFeedbackInfoHtml(info) {
  const fb = normalizeFeedbackInfo(info);
  if (!fb) return '';
  const chips = [];
  if (fb.genre) chips.push(`<span class="fb-chip">${escapeHtml(t('fbGenreShort'))} ${escapeHtml(fb.genre)}</span>`);
  if (fb.bpm !== null) chips.push(`<span class="fb-chip">BPM ${fb.bpm}</span>`);
  const focusHtml = fb.focus.length
    ? `<span class="fb-focus-label">${escapeHtml(t('fbFocusShort'))}</span>${fb.focus.map(k => `<span class="fb-chip fb-chip-focus">${escapeHtml(t('fbFocus_' + k))}</span>`).join('')}`
    : '';
  return `<div class="fb-info-row">${chips.join('')}${focusHtml}</div>`;
}

function isMissingFeedbackColumnError(err) {
  return err?.code === 'PGRST204' || err?.code === '42703' || /feedback_info/.test(String(err?.message || ''));
}

/* ----------------------------------------------------------------------------
   Comment notifications: new comments on my posts and replies to my comments.
   Read from the comments table; "seen" is remembered per account in this browser.
   ---------------------------------------------------------------------------- */
let commentNotifications = [];
function getNotifSeenKey() { return currentUser ? `plugazit_notif_seen_${currentUser.id}` : ''; }
function getNotifSeenAt() {
  const key = getNotifSeenKey();
  if (!key) return 0;
  try { return Number(localStorage.getItem(key)) || 0; } catch (e) { return 0; }
}

async function loadCommentNotifications() {
  const badge = document.getElementById('notifCountBadge');
  if (!supabaseClient || !currentUser) { commentNotifications = []; if (badge) badge.hidden = true; return; }
  const me = currentUser.id;
  const items = new Map();
  try {
    const { data: myPosts } = await supabaseClient.from('posts').select('id, title').eq('user_id', me).order('created_at', { ascending: false }).limit(200);
    const postTitles = new Map((myPosts || []).map(p => [String(p.id), p.title]));
    if (postTitles.size) {
      const { data } = await supabaseClient.from('comments')
        .select('id, post_id, user_id, author_nickname, content, created_at')
        .in('post_id', [...postTitles.keys()].map(Number)).neq('user_id', me)
        .order('created_at', { ascending: false }).limit(30);
      (data || []).forEach(c => items.set(String(c.id), { ...c, kind: 'post', postTitle: postTitles.get(String(c.post_id)) || '' }));
    }
    const { data: myComments } = await supabaseClient.from('comments').select('id').eq('user_id', me).order('created_at', { ascending: false }).limit(200);
    const myCommentIds = (myComments || []).map(c => c.id);
    if (myCommentIds.length) {
      const { data, error } = await supabaseClient.from('comments')
        .select('id, post_id, user_id, author_nickname, content, created_at')
        .in('parent_id', myCommentIds).neq('user_id', me)
        .order('created_at', { ascending: false }).limit(30);
      if (!error) (data || []).forEach(c => items.set(String(c.id), { ...c, kind: 'reply', postTitle: '' }));
    }
  } catch (e) { return; }
  commentNotifications = [...items.values()].sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).slice(0, 30);
  updateNotifBadge();
}

function updateNotifBadge() {
  const badge = document.getElementById('notifCountBadge');
  if (!badge) return;
  const seenAt = getNotifSeenAt();
  const unread = commentNotifications.filter(n => new Date(n.created_at).getTime() > seenAt).length;
  badge.textContent = unread > 9 ? '9+' : String(unread);
  badge.hidden = unread === 0;
  const btn = document.getElementById('navNotifBtn');
  if (btn) {
    const label = unread ? `${t('navNotif')} (${unread})` : t('navNotif');
    btn.setAttribute('aria-label', label);
    btn.title = label;
  }
}

function openNotificationsModal() {
  const listEl = document.getElementById('notifList');
  if (listEl) {
    const seenAt = getNotifSeenAt();
    const locTag = getLocaleTag();
    listEl.innerHTML = commentNotifications.length === 0
      ? `<div class="notif-empty">${escapeHtml(t('notifEmpty'))}</div>`
      : commentNotifications.map(n => {
          const unread = new Date(n.created_at).getTime() > seenAt;
          const headline = n.kind === 'reply'
            ? t('notifReply').replace('{name}', getAuthorDisplayName(n))
            : t('notifComment').replace('{name}', getAuthorDisplayName(n)).replace('{title}', n.postTitle || '');
          const snippet = String(n.content || '').replace(/\s+/g, ' ').slice(0, 80);
          const dateStr = new Date(n.created_at).toLocaleDateString(locTag, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
          return `<button type="button" class="notif-item${unread ? ' unread' : ''}" onclick="openNotificationTarget(${jsArg(n.post_id)}, ${jsArg(n.id)})">
            <span class="notif-headline">${escapeHtml(headline)}</span>
            <span class="notif-snippet">${escapeHtml(snippet)}</span>
            <span class="notif-date">${escapeHtml(dateStr)}</span>
          </button>`;
        }).join('');
  }
  openModal('notifModal');
  const key = getNotifSeenKey();
  if (key) { try { localStorage.setItem(key, String(Date.now())); } catch (e) {} }
  updateNotifBadge();
}

async function openNotificationTarget(postId, commentId) {
  closeModal('notifModal');
  if (!rawCommunityPosts.some(p => String(p.id) === String(postId))) await fetchCommunityPosts();
  if (!rawCommunityPosts.some(p => String(p.id) === String(postId))) return;
  openPostDetail(postId);
  // Comments load after the page opens: scroll to the one the notification is about once it is there.
  for (let i = 0; i < 20; i++) {
    const el = document.getElementById('comment_' + String(commentId));
    if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.classList.add('comm-comment-highlight'); break; }
    await new Promise(r => setTimeout(r, 150));
  }
}

/* ----------------------------------------------------------------------------
   Plugin tag <-> deal link. A post's plugin tag links to a deal only on an exact
   name match (spacing, case and punctuation aside), so a post never points at the wrong product.
   ---------------------------------------------------------------------------- */
function normalizePluginTagKey(text) {
  return String(text || '').toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, '');
}

function findDealForPluginTag(tag) {
  const key = normalizePluginTagKey(tag);
  if (key.length < 2) return null;
  return dealsData.find(d => !isDealExpired(d) && (
    normalizePluginTagKey(d.title) === key || normalizePluginTagKey(`${d.brand} ${d.title}`) === key
  )) || null;
}

function refreshPluginTagSuggestions() {
  const listEl = document.getElementById('pluginTagSuggestions');
  if (!listEl) return;
  const seen = new Set();
  const names = [];
  dealsData.forEach(d => {
    if (isDealExpired(d) || !d.title) return;
    const key = normalizePluginTagKey(d.title);
    if (!key || seen.has(key)) return;
    seen.add(key);
    names.push(String(d.title).slice(0, 50));
  });
  names.sort((a, b) => a.localeCompare(b));
  listEl.innerHTML = names.map(n => `<option value="${escapeHtml(n)}"></option>`).join('');
}

function buildPostRelatedDealHtml(pluginTag) {
  const deal = findDealForPluginTag(pluginTag);
  if (!deal) return '';
  const isFree = isFreeDealItem(deal);
  const priceText = isFree ? '' : formatPrimaryPriceText(deal.discountPrice, currentCurrency, deal);
  return `
    <div class="post-related-deal">
      <div class="post-related-deal-info">
        <div class="post-related-deal-label">${escapeHtml(t('relatedDealTitle'))}</div>
        <div class="post-related-deal-name">${escapeHtml(deal.brand)} ${escapeHtml(deal.title)}</div>
        <div class="post-related-deal-price">${priceText ? `${escapeHtml(priceText)} · ` : ''}${escapeHtml(getDealBadgeLabel(deal))}</div>
      </div>
      <button type="button" class="nav-btn" onclick="openDealDetailModal(${jsArg(deal.id)})">${escapeHtml(t('relatedDealBtn'))}</button>
    </div>
  `;
}

// Deal popup: posts tagged with this deal, added below the existing popup content once they load.
// Korean guide + official manual links (product-guides.js). The card appears once its data loads.
// Hidden for now at the owner's request; the guide data and PDFs stay in /guides. Set to true to show them again.
const SHOW_PRODUCT_GUIDES = false;
function renderDealGuideCard(deal) {
  if (!SHOW_PRODUCT_GUIDES || !window.PlugAzitGuides) return;
  const dealId = String(deal.id);
  window.PlugAzitGuides.renderDealGuide(deal, {
    slotId: 'dealGuideSlot',
    lang: currentLocale,
    esc: escapeHtml,
    isCurrent: () => String(currentOpenDealId) === dealId
  });
}

async function renderDealRelatedPosts(deal) {
  const slot = document.getElementById('dealRelatedPostsSlot');
  if (!slot || !supabaseClient) return;
  const dealId = String(deal.id);
  const names = [...new Set([deal.title, `${deal.brand} ${deal.title}`].map(n => String(n || '').trim()).filter(Boolean))];
  let rows = [];
  try {
    const { data, error } = await supabaseClient.from('posts')
      .select('id, title, category, created_at, plugin_tag')
      .in('plugin_tag', names)
      .order('created_at', { ascending: false })
      .limit(5);
    if (error || !Array.isArray(data)) return;
    rows = data;
  } catch (e) { return; }
  // The popup may have moved on to another deal while the query ran.
  if (String(currentOpenDealId) !== dealId || !slot.isConnected || rows.length === 0) return;
  slot.innerHTML = `
    <div class="deal-related-posts">
      <h4>${escapeHtml(t('relatedPostsTitle'))}</h4>
      ${rows.map(r => `
        <button type="button" class="deal-related-post" onclick="openRelatedPostFromDeal(${jsArg(r.id)})">
          <span class="comm-category-badge ${getCategoryBadgeClass(r.category)}">${escapeHtml(getCategoryDisplayLabel(r.category))}</span>
          <span class="deal-related-post-title">${escapeHtml(r.title)}</span>
        </button>
      `).join('')}
    </div>
  `;
}

async function openRelatedPostFromDeal(postId) {
  closeModal('dealDetailModal');
  if (!rawCommunityPosts.some(p => String(p.id) === String(postId))) await fetchCommunityPosts();
  openPostDetail(postId);
}

/* ============================================================================
   [SECTION 07] 키보드 연속 입력 & 에디터 줄바꿈 엔진 (Editor & Keyboard UX)
   ============================================================================ */
function setupEnhancedEditorAndEffects() {
  const editorEl = document.getElementById('writeContentEditor');
  if (editorEl && !editorEl.dataset.enterBound) {
    editorEl.dataset.enterBound = '1';
    editorEl.addEventListener('keydown', (e) => {
      if ((e.key === ' ' || e.key === 'Enter') && !e.isComposing) linkifyUrlBeforeCaret();
      if (e.key === 'Enter' && !e.isComposing && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        if (!document.execCommand('insertLineBreak', false, null)) {
          document.execCommand('insertHTML', false, '<br><br>');
        }
        handleEditorTyping();
      }
    });
    editorEl.addEventListener('input', (e) => {
      if ((e.inputType === 'insertText' && /^\s$/.test(e.data || '')) || e.inputType === 'insertParagraph' || e.inputType === 'insertLineBreak') linkifyUrlBeforeCaret();
    });
    setupEditorAttachments(editorEl);
  }
  setupAudioPlayers();
}

function showPostWritePage(editPostObj = null) {
  if (!currentUser && supabaseClient) {
    openModal('loginModal');
    return;
  }
  const form = document.getElementById('standalonePostForm');
  form.reset();
  fillFeedbackForm(editPostObj ? editPostObj.feedback_info : null);
  refreshPluginTagSuggestions();
  document.getElementById('writeOptNotice').style.display = isUserAdmin(currentUser) ? 'block' : 'none';
  const headingEl = document.getElementById('postWriteHeading');
  const submitBtn = document.getElementById('btnSubmitPost');
  const editorEl = document.getElementById('writeContentEditor');

  if (editPostObj) {
    editingPostId = editPostObj.id;
    const stats = getPostStats(editPostObj);
    if (headingEl) headingEl.innerText = t('editHeading');
    if (submitBtn) submitBtn.innerText = t('editSubmitBtn');
    document.getElementById('writeCategorySelect').value = stats.editedCategory || editPostObj.category || '자유수다';
    updateFeedbackFieldsVisibility();
    if (document.getElementById('writePluginTag')) document.getElementById('writePluginTag').value = stats.pluginTag || '';
    document.getElementById('writeTitle').value = stats.editedTitle || editPostObj.title || '';
    const rawBody = stats.editedContent || editPostObj.content || '';
    if (editorEl) editorEl.innerHTML = storedTextToWysiwygHtml(rawBody);
    document.getElementById('editorGuideOverlay').style.opacity = '0';
  } else {
    editingPostId = null;
    if (headingEl) headingEl.innerText = t('writeHeading');
    if (submitBtn) submitBtn.innerText = t('writeSubmitBtn');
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
  if (command === 'bold' || command === 'underline') document.execCommand(command, false, null);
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

/* Attachments: URLs become links/players as they are typed or pasted; images and audio are
   picked (file browser, camera, voice memo on phones), dropped or pasted, uploaded to Supabase
   Storage and shown as a card in the editor. */
const editorUploadsInFlight = new Set();

function getEditorEl() { return document.getElementById('writeContentEditor'); }

function editorRangeInside(range) {
  const editorEl = getEditorEl();
  return Boolean(editorEl && range && editorEl.contains(range.commonAncestorContainer));
}

let lastEditorRange = null;
function rememberEditorSelection() {
  const sel = window.getSelection();
  if (sel && sel.rangeCount && editorRangeInside(sel.getRangeAt(0))) lastEditorRange = sel.getRangeAt(0).cloneRange();
}

// Insert a node at the caret (or at the end of the editor) and put the caret after it.
function insertNodeInEditor(node, range = null) {
  const editorEl = getEditorEl();
  if (!editorEl) return;
  let r = range;
  if (!r) {
    const sel = window.getSelection();
    if (sel && sel.rangeCount && editorRangeInside(sel.getRangeAt(0))) r = sel.getRangeAt(0);
    else if (lastEditorRange && editorRangeInside(lastEditorRange)) r = lastEditorRange;
  }
  if (!r) {
    r = document.createRange();
    r.selectNodeContents(editorEl);
    r.collapse(false);
  }
  r.deleteContents();
  const isBlock = node.nodeType === Node.ELEMENT_NODE && node.classList.contains('editor-embed');
  const sel = window.getSelection();
  const caret = document.createRange();
  if (isBlock) {
    r.insertNode(node);
    normalizeCaretStops();
    const next = node.nextSibling;
    if (next && next.nodeType === Node.TEXT_NODE) caret.setStart(next, /^\u200B/.test(next.nodeValue) ? 1 : 0);
    else caret.setStartAfter(node);
  } else {
    const after = document.createTextNode(' ');
    const frag = document.createDocumentFragment();
    frag.appendChild(node);
    frag.appendChild(after);
    r.insertNode(frag);
    caret.setStart(after, after.length);
  }
  caret.collapse(true);
  sel.removeAllRanges();
  sel.addRange(caret);
  lastEditorRange = caret.cloneRange();
  handleEditorTyping();
}

function htmlToNode(html) {
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  return tpl.content.firstElementChild;
}

function linkNodeForSegment(seg) {
  const a = document.createElement('a');
  a.href = seg.url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.textContent = seg.text || seg.url;
  return a;
}

// Node for a URL: a link, or a player card for YouTube / SoundCloud / audio files.
function nodeForUrl(text) {
  const seg = window.PlugAzitMedia.urlSegment(text);
  if (!seg) return null;
  if (seg.type === 'link') return linkNodeForSegment(seg);
  return htmlToNode(window.PlugAzitMedia.editorCardHtml(seg, editorLabels()));
}

// Typing: when a URL is followed by a space or Enter, turn it into a link / player right away.
// Runs on keydown (desktop, before the key lands) and on input (phone keyboards, after it).
function linkifyUrlBeforeCaret() {
  const sel = window.getSelection();
  if (!sel || !sel.rangeCount || !sel.isCollapsed) return;
  const range = sel.getRangeAt(0);
  const textNode = range.startContainer;
  if (textNode.nodeType !== Node.TEXT_NODE || !editorRangeInside(range)) return;
  if (textNode.parentElement && textNode.parentElement.closest('a, .editor-embed')) return;
  const before = textNode.nodeValue.slice(0, range.startOffset);
  const m = before.match(/(https?:\/\/[^\s<>"'[\]*\u200B]+)([  ]?)$/);
  if (!m) return;
  const urlText = window.PlugAzitMedia.trimUrlTail(m[1]);
  const node = nodeForUrl(urlText);
  if (!node) return;
  const startAt = before.length - m[0].length;
  const r = document.createRange();
  r.setStart(textNode, startAt);
  r.setEnd(textNode, startAt + urlText.length);
  if (node.tagName !== 'A') { insertNodeInEditor(node, r); return; }
  const caretOffset = before.length - (startAt + urlText.length); // chars between the URL and the caret
  r.deleteContents();
  r.insertNode(node);
  const caret = document.createRange();
  const rest = node.nextSibling;
  if (caretOffset > 0 && rest && rest.nodeType === Node.TEXT_NODE) caret.setStart(rest, Math.min(caretOffset, rest.length));
  else caret.setStartAfter(node);
  caret.collapse(true);
  sel.removeAllRanges();
  sel.addRange(caret);
}

// Pasted text: plain text only, with every URL turned into a link or a player.
function insertPastedText(text) {
  const frag = document.createDocumentFragment();
  const rx = /https?:\/\/[^\s<>"'[\]*]+/g;
  let last = 0;
  let m;
  const pushText = s => {
    s.split('\n').forEach((line, i) => {
      if (i > 0) frag.appendChild(document.createElement('br'));
      if (line) frag.appendChild(document.createTextNode(line));
    });
  };
  while ((m = rx.exec(text))) {
    const urlText = window.PlugAzitMedia.trimUrlTail(m[0]);
    const node = nodeForUrl(urlText);
    if (!node) continue;
    pushText(text.slice(last, m.index));
    frag.appendChild(node);
    if (node.classList && node.classList.contains('editor-embed')) frag.appendChild(document.createTextNode('\u200B'));
    last = m.index + urlText.length;
    rx.lastIndex = last;
  }
  pushText(text.slice(last));
  const lastChild = frag.lastChild;
  const sel = window.getSelection();
  const r = sel && sel.rangeCount && editorRangeInside(sel.getRangeAt(0)) ? sel.getRangeAt(0) : null;
  if (!r || !lastChild) return;
  r.deleteContents();
  r.insertNode(frag);
  const caret = document.createRange();
  caret.setStartAfter(lastChild);
  caret.collapse(true);
  sel.removeAllRanges();
  sel.addRange(caret);
  handleEditorTyping();
}

function showEditorNotice(message) {
  const el = document.getElementById('editorUploadNotice');
  if (!el) return;
  el.textContent = message || '';
  el.style.display = message ? 'block' : 'none';
  clearTimeout(showEditorNotice.timer);
  if (message) showEditorNotice.timer = setTimeout(() => { el.style.display = 'none'; }, 6000);
}

function fileErrorMessage(check, fileName) {
  if (check.error === 'size') return `${fileName}: ${t('attachTooLarge').replace('{mb}', check.maxMb)}`;
  if (check.error === 'empty') return `${fileName}: ${t('attachEmpty')}`;
  return `${fileName}: ${t('attachBadType')}`;
}

function editorLabels() {
  return {
    remove: t('attachRemove'), moveUp: t('attachMoveUp'), moveDown: t('attachMoveDown'), drag: t('attachDrag'),
    play: t('audioPlay'), seek: t('audioSeek'), audio: t('toolAudio'), open: t('fileOpen'), download: t('fileDownload')
  };
}

// Upload one file straight to Storage (XHR for a progress bar), then swap the card's preview in.
async function uploadEditorFile(file, kindHint = null, range = null) {
  const M = window.PlugAzitMedia;
  const check = M.checkFile(file, kindHint);
  if (!check.ok) { showEditorNotice(fileErrorMessage(check, file.name || '')); return; }
  if (!supabaseClient) return;
  const { data: { session } } = await supabaseClient.auth.getSession();
  if (!session) { openModal('loginModal'); return; }

  const card = document.createElement('div');
  card.className = 'editor-embed editor-embed-uploading is-uploading';
  card.contentEditable = 'false';
  card.innerHTML = `<div class="editor-upload-row"><span class="editor-upload-name"></span><span class="editor-upload-pct">0%</span></div><div class="editor-upload-bar"><span></span></div><div class="editor-embed-tools"><button type="button" class="editor-embed-remove"></button></div>`;
  const nameEl = card.querySelector('.editor-upload-name');
  const sizeText = M.formatBytes(file.size);
  nameEl.textContent = `${t('attachUploading')} · ${file.name || check.kind}${sizeText ? ` · ${sizeText}` : ''}`;
  const removeBtn = card.querySelector('.editor-embed-remove');
  removeBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  removeBtn.setAttribute('aria-label', t('attachRemove'));
  removeBtn.title = t('attachRemove');
  insertNodeInEditor(card, range);

  const path = M.buildUploadPath(session.user.id, check.ext);
  const xhr = new XMLHttpRequest();
  card._xhr = xhr;
  editorUploadsInFlight.add(xhr);
  const finish = () => { editorUploadsInFlight.delete(xhr); card._xhr = null; card.classList.remove('is-uploading'); };
  const fail = (detail = '') => {
    card.classList.add('is-error');
    nameEl.textContent = `${t('attachFailed')} · ${file.name || ''}${detail ? ` (${detail})` : ''}`;
    card.querySelector('.editor-upload-pct').textContent = '';
  };
  xhr.open('POST', `${SUPABASE_URL}/storage/v1/object/${M.BUCKET}/${path}`);
  xhr.setRequestHeader('Authorization', `Bearer ${session.access_token}`);
  xhr.setRequestHeader('apikey', SUPABASE_ANON_KEY);
  xhr.setRequestHeader('Content-Type', check.contentType);
  xhr.setRequestHeader('x-upsert', 'false');
  xhr.setRequestHeader('cache-control', 'max-age=31536000');
  xhr.upload.onprogress = (e) => {
    if (!e.lengthComputable) return;
    const pct = Math.min(99, Math.round((e.loaded / e.total) * 100));
    card.querySelector('.editor-upload-pct').textContent = `${pct}%`;
    card.querySelector('.editor-upload-bar span').style.width = `${pct}%`;
  };
  xhr.onload = () => {
    finish();
    if (xhr.status < 200 || xhr.status >= 300) {
      let detail = '';
      try { detail = JSON.parse(xhr.responseText).message || ''; } catch (e) {}
      fail(detail);
      return;
    }
    const seg = M.uploadedSegment(check.kind, M.publicUrl(SUPABASE_URL, path), file.name, file.size);
    const ready = htmlToNode(M.editorCardHtml(seg, editorLabels()));
    if (card.isConnected) card.replaceWith(ready);
    handleEditorTyping();
  };
  xhr.onerror = () => { finish(); fail(); };
  xhr.send(file);
}

function uploadEditorFiles(fileList, kindHint = null, range = null) {
  const files = Array.from(fileList || []);
  if (!files.length) return;
  const max = window.PlugAzitMedia.MAX_FILES_PER_DROP;
  if (files.length > max) showEditorNotice(t('attachTooMany').replace('{n}', max));
  files.slice(0, max).forEach(f => { uploadEditorFile(f, kindHint, range); range = null; });
}

const EDITOR_FILE_INPUTS = { image: 'editorImageInput', audio: 'editorAudioInput', file: 'editorFileInput' };

// Toolbar 이미지 / 오디오 / 파일: the device's own picker (files, photo library, camera, voice memo on phones).
function openEditorFilePicker(kind) {
  rememberEditorSelection();
  const input = document.getElementById(EDITOR_FILE_INPUTS[kind] || EDITOR_FILE_INPUTS.image);
  if (!input) return;
  input.value = '';
  input.click();
}

/* Moving attachment cards: drag the grip (mouse) or use the up / down buttons (any device).
   A card always travels with the zero-width space that follows it (the caret stop after a block). */
function isCaretStop(node) {
  return node && node.nodeType === Node.TEXT_NODE && /^\u200B*$/.test(node.nodeValue);
}
function isEditorCard(node) {
  return node && node.nodeType === Node.ELEMENT_NODE && node.classList.contains('editor-embed');
}
function isLineBreak(node) {
  return node && node.nodeType === Node.ELEMENT_NODE && node.tagName === 'BR';
}
function takeCard(card) {
  if (isCaretStop(card.nextSibling)) card.nextSibling.remove();
  return card;
}
// Zero-width caret stops only where the caret could not go otherwise: after a card that ends the
// editor or a line. Between two cards they would show up as an empty line, so they are dropped there.
function normalizeCaretStops() {
  const editorEl = getEditorEl();
  if (!editorEl) return;
  Array.from(editorEl.childNodes).forEach(n => {
    if (isCaretStop(n)) n.remove();
    else if (n.nodeType === Node.TEXT_NODE && n.nodeValue.includes('\u200B')) n.nodeValue = n.nodeValue.replace(/\u200B/g, '');
  });
  Array.from(editorEl.children).forEach(card => {
    if (!isEditorCard(card)) return;
    const next = card.nextSibling;
    if (!next || isLineBreak(next)) card.after(document.createTextNode('\u200B'));
  });
}
function prevMeaningful(node) {
  let n = node.previousSibling;
  while (n && isCaretStop(n)) n = n.previousSibling;
  return n;
}
function nextMeaningful(node) {
  let n = node.nextSibling;
  while (n && isCaretStop(n)) n = n.nextSibling;
  return n;
}
function flashCard(card) {
  card.classList.remove('is-moved');
  void card.offsetWidth;
  card.classList.add('is-moved');
  card.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

// One step up: above the card or text line just before it.
function moveEditorCard(card, dir) {
  const parent = card.parentNode;
  if (!parent) return;
  if (dir === 'up') {
    let n = prevMeaningful(card);
    if (!n) return;
    if (!isEditorCard(n)) {
      if (isLineBreak(n)) n = n.previousSibling; // the break that ends the previous line
      while (n && n.previousSibling && !isLineBreak(n.previousSibling) && !isEditorCard(n.previousSibling)) n = n.previousSibling;
      if (!n) return;
    }
    parent.insertBefore(takeCard(card), n);
  } else {
    let n = nextMeaningful(card);
    if (!n) return;
    if (isEditorCard(n)) {
      const after = isCaretStop(n.nextSibling) ? n.nextSibling.nextSibling : n.nextSibling;
      parent.insertBefore(takeCard(card), after);
    } else {
      while (n && !isLineBreak(n) && !(n.nextSibling && isEditorCard(n.nextSibling))) n = n.nextSibling;
      parent.insertBefore(takeCard(card), n ? n.nextSibling : null);
    }
  }
  normalizeCaretStops();
  flashCard(card);
  handleEditorTyping();
}

// Caret position under the pointer, moved out of any card (before it on its top half, after it below).
function editorRangeAtPoint(x, y) {
  let range = null;
  if (document.caretRangeFromPoint) range = document.caretRangeFromPoint(x, y);
  else if (document.caretPositionFromPoint) {
    const pos = document.caretPositionFromPoint(x, y);
    if (pos) { range = document.createRange(); range.setStart(pos.offsetNode, pos.offset); range.collapse(true); }
  }
  const editorEl = getEditorEl();
  const hit = document.elementFromPoint(x, y);
  const hitCard = hit && hit.closest && hit.closest('.editor-embed');
  if (hitCard && editorEl && editorEl.contains(hitCard)) {
    const rect = hitCard.getBoundingClientRect();
    range = document.createRange();
    if (y < rect.top + rect.height / 2) range.setStartBefore(hitCard);
    else range.setStartAfter(isCaretStop(hitCard.nextSibling) ? hitCard.nextSibling : hitCard);
    range.collapse(true);
    return range;
  }
  if (range && !editorRangeInside(range)) return null;
  return range;
}

function showDropCaret(wrapper, range) {
  let line = wrapper.querySelector('.editor-drop-caret');
  if (!range) { if (line) line.style.display = 'none'; return; }
  if (!line) {
    line = document.createElement('div');
    line.className = 'editor-drop-caret';
    wrapper.appendChild(line);
  }
  let rect = range.getBoundingClientRect();
  if (!rect || (!rect.width && !rect.height && !rect.top)) {
    const probe = document.createElement('span');
    probe.textContent = '\u200B';
    range.insertNode(probe);
    rect = probe.getBoundingClientRect();
    probe.remove();
  }
  const wr = wrapper.getBoundingClientRect();
  const editorRect = getEditorEl().getBoundingClientRect();
  line.style.display = 'block';
  line.style.top = `${rect.top - wr.top}px`;
  line.style.left = `${editorRect.left - wr.left + 12}px`;
  line.style.width = `${editorRect.width - 24}px`;
}

function setupEditorAttachments(editorEl) {
  Object.entries(EDITOR_FILE_INPUTS).forEach(([kind, id]) => {
    const input = document.getElementById(id);
    if (!input || input.dataset.bound) return;
    input.dataset.bound = '1';
    input.addEventListener('change', () => {
      uploadEditorFiles(input.files, kind);
      input.value = '';
    });
  });

  editorEl.addEventListener('keyup', rememberEditorSelection);
  editorEl.addEventListener('mouseup', rememberEditorSelection);
  editorEl.addEventListener('blur', rememberEditorSelection);

  editorEl.addEventListener('click', (e) => {
    const move = e.target.closest('.editor-embed-move');
    if (move) {
      e.preventDefault();
      const card = move.closest('.editor-embed');
      if (card) moveEditorCard(card, move.dataset.dir);
      return;
    }
    const btn = e.target.closest('.editor-embed-remove');
    if (!btn) return;
    e.preventDefault();
    const card = btn.closest('.editor-embed');
    if (card && card._xhr) { try { card._xhr.abort(); } catch (err) {} editorUploadsInFlight.delete(card._xhr); }
    if (card) {
      if (isCaretStop(card.nextSibling)) card.nextSibling.remove();
      card.remove();
      normalizeCaretStops();
    }
    handleEditorTyping();
  });

  editorEl.addEventListener('paste', (e) => {
    const cd = e.clipboardData;
    if (!cd) return;
    const files = Array.from(cd.files || []);
    if (files.length) {
      e.preventDefault();
      uploadEditorFiles(files);
      return;
    }
    const text = cd.getData('text/plain');
    if (text === '') return;
    e.preventDefault();
    insertPastedText(text.replace(/\r\n?/g, '\n'));
  });

  const wrapper = editorEl.closest('.editor-textarea-wrapper') || editorEl;
  let dragDepth = 0;
  let draggedCard = null;
  const hasFiles = (e) => Array.from((e.dataTransfer && e.dataTransfer.types) || []).includes('Files');

  editorEl.addEventListener('dragstart', (e) => {
    const handle = e.target.closest && e.target.closest('.editor-embed-handle');
    if (!handle) {
      // Only the grip moves a card; stop the browser dragging card innards (images, links) as content.
      if (e.target.closest && e.target.closest('.editor-embed')) e.preventDefault();
      return;
    }
    draggedCard = handle.closest('.editor-embed');
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', '');
    try { e.dataTransfer.setDragImage(draggedCard, 24, 24); } catch (err) {}
    requestAnimationFrame(() => draggedCard && draggedCard.classList.add('is-dragging'));
  });
  editorEl.addEventListener('dragend', () => {
    if (draggedCard) draggedCard.classList.remove('is-dragging');
    draggedCard = null;
    showDropCaret(wrapper, null);
  });

  wrapper.addEventListener('dragenter', (e) => {
    if (draggedCard) { e.preventDefault(); return; }
    if (!hasFiles(e)) return;
    e.preventDefault(); dragDepth++; wrapper.classList.add('is-dragover');
  });
  wrapper.addEventListener('dragover', (e) => {
    if (draggedCard) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      showDropCaret(wrapper, editorRangeAtPoint(e.clientX, e.clientY));
      return;
    }
    if (!hasFiles(e)) return;
    e.preventDefault(); e.dataTransfer.dropEffect = 'copy';
  });
  wrapper.addEventListener('dragleave', () => { dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) wrapper.classList.remove('is-dragover'); });
  wrapper.addEventListener('drop', (e) => {
    if (draggedCard) {
      e.preventDefault();
      const card = draggedCard;
      draggedCard = null;
      card.classList.remove('is-dragging');
      showDropCaret(wrapper, null);
      const range = editorRangeAtPoint(e.clientX, e.clientY);
      if (!range) return;
      const stop = isCaretStop(card.nextSibling) ? card.nextSibling : null;
      const c = range.startContainer;
      if (c === card || card.contains(c) || (stop && c === stop)) return; // dropped onto itself
      range.insertNode(takeCard(card));
      normalizeCaretStops();
      flashCard(card);
      handleEditorTyping();
      return;
    }
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepth = 0;
    wrapper.classList.remove('is-dragover');
    uploadEditorFiles(e.dataTransfer.files, null, editorRangeAtPoint(e.clientX, e.clientY));
  });
}

/* Dark audio player (community-media.js renders it; a hidden <audio> does the playing). */
function formatAudioTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const s = Math.floor(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
function updateAudioPlayer(audio) {
  const player = audio.closest('.pa-audio');
  if (!player) return;
  const dur = audio.duration;
  const timeEl = player.querySelector('.pa-audio-time');
  if (timeEl) timeEl.textContent = Number.isFinite(dur) ? `${formatAudioTime(audio.currentTime)} / ${formatAudioTime(dur)}` : formatAudioTime(audio.currentTime);
  const seek = player.querySelector('.pa-audio-seek');
  if (seek && !seek.matches(':active')) {
    const v = Number.isFinite(dur) && dur > 0 ? Math.round((audio.currentTime / dur) * 1000) : 0;
    seek.value = String(v);
    seek.style.setProperty('--pa-progress', `${v / 10}%`);
  }
}
function setupAudioPlayers() {
  if (document.body.dataset.paAudioBound) return;
  document.body.dataset.paAudioBound = '1';
  document.addEventListener('click', (e) => {
    const btn = e.target.closest && e.target.closest('.pa-audio-play');
    if (!btn) return;
    e.preventDefault();
    const audio = btn.closest('.pa-audio')?.querySelector('audio');
    if (!audio) return;
    if (audio.paused) {
      document.querySelectorAll('.pa-audio audio').forEach(a => { if (a !== audio && !a.paused) a.pause(); });
      audio.play().catch(() => {});
    } else {
      audio.pause();
    }
  });
  document.addEventListener('input', (e) => {
    const seek = e.target.closest && e.target.closest('.pa-audio-seek');
    if (!seek) return;
    const audio = seek.closest('.pa-audio')?.querySelector('audio');
    if (!audio || !Number.isFinite(audio.duration)) return;
    audio.currentTime = (Number(seek.value) / 1000) * audio.duration;
    seek.style.setProperty('--pa-progress', `${Number(seek.value) / 10}%`);
  });
  // Media events don't bubble, so listen in the capture phase.
  ['timeupdate', 'loadedmetadata', 'durationchange', 'seeked'].forEach(type => {
    document.addEventListener(type, (e) => { if (e.target.tagName === 'AUDIO') updateAudioPlayer(e.target); }, true);
  });
  ['play', 'pause', 'ended'].forEach(type => {
    document.addEventListener(type, (e) => {
      if (e.target.tagName !== 'AUDIO') return;
      const player = e.target.closest('.pa-audio');
      if (player) player.classList.toggle('is-playing', type === 'play');
      updateAudioPlayer(e.target);
    }, true);
  });
}

function isMissingPostColumnError(err) {
  const msg = String(err?.message || '');
  return err?.code === 'PGRST204' || err?.code === '42703' || /plugin_tag|author_daw/.test(msg);
}

async function handleStandalonePostSubmit(e) {
  e.preventDefault();
  const btn = document.getElementById('btnSubmitPost');
  await withSubmitLock('postSubmit', btn, async () => {
    const category = document.getElementById('writeCategorySelect').value;
    const pluginTag = document.getElementById('writePluginTag')?.value.trim() || '';
    const feedbackInfo = readFeedbackInfoFromForm(category);
    const title = document.getElementById('writeTitle').value.trim();
    const editorEl = document.getElementById('writeContentEditor');
    const content = serializeWysiwygEditor(editorEl);

    if (editorUploadsInFlight.size) { showEditorNotice(t('attachWait')); return; }
    if (!content) { editorEl?.focus(); return; }
    if (category === '공지사항' && !isUserAdmin(currentUser)) return;

    if (editingPostId !== null) {
      const key = String(editingPostId);
      // The DAW badge belongs to the post's author: an admin editing someone else's post must not stamp their own DAW on it.
      const prevMeta = sessionPostMeta.get(key) || {};
      const editedPost = rawCommunityPosts.find(p => String(p.id) === key);
      const daw = isPostAuthoredByCurrentUser(editedPost) ? currentUserDaw : prevMeta.daw;
      sessionPostMeta.set(key, { ...prevMeta, editedCategory: category, editedTitle: title, editedContent: content, pluginTag, daw });
      if (supabaseClient) {
        try {
          const numId = !isNaN(Number(editingPostId)) ? Number(editingPostId) : editingPostId;
          const { error: updErr } = await supabaseClient.from('posts').update({ category, title, content, plugin_tag: pluginTag || null, feedback_info: feedbackInfo }).eq('id', numId);
          if (updErr && isMissingFeedbackColumnError(updErr)) await supabaseClient.from('posts').update({ category, title, content, plugin_tag: pluginTag || null }).eq('id', numId);
        } catch (err) {}
      }
      const target = rawCommunityPosts.find(p => String(p.id) === String(editingPostId));
      if (target) { target.category = category; target.title = title; target.content = content; target.plugin_tag = pluginTag || null; target.feedback_info = feedbackInfo; }
      const finishedId = editingPostId;
      editingPostId = null;
      openPostDetail(finishedId);
      return;
    }

    if (!supabaseClient) return;
    const { data: { session } } = await supabaseClient.auth.getSession();
    if (!session) { openModal('loginModal'); return; }
    const user = session.user;
    const nickname = originalNickname || user.user_metadata?.nickname || '@' + user.email.split('@')[0];
    const baseRow = { user_id: user.id, author_nickname: nickname, category, title, content, plugin_tag: pluginTag || null, author_daw: currentUserDaw || null };
    let { data: insertedData, error } = await supabaseClient.from('posts').insert([feedbackInfo ? { ...baseRow, feedback_info: feedbackInfo } : baseRow]).select().maybeSingle();
    // Until the feedback_info column exists, save the post without it.
    if (error && feedbackInfo && isMissingFeedbackColumnError(error)) {
      ({ data: insertedData, error } = await supabaseClient.from('posts').insert([baseRow]).select().maybeSingle());
    }
    if (error) {
      alert(error.message);
    } else {
      if (insertedData && insertedData.id) {
        sessionPostMeta.set(String(insertedData.id), { daw: currentUserDaw, pluginTag });
      }
      showPage('community');
      await fetchCommunityPosts();
    }
  });
}

// delete_my_account() keeps a member's posts and comments but clears user_id and sets this fixed nickname.
const WITHDRAWN_AUTHOR_MARKER = '탈퇴한 회원';
function isWithdrawnAuthor(row) {
  return !!row && !row.user_id && String(row.author_nickname || '').trim() === WITHDRAWN_AUTHOR_MARKER;
}
function getAuthorDisplayName(row) {
  return isWithdrawnAuthor(row) ? t('withdrawnMember') : (row?.author_nickname || '');
}
function isReservedNickname(nickname) {
  return String(nickname || '').trim().replace(/^[@(]+|[)]+$/g, '') === WITHDRAWN_AUTHOR_MARKER;
}

// The signed-in user wrote this post (My Page > 작성글). Unlike isUserOwnerOfPost, admins don't count as
// authors of everyone's posts. Posts carry user_id; the nickname match is only for old rows without one.
function isPostAuthoredByCurrentUser(post) {
  if (!currentUser || !post) return false;
  if (post.user_id) return String(currentUser.id) === String(post.user_id);
  if (!post.author_nickname || isWithdrawnAuthor(post)) return false;
  const emailPrefix = currentUser.email ? currentUser.email.split('@')[0] : '';
  const userNick = originalNickname || currentUser.user_metadata?.nickname || (emailPrefix ? '@' + emailPrefix : '');
  const cleanAuthor = post.author_nickname.replace(/^@/, '');
  return cleanAuthor === userNick.replace(/^@/, '') || (emailPrefix && cleanAuthor === emailPrefix);
}

// May edit / delete this post: its author, or an admin.
function isUserOwnerOfPost(post) {
  if (!currentUser || !post) return false;
  const emailPrefix = currentUser.email ? currentUser.email.split('@')[0] : '';
  const userNick = originalNickname || currentUser.user_metadata?.nickname || (emailPrefix ? '@' + emailPrefix : '');
  if (isUserAdmin(currentUser)) return true;
  if (post.user_id && String(currentUser.id) === String(post.user_id)) return true;
  if (post.author_nickname && !isWithdrawnAuthor(post)) {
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
  const strId = String(post.id);
  if (!skipHistory) recordPostView(post);

  const stats = getPostStats(post);
  const displayCategory = stats.editedCategory || post.category;
  const displayTitle = stats.editedTitle || post.title;
  const displayContent = stats.editedContent || post.content;
  const container = document.getElementById('postDetailContainer');
  const actionBtns = document.getElementById('postDetailActionBtns');
  const locTag = getLocaleTag();
  const dateStr = new Date(post.created_at).toLocaleDateString(locTag, { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  const isMyPost = isUserOwnerOfPost(post);
  const safeId = jsArg(post.id);
  const isScrapped = getScrappedPostIds().includes(strId);

  actionBtns.innerHTML = `
    <button type="button" class="nav-btn" onclick="openReportModal('post', ${safeId}, ${jsArg(displayTitle)})">${escapeHtml(t('btnReport'))}</button>
    ${isMyPost ? `<button type="button" class="nav-btn" onclick="triggerEditCurrentPost(${safeId})">${escapeHtml(t('btnEdit'))}</button>` : ''}
    ${isMyPost ? `<button type="button" class="nav-btn danger-outline-btn" onclick="deletePost(${safeId})">${escapeHtml(t('btnDelete'))}</button>` : ''}
  `;
  container.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.5rem; margin-bottom:1.1rem;">
      <div style="display:flex; align-items:center; flex-wrap:wrap; gap:0.35rem;">
        <span class="comm-category-badge ${getCategoryBadgeClass(displayCategory)}">${escapeHtml(getCategoryDisplayLabel(displayCategory))}</span>
        <span class="comm-author" style="font-size:0.95rem;">${escapeHtml(getAuthorDisplayName(post))}</span>
        ${stats.daw ? `<span class="comm-daw-badge">${escapeHtml(stats.daw)}</span>` : ''}
        ${stats.pluginTag ? `<span class="comm-plugin-tag"># ${escapeHtml(stats.pluginTag)}</span>` : ''}
      </div>
      <div class="post-detail-meta">
        <span>${escapeHtml(t('commViewLabel'))} ${stats.views}</span> · <span>${escapeHtml(dateStr)}</span>
      </div>
    </div>
    ${post.hidden_at ? buildHiddenNoticeHtml('post', post.id) : ''}
    <h2 class="post-detail-title">${escapeHtml(displayTitle)}</h2>
    ${displayCategory === '곡피드백' ? buildFeedbackInfoHtml(post.feedback_info) : ''}
    <div class="post-detail-body"><div class="post-detail-prose">${renderSafeContent(displayContent)}</div></div>
    ${stats.pluginTag ? buildPostRelatedDealHtml(stats.pluginTag) : ''}
    <div class="post-upvote-bar">
      <div style="display:flex; gap:0.55rem; flex-wrap:wrap;">
        <button type="button" id="btnPostUpvote" class="upvote-action-btn ${stats.voted ? 'voted' : ''}" onclick="togglePostUpvote(${safeId})">
          <span>${escapeHtml(t('postUpvoteBtn'))}</span>
          <span id="postUpvoteCountText" style="color:var(--sale-red);">${stats.likes}</span>
        </button>
        <button type="button" id="btnPostScrap" class="upvote-action-btn ${isScrapped ? 'voted' : ''}" onclick="toggleScrapPost(${safeId}, event)">
          ${escapeHtml(isScrapped ? t('commScrappedBadge') : t('postScrapBtn'))}
        </button>
      </div>
      ${t('postHelpfulHint') ? `<span style="font-size:0.8rem; color:var(--text-secondary);">${escapeHtml(t('postHelpfulHint'))}</span>` : ''}
    </div>
  `;
  renderPostComments(post.id);
  showPage('postDetail', skipHistory);
}

function triggerEditCurrentPost(id) {
  const post = rawCommunityPosts.find(p => String(p.id) === String(id));
  if (post) showPostWritePage(post);
}

const postUpvoteInFlight = new Set();

async function togglePostUpvote(postId) {
  const post = rawCommunityPosts.find(p => String(p.id) === String(postId));
  if (!post) return;
  if (!supabaseClient || !currentUser) { if (supabaseClient) openModal('loginModal'); return; }
  const key = String(post.id);
  if (postUpvoteInFlight.has(key)) return;
  postUpvoteInFlight.add(key);
  const wasVoted = likedPostIds.has(key);
  const paint = () => {
    const stats = getPostStats(post);
    document.getElementById('btnPostUpvote')?.classList.toggle('voted', stats.voted);
    const countEl = document.getElementById('postUpvoteCountText');
    if (countEl) countEl.innerText = stats.likes;
  };
  const apply = voted => {
    if (voted) likedPostIds.add(key); else likedPostIds.delete(key);
    post.likes_count = Math.max(0, (Number(post.likes_count) || 0) + (voted ? 1 : -1));
  };
  apply(!wasVoted);
  paint();
  try {
    const { error } = wasVoted
      ? await supabaseClient.from('post_likes').delete().match({ post_id: post.id, user_id: currentUser.id })
      : await supabaseClient.from('post_likes').insert([{ post_id: post.id, user_id: currentUser.id }]);
    if (error) throw error;
  } catch (err) {
    apply(wasVoted);
    paint();
    alert(t('alertSubmitFailed'));
  } finally {
    postUpvoteInFlight.delete(key);
  }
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
  const localList = sessionLocalComments.get(strPostId) || [];
  const merged = [];
  const seen = new Set();
  dbList.concat(localList).forEach(c => {
    const key = String(c.id || c.created_at);
    if (!seen.has(key)) { seen.add(key); merged.push(c); }
  });
  if (badgeEl) badgeEl.innerText = merged.length;
  if (merged.length === 0) {
    listEl.innerHTML = `<div style="padding:1.4rem; text-align:center; color:var(--text-secondary); font-size:0.85rem; background:var(--bg-color); border:1px solid var(--border-color); border-radius:8px;">${escapeHtml(t('commentsEmpty'))}</div>`;
    return;
  }
  const locTag = getLocaleTag();
  // One level of replies: a reply sits under its parent; a reply whose parent is gone is shown as a comment.
  const byId = new Set(merged.map(c => String(c.id)));
  const repliesByParent = new Map();
  const topLevel = [];
  merged.forEach(c => {
    const pid = c.parent_id != null ? String(c.parent_id) : '';
    if (pid && byId.has(pid)) {
      if (!repliesByParent.has(pid)) repliesByParent.set(pid, []);
      repliesByParent.get(pid).push(c);
    } else topLevel.push(c);
  });
  listEl.innerHTML = topLevel.map(c => {
    const replies = repliesByParent.get(String(c.id)) || [];
    const canReply = /^\d+$/.test(String(c.id));
    return `
      <div class="comm-comment-thread">
        ${renderCommentItemHtml(c, strPostId, locTag, false, canReply)}
        ${replies.length ? `<div class="comm-reply-list">${replies.map(r => renderCommentItemHtml(r, strPostId, locTag, true, false)).join('')}</div>` : ''}
        ${canReply ? `<form class="comm-reply-form" id="replyForm_${escapeHtml(String(c.id))}" hidden onsubmit="handleReplySubmit(event, ${jsArg(c.id)})">
          <textarea rows="2" required maxlength="2000" placeholder="${escapeHtml(t('replyPlaceholder'))}"></textarea>
          <div class="comm-reply-form-actions">
            <button type="button" class="nav-btn" onclick="toggleReplyForm(${jsArg(c.id)}, false)">${escapeHtml(t('replyCancel'))}</button>
            <button type="submit" class="btn-buy">${escapeHtml(t('replySubmit'))}</button>
          </div>
        </form>` : ''}
      </div>
    `;
  }).join('');
}

function renderCommentItemHtml(c, strPostId, locTag, isReply, canReply) {
  const cDate = new Date(c.created_at).toLocaleDateString(locTag, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  const emailPrefix = currentUser?.email ? currentUser.email.split('@')[0] : '';
  const userNick = originalNickname || currentUser?.user_metadata?.nickname || (emailPrefix ? '@' + emailPrefix : '');
  const canDelete = currentUser && (isUserAdmin(currentUser) || (c.user_id && String(c.user_id) === String(currentUser.id)) || (c.author_nickname && !isWithdrawnAuthor(c) && c.author_nickname.replace(/^@/, '') === userNick.replace(/^@/, '')));
  const safeCommentId = jsArg(c.id);
  const shortSnippet = String(c.content || '').substring(0, 30);
  return `
      <div class="comm-comment-item${isReply ? ' comm-reply' : ''}" id="comment_${escapeHtml(String(c.id))}">
        <div class="comm-comment-top">
          <div>
            <span class="comm-author" style="font-size:0.86rem;">${escapeHtml(getAuthorDisplayName(c))}</span>
            ${c.author_daw ? `<span class="comm-daw-badge">${escapeHtml(c.author_daw)}</span>` : ''}
            <span style="font-size:0.74rem; color:var(--text-secondary);">${escapeHtml(cDate)}</span>
            ${c.hidden_at ? `<span class="comm-hidden-badge">${escapeHtml(t('hiddenBadge'))}</span>` : ''}
          </div>
          <div style="display:flex; gap:0.35rem;">
            ${c.hidden_at && isUserAdmin(currentUser) ? `<button type="button" class="nav-btn" style="padding:0.2rem 0.58rem; font-size:0.73rem;" onclick="restoreReportedTarget('comment', ${safeCommentId})">${escapeHtml(t('hiddenRestore'))}</button>` : ''}
            ${canReply ? `<button type="button" class="nav-btn" style="padding:0.2rem 0.58rem; font-size:0.73rem;" onclick="toggleReplyForm(${safeCommentId}, true)">${escapeHtml(t('replyBtn'))}</button>` : ''}
            <button type="button" class="nav-btn" style="padding:0.2rem 0.58rem; font-size:0.73rem;" onclick="openReportModal('comment', ${safeCommentId}, ${jsArg(shortSnippet)})">${escapeHtml(t('btnReportShort'))}</button>
            ${canDelete ? `<button type="button" class="nav-btn danger-outline-btn" style="padding:0.2rem 0.58rem; font-size:0.73rem;" onclick="deleteCommentItem(${jsArg(strPostId)}, ${safeCommentId})">${escapeHtml(t('btnDeleteShort'))}</button>` : ''}
          </div>
        </div>
        <div class="comm-comment-body">${renderSafeContent(c.content)}</div>
      </div>
    `;
}

function toggleReplyForm(commentId, show) {
  if (show && !currentUser && supabaseClient) { openModal('loginModal'); return; }
  const form = document.getElementById('replyForm_' + String(commentId));
  if (!form) return;
  form.hidden = !show;
  if (show) form.querySelector('textarea')?.focus();
}

async function handleReplySubmit(e, parentId) {
  e.preventDefault();
  const form = e.currentTarget || e.target;
  const textarea = form.querySelector('textarea');
  const btn = form.querySelector('button[type="submit"]');
  await withSubmitLock('replySubmit', btn, async () => {
    const content = (textarea?.value || '').trim();
    if (!content) return;
    const ok = await insertCommentForOpenPost(content, parentId);
    if (ok) await renderPostComments(currentOpenPostId);
  });
}

// Saves a comment (or a reply, with parentId) on the open post. Returns false when it could not be saved.
async function insertCommentForOpenPost(content, parentId = null) {
  if (!currentUser && supabaseClient) { openModal('loginModal'); return false; }
  if (currentOpenPostId === null) return false;
  const strPostId = String(currentOpenPostId);
  const emailPrefix = currentUser?.email ? currentUser.email.split('@')[0] : 'producer';
  const nickname = originalNickname || currentUser?.user_metadata?.nickname || '@' + emailPrefix;
  const row = { user_id: currentUser?.id, author_nickname: nickname, author_daw: currentUserDaw, content };
  if (parentId != null) row.parent_id = Number(parentId);
  if (supabaseClient && currentUser) {
    try {
      const numPostId = !isNaN(Number(currentOpenPostId)) ? Number(currentOpenPostId) : currentOpenPostId;
      const { data, error } = await supabaseClient.from('comments').insert([{ post_id: numPostId, ...row }]).select().maybeSingle();
      if (!error && data) return true;
      // A reply that the database refuses is not kept locally: it would look posted but vanish on reload.
      if (parentId != null) { alert(t('replyFailed')); return false; }
    } catch (err) {
      if (parentId != null) { alert(t('replyFailed')); return false; }
    }
  }
  const existing = sessionLocalComments.get(strPostId) || [];
  existing.push({ id: 'local_' + Date.now(), post_id: currentOpenPostId, ...row, user_id: currentUser?.id || 'local', created_at: new Date().toISOString() });
  sessionLocalComments.set(strPostId, existing);
  return true;
}

async function handleCommentSubmit(e) {
  e.preventDefault();
  if (!currentUser && supabaseClient) { openModal('loginModal'); return; }
  if (currentOpenPostId === null) return;
  const btn = document.getElementById('btnSubmitComment');
  await withSubmitLock('commentSubmit', btn, async () => {
    const inputEl = document.getElementById('commentInputText');
    const content = inputEl.value.trim();
    if (!content) return;
    await insertCommentForOpenPost(content, null);
    inputEl.value = '';
    await renderPostComments(currentOpenPostId);
  });
}

async function deleteCommentItem(postId, commentId) {
  if (!confirm(t('confirmDelete'))) return;
  const strPostId = String(postId);
  if (sessionLocalComments.has(strPostId)) {
    sessionLocalComments.set(strPostId, sessionLocalComments.get(strPostId).filter(c => String(c.id) !== String(commentId)));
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
  if (!confirm(t('confirmDelete'))) return;
  sessionDeletedPosts.add(String(id));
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
  updateScrappedPostCountBadge();
  showPage('community');
  renderCommunityPosts();
}

/* ============================================================================
   [SECTION 08-G] 회원 음악 장르 (sign-up / My Page badges, genre-based recommendations)
   Ids and the matching rules live in genre-profile.js (window.PlugAzitGenres).
   ============================================================================ */
function genreApi() { return window.PlugAzitGenres || null; }

// Toggle badges grouped by genre family. The picked state is in aria-pressed, read back by getPickedGenres.
function renderGenrePicker(containerId, selected) {
  const box = document.getElementById(containerId);
  const api = genreApi();
  if (!box || !api) return;
  const picked = new Set(api.normalizeGenres(selected));
  box.innerHTML = api.GROUPS.map(group => {
    const chips = api.GENRES.filter(x => x.group === group.id).map(x => {
      const on = picked.has(x.id);
      return `<button type="button" class="genre-chip${on ? ' active' : ''}" data-genre="${escapeHtml(x.id)}" aria-pressed="${on ? 'true' : 'false'}" onclick="toggleGenreChip(this)">${escapeHtml(api.genreLabel(x.id, currentLocale))}</button>`;
    }).join('');
    return `<div class="genre-group"><div class="genre-group-label">${escapeHtml(api.groupLabel(group.id, currentLocale))}</div><div class="genre-chip-row">${chips}</div></div>`;
  }).join('');
}

function toggleGenreChip(btn) {
  const on = btn.getAttribute('aria-pressed') !== 'true';
  btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  btn.classList.toggle('active', on);
}

function getPickedGenres(containerId) {
  const box = document.getElementById(containerId);
  const api = genreApi();
  if (!box || !api) return [];
  return api.normalizeGenres(Array.from(box.querySelectorAll('.genre-chip[aria-pressed="true"]')).map(b => b.dataset.genre));
}

// Labels follow the site language: redraw the pickers, keeping what is picked now.
function refreshGenrePickers() {
  ['signupGenrePicker', 'myPageGenrePicker'].forEach(id => {
    const box = document.getElementById(id);
    if (box && box.childElementCount) renderGenrePicker(id, getPickedGenres(id));
  });
}

// The member's own genres. favorite_genres is not readable from the browser for other members, so this
// asks get_my_favorite_genres(); before that function exists it falls back to reading the own row.
async function loadMyGenres() {
  const api = genreApi();
  if (!supabaseClient || !currentUser || !api) { currentUserGenres = []; return currentUserGenres; }
  try {
    let list = null;
    const { data, error } = await supabaseClient.rpc('get_my_favorite_genres');
    if (!error) list = data;
    else {
      const res = await supabaseClient.from('profiles').select('favorite_genres').eq('id', currentUser.id).maybeSingle();
      list = res.data?.favorite_genres;
    }
    currentUserGenres = api.normalizeGenres(list || []);
  } catch (e) {}
  return currentUserGenres;
}

// Line above the deal list: one underlined "관심장르" link to the genre picker on My Page (owner, 2026-12-27:
// "simpler wording"). The order itself follows the member's genres; with none picked nothing moves.
function renderGenreRecoHint(active) {
  const el = document.getElementById('genreRecoHint');
  if (!el) return;
  if (!currentUser || !genreApi() || !active) { el.hidden = true; el.innerHTML = ''; return; }
  el.innerHTML = `<button type="button" class="genre-reco-link" onclick="openGenreSettings()">${escapeHtml(t('genreRecoLink'))}</button>`;
  el.hidden = false;
}

function openGenreSettings() {
  showPage('mypage');
  const tab = document.querySelector('#myPageView .cat-chip[data-i18n="mpTabProfile"]');
  switchMyPageTab('profile', tab);
  // draw the badges right away from what is known; initMyPageData redraws them from the account
  if (!document.getElementById('myPageGenrePicker')?.childElementCount) renderGenrePicker('myPageGenrePicker', currentUserGenres);
  setTimeout(() => document.getElementById('myPageGenrePicker')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 80);
}

// Admin: how many members picked each genre (admin_genre_stats(), admins only).
async function renderAdminGenreStats() {
  const box = document.getElementById('adminGenreStats');
  const api = genreApi();
  if (!box || !supabaseClient || !isUserAdmin(currentUser)) return;
  box.textContent = '…';
  const { data, error } = await supabaseClient.rpc('admin_genre_stats');
  if (error) { box.textContent = error.message; return; }
  const rows = Array.isArray(data) ? data : [];
  const totals = rows.find(r => r.genre === '_total') || {};
  const list = rows.filter(r => r.genre !== '_total');
  const members = Number(totals.members) || 0;
  const withGenres = Number(totals.with_genres) || 0;
  const max = Math.max(1, ...list.map(r => Number(r.members) || 0));
  const head = `<p class="admin-genre-summary">전체 회원 ${members}명 · 장르를 고른 회원 ${withGenres}명${members ? ` (${Math.round(withGenres / members * 100)}%)` : ''}</p>`;
  if (!list.length) { box.innerHTML = head + '<p class="admin-genre-summary">아직 장르를 고른 회원이 없습니다.</p>'; return; }
  box.innerHTML = head + list.map(r => {
    const n = Number(r.members) || 0;
    const label = api ? api.genreLabel(r.genre, 'ko') : r.genre;
    const share = withGenres ? Math.round(n / withGenres * 100) : 0;
    return `<div class="admin-genre-row"><span class="admin-genre-name">${escapeHtml(label)}</span><span class="admin-genre-bar"><span style="width:${(n / max * 100).toFixed(1)}%"></span></span><span class="admin-genre-count">${n}명 · ${share}%</span></div>`;
  }).join('');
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
  if (tabName === 'activity') pullLatestCloudPreferences(true).then(() => fetchMyActivityPosts());
}

async function initMyPageData() {
  if (!supabaseClient) return;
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
    renderGenrePicker('myPageGenrePicker', await loadMyGenres());
    if (document.getElementById('mpTabActivity')?.style.display !== 'none') fetchMyActivityPosts();
  } catch (err) {}
}

function onNicknameInputChanged() {
  const inputVal = document.getElementById('myPageNickname').value.trim();
  const msgEl = document.getElementById('nicknameCheckMsg');
  const saveBtn = document.getElementById('btnSaveProfile');
  if (inputVal === originalNickname) {
    isNicknameVerified = true;
    msgEl.innerText = '';
    saveBtn.disabled = false; saveBtn.style.opacity = '1'; saveBtn.style.cursor = 'pointer';
  } else {
    isNicknameVerified = false;
    msgEl.style.color = 'var(--sale-red)';
    msgEl.innerText = t('btnCheckDup');
    saveBtn.disabled = true; saveBtn.style.opacity = '0.5'; saveBtn.style.cursor = 'not-allowed';
  }
}

async function checkNicknameDuplicate() {
  const nickname = document.getElementById('myPageNickname').value.trim();
  const msgEl = document.getElementById('nicknameCheckMsg');
  const saveBtn = document.getElementById('btnSaveProfile');
  if (!nickname) return;
  if (isReservedNickname(nickname)) {
    isNicknameVerified = false;
    msgEl.style.color = 'var(--sale-red)';
    msgEl.innerText = t('alertNickReserved');
    saveBtn.disabled = true; saveBtn.style.opacity = '0.5'; saveBtn.style.cursor = 'not-allowed';
    return;
  }
  if (nickname === originalNickname || !supabaseClient) {
    isNicknameVerified = true;
    msgEl.style.color = 'var(--text-primary)';
    msgEl.innerText = t('alertNickAvailable');
    saveBtn.disabled = false; saveBtn.style.opacity = '1'; saveBtn.style.cursor = 'pointer';
    return;
  }
  const { data } = await supabaseClient.from('profiles').select('id').eq('nickname', nickname).maybeSingle();
  if (data) {
    isNicknameVerified = false;
    msgEl.style.color = 'var(--sale-red)';
    msgEl.innerText = t('alertNickUnavailable');
    saveBtn.disabled = true; saveBtn.style.opacity = '0.5'; saveBtn.style.cursor = 'not-allowed';
  } else {
    isNicknameVerified = true;
    msgEl.style.color = 'var(--text-primary)';
    msgEl.innerText = t('alertNickAvailable');
    saveBtn.disabled = false; saveBtn.style.opacity = '1'; saveBtn.style.cursor = 'pointer';
  }
}

async function handleProfileUpdateSubmit(e) {
  e.preventDefault();
  const saveBtn = document.getElementById('btnSaveProfile');
  await withSubmitLock('profileUpdate', saveBtn, async () => {
    const nickname = document.getElementById('myPageNickname').value.trim();
    const main_daw = document.getElementById('myPageDaw').value;
    const favorite_genres = getPickedGenres('myPageGenrePicker');
    currentUserDaw = main_daw;
    try { localStorage.setItem('plugazit_user_daw', main_daw); } catch (err) {}
    if (!isNicknameVerified || !supabaseClient) return;
    const { data: { session } } = await supabaseClient.auth.getSession();
    if (!session) return;
    // The profile row is created at sign-up (handle_new_user); email is not readable or written from the browser.
    const { error } = await supabaseClient.from('profiles').update({ nickname, main_daw, favorite_genres, updated_at: new Date() }).eq('id', session.user.id);
    if (error) alert(error.message);
    else { originalNickname = nickname; currentUserGenres = favorite_genres; renderDeals(); alert(t('alertSaved')); }
  });
}

// Leaked-password check (pwned-password.js). Returns true when the password is known to be leaked
// and the user was told; if the check cannot run (offline, blocked), it lets the user continue.
async function isPasswordLeaked(password) {
  if (!window.PlugAzitPwned) return false;
  const result = await window.PlugAzitPwned.checkPassword(password);
  if (result.status === 'pwned') { alert(t('alertPwnedPassword')); return true; }
  return false;
}

async function handlePasswordChangeSubmit(e) {
  e.preventDefault();
  const btn = document.getElementById('btnChangePw');
  await withSubmitLock('pwChange', btn, async () => {
    const curPassword = document.getElementById('currentPassword').value;
    const newPassword = document.getElementById('newPassword').value;
    const confirmNewPw = document.getElementById('confirmNewPassword').value;
    if (!curPassword || newPassword !== confirmNewPw || newPassword.length < 6 || !supabaseClient) return;
    if (currentUser?.email) {
      const { error: reauthErr } = await supabaseClient.auth.signInWithPassword({
        email: currentUser.email,
        password: curPassword
      });
      if (reauthErr) { alert(reauthErr.message); return; }
    }
    if (await isPasswordLeaked(newPassword)) return;
    const { error } = await supabaseClient.auth.updateUser({ password: newPassword });
    if (error) alert(error.message);
    else { e.target.reset(); alert(t('alertSaved')); }
  });
}

// 회원 탈퇴: the button opens a confirm window, and the account goes only after the member types the confirm word.
function openAccountDeleteModal() {
  if (!currentUser) { openModal('loginModal'); return; }
  const input = document.getElementById('accountDeleteConfirmInput');
  if (input) input.value = '';
  fillAccountDeleteConfirmText();
  openModal('accountDeleteModal');
  setTimeout(() => input?.focus(), 60);
}

// The confirm word, its label and the placeholder follow the current language (also when it changes while open).
function fillAccountDeleteConfirmText() {
  const input = document.getElementById('accountDeleteConfirmInput');
  const label = document.getElementById('accountDeleteConfirmLabel');
  const word = t('deleteConfirmWord');
  if (label) label.textContent = t('deleteConfirmLabel').replace('{word}', word);
  if (input) input.placeholder = word;
  onAccountDeleteConfirmInput();
}

function isAccountDeleteConfirmed() {
  const input = document.getElementById('accountDeleteConfirmInput');
  return !!input && input.value.trim().toLowerCase() === t('deleteConfirmWord').toLowerCase();
}

function onAccountDeleteConfirmInput() {
  const btn = document.getElementById('btnAccountDeleteConfirm');
  if (btn) btn.disabled = !isAccountDeleteConfirmed();
}

// Things this browser keeps for the signed-in member; cleared so nothing of theirs stays after deletion.
function clearLocalMemberData() {
  try {
    [SAVED_DEALS_STORAGE_KEY, SCRAPPED_POSTS_STORAGE_KEY, PREFS_UPDATED_AT_KEY, 'plugazit_user_daw'].forEach(k => localStorage.removeItem(k));
    localStorage.removeItem(getCurrentCartStorageKey());
  } catch (err) {}
}

async function handleAccountDeleteRequest(e) {
  if (e) e.preventDefault();
  if (!isAccountDeleteConfirmed() || !supabaseClient) return;
  const btn = document.getElementById('btnAccountDeleteConfirm');
  await withSubmitLock('accountDelete', btn, async () => {
    try {
      const { data: { session } } = await supabaseClient.auth.getSession();
      if (!session) { closeModal('accountDeleteModal'); openModal('loginModal'); return; }
      // Server side (delete_my_account): the caller's own login account and profile, likes, reports and
      // inquiries are deleted; their posts and comments stay with the author shown as "탈퇴한 회원".
      const { error } = await supabaseClient.rpc('delete_my_account');
      if (error) { alert(error.message); return; }
      clearLocalMemberData();
      await supabaseClient.auth.signOut();
      alert(t('alertAccountDeleted'));
      location.reload();
    } catch (err) {
      alert(err?.message || String(err));
    }
  });
}

async function fetchMyActivityPosts() {
  const savedDealsEl = document.getElementById('mySavedDealsList');
  const listEl = document.getElementById('myActivityList');
  const scrapEl = document.getElementById('myScrappedList');
  const scrappedIds = getScrappedPostIds();
  const savedDealIds = getSavedDealIds();
  const locTag = getLocaleTag();

  if (savedDealsEl) {
    const mySavedDeals = dealsData.filter(d => !isDealExpired(d) && savedDealIds.includes(String(d.id)) && !sessionDeletedDeals.has(String(d.id)));
    savedDealsEl.innerHTML = mySavedDeals.length === 0
      ? `<p style="color:var(--text-secondary); text-align:center; padding: 1.5rem;">${escapeHtml(t('mpNoSavedDeals'))}</p>`
      : mySavedDeals.map(d => {
          const safeDealId = jsArg(d.id);
          const effectivePrice = isFreeDealItem(d) ? 0 : d.discountPrice;
          return `
            <div class="comm-card" style="display:flex; justify-content:space-between; align-items:center; gap:0.85rem; flex-wrap:nowrap;" onclick="openDealDetailModal(${safeDealId})">
              <div style="min-width:0; flex:1;">
                <div style="display:flex; align-items:center; gap:0.4rem; flex-wrap:wrap;">
                  <span class="brand-name">${escapeHtml(d.brand)}</span>
                  <span class="tag-badge tag-discount">${escapeHtml(getDealBadgeLabel(d))}</span>
                </div>
                <h4 style="margin:0.3rem 0 0.15rem 0; font-size:1.02rem; font-weight:700; word-break:keep-all;">${escapeHtml(d.title)}</h4>
                <p style="font-size:0.84rem; color:var(--sale-red); font-weight:600;">${escapeHtml(formatPrimaryPriceText(effectivePrice, currentCurrency))}</p>
              </div>
              <button type="button" class="nav-btn danger-outline-btn" style="padding:0.38rem 0.72rem; font-size:0.76rem; white-space:nowrap; flex-shrink:0;" onclick="toggleSaveDeal(${safeDealId}, event)">${escapeHtml(t('mpSavedRemove'))}</button>
            </div>
          `;
        }).join('');
  }

  if (rawCommunityPosts.length === 0) await fetchCommunityPosts();

  const myPosts = rawCommunityPosts.filter(p => isPostAuthoredByCurrentUser(p) && !sessionDeletedPosts.has(String(p.id)));
  if (listEl) {
    listEl.innerHTML = myPosts.length === 0
      ? `<p style="color:var(--text-secondary); text-align:center; padding: 1.5rem;">${escapeHtml(t('mpNoPosts'))}</p>`
      : myPosts.map(p => {
          const safeId = jsArg(p.id);
          const stats = getPostStats(p);
          return `<div class="comm-card" onclick="openPostDetail(${safeId})"><span class="comm-category-badge ${getCategoryBadgeClass(stats.editedCategory || p.category)}">${escapeHtml(getCategoryDisplayLabel(stats.editedCategory || p.category))}</span><h4 style="margin:0.35rem 0; font-size:1rem; font-weight:600;">${escapeHtml(stats.editedTitle || p.title)}</h4><p style="font-size:0.8rem; color:var(--text-secondary);">${escapeHtml(new Date(p.created_at).toLocaleDateString(locTag))} · ${escapeHtml(t('commUpvoteLabel'))} ${stats.likes} · ${escapeHtml(t('commViewLabel'))} ${stats.views}</p></div>`;
        }).join('');
  }

  if (scrapEl) {
    const myScrapped = rawCommunityPosts.filter(p => scrappedIds.includes(String(p.id)) && !sessionDeletedPosts.has(String(p.id)));
    scrapEl.innerHTML = myScrapped.length === 0
      ? `<p style="color:var(--text-secondary); text-align:center; padding: 1.5rem;">${escapeHtml(t('mpNoScraps'))}</p>`
      : myScrapped.map(p => {
          const safeId = jsArg(p.id);
          const stats = getPostStats(p);
          return `<div class="comm-card" onclick="openPostDetail(${safeId})"><span class="comm-category-badge ${getCategoryBadgeClass(stats.editedCategory || p.category)}">${escapeHtml(getCategoryDisplayLabel(stats.editedCategory || p.category))}</span><span class="comm-author">${escapeHtml(getAuthorDisplayName(p))}</span><h4 style="margin:0.35rem 0; font-size:1rem; font-weight:600;">${escapeHtml(stats.editedTitle || p.title)}</h4></div>`;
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
    await pullLatestCloudPreferences(true);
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
    await loadMyGenres();
    renderDeals();
  } else if (currentUserGenres.length) {
    currentUserGenres = [];
    renderDeals();
  }
}

function updateUIAuthStatus(user) {
  currentUser = user;
  document.getElementById('authNav').style.display = user ? 'none' : 'flex';
  document.getElementById('userNav').style.display = user ? 'flex' : 'none';
  const adminBtn = document.getElementById('navAdminBtn');
  const isAdmin = isUserAdmin(user);
  if (adminBtn) adminBtn.style.display = isAdmin ? 'block' : 'none';
  if (!isAdmin && currentActivePage === 'admin') showPage('deals', true);
  updateCartCountBadge();
  loadCommentNotifications();
}

async function handleLoginSubmit(e) {
  e.preventDefault();
  const btn = document.getElementById('btnLoginSubmit');
  await withSubmitLock('login', btn, async () => {
    const email = document.getElementById('loginEmail').value.trim();
    const password = document.getElementById('loginPassword').value;
    if (!supabaseClient) return;
    const { error } = await supabaseClient.auth.signInWithPassword({ email, password });
    if (error) alert(error.message);
    else { closeModal('loginModal'); await checkUserSession(); }
  });
}

// Sign-up runs in two steps: account details and terms first, then genre tags (optional, 건너뛰기 or 완료).
function showSignupStep(step) {
  const account = document.getElementById('signupStepAccount');
  const genres = document.getElementById('signupStepGenres');
  if (!account || !genres) return;
  const toGenres = step === 'genres';
  account.hidden = toGenres;
  genres.hidden = !toGenres;
  if (toGenres) {
    const picker = document.getElementById('signupGenrePicker');
    if (picker && !picker.childElementCount) renderGenrePicker('signupGenrePicker', []);
    if (picker) picker.scrollTop = 0;
    document.getElementById('btnSignupSubmit')?.focus({ preventScroll: true });
  }
}

// After sign-up nothing in the header should stay lit: drop focus left on a sign-up control and any
// press animation still held on the header 회원가입 button.
function clearSignupButtonState() {
  const focused = document.activeElement;
  if (focused && focused !== document.body && (focused.closest('#signupModal') || focused.matches('.signup-nav-btn'))) focused.blur();
  document.querySelectorAll('.signup-nav-btn').forEach(btn => {
    if (btn._softPress) { btn._softPress.cancel(); btn._softPress = null; }
    btn.blur();
  });
}

// Step 1 (다음): the checks that can fail on the account details run here, so nobody picks genres and then hits them.
async function handleSignupSubmit(e) {
  e.preventDefault();
  const btn = document.getElementById('btnSignupNext');
  await withSubmitLock('signup', btn, async () => {
    const nickname = document.getElementById('signupNickname').value.trim();
    const password = document.getElementById('signupPassword').value;
    if (!supabaseClient) return;
    if (isReservedNickname(nickname)) { alert(t('alertNickReserved')); return; }

    // A taken email is caught by signUp in step 2 (no identities returned); emails are not readable from the browser.
    try {
      const { data: existingNick } = await supabaseClient.from('profiles').select('id').eq('nickname', nickname).maybeSingle();
      if (existingNick) { alert(t('alertNickUnavailable')); return; }
    } catch (err) {}

    if (await isPasswordLeaked(password)) return;
    showSignupStep('genres');
  });
}

// Step 2: 완료 sends the picked genres, 건너뛰기 sends none. Either way the account is created.
async function finishSignup(skipGenres) {
  const btn = document.getElementById(skipGenres ? 'btnSignupSkip' : 'btnSignupSubmit');
  const other = document.getElementById(skipGenres ? 'btnSignupSubmit' : 'btnSignupSkip');
  if (other) other.disabled = true;
  try {
    await withSubmitLock('signup', btn, async () => {
      const nickname = document.getElementById('signupNickname').value.trim();
      const email = document.getElementById('signupEmail').value.trim().toLowerCase();
      const password = document.getElementById('signupPassword').value;
      if (!supabaseClient) return;
      // Step 1 must still be valid (it is hidden, so the browser will not check it on its own).
      const form = document.getElementById('signupForm');
      if (form && !form.checkValidity()) { showSignupStep('account'); form.reportValidity(); return; }

      // Picked genres go with the sign-up; handle_new_user() copies the known ids into profiles.favorite_genres.
      const favorite_genres = skipGenres ? [] : getPickedGenres('signupGenrePicker');
      const { data, error } = await supabaseClient.auth.signUp({ email, password, options: { data: { nickname, favorite_genres } } });
      if (error) { alert(error.message); return; }
      if (data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        alert(t('alertEmailExists'));
        showSignupStep('account');
        document.getElementById('signupEmail')?.focus();
        return;
      }
      closeModal('signupModal');
      clearSignupButtonState();
      if (form) form.reset();
      renderGenrePicker('signupGenrePicker', []);
      showSignupStep('account');
      alert(t('alertSubmitted'));
    });
  } finally {
    if (other) other.disabled = false;
  }
}

async function handleResetPasswordSubmit(e) {
  e.preventDefault();
  const email = document.getElementById('resetEmail').value.trim();
  if (!supabaseClient) return;
  const { error } = await supabaseClient.auth.resetPasswordForEmail(email, { redirectTo: 'https://www.plugazit.com' });
  if (error) alert(error.message);
  else { closeModal('resetPwModal'); alert(t('alertSubmitted')); }
}

async function handleRecoveryPasswordSubmit(e) {
  e.preventDefault();
  const btn = document.getElementById('btnRecoveryPwSubmit');
  await withSubmitLock('pwRecovery', btn, async () => {
    const newPassword = document.getElementById('recoveryNewPassword').value;
    const confirmPw = document.getElementById('recoveryConfirmPassword').value;
    if (!supabaseClient || newPassword.length < 6) return;
    if (newPassword !== confirmPw) { alert(t('alertPwMismatch')); return; }
    if (await isPasswordLeaked(newPassword)) return;
    const { error } = await supabaseClient.auth.updateUser({ password: newPassword });
    if (error) { alert(error.message); return; }
    passwordRecoveryPending = false;
    e.target.reset();
    closeModal('recoveryPwModal');
    alert(t('alertPwChanged'));
    await checkUserSession();
  });
}

async function handleFindEmailSubmit(e) {
  e.preventDefault();
  const nickname = document.getElementById('findNickname').value.trim();
  if (!supabaseClient) return;
  // The database returns only the masked address (find_email_hint); the full email never reaches the browser.
  const { data: masked, error } = await supabaseClient.rpc('find_email_hint', { p_nickname: nickname });
  if (error || !masked) alert(t('alertNotFound'));
  else {
    alert(masked);
    closeModal('findEmailModal');
  }
}

async function handleLogout() {
  if (supabaseClient) await supabaseClient.auth.signOut();
  location.reload();
}

async function handleDealSubmit(e) {
  if (e && typeof e.preventDefault === "function") e.preventDefault();
  try {
    if (typeof submitLocks !== "undefined" && submitLocks && submitLocks["dealSubmit"]) {
      delete submitLocks["dealSubmit"];
    }
  } catch {}
  if (supabaseClient && !isUserAdmin(currentUser)) { alert("관리자 권한이 없습니다. 관리자 계정으로 로그인해 주세요."); return; }
  const btn = document.getElementById('btnSubmitDeal');
  await withSubmitLock('dealSubmit', btn, async () => {
    const rawBrand = document.getElementById('dealBrand').value.trim();
    const title = document.getElementById('dealTitle').value.trim();
    const brand = resolveManufacturerBrand(rawBrand, title);
    const cat = document.getElementById('dealMainCat').value;
    const sub = document.getElementById('dealSubCat')?.value.trim() || "전체";
    const orig = parseFloat(document.getElementById('dealOrigPrice').value) || 0;
    const disc = parseFloat(document.getElementById('dealDiscPrice').value) || 0;
    const storeUrl = document.getElementById('dealUrl').value.trim();
    if (!parseSafeHttpUrl(storeUrl)) return;
    let customImg = document.getElementById('dealImgUrl')?.value.trim() || "";
    const ytInput = document.getElementById('dealYoutubeInput')?.value.trim() || "";
    const isFree = disc === 0;
    const rateNum = orig > 0 ? (isFree ? 100 : computeDisplayDiscountRate(orig, disc)) : (isFree ? 100 : 0);
    const rateStr = isFree ? "100% FREE" : `${rateNum}% OFF`;
    const defaults = buildDefaultSeasonalityAndHistory(orig, disc, rateNum);
    const expiresAtIso = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();

    if (!isValidProductImageUrl(customImg, { brand, title }) && parseSafeHttpUrl(storeUrl)) {
      const autoFetched = await fetchOfficialProductImage(storeUrl, { brand, title });
      if (autoFetched) customImg = autoFetched;
    }

    if (editingDealId !== null) {
      const existingIdx = dealsData.findIndex(d => String(d.id) === String(editingDealId));
      const existingDeal = existingIdx >= 0 ? dealsData[existingIdx] : null;
      if (supabaseClient && existingDeal && existingDeal.dbRowId) {
        const { data: { session } } = await supabaseClient.auth.getSession();
        if (!session || !isUserAdmin(session.user)) { alert("관리자 세션이 만료되었거나 권한이 없습니다. 다시 로그인해 주세요."); return; }
        const { error } = await supabaseClient
          .from('deals')
          .update({
            brand,
            title,
            category: mapUiCategoryToDbCategory(cat, `${brand} ${title}`),
            original_price: orig,
            sale_price: disc,
            discount_rate: rateNum,
            is_free: isFree,
            is_active: true,
            affiliate_url: storeUrl,
            image_url: isValidProductImageUrl(customImg) ? customImg : null,
            youtube_id: ytInput || null,
            updated_at: new Date().toISOString()
          })
          .eq('id', existingDeal.dbRowId);
        if (error) { alert(error.message); return; }
      }

      if (existingIdx >= 0) {
        dealsData[existingIdx] = {
          ...existingDeal,
          brand,
          title,
          cat,
          sub,
          original: orig,
          discountPrice: disc,
          isFree,
          discountRateNum: rateNum,
          discountRate: rateStr,
          storeUrl,
          imgUrl: isValidProductImageUrl(customImg) ? customImg : "",
          ytQuery: ytInput || `${brand} ${title}`.trim(),
          priceHistory: buildOrAppendPriceHistory
            ? buildOrAppendPriceHistory(existingDeal.priceHistory, { original_price: orig, sale_price: disc, is_free: isFree }, new Date().toISOString().slice(0, 10))
            : (existingDeal.priceHistory || defaults.priceHistory)
        };
      }

      resetDealEditorState();
      updateSavedDealCountBadge();
      updateCartCountBadge();
      renderDeals();
      e.target.reset();
      showPage('deals');
      return;
    }

    let insertedRowId = null;
    if (supabaseClient) {
      const { data: { session } } = await supabaseClient.auth.getSession();
        if (!session || !isUserAdmin(session.user)) { alert("관리자 세션이 만료되었거나 권한이 없습니다. 다시 로그인해 주세요."); return; }
      const { data, error } = await supabaseClient.from('deals').insert([{
        brand, title, cat, sub, description: "", original_price: orig, discount_price: disc,
        store_url: storeUrl, img_url: isValidProductImageUrl(customImg) ? customImg : null, youtube_id: ytInput || null, days_left: 14,
        expires_at: isFree ? null : expiresAtIso, is_active: true, is_free: isFree,
        seasonality: null, price_history: defaults.priceHistory, created_by: session.user.id
      }]).select().maybeSingle();
      if (error) { alert(error.message); return; }
      if (data && data.id) insertedRowId = data.id;
    }

    dealsData.unshift({
      id: insertedRowId ? `db_${insertedRowId}` : (dealsData.length + 1), dbRowId: insertedRowId,
      brand, title, cat, sub, desc: "", original: orig, discountPrice: disc, isFree, discountRateNum: rateNum, discountRate: rateStr,
      storeUrl, daysLeft: isFree ? 99 : 14, expiresAt: isFree ? null : expiresAtIso, isActive: true,
      imgUrl: isValidProductImageUrl(customImg) ? customImg : "", backupImgUrl: "",
      ytQuery: ytInput || `${brand} ${title}`.trim(),
      bestSeasonLabel: defaults.bestSeasonLabel, seasonality: null, priceHistory: defaults.priceHistory
    });
    updateSavedDealCountBadge();
    updateCartCountBadge();
    renderDeals();
    e.target.reset();
    showPage('deals');
  });
}

function openReportModal(targetType, targetId, targetTitle) {
  if (!currentUser && supabaseClient) { openModal('loginModal'); return; }
  currentReportTarget = { targetType, targetId, targetTitle };
  const summaryEl = document.getElementById('reportTargetSummary');
  if (summaryEl) summaryEl.innerText = targetTitle;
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
      let failed = false;
      try {
        const { error } = await supabaseClient.from('reports').insert([{
          target_type: newReport.targetType, target_id: String(newReport.targetId),
          post_id: newReport.postId !== null && newReport.postId !== undefined ? String(newReport.postId) : null,
          target_title: newReport.targetTitle, reason: newReport.reason, detail: newReport.detail,
          reporter_email: newReport.reporterEmail, reporter_id: currentUser.id
        }]);
        failed = Boolean(error);
      } catch (err) { failed = true; }
      if (failed) { alert(t('alertSubmitFailed')); return; }
    } else {
      sessionLocalReports.unshift(newReport);
    }
    closeModal('reportModal');
    alert(t('alertSubmitted'));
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
      let failed = false;
      try {
        const { error } = await supabaseClient.from('inquiries').insert([{
          category: newInquiry.category, reply_email: newInquiry.replyEmail,
          title: newInquiry.title, content: newInquiry.content, user_nickname: newInquiry.userNickname,
          user_id: currentUser ? currentUser.id : null
        }]);
        failed = Boolean(error);
      } catch (err) { failed = true; }
      if (failed) { alert(t('alertSubmitFailed')); return; }
    } else {
      sessionLocalInquiries.unshift(newInquiry);
    }
    closeModal('inquiryModal');
    alert(t('alertSubmitted'));
  });
}

async function renderAdminDashboard() {
  if (!isUserAdmin(currentUser)) return;
  renderAdminGenreStats();
  await fetchCommunityPosts();
  await fetchAllCommentsSummary();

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
          if (!seen.has(key)) reports.push({ id: key, dbId: r.id, targetType: r.target_type || 'post', targetId: /^\d+$/.test(String(r.target_id)) ? Number(r.target_id) : r.target_id, postId: /^\d+$/.test(String(r.post_id || '')) ? Number(r.post_id) : (r.post_id || null), targetTitle: r.target_title || '', reason: r.reason || '', detail: r.detail || '', reporterEmail: r.reporter_email || '', created_at: r.created_at });
        });
      }
    } catch (e) {}
    try {
      const { data: dbInq } = await supabaseClient.from('inquiries').select('*').order('created_at', { ascending: false });
      if (dbInq) {
        const seen = new Set(inquiries.map(i => String(i.id)));
        dbInq.forEach(i => {
          const key = 'db_inq_' + i.id;
          if (!seen.has(key)) inquiries.push({ id: key, dbId: i.id, category: i.category || '문의', replyEmail: i.reply_email || '', title: i.title || '', content: i.content || '', userNickname: i.user_nickname || '', created_at: i.created_at });
        });
      }
    } catch (e) {}
  }

  const repCountEl = document.getElementById('adminReportCount');
  const inqCountEl = document.getElementById('adminInquiryCount');
  if (repCountEl) repCountEl.innerText = reports.length;
  if (inqCountEl) inqCountEl.innerText = inquiries.length;

  const locTag = getLocaleTag();

  if (reportsEl) {
    reportsEl.innerHTML = reports.length === 0
      ? `<div style="padding:1.2rem; text-align:center; color:var(--text-secondary); font-size:0.84rem;">0</div>`
      : reports.map(r => {
          const safeTargetId = jsArg(r.targetId);
          const safePostId = r.postId ? jsArg(r.postId) : safeTargetId;
          return `<div class="admin-ticket-card"><div class="admin-ticket-top"><span class="tag-badge tag-discount">${escapeHtml(r.reason)}</span><span style="font-size:0.74rem; color:var(--text-secondary);">${escapeHtml(new Date(r.created_at).toLocaleDateString(locTag))}</span></div><div style="font-size:0.88rem; font-weight:600; margin:0.35rem 0;">${escapeHtml(r.targetTitle)}</div>${r.detail ? `<div style="font-size:0.8rem; color:var(--text-secondary); margin-bottom:0.4rem;">${escapeHtml(r.detail)}</div>` : ''}<div style="display:flex; gap:0.4rem; flex-wrap:wrap; margin-top:0.5rem;">${r.targetType === 'post' ? `<button type="button" class="nav-btn" style="padding:0.25rem 0.65rem; font-size:0.75rem;" onclick="openPostDetail(${safeTargetId})">Open</button><button type="button" class="nav-btn danger-outline-btn" style="padding:0.25rem 0.65rem; font-size:0.75rem;" onclick="adminForceDeletePost(${safeTargetId}, ${jsArg(r.id)})">Delete</button>` : `<button type="button" class="nav-btn danger-outline-btn" style="padding:0.25rem 0.65rem; font-size:0.75rem;" onclick="adminForceDeleteComment(${safePostId}, ${safeTargetId}, ${jsArg(r.id)})">Delete</button>`}<button type="button" class="nav-btn" style="padding:0.25rem 0.65rem; font-size:0.75rem;" onclick="resolveAdminReport(${jsArg(r.id)})">Done</button></div></div>`;
        }).join('');
  }

  if (inquiriesEl) {
    inquiriesEl.innerHTML = inquiries.length === 0
      ? `<div style="padding:1.2rem; text-align:center; color:var(--text-secondary); font-size:0.84rem;">0</div>`
      : inquiries.map(inq => `<div class="admin-ticket-card"><div class="admin-ticket-top"><span class="tag-badge tag-discount">${escapeHtml(inq.category)}</span><span style="font-size:0.74rem; color:var(--text-secondary);">${escapeHtml(new Date(inq.created_at).toLocaleDateString(locTag))}</span></div><div style="font-size:0.9rem; font-weight:600; margin:0.35rem 0;">${escapeHtml(inq.title)}</div><div style="font-size:0.82rem; color:var(--text-primary); white-space:pre-wrap; margin-bottom:0.5rem;">${escapeHtml(inq.content)}</div><div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.4rem;"><span style="font-size:0.75rem; color:var(--accent-gold); font-weight:600;">${escapeHtml(inq.replyEmail)} (${escapeHtml(inq.userNickname)})</span><div style="display:flex; gap:0.4rem;"><a href="mailto:${escapeHtml(inq.replyEmail)}?subject=${encodeURIComponent('[PlugAzit] ' + inq.title)}" class="nav-btn" style="padding:0.25rem 0.65rem; font-size:0.75rem; text-decoration:none;">Mail</a><button type="button" class="nav-btn" style="padding:0.25rem 0.65rem; font-size:0.75rem;" onclick="resolveAdminInquiry(${jsArg(inq.id)})">Done</button></div></div></div>`).join('');
  }

  const activePosts = rawCommunityPosts.filter(p => !sessionDeletedPosts.has(String(p.id)));
  const allPostsCountEl = document.getElementById('adminAllPostsCount');
  if (allPostsCountEl) allPostsCountEl.innerText = activePosts.length;
  if (allPostsEl) {
    allPostsEl.innerHTML = activePosts.length === 0
      ? `<div style="padding:1.2rem; text-align:center; color:var(--text-secondary); font-size:0.84rem;">0</div>`
      : activePosts.map(p => {
          const stats = getPostStats(p);
          const safeId = jsArg(p.id);
          return `<div class="admin-ticket-card" style="display:flex; justify-content:space-between; align-items:center; gap:0.6rem;"><div style="overflow:hidden;"><div style="font-size:0.74rem; color:var(--accent-gold); font-weight:600;">[${escapeHtml(stats.editedCategory || p.category)}] ${escapeHtml(getAuthorDisplayName(p))}</div><div style="font-size:0.86rem; font-weight:600; color:var(--text-primary); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(stats.editedTitle || p.title)}</div></div><div style="display:flex; gap:0.35rem; flex-shrink:0;"><button type="button" class="nav-btn" style="padding:0.25rem 0.6rem; font-size:0.74rem;" onclick="openPostDetail(${safeId})">Open</button><button type="button" class="nav-btn danger-outline-btn" style="padding:0.25rem 0.6rem; font-size:0.74rem;" onclick="adminForceDeletePost(${safeId})">Delete</button></div></div>`;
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
      ? `<div style="padding:1.2rem; text-align:center; color:var(--text-secondary); font-size:0.84rem;">0</div>`
      : allComments.map(c => {
          const safeCid = jsArg(c.id);
          const safePid = jsArg(c._postId);
          return `<div class="admin-ticket-card" style="display:flex; justify-content:space-between; align-items:center; gap:0.6rem;"><div style="overflow:hidden;"><div style="font-size:0.74rem; color:var(--accent-gold); font-weight:600;">${escapeHtml(getAuthorDisplayName(c))}</div><div style="font-size:0.84rem; color:var(--text-primary); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(c.content)}</div></div><div style="display:flex; gap:0.35rem; flex-shrink:0;"><button type="button" class="nav-btn" style="padding:0.25rem 0.6rem; font-size:0.74rem;" onclick="openPostDetail(${safePid})">Post</button><button type="button" class="nav-btn danger-outline-btn" style="padding:0.25rem 0.6rem; font-size:0.74rem;" onclick="adminForceDeleteComment(${safePid}, ${safeCid})">Delete</button></div></div>`;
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

async function deleteAdminTicketRow(table, ticketId, prefix) {
  const m = String(ticketId).match(new RegExp(`^${prefix}(\\d+)$`));
  if (!m || !supabaseClient) return;
  try {
    const { error } = await supabaseClient.from(table).delete().eq('id', Number(m[1]));
    if (error) alert(error.message);
  } catch (e) { console.error(e); }
}

async function resolveAdminReport(reportId) {
  saveLocalReportsList(getLocalReportsList().filter(r => String(r.id) !== String(reportId)));
  await deleteAdminTicketRow('reports', reportId, 'db_rep_');
  renderAdminDashboard();
}

async function resolveAdminInquiry(inquiryId) {
  saveLocalInquiriesList(getLocalInquiriesList().filter(i => String(i.id) !== String(inquiryId)));
  await deleteAdminTicketRow('inquiries', inquiryId, 'db_inq_');
  renderAdminDashboard();
}

/* ============================================================================
   [SECTION 09] 상하 양방향 + 모바일/멀티디바이스 차분한 부력 상승 모션
   ============================================================================ */
let scrollSpreadRafId = null;

function getSpreadTargets() {
  return Array.from(document.querySelectorAll('#dealsContainer .deal-card, #communityList .comm-card'));
}

function syncSpreadTargetClasses() {
  const targets = getSpreadTargets();
  targets.forEach((el) => {
    if (!el.classList.contains('motion-spread-item')) {
      el.classList.add('motion-spread-item');
    }
  });
  return targets;
}

function applySettledFrontState(el) {
  el.style.setProperty('--lift-y', '0px');
  el.style.setProperty('--lift-scale', '1');
  el.style.setProperty('--lift-alpha', '1');
  el.style.setProperty('--lift-shadow', '1');
}

function getEffectiveViewportHeight() {
  if (window.visualViewport && typeof window.visualViewport.height === 'number' && window.visualViewport.height > 0) {
    return window.visualViewport.height;
  }
  return window.innerHeight || document.documentElement.clientHeight || 900;
}

function updateScrollSpreadMotion() {
  scrollSpreadRafId = null;
  const scrollY = Math.max(0, window.scrollY || window.pageYOffset || document.documentElement.scrollTop || 0);

  const docHeight = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  const progress = Math.min(1, Math.max(0, scrollY / docHeight));

  document.documentElement.style.setProperty('--scroll-y', `${Math.round(scrollY)}px`);
  document.documentElement.style.setProperty('--scroll-progress', progress.toFixed(4));
  document.documentElement.style.setProperty('--hero-parallax-y', `${Math.round(Math.min(10, scrollY * 0.04))}px`);
  document.documentElement.style.setProperty('--hero-parallax-alpha', '1');

  const cluster = document.getElementById('floatingActionCluster');
  if (cluster) {
    cluster.classList.toggle('scrolled', scrollY > 120);
    if (scrollY > 240 && cluster.classList.contains('open')) {
      cluster.classList.remove('open');
    }
  }

  const targets = syncSpreadTargetClasses();
  if (!targets.length) return;

  const viewportH = getEffectiveViewportHeight();
  const isMobile = viewportH <= 768 || (window.innerWidth || 1280) <= 768;
  const maxLiftY = isMobile ? 12 : 16;
  const minScale = isMobile ? 0.986 : 0.982;
  const minAlpha = isMobile ? 0.65 : 0.58;
  const revealSpan = Math.max(220, viewportH * (isMobile ? 0.45 : 0.55));

  targets.forEach((el) => {
    const rect = el.getBoundingClientRect();

    // 화면 아래쪽에 아직 진입 전인 카드: 아래에서 살짝 가라앉은 상태로 대기
    if (rect.top > viewportH + 24) {
      el.style.setProperty('--lift-y', `${maxLiftY}px`);
      el.style.setProperty('--lift-scale', `${minScale}`);
      el.style.setProperty('--lift-alpha', `${minAlpha}`);
      el.style.setProperty('--lift-shadow', '0');
      return;
    }

    // 화면 위쪽으로 벗어난 카드: 위로 스크롤해 다시 내려올 때 떠오를 수 있도록 준비
    if (rect.bottom < -24) {
      el.style.setProperty('--lift-y', `${maxLiftY * 0.75}px`);
      el.style.setProperty('--lift-scale', `${minScale}`);
      el.style.setProperty('--lift-alpha', `${minAlpha}`);
      el.style.setProperty('--lift-shadow', '0');
      return;
    }

    // 아래에서 올라올 때와 위에서 내려올 때 모두 뷰포트 안쪽으로 들어오며 부드럽게 부상
    const fromBottomProgress = (viewportH - rect.top) / revealSpan;
    const fromTopProgress = rect.bottom / Math.max(180, viewportH * 0.35);
    const enterProgress = Math.max(0, Math.min(1, Math.min(fromBottomProgress, fromTopProgress)));
    const eased = 1 - Math.pow(1 - enterProgress, 2.2);

    if (eased >= 0.99) {
      applySettledFrontState(el);
      return;
    }

    const remain = 1 - eased;
    const liftY = remain * maxLiftY;
    const liftScale = minScale + eased * (1 - minScale);
    const liftAlpha = minAlpha + eased * (1 - minAlpha);

    el.style.setProperty('--lift-y', `${liftY.toFixed(2)}px`);
    el.style.setProperty('--lift-scale', liftScale.toFixed(4));
    el.style.setProperty('--lift-alpha', liftAlpha.toFixed(3));
    el.style.setProperty('--lift-shadow', eased.toFixed(3));
  });
}

function scheduleScrollSpreadUpdate() {
  if (scrollSpreadRafId === null) {
    scrollSpreadRafId = window.requestAnimationFrame(updateScrollSpreadMotion);
  }
}

function initScrollSpreadMotion() {
  syncSpreadTargetClasses();
  updateScrollSpreadMotion();

  window.addEventListener('scroll', scheduleScrollSpreadUpdate, { passive: true });
  document.addEventListener('scroll', scheduleScrollSpreadUpdate, { passive: true, capture: true });
  window.addEventListener('touchmove', scheduleScrollSpreadUpdate, { passive: true });
  window.addEventListener('resize', scheduleScrollSpreadUpdate, { passive: true });

  if (window.visualViewport) {
    window.visualViewport.addEventListener('scroll', scheduleScrollSpreadUpdate, { passive: true });
    window.visualViewport.addEventListener('resize', scheduleScrollSpreadUpdate, { passive: true });
  }

  const observeTargets = [
    document.getElementById('dealsContainer'),
    document.getElementById('communityList')
  ].filter(Boolean);

  if (observeTargets.length && typeof MutationObserver !== 'undefined') {
    const observer = new MutationObserver(() => {
      // New cards get their resting scroll state before the first paint, with transitions held
      // off, so they don't show at full size first and then slide into place (a second motion).
      const fresh = getSpreadTargets().filter(el => !el.classList.contains('motion-spread-item'));
      fresh.forEach(el => el.classList.add('motion-spread-prime'));
      if (scrollSpreadRafId !== null) { window.cancelAnimationFrame(scrollSpreadRafId); scrollSpreadRafId = null; }
      updateScrollSpreadMotion();
      if (fresh.length) {
        void fresh[0].offsetWidth;
        fresh.forEach(el => el.classList.remove('motion-spread-prime'));
      }
    });
    observeTargets.forEach((node) => {
      observer.observe(node, { childList: true, subtree: false });
    });
  }
}

// ---------------------------------------------------------------------------------------------
// Anonymous usage events (site_events table): page views, opened deals, store clicks, categories.
// No cookies, no IP, no account id. "session" is a random id in this tab's sessionStorage only.
// The traffic source (utm_source, else the referring site, else "direct") is read once at load,
// before the address bar is cleaned, and kept for the tab's session.
// ---------------------------------------------------------------------------------------------
const SITE_EVENT_SOURCE = (() => {
  try {
    const kept = sessionStorage.getItem('plugazit_src');
    if (kept) return kept;
    const utm = new URLSearchParams(window.location.search).get('utm_source');
    let src = utm ? utm.toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 40) : '';
    if (!src && document.referrer) {
      const host = new URL(document.referrer).hostname.replace(/^www\./, '');
      if (host && host !== window.location.hostname.replace(/^www\./, '')) src = host.slice(0, 80);
    }
    src = src || 'direct';
    sessionStorage.setItem('plugazit_src', src);
    return src;
  } catch (e) { return 'direct'; }
})();

function siteSessionId() {
  try {
    let sid = sessionStorage.getItem('plugazit_sid');
    if (!sid) { sid = Math.random().toString(36).slice(2, 12); sessionStorage.setItem('plugazit_sid', sid); }
    return sid;
  } catch (e) { return ''; }
}

function logSiteEvent(event, extra = {}) {
  try {
    if (!supabaseClient) return;
    if (!/plugazit\.(com|vercel\.app)$/.test(window.location.hostname)) return; // not from local or preview copies
    const row = {
      event,
      source: SITE_EVENT_SOURCE,
      device: window.matchMedia('(max-width: 768px)').matches ? 'mobile' : 'desktop',
      locale: currentLocale,
      session: siteSessionId()
    };
    if (extra.dealId != null && Number.isFinite(Number(extra.dealId))) row.deal_id = Number(extra.dealId);
    if (extra.category) row.category = String(extra.category).slice(0, 40);
    if (extra.store) row.store = String(extra.store).slice(0, 80);
    supabaseClient.from('site_events').insert(row).then(() => {}, () => {});
  } catch (e) {}
}

function logStoreClick(dealId, url) {
  const deal = dealsData.find(d => String(d.id) === String(dealId));
  let store = '';
  try { store = new URL(url).hostname.replace(/^www\./, ''); } catch (e) {}
  logSiteEvent('store_click', { dealId: deal ? (deal.dbRowId ?? deal.id) : null, store, category: deal ? deal.cat : '' });
}

let viewToRestoreAfterReload = null;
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
    logSiteEvent('page_view');
    viewToRestoreAfterReload = readViewToRestoreAfterReload();
    sharedDealIdFromUrl = new URLSearchParams(window.location.search).get('deal');
    window.history.replaceState({ page: 'deals', postId: null, modalId: null }, '', window.location.pathname);
  } catch (e) {}

  initScrollSpreadMotion();
  await syncFxRatesWithCache();
  applyLocaleStaticUI();
  if (typeof updateNotifBadge === 'function') updateNotifBadge();
  setupEnhancedEditorAndEffects();
  updateSavedDealCountBadge();
  updateScrappedPostCountBadge();
  updateCartCountBadge();
  renderDeals();
  scheduleScrollSpreadUpdate();
  await checkUserSession();
  openPasswordRecoveryModal();
  await fetchDealsFromSupabase();
  scheduleScrollSpreadUpdate();
  // A shared deal link (/?deal=123) opens that deal's popup once the deals are loaded.
  const sharedDeal = sharedDealIdFromUrl
    ? dealsData.find(d => String(d.dbRowId ?? '') === sharedDealIdFromUrl || String(d.id) === sharedDealIdFromUrl)
    : null;
  // Back on the page the visitor was reading before the tab reloaded (only if they have not moved on yet).
  if (!sharedDeal && viewToRestoreAfterReload && currentActivePage === 'deals') await restoreViewAfterReload(viewToRestoreAfterReload);
  viewToRestoreAfterReload = null;
  if (sharedDeal) openDealDetailModal(sharedDeal.id);
  sharedDealIdFromUrl = null;
});

document.addEventListener("DOMContentLoaded", () => {
  const submitBtn = document.getElementById("btnSubmitDeal");
  if (submitBtn && !submitBtn.dataset.editClickBound) {
    submitBtn.dataset.editClickBound = "1";
    submitBtn.addEventListener("click", (ev) => {
      const form = submitBtn.closest("form");
      if (form && typeof handleDealSubmit === "function") {
        ev.preventDefault();
        handleDealSubmit(ev);
      }
    });
  }
});

// The "back to top" button only appears once there is somewhere to go back to: the page or an open popup has been
// scrolled. At the top of the page it would just cover the first card on a phone.
(function initScrollTopFab() {
  const update = () => {
    const cluster = document.getElementById('floatingActionCluster');
    if (!cluster) return;
    const modalScrolled = [...document.querySelectorAll('.modal-box')].some(el => el.scrollTop > 300);
    cluster.classList.toggle('show-scroll-top', window.scrollY > 400 || modalScrolled);
  };
  document.addEventListener('scroll', update, { passive: true, capture: true });
  window.addEventListener('load', update);
  update();
})();

// Safety net for weak mobile connections (sw.js): network first as always, the last good copy of the site
// only when the network fails, so a phone that reloads a sleeping tab on a weak signal shows the site
// instead of the browser's connection error page.
if ('serviceWorker' in navigator && window.isSecureContext) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}
