/* ============================================================================
   PlugAzit deal ordering and diversity rules (pure functions, no DOM)
   Loaded in the browser as a classic <script> (window.PlugAzitOrder) and in
   Node (sync + tests) through vm, so the site and the sync count the same way.

   - seriesKey: the product line of a title ("Mosaic Keys" -> "mosaic"), so eight
     add-ons of one line do not fill a page.
   - createDiversityGate: caps per brand (paid / free) and per series, and blocks
     the same product from a second store and upgrade-only offers. The sync asks
     it before inserting a row.
   - planDiversityTrim: which active rows are over those caps (for a one-off,
     reviewed clean-up; the sync itself never deactivates for diversity).
   - diversifyOrder: the site's "recommended" order. Brands take turns, newest
     first within a brand, and the brand order rotates daily.
   ============================================================================ */
(function (root) {
  'use strict';

  var DEFAULT_CAPS = {
    brandMax: 25,      // active paid deals per brand (plugins and instruments); 15 until 2026-12-21, raised so core brands show more of their catalogue
    contentBrandMax: 12, // active paid sample packs / presets / expansions per brand, counted apart from its plugins
    freeBrandMax: 4,   // active freebies per brand
    seriesMax: 3,      // active paid deals per brand product line
    // Lines whose members are separate hardware emulations, not add-ons of one product.
    seriesOverrides: { 'universal audio|neve': 5 },
    // Kept ahead of the others when a brand is trimmed (the owner asked for Neve emulations).
    keepFirst: [/\b(?:ams\s+)?neve\b/i]
  };

  // Upgrade/crossgrade prices only apply to owners of another product.
  var UPGRADE_RX = /\b(?:upgrade|crossgrade|update\s+from|loyalty)\b/i;

  function words(s) {
    return String(s || '').toLowerCase().replace(/[®™©]/g, '').match(/[a-z0-9]+/g) || [];
  }

  function brandKey(brand) {
    return words(brand)
      .filter(function (w) { return !/^(?:media|audio|sampling|software|dsp|music|inc|ltd|llc)$/.test(w); })
      .join('');
  }

  // Title words without the brand's own words in front ("Soundtoys Effect Rack" -> "effect rack").
  function titleWords(brand, title) {
    var bw = words(brand);
    var tw = words(title);
    while (tw.length > 1 && bw.indexOf(tw[0]) !== -1) tw.shift();
    if (tw.length > 1 && tw[0] === 'the') tw.shift();
    return tw;
  }

  function seriesKey(brand, title) {
    var tw = titleWords(brand, title);
    if (!tw.length) return '';
    // Short prefixes are a maker's naming scheme (bx_, tdr, uad, rc), not a product line.
    if (tw[0].length <= 3 && tw.length > 1 && !/^\d/.test(tw[1])) return tw[0] + ' ' + tw[1];
    return tw[0];
  }

  function productKey(brand, title) {
    var t = String(title || '').replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').split(/\s[:|–—-]\s|:\s/)[0];
    return brandKey(brand) + '|' + titleWords(brand, t).join(' ');
  }

  // Sample packs, presets and expansions (deals.category "Sample Packs & Presets") have their own
  // per-brand count, so a maker's expansions do not use up the places of its plugins.
  function isContent(item) {
    return /sample|preset/i.test(String((item && item.category) || ''));
  }

  function isUpgradeOffer(title) {
    return UPGRADE_RX.test(String(title || ''));
  }

  function capsWith(caps) {
    var c = {};
    var k;
    for (k in DEFAULT_CAPS) c[k] = DEFAULT_CAPS[k];
    if (caps) for (k in caps) if (caps[k] !== undefined) c[k] = caps[k];
    return c;
  }

  function seriesLimit(c, bkey, skey) {
    var o = c.seriesOverrides || {};
    var hit = o[bkey + '|' + skey];
    if (hit === undefined) {
      // overrides may be written with the plain brand name
      for (var k in o) {
        var parts = k.split('|');
        if (brandKey(parts[0]) === bkey && parts[1] === skey) { hit = o[k]; break; }
      }
    }
    return hit !== undefined ? hit : c.seriesMax;
  }

  /**
   * rows: active deals ({ brand, title, is_free, category }). Returns
   * { check(item) -> '' | reason, add(item) }, item = { brand, title, is_free, category }.
   */
  function createDiversityGate(rows, caps) {
    var c = capsWith(caps);
    var paid = {};
    var free = {};
    var series = {};
    var products = {};
    var gate = {
      check: function (item) {
        var b = brandKey(item.brand);
        var pk = productKey(item.brand, item.title);
        if (products[pk]) return 'same product already listed';
        if (item.is_free) {
          if ((free[b] || 0) >= c.freeBrandMax) return 'free cap ' + c.freeBrandMax + ' for ' + item.brand;
          return '';
        }
        if (isUpgradeOffer(item.title)) return 'upgrade-only offer';
        if (isContent(item)) {
          if ((paid[b + '#content'] || 0) >= c.contentBrandMax) return 'content cap ' + c.contentBrandMax + ' for ' + item.brand;
        } else if ((paid[b] || 0) >= c.brandMax) return 'brand cap ' + c.brandMax + ' for ' + item.brand;
        var s = seriesKey(item.brand, item.title);
        var lim = seriesLimit(c, b, s);
        if (s && (series[b + '|' + s] || 0) >= lim) return 'series cap ' + lim + ' for ' + item.brand + ' "' + s + '"';
        return '';
      },
      add: function (item) {
        var b = brandKey(item.brand);
        products[productKey(item.brand, item.title)] = true;
        if (item.is_free) { free[b] = (free[b] || 0) + 1; return; }
        var pb = isContent(item) ? b + '#content' : b;
        paid[pb] = (paid[pb] || 0) + 1;
        var s = seriesKey(item.brand, item.title);
        if (s) series[b + '|' + s] = (series[b + '|' + s] || 0) + 1;
      }
    };
    (rows || []).forEach(function (r) { if (r && r.is_active !== false) gate.add(r); });
    return gate;
  }

  // Which row of a group to keep first: official maker store, deeper discount, dearer product, older row.
  function keepRank(a, b) {
    var aw = a.reseller ? 1 : 0;
    var bw = b.reseller ? 1 : 0;
    if (aw !== bw) return aw - bw;
    var d = (Number(b.discount_rate) || 0) - (Number(a.discount_rate) || 0);
    if (d) return d;
    var p = (Number(b.original_price) || 0) - (Number(a.original_price) || 0);
    if (p) return p;
    return (Number(a.id) || 0) - (Number(b.id) || 0);
  }

  /**
   * Active rows over the caps. rows: { id, brand, title, is_free, discount_rate, original_price, reseller }.
   * Returns [{ row, reason }] (rows to deactivate), keeping the best ones by keepRank.
   */
  function planDiversityTrim(rows, caps) {
    var c = capsWith(caps);
    var first = function (r) {
      return (c.keepFirst || []).some(function (rx) { return rx.test(String(r.title || '')); }) ? 0 : 1;
    };
    var ranked = (rows || []).filter(function (r) { return r && r.is_active !== false; }).slice()
      .sort(function (a, b) { return (first(a) - first(b)) || keepRank(a, b); });
    // Within a brand, take one row of each product line before a second one, so a cap keeps variety.
    var byBrand = {};
    var brandOrder = [];
    ranked.forEach(function (r) {
      var b = brandKey(r.brand);
      if (!byBrand[b]) { byBrand[b] = []; brandOrder.push(b); }
      byBrand[b].push(r);
    });
    var list = [];
    brandOrder.forEach(function (b) {
      var lines = {};
      var lineOrder = [];
      byBrand[b].forEach(function (r) {
        var s = (r.is_free || first(r) === 0) ? '#own' + r.id : (seriesKey(r.brand, r.title) || '#' + r.id);
        if (!lines[s]) { lines[s] = []; lineOrder.push(s); }
        lines[s].push(r);
      });
      var n = byBrand[b].length;
      for (var round = 0, got = 0; got < n; round++) {
        lineOrder.forEach(function (s) { if (lines[s][round]) { list.push(lines[s][round]); got++; } });
      }
    });
    var gate = createDiversityGate([], c);
    var out = [];
    list.forEach(function (r) {
      var why = gate.check(r);
      if (why) out.push({ row: r, reason: why });
      else gate.add(r);
    });
    return out;
  }

  function hash(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function dailySeed(date) {
    // Duck-typed: a Date from another realm (the Node tests load this file in a vm context) fails instanceof.
    var d = date && typeof date.getFullYear === 'function' && !isNaN(date.getTime()) ? date : new Date();
    var m = d.getMonth() + 1;
    var day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  }

  /**
   * Recommended order. items: deals with brand, title and created (ms or ISO), optional score.
   * Within a brand: newest first, then score, and one item per product line before a second.
   * Across brands: one each in turn; the brand order is a hash of the seed (a day), so the
   * first page changes daily but stays put while a visitor pages through.
   */
  function diversifyOrder(items, opts) {
    var o = opts || {};
    var seed = String(o.seed || dailySeed());
    var brandOf = o.brandOf || function (d) { return d.brand; };
    var titleOf = o.titleOf || function (d) { return d.title; };
    var timeOf = o.timeOf || function (d) { var t = Date.parse(d.created || ''); return Number.isFinite(t) ? t : (Number(d.created) || 0); };
    var scoreOf = o.scoreOf || function (d) { return Number(d.score) || 0; };

    var groups = {};
    var order = [];
    (items || []).forEach(function (d, i) {
      var b = brandKey(brandOf(d)) || '?';
      if (!groups[b]) { groups[b] = []; order.push(b); }
      groups[b].push({ d: d, i: i });
    });

    order.forEach(function (b) {
      var g = groups[b].sort(function (x, y) {
        return (timeOf(y.d) - timeOf(x.d)) || (scoreOf(y.d) - scoreOf(x.d)) || (x.i - y.i);
      });
      // spread product lines inside the brand: first of each line, then the second of each, ...
      var lines = {};
      var lineOrder = [];
      g.forEach(function (x) {
        var s = seriesKey(brandOf(x.d), titleOf(x.d)) || ('#' + x.i);
        if (!lines[s]) { lines[s] = []; lineOrder.push(s); }
        lines[s].push(x);
      });
      var spread = [];
      for (var round = 0; spread.length < g.length; round++) {
        lineOrder.forEach(function (s) { if (lines[s][round]) spread.push(lines[s][round]); });
      }
      groups[b] = spread;
    });

    order.sort(function (a, b) { return (hash(seed + '|' + a) - hash(seed + '|' + b)) || (a < b ? -1 : 1); });
    var out = [];
    for (var round2 = 0; out.length < (items || []).length; round2++) {
      order.forEach(function (b) { if (groups[b][round2]) out.push(groups[b][round2].d); });
    }
    return out;
  }

  root.PlugAzitOrder = {
    DEFAULT_CAPS: DEFAULT_CAPS,
    brandKey: brandKey,
    seriesKey: seriesKey,
    productKey: productKey,
    isUpgradeOffer: isUpgradeOffer,
    createDiversityGate: createDiversityGate,
    planDiversityTrim: planDiversityTrim,
    diversifyOrder: diversifyOrder,
    dailySeed: dailySeed
  };
})(typeof window !== 'undefined' ? window : globalThis);
