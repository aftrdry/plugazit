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
   - [SECTION 09] Live & Studio Tools (Stage Plot, Input List, Rider & Cue Sheet)
   - [SECTION 10] 앱 초기화 부트스트랩 (App Bootstrap)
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
    fabShort: 'KO',
    navLogin: '로그인',
    navSignup: '회원가입',
    navMyPage: '마이페이지',
    navLogout: '로그아웃',
    heroSub: 'VST Plugin Deals & Producer Community',
    catAll: '전체',
    catMixing: '믹싱 / 마스터링',
    catSynth: '가상악기',
    catFx: '이펙터',
    catFree: 'FREE',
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
    noSavedDeals: '저장된 항목이 없습니다.',
    commSubDesc: '믹싱 팁 · 플러그인 · 작업 피드백',
    commWriteBtn: '글쓰기',
    commCatAll: '전체',
    commCatNotice: '공지',
    commCatMixing: '믹싱/마스터링',
    commCatSynth: 'VST/신스',
    commCatFree: '자유수다',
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
    editorMediaHint: 'YouTube, SoundCloud, 오디오(.mp3/.wav) 지원',
    writeSubmitBtn: '등록',
    editSubmitBtn: '저장',
    btnCancel: '취소',
    btnConfirm: '확인',
    btnReport: '신고',
    btnReportShort: '신고',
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
    dangerDesc: '탈퇴 시 데이터가 즉시 삭제되며 복구할 수 없습니다.',
    btnDeleteAccount: '탈퇴 신청',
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
    legalHeading: '약관 및 정책',
    footerDisclosure: 'Affiliate Disclosure: PlugAzit may earn a commission from qualifying purchases made through links on this site at no extra cost to you.',
    footerTerms: '서비스 이용약관',
    footerPrivacy: '개인정보 처리방침',
    footerInquiry: '관리자 문의',
    confirmDelete: '삭제하시겠습니까?',
    alertSaved: '저장되었습니다.',
    alertSubmitted: '접수되었습니다.',
    alertCopied: '클립보드에 복사되었습니다.',
    alertNotFound: '일치하는 정보가 없습니다.',
    alertNickAvailable: '사용 가능한 닉네임입니다.',
    alertNickUnavailable: '이미 사용 중인 닉네임입니다.',
    alertEmailExists: '이미 가입된 이메일입니다.'
  },
  en: {
    fabShort: 'EN',
    navLogin: 'Log In',
    navSignup: 'Sign Up',
    navMyPage: 'My Page',
    navLogout: 'Log Out',
    heroSub: 'VST Plugin Deals & Producer Community',
    catAll: 'All',
    catMixing: 'Mixing / Mastering',
    catSynth: 'Synths & Instruments',
    catFx: 'Effects & FX',
    catFree: 'FREE',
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
    noSavedDeals: 'No saved items.',
    commSubDesc: 'Mixing · Plugins · Feedback',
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
    editorMediaHint: 'YouTube, SoundCloud, audio (.mp3/.wav)',
    writeSubmitBtn: 'Publish',
    editSubmitBtn: 'Save',
    btnCancel: 'Cancel',
    btnConfirm: 'Confirm',
    btnReport: 'Report',
    btnReportShort: 'Report',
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
    dangerDesc: 'This permanently deletes your profile and posts.',
    btnDeleteAccount: 'Delete Account',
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
    legalHeading: 'Terms & Privacy',
    footerDisclosure: 'Affiliate Disclosure: PlugAzit may earn a commission from qualifying purchases made through links on this site at no extra cost to you.',
    footerTerms: 'Terms of Service',
    footerPrivacy: 'Privacy Policy',
    footerInquiry: 'Contact Admin',
    confirmDelete: 'Are you sure you want to delete this?',
    alertSaved: 'Saved successfully.',
    alertSubmitted: 'Submitted successfully.',
    alertCopied: 'Copied to clipboard.',
    alertNotFound: 'No matching record found.',
    alertNickAvailable: 'Nickname is available.',
    alertNickUnavailable: 'Nickname is already in use.',
    alertEmailExists: 'Email is already registered.'
  },
  ja: {
    fabShort: 'JA',
    navLogin: 'ログイン',
    navSignup: '新規登録',
    navMyPage: 'マイページ',
    navLogout: 'ログアウト',
    heroSub: 'VST Plugin Deals & Producer Community',
    catAll: 'すべて',
    catMixing: 'ミックス / マスタリング',
    catSynth: 'シンセ / 音源',
    catFx: 'エフェクト',
    catFree: '無料配布',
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
    noSavedDeals: '保存された項目はありません。',
    commSubDesc: 'ミックス · プラグイン · フィードバック',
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
    editorMediaHint: 'YouTube, SoundCloud, 音声(.mp3/.wav)',
    writeSubmitBtn: '投稿する',
    editSubmitBtn: '保存',
    btnCancel: 'キャンセル',
    btnConfirm: '確認',
    btnReport: '通報',
    btnReportShort: '通報',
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
    dangerDesc: '退会するとデータは削除され復元できません。',
    btnDeleteAccount: '退会申請',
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
    legalHeading: '利用規約・ポリシー',
    footerDisclosure: 'Affiliate Disclosure: PlugAzit may earn a commission from qualifying purchases made through links on this site at no extra cost to you.',
    footerTerms: '利用規約',
    footerPrivacy: 'プライバシーポリシー',
    footerInquiry: '管理者へ問い合わせ',
    confirmDelete: '削除してもよろしいですか？',
    alertSaved: '保存しました。',
    alertSubmitted: '送信しました。',
    alertCopied: 'クリップボードにコピーしました。',
    alertNotFound: '該当する情報が見つかりません。',
    alertNickAvailable: '使用可能なニックネームです。',
    alertNickUnavailable: '既に使用されているニックネームです。',
    alertEmailExists: '既に登録されているメールアドレスです。'
  },
  zh: {
    fabShort: 'ZH',
    navLogin: '登入',
    navSignup: '註冊',
    navMyPage: '個人中心',
    navLogout: '登出',
    heroSub: 'VST Plugin Deals & Producer Community',
    catAll: '全部',
    catMixing: '混音 / 母帶',
    catSynth: '合成器 / 音源',
    catFx: '效果器',
    catFree: '免費下載',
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
    noSavedDeals: '尚無收藏。',
    commSubDesc: '混音 · 外掛 · 回饋',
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
    editorMediaHint: '支援 YouTube、SoundCloud、音訊(.mp3/.wav)',
    writeSubmitBtn: '發佈',
    editSubmitBtn: '儲存',
    btnCancel: '取消',
    btnConfirm: '確認',
    btnReport: '檢舉',
    btnReportShort: '檢舉',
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
    dangerDesc: '刪除後將清除資料且無法復原。',
    btnDeleteAccount: '刪除帳號',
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
    legalHeading: '條款與政策',
    footerDisclosure: 'Affiliate Disclosure: PlugAzit may earn a commission from qualifying purchases made through links on this site at no extra cost to you.',
    footerTerms: '服務條款',
    footerPrivacy: '隱私權政策',
    footerInquiry: '聯繫',
    confirmDelete: '確定要刪除嗎？',
    alertSaved: '已儲存。',
    alertSubmitted: '已送出。',
    alertCopied: '已複製到剪貼簿。',
    alertNotFound: '查無相符資料。',
    alertNickAvailable: '此暱稱可以使用。',
    alertNickUnavailable: '此暱稱已被使用。',
    alertEmailExists: '此信箱已註冊。'
  }
};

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

function formatPrimaryPriceText(usdAmount, currency = currentCurrency) {
  const safeUsd = Number(usdAmount);
  const baseUsd = Number.isFinite(safeUsd) && safeUsd >= 0 ? safeUsd : 0;
  if (baseUsd === 0) return t('freeShort');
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

function formatSecondaryPriceText(usdAmount) {
  const safeUsd = Number(usdAmount);
  const baseUsd = Number.isFinite(safeUsd) && safeUsd >= 0 ? safeUsd : 0;
  return baseUsd === 0 ? t('freeBadge') : '';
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
    document.querySelectorAll('.locale-spread-item').forEach(b => b.classList.remove('active'));
    el.classList.add('active');
  }
  const cluster = document.getElementById('floatingActionCluster');
  if (cluster) cluster.classList.remove('open');

  applyLocaleStaticUI();
  renderSubCategories();
  renderDeals();
  if (currentOpenDealId && document.getElementById('dealDetailModal')?.classList.contains('active')) {
    openDealDetailModal(currentOpenDealId, true);
  }
  if (document.getElementById('cartModal')?.classList.contains('active')) {
    renderCartModalContent();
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

function getDealPeriodInfo(deal) {
  if (isDealExpired(deal)) {
    return { label: t('periodExpired'), badge: t('badgeExpired'), urgent: false, expired: true };
  }
  const days = Number(deal.daysLeft) || 0;
  if (isFreeDealItem(deal) || days >= 90) {
    return { label: t('periodPerpetual'), badge: t('badgePerpetual'), urgent: false, expired: false };
  }
  if (days <= 1) {
    return { label: t('periodToday'), badge: t('badgeToday'), urgent: true, expired: false };
  }
  if (days <= 3) {
    return { label: `${t('periodUrgentPrefix')}${days}`, badge: `${t('badgeUrgentPrefix')}${days}`, urgent: true, expired: false };
  }
  return { label: `${t('periodNormalPrefix')}${days}`, badge: `${t('badgeNormalPrefix')}${days}`, urgent: false, expired: false };
}

function getDealBadgeLabel(deal) {
  if (!deal) return '';
  if (isFreeDealItem(deal)) return t('freeShort');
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

  safe = safe.replace(/!\[이미지첨부\]\((https?:\/\/[^\s)]+)\)/g, '<img src="$1" alt="Media" referrerpolicy="no-referrer" style="max-width:100%; border-radius:8px; margin:0.8rem 0; display:block;">');
  safe = safe.replace(/\[(동영상링크|오디오링크|링크)\]\((https?:\/\/[^\s)]+)\)/g, function(match, label, url) {
    if (/soundcloud\.com\//i.test(url)) {
      const scUrl = encodeURIComponent(url);
      return `<div class="inline-media-box"><iframe width="100%" height="166" scrolling="no" frameborder="no" allow="autoplay" src="https://w.soundcloud.com/player/?url=${scUrl}&color=%23d96b6b&auto_play=false&show_comments=true"></iframe></div>`;
    }
    if (/\.(mp3|wav|ogg|flac|m4a)(\?.*)?$/i.test(url)) {
      return `<div class="inline-media-box"><audio controls preload="metadata" src="${url}"></audio></div>`;
    }
    return `<a href="${url}" target="_blank" rel="noopener noreferrer" style="color:var(--sale-red); text-decoration:underline; font-weight:600;">${escapeHtml(url)}</a>`;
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
  return html.replace(/\n/g, '<br>');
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

function getCartDealIds() { return getDeletedIds(getCurrentCartStorageKey()); }
function saveCartDealIds(list) {
  try { localStorage.setItem(getCurrentCartStorageKey(), JSON.stringify(list)); } catch (e) {}
}

function updateCartCountBadge() {
  const badgeEl = document.getElementById('cartCountBadge');
  if (!badgeEl) return;
  const deletedDealIds = getDeletedIds(DELETED_DEALS_STORAGE_KEY);
  const validIds = getCartDealIds().filter(id => !deletedDealIds.includes(String(id)) && dealsData.some(d => !isDealExpired(d) && String(d.id) === String(id)));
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

  const deletedDealIds = getDeletedIds(DELETED_DEALS_STORAGE_KEY);
  const cartIds = getCartDealIds().filter(id => !deletedDealIds.includes(String(id)));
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
    const safeDealId = typeof d.id === 'string' ? `'${d.id}'` : d.id;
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
    if (document.visibilityState === 'visible' && currentUser) pullLatestCloudPreferences();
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
    if (String(currentOpenDealId) === strId) openDealDetailModal(dealId, true);
    if (currentActivePage === 'mypage') fetchMyActivityPosts();
    syncUserPreferencesToCloud();
  } catch (e) {}
}
function updateSavedDealCountBadge() {
  const el = document.getElementById('savedDealCount');
  if (!el) return;
  const deletedDealIds = getDeletedIds(DELETED_DEALS_STORAGE_KEY);
  const validSaved = getSavedDealIds().filter(id => !deletedDealIds.includes(String(id)) && dealsData.some(d => !isDealExpired(d) && String(d.id) === String(id)));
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
  try { window.history.pushState(stateObj, '', window.location.pathname); } catch (e) {}
}

function showPage(page, skipHistory = false) {
  if (page === 'admin' && !isUserAdmin(currentUser)) {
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
  const studioView = document.getElementById('studioToolsView');
  if (studioView) studioView.style.display = page === 'studio' ? 'block' : 'none';

  document.getElementById('navDealsBtn').classList.toggle('active', page === 'deals');
  document.getElementById('navCommBtn').classList.toggle('active', page === 'community' || page === 'postWrite' || page === 'postDetail');
  const studioBtn = document.getElementById('navStudioBtn');
  if (studioBtn) studioBtn.classList.toggle('active', page === 'studio');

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
  else if (page === 'studio') renderStudioTools();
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
  if (id === 'dealDetailModal') currentOpenDealId = null;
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
   [SECTION 05] VST 딜 데이터, UI 추출, 교차 스토어 비교 & 가격 차트 엔진
   ============================================================================ */
const subCategories = {
  all: [],
  saved: ["All"],
  mixing: ["전체", "EQ", "Compressor/Limiter", "Reverb/Delay", "De-Esser/Dynamic", "Saturation/Tape", "Mastering Chain"],
  synth: ["전체", "Analog/Synth", "Sample Library", "Cinematic/Orchestral", "Drum/Percussion"],
  fx: ["전체", "Pitch/Vocal", "Utility/Analyzer", "Modulation"],
  free: ["전체", "Free Synths", "Free FX"]
};

const EXCLUDED_BROKEN_URLS = [
  /valhalladsp\.com/i,
  /cherryaudio\.com/i,
  /babyaud\.io/i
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

function normalizePriceHistoryPoints(rawHistory, origUsd, discUsd, createdIso) {
  const valid = Array.isArray(rawHistory)
    ? rawHistory
        .filter(item => item && typeof item.date === 'string' && Number.isFinite(Number(item.price)))
        .map(item => ({
          date: item.date,
          season: item.season || 'Promo',
          price: Number(item.price)
        }))
    : [];

  if (valid.length >= 2) return valid;

  const todayStr = new Date().toISOString().slice(0, 10);
  const startDateStr = (createdIso && !Number.isNaN(new Date(createdIso).getTime()))
    ? new Date(createdIso).toISOString().slice(0, 10)
    : todayStr;
  const currentPrice = Number(discUsd) >= 0 ? Number(discUsd) : 0;
  const msrpPrice = Number(origUsd) > currentPrice ? Number(origUsd) : currentPrice;

  if (valid.length === 1) {
    if (msrpPrice > valid[0].price) {
      return [{ date: startDateStr, season: 'MSRP', price: msrpPrice }, valid[0]];
    }
    return [
      { date: startDateStr, season: 'Initial', price: valid[0].price },
      { date: todayStr, season: 'Current', price: currentPrice }
    ];
  }

  if (msrpPrice > currentPrice) {
    return [
      { date: startDateStr, season: 'MSRP', price: msrpPrice },
      { date: todayStr, season: 'Promo', price: currentPrice }
    ];
  }

  return [
    { date: startDateStr, season: 'Initial', price: currentPrice },
    { date: todayStr, season: 'Current', price: currentPrice }
  ];
}

function buildDefaultSeasonalityAndHistory(orig, disc, rateNum) {
  const history = normalizePriceHistoryPoints([], orig, disc, null);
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

function buildCrossStoreLinks(deal) {
  const keyword = extractCleanPluginSearchKeyword(deal);
  const encoded = encodeURIComponent(keyword);

  const stores = [
    { name: 'ADSR Sounds', url: `https://www.adsrsounds.com/#a_aid=plugazit&s=${encoded}` },
    { name: 'Plugin Boutique', url: `https://www.pluginboutique.com/search?qs=match&q=${encoded}` },
    { name: 'Audio Plugin Deals', url: `https://audioplugindeals.com/?s=${encoded}&post_type=product` },
    { name: 'JRR Shop', url: `https://www.jrrshop.com/catalogsearch/result/?q=${encoded}` }
  ];

  return { keyword, stores };
}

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

async function fetchOfficialProductImage(targetUrl, deal = null) {
  const cleanUrl = String(targetUrl || '').trim();
  if (!/^https?:\/\//i.test(cleanUrl)) return '';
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
  const targets = dealsData.filter(d => !isDealExpired(d) && !isValidProductImageUrl(d.imgUrl, d) && /^https?:\/\//i.test(String(d.storeUrl || '')));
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
  if (!/^https?:\/\//i.test(storeUrl)) {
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

async function fetchDealsFromSupabase() {
  dealsData.length = 0;
  if (!supabaseClient) { renderDeals(); return; }
  const deletedDealIds = getDeletedIds(DELETED_DEALS_STORAGE_KEY);
  const nowMs = Date.now();

  try {
    const { data, error } = await supabaseClient
      .from('deals')
      .select('*')
      .eq('is_active', true)
      .order('updated_at', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false });

    if (!error && Array.isArray(data)) {
      data.forEach(row => {
        if (row.is_active === false) return;
        const rawTitle = String(row.title || '').trim();
        if (!rawTitle || /^by:\s*/i.test(rawTitle)) return;

        const resolvedUrl = String(row.affiliate_url || row.source_url || row.store_url || '').trim();
        if (!resolvedUrl || isExcludedBrokenStoreUrl(resolvedUrl)) return;

        const orig = Number(row.original_price) || 0;
        const rawDisc = row.sale_price !== null && row.sale_price !== undefined
          ? Number(row.sale_price)
          : Number(row.discount_price);
        const disc = Number.isFinite(rawDisc) ? rawDisc : 0;

        const paidInTextMatches = [...rawTitle.matchAll(/(?:[$€£])\s*(\d+(?:\.\d{1,2})?)/g)];
        const hasPositivePaidPrice = paidInTextMatches.some(m => parseFloat(m[1]) > 0);
        const isFreeDeal = (Boolean(row.is_free) || disc === 0) && !(hasPositivePaidPrice && disc > 0);

        const expRaw = row.end_date || row.expires_at || null;
        let computedDaysLeft = isFreeDeal ? 99 : (Number(row.days_left) || 14);
        if (!isFreeDeal && expRaw) {
          const expMs = new Date(expRaw).getTime();
          if (!Number.isNaN(expMs)) {
            if (expMs <= nowMs) return;
            computedDaysLeft = Math.max(1, Math.ceil((expMs - nowMs) / (1000 * 60 * 60 * 24)));
          }
        }
        if (!isFreeDeal && computedDaysLeft <= 0) return;

        const dbDealId = `db_${row.id}`;
        if (deletedDealIds.includes(dbDealId) || dealsData.some(d => String(d.id) === dbDealId)) return;

        const dbRate = Number(row.discount_rate);
        const rateNum = isFreeDeal
          ? 100
          : (Number.isFinite(dbRate) && dbRate > 0
              ? Math.round(dbRate)
              : (orig > disc && orig > 0 ? Math.round(((orig - disc) / orig) * 100) : 0));
        const rateStr = isFreeDeal ? "100% FREE" : (rateNum > 0 ? `${rateNum}% OFF` : "DEAL");

        const { cat, sub } = mapDbCategoryToFrontend(row, isFreeDeal);
        const resolvedBrand = resolveManufacturerBrand(row.brand || row.distributor, rawTitle);
        const ytInput = String(row.youtube_id || row.youtube_url || "").trim();
        const defaults = buildDefaultSeasonalityAndHistory(orig, isFreeDeal ? 0 : disc, rateNum);
        const rawImg = row.image_url || row.img_url || "";
        const normalizedHistory = normalizePriceHistoryPoints(
          row.price_history,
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
          desc: "",
          original: orig,
          discountPrice: isFreeDeal ? 0 : disc,
          isFree: isFreeDeal,
          discountRateNum: rateNum,
          discountRate: rateStr,
          storeUrl: resolvedUrl,
          daysLeft: computedDaysLeft,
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
  if (!subBar) return;
  const subs = subCategories[currentMainCat] || [];
  subBar.innerHTML = subs.map(s => {
    const label = s === '전체' ? t('catAll') : s;
    return `<button type="button" class="sub-chip ${s === currentSubCat ? 'active' : ''}" onclick="setSubCategory('${s}', this)">${escapeHtml(label)}</button>`;
  }).join('');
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

  let filtered = dealsData.filter(d => !isDealExpired(d) && !deletedDealIds.includes(String(d.id)) && !isExcludedBrokenStoreUrl(d.storeUrl));
  if (currentMainCat !== 'all') {
    if (currentMainCat === 'free') filtered = filtered.filter(d => isFreeDealItem(d));
    else if (currentMainCat === 'saved') filtered = filtered.filter(d => savedDealIds.includes(String(d.id)));
    else filtered = filtered.filter(d => d.cat === currentMainCat);
  }
  if (currentSubCat && currentSubCat !== '전체' && currentSubCat !== 'All') {
    filtered = filtered.filter(d => d.sub === currentSubCat);
  }
  if (searchKeyword !== '') {
    filtered = filtered.filter(d => d.brand.toLowerCase().includes(searchKeyword) || d.title.toLowerCase().includes(searchKeyword) || d.sub.toLowerCase().includes(searchKeyword));
  }

  filtered.sort((a, b) => {
    const priceA = isFreeDealItem(a) ? 0 : a.discountPrice;
    const priceB = isFreeDealItem(b) ? 0 : b.discountPrice;
    if (sortOption === 'priceLow') return priceA - priceB;
    if (sortOption === 'priceHigh') return priceB - priceA;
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
    const isFree = isFreeDealItem(d);
    const effectivePrice = isFree ? 0 : d.discountPrice;
    const primaryPrice = formatPrimaryPriceText(effectivePrice, currentCurrency);
    const secondaryPrice = formatSecondaryPriceText(effectivePrice);
    const origPrice = d.original && !isFree ? formatPrimaryPriceText(d.original, currentCurrency) : '';
    const tagClass = isFree ? 'tag-free' : 'tag-discount';
    const badgeText = getDealBadgeLabel(d);
    const safeDealId = typeof d.id === 'string' ? `'${d.id}'` : d.id;
    const safeStoreUrl = sanitizeUrl(d.storeUrl);
    const isSaved = savedDealIds.includes(String(d.id));
    const isInCart = cartDealIds.includes(String(d.id));
    const periodInfo = getDealPeriodInfo(d);
    const hasImg = isValidProductImageUrl(d.imgUrl, d);

    return `
      <div class="deal-card" onclick="openDealDetailModal(${safeDealId})">
        <button type="button" class="bookmark-toggle-btn ${isSaved ? 'saved' : ''}" aria-label="Save" onclick="toggleSaveDeal(${safeDealId}, event)">
          ${getHeartIconSvg(isSaved)}
        </button>
        <div class="plugin-img-wrapper">
          <div class="plugin-ui-fallback" style="display:${hasImg ? 'none' : 'flex'};">${escapeHtml(d.brand)}<span>${escapeHtml(d.title)}</span></div>
          ${hasImg ? `<img data-deal-img-id="${escapeHtml(d.id)}" src="${escapeHtml(d.imgUrl.trim())}" alt="${escapeHtml(d.brand)} ${escapeHtml(d.title)}" referrerpolicy="no-referrer" loading="lazy" onload="verifyImageNotDummy(this, ${safeDealId})" onerror="handleImgError(this, ${safeDealId})">` : ''}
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
              ${secondaryPrice ? `<div class="krw-price">${escapeHtml(secondaryPrice)}</div>` : ''}
            </div>
            <div style="display:flex; gap:0.45rem; width:100%;">
              <button type="button" class="nav-btn ${isInCart ? 'active' : ''}" style="padding:0.76rem 0.78rem; display:inline-flex; align-items:center; justify-content:center;" title="Deal Bag" onclick="toggleCartDeal(${safeDealId}, event)">${getCartIconSvg(isInCart)}</button>
              <button type="button" class="btn-buy" style="flex:1;" onclick="event.stopPropagation(); window.open('${escapeHtml(safeStoreUrl)}', '_blank', 'noopener,noreferrer')">${escapeHtml(t('buyCta'))}</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

function formatAxisPriceText(usdAmount, currencyCode) {
  const num = Number(usdAmount) || 0;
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
  const maxVal = Math.max(Number(deal.original) || 100, ...prices);
  const topBound = maxVal === 0 ? 100 : Math.ceil(maxVal * 1.12);
  const valSpan = Math.max(1, topBound);
  const getX = (idx) => pointsData.length <= 1 ? padL + plotW / 2 : padL + (idx / (pointsData.length - 1)) * plotW;
  const getY = (val) => padT + plotH - (val / valSpan) * plotH;

  let gridLinesHtml = '';
  for (let i = 0; i <= 3; i++) {
    const gVal = (valSpan * i) / 3;
    const gy = getY(gVal).toFixed(1);
    const axisLabel = formatAxisPriceText(gVal, currentCurrency);
    gridLinesHtml += `<line x1="${padL}" y1="${gy}" x2="${svgW - padR}" y2="${gy}" stroke="var(--border-color)" stroke-width="1" /><text x="${padL - 8}" y="${Number(gy) + 4}" fill="var(--text-secondary)" font-size="10.5" text-anchor="end">${escapeHtml(axisLabel)}</text>`;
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
    const textAnchor = idx === 0 && coords.length > 1 ? 'start' : (isCurrent && coords.length > 1 ? 'end' : 'middle');
    return `<g>${showLabel ? `<text x="${c.x}" y="${svgH - 8}" fill="var(--text-secondary)" font-size="10.5" text-anchor="${textAnchor}">${escapeHtml(c.date)}</text>` : ''}<circle class="ph-node-point" cx="${c.x}" cy="${c.y}" r="${isCurrent ? 5.5 : 4.5}" fill="${dotColor}" stroke="var(--card-bg)" stroke-width="2" onmouseenter="updatePriceChartTooltip(${safeDealId}, '${escapeHtml(c.date)}', '${escapeHtml(c.season)}', ${priceNum}, ${offRate})" onclick="updatePriceChartTooltip(${safeDealId}, '${escapeHtml(c.date)}', '${escapeHtml(c.season)}', ${priceNum}, ${offRate})" /></g>`;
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
  box.innerHTML = `<div><span class="ph-tooltip-date">${escapeHtml(dateStr)}</span><span class="ph-tooltip-season">${escapeHtml(seasonStr)}</span></div><div class="ph-tooltip-price">${escapeHtml(formatPrimaryPriceText(priceVal, currentCurrency))} <span style="color:var(--sale-red); margin-left:0.35rem;">(${escapeHtml(rateBadge)})</span></div>`;
}

function openDealDetailModal(id, skipHistory = false) {
  const deal = dealsData.find(d => String(d.id) === String(id));
  if (!deal || isDealExpired(deal)) return;
  currentOpenDealId = deal.id;
  const isFree = isFreeDealItem(deal);
  const effectivePrice = isFree ? 0 : deal.discountPrice;
  const detailContent = document.getElementById('dealDetailContent');
  const primaryDealPrice = formatPrimaryPriceText(effectivePrice, currentCurrency);
  const origPriceFormatted = deal.original && !isFree ? formatPrimaryPriceText(deal.original, currentCurrency) : '';
  const safeDealId = typeof deal.id === 'string' ? `'${deal.id}'` : deal.id;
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
  const maxDiscountPct = deal.original > 0 ? Math.round(((deal.original - allTimeLow) / deal.original) * 100) : 100;
  const diffLowFormatted = formatPrimaryPriceText(Math.max(0, effectivePrice - allTimeLow), currentCurrency);
  const timingEvaluation = !hasRichHistory
    ? t('metricTimingAvg')
    : (effectivePrice <= allTimeLow
        ? t('metricTimingLow')
        : (effectivePrice <= allTimeLow * 1.15 ? `${t('metricTimingNearPrefix')}${diffLowFormatted})` : t('metricTimingAvg')));

  const statusCardMainValue = timingEvaluation;
  const statusCardSubValue = hasRichHistory
    ? `${t('metricAvgSaleSub')}${formatPrimaryPriceText(avgSaleUsd, currentCurrency)}`
    : t('metricInitialTrack');

  const latestPoint = historyArr[historyArr.length - 1];
  const latestPriceVal = Number(latestPoint.price) || 0;
  const latestOffRate = deal.original > 0 ? Math.round(((deal.original - latestPriceVal) / deal.original) * 100) : 0;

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
    ? `<button type="button" class="nav-btn danger-outline-btn" style="padding:0.32rem 0.7rem; font-size:0.76rem; white-space:nowrap;" onclick="deleteDealItem(${safeDealId})">${escapeHtml(t('btnDeleteShort'))}</button>`
    : '';

  const storeCtaHtml = `<a href="${escapeHtml(safeStoreUrl)}" target="_blank" rel="noopener noreferrer" class="btn-buy" style="flex:1; padding:0.88rem; font-size:0.92rem;">${escapeHtml(t('detailStoreCta'))}</a>`;

  const crossStoreData = buildCrossStoreLinks(deal);
  const crossStoreButtonsHtml = crossStoreData.stores.map(st => `
    <a href="${escapeHtml(st.url)}" target="_blank" rel="noopener noreferrer" class="nav-btn" style="padding:0.62rem 0.85rem; text-decoration:none; text-align:center; font-weight:600;">${escapeHtml(st.name)} →</a>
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
        <div class="detail-brand-tag">${escapeHtml(deal.brand)} · ${escapeHtml(deal.sub)}</div>
        <h2 class="detail-main-title">${escapeHtml(deal.title)}</h2>
      </div>
      <div style="display:flex; align-items:center; gap:0.45rem; flex-shrink:0; flex-wrap:wrap;">
        ${adminDeleteBtnHtml}
        <button type="button" class="nav-btn ${isSaved ? 'active' : ''}" style="padding:0.32rem 0.58rem;" aria-label="Save" onclick="toggleSaveDeal(${safeDealId}, event)">${getHeartIconSvg(isSaved)}</button>
        <span class="deal-period-badge ${periodInfo.urgent ? 'urgent' : ''}" style="font-size:0.76rem; padding:0.3rem 0.6rem;">${escapeHtml(periodInfo.label)}</span>
        <span class="tag-badge tag-discount" style="font-size:0.82rem; padding:0.34rem 0.72rem;">${escapeHtml(getDealBadgeLabel(deal))}</span>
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
          <div class="ph-metric-value">${escapeHtml(formatPrimaryPriceText(deal.original, currentCurrency))}</div>
        </div>
        <div class="ph-metric-card">
          <div class="ph-metric-label">${escapeHtml(t('metricLow'))}</div>
          <div class="ph-metric-value" style="color:var(--sale-red);">${escapeHtml(formatPrimaryPriceText(allTimeLow, currentCurrency))}</div>
          <div class="ph-metric-sub">${maxDiscountPct}% (${escapeHtml(allTimeLowEntry.date)})</div>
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
          <div class="ph-tooltip-price">${escapeHtml(formatPrimaryPriceText(latestPriceVal, currentCurrency))} <span style="color:var(--sale-red); margin-left:0.35rem;">(${latestOffRate > 0 ? `${escapeHtml(t('tooltipOffPrefix'))}${latestOffRate}%` : escapeHtml(t('tooltipRegular'))})</span></div>
        </div>
      </div>

      ${seasonalityBlockHtml}
    </div>

    ${crossStoreCompareHtml}
    ${youtubeLinkCardHtml}
  `;
  openModal('dealDetailModal', skipHistory);
}

async function deleteDealItem(dealId) {
  if (!isUserAdmin(currentUser)) return;
  if (!confirm(t('confirmDelete'))) return;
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
    rawCommunityPosts = rawCommunityPosts.filter(p => !deletedIds.includes(String(p.id)));
    updateScrappedPostCountBadge();
    renderCommunityPosts();
    return;
  }
  try {
    const { data, error } = await supabaseClient.from('posts').select('*').order('created_at', { ascending: false });
    if (error) {
      if (listEl) listEl.innerHTML = `<div style="text-align: center; padding: 2.5rem; color: var(--text-secondary);">${escapeHtml(t('commEmpty'))}</div>`;
    } else {
      rawCommunityPosts = (data || []).filter(p => !deletedIds.includes(String(p.id)));
      updateScrappedPostCountBadge();
      renderCommunityPosts();
    }
  } catch (err) { console.error(err); }
}

function renderCommunityPosts() {
  const listEl = document.getElementById('communityList');
  if (!listEl) return;
  const keyword = (document.getElementById('commSearchKeyword')?.value || '').trim().toLowerCase();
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
    const emptyMsg = currentCommCat === 'scrapped' ? t('commEmptyScrap') : t('commEmpty');
    listEl.innerHTML = `<div style="text-align: center; padding: 3rem; color: var(--text-secondary); background: var(--card-bg); border-radius: 10px; border: 1px solid var(--border-color);">${escapeHtml(emptyMsg)}</div>`;
    return;
  }

  const locTag = getLocaleTag();

  listEl.innerHTML = enriched.map(p => {
    const isNotice = p.category === '공지사항';
    const cardClass = isNotice ? 'comm-card notice-card' : 'comm-card';
    const badgeClass = isNotice ? 'comm-category-badge notice' : 'comm-category-badge';
    const dateStr = new Date(p.created_at).toLocaleDateString(locTag, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    const safeId = typeof p.id === 'string' ? `'${p.id}'` : p.id;
    const plainPreview = String(p.content || '').replace(/\[밑줄\]|\[\/밑줄\]|\[색상[^\]]*\]|\[\/색상\]|\[형광펜[^\]]*\]|\[\/형광펜\]|\*\*/g, '');
    const isScrapped = scrappedIds.includes(String(p.id));
    return `
      <div class="${cardClass}" onclick="openPostDetail(${safeId})">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.4rem; margin-bottom:0.4rem;">
          <div style="display:flex; align-items:center; flex-wrap:wrap; gap:0.2rem;">
            <span class="${badgeClass}">${escapeHtml(getCategoryDisplayLabel(p.category))}</span>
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
            <span>${escapeHtml(t('commUpvoteLabel'))} ${p._likes}</span>
            <span>${escapeHtml(t('commCommentLabel'))} ${p._comments}</span>
            <span>${escapeHtml(t('commViewLabel'))} ${p._views}</span>
            ${isScrapped ? `<span style="color:var(--sale-red);">${escapeHtml(t('commScrappedBadge'))}</span>` : ''}
          </div>
          <span style="color:var(--accent-gold);">${escapeHtml(t('commReadMore'))}</span>
        </div>
      </div>
    `;
  }).join('');
}

/* ============================================================================
   [SECTION 07] 키보드 연속 입력 & 에디터 줄바꿈 엔진 (Editor & Keyboard UX)
   ============================================================================ */
function setupEnhancedEditorAndEffects() {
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
}

function showPostWritePage(editPostObj = null) {
  if (!currentUser && supabaseClient) {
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
    if (headingEl) headingEl.innerText = t('editHeading');
    if (submitBtn) submitBtn.innerText = t('editSubmitBtn');
    document.getElementById('writeCategorySelect').value = stats.editedCategory || editPostObj.category || '자유수다';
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

function insertEditorLink() {
  const url = prompt('https://', 'https://');
  if (!url || !/^https?:\/\//i.test(url.trim())) return;
  insertTextAtEditorCursor(` [링크](${url.trim()}) `);
}

function insertEditorMedia(type) {
  const url = prompt('https://', 'https://');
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

    if (!content) { editorEl?.focus(); return; }
    if (category === '공지사항' && !isUserAdmin(currentUser)) return;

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
      openPostDetail(finishedId);
      return;
    }

    if (!supabaseClient) return;
    const { data: { session } } = await supabaseClient.auth.getSession();
    if (!session) { openModal('loginModal'); return; }
    const user = session.user;
    const nickname = originalNickname || user.user_metadata?.nickname || '@' + user.email.split('@')[0];
    const { data: insertedData, error } = await supabaseClient.from('posts').insert([{ user_id: user.id, author_nickname: nickname, category, title, content }]).select().maybeSingle();
    if (error) {
      alert(error.message);
    } else {
      if (insertedData && insertedData.id) {
        const metaMap = getPostMetaMap();
        metaMap[String(insertedData.id)] = { daw: currentUserDaw, pluginTag, extraViews: 1, extraLikes: 0 };
        savePostMetaMap(metaMap);
      }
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
  if (!skipHistory) {
    const metaMap = getPostMetaMap();
    const strId = String(post.id);
    metaMap[strId] = { ...(metaMap[strId] || {}), extraViews: ((metaMap[strId] && metaMap[strId].extraViews) || 0) + 1 };
    savePostMetaMap(metaMap);
  }

  const strId = String(post.id);
  const stats = getPostStats(post);
  const displayCategory = stats.editedCategory || post.category;
  const displayTitle = stats.editedTitle || post.title;
  const displayContent = stats.editedContent || post.content;
  const container = document.getElementById('postDetailContainer');
  const actionBtns = document.getElementById('postDetailActionBtns');
  const locTag = getLocaleTag();
  const dateStr = new Date(post.created_at).toLocaleDateString(locTag, { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  const isMyPost = isUserOwnerOfPost(post);
  const safeId = typeof post.id === 'string' ? `'${post.id}'` : post.id;
  const isScrapped = getScrappedPostIds().includes(strId);

  actionBtns.innerHTML = `
    <button type="button" class="nav-btn" onclick="openReportModal('post', ${safeId}, '${escapeHtml(displayTitle)}')">${escapeHtml(t('btnReport'))}</button>
    ${isMyPost ? `<button type="button" class="nav-btn" onclick="triggerEditCurrentPost(${safeId})">${escapeHtml(t('btnEdit'))}</button>` : ''}
    ${isMyPost ? `<button type="button" class="nav-btn danger-outline-btn" onclick="deletePost(${safeId})">${escapeHtml(t('btnDelete'))}</button>` : ''}
  `;
  container.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.5rem; margin-bottom:1.1rem;">
      <div style="display:flex; align-items:center; flex-wrap:wrap; gap:0.35rem;">
        <span class="comm-category-badge ${displayCategory === '공지사항' ? 'notice' : ''}">${escapeHtml(getCategoryDisplayLabel(displayCategory))}</span>
        <span class="comm-author" style="font-size:0.95rem;">${escapeHtml(post.author_nickname)}</span>
        ${stats.daw ? `<span class="comm-daw-badge">${escapeHtml(stats.daw)}</span>` : ''}
        ${stats.pluginTag ? `<span class="comm-plugin-tag"># ${escapeHtml(stats.pluginTag)}</span>` : ''}
      </div>
      <div style="font-size:0.8rem; color:var(--text-secondary);">
        <span>${escapeHtml(t('commViewLabel'))} ${stats.views}</span> · <span>${escapeHtml(dateStr)}</span>
      </div>
    </div>
    <h2 style="font-size:1.6rem; font-weight:700; margin-bottom:1.1rem; color:var(--text-primary); line-height:1.4;">${escapeHtml(displayTitle)}</h2>
    <div style="font-size:0.96rem; color:var(--text-primary); font-weight:400; line-height:1.85; white-space: pre-wrap; word-break: break-word; padding: 1.4rem 0; border-top:1px solid var(--border-color);">${renderSafeContent(displayContent)}</div>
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
    listEl.innerHTML = `<div style="padding:1.4rem; text-align:center; color:var(--text-secondary); font-size:0.85rem; background:var(--bg-color); border:1px solid var(--border-color); border-radius:8px;">${escapeHtml(t('commentsEmpty'))}</div>`;
    return;
  }
  const locTag = getLocaleTag();
  listEl.innerHTML = merged.map(c => {
    const cDate = new Date(c.created_at).toLocaleDateString(locTag, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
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
            <button type="button" class="nav-btn" style="padding:0.2rem 0.58rem; font-size:0.73rem;" onclick="openReportModal('comment', ${safeCommentId}, '${escapeHtml(shortSnippet)}')">${escapeHtml(t('btnReportShort'))}</button>
            ${canDelete ? `<button type="button" class="nav-btn danger-outline-btn" style="padding:0.2rem 0.58rem; font-size:0.73rem;" onclick="deleteCommentItem('${escapeHtml(strPostId)}', ${safeCommentId})">${escapeHtml(t('btnDeleteShort'))}</button>` : ''}
          </div>
        </div>
        <div class="comm-comment-body">${renderSafeContent(c.content)}</div>
      </div>
    `;
  }).join('');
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
  if (!confirm(t('confirmDelete'))) return;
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
  if (!confirm(t('confirmDelete'))) return;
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
  if (tabName === 'activity') pullLatestCloudPreferences().then(() => fetchMyActivityPosts());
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
    currentUserDaw = main_daw;
    try { localStorage.setItem('plugazit_user_daw', main_daw); } catch (err) {}
    if (!isNicknameVerified || !supabaseClient) return;
    const { data: { session } } = await supabaseClient.auth.getSession();
    if (!session) return;
    const { error } = await supabaseClient.from('profiles').upsert({ id: session.user.id, email: session.user.email, nickname, main_daw, updated_at: new Date() });
    if (error) alert(error.message);
    else { originalNickname = nickname; alert(t('alertSaved')); }
  });
}

async function handlePasswordChangeSubmit(e) {
  e.preventDefault();
  const btn = document.getElementById('btnChangePw');
  await withSubmitLock('pwChange', btn, async () => {
    const newPassword = document.getElementById('newPassword').value;
    const confirmNewPw = document.getElementById('confirmNewPassword').value;
    if (newPassword !== confirmNewPw || newPassword.length < 6 || !supabaseClient) return;
    const { error } = await supabaseClient.auth.updateUser({ password: newPassword });
    if (error) alert(error.message);
    else { e.target.reset(); alert(t('alertSaved')); }
  });
}

async function handleAccountDeleteRequest() {
  if (!confirm(t('dangerDesc'))) return;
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
  const locTag = getLocaleTag();

  if (savedDealsEl) {
    const mySavedDeals = dealsData.filter(d => !isDealExpired(d) && savedDealIds.includes(String(d.id)) && !deletedDealIds.includes(String(d.id)));
    savedDealsEl.innerHTML = mySavedDeals.length === 0
      ? `<p style="color:var(--text-secondary); text-align:center; padding: 1.5rem;">${escapeHtml(t('mpNoSavedDeals'))}</p>`
      : mySavedDeals.map(d => {
          const safeDealId = typeof d.id === 'string' ? `'${d.id}'` : d.id;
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

  const myPosts = rawCommunityPosts.filter(p => isUserOwnerOfPost(p) && !deletedIds.includes(String(p.id)));
  if (listEl) {
    listEl.innerHTML = myPosts.length === 0
      ? `<p style="color:var(--text-secondary); text-align:center; padding: 1.5rem;">${escapeHtml(t('mpNoPosts'))}</p>`
      : myPosts.map(p => {
          const safeId = typeof p.id === 'string' ? `'${p.id}'` : p.id;
          const stats = getPostStats(p);
          return `<div class="comm-card" onclick="openPostDetail(${safeId})"><span class="comm-category-badge">${escapeHtml(getCategoryDisplayLabel(stats.editedCategory || p.category))}</span><h4 style="margin:0.35rem 0; font-size:1rem; font-weight:600;">${escapeHtml(stats.editedTitle || p.title)}</h4><p style="font-size:0.8rem; color:var(--text-secondary);">${escapeHtml(new Date(p.created_at).toLocaleDateString(locTag))} · ${escapeHtml(t('commUpvoteLabel'))} ${stats.likes} · ${escapeHtml(t('commViewLabel'))} ${stats.views}</p></div>`;
        }).join('');
  }

  if (scrapEl) {
    const myScrapped = rawCommunityPosts.filter(p => scrappedIds.includes(String(p.id)) && !deletedIds.includes(String(p.id)));
    scrapEl.innerHTML = myScrapped.length === 0
      ? `<p style="color:var(--text-secondary); text-align:center; padding: 1.5rem;">${escapeHtml(t('mpNoScraps'))}</p>`
      : myScrapped.map(p => {
          const safeId = typeof p.id === 'string' ? `'${p.id}'` : p.id;
          const stats = getPostStats(p);
          return `<div class="comm-card" onclick="openPostDetail(${safeId})"><span class="comm-category-badge">${escapeHtml(getCategoryDisplayLabel(stats.editedCategory || p.category))}</span><span class="comm-author">${escapeHtml(p.author_nickname)}</span><h4 style="margin:0.35rem 0; font-size:1rem; font-weight:600;">${escapeHtml(stats.editedTitle || p.title)}</h4></div>`;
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
  if (!isAdmin && currentActivePage === 'admin') showPage('deals', true);
  updateCartCountBadge();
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

async function handleSignupSubmit(e) {
  e.preventDefault();
  const btn = document.getElementById('btnSignupSubmit');
  await withSubmitLock('signup', btn, async () => {
    const nickname = document.getElementById('signupNickname').value.trim();
    const email = document.getElementById('signupEmail').value.trim().toLowerCase();
    const password = document.getElementById('signupPassword').value;
    if (!supabaseClient) return;

    try {
      const { data: existingEmail } = await supabaseClient.from('profiles').select('id').ilike('email', email).maybeSingle();
      if (existingEmail) { alert(t('alertEmailExists')); return; }
      const { data: existingNick } = await supabaseClient.from('profiles').select('id').eq('nickname', nickname).maybeSingle();
      if (existingNick) { alert(t('alertNickUnavailable')); return; }
    } catch (err) {}

    const { data, error } = await supabaseClient.auth.signUp({ email, password, options: { data: { nickname } } });
    if (error) { alert(error.message); return; }
    if (data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      alert(t('alertEmailExists'));
      return;
    }
    closeModal('signupModal');
    alert(t('alertSubmitted'));
  });
}

async function handleResetPasswordSubmit(e) {
  e.preventDefault();
  const email = document.getElementById('resetEmail').value.trim();
  if (!supabaseClient) return;
  const { error } = await supabaseClient.auth.resetPasswordForEmail(email, { redirectTo: 'https://www.plugazit.com' });
  if (error) alert(error.message);
  else { closeModal('resetPwModal'); alert(t('alertSubmitted')); }
}

async function handleFindEmailSubmit(e) {
  e.preventDefault();
  const nickname = document.getElementById('findNickname').value.trim();
  if (!supabaseClient) return;
  const { data } = await supabaseClient.from('profiles').select('email, nickname').eq('nickname', nickname).maybeSingle();
  if (!data) alert(t('alertNotFound'));
  else {
    const parts = data.email.split('@');
    const masked = parts[0].substring(0, 2) + '*'.repeat(Math.max(2, parts[0].length - 2)) + '@' + parts[1];
    alert(masked);
    closeModal('findEmailModal');
  }
}

async function handleLogout() {
  if (supabaseClient) await supabaseClient.auth.signOut();
  location.reload();
}

async function handleDealSubmit(e) {
  e.preventDefault();
  if (!isUserAdmin(currentUser) && supabaseClient) return;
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
    let customImg = document.getElementById('dealImgUrl')?.value.trim() || "";
    const ytInput = document.getElementById('dealYoutubeInput')?.value.trim() || "";
    const isFree = disc === 0;
    const rateNum = orig > 0 ? Math.round(((orig - disc) / orig) * 100) : (isFree ? 100 : 0);
    const rateStr = isFree ? "100% FREE" : `${rateNum}% OFF`;
    const defaults = buildDefaultSeasonalityAndHistory(orig, disc, rateNum);
    const expiresAtIso = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
    let insertedRowId = null;

    if (!isValidProductImageUrl(customImg, { brand, title }) && /^https?:\/\//i.test(storeUrl)) {
      const autoFetched = await fetchOfficialProductImage(storeUrl, { brand, title });
      if (autoFetched) customImg = autoFetched;
    }

    if (supabaseClient) {
      const { data: { session } } = await supabaseClient.auth.getSession();
      if (!session || !isUserAdmin(session.user)) return;
      const { data, error } = await supabaseClient.from('deals').insert([{
        brand, title, cat, sub, description: "", original_price: orig, discount_price: disc,
        store_url: storeUrl, img_url: customImg || null, youtube_id: ytInput || null, days_left: 14,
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
      imgUrl: customImg, backupImgUrl: "",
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
    alert(t('alertSubmitted'));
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

  const locTag = getLocaleTag();

  if (reportsEl) {
    reportsEl.innerHTML = reports.length === 0
      ? `<div style="padding:1.2rem; text-align:center; color:var(--text-secondary); font-size:0.84rem;">0</div>`
      : reports.map(r => {
          const safeTargetId = typeof r.targetId === 'string' ? `'${r.targetId}'` : r.targetId;
          const safePostId = typeof r.postId === 'string' ? `'${r.postId}'` : (r.postId || safeTargetId);
          return `<div class="admin-ticket-card"><div class="admin-ticket-top"><span class="tag-badge tag-discount">${escapeHtml(r.reason)}</span><span style="font-size:0.74rem; color:var(--text-secondary);">${escapeHtml(new Date(r.created_at).toLocaleDateString(locTag))}</span></div><div style="font-size:0.88rem; font-weight:600; margin:0.35rem 0;">${escapeHtml(r.targetTitle)}</div>${r.detail ? `<div style="font-size:0.8rem; color:var(--text-secondary); margin-bottom:0.4rem;">${escapeHtml(r.detail)}</div>` : ''}<div style="display:flex; gap:0.4rem; flex-wrap:wrap; margin-top:0.5rem;">${r.targetType === 'post' ? `<button type="button" class="nav-btn" style="padding:0.25rem 0.65rem; font-size:0.75rem;" onclick="openPostDetail(${safeTargetId})">Open</button><button type="button" class="nav-btn danger-outline-btn" style="padding:0.25rem 0.65rem; font-size:0.75rem;" onclick="adminForceDeletePost(${safeTargetId}, '${escapeHtml(r.id)}')">Delete</button>` : `<button type="button" class="nav-btn danger-outline-btn" style="padding:0.25rem 0.65rem; font-size:0.75rem;" onclick="adminForceDeleteComment(${safePostId}, ${safeTargetId}, '${escapeHtml(r.id)}')">Delete</button>`}<button type="button" class="nav-btn" style="padding:0.25rem 0.65rem; font-size:0.75rem;" onclick="resolveAdminReport('${escapeHtml(r.id)}')">Done</button></div></div>`;
        }).join('');
  }

  if (inquiriesEl) {
    inquiriesEl.innerHTML = inquiries.length === 0
      ? `<div style="padding:1.2rem; text-align:center; color:var(--text-secondary); font-size:0.84rem;">0</div>`
      : inquiries.map(inq => `<div class="admin-ticket-card"><div class="admin-ticket-top"><span class="tag-badge tag-discount">${escapeHtml(inq.category)}</span><span style="font-size:0.74rem; color:var(--text-secondary);">${escapeHtml(new Date(inq.created_at).toLocaleDateString(locTag))}</span></div><div style="font-size:0.9rem; font-weight:600; margin:0.35rem 0;">${escapeHtml(inq.title)}</div><div style="font-size:0.82rem; color:var(--text-primary); white-space:pre-wrap; margin-bottom:0.5rem;">${escapeHtml(inq.content)}</div><div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.4rem;"><span style="font-size:0.75rem; color:var(--accent-gold); font-weight:600;">${escapeHtml(inq.replyEmail)} (${escapeHtml(inq.userNickname)})</span><div style="display:flex; gap:0.4rem;"><a href="mailto:${escapeHtml(inq.replyEmail)}?subject=${encodeURIComponent('[PlugAzit] ' + inq.title)}" class="nav-btn" style="padding:0.25rem 0.65rem; font-size:0.75rem; text-decoration:none;">Mail</a><button type="button" class="nav-btn" style="padding:0.25rem 0.65rem; font-size:0.75rem;" onclick="resolveAdminInquiry('${escapeHtml(inq.id)}')">Done</button></div></div></div>`).join('');
  }

  const deletedPostIds = getDeletedIds(DELETED_POSTS_STORAGE_KEY);
  const activePosts = rawCommunityPosts.filter(p => !deletedPostIds.includes(String(p.id)));
  const allPostsCountEl = document.getElementById('adminAllPostsCount');
  if (allPostsCountEl) allPostsCountEl.innerText = activePosts.length;
  if (allPostsEl) {
    allPostsEl.innerHTML = activePosts.length === 0
      ? `<div style="padding:1.2rem; text-align:center; color:var(--text-secondary); font-size:0.84rem;">0</div>`
      : activePosts.map(p => {
          const stats = getPostStats(p);
          const safeId = typeof p.id === 'string' ? `'${p.id}'` : p.id;
          return `<div class="admin-ticket-card" style="display:flex; justify-content:space-between; align-items:center; gap:0.6rem;"><div style="overflow:hidden;"><div style="font-size:0.74rem; color:var(--accent-gold); font-weight:600;">[${escapeHtml(stats.editedCategory || p.category)}] ${escapeHtml(p.author_nickname)}</div><div style="font-size:0.86rem; font-weight:600; color:var(--text-primary); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(stats.editedTitle || p.title)}</div></div><div style="display:flex; gap:0.35rem; flex-shrink:0;"><button type="button" class="nav-btn" style="padding:0.25rem 0.6rem; font-size:0.74rem;" onclick="openPostDetail(${safeId})">Open</button><button type="button" class="nav-btn danger-outline-btn" style="padding:0.25rem 0.6rem; font-size:0.74rem;" onclick="adminForceDeletePost(${safeId})">Delete</button></div></div>`;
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
          const safeCid = typeof c.id === 'string' ? `'${c.id}'` : c.id;
          const safePid = typeof c._postId === 'string' ? `'${c._postId}'` : c._postId;
          return `<div class="admin-ticket-card" style="display:flex; justify-content:space-between; align-items:center; gap:0.6rem;"><div style="overflow:hidden;"><div style="font-size:0.74rem; color:var(--accent-gold); font-weight:600;">${escapeHtml(c.author_nickname)}</div><div style="font-size:0.84rem; color:var(--text-primary); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(c.content)}</div></div><div style="display:flex; gap:0.35rem; flex-shrink:0;"><button type="button" class="nav-btn" style="padding:0.25rem 0.6rem; font-size:0.74rem;" onclick="openPostDetail(${safePid})">Post</button><button type="button" class="nav-btn danger-outline-btn" style="padding:0.25rem 0.6rem; font-size:0.74rem;" onclick="adminForceDeleteComment(${safePid}, ${safeCid})">Delete</button></div></div>`;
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
   [SECTION 09] Live & Studio Tools (Stage Plot, Input List, Rider & Cue Sheet)
   ============================================================================ */
const STUDIO_STATE_KEY = 'plugazit_studio_tools_v1';

let studioState = {
  activeTab: 'rider',
  riderTitle: 'Live Set Stage Plot & Tech Rider',
  riderDate: '',
  audioSpec: '32ch Digital Console · Stereo IEM + 2 Wedges',
  stageSpec: '2x 220V/16A Circuits · Drum Riser (2.4m x 1.8m)',
  selectedMarkerId: 'm_1',
  stageMarkers: [
    { id: 'm_1', code: 'DRUM', label: 'Drum Kit', ch: 'CH 1-8', note: 'Riser Center', x: 50, y: 28 },
    { id: 'm_2', code: 'BASS', label: 'Bass / DI', ch: 'CH 9', note: 'Active DI', x: 26, y: 46 },
    { id: 'm_3', code: 'GT', label: 'Guitar', ch: 'CH 10', note: 'Amp + Mic', x: 74, y: 46 },
    { id: 'm_4', code: 'KEYS', label: 'Synth / Keys', ch: 'CH 11-12', note: 'Stereo DI', x: 30, y: 66 },
    { id: 'm_5', code: 'VOX', label: 'Lead Vocal', ch: 'CH 13', note: 'Boom Stand', x: 54, y: 74 }
  ],
  inputRows: [
    { id: 'in_1', ch: '01', source: 'Kick', mic: 'Beta 52A', phantom: false, note: 'Short Boom' },
    { id: 'in_2', ch: '02', source: 'Snare Top', mic: 'SM57', phantom: false, note: 'Clip' },
    { id: 'in_3', ch: '03', source: 'Bass', mic: 'Radial J48 DI', phantom: true, note: 'Pad -15dB' },
    { id: 'in_4', ch: '04', source: 'Synth L/R', mic: 'Stereo DI', phantom: true, note: 'Mono/Stereo' },
    { id: 'in_5', ch: '05', source: 'Vocal', mic: 'Beta 58A', phantom: false, note: 'Straight Stand' }
  ],
  cueTitle: 'Rehearsal & Live Cue Sheet',
  cueDate: '',
  cueRows: [
    { id: 'c_1', title: 'Intro / Click Count', bpm: '118', key: 'Am', duration: '01:15', note: 'Backing track + Strobe' },
    { id: 'c_2', title: 'Track 01 - Main Set', bpm: '124', key: 'Fm', duration: '03:42', note: 'Lead Vox + Synth Lead' },
    { id: 'c_3', title: 'Bridge / MC', bpm: '', key: '', duration: '01:30', note: 'FOH Vox up +3dB' }
  ]
};

function loadStudioState() {
  try {
    const raw = localStorage.getItem(STUDIO_STATE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return;
    studioState = {
      ...studioState,
      ...parsed,
      stageMarkers: Array.isArray(parsed.stageMarkers) ? parsed.stageMarkers : studioState.stageMarkers,
      inputRows: Array.isArray(parsed.inputRows) ? parsed.inputRows : studioState.inputRows,
      cueRows: Array.isArray(parsed.cueRows) ? parsed.cueRows : studioState.cueRows
    };
  } catch (e) {}
}

function saveStudioState() {
  try {
    localStorage.setItem(STUDIO_STATE_KEY, JSON.stringify(studioState));
  } catch (e) {}
}

function switchStudioToolTab(tabName, el) {
  studioState.activeTab = tabName === 'cue' ? 'cue' : 'rider';
  saveStudioState();
  document.querySelectorAll('#studioToolsView .studio-sub-tabs .cat-chip').forEach(btn => btn.classList.remove('active'));
  if (el) el.classList.add('active');
  else {
    document.getElementById('btnStudioTabRider')?.classList.toggle('active', studioState.activeTab === 'rider');
    document.getElementById('btnStudioTabCue')?.classList.toggle('active', studioState.activeTab === 'cue');
  }
  const riderPanel = document.getElementById('studioPanelRider');
  const cuePanel = document.getElementById('studioPanelCue');
  if (riderPanel) riderPanel.style.display = studioState.activeTab === 'rider' ? 'block' : 'none';
  if (cuePanel) cuePanel.style.display = studioState.activeTab === 'cue' ? 'block' : 'none';
  renderStudioTools();
}

function renderStudioTools() {
  loadStudioState();
  const titleEl = document.getElementById('riderShowTitleInput');
  const dateEl = document.getElementById('riderDateInput');
  const audioEl = document.getElementById('riderAudioSpec');
  const stageEl = document.getElementById('riderStageSpec');
  const cueTitleEl = document.getElementById('cueEventTitleInput');
  const cueDateEl = document.getElementById('cueDateInput');

  if (titleEl && document.activeElement !== titleEl) titleEl.value = studioState.riderTitle || '';
  if (dateEl && document.activeElement !== dateEl) dateEl.value = studioState.riderDate || '';
  if (audioEl && document.activeElement !== audioEl) audioEl.value = studioState.audioSpec || '';
  if (stageEl && document.activeElement !== stageEl) stageEl.value = studioState.stageSpec || '';
  if (cueTitleEl && document.activeElement !== cueTitleEl) cueTitleEl.value = studioState.cueTitle || '';
  if (cueDateEl && document.activeElement !== cueDateEl) cueDateEl.value = studioState.cueDate || '';

  switchStudioToolTab(studioState.activeTab);
  renderStagePlotMarkers();
  renderStageInspector();
  renderInputListRows();
  updateRiderPreview();
  renderCueSheetRows();
  renderCueSheetSummary();
}

function addStagePlotItem(code = 'AUX', label = 'Source') {
  const idx = studioState.stageMarkers.length + 1;
  const newItem = {
    id: 'm_' + Date.now() + '_' + idx,
    code: String(code || 'AUX').toUpperCase().slice(0, 8),
    label: label || `Item ${idx}`,
    ch: `CH ${idx}`,
    note: '',
    x: Math.min(86, Math.max(14, 22 + ((idx * 13) % 58))),
    y: Math.min(82, Math.max(18, 28 + ((idx * 17) % 46)))
  };
  studioState.stageMarkers.push(newItem);
  studioState.selectedMarkerId = newItem.id;
  saveStudioState();
  renderStagePlotMarkers();
  renderStageInspector();
  updateRiderPreview();
}

function selectStageMarker(markerId) {
  studioState.selectedMarkerId = markerId;
  saveStudioState();
  renderStagePlotMarkers();
  renderStageInspector();
}

function updateSelectedMarkerField(field, value) {
  const target = studioState.stageMarkers.find(m => m.id === studioState.selectedMarkerId);
  if (!target) return;
  target[field] = value;
  saveStudioState();
  renderStagePlotMarkers();
  updateRiderPreview();
}

function deleteSelectedStageMarker() {
  if (!studioState.selectedMarkerId) return;
  studioState.stageMarkers = studioState.stageMarkers.filter(m => m.id !== studioState.selectedMarkerId);
  studioState.selectedMarkerId = studioState.stageMarkers[0]?.id || null;
  saveStudioState();
  renderStagePlotMarkers();
  renderStageInspector();
  updateRiderPreview();
}

function renderStageInspector() {
  const inspector = document.getElementById('stageSelectedEditor');
  if (!inspector) return;
  const target = studioState.stageMarkers.find(m => m.id === studioState.selectedMarkerId);
  if (!target) {
    inspector.innerHTML = '';
    return;
  }
  inspector.innerHTML = `
    <div style="display:flex; gap:0.45rem; flex-wrap:wrap; align-items:center;">
      <input type="text" class="studio-cell-input" style="max-width:95px;" value="${escapeHtml(target.code)}" placeholder="Tag" oninput="updateSelectedMarkerField('code', this.value)">
      <input type="text" class="studio-cell-input" style="flex:1; min-width:120px;" value="${escapeHtml(target.label)}" placeholder="Label" oninput="updateSelectedMarkerField('label', this.value)">
      <input type="text" class="studio-cell-input" style="max-width:95px;" value="${escapeHtml(target.ch)}" placeholder="CH" oninput="updateSelectedMarkerField('ch', this.value)">
      <input type="text" class="studio-cell-input" style="flex:1; min-width:120px;" value="${escapeHtml(target.note)}" placeholder="Note" oninput="updateSelectedMarkerField('note', this.value)">
      <button type="button" class="nav-btn danger-outline-btn studio-mini-btn" onclick="deleteSelectedStageMarker()">${escapeHtml(t('btnDeleteShort'))}</button>
    </div>
  `;
}

function buildMarkerNodeHtml(m, draggable = false) {
  const isSelected = draggable && m.id === studioState.selectedMarkerId;
  const dragAttr = draggable
    ? `data-marker-id="${escapeHtml(m.id)}" onpointerdown="startStageMarkerDrag(event, '${escapeHtml(m.id)}')"`
    : '';
  const chText = m.ch ? ` · ${escapeHtml(m.ch)}` : '';
  return `<div class="stage-marker-node ${isSelected ? 'selected' : ''}" style="left:${Number(m.x) || 50}%; top:${Number(m.y) || 50}%;" ${dragAttr}>${escapeHtml(m.code)} ${escapeHtml(m.label)}${chText}</div>`;
}

function renderStagePlotMarkers() {
  const layer = document.getElementById('stagePlotItemsLayer');
  if (!layer) return;
  layer.innerHTML = studioState.stageMarkers.map(m => buildMarkerNodeHtml(m, true)).join('');
}

function startStageMarkerDrag(event, markerId) {
  event.stopPropagation();
  selectStageMarker(markerId);
  const board = document.getElementById('stagePlotCanvas');
  const marker = studioState.stageMarkers.find(m => m.id === markerId);
  if (!board || !marker) return;

  const rect = board.getBoundingClientRect();
  if (!rect.width || !rect.height) return;

  const onMove = (moveEv) => {
    const px = ((moveEv.clientX - rect.left) / rect.width) * 100;
    const py = ((moveEv.clientY - rect.top) / rect.height) * 100;
    marker.x = Math.min(92, Math.max(8, Math.round(px)));
    marker.y = Math.min(86, Math.max(10, Math.round(py)));
    renderStagePlotMarkers();
    updateRiderPreview();
  };

  const onUp = () => {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    saveStudioState();
  };

  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
}

function addInputListRow() {
  const nextNum = String(studioState.inputRows.length + 1).padStart(2, '0');
  studioState.inputRows.push({
    id: 'in_' + Date.now() + '_' + nextNum,
    ch: nextNum,
    source: '',
    mic: '',
    phantom: false,
    note: ''
  });
  saveStudioState();
  renderInputListRows();
  updateRiderPreview();
}

function updateInputRowField(rowId, field, value) {
  const row = studioState.inputRows.find(r => r.id === rowId);
  if (!row) return;
  row[field] = value;
  saveStudioState();
  updateRiderPreview();
}

function deleteInputRow(rowId) {
  studioState.inputRows = studioState.inputRows.filter(r => r.id !== rowId);
  saveStudioState();
  renderInputListRows();
  updateRiderPreview();
}

function renderInputListRows() {
  const tbody = document.getElementById('inputListBody');
  const badge = document.getElementById('inputListCountBadge');
  if (badge) badge.innerText = studioState.inputRows.length;
  if (!tbody) return;

  tbody.innerHTML = studioState.inputRows.map(r => `
    <tr>
      <td><input type="text" class="studio-cell-input" value="${escapeHtml(r.ch)}" oninput="updateInputRowField('${escapeHtml(r.id)}', 'ch', this.value)"></td>
      <td><input type="text" class="studio-cell-input" value="${escapeHtml(r.source)}" placeholder="Source" oninput="updateInputRowField('${escapeHtml(r.id)}', 'source', this.value)"></td>
      <td><input type="text" class="studio-cell-input" value="${escapeHtml(r.mic)}" placeholder="Mic / DI" oninput="updateInputRowField('${escapeHtml(r.id)}', 'mic', this.value)"></td>
      <td style="text-align:center;"><input type="checkbox" ${r.phantom ? 'checked' : ''} onchange="updateInputRowField('${escapeHtml(r.id)}', 'phantom', this.checked)"></td>
      <td><input type="text" class="studio-cell-input" value="${escapeHtml(r.note)}" placeholder="Note" oninput="updateInputRowField('${escapeHtml(r.id)}', 'note', this.value)"></td>
      <td style="text-align:center;"><button type="button" class="nav-btn danger-outline-btn studio-mini-btn" onclick="deleteInputRow('${escapeHtml(r.id)}')">×</button></td>
    </tr>
  `).join('');
}

function updateRiderPreview() {
  const titleInput = document.getElementById('riderShowTitleInput');
  const dateInput = document.getElementById('riderDateInput');
  const audioInput = document.getElementById('riderAudioSpec');
  const stageInput = document.getElementById('riderStageSpec');

  if (titleInput) studioState.riderTitle = titleInput.value;
  if (dateInput) studioState.riderDate = dateInput.value;
  if (audioInput) studioState.audioSpec = audioInput.value;
  if (stageInput) studioState.stageSpec = stageInput.value;
  saveStudioState();

  const a4Title = document.getElementById('a4RiderTitle');
  const a4Meta = document.getElementById('a4RiderMeta');
  const a4Nodes = document.getElementById('a4StageNodesLayer');
  const a4Count = document.getElementById('a4InputCount');
  const a4Tbody = document.getElementById('a4InputTableBody');
  const a4Audio = document.getElementById('a4AudioSpecText');
  const a4Stage = document.getElementById('a4StageSpecText');

  if (a4Title) a4Title.innerText = studioState.riderTitle.trim() || 'Stage Plot & Tech Rider';
  if (a4Meta) a4Meta.innerText = studioState.riderDate.trim() || '';
  if (a4Nodes) a4Nodes.innerHTML = studioState.stageMarkers.map(m => buildMarkerNodeHtml(m, false)).join('');
  if (a4Count) a4Count.innerText = studioState.inputRows.length;
  if (a4Tbody) {
    a4Tbody.innerHTML = studioState.inputRows.map(r => `
      <tr>
        <td>${escapeHtml(r.ch)}</td>
        <td>${escapeHtml(r.source)}</td>
        <td>${escapeHtml(r.mic)}</td>
        <td>${r.phantom ? '48V' : '-'}</td>
        <td>${escapeHtml(r.note)}</td>
      </tr>
    `).join('');
  }
  if (a4Audio) a4Audio.innerText = studioState.audioSpec;
  if (a4Stage) a4Stage.innerText = studioState.stageSpec;
}

function printA4Sheet() {
  updateRiderPreview();
  window.print();
}

function exportRiderToPng() {
  updateRiderPreview();
  const width = 1240;
  const height = 1754;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = '#000000';
  ctx.font = 'bold 18px Pretendard, sans-serif';
  ctx.fillText('STAGE PLOT · INPUT LIST · TECH RIDER', 64, 72);

  ctx.font = 'bold 32px Pretendard, sans-serif';
  ctx.fillText(studioState.riderTitle || 'Stage Plot & Tech Rider', 64, 118);

  if (studioState.riderDate) {
    ctx.font = '500 20px Pretendard, sans-serif';
    ctx.fillStyle = '#444444';
    ctx.fillText(studioState.riderDate, width - 64 - ctx.measureText(studioState.riderDate).width, 114);
  }

  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(64, 142);
  ctx.lineTo(width - 64, 142);
  ctx.stroke();

  const plotX = 64;
  const plotY = 172;
  const plotW = width - 128;
  const plotH = 420;
  ctx.fillStyle = '#fafafa';
  ctx.fillRect(plotX, plotY, plotW, plotH);
  ctx.strokeStyle = '#222222';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(plotX, plotY, plotW, plotH);

  ctx.fillStyle = '#eeeeee';
  ctx.fillRect(plotX, plotY + plotH - 34, plotW, 34);
  ctx.fillStyle = '#333333';
  ctx.font = 'bold 14px Pretendard, sans-serif';
  ctx.fillText('DOWNSTAGE / FOH', plotX + plotW / 2 - 70, plotY + plotH - 12);

  studioState.stageMarkers.forEach(m => {
    const mx = plotX + ((Number(m.x) || 50) / 100) * plotW;
    const my = plotY + ((Number(m.y) || 50) / 100) * (plotH - 36);
    const labelStr = `${m.code} ${m.label}${m.ch ? ' · ' + m.ch : ''}`;
    ctx.font = 'bold 16px Pretendard, sans-serif';
    const textW = ctx.measureText(labelStr).width;
    const boxW = textW + 24;
    const boxH = 34;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(mx - boxW / 2, my - boxH / 2, boxW, boxH);
    ctx.strokeStyle = '#000000';
    ctx.strokeRect(mx - boxW / 2, my - boxH / 2, boxW, boxH);
    ctx.fillStyle = '#000000';
    ctx.fillText(labelStr, mx - textW / 2, my + 6);
  });

  let curY = plotY + plotH + 48;
  ctx.font = 'bold 18px Pretendard, sans-serif';
  ctx.fillStyle = '#000000';
  ctx.fillText(`INPUT LIST (${studioState.inputRows.length})`, 64, curY);
  curY += 18;

  const cols = [90, 280, 260, 90, width - 128 - 700];
  const headers = ['CH', 'Source', 'Mic / DI', '48V', 'Notes'];
  let colX = 64;
  ctx.fillStyle = '#f2f2f2';
  ctx.fillRect(64, curY, width - 128, 36);
  ctx.strokeStyle = '#999999';
  ctx.lineWidth = 1;
  ctx.strokeRect(64, curY, width - 128, 36);

  headers.forEach((h, i) => {
    ctx.fillStyle = '#000000';
    ctx.font = 'bold 15px Pretendard, sans-serif';
    ctx.fillText(h, colX + 12, curY + 23);
    colX += cols[i];
  });
  curY += 36;

  studioState.inputRows.slice(0, 18).forEach(r => {
    let rx = 64;
    const vals = [r.ch, r.source, r.mic, r.phantom ? '48V' : '-', r.note];
    ctx.strokeStyle = '#cccccc';
    ctx.strokeRect(64, curY, width - 128, 34);
    vals.forEach((v, i) => {
      ctx.fillStyle = '#000000';
      ctx.font = '15px Pretendard, sans-serif';
      ctx.fillText(String(v || ''), rx + 12, curY + 22);
      rx += cols[i];
    });
    curY += 34;
  });

  curY += 28;
  const noteBoxW = (width - 152) / 2;
  ctx.font = 'bold 16px Pretendard, sans-serif';
  ctx.fillStyle = '#000000';
  ctx.fillText('FOH & MONITOR', 64, curY);
  ctx.fillText('POWER & BACKLINE', 88 + noteBoxW, curY);
  curY += 14;

  ctx.strokeStyle = '#cccccc';
  ctx.strokeRect(64, curY, noteBoxW, 130);
  ctx.strokeRect(88 + noteBoxW, curY, noteBoxW, 130);

  ctx.font = '15px Pretendard, sans-serif';
  ctx.fillStyle = '#222222';
  (studioState.audioSpec || '').split('\n').slice(0, 4).forEach((line, idx) => {
    ctx.fillText(line, 76, curY + 28 + idx * 24);
  });
  (studioState.stageSpec || '').split('\n').slice(0, 4).forEach((line, idx) => {
    ctx.fillText(line, 100 + noteBoxW, curY + 28 + idx * 24);
  });

  const link = document.createElement('a');
  const safeName = (studioState.riderTitle || 'stage-rider').trim().replace(/[^a-zA-Z0-9_-]+/g, '_');
  link.download = `${safeName}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

function addCueRow() {
  studioState.cueRows.push({
    id: 'c_' + Date.now() + '_' + (studioState.cueRows.length + 1),
    title: '',
    bpm: '',
    key: '',
    duration: '03:00',
    note: ''
  });
  saveStudioState();
  renderCueSheetRows();
  renderCueSheetSummary();
}

function updateCueRowField(rowId, field, value) {
  const row = studioState.cueRows.find(r => r.id === rowId);
  if (!row) return;
  row[field] = value;
  saveStudioState();
  renderCueSheetSummary();
}

function moveCueRow(index, delta) {
  const nextIdx = index + delta;
  if (nextIdx < 0 || nextIdx >= studioState.cueRows.length) return;
  const copy = [...studioState.cueRows];
  const [moved] = copy.splice(index, 1);
  copy.splice(nextIdx, 0, moved);
  studioState.cueRows = copy;
  saveStudioState();
  renderCueSheetRows();
}

function deleteCueRow(rowId) {
  studioState.cueRows = studioState.cueRows.filter(r => r.id !== rowId);
  saveStudioState();
  renderCueSheetRows();
  renderCueSheetSummary();
}

function parseDurationToSeconds(durStr) {
  const s = String(durStr || '').trim();
  if (!s) return 0;
  const parts = s.split(':').map(n => parseInt(n, 10));
  if (parts.some(n => Number.isNaN(n) || n < 0)) return 0;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

function formatSecondsToRuntime(totalSec) {
  const sec = Math.max(0, Math.floor(Number(totalSec) || 0));
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const remSec = sec % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(remSec).padStart(2, '0');
  if (hrs > 0) return `${String(hrs).padStart(2, '0')}:${mm}:${ss}`;
  return `${mm}:${ss}`;
}

function renderCueSheetSummary() {
  const titleEl = document.getElementById('cueEventTitleInput');
  const dateEl = document.getElementById('cueDateInput');
  if (titleEl) studioState.cueTitle = titleEl.value;
  if (dateEl) studioState.cueDate = dateEl.value;
  saveStudioState();

  const countVal = document.getElementById('cueItemCountVal');
  const runtimeVal = document.getElementById('cueTotalRuntimeVal');
  if (countVal) countVal.innerText = studioState.cueRows.length;
  const totalSec = studioState.cueRows.reduce((sum, r) => sum + parseDurationToSeconds(r.duration), 0);
  if (runtimeVal) runtimeVal.innerText = formatSecondsToRuntime(totalSec);
}

function renderCueSheetRows() {
  const tbody = document.getElementById('cueSheetBody');
  if (!tbody) return;

  tbody.innerHTML = studioState.cueRows.map((r, idx) => `
    <tr>
      <td style="font-weight:700; color:var(--text-secondary);">${idx + 1}</td>
      <td><input type="text" class="studio-cell-input" value="${escapeHtml(r.title)}" placeholder="Section / Song" oninput="updateCueRowField('${escapeHtml(r.id)}', 'title', this.value)"></td>
      <td><input type="text" class="studio-cell-input" value="${escapeHtml(r.bpm)}" placeholder="BPM" oninput="updateCueRowField('${escapeHtml(r.id)}', 'bpm', this.value)"></td>
      <td><input type="text" class="studio-cell-input" value="${escapeHtml(r.key)}" placeholder="Key" oninput="updateCueRowField('${escapeHtml(r.id)}', 'key', this.value)"></td>
      <td><input type="text" class="studio-cell-input" value="${escapeHtml(r.duration)}" placeholder="03:30" oninput="updateCueRowField('${escapeHtml(r.id)}', 'duration', this.value)"></td>
      <td><input type="text" class="studio-cell-input" value="${escapeHtml(r.note)}" placeholder="Cue Note" oninput="updateCueRowField('${escapeHtml(r.id)}', 'note', this.value)"></td>
      <td style="white-space:nowrap;">
        <button type="button" class="nav-btn studio-mini-btn" onclick="moveCueRow(${idx}, -1)">↑</button>
        <button type="button" class="nav-btn studio-mini-btn" onclick="moveCueRow(${idx}, 1)">↓</button>
        <button type="button" class="nav-btn danger-outline-btn studio-mini-btn" onclick="deleteCueRow('${escapeHtml(r.id)}')">×</button>
      </td>
    </tr>
  `).join('');
}

function buildCueMatrixLines() {
  const header = ['#', 'Title / Section', 'BPM', 'Key', 'Time', 'Cue Note'];
  const rows = studioState.cueRows.map((r, idx) => [
    String(idx + 1),
    r.title || '',
    r.bpm || '',
    r.key || '',
    r.duration || '',
    r.note || ''
  ]);
  const totalSec = studioState.cueRows.reduce((sum, r) => sum + parseDurationToSeconds(r.duration), 0);
  rows.push(['', 'TOTAL', '', '', formatSecondsToRuntime(totalSec), '']);
  return { header, rows };
}

function copyCueTableToClipboard() {
  const { header, rows } = buildCueMatrixLines();
  const tsv = [header, ...rows].map(cols => cols.map(c => String(c).replace(/\t|\n|\r/g, ' ')).join('\t')).join('\n');
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(tsv).then(() => alert(t('alertCopied'))).catch(() => {});
  }
}

function downloadCueCsv() {
  const { header, rows } = buildCueMatrixLines();
  const escapeCsvCell = (val) => `"${String(val || '').replace(/"/g, '""')}"`;
  const csvContent = '\uFEFF' + [header, ...rows].map(cols => cols.map(escapeCsvCell).join(',')).join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName = (studioState.cueTitle || 'cue-sheet').trim().replace(/[^a-zA-Z0-9_-]+/g, '_');
  a.href = url;
  a.download = `${safeName}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ============================================================================
   [SECTION 10] 앱 초기화 부트스트랩 (App Bootstrap)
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

  loadStudioState();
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