// The shared extractor on store markup, in a real browser (Playwright, as in the sync).
// Markup is reduced from the live pages on 2026-12-09; only the parts the extractor reads are kept.
import { createRequire } from 'module';
import { extractPricesFromRenderedPage } from './price-extract.js';
import { makeChecker } from './test-helpers.js';

const { eq, done } = makeChecker();
let chromium = null;
try { ({ chromium } = await import('playwright')); } catch {
  // A Playwright installed outside node_modules (global) is only found by require().
  try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { chromium = null; }
}
if (!chromium) {
  console.log('SKIP playwright is not installed');
  done();
}

const browser = await chromium.launch();
const run = async (url, html) => {
  const page = await browser.newPage();
  await page.setContent(html);
  const r = await extractPricesFromRenderedPage(page, url);
  await page.close();
  return r && [r.pageTitle, r.sale_price, r.original_price, r.discount_rate, r.imageUrl];
};
const head = imgs => `<head><title>T</title>${imgs.map(([k, v]) => `<meta ${k.startsWith('og') ? 'property' : 'name'}="${k}" content="${v}">`).join('')}</head>`;

// Heavyocity: no h1; the regular price is struck through by CSS on a plain span.
eq('Heavyocity: CSS-only strikethrough', await run('https://heavyocity.com/products/psychosis', `<html>${head([['og:image', 'https://heavyocity.com/cdn/shop/files/PHB_CatalogUI_1.jpg']])}<body>
  <div class="product"><h2 class="title">Psychosis</h2>
  <form><div class="price"><span class="tif-ml-5" style="text-decoration:line-through">$399.00</span> <span class="tif-ml-0">$329.00</span></div>
  <button type="submit">Add to Cart</button></form></div></body></html>`),
['T', 329, 399, 17, 'https://heavyocity.com/cdn/shop/files/PHB_CatalogUI_1.jpg']);

// Native Instruments: "Regular price $832.00 You save $332.80" sits in the box next to the struck price.
eq('Native Instruments: "You save" is not a price', await run('https://www.native-instruments.com/products/afflatus-chapter-ii-brass', `<html>${head([])}<body>
  <h1>Afflatus Chapter II Brass</h1>
  <div class="product-price-container"><div class="price-savings-display">
    <span class="price price-savings-display__current-value">$499.20</span>
    <span class="price-savings-display__details"><span>Regular price</span>
      <span class="compare-at-price" style="text-decoration:line-through">$832.00</span>
      <span class="savings-text">You save $332.80</span></span></div></div>
  <button>Add to cart</button></body></html>`),
['Afflatus Chapter II Brass', 499.2, 832, 40, null]);

// A 404 page that lists other products with prices is not a product.
eq('404 page with a product grid: no price', await run('https://www.native-instruments.com/en/products/komplete/cinematic/x/', `<html>${head([])}<body>
  <h1>Page not found</h1><div class="grid"><div><s>$15.12</s> <span>$7.56</span></div></div><button>Add to cart</button></body></html>`), null);

// Soundtoys: generic og:image, product twitter:image.
eq('Soundtoys: product twitter:image over the generic og:image', (await run('https://www.soundtoys.com/product/little-alterboy/', `<html>${head([
  ['og:image', 'https://www.soundtoys.com/wp-content/uploads/Soundtoys_PREVIEW-IMAGE.png'],
  ['twitter:image', 'https://www.soundtoys.com/wp-content/uploads/LAB_Twitter_1024x512.png']])}<body>
  <div class="product-info"><h1>Little AlterBoy</h1><span class="full-price saledisplay">$99</span> <span>On Sale $49</span><button>Add to cart</button></div></body></html>`))[4],
'https://www.soundtoys.com/wp-content/uploads/LAB_Twitter_1024x512.png');

// YouTube thumbnail as og:image: no image at all.
eq('YouTube og:image: no image', (await run('https://example-store.com/products/x', `<html>${head([['og:image', 'https://i.ytimg.com/vi/8_mO9r_xEuw/hqdefault.jpg']])}<body>
  <h1>X</h1><del>$20</del> <span>$10</span><button>Buy now</button></body></html>`))[4], null);

// Plugin Boutique keeps its own rule: a CSS strike outside its selectors is not read there.
eq('Plugin Boutique: unchanged (no CSS-only strikes)', await run('https://www.pluginboutique.com/product/x', `<html>${head([])}<body>
  <h1>Y</h1><div><span style="text-decoration:line-through">$50</span> <span>$25</span></div><button>Add to cart</button></body></html>`), null);

await browser.close();
done();
