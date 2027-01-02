// Does a post need the advertising label? Korean endorsement guidelines (추천·보증 심사지침) ask for it
// when the poster earns from a featured product. PlugAzit earns only through affiliate links, and
// those are set in one place on the site (app.js: STORE_AFFILIATE_PROGRAMS and the cross-store
// search buttons in every product popup). This reads that setup, so the label follows the site:
//   - a featured product whose store link carries an affiliate tag -> label;
//   - the popup's cross-store search buttons carry a tag (ADSR a_aid today) -> every featured
//     product is one tap from an affiliate link -> label on every post;
//   - app.js cannot be read or parsed -> label (never drop it by mistake).
import fs from 'fs';

const APP_JS = new URL('../../app.js', import.meta.url);

export function readAffiliateSetup(source) {
  const src = String(source || '');
  if (!/STORE_AFFILIATE_PROGRAMS\s*=\s*\[/.test(src)) return null;
  const consts = {};
  for (const m of src.matchAll(/const\s+([A-Z0-9_]+)\s*=\s*'([^']*)'/g)) consts[m[1]] = m[2];
  const value = v => (v.startsWith("'") ? v.slice(1, -1) : (consts[v] ?? ''));
  const block = src.slice(src.indexOf('STORE_AFFILIATE_PROGRAMS'), src.indexOf('];', src.indexOf('STORE_AFFILIATE_PROGRAMS')));
  const hosts = [];
  for (const m of block.matchAll(/\{\s*host:\s*\/(.+?)\/i,\s*(params|template):\s*([^}]*)\}/g)) {
    const [, rx, kind, rest] = m;
    const on = kind === 'template'
      ? /\{url\}/.test(rest)
      : [...rest.matchAll(/:\s*('[^']*'|[A-Z0-9_]+)/g)].some(p => value(p[1]) !== '');
    if (on) hosts.push(new RegExp(rx.replace(/\\\//g, '/'), 'i'));
  }
  const cross = src.slice(src.indexOf('function buildCrossStoreLinks'), src.indexOf('\n}\n', src.indexOf('function buildCrossStoreLinks')));
  // A search button carries a tag when its URL appends an ID from a non-empty constant or id map.
  const ids = [...cross.matchAll(/\$\{\s*([A-Z0-9_]+(?:\.[A-Za-z]+)?)\s*\?\s*`&/g)].map(m => m[1]);
  const idMap = {};
  const mapSrc = src.match(/SAMPLE_PACK_AFFILIATE_IDS\s*=\s*\{([^}]*)\}/);
  if (mapSrc) for (const m of mapSrc[1].matchAll(/(\w+):\s*('[^']*'|[A-Z0-9_]+)/g)) idMap[m[1]] = value(m[2]);
  const crossStoreTagged = ids.some(id => (id.includes('.') ? idMap[id.split('.')[1]] : consts[id]) ? true : false);
  return { hosts, crossStoreTagged };
}

let cached;
export function affiliateSetup() {
  if (cached === undefined) {
    try { cached = readAffiliateSetup(fs.readFileSync(APP_JS, 'utf8')); } catch { cached = null; }
  }
  return cached;
}

const hostOf = u => { try { return new URL(String(u)).hostname; } catch { return ''; } };

export function postNeedsAdLabel(cards, setup = affiliateSetup()) {
  if (!setup) return true;
  if (setup.crossStoreTagged) return true;
  return (cards || []).some(c => setup.hosts.some(rx => rx.test(hostOf(c.store))));
}
