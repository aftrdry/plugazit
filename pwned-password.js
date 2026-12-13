/* ============================================================================
   PlugAzit leaked-password check (Have I Been Pwned "Pwned Passwords")
   Uses the k-anonymity range API: only the first 5 hex characters of the
   password's SHA-1 hash leave the browser, never the password or full hash.
   Loaded in the browser as a classic <script> (window.PlugAzitPwned) and in
   Node tests through vm.
   ============================================================================ */
(function (root) {
  'use strict';

  var RANGE_URL = 'https://api.pwnedpasswords.com/range/';
  var TIMEOUT_MS = 4000;

  function toHex(buffer) {
    var bytes = new Uint8Array(buffer);
    var out = '';
    for (var i = 0; i < bytes.length; i++) out += (bytes[i] < 16 ? '0' : '') + bytes[i].toString(16);
    return out.toUpperCase();
  }

  async function sha1Hex(text, subtle) {
    var digest = await subtle.digest('SHA-1', new TextEncoder().encode(text));
    return toHex(digest);
  }

  /** Find the breach count for a hash suffix in a range response body (0 if absent or padding). */
  function countInRange(body, suffix) {
    var want = String(suffix).toUpperCase();
    var lines = String(body || '').split(/\r?\n/);
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      var idx = line.indexOf(':');
      if (idx < 0) continue;
      if (line.slice(0, idx).trim().toUpperCase() === want) {
        return parseInt(line.slice(idx + 1), 10) || 0;
      }
    }
    return 0;
  }

  /**
   * Check a password against Pwned Passwords.
   * Resolves { status: 'pwned', count } | { status: 'ok' } | { status: 'unknown' }.
   * 'unknown' means the check could not run (offline, blocked, timeout); callers
   * let the user continue in that case rather than blocking sign-up.
   */
  async function checkPassword(password, deps) {
    deps = deps || {};
    var fetchFn = deps.fetch || (typeof root.fetch === 'function' ? root.fetch.bind(root) : null);
    var subtle = deps.subtle || (root.crypto && root.crypto.subtle);
    var timeoutMs = deps.timeoutMs || TIMEOUT_MS;
    if (!password || !fetchFn || !subtle) return { status: 'unknown' };
    var controller = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = controller ? setTimeout(function () { controller.abort(); }, timeoutMs) : null;
    try {
      var hash = await sha1Hex(password, subtle);
      var res = await fetchFn(RANGE_URL + hash.slice(0, 5), {
        headers: { 'Add-Padding': 'true' },
        signal: controller ? controller.signal : undefined,
        credentials: 'omit',
        referrerPolicy: 'no-referrer'
      });
      if (!res || !res.ok) return { status: 'unknown' };
      var count = countInRange(await res.text(), hash.slice(5));
      return count > 0 ? { status: 'pwned', count: count } : { status: 'ok' };
    } catch (e) {
      return { status: 'unknown' };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  root.PlugAzitPwned = { checkPassword: checkPassword, countInRange: countInRange, sha1Hex: sha1Hex };
})(typeof window !== 'undefined' ? window : globalThis);
