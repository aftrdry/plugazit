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

// --- parseMoneyList
eq('money: "$199 $99" is two prices', L.parseMoneyList('$199 $99'), [199, 99]);
eq('money: suffix euro', L.parseMoneyList('49 €'), [52.92]);

// --- pickSaleAndOriginal
eq('pair: struck price first in box', pick(L.pickSaleAndOriginal({ origText: '$199', saleText: '$199 $99 50% OFF' })), { sale: 99, orig: 199, rate: 50 });
eq('pair: "Save $100" ignored', pick(L.pickSaleAndOriginal({ origText: '$199', saleText: '$199 $99 Save $100' })), { sale: 99, orig: 199, rate: 50 });
eq('pair: "Save $50" not taken as sale', pick(L.pickSaleAndOriginal({ origText: '$149', saleText: '$149 $99 You save $50' })), { sale: 99, orig: 149, rate: 34 });
eq('pair: no sale besides struck -> null', L.pickSaleAndOriginal({ origText: '$199', saleText: '$199' }), null);

// --- static HTML
const ld = o => `<script type="application/ld+json">${JSON.stringify(o)}</script>`;
eq('static: single JSON-LD offer + <del>',
  pick(L.extractPricesFromStaticHtml(`<html>${ld({ '@type': 'Product', offers: { '@type': 'Offer', price: '99.00', priceCurrency: 'USD' } })}<body><del>$199</del> $99</body></html>`)),
  { sale: 99, orig: 199, rate: 50 });
eq('static: several JSON-LD offers -> not guessed, meta used',
  pick(L.extractPricesFromStaticHtml(`<html><meta property="product:price:amount" content="49">${ld({ '@type': 'Product', offers: [{ price: 49 }, { price: 19 }, { price: 149 }] })}<body>Was $99</body></html>`)),
  { sale: 49, orig: 99, rate: 51 });
eq('static: no structured price -> null (old code took cheapest number on page)',
  L.extractPricesFromStaticHtml('<html><body>Our product $199. Related: Thing $9.99, Other $14</body></html>'), null);
eq('static: AggregateOffer high/low not used as sale/original',
  L.extractPricesFromStaticHtml(`<html>${ld({ '@type': 'Product', offers: { '@type': 'AggregateOffer', lowPrice: 29, highPrice: 299 } })}</html>`), null);

// --- rendered pages
const browser = await chromium.launch();
const page = await browser.newPage();
const run = async (html, url) => { await page.setContent(html); return pick(await L.extractPricesFromRenderedPage(page, url)); };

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

eq('dom generic: no struck price -> null (falls back to static)', await run(`
  <main><h1>Thing</h1><p>$99</p><button>Add to cart</button></main>`, 'https://example.com/p/x'), null);

eq('dom waves', await run(`
  <div class="product"><h1>SSL E-Channel</h1><div class="price-box"><span class="list-price"><del>$249</del></span><span class="sale-price">$29.99</span></div></div>`,
  'https://www.waves.com/plugins/ssl-e-channel'), { sale: 29.99, orig: 249, rate: 88 });

await browser.close();
console.log(fail ? `\n${fail} FAILED` : '\nall passed');
process.exit(fail ? 1 : 0);
