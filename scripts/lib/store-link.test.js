import { classifyLanding, checkStoreLink } from './store-link.js';
import { makeChecker } from './test-helpers.js';

const { eq, done } = makeChecker();
const v = (...a) => { const r = classifyLanding(...a); return [r.ok, r.reason]; };

const PB_ROLAND = 'https://www.pluginboutique.com/product/81-Bundles/58-Instrument-Bundles/17344-Roland-Vintage-Keys-Essentials-Bundle';

// Real case (2026-12-26): the removed Roland bundle 302s to Plugin Boutique's home page.
eq('PB removed product -> home page', v(PB_ROLAND, 'https://www.pluginboutique.com/', 200), [false, 'redirected-home']);
eq('PB removed product -> bundles list', v(PB_ROLAND, 'https://www.pluginboutique.com/categories/81-Bundles', 200), [false, 'redirected-listing']);
eq('PB product -> same page', v(PB_ROLAND, PB_ROLAND, 200, 'Buy Roland Vintage Keys Essentials Bundle | Plugin Boutique'), [true, 'product-page']);
eq('PB product -> another non-product path', v(PB_ROLAND, 'https://www.pluginboutique.com/deals/holiday', 200), [false, 'left-product-page']);

// Shopify-style removals.
eq('Shopify /products/x -> /collections/all', v('https://heavyocity.com/products/aspire', 'https://heavyocity.com/collections/all', 200), [false, 'redirected-listing']);
eq('/products/x -> /products (parent list)', v('https://8dio.com/products/duduks', 'https://8dio.com/products', 200), [false, 'redirected-listing']);
eq('locale home counts as home', v('https://www.native-instruments.com/products/kontakt', 'https://www.native-instruments.com/en/', 200), [false, 'redirected-home']);
eq('search page', v('https://www.toontrack.com/product/elements-ezx/', 'https://www.toontrack.com/search?q=elements', 200), [false, 'redirected-listing']);
eq('off-site', v('https://www.toontrack.com/product/elements-ezx/', 'https://example.com/x', 200), [false, 'redirected-offsite']);

// Moves that still land on the product.
eq('NI canonical move', v('https://www.native-instruments.com/en/products/komplete/bundles/komplete-start/', 'https://www.native-instruments.com/products/komplete-start', 200), [true, 'moved-product-page']);
eq('Softube moved path', v('https://www.softube.com/plug-ins/saturation-knob', 'https://www.softube.com/products/plug-ins/saturation-knob', 200), [true, 'moved-product-page']);
eq('www added', v('https://izotope.com/products/vinyl', 'https://www.izotope.com/products/vinyl', 200), [true, 'product-page']);
eq('trailing slash only', v('https://u-he.com/products/podolski/', 'https://u-he.com/products/podolski', 200), [true, 'product-page']);

// Status codes.
eq('404', v(PB_ROLAND, PB_ROLAND, 404), [false, 'http-404']);
eq('410', v(PB_ROLAND, PB_ROLAND, 410), [false, 'http-410']);
eq('403 bot wall: unknown, left alone', v('https://valhalladsp.com/shop/delay/valhalla-freq-echo/', 'https://valhalladsp.com/shop/delay/valhalla-freq-echo/', 403), [null, 'http-403']);
eq('soft 404 title', v('https://heavyocity.com/products/x', 'https://heavyocity.com/products/x', 200, '404 Page Not Found'), [false, 'not-found-page']);

// checkStoreLink follows the hops itself.
const fakeFetch = routes => async url => {
  const r = routes[url];
  if (!r) throw new Error('offline');
  return { status: r.status, headers: { get: k => (k.toLowerCase() === 'location' ? r.location || null : null) }, text: async () => r.body || '' };
};
const pbRoutes = {
  [PB_ROLAND]: { status: 302, location: 'https://www.pluginboutique.com/' },
  'https://www.pluginboutique.com/': { status: 200, body: '<title>VST Plugins | Pluginboutique</title>' }
};
const r1 = await checkStoreLink(PB_ROLAND, { fetchImpl: fakeFetch(pbRoutes) });
eq('check: PB 302 -> home is off-product', [r1.ok, r1.reason, r1.finalUrl, r1.hops.map(h => h.status)], [false, 'redirected-home', 'https://www.pluginboutique.com/', [302, 200]]);
const okUrl = 'https://heavyocity.com/products/aspire';
const r2 = await checkStoreLink(okUrl, { fetchImpl: fakeFetch({ [okUrl]: { status: 200, body: '<title>ASPIRE | Heavyocity</title>' } }) });
eq('check: live product page', [r2.ok, r2.reason, r2.title], [true, 'product-page', 'ASPIRE | Heavyocity']);
const r3 = await checkStoreLink(okUrl, { fetchImpl: fakeFetch({}) });
eq('check: network error is unknown, never a deactivation', [r3.ok, r3.reason], [null, 'network-error']);
const loop = { 'https://a.com/p/x': { status: 301, location: 'https://a.com/p/x' } };
const r4 = await checkStoreLink('https://a.com/p/x', { fetchImpl: fakeFetch(loop), maxHops: 3 });
eq('check: redirect loop', [r4.ok, r4.reason], [false, 'redirect-loop']);

done();
