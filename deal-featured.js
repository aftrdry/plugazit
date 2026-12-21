/* ============================================================================
   PlugAzit featured products (대표상품) per catalog shelf
   ----------------------------------------------------------------------------
   The products a shop would put at the front of each corner. When one of them is on sale it is shown
   first in the "대표 상품" row of its floor / aisle / shelf (deal-taxonomy.js CATALOG_TREE); the row is
   filled up with the biggest discounts of that corner.

   Keys are tree paths: 'floor', 'floor/aisle' or 'floor/aisle/shelf'. A product listed on a shelf also
   counts for its aisle and floor. Values are product names, matched without case against
   "<title> <brand>", in order of preference. To change the picks, edit the names here only.
   ============================================================================ */
(function (root) {
  'use strict';

  var FEATURED = {
    'instruments/orchestra/full': ['BBC Symphony Orchestra', 'Metropolis Ark', 'Symphony Series', 'Berlin Orchestra', 'Abbey Road One'],
    'instruments/orchestra/strings': ['Berlin Strings', 'Afflatus', 'Century Strings', 'Cinematic Studio Strings', 'Spitfire Symphonic Strings'],
    'instruments/orchestra/brass': ['Berlin Brass', 'Afflatus Chapter II Brass', 'CAGE Brass', 'Cinematic Studio Brass'],
    'instruments/orchestra/woodwinds': ['Berlin Woodwinds', 'Cinematic Studio Woodwinds'],
    'instruments/orchestra/percussion': ['Berlin Percussion', 'Lineage Percussion', 'Spitfire Percussion'],
    'instruments/orchestra/choir': ['Choir: Omnia', 'Liberis Choir', 'Dominus Choir'],
    'instruments/keys/piano': ['Keyscape', 'Pianoverse', 'Noire', 'Ravel', 'Garritan CFX'],
    'instruments/keys/epiano': ['Keyscape', 'Electra 88', 'Scarbee', 'Lounge Lizard'],
    'instruments/keys/organ': ['Hammond B-3X', 'VB3', 'Waterfall B3', 'Blue3'],
    'instruments/synth': ['Serum', 'Pigments', 'Diva', 'Repro', 'Omnisphere', 'Minimoog', 'Vital'],
    'instruments/drums/acoustic': ['Superior Drummer', 'BFD', 'SSD', 'EZdrummer', 'Addictive Drums'],
    'instruments/guitar': ['MODO BASS', 'Shreddage', 'Ample Guitar', 'Ample Bass'],
    'instruments/cinematic': ['GRAVITY', 'AEON', 'Action Suite'],
    'instruments/workstation': ['SampleTank', 'Kontakt', 'Xpand'],
    'mixing/eq': ['Pro-Q', 'Pultec', 'TDR Nova', 'SlickEQ', 'Sie-Q'],
    'mixing/dynamics': ['Distressor', '1176', 'LA-2A', 'Pro-C', 'Kotelnikov', 'Bus Compressor'],
    'mixing/channel': ['Neve 1073', 'SSL', 'bx_console'],
    'mixing/saturation': ['Decapitator', 'Saturn', 'RC-20', 'Radiator'],
    'mixing/mastering': ['Ozone', 'T-RackS', 'bx_masterdesk', 'THE OVEN'],
    'fx/reverb': ['Valhalla Supermassive', 'Valhalla', 'SuperPlate'],
    'fx/delay': ['EchoBoy', 'H-Delay', 'Valhalla'],
    'fx/modulation': ['MicroShift', 'PhaseMistress', 'FilterFreak'],
    'fx/creative': ['Portal', 'Crystallizer', 'Kilohearts Essentials'],
    'fx/vocal': ['Melodyne', 'Auto-Tune', 'ReSing'],
    'fx/amp': ['Neural DSP', 'AmpliTube', 'Neural Amp Modeler'],
    'mixing/utility': ['SPAN', 'Youlean', 'RX'],
    'content': ['SDX', 'EZX'],
    'bundles': ['Soundtoys 5', 'Komplete', 'UAD Pick']
  };

  // Featured product names for a path ('instruments/keys'), including those of its shelves, best first.
  function featuredNamesFor(path) {
    var p = String(path || '');
    var names = [];
    Object.keys(FEATURED).forEach(function (key) {
      // the key's own shelf, a shelf under the path, or a wider key that covers the path
      if (key === p || key.indexOf(p + '/') === 0 || p.indexOf(key + '/') === 0 || p === '') {
        FEATURED[key].forEach(function (n) { if (names.indexOf(n) < 0) names.push(n); });
      }
    });
    return names;
  }

  // Rank of a deal among the featured names (0 = best), or -1 when it is not a featured product.
  function featuredRank(names, title, brand) {
    var text = String(title || '') + ' ' + String(brand || '');
    for (var i = 0; i < names.length; i++) {
      // whole words only: 'RX' must not match "Brainworx"
      var esc = String(names[i]).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp('(^|[^a-z0-9])' + esc + '($|[^a-z0-9])', 'i').test(text)) return i;
    }
    return -1;
  }

  root.PlugAzitFeatured = { FEATURED: FEATURED, featuredNamesFor: featuredNamesFor, featuredRank: featuredRank };
})(typeof window !== 'undefined' ? window : globalThis);
