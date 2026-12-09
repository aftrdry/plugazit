// Decides whether a fetched store page is the product page, a "not found" page, or a page
// we could not read (bot wall, server error, network failure). Shared by sync and audit.
//
// Only the HTTP status, the <title> and where the request ended up are used. The body is not
// scanned for "not found" text: product pages carry that string in scripts, reviews and
// related-product names, which deleted live deals before.

export const PAGE_OK = 'ok';
export const PAGE_NOT_FOUND = 'not_found';
export const PAGE_BLOCKED = 'blocked';
export const PAGE_ERROR = 'error';

const NOT_FOUND_TITLE_RXS = [
  /^\s*(?:error\s*)?(?:404|410)\s*(?:error)?\s*(?:$|[|\-–—:·•])/i, // "404", "404 | Store", "Error 404 - Store"
  /\b(?:404|410)\s*(?:error\b|[-–—:|]\s*(?:page\s+)?not\s+found\b)/i, // "404 Error", "404 - Page Not Found"
  /\berror\s*(?:404|410)\b/i,
  /\bnot\s+found\b/i,
  /\b(?:page|product|item)\s+(?:does\s+not|doesn['’]t)\s+exist\b/i,
  /\b(?:can(?:no|['’])t|could\s+not)\s+be\s+found\b/i,
  /\bno\s+longer\s+available\b/i,
  /\bpage\s+introuvable\b|\bnicht\s+gefunden\b|\bp[aá]gina\s+no\s+encontrada\b|\bpagina\s+non\s+trovata\b/i
];

const BLOCKED_TITLE_RX =
  /\bjust\s+a\s+moment\b|\battention\s+required\b|\baccess\s+denied\b|\bare\s+you\s+(?:a\s+)?(?:human|robot)\b|\bcaptcha\b|\bsecurity\s+check\b|\bddos[-\s]guard\b|\btoo\s+many\s+requests\b|^\s*forbidden\b/i;

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" };

export function extractTitle(html) {
  const m = String(html || '').match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  if (!m) return '';
  return m[1]
    .replace(/&(amp|lt|gt|quot|apos|nbsp|#39);/gi, (_, e) => ENTITIES[e.toLowerCase()] || ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isNotFoundTitle(title) {
  const t = String(title || '').trim();
  return t.length > 0 && NOT_FOUND_TITLE_RXS.some(rx => rx.test(t));
}

// True when a request for a product path ended on the site's home page ("/", "/en", "/en-us/")
// or on an error path: stores do this for removed products instead of answering 404.
function redirectedAwayFromProduct(requestedUrl, finalUrl) {
  if (!requestedUrl || !finalUrl) return false;
  let req;
  let fin;
  try {
    req = new URL(requestedUrl);
    fin = new URL(finalUrl);
  } catch {
    return false;
  }
  const reqPath = req.pathname.replace(/\/+$/, '');
  const finPath = fin.pathname.replace(/\/+$/, '');
  if (!reqPath || reqPath === finPath) return false;
  if (/^(?:\/[a-z]{2}(?:[-_][a-z]{2})?)?$/i.test(finPath)) return true;
  return /(?:^|\/)(?:404|410|not-?found|page-?not-?found|error)(?:\/|\.html?$|$)/i.test(finPath);
}

// { status, html, title, requestedUrl, finalUrl, error } -> { kind, reason }
// - status: HTTP status, or undefined when the request never got a response.
// - title: the page title if already known (Playwright); otherwise read from html.
export function classifyPage({ status, html, title, requestedUrl, finalUrl, error } = {}) {
  if (!status && error) return { kind: PAGE_ERROR, reason: `request failed: ${error}` };
  if (status === 404 || status === 410) return { kind: PAGE_NOT_FOUND, reason: `HTTP ${status}` };
  if (status === 401 || status === 403 || status === 429) return { kind: PAGE_BLOCKED, reason: `HTTP ${status}` };
  if (status && (status < 200 || status >= 300)) return { kind: PAGE_ERROR, reason: `HTTP ${status}` };

  const pageTitle = title != null ? String(title).trim() : extractTitle(html);
  if (BLOCKED_TITLE_RX.test(pageTitle)) return { kind: PAGE_BLOCKED, reason: `bot check page (title "${pageTitle}")` };
  if (isNotFoundTitle(pageTitle)) return { kind: PAGE_NOT_FOUND, reason: `title "${pageTitle}"` };
  if (redirectedAwayFromProduct(requestedUrl, finalUrl)) {
    return { kind: PAGE_NOT_FOUND, reason: `redirected to ${finalUrl}` };
  }
  if (!html || String(html).length < 200) {
    return { kind: PAGE_ERROR, reason: error ? `empty page (${error})` : 'empty page' };
  }
  return { kind: PAGE_OK, reason: status ? `HTTP ${status}` : 'loaded' };
}
