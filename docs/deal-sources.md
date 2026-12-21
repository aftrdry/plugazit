# Deal sources, categories and freebies

How PlugAzit collects deals, which sources work, which don't and why. Checked from the sync's own
headless browser on 2026-12-09.

## Price rules (all sources)

Every paid deal is priced by the shared extractor `scripts/lib/price-extract.js`, the same code the
audit uses:

- the price pair comes from the rendered product page's purchase panel (struck price + sale price);
- the discount rate is the store's own badge when the page shows one, otherwise rounded down;
- the end date comes from the page ("until Jan 05", "until Dec, 25", "ends March 3rd, 2027");
- EUR/GBP prices are converted to USD (`USD_RATE`), and a page showing one price with nothing struck
  through is "not on sale" (the audit deactivates it);
- guards: sale ≥ $4, discount 5–92 %, original ≤ 35 × sale.

## Brand stores

| Brand | Source | How | Status |
|---|---|---|---|
| Universal Audio (UAD), incl. Neve | `uaudio.com/collections/plug-ins-on-sale/products.json` | Shopify JSON picks candidates (Neve kept as priority), rendered page prices them | ✅ automatic |
| Plugin Alliance (Brainworx, SPL, Lindell, Manley, …) | `plugin-alliance.com/collections/all-products/products.json` | same; brand = the product's vendor | ✅ automatic |
| Plugin Alliance — Brainworx pass | same feed | vendor Brainworx only, up to 30 per run (added 2026-12-21: Brainworx is 54 of the store's 212 products but shared its 20 places with 30+ makers); duplicates of the pass above are dropped | ✅ automatic |
| iZotope | `izotope.com/collections/all/products.json` | same | ✅ automatic (no sale on 2026-12-09: 0 candidates) |
| Soundtoys | `soundtoys.com/products/` listing | rendered listing → product pages; extractor rule for `span.full-price.saledisplay` (regular price shown without a line-through) | ✅ automatic |
| Acustica Audio | `acustica-audio.com/store` listing | rendered listing → `/shop/products/<ID>`; no `<h1>` (title from `<title>`), EUR, end date "until Dec, 25" | ✅ automatic, **EUR → USD estimate** |
| Plugin Boutique, Waves, APD | existing discovery | unchanged; PB maker is now read from the page (`/manufacturers/…` link) | ✅ |
| FabFilter | `fabfilter.com/shop` | — | ❌ no price on the product page; prices appear only in the region-routed checkout (`checkout.fabfilter.com`) |
| Neural DSP | `neuraldsp.com` | — | ❌ geo pricing (EUR here) and sales applied in the cart, so the page never shows the sale |
| Valhalla DSP | `valhalladsp.com` | freebies list | ℹ️ fixed prices, no sales; free plugins are curated |
| TONE3000 (NAM) | `tone3000.com` | freebies list | ℹ️ free community library of NAM profiles/IRs, not store deals |

### Film score / cinematic (virtual instruments, sample libraries, presets)

Checked 2026-12-09. Dry preview (store JSON → rendered page → shared extractor, nothing written):
Spitfire 1/1, Heavyocity 20/20, Native Instruments cinematic 27/27 pages priced (48/48); 3 products
sold in two stores kept once. Where the store JSON and the page disagreed (Spitfire 191/239 vs
231/289 USD; Heavyocity bundles whose JSON "compare at" is higher than the struck price on the page)
the page was used. Titles come from the store feed for these sources, because the page `<h1>` can be
a tagline (NI "THE DEFINITIVE ORCHESTRAL PORTFOLIO" for "Symphony Series - Collection").

| Maker / store | Source | How | Status |
|---|---|---|---|
| Spitfire Audio | `spitfireaudio.com/collections/all/products.json` | Shopify JSON → page opened with `?currency=USD` | ✅ automatic. The JSON is in another currency (191/239), so the USD page (231/289) is the price of record |
| Heavyocity | `heavyocity.com/collections/all/products.json` | Shopify JSON → page | ✅ automatic. No `<h1>`, and the regular price is struck through by CSS only, so the extractor now also reads CSS `line-through` (generic stores only) |
| 8Dio | `8dio.com/collections/all/products.json` | Shopify JSON → page | ✅ automatic (0 sales on 2026-12-09) |
| Native Instruments store, cinematic | `native-instruments.com/collections/all/products.json` (6 pages) | only products tagged `cinematic` / `genre-cinematic` / `genre-orchestral` **and** sold by a standard film maker (NI, Heavyocity, Spitfire, Orchestral Tools, 8Dio, Cinesamples, ProjectSAM, Sonokinetic, Strezov, Soundiron, Sonuscore, Soniccouture, Sample Logic, Audiobro, Output, Impact Soundworks, Evolution Series, Sonixinema) | ✅ automatic. "You save $332.80" is no longer read as a price; a "Page not found" page is never priced |
| Orchestral Tools | `orchestraltools.com/store` | — | ↪️ JavaScript store, no feed or HTML prices; its sales come through the NI store; Berlin Free Orchestra curated |
| Cinesamples | `cinesamples.com` | — | ↪️ no feed (`/products` 404); covered through the NI store |
| ProjectSAM | `projectsam.com` | — | ↪️ host not reachable from the pipeline; covered through the NI store |
| Sonokinetic | `sonokinetic.net` | — | ↪️ prices converted from EUR for the visitor, sales not struck through; covered through the NI store |
| Audiobro | `audiobro.com` | — | ❌ host not reachable from the pipeline (add `audiobro.com` to the allowed hosts, then check the markup) |
| Output | `output.com` | — | ❌ JavaScript app shell and subscription products; Output deals come through Plugin Boutique |
| Spectrasonics | `spectrasonics.net` | — | ℹ️ fixed prices, dealers only |
| Sample Logic | `samplelogic.com/products/` | — | ⚠️ the extractor reads the price (no sale today) but some pages start with a marketing heading ("What is ARPOLOGY STRINGS?"); semi-automatic until a sale appears |
| u-he | `u-he.com/shop/` | — | ℹ️ fixed prices outside seasonal sales; deals come through Plugin Boutique |
| Best Service | `bestservice.com/en/sale.html` | — | ❌ reseller, JavaScript prices in EUR |

The same product sold in two stores (Heavyocity "Gravity" on heavyocity.com and in the NI store) is
kept once, from the maker's own store (`dedupeCandidatesByProduct`).

The list of blocked sources also lives in code: `BLOCKED_BRAND_SOURCES` in `scripts/lib/brand-sources.js`.

### Sample packs & presets (official expansions only)

Sample packs and presets are listed only from a maker's own store and only for the maker's own
software. Third-party pack shops (ADSR, Loopmasters, Cymatics, ...) and titles such as "sample pack",
"loops" or "preset pack" stay blocked (`NON_STANDARD_NOISE_RX`), as before.

| Source | Where | Rule | Status (2026-12-12) |
|---|---|---|---|
| Native Instruments instruments & effects | `native-instruments.com/collections/all/products.json` | vendor Native Instruments, tags `instruments` / `synthesizers` / `samplers` / `effects`; no cinematic/orchestral items (left to the cinematic source, which also handles other makers' libraries listed under NI's name), no expansions, bundles, collections or hardware; up to 30 per run | ✅ automatic (added 2026-12-21; ~290 NI instruments were on sale but only the cinematic ones were read) |
| Native Instruments expansions | `native-instruments.com/collections/all/products.json` | tags `maschine-expansions` / `massive-x-expansions` / `leap-expansions`, vendor Native Instruments only (no third-party Leap packs, no Akai MPC editions, no bundles); the title gets the product line, e.g. "Borough Chops (Maschine Expansion)"; up to 16 per run, the lines take turns, newest first | ✅ automatic. 279 expansions at −50% in the holiday sale; 4 pages checked by hand, price and image read correctly |
| Toontrack sound expansions | `toontrack.com/wp-json/wc/store/v1/products?on_sale=true` (WooCommerce Store API) | Toontrack's own categories `sdx` / `ezx` / `ekx` / `ebx` only (no MIDI packs, no EZmix presets, no bundles); USD prices only; up to 16 per run, the four lines take turns, deepest discount first | ✅ automatic. Priced from the product page's plain HTML price block ("Regular USD 89 · Sale USD 71", `STATIC_VERIFIED_HOST_RX`), because its JSON-LD carries the same numbers under wrong currencies (143 "EUR"). 8/8 dry-run candidates matched the page |
| IK Multimedia | `ikmultimedia.com/collections/all/products.json` (official Shopify store) | vendor "IK Multimedia", product type Software only (no hardware/accessories); no add-ons, no Total Studio bundles; up to 30 per run | ✅ automatic. Includes IK's own plugins (AmpliTube, SampleTank, MODO, T-RackS, TONEX…) as well as TONEX tone packs; tone packs → Sample Packs & Presets / IR / Amp Profiles. Pages are checked in USD (`?currency=USD`, `withStoreCurrencyHint`) because the store otherwise shows EUR. Edition pages such as AmpliTube 5 MAX v2 open the family page with the base edition's price, so an IK item is added only when the page price matches the feed (`requireHintMatch`) |
| Arturia sound banks | `arturia.com` | — | ⏳ not added yet: Arturia's sound-bank store has not been located |

Classification: "Massive X Expansion" → Presets, "Leap Expansion" → Drum Kits / Loops,
"Maschine Expansion" → Sample Packs; Toontrack SDX / EZX → Drum Kits / Loops, EKX / EBX → Sample Packs. A brand's sample/preset items have their own cap
(`contentBrandMax`: 12), so they do not take the places of its plugins (`brandMax`: 25).

On the site, the 샘플팩 / 프리셋 tab is shown only while it has at least one paid item (free ones are
listed under FREE); when it empties, a visitor on that tab is moved to 전체.

### Ways to cover the ❌ sources

- **Store pages at a reseller.** FabFilter and Neural DSP products sold on Plugin Boutique / Sweetwater
  are already picked up there when they are on sale, priced by the same extractor.
- **Manual / semi-automatic queue.** A deal row can be added by hand with the store URL; the audit then
  re-prices it from that URL every run (only where the URL shows a price — not FabFilter/Neural DSP pages).
- **Not done on purpose:** reading cart or checkout pages (needs a session, changes by region) and
  scraping behind bot checks.

### Limits

- Acustica prices are euros converted at a fixed rate (`USD_RATE.EUR`), so the USD figure is an estimate;
  the discount rate and end date are exact.
- Region/VAT: Plugin Boutique was checked for Korean VAT earlier; other stores were read from a US
  browser and are assumed to show the same price to everyone.
- Shopify JSON is only a hint: when it disagrees with the page the page wins and the sync logs
  `[PRICE HINT]`.
- Each brand source adds at most `BRAND_SOURCE_MAX` (default 20) candidates per run, deepest discounts first.
- Hosts this container could not reach (klanghelm.com, github.io, projectsam.com, audiobro.com) were not
  checked; they may work in GitHub Actions but are left out until verified.
- Film stores add up to 20 candidates per run (NI cinematic: 30), deepest discounts first; Heavyocity
  keeps most of its catalogue discounted, so the list rotates as prices change.

## Categories

`deal-taxonomy.js` (repo root) is shared by the site (`window.PlugAzitTaxonomy`) and the sync
(`scripts/lib/taxonomy.js`). The DB keeps its four categories; the site derives main/sub categories
from title, brand, store hints (`/1-Instruments/`, `/2-Effects/`, tags) and, last, the DB category:

- **Mixing & Mastering:** EQ, Compressor/Limiter, Reverb/Delay, De-Esser/Dynamic, Saturation/Tape, Mastering Chain, Channel Strip/Console
- **Synths & Instruments:** Analog/Synth, Sample Library, Cinematic/Orchestral, Drum/Percussion, Keys/Piano, Guitar/Bass
- **Effects & FX:** Pitch/Vocal, Utility/Analyzer, Modulation, Amp Sim/Guitar FX
- **Sample Packs & Presets:** Sample Packs, Presets, Drum Kits / Loops, IR / Amp Profiles (NAM captures, cab IRs)
- **Free:** Free Synths, Free FX, Free Mixing, Free Samples/Presets (from the item's paid category)

Film score detail tag (`classifyDeal(...).tag`, shown on cards and in the popup as
"# Cinematic/Orchestral · Strings"):

- instruments (`Cinematic/Orchestral`): Choir/Vocal, Strings, Brass, Woodwinds, Cinematic Percussion,
  Cinematic Synth/Hybrid, Guitar/Bass, Keys/Harp/Mallets, Orchestra;
- sample packs: Risers & Impacts, Foley & Ambience, Cinematic Loops, One-shots/SFX (else Cinematic Samples);
- presets: Ambient Presets, Film/Trailer Presets.

Instruments by film-library makers (Spitfire, Heavyocity, 8Dio, Orchestral Tools, …) or tagged
cinematic by the store go to `Cinematic/Orchestral` before the keyword rules, because their ad copy
("dynamic", "tape", "compressed") would otherwise file a drum library under Compressor. Effect plugins
by those makers (Heavyocity PUNISH, "Creative FX Bundle") stay effects. The detail tag only uses the
product name and the store's own tags; with no evidence there is no tag, rather than a guess.

## Product images

`deal-taxonomy.js` decides which images may be stored or shown (`isTrustedProductImage`), in the sync
and on the site alike:

- never a video thumbnail (`ytimg.com`, `youtube.com`, `/vi/<id>/hqdefault.jpg`, Vimeo);
- never a site-wide banner or logo (`…PREVIEW-IMAGE…`, `homepage_hero`, `logo-…`, `og-logo`,
  `social-share`, `default-share`, placeholder);
- the page's og:image first, then twitter:image (Soundtoys: generic og:image, product twitter:image);
- `&amp;` decoded and `http://` upgraded to `https://`.

- never a language flag, icon, sprite or payment mark (`flag_en.png`, `…-icon.png`, `paypal.svg`);
- on the site, an image that loads at 160 px wide or less, or 60 px tall or less, counts as an icon and
  the card shows its placeholder.

With no trusted image the card shows its placeholder.

`supabase/functions/fetch-og-image` (source added 2026-12-13) fills a card that has no image: an `<img>`
whose file name or alt text names the product (a word of the page path) wins, then og:image /
twitter:image. Keywords are matched on whole words of the file name and alt text, never the host:
version 2 read `main.manda-audio.com/images/flag_en.png` as a "main" UI shot and showed a US/UK flag
on MT Power Drum Kit 2.

## Freebies

`scripts/lib/freebies.js` holds the curated list and the rules:

1. really free — the page says "Free" / "$0" / open source, and the offer is not conditional
   (free with purchase, free gift, bonus when you spend, trial/demo);
2. `permanent` (no end date) or `limited` (end date required, shown as "Free for a limited time · D-n");
3. maker or trusted store domain, direct product page (no root, blog or tutorial page);
4. the page answers (no 404/410, not empty, not "no longer available");
5. no duplicates: same URL or same normalized product name as any existing deal row — deactivated rows
   included, so a freebie removed on purpose is not brought back.

The sync inserts new freebies that pass, and deactivates (never deletes) a listed freebie whose page
returns 404/410.

Also:

- a "free" library that needs a paid host is not free (8Dio: "Full Retail version of Kontakt required,
  not compatible with the free Kontakt Player");
- blocked domains are never listed whatever the page says (`BLOCKED_FREEBIE_DOMAINS`: airwindows.com,
  removed 2026-12-09 at the owner's request); the sync's `BLOCKED_DOMAINS` and the site's
  `EXCLUDED_BROKEN_URLS` block it too.

Film score freebies (2026-12-09): Spitfire BBC Symphony Orchestra Discover, Orchestral Tools Berlin
Free Orchestra, Heavyocity Foundations Staccato Strings / Staccato Brass / Emotive Choir / Piano. Left
out: 8Dio free libraries (need full Kontakt), NI Irish Harp / Ethereal Earth (only inside Komplete
Start, already listed), Spitfire LABS (no per-instrument product page the pipeline can read),
Pianobook (community uploads of uneven quality).

More freebies (2026-12-13), each checked on the maker's page: Arturia Analog Lab Play, u-he Podolski /
Zebralette / Protoverb, TDR VOS SlickEQ, Voxengo OldSkoolVerb / MSED.

- Arturia: Analog Lab V itself is paid ($99+). Its free edition is Analog Lab Play (100 sounds).
- The Arturia page has no og:image, so its entry gives `image:` (the product shot on that page). A curated
  `image` is used only when `isTrustedProductImage` passes; other entries keep the og:image path.
- Left out:
  - Plugin Alliance bx_solo and bx_cleansweep V2 (paid now)
  - iZotope Vocal Doubler (already listed from the store feed; iZotope is at the 4-per-brand cap)
  - IK AmpliTube 5 CS / SampleTank 4 CS (the IK site answers bots with a verification page, so the page
    check cannot pass)
  - Vital (the page leads with the subscription)
  - Surge XT, Spitfire LABS (now on Splice), Baby Audio, Klanghelm DC1A, Venn Free Clip, Tritik Krush (not
    checked yet)

Orchestral freebies (2026-12-13, owner's ask: "LUX strings" and "SAM orchestra"): Sonuscore LUX Orchestral
Strings Elements, ProjectSAM The Free Orchestra / The Free Orchestra 2 / Lineage Percussion Free.

- Each page says free ("$US 0.00", "100% free", "FREE") and each runs in the free Kontakt Player.
- Each needs a free account on the maker's site (a 0-price checkout); the Kontakt Player serial is issued free
  and activated in Native Access. No purchase.
- ProjectSAM pages have no og:image and Sonuscore gives only twitter:image, so each entry gives `image:` (the
  product artwork from the same page).

Band instruments and synths (2026-12-13): Ample Guitar M Lite, Ample Bass P Lite, Impact Soundworks Shreddage 3
Stratus FREE, SSD 5.5 Free, MT Power Drum Kit 2, Surge XT, Dexed, TAL-NoiseMaker, Odin 2.

- Checked from search snapshots of each maker page (the session browser was not available). The sync's own page
  check (`checkFreebiePage`) still runs on every one before insert; a page that does not say free is skipped.
- Ample Sound product pages differ only by `?id=`, so `normalizeFreebieUrl` keeps an `id` query parameter.
- SSD 5.5 Free needs a free Slate account; Shreddage 3 Stratus FREE asks for an optional donation (MSRP $0).
- Images set by hand on 2026-12-13 after the first sync: SSD 5.5 Free (the packshot on the page, direct CDN file
  instead of the site's `_next/image` proxy, which did not load on plugazit.com), MT Power Drum Kit 2
  (`drum_sampler.jpg`, the plugin window from the page; auto-fill had picked a flag). The Free Orchestra 1/2
  now use the page's `gui-1.jpg` (plugin window, 1280x791) instead of the 208 px badge. Lineage Percussion
  Free keeps its badge (the page shows no free-edition GUI). Dexed has no screenshot on its page, README, wiki,
  releases or any tag, so it uses the top panel of its own GUI from the repo
  (`assets/ui/GlobalEditor_1728x288.png`, owner's pick over the logo or a text card).
- No `image:` given: when a card has no image, the site asks the `fetch-og-image` function for the page's image and
  saves it if it is a trusted product image; otherwise the card shows its placeholder.
- Left out: Spitfire LABS (on Splice), Vital (subscription first), IK CS editions (bot check), Synth1 (old site).

## Freshness and variety (deal-order.js)

**Sync schedule** (`.github/workflows/sync-deals.yml`, every 6 h): tests → sync → price audit.
- Deals whose `expires_at` has passed are deactivated at the start of every sync. Paid deals get the store's own end date, or 14 days.
- Listed freebies are re-opened every run:
  - when the page still says free, `updated_at` is set to now (last verified);
  - a 404/410 deactivates the freebie.

**New freebies.** Besides the curated list, free products in the maker store feeds (8Dio, Native Instruments, Heavyocity, Spitfire) are picked up automatically.
- Requirements: price $0, and marked free (a `free` tag, a FREE product type, or "Free" in the name).
- Never included: players and hosts (Kontakt Player, Komplete Kontrol), utilities, and expansions that need a paid synth.
- 6 are checked per run. The window rotates, so all of them are checked within a day.
- They go through the same rules and page check as the curated list, including the full-Kontakt check. The check covers both wordings, "requires the full version of Kontakt" and 8Dio's "Kontakt 5.8.1 Full Retail (or later) Required".
- A listed store-feed freebie whose page turns out to need a paid host is deactivated by the next sync, the same as a 404. Curated entries are never deactivated this way.
- A curated entry wins a duplicate.

**Caps** (checked before every insert; the same rules apply inside each store's candidate list):

| Rule | Limit |
| --- | --- |
| Active paid deals per brand | 25 (15 until 2026-12-21; UAD, Spitfire, Heavyocity and 8Dio read up to 40 a run so a run reaches past the ones already listed) |
| Active paid sample packs / presets / expansions per brand | 12 |
| Active freebies per brand | 4 |
| Active paid deals per product line (first word of the title: "Mosaic Keys" → mosaic; short maker prefixes take two words: "bx_console") | 3 (UAD Neve: 5) |
| The same product from a second store | refused (the row already listed stays) |
| Upgrade / crossgrade prices (only for owners of another product) | refused |

The sync never deactivates a row to enforce these caps. Rows over a cap leave through their normal expiry; a one-off clean-up is reviewed by the owner first (`planDiversityTrim`).

**Recommended order on the site.**
- Brands take turns.
- Within a brand, newest first, and one item of each product line before a second item from the same line.
- The brand order changes daily, so the first page rotates, and it stays the same while a visitor pages through.

## Affiliate links

- `STORE_AFFILIATE_PROGRAMS` in `app.js` adds a store's affiliate tag to the buy button, detail CTA and cart links. Store links carry `rel="sponsored"`.
- Only ADSR (`a_aid=plugazit`) is filled in. Add the others when their programme approves PlugAzit:
  - Plugin Boutique: `a_aid`;
  - Impact stores: a `template` containing `{url}`.
