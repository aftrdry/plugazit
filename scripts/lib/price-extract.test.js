import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
const L = await import('./price-extract.js');

let fail = 0;
const eq = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : `\n   got  ${JSON.stringify(got)}\n   want ${JSON.stringify(want)}`}`);
};
const pick = r => r && { sale: r.sale_price, orig: r.original_price, rate: r.discount_rate };

// --- Toontrack: price block "Regular USD 89 · Sale USD 71"; its JSON-LD offers carry wrong currencies
// (trimmed from toontrack.com product pages, 2026-12-12)
{
  const fs = await import('fs');
  const tt = JSON.parse(fs.readFileSync(new URL('./fixtures/toontrack-pages.json', import.meta.url), 'utf8'));
  eq('toontrack: EZX on sale', pick(L.extractPricesFromStaticHtml(tt.ezx_sale)), { sale: 71, orig: 89, rate: 20 });
  eq('toontrack: SDX on sale (variable product)', pick(L.extractPricesFromStaticHtml(tt.sdx_sale)), { sale: 143, orig: 179, rate: 20 });
  eq('toontrack: no sale -> one price, no discount', pick(L.extractPricesFromStaticHtml(tt.ezx_nosale)), { sale: 89, orig: 89, rate: 0 });
}

eq('currency hint: IK Multimedia pages in USD', L.withStoreCurrencyHint('https://ikmultimedia.com/products/amplitube5'), 'https://ikmultimedia.com/products/amplitube5?currency=USD');
eq('currency hint: other stores unchanged', L.withStoreCurrencyHint('https://www.toontrack.com/product/x/'), 'https://www.toontrack.com/product/x/');

// --- parseMoneyList
eq('money: "$199 $99" is two prices', L.parseMoneyList('$199 $99'), [199, 99]);
eq('money: suffix euro', L.parseMoneyList('49 €'), [52.92]);

// --- pickSaleAndOriginal
eq('pair: struck price first in box', pick(L.pickSaleAndOriginal({ origText: '$199', saleText: '$199 $99 50% OFF' })), { sale: 99, orig: 199, rate: 50 });
eq('pair: "Save $100" ignored', pick(L.pickSaleAndOriginal({ origText: '$199', saleText: '$199 $99 Save $100' })), { sale: 99, orig: 199, rate: 50 });
eq('pair: "Save $50" not taken as sale', pick(L.pickSaleAndOriginal({ origText: '$149', saleText: '$149 $99 You save $50' })), { sale: 99, orig: 149, rate: 33 });

// --- discount rate: store badge first, otherwise rounded down
eq('rate: rounded down without badge (29 off 149 = 80.5%)', L.discountRate(149, 29), 80);
eq('rate: exact half', L.discountRate(199, 99.5), 50);
eq('rate: no discount', L.discountRate(99, 99), 0);
eq('pair: badge wins over computed (75/248 = 69.8%, badge 69)', pick(L.pickSaleAndOriginal({ origText: '$248.00', saleText: '$75.00 $248.00 69% off until Dec 30', badgeDiscount: 69 })), { sale: 75, orig: 248, rate: 69 });
eq('pair: badge rounds up (Waves 29.99/149 = 79.9%, SAVE 80%)', pick(L.pickSaleAndOriginal({ origText: '$149', saleText: '$149 $2999 Price $29.99 SAVE 80%', badgeDiscount: 80 })), { sale: 29.99, orig: 149, rate: 80 });

// --- store end date
const now = new Date('2026-12-09T00:30:00Z');
eq('end: "until Jan 05" in December is next year', L.parseStoreEndDate('65% off until Jan 05', now), '2027-01-06T11:59:59.000Z');
eq('end: "until Dec 17" this year', L.parseStoreEndDate('30% off until Dec 17', now), '2026-12-18T11:59:59.000Z');
eq('end: "until Dec 08" just passed stays this year', L.parseStoreEndDate('50% off until Dec 08', now), '2026-12-09T11:59:59.000Z');
eq('end: explicit year', L.parseStoreEndDate('Sale ends March 3rd, 2027', now), '2027-03-04T11:59:59.000Z');
eq('end: "until Dec, 25" (Acustica)', L.parseStoreEndDate('(Save 50% until Dec, 25!)', now), '2026-12-26T11:59:59.000Z');
eq('end: "until Dec, 10" (Acustica)', L.parseStoreEndDate('€109 €179 (Save 39% until Dec, 10!)', now), '2026-12-11T11:59:59.000Z');
eq('end: none', L.parseStoreEndDate('$29.00 $149.00 80% off', now), null);
eq('pair: no sale besides struck -> null', L.pickSaleAndOriginal({ origText: '$199', saleText: '$199' }), null);

// --- price history cleanup (cases taken from the live DB)
const pts = h => h.map(p => `${p.date}:${p.price}`).join(' ');
eq('history: same-day misreads collapse (Pigments)',
  pts(L.cleanPriceHistory([{ date: '2026-12-05', price: 199 }, { date: '2026-12-05', price: 99 }, { date: '2026-12-05', price: 108.99 }, { date: '2026-12-05', price: 99.99 }], 99.99, 199, '2026-12-09')),
  '2026-12-05:199 2026-12-05:99.99');
eq('history: reading above the original dropped (Scaler 3 bundle $198)',
  pts(L.cleanPriceHistory([{ date: '2026-12-05', price: 99 }, { date: '2026-12-08', price: 198 }, { date: '2026-12-08', price: 69 }], 69, 99, '2026-12-09')),
  '2026-12-05:99 2026-12-08:69');
eq('history: real price changes kept, current appended',
  pts(L.cleanPriceHistory([{ date: '2026-12-03', price: 249 }, { date: '2026-12-03', price: 179 }, { date: '2026-12-08', price: 249 }], 179, 249, '2026-12-09')),
  '2026-12-03:249 2026-12-03:179 2026-12-08:249 2026-12-09:179');

// --- static HTML
const ld = o => `<script type="application/ld+json">${JSON.stringify(o)}</script>`;
eq('static: single JSON-LD offer + <del>',
  pick(L.extractPricesFromStaticHtml(`<html>${ld({ '@type': 'Product', offers: { '@type': 'Offer', price: '99.00', priceCurrency: 'USD' } })}<body><del>$199</del> $99</body></html>`)),
  { sale: 99, orig: 199, rate: 50 });
eq('static: several JSON-LD offers -> not guessed, meta used',
  pick(L.extractPricesFromStaticHtml(`<html><meta property="product:price:amount" content="49">${ld({ '@type': 'Product', offers: [{ price: 49 }, { price: 19 }, { price: 149 }] })}<body>Was $99</body></html>`)),
  { sale: 49, orig: 99, rate: 50 });
eq('static: no structured price -> null (old code took cheapest number on page)',
  L.extractPricesFromStaticHtml('<html><body>Our product $199. Related: Thing $9.99, Other $14</body></html>'), null);
eq('static: AggregateOffer high/low not used as sale/original',
  L.extractPricesFromStaticHtml(`<html>${ld({ '@type': 'Product', offers: { '@type': 'AggregateOffer', lowPrice: 29, highPrice: 299 } })}</html>`), null);

// --- rendered pages
const browser = await chromium.launch();
const page = await browser.newPage();
const run = async (html, url) => { await page.setContent(html); return pick(await L.extractPricesFromRenderedPage(page, url)); };

const runFull = async (html, url) => { await page.setContent(html); return await L.extractPricesFromRenderedPage(page, url); };

const pbPanel = await runFull(`
  <div class="product-panel"><h1>Minimoog</h1>
    <div class="price"><s>$149.00</s> <span>$29.00</span> <span>80% off until Dec 31</span></div>
    <button>Add to Cart</button></div>`, 'https://www.pluginboutique.com/product/x');
eq('dom PB: badge rate and end date', pbPanel && { rate: pbPanel.discount_rate, ends: pbPanel.ends_at && pbPanel.ends_at.slice(5, 10) }, { rate: 80, ends: '01-01' });

eq('dom PB: one price, nothing struck -> not on sale', await run(`
  <div class="product-panel"><h1>ShaperBox 3 Bundle</h1><div>4.8 (1327 ratings)</div><div class="price"><span>$99.00</span></div><button>Add to Cart</button></div>
  <section class="related"><div><del>$300</del><span>$29</span></div></section>`,
  'https://www.pluginboutique.com/product/x'), { sale: 99, orig: 99, rate: 0 });

await page.setContent('<html><body>  </body></html>');
eq('empty rendered page detected', await L.isRenderedPageEmpty(page), true);
await page.setContent('<html><body><h1>Atlas Reverb</h1><p>Pure algorithmic reverb built with the classic DSP approach</p></body></html>');
eq('page with content not empty', await L.isRenderedPageEmpty(page), false);

eq('dom PB: main panel, related products ignored', await run(`
  <div class="related-products"><div><del>$50</del> <span>$10</span></div></div>
  <div class="product-panel"><h1>Vibe Analog Machines</h1>
    <div class="price"><s>$108.90</s> <span>$31.90</span> <span>71% OFF</span></div>
    <button>Add to Cart</button></div>
  <section class="related"><div><del>$300</del><span>$29</span></div></section>`,
  'https://www.pluginboutique.com/product/2-Effects/x'), { sale: 31.9, orig: 108.9, rate: 71 });

eq('dom PB: badge disagrees -> rejected', await run(`
  <div><h1>X</h1><div><s>$100</s> <span>$50</span> <span>80% OFF</span></div><button>Add to Cart</button></div>`,
  'https://www.pluginboutique.com/product/x'), null);

eq('dom generic: sale before strike', await run(`
  <main><h1>Pigments</h1><div class="pricing"><span class="now">$99</span> <del>$199</del></div><button>Buy now</button></main>`,
  'https://www.arturia.com/products/x'), { sale: 99, orig: 199, rate: 50 });

eq('dom generic: strike first, then sale (old audit saved 449 as sale, 0%)', await run(`
  <main><h1>BBC SO Core</h1><p><del>$449</del> $314</p><a href="#">Add to cart</a></main>`,
  'https://www.spitfireaudio.com/x'), { sale: 314, orig: 449, rate: 30 });

eq('dom generic: one price, nothing struck -> not on sale', await run(`
  <main><h1>Thing</h1><p>$99</p><button>Add to cart</button></main>`, 'https://example.com/p/x'), { sale: 99, orig: 99, rate: 0 });
eq('dom generic: several prices, nothing struck -> not guessed', await run(`
  <main><h1>Thing</h1><p>Standard $99</p><p>Pro $199</p><button>Add to cart</button></main>`, 'https://example.com/p/x'), null);

eq('dom waves', await run(`
  <div class="product"><h1>SSL E-Channel</h1><div class="price-box"><span class="list-price"><del>$249</del></span><span class="sale-price">$29.99</span></div></div>`,
  'https://www.waves.com/plugins/ssl-e-channel'), { sale: 29.99, orig: 249, rate: 87 });

// --- brand stores (markup copied from the live pages, 2026-12-09)
eq('dom Soundtoys: "full-price saledisplay" is the regular price', await run(`
  <main><h1>Decapitator</h1><p class="price"> <span class="full-price saledisplay"><!-- Reg. -->$199</span><span class="sale-price">On Sale $69</span> </p>
  <a href="#">Add to cart</a></main>
  <section><p class="price"><span class="full-price saledisplay">$599</span><span class="sale-price">On Sale $299</span></p></section>`,
  'https://www.soundtoys.com/product/decapitator/'), { sale: 69, orig: 199, rate: 65 });
eq('dom Soundtoys rule stays off for other stores (no line-through, no pair)', await run(`
  <main><h1>X</h1><p class="price"><span class="full-price saledisplay">$199</span><span class="sale-price">On Sale $69</span></p><a href="#">Add to cart</a></main>`,
  'https://example.com/product/x'), null);
eq('dom Soundtoys: "Not sold individually" -> the bundle price on the page is not this product\'s', await run(`
  <section class="product-header"><div class="col-md-6 product-info"><h1>Little Plate</h1><p>Electromechanical Reverb</p>
  <p>Included with SuperPlate and in the Soundtoys 5 bundle. Not sold individually.</p></div></section>
  <section class="bundles"><p class="price"><span class="full-price saledisplay">$599</span><span class="sale-price">On Sale $299</span></p><a href="#">Add to cart</a></section>`,
  'https://www.soundtoys.com/product/little-plate/'), null);
eq('dom Soundtoys: no price in the product header -> bundle prices below are ignored', await run(`
  <section class="product-header"><div class="col-md-6 product-info"><h1>Little Radiator</h1><p>A little tube heat for your tracks.</p></div></section>
  <section class="bundles"><p class="price"><span class="full-price saledisplay">$599</span><span class="sale-price">On Sale $299</span></p><a href="#">Add to cart</a></section>`,
  'https://www.soundtoys.com/product/little-radiator/'), null);
eq('dom Soundtoys: product header price wins over bundles below', await run(`
  <section class="product-header"><div class="col-md-6 product-info"><h1>SuperPlate</h1><p class="price"><span class="full-price saledisplay">$149</span><span class="sale-price">On Sale $49</span></p></div></section>
  <section class="bundles"><p class="price"><span class="full-price saledisplay">$599</span><span class="sale-price">On Sale $299</span></p><a href="#">Add to cart</a></section>`,
  'https://www.soundtoys.com/product/superplate/'), { sale: 49, orig: 149, rate: 67 });
const mystic = await runFull(`<html><head><title>MYSTIC 2 - Tube Channel Strip with NOVA | Acustica Audio</title></head><body>
  <div><div id="product-price">€69</div><div class="text-strike" style="text-decoration: line-through">€159</div></div><button>ADD TO CART</button></body></html>`,
  'https://www.acustica-audio.com/shop/products/MYSTIC2');
eq('dom Acustica: title without the tagline, description kept for categories', mystic && [mystic.pageTitle, /Tube Channel Strip/.test(mystic.pageDescription)], ['MYSTIC 2', true]);
const squid = await runFull(`<html><head><title>SQUID-3 by Acustica Audio</title></head><body><div>€99 <s>€199</s></div><button>ADD TO CART</button></body></html>`,
  'https://www.acustica-audio.com/shop/products/SQUID3');
eq('dom Acustica: "by <maker>" dropped from the title', squid && squid.pageTitle, 'SQUID-3');
const thing = await runFull(`<html><head><title>THING synth Suite: 80s polysynth power with analog-inspired sound design</title></head><body><div>€99 <s>€229</s></div><button>ADD TO CART</button></body></html>`,
  'https://www.acustica-audio.com/shop/products/THING');
eq('dom Acustica: tagline after ":" dropped from the title', thing && thing.pageTitle, 'THING synth Suite');
const acu = await runFull(`<html><head><title>VEGA | Drum Replacement &amp; Layering Plugin | Acustica Audio</title></head><body>
  <div class="row"><div class="text-weight-bolder" id="product-price" aria-label="Price 99 euro"> €99</div>
  <div class="row"><div class="text-strike" style="text-decoration: line-through">€199</div><div>&nbsp;(Save 50% until Dec, 25!)</div></div></div>
  <button>ADD TO CART</button></body></html>`, 'https://www.acustica-audio.com/shop/products/VEGA');
eq('dom Acustica: no h1 -> title from <title>, EUR converted, badge, end date',
  acu && { title: acu.pageTitle, sale: acu.sale_price, orig: acu.original_price, rate: acu.discount_rate, ends: acu.ends_at && acu.ends_at.slice(0, 10) },
  { title: 'VEGA', sale: 106.92, orig: 214.92, rate: 50, ends: '2026-12-26' });
const uad = await runFull(`<main><h1>UAD Sound City Studios Plug-In</h1><div class="price"><s>$249</s> <span>$49</span></div><button>Add to Cart</button></main>`,
  'https://www.uaudio.com/products/uad-sound-city-studios-plug-in');
eq('dom UAD (Shopify)', pick(uad), { sale: 49, orig: 249, rate: 80 });
const pa = await runFull(`<main><h1>ecliptic</h1><div><span class="price-item--regular"><s>$199.00</s></span> <span class="price-item--sale">$99.99</span></div><button>Add to cart</button></main>`,
  'https://www.plugin-alliance.com/products/manley-ecliptic');
eq('dom Plugin Alliance: rounded down (49.75% -> 49)', pick(pa), { sale: 99.99, orig: 199, rate: 49 });
const pbBrand = await runFull(`<div><div><h1>DB-30 Drum Butter</h1><a href="/manufacturers/89-XLN-Audio">XLN Audio</a></div>
  <div><s>$129.00</s> <span>$64.50</span> <span>50% off until Dec 09</span></div><button>Add to Cart</button></div>`,
  'https://www.pluginboutique.com/product/2-Effects/13-Drum-FX/17009-DB-30-Drum-Butter');
eq('dom PB: maker read next to the title', pbBrand && pbBrand.brandName, 'XLN Audio');

await browser.close();
console.log(fail ? `\n${fail} FAILED` : '\nall passed');
process.exit(fail ? 1 : 0);
