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
| iZotope | `izotope.com/collections/all/products.json` | same | ✅ automatic (no sale on 2026-12-09: 0 candidates) |
| Soundtoys | `soundtoys.com/products/` listing | rendered listing → product pages; extractor rule for `span.full-price.saledisplay` (regular price shown without a line-through) | ✅ automatic |
| Acustica Audio | `acustica-audio.com/store` listing | rendered listing → `/shop/products/<ID>`; no `<h1>` (title from `<title>`), EUR, end date "until Dec, 25" | ✅ automatic, **EUR → USD estimate** |
| Plugin Boutique, Waves, APD | existing discovery | unchanged; PB maker is now read from the page (`/manufacturers/…` link) | ✅ |
| FabFilter | `fabfilter.com/shop` | — | ❌ no price on the product page; prices appear only in the region-routed checkout (`checkout.fabfilter.com`) |
| Neural DSP | `neuraldsp.com` | — | ❌ geo pricing (EUR here) and sales applied in the cart, so the page never shows the sale |
| Valhalla DSP | `valhalladsp.com` | freebies list | ℹ️ fixed prices, no sales; free plugins are curated |
| TONE3000 (NAM) | `tone3000.com` | freebies list | ℹ️ free community library of NAM profiles/IRs, not store deals |

The list of blocked sources also lives in code: `BLOCKED_BRAND_SOURCES` in `scripts/lib/brand-sources.js`.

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
- Hosts this container could not reach (spitfireaudio.com, klanghelm.com, github.io) were not checked
  for freebies; they work in GitHub Actions but are left out until verified.

## Categories

`deal-taxonomy.js` (repo root) is shared by the site (`window.PlugAzitTaxonomy`) and the sync
(`scripts/lib/taxonomy.js`). The DB keeps its four categories; the site derives main/sub categories
from title, brand, store hints (`/1-Instruments/`, `/2-Effects/`, tags) and, last, the DB category:

- **Mixing & Mastering:** EQ, Compressor/Limiter, Reverb/Delay, De-Esser/Dynamic, Saturation/Tape, Mastering Chain, Channel Strip/Console
- **Synths & Instruments:** Analog/Synth, Sample Library, Cinematic/Orchestral, Drum/Percussion, Keys/Piano, Guitar/Bass
- **Effects & FX:** Pitch/Vocal, Utility/Analyzer, Modulation, Amp Sim/Guitar FX
- **Sample Packs & Presets:** Sample Packs, Presets, Drum Kits / Loops, IR / Amp Profiles (NAM captures, cab IRs)
- **Free:** Free Synths, Free FX, Free Mixing, Free Samples/Presets (from the item's paid category)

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
