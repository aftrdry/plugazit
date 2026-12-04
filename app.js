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

// [Moved to i18n.js]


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

function formatUsdPrice(usdAmount, { currency = currentCurrency, mode = "primary" } = {}) {
  const n = Number(usdAmount);
  const safeUsd = Number.isFinite(n) && n >= 0 ? n : 0;
  if (safeUsd === 0) return t(mode === "full" ? "freeBadge" : "freeShort");

  if (currency === "USD") {
    const num = mode === "axis"
      ? Math.round(safeUsd).toLocaleString("en-US")
      : (Number.isInteger(safeUsd) ? safeUsd.toLocaleString("en-US") : safeUsd.toFixed(2));
    return mode === "full" ? `$${num} USD` : `$${num}`;
  }

  const map = {
    KRW: { sym: "₩", loc: "ko-KR", rate: currentFxRates.KRW || FALLBACK_FX_RATES.KRW },
    JPY: { sym: "¥", loc: "ja-JP", rate: currentFxRates.JPY || FALLBACK_FX_RATES.JPY },
    TWD: { sym: "NT$", loc: "zh-TW", rate: currentFxRates.TWD || FALLBACK_FX_RATES.TWD }
  };
  const cfg = map[currency] || map.KRW;
  return `${cfg.sym}${Math.round(safeUsd * cfg.rate).toLocaleString(cfg.loc)}`;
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
  const safeHref = parseSafeHttpUrl(url);
  if (!safeHref) return false;
  const low = safeHref.toLowerCase();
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

  safe = safe.replace(/!\[이미지첨부\]\(([^\s)]+)\)/g, function(match, rawUrl) {
    const validUrl = parseSafeHttpUrl(rawUrl);
    if (!validUrl) return escapeHtml(match);
    return `<img src="${escapeHtml(validUrl)}" alt="Media" referrerpolicy="no-referrer" style="max-width:100%; border-radius:8px; margin:0.8rem 0; display:block;">`;
  });

  safe = safe.replace(/\[(동영상링크|오디오링크|링크)\]\(([^\s)]+)\)/g, function(match, label, rawUrl) {
    const validUrl = parseSafeHttpUrl(rawUrl);
    if (!validUrl) return escapeHtml(match);
    if (/^https:\/\/(w\.)?soundcloud\.com\//i.test(validUrl)) {
      const scUrl = encodeURIComponent(validUrl);
      return `<div class="inline-media-box"><iframe width="100%" height="166" scrolling="no" frameborder="no" allow="autoplay" src="https://w.soundcloud.com/player/?url=${scUrl}&color=%23d96b6b&auto_play=false&show_comments=true"></iframe></div>`;
    }
    if (/\.(mp3|wav|ogg|flac|m4a)(\?.*)?$/i.test(validUrl)) {
      return `<div class="inline-media-box"><audio controls preload="metadata" src="${escapeHtml(validUrl)}"></audio></div>`;
    }
    return `<a href="${escapeHtml(validUrl)}" target="_blank" rel="noopener noreferrer" style="color:var(--sale-red); text-decoration:underline; font-weight:600;">${escapeHtml(validUrl)}</a>`;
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
const SAVED_DEALS_STORAGE_KEY = 'plugazit_saved_deal_ids_v1';
const SCRAPPED_POSTS_STORAGE_KEY = 'plugazit_scrapped_post_ids_v1';
const CART_ITEMS_STORAGE_PREFIX = 'plugazit_cart_deal_ids_v1_';
const PREFS_UPDATED_AT_KEY = 'plugazit_prefs_updated_at_v1';

const sessionDeletedPosts = new Set();
const sessionDeletedDeals = new Set();
const sessionPostMeta = new Map();
const sessionLocalComments = new Map();
const sessionLocalReports = [];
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
    totalEl.innerText = formatUsdPrice(0);
    return;
  }

  const totalUsd = items.reduce((sum, d) => sum + (isFreeDealItem(d) ? 0 : (Number(d.discountPrice) || 0)), 0);
  totalEl.innerText = totalUsd === 0 ? t('freeBadge') : formatUsdPrice(totalUsd, { mode: "full" });

  listEl.innerHTML = items.map(d => {
    const safeDealId = typeof d.id === 'string' ? `'${d.id}'` : d.id;
    const safeStoreUrl = sanitizeUrl(d.storeUrl);
    const effectivePrice = isFreeDealItem(d) ? 0 : d.discountPrice;
    return `
      <div style="display:flex; justify-content:space-between; align-items:center; gap:0.8rem; padding:0.8rem 1rem; background:var(--bg-color); border:1px solid var(--silver-hairline); border-radius:3px;">
        <div style="min-width:0; flex:1; cursor:pointer;" onclick="closeModal('cartModal'); openDealDetailModal(${safeDealId});">
          <div style="font-size:0.72rem; color:var(--text-secondary); font-weight:600; text-transform:uppercase;">${escapeHtml(d.brand)} · <span style="color:var(--sale-red);">${escapeHtml(getDealBadgeLabel(d))}</span></div>
          <div style="font-size:0.95rem; font-weight:700; color:var(--text-primary); margin:0.12rem 0;">${escapeHtml(d.title)}</div>
          <div style="font-size:0.84rem; color:var(--sale-red); font-weight:600; font-variant-numeric:tabular-nums;">${escapeHtml(formatUsdPrice(effectivePrice))}</div>
        </div>
        <div style="display:flex; gap:0.4rem; flex-shrink:0;">
          <a href="${escapeHtml(safeStoreUrl)}" target="_blank" rel="noopener noreferrer" class="nav-btn" style="padding:0.35rem 0.65rem; font-size:0.76rem; text-decoration:none;">${escapeHtml(t('cartItemStore'))}</a>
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
  const views = (Number(post.views) || 0) + (Number(meta.extraViews) || 0);
  const likes = (Number(post.likes_count) || 0) + (Number(meta.extraLikes) || 0);
  const voted = Boolean(meta.voted);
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

// [Moved to catalog-rules.js]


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

async function fetchDealsFromSupabase() {
  dealsData.length = 0;
  if (!supabaseClient) { renderDeals(); return; }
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
        if (!resolvedUrl || !parseSafeHttpUrl(resolvedUrl) || isExcludedBrokenStoreUrl(resolvedUrl)) return;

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
        if (sessionDeletedDeals.has(dbDealId) || dealsData.some(d => String(d.id) === dbDealId)) return;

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
  const savedDealIds = getSavedDealIds();
  const cartDealIds = getCartDealIds();

  let filtered = dealsData.filter(d => !isDealExpired(d) && !sessionDeletedDeals.has(String(d.id)) && !isExcludedBrokenStoreUrl(d.storeUrl));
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
    const primaryPrice = formatUsdPrice(effectivePrice);
    const secondaryPrice = formatSecondaryPriceText(effectivePrice);
    const origPrice = d.original && !isFree ? formatUsdPrice(d.original) : '';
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
    const axisLabel = formatUsdPrice(gVal, { mode: "axis" });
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
  box.innerHTML = `<div><span class="ph-tooltip-date">${escapeHtml(dateStr)}</span><span class="ph-tooltip-season">${escapeHtml(seasonStr)}</span></div><div class="ph-tooltip-price">${escapeHtml(formatUsdPrice(priceVal))} <span style="color:var(--sale-red); margin-left:0.35rem;">(${escapeHtml(rateBadge)})</span></div>`;
}

function openDealDetailModal(id, skipHistory = false) {
  const deal = dealsData.find(d => String(d.id) === String(id));
  if (!deal || isDealExpired(deal)) return;
  currentOpenDealId = deal.id;
  const isFree = isFreeDealItem(deal);
  const effectivePrice = isFree ? 0 : deal.discountPrice;
  const detailContent = document.getElementById('dealDetailContent');
  const primaryDealPrice = formatUsdPrice(effectivePrice);
  const origPriceFormatted = deal.original && !isFree ? formatUsdPrice(deal.original) : '';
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
  const diffLowFormatted = formatUsdPrice(Math.max(0, effectivePrice - allTimeLow), currentCurrency);
  const timingEvaluation = !hasRichHistory
    ? t('metricTimingAvg')
    : (effectivePrice <= allTimeLow
        ? t('metricTimingLow')
        : (effectivePrice <= allTimeLow * 1.15 ? `${t('metricTimingNearPrefix')}${diffLowFormatted})` : t('metricTimingAvg')));

  const statusCardMainValue = timingEvaluation;
  const statusCardSubValue = hasRichHistory
    ? `${t('metricAvgSaleSub')}${formatUsdPrice(avgSaleUsd)}`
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
          <div class="ph-metric-value">${escapeHtml(formatUsdPrice(deal.original))}</div>
        </div>
        <div class="ph-metric-card">
          <div class="ph-metric-label">${escapeHtml(t('metricLow'))}</div>
          <div class="ph-metric-value" style="color:var(--sale-red);">${escapeHtml(formatUsdPrice(allTimeLow))}</div>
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
          <div class="ph-tooltip-price">${escapeHtml(formatUsdPrice(latestPriceVal))} <span style="color:var(--sale-red); margin-left:0.35rem;">(${latestOffRate > 0 ? `${escapeHtml(t('tooltipOffPrefix'))}${latestOffRate}%` : escapeHtml(t('tooltipRegular'))})</span></div>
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

function setCommunityCategory(cat, el) {
  document.querySelectorAll('#communityView .main-cat-bar .cat-chip').forEach(c => c.classList.remove('active'));
  if (el) el.classList.add('active');
  currentCommCat = cat;
  renderCommunityPosts();
}

function getCommentCountForPost(postId) {
  const strId = String(postId);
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
  await fetchAllCommentsSummary();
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
  const valid = parseSafeHttpUrl(url);
  if (!valid) return;
  insertTextAtEditorCursor(` [링크](${valid}) `);
}

function insertEditorMedia(type) {
  const url = prompt('https://', 'https://');
  const valid = parseSafeHttpUrl(url);
  if (!valid) return;
  if (type === 'image') insertTextAtEditorCursor(`\n![이미지첨부](${valid})\n`);
  else if (type === 'audio') insertTextAtEditorCursor(`\n[오디오링크](${valid})\n`);
  else insertTextAtEditorCursor(`\n[동영상링크](${valid})\n`);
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
      const key = String(editingPostId);
      sessionPostMeta.set(key, { ...(sessionPostMeta.get(key) || {}), editedCategory: category, editedTitle: title, editedContent: content, pluginTag, daw: currentUserDaw });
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
        sessionPostMeta.set(String(insertedData.id), { daw: currentUserDaw, pluginTag, extraViews: 1, extraLikes: 0 });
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
  const strId = String(post.id);
  if (!skipHistory) {
    const prevMeta = sessionPostMeta.get(strId) || {};
    sessionPostMeta.set(strId, { ...prevMeta, extraViews: (Number(prevMeta.extraViews) || 0) + 1 });
  }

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
  const key = String(post.id);
  const current = sessionPostMeta.get(key) || {};
  const nextVoted = !current.voted;
  sessionPostMeta.set(key, { ...current, voted: nextVoted, extraLikes: Math.max(0, (Number(current.extraLikes) || 0) + (nextVoted ? 1 : -1)) });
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
      const existing = sessionLocalComments.get(strPostId) || [];
      existing.push({ id: 'local_' + Date.now(), post_id: currentOpenPostId, user_id: currentUser?.id || 'local', author_nickname: nickname, author_daw: currentUserDaw, content, created_at: new Date().toISOString() });
      sessionLocalComments.set(strPostId, existing);
    }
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
  const scrappedIds = getScrappedPostIds();
  const savedDealIds = getSavedDealIds();
  const locTag = getLocaleTag();

  if (savedDealsEl) {
    const mySavedDeals = dealsData.filter(d => !isDealExpired(d) && savedDealIds.includes(String(d.id)) && !sessionDeletedDeals.has(String(d.id)));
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
                <p style="font-size:0.84rem; color:var(--sale-red); font-weight:600;">${escapeHtml(formatUsdPrice(effectivePrice))}</p>
              </div>
              <button type="button" class="nav-btn danger-outline-btn" style="padding:0.38rem 0.72rem; font-size:0.76rem; white-space:nowrap; flex-shrink:0;" onclick="toggleSaveDeal(${safeDealId}, event)">${escapeHtml(t('mpSavedRemove'))}</button>
            </div>
          `;
        }).join('');
  }

  if (rawCommunityPosts.length === 0) await fetchCommunityPosts();

  const myPosts = rawCommunityPosts.filter(p => isUserOwnerOfPost(p) && !sessionDeletedPosts.has(String(p.id)));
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
    const myScrapped = rawCommunityPosts.filter(p => scrappedIds.includes(String(p.id)) && !sessionDeletedPosts.has(String(p.id)));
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
    if (!parseSafeHttpUrl(storeUrl)) return;
    let customImg = document.getElementById('dealImgUrl')?.value.trim() || "";
    const ytInput = document.getElementById('dealYoutubeInput')?.value.trim() || "";
    const isFree = disc === 0;
    const rateNum = orig > 0 ? Math.round(((orig - disc) / orig) * 100) : (isFree ? 100 : 0);
    const rateStr = isFree ? "100% FREE" : `${rateNum}% OFF`;
    const defaults = buildDefaultSeasonalityAndHistory(orig, disc, rateNum);
    const expiresAtIso = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
    let insertedRowId = null;

    if (!isValidProductImageUrl(customImg, { brand, title }) && parseSafeHttpUrl(storeUrl)) {
      const autoFetched = await fetchOfficialProductImage(storeUrl, { brand, title });
      if (autoFetched) customImg = autoFetched;
    }

    if (supabaseClient) {
      const { data: { session } } = await supabaseClient.auth.getSession();
      if (!session || !isUserAdmin(session.user)) return;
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
      try {
        await supabaseClient.from('reports').insert([{
          target_type: newReport.targetType, target_id: String(newReport.targetId),
          target_title: newReport.targetTitle, reason: newReport.reason, detail: newReport.detail, reporter_email: newReport.reporterEmail
        }]);
      } catch (err) {}
    }
    sessionLocalReports.unshift(newReport);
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
    sessionLocalInquiries.unshift(newInquiry);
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

  const activePosts = rawCommunityPosts.filter(p => !sessionDeletedPosts.has(String(p.id)));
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
      syncSpreadTargetClasses();
      scheduleScrollSpreadUpdate();
    });
    observeTargets.forEach((node) => {
      observer.observe(node, { childList: true, subtree: false });
    });
  }
}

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

  initScrollSpreadMotion();
  await syncFxRatesWithCache();
  applyLocaleStaticUI();
  setupEnhancedEditorAndEffects();
  renderSubCategories();
  updateSavedDealCountBadge();
  updateScrappedPostCountBadge();
  updateCartCountBadge();
  renderDeals();
  scheduleScrollSpreadUpdate();
  await checkUserSession();
  await fetchDealsFromSupabase();
  scheduleScrollSpreadUpdate();
});