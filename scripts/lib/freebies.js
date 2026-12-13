// Curated free plugins, instruments, sample libraries and presets, with the rules a freebie must meet.
//
// A freebie is listed only when:
// 1. it is really free: the product page itself says so ("Free", "Free download", "$0") and the
//    offer is not conditional ("free with purchase", "free gift", "bonus when you buy", ...);
// 2. its kind is known: 'permanent' (always free, expires_at null) or 'limited' (free until a date,
//    expires_at set; the site shows "Free for a limited time · D-n");
// 3. it comes from the maker or a trusted store, on a direct product page (no blog, tutorial, root page);
// 4. its page answers (no 404/410, not an empty page);
// 5. it is not already listed: same URL, or the same product name, as any existing free deal.

import { isTrustedProductImage } from './taxonomy.js';

export const FREEBIE_KINDS = ['permanent', 'limited'];

// Checked on 2026-12-09 from a browser: every page answered 200 and says the product is free.
export const CURATED_FREEBIES = [
  // Already in the DB (ids 92-101): kept here so the list is the single source and is never re-inserted.
  { brand: 'Xfer Records', title: 'OTT (Multiband Upward/Downward Compressor)', category: 'Effects & FX', url: 'https://xferrecords.com/freeware', kind: 'permanent' },
  { brand: 'Tokyo Dawn Labs', title: 'TDR Nova (Parallel Dynamic Equalizer)', category: 'Mixing & Mastering', url: 'https://www.tokyodawn.net/tdr-nova/', kind: 'permanent' },
  { brand: 'Tokyo Dawn Labs', title: 'TDR Kotelnikov (Wideband Mastering Compressor)', category: 'Mixing & Mastering', url: 'https://www.tokyodawn.net/tdr-kotelnikov/', kind: 'permanent' },
  { brand: 'Kilohearts', title: 'Kilohearts Essentials (30+ Essential FX Suite)', category: 'Effects & FX', url: 'https://kilohearts.com/products/kilohearts_essentials', kind: 'permanent' },
  { brand: 'Native Instruments', title: 'Komplete Start (Free Synths, Samples & Effects Bundle)', category: 'Synths & Instruments', url: 'https://www.native-instruments.com/en/products/komplete/bundles/komplete-start/', kind: 'permanent' },
  { brand: 'u-he', title: 'TyrellN6 (Virtual Analog Synthesizer)', category: 'Synths & Instruments', url: 'https://u-he.com/products/tyrelln6/', kind: 'permanent' },
  { brand: 'Voxengo', title: 'SPAN (Real-Time FFT Audio Spectrum Analyzer)', category: 'Mixing & Mastering', url: 'https://www.voxengo.com/product/span/', kind: 'permanent' },
  { brand: 'Youlean', title: 'Youlean Loudness Meter 2 (LUFS Metering Plugin)', category: 'Mixing & Mastering', url: 'https://youlean.co/youlean-loudness-meter/', kind: 'permanent' },
  { brand: 'Polyverse Music', title: 'Wider (Stereo Widening Effect Plugin)', category: 'Effects & FX', url: 'https://polyversemusic.com/products/wider/', kind: 'permanent' },

  // New.
  { brand: 'Valhalla DSP', title: 'Valhalla Supermassive (Reverb & Delay)', category: 'Effects & FX', url: 'https://valhalladsp.com/shop/reverb/valhalla-supermassive/', kind: 'permanent' },
  { brand: 'Valhalla DSP', title: 'Valhalla Freq Echo (Frequency Shifter & Echo)', category: 'Effects & FX', url: 'https://valhalladsp.com/shop/delay/valhalla-freq-echo/', kind: 'permanent' },
  { brand: 'Valhalla DSP', title: 'Valhalla Space Modulator (Flanger & Doubler)', category: 'Effects & FX', url: 'https://valhalladsp.com/shop/modulation/valhalla-space-modulator/', kind: 'permanent' },
  { brand: 'Neural Amp Modeler', title: 'Neural Amp Modeler (NAM Amp Sim Plugin)', category: 'Effects & FX', url: 'https://www.neuralampmodeler.com/users', kind: 'permanent' },
  { brand: 'TONE3000', title: 'TONE3000 NAM Profiles & IR Library', category: 'Sample Packs & Presets', url: 'https://www.tone3000.com/about', kind: 'permanent' },
  { brand: 'MeldaProduction', title: 'MFreeFXBundle (37 Free Effects)', category: 'Effects & FX', url: 'https://www.meldaproduction.com/MFreeFXBundle', kind: 'permanent' },
  { brand: 'Softube', title: 'Saturation Knob (Saturation Plugin)', category: 'Mixing & Mastering', url: 'https://www.softube.com/plug-ins/saturation-knob', kind: 'permanent' },
  { brand: 'Decent Samples', title: 'Decent Sampler (Sample Player Plugin)', category: 'Synths & Instruments', url: 'https://www.decentsamples.com/product/decent-sampler-plugin/', kind: 'permanent' },
  { brand: 'iZotope', title: 'Vinyl (Lo-Fi Plugin)', category: 'Effects & FX', url: 'https://izotope.com/products/vinyl', kind: 'permanent' },
  { brand: 'iZotope', title: 'Ozone Imager (Stereo Imaging Plugin)', category: 'Mixing & Mastering', url: 'https://izotope.com/products/ozone-imager', kind: 'permanent' },
  { brand: 'Acustica Audio', title: 'VISTA (Audio & Plugin Analyzer)', category: 'Mixing & Mastering', url: 'https://www.acustica-audio.com/shop/products/VISTA', kind: 'permanent' },

  // Added 2026-12-13, each checked on the maker's own page (says "free" / "free download", no serial or purchase).
  // Arturia: Analog Lab V itself is paid; its free edition is Analog Lab Play. The page has no og:image, so the
  // product shot from the same page is given here.
  { brand: 'Arturia', title: 'Analog Lab Play (Free Synth & Keys Sound Library)', category: 'Synths & Instruments', url: 'https://www.arturia.com/products/software-instruments/analoglab/free', kind: 'permanent', image: 'https://medias.arturia.net/cdn-cgi/image/format=auto,quality=80,width=548/images/products/analoglab/analog-lab-play.png' },
  { brand: 'u-he', title: 'Podolski (Virtual Analog Synthesizer)', category: 'Synths & Instruments', url: 'https://u-he.com/products/podolski/', kind: 'permanent' },
  { brand: 'u-he', title: 'Zebralette (Spectral Synthesizer)', category: 'Synths & Instruments', url: 'https://u-he.com/products/zebralette/', kind: 'permanent' },
  { brand: 'u-he', title: 'Protoverb (Experimental Reverb)', category: 'Effects & FX', url: 'https://u-he.com/products/protoverb/', kind: 'permanent' },
  { brand: 'Tokyo Dawn Labs', title: 'TDR VOS SlickEQ (Mixing & Mastering EQ)', category: 'Mixing & Mastering', url: 'https://www.tokyodawn.net/tdr-vos-slickeq/', kind: 'permanent' },
  { brand: 'Voxengo', title: 'OldSkoolVerb (Vintage Algorithmic Reverb)', category: 'Effects & FX', url: 'https://www.voxengo.com/product/oldskoolverb/', kind: 'permanent' },
  { brand: 'Voxengo', title: 'MSED (Mid-Side Encoder/Decoder)', category: 'Mixing & Mastering', url: 'https://www.voxengo.com/product/msed/', kind: 'permanent' },

  // Film score / cinematic. Each runs in a free player (Spitfire Audio app, SINE Player, free Kontakt Player):
  // 8Dio's free libraries were left out because they need the paid full version of Kontakt, and NI's free
  // cinematic instruments (Irish Harp, Ethereal Earth) only come inside Komplete Start, listed above.
  { brand: 'Spitfire Audio', title: 'BBC Symphony Orchestra Discover (Free Orchestra Library)', category: 'Synths & Instruments', url: 'https://www.spitfireaudio.com/products/bbc-symphony-orchestra-discover', kind: 'permanent' },
  { brand: 'Orchestral Tools', title: 'Berlin Free Orchestra (Free Orchestral Library for SINE)', category: 'Synths & Instruments', url: 'https://www.orchestraltools.com/berlin-free-orchestra', kind: 'permanent' },
  { brand: 'Heavyocity', title: 'Foundations Staccato Strings (Free Cinematic Strings)', category: 'Synths & Instruments', url: 'https://heavyocity.com/products/foundations-staccato-strings', kind: 'permanent' },
  { brand: 'Heavyocity', title: 'Foundations Staccato Brass (Free Cinematic Brass)', category: 'Synths & Instruments', url: 'https://heavyocity.com/products/foundations-staccato-brass', kind: 'permanent' },
  { brand: 'Heavyocity', title: 'Foundations Emotive Choir (Free Choir Library)', category: 'Synths & Instruments', url: 'https://heavyocity.com/products/emotive-choir', kind: 'permanent' },
  { brand: 'Heavyocity', title: 'Foundations Piano (Free Scoring Piano)', category: 'Synths & Instruments', url: 'https://heavyocity.com/products/foundations-piano', kind: 'permanent' },

  // Added 2026-12-13 (owner asked for LUX strings and ProjectSAM). Checked on each maker page: "Free" / "$US 0.00",
  // runs in the free Kontakt Player. Each needs a free account on the maker's site (0-price checkout); the Kontakt
  // Player serial is issued free and activated in Native Access. ProjectSAM pages have no og:image and Sonuscore
  // gives only twitter:image, so the product artwork from the same page is given.
  { brand: 'Sonuscore', title: 'LUX Orchestral Strings Elements (Free Orchestral Strings)', category: 'Synths & Instruments', url: 'https://www.sonuscore.com/shop/lux-orchestral-strings-elements/', kind: 'permanent', image: 'https://www.sonuscore.com/wp-content/uploads/2026/04/SONU_LuxOrchestralStringsElements_Artwork.jpg' },
  { brand: 'ProjectSAM', title: 'The Free Orchestra (Free Cinematic Orchestra Library)', category: 'Synths & Instruments', url: 'https://projectsam.com/libraries/the-free-orchestra', kind: 'permanent', image: 'https://projectsam.com/img/products/the-free-orchestra/gui-1.jpg' },
  { brand: 'ProjectSAM', title: 'The Free Orchestra 2 (Free Cinematic Orchestra Library)', category: 'Synths & Instruments', url: 'https://projectsam.com/libraries/the-free-orchestra-2', kind: 'permanent', image: 'https://projectsam.com/img/products/the-free-orchestra-2/gui-1.jpg' },
  { brand: 'ProjectSAM', title: 'Lineage Percussion Free (Free Orchestral Percussion)', category: 'Synths & Instruments', url: 'https://projectsam.com/libraries/lineage-percussion-free', kind: 'permanent', image: 'https://projectsam.com/img/lineage-percussion/free-badge.png' },

  // Band instruments and synths (2026-12-13, owner's ask: "free instruments like Ample Lite, band and synth, trusted
  // brands"). Each maker page says free / freeware / open source, no purchase. SSD 5.5 Free needs a free Slate account.
  { brand: 'Ample Sound', title: 'Ample Guitar M Lite (Free Acoustic Guitar)', category: 'Synths & Instruments', url: 'https://www.amplesound.net/en/pro-pd.asp?id=7', kind: 'permanent' },
  { brand: 'Ample Sound', title: 'Ample Bass P Lite (Free Electric Bass)', category: 'Synths & Instruments', url: 'https://www.amplesound.net/en/pro-pd.asp?id=19', kind: 'permanent' },
  { brand: 'Impact Soundworks', title: 'Shreddage 3 Stratus FREE (Free Electric Guitar)', category: 'Synths & Instruments', url: 'https://impactsoundworks.com/product/shreddage-3-stratus-free-kp/', kind: 'permanent' },
  { brand: 'Steven Slate Drums', title: 'SSD 5.5 Free (Free Drum Sampler)', category: 'Synths & Instruments', url: 'https://stevenslatedrums.com/ssd5/free', kind: 'permanent', image: 'https://slateaudio.sfo2.cdn.digitaloceanspaces.com/drums-imgs/SSD%20Assets/SSD%20free%20v2.png' },
  { brand: 'MT Power Drum Kit', title: 'MT Power Drum Kit 2 (Free Rock & Pop Drum Kit)', category: 'Synths & Instruments', url: 'https://www.powerdrumkit.com/download76187.php', kind: 'permanent', image: 'https://www.powerdrumkit.com/images/drum_sampler.jpg' },
  { brand: 'Surge Synth Team', title: 'Surge XT (Open-Source Hybrid Synthesizer)', category: 'Synths & Instruments', url: 'https://surge-synth-team.org/surge-xt/', kind: 'permanent' },
  { brand: 'Dexed', title: 'Dexed (DX7 FM Synthesizer)', category: 'Synths & Instruments', url: 'https://asb2m10.github.io/dexed/', kind: 'permanent', image: 'https://raw.githubusercontent.com/asb2m10/dexed/master/assets/ui/GlobalEditor_1728x288.png' },
  { brand: 'TAL Software', title: 'TAL-NoiseMaker (Virtual Analog Synthesizer)', category: 'Synths & Instruments', url: 'https://tal-software.com/products/tal-noisemaker', kind: 'permanent' },
  { brand: 'TheWaveWarden', title: 'Odin 2 (Semi-Modular Synthesizer)', category: 'Synths & Instruments', url: 'https://thewavewarden.com/pages/odin-2', kind: 'permanent' }
];

export const FREEBIE_DOMAINS = [
  'xferrecords.com', 'tokyodawn.net', 'kilohearts.com', 'native-instruments.com', 'u-he.com', 'voxengo.com',
  'youlean.co', 'polyversemusic.com', 'valhalladsp.com', 'neuralampmodeler.com', 'tone3000.com',
  'meldaproduction.com', 'softube.com', 'decentsamples.com', 'izotope.com',
  'acustica-audio.com', 'pluginboutique.com', 'spitfireaudio.com', 'arturia.com', 'vital.audio',
  'orchestraltools.com', 'heavyocity.com', '8dio.com', 'sonuscore.com', 'projectsam.com',
  'amplesound.net', 'impactsoundworks.com', 'stevenslatedrums.com', 'powerdrumkit.com', 'surge-synth-team.org',
  'asb2m10.github.io', 'tal-software.com', 'thewavewarden.com'
];

// Never listed, whatever the page says (removed on 2026-12-09 at the owner's request).
export const BLOCKED_FREEBIE_DOMAINS = [
  { domain: 'airwindows.com', reason: 'not a recognised store; product images were YouTube thumbnails' }
];

export function isBlockedFreebieUrl(url) {
  const host = hostOf(url);
  return !!host && BLOCKED_FREEBIE_DOMAINS.some(b => host === b.domain || host.endsWith(`.${b.domain}`));
}

const DB_CATEGORIES = ['Effects & FX', 'Mixing & Mastering', 'Synths & Instruments', 'Sample Packs & Presets'];
const CONDITIONAL_FREE_RX = /\b(?:free\s+with\s+(?:any\s+)?(?:purchase|order|subscription)|free\s+gift|bonus\s+(?:with|when)|when\s+you\s+(?:buy|spend|purchase)|with\s+any\s+purchase|spend\s+[$€£]?\d+|free\s+trial|trial\s+version|demo\s+version|requires?\s+(?:purchase|paid))\b/i;
const SPAM_RX = /\b(?:cracked?|warez|keygen|torrent|pirate|nulled|free\s+(?:pdf|ebook|course|tutorial))\b/i;
const NON_PRODUCT_PATH_RX = /\/(?:blog|news|tutorials?|articles?|category|tag|author|search\?|feed|cart|checkout|account|login)(?:\/|$)/i;
const FREE_PROOF_RX = /\bfree\b|\$\s?0(?:\.00)?\b|€\s?0(?:[.,]00)?\b|open[-\s]source/i;
// "Free" libraries that only open in a paid host are not free (8Dio: "Full Retail version of Kontakt
// 5.8.1 or later required. Not compatible with the free Kontakt Player").
const REQUIRES_PAID_HOST_RX = /\b(?:full\s+(?:retail\s+)?version\s+of\s+kontakt[^.]{0,30}required|kontakt\s*v?\d+(?:\.\d+)*\s+full\s+retail(?:\s+version)?\s*(?:\(or\s+later\)\s*)?required|not\s+compatible\s+with\s+the\s+free\s+kontakt\s+player|requires?\s+(?:the\s+)?full\s+(?:retail\s+)?(?:version\s+of\s+)?kontakt)\b/i;
const GONE_RX = /\b(?:page\s+not\s+found|404\s+error|no\s+longer\s+available|discontinued|product\s+(?:is\s+)?unavailable)\b/i;

export function hostOf(url) {
  try { return new URL(String(url)).hostname.replace(/^www\./, '').toLowerCase(); } catch { return ''; }
}

export function normalizeFreebieUrl(url) {
  try {
    const u = new URL(String(url).trim());
    // A product id in the query names the product on some maker sites (Ample Sound: pro-pd.asp?id=7), so keep it.
    const id = u.searchParams.get('id');
    return `${u.hostname.replace(/^www\./, '').toLowerCase()}${u.pathname.replace(/\/+$/, '').replace(/\.html?$/i, '').toLowerCase()}${id ? `?id=${id.trim().toLowerCase()}` : ''}`;
  } catch {
    return '';
  }
}

// "TDR Nova (Parallel Dynamic Equalizer)" -> "tdr nova"; "Valhalla Supermassive" -> "valhalla supermassive"
export function normalizeFreebieTitle(title) {
  return String(title || '')
    .toLowerCase()
    .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
    .replace(/\b(?:free|plugin|plug-in|vst3?|au|aax|download|version|by)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

// Rules 1 (conditional offers), 2, 3. Returns { ok, reason }.
export function validateFreebie(item, now = new Date()) {
  if (!item || typeof item !== 'object') return { ok: false, reason: 'empty' };
  const title = String(item.title || '').trim();
  const url = String(item.url || '').trim();
  if (title.length < 3 || !String(item.brand || '').trim()) return { ok: false, reason: 'missing title or brand' };
  if (!DB_CATEGORIES.includes(item.category)) return { ok: false, reason: `unknown category ${item.category}` };
  if (!FREEBIE_KINDS.includes(item.kind)) return { ok: false, reason: `unknown kind ${item.kind}` };
  if (item.kind === 'limited') {
    const t = Date.parse(item.expires_at || '');
    if (!Number.isFinite(t)) return { ok: false, reason: 'limited freebie without an end date' };
    if (t <= now.getTime()) return { ok: false, reason: 'limited freebie already ended' };
  } else if (item.expires_at) {
    return { ok: false, reason: 'permanent freebie with an end date' };
  }
  if (!/^https:\/\//i.test(url)) return { ok: false, reason: 'not https' };
  let u;
  try { u = new URL(url); } catch { return { ok: false, reason: 'bad url' }; }
  if (!u.pathname || u.pathname === '/') return { ok: false, reason: 'root page, not a product page' };
  if (NON_PRODUCT_PATH_RX.test(u.pathname)) return { ok: false, reason: 'not a product page' };
  const host = hostOf(url);
  if (isBlockedFreebieUrl(url)) return { ok: false, reason: `blocked domain ${host}` };
  if (!FREEBIE_DOMAINS.some(d => host === d || host.endsWith(`.${d}`))) return { ok: false, reason: `untrusted domain ${host}` };
  const text = `${title} ${item.note || ''}`;
  if (SPAM_RX.test(text)) return { ok: false, reason: 'spam' };
  if (CONDITIONAL_FREE_RX.test(text)) return { ok: false, reason: 'conditional offer' };
  return { ok: true, reason: '' };
}

// Rule 5. existingRows: deals rows ({ title, source_url, affiliate_url, is_free }) of any state, so a
// freebie that was deactivated on purpose is not brought back.
export function dedupeFreebies(items, existingRows = []) {
  const urls = new Set();
  const titles = new Set();
  for (const r of existingRows) {
    for (const link of [r.source_url, r.affiliate_url]) {
      const n = normalizeFreebieUrl(link);
      if (n) urls.add(n);
    }
    if (r.is_free) {
      const t = normalizeFreebieTitle(r.title);
      if (t) titles.add(t);
    }
  }
  const fresh = [];
  const dupes = [];
  for (const it of items) {
    const nu = normalizeFreebieUrl(it.url);
    const nt = normalizeFreebieTitle(it.title);
    if ((nu && urls.has(nu)) || (nt && titles.has(nt))) {
      dupes.push(it);
      continue;
    }
    urls.add(nu);
    titles.add(nt);
    fresh.push(it);
  }
  return { fresh, dupes };
}

// Rules 1 and 4 against the page as loaded: { status, text } -> { ok, reason }.
// A listed freebie that is not one of the curated entries (i.e. it came from a store feed) and whose
// page now shows it needs a paid host is taken down by the sync, like a 404.
export function isCuratedFreebieUrl(url) {
  const n = normalizeFreebieUrl(url);
  return !!n && CURATED_FREEBIES.some(it => normalizeFreebieUrl(it.url) === n);
}

export function checkFreebiePage({ status, text }) {
  if (!Number.isFinite(status) || status >= 400) return { ok: false, reason: `HTTP ${status}` };
  const body = String(text || '').replace(/\s+/g, ' ');
  if (body.length < 200) return { ok: false, reason: 'empty page' };
  if (GONE_RX.test(body.slice(0, 1500))) return { ok: false, reason: 'product gone' };
  if (!FREE_PROOF_RX.test(body)) return { ok: false, reason: 'page does not say it is free' };
  if (REQUIRES_PAID_HOST_RX.test(body)) return { ok: false, reason: 'needs a paid host (full Kontakt)' };
  return { ok: true, reason: '' };
}

export function freebieToDealRow(item, nowIso, todayIsoDate) {
  return {
    brand: item.brand,
    title: item.title,
    category: item.category,
    original_price: 0,
    sale_price: 0,
    discount_rate: 100,
    is_free: true,
    is_active: true,
    source_url: item.url,
    affiliate_url: item.url,
    expires_at: item.kind === 'limited' ? new Date(item.expires_at).toISOString() : null,
    price_history: [{ date: todayIsoDate, price: 0 }],
    updated_at: nowIso,
    // Only for a maker page without og:image, and only a trusted product image (never a YouTube thumbnail).
    ...(item.image && isTrustedProductImage(item.image) ? { image_url: item.image } : {})
  };
}

// Store-feed freebies (brand-sources.js shopifyFreebiesFromProducts) are checked a few per sync run.
// The window moves every run (6 h), so over a day every new free product gets its page check even when
// the first ones keep failing it (8Dio freebies that need the full Kontakt).
export const AUTO_FREEBIES_PER_RUN = 6;
export function pickAutoFreebiesForRun(items, nowMs = Date.now(), perRun = AUTO_FREEBIES_PER_RUN) {
  const list = Array.isArray(items) ? items : [];
  if (list.length <= perRun) return list.slice();
  const run = Math.floor((Number(nowMs) || 0) / (6 * 60 * 60 * 1000));
  const start = (run * perRun) % list.length;
  const out = [];
  for (let i = 0; i < perRun; i++) out.push(list[(start + i) % list.length]);
  return out;
}
