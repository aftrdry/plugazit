import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
const L = await import('./price-extract.js');
const P = await import('./page-status.js');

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

// --- amounts and currencies
eq('amount: US thousands', L.parseAmount('1,299.00'), 1299);
eq('amount: EU thousands + decimal comma', L.parseAmount('1.299,00'), 1299);
eq('amount: EU decimal comma', L.parseAmount('49,99'), 49.99);
eq('amount: comma + 3 digits is thousands', L.parseAmount('1,299'), 1299);
eq('amount: Swiss apostrophe', L.parseAmount("1'299.50"), 1299.5);
eq('money: "49,99 €" is 49.99 EUR (old code read 49)', L.parseMoneyTokens('49,99 €').map(t => [t.amount, t.currency]), [[49.99, 'EUR']]);
eq('money: "1.299,00 €"', L.parseMoneyTokens('1.299,00 €').map(t => [t.amount, t.currency]), [[1299, 'EUR']]);
eq('money: nbsp thousands "1\u00a0299,00 €"', L.parseMoneyTokens('1\u00a0299,00 €').map(t => t.amount), [1299]);
eq('money: plain space only groups before a decimal comma', L.parseMoneyTokens('x2 149 €').map(t => t.amount), [149]);
eq('money: C$ / A$ / codes', L.parseMoneyTokens('C$99 A$99 CAD 99 99 EUR £10').map(t => t.currency), ['CAD', 'AUD', 'CAD', 'EUR', 'GBP']);
eq('money: "$199 USD" is one price', L.parseMoneyTokens('$199 USD').length, 1);
eq('money: "$199 CAD" is CAD', L.parseMoneyTokens('$199 CAD')[0].currency, 'CAD');
eq('money: bare $ follows page dollar currency', L.parseMoneyTokens('$100', { dollarCurrency: 'AUD' })[0].usd, 66);
eq('convert: unknown currency is rejected, not read as USD', L.convertToUsd(99, 'SEK'), 0);
eq('convert: one rate table', [L.convertToUsd(100, '€'), L.convertToUsd(100, 'EUR'), L.convertToUsd(100, 'eur')], [108, 108, 108]);
eq('keyword: "was 149,00 €"', L.findMoneyAfterKeyword('Now only, was 149,00 €', 'was'), 160.92);
eq('page currency: meta', L.detectPageCurrency('<meta property="product:price:currency" content="cad">'), 'CAD');
eq('page currency: conflicting JSON-LD -> null', L.detectPageCurrency('{"priceCurrency":"USD"} {"priceCurrency":"EUR"}'), null);

// --- pickSaleAndOriginal
eq('pair: struck price first in box', pick(L.pickSaleAndOriginal({ origText: '$199', saleText: '$199 $99 50% OFF' })), { sale: 99, orig: 199, rate: 50 });
eq('pair: "Save $100" ignored', pick(L.pickSaleAndOriginal({ origText: '$199', saleText: '$199 $99 Save $100' })), { sale: 99, orig: 199, rate: 50 });
eq('pair: "Save $50" not taken as sale', pick(L.pickSaleAndOriginal({ origText: '$149', saleText: '$149 $99 You save $50' })), { sale: 99, orig: 149, rate: 34 });
eq('pair: no sale besides struck -> null', L.pickSaleAndOriginal({ origText: '$199', saleText: '$199' }), null);
eq('pair: EU format', pick(L.pickSaleAndOriginal({ origText: '199,00 €', saleText: '199,00 € 99,00 €' })), { sale: 106.92, orig: 214.92, rate: 50 });
eq('pair: mixed currencies not paired', L.pickSaleAndOriginal({ origText: '£199', saleText: '£199 $99' }), null);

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
eq('static: EUR meta, EU-format <del>',
  pick(L.extractPricesFromStaticHtml(`<html><meta property="product:price:currency" content="EUR"><meta property="product:price:amount" content="49,99"><body><del>99,00 €</del> 49,99 €</body></html>`)),
  { sale: 53.99, orig: 106.92, rate: 50 });
eq('static: CAD page, bare $ in <del> read as CAD',
  pick(L.extractPricesFromStaticHtml(`<html>${ld({ '@type': 'Product', offers: { price: '100', priceCurrency: 'CAD' } })}<body><del>$200</del> $100</body></html>`)),
  { sale: 73, orig: 146, rate: 50 });
eq('static: currency without a rate -> null (old code read SEK as USD)',
  L.extractPricesFromStaticHtml(`<html>${ld({ '@type': 'Product', offers: { price: '990', priceCurrency: 'SEK' } })}</html>`), null);

// --- page status (404 detection)
const cls = o => P.classifyPage({ html: '<html>' + 'x'.repeat(300) + '</html>', ...o }).kind;
eq('page: HTTP 404', cls({ status: 404 }), 'not_found');
eq('page: HTTP 410', cls({ status: 410 }), 'not_found');
eq('page: HTTP 403 is blocked, not gone', cls({ status: 403 }), 'blocked');
eq('page: HTTP 503 is an error, not gone', cls({ status: 503 }), 'error');
eq('page: network failure', P.classifyPage({ error: 'timeout' }).kind, 'error');
eq('page: soft 404 by title', cls({ status: 200, title: 'Page Not Found | Plugin Boutique' }), 'not_found');
eq('page: soft 404 "404 | Store"', cls({ status: 200, html: '<title>404 | Store</title>' + 'x'.repeat(300) }), 'not_found');
eq('page: "Error 404"', cls({ status: 200, title: 'Error 404 - Waves' }), 'not_found');
eq('page: product named "404 Drum Kit" is not a 404', cls({ status: 200, title: '404 Drum Kit | Producer Loops' }), 'ok');
eq('page: "not found" only in body is not a 404', cls({ status: 200, title: 'Pigments | Arturia', html: '<title>Pigments | Arturia</title><script>var e="Page not found"</script>' + 'x'.repeat(300) }), 'ok');
eq('page: Cloudflare wall is blocked', cls({ status: 200, title: 'Just a moment...' }), 'blocked');
eq('page: redirected to home page', cls({ status: 200, title: 'Waves', requestedUrl: 'https://www.waves.com/plugins/x', finalUrl: 'https://www.waves.com/' }), 'not_found');
eq('page: redirected to locale home page', cls({ status: 200, title: 'Store', requestedUrl: 'https://s.com/p/x', finalUrl: 'https://s.com/en-us/' }), 'not_found');
eq('page: redirected to another product page is fine', cls({ status: 200, title: 'X', requestedUrl: 'https://s.com/p/x', finalUrl: 'https://s.com/en/p/x-2' }), 'ok');
eq('page: currency query kept, same path', cls({ status: 200, title: 'X', requestedUrl: 'https://s.com/p/x?currency=USD', finalUrl: 'https://s.com/p/x/' }), 'ok');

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

eq('dom generic: EU format with nbsp thousands', await run(`
  <main><h1>Big Library</h1><p><del>1\u00a0299,00\u00a0€</del> <span>649,00\u00a0€</span></p><button>Add to cart</button></main>`,
  'https://example.de/p/x'), { sale: 700.92, orig: 1402.92, rate: 50 });

eq('dom generic: CAD page from meta', await run(`
  <head><meta property="og:price:currency" content="CAD"></head>
  <main><h1>Thing</h1><p><del>$200</del> $100</p><button>Add to cart</button></main>`,
  'https://example.ca/p/x'), { sale: 73, orig: 146, rate: 50 });

await browser.close();
console.log(fail ? `\n${fail} FAILED` : '\nall passed');
process.exit(fail ? 1 : 0);
