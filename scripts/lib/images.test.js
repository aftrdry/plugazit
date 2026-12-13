// Product image rules (deal-taxonomy.js): what may be stored in deals.image_url and shown on cards.
// URLs are the ones found live on 2026-12-09 (DB rows 92, 233, 238, 268, 270 and their pages).
import { untrustedImageReason, isTrustedProductImage, pickProductImage, cleanImageUrl } from './taxonomy.js';
import { makeChecker } from './test-helpers.js';

const { eq, done } = makeChecker();
const why = u => untrustedImageReason(u) || 'ok';

// --- rejected: video thumbnails
eq('YouTube thumbnail (Airwindows og:image)', why('https://i.ytimg.com/vi/8_mO9r_xEuw/hqdefault.jpg'), 'video-thumbnail');
eq('YouTube maxres thumbnail', why('https://img.youtube.com/vi/dQw4w9WgXcQ/maxresdefault.jpg'), 'video-thumbnail');
eq('YouTube webp thumbnail', why('https://i.ytimg.com/vi_webp/dQw4w9WgXcQ/sddefault.webp'), 'video-thumbnail');
eq('YouTube page', why('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), 'video-thumbnail');
eq('Vimeo thumbnail', why('https://i.vimeocdn.com/video/123456_640.jpg'), 'video-thumbnail');

// --- rejected: site-wide banners and logos
eq('Soundtoys generic preview banner', why('https://www.soundtoys.com/wp-content/uploads/Soundtoys_PREVIEW-IMAGE.png'), 'generic-banner');
eq('Soundtoys homepage hero', why('https://www.soundtoys.com/wp-content/uploads/SoundToys.com_homepage_hero_updated.jpg'), 'generic-banner');
eq('Xfer logo', why('https://xferrecords.com/assets/logo-c81de2e88246c65304c11f1409567fea551423c69931a0af5c8025f9ae8387e0.png'), 'generic-banner');
eq('TONE3000 og logo', why('https://www.tone3000.com/og-logo-ham.jpg'), 'generic-banner');
eq('default share image', why('https://example-store.com/img/default-share.png'), 'generic-banner');
eq('Native Instruments site share image (404 page)', why('https://www.native-instruments.com/cdn/shop/files/Native-instruments-social-share.jpg?v=1787132158'), 'generic-banner');
// --- rejected: language flags, icons, payment marks (2026-12-13: MT Power Drum Kit got its page's flag_en.png)
eq('language-switch flag (MT Power Drum Kit page)', why('https://main.manda-audio.com/images/flag_en.png'), 'generic-banner');
eq('flags sprite', why('https://example.com/img/flags.png'), 'generic-banner');
eq('icon file', why('https://example.com/assets/dexedIcon.png'.replace('dexedIcon', 'dexed-icon')), 'generic-banner');
eq('payment mark', why('https://projectsam.com/img/payment/paypal.svg'), 'generic-banner');
eq('words that only contain those letters are kept (silicon, flagship, iconic)', [
  isTrustedProductImage('https://x.com/img/silicon-valley-synth.png'),
  isTrustedProductImage('https://x.com/img/flagship-reverb.png'),
  isTrustedProductImage('https://x.com/img/iconic-comp.jpg')
], [true, true, true]);
eq('not a url', why('not a url'), 'invalid');
eq('data uri', why('data:image/png;base64,AAAA'), 'invalid');

// --- kept: real product images (live rows)
for (const u of [
  'https://www.soundtoys.com/wp-content/uploads/LAB_Twitter_1024x512.png',
  'https://media.wavescdn.com/images/products/plugins/share/atlas-reverb.jpg',
  'https://banners.pluginboutique.com/ojpx5dan5i5czmukfmmc38pip2mx',
  'https://cms.acustica-audio.com/assets/products/_1200xAUTO_fit_center-center_82_none/340133/Vega_teaser_001_2026-11-27-132039_nsmw.webp',
  'https://www.uaudio.com/cdn/shop/files/neve_1073_gallery.png?crop=center&height=1024&v=1742502468&width=1024',
  'https://www.spitfireaudio.com/cdn/shop/files/smc0870_square.png?v=1793900772',
  'https://heavyocity.com/cdn/shop/products/Psychosis_Packshot.png',
  'https://www.adsrsounds.com/wp-content/uploads/2026/11/NECTAR-5-COVER.webp',
  'https://medias.arturia.net/images/products/pigments/catalog-image.png',
  'https://projectsam.com/img/products/the-free-orchestra-2/gui-1.jpg',
  'https://www.powerdrumkit.com/images/drum_sampler.jpg',
  'https://slateaudio.sfo2.cdn.digitaloceanspaces.com/drums-imgs/SSD%20Assets/SSD%20free%20v2.png',
]) eq(`product image kept: ${u.split('/').pop().slice(0, 40)}`, isTrustedProductImage(u), true);
eq('product names that contain "logo" letters are kept (Logic, Catalogue)', [isTrustedProductImage('https://x.com/img/logic-pro-pack.png'), isTrustedProductImage('https://x.com/img/catalogue-2026.jpg')], [true, true]);

// --- picking from a page's share images
eq('generic og:image -> product twitter:image (Soundtoys Little AlterBoy)', pickProductImage([
  'https://www.soundtoys.com/wp-content/uploads/Soundtoys_PREVIEW-IMAGE.png',
  'https://www.soundtoys.com/wp-content/uploads/LAB_Twitter_1024x512.png'
]), 'https://www.soundtoys.com/wp-content/uploads/LAB_Twitter_1024x512.png');
eq('only a video thumbnail -> no image (placeholder)', pickProductImage(['https://i.ytimg.com/vi/8_mO9r_xEuw/hqdefault.jpg']), null);
eq('only a logo -> no image (placeholder)', pickProductImage(['https://xferrecords.com/assets/logo-c81de2e8.png']), null);
eq('http is upgraded to https (no mixed content)', pickProductImage(['http://www.plugin-alliance.com/cdn/shop/files/productimage-300556.png?v=1']), 'https://www.plugin-alliance.com/cdn/shop/files/productimage-300556.png?v=1');
eq('&amp; from HTML attributes is decoded', cleanImageUrl('https://izotope.com/cdn/shop/files/a.gif?v=1&amp;width=3840'), 'https://izotope.com/cdn/shop/files/a.gif?v=1&width=3840');
eq('empty list', pickProductImage([]), null);

done();
