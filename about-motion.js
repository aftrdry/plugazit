/* =========================================================
   About page scroll motion
   - Hero: title lines rise out of a mask; a waveform draws in and
     swells with scroll speed, then settles back to a calm line.
   - Story: words light up one by one as the paragraph moves up the screen.
   - Section labels stay put beside their section, with a hairline that fills.
   - Values / steps / closing line rise in once, one after another.
   Only runs while the About view is on screen. With "reduce motion"
   turned on, everything is shown at rest and nothing moves.
   ========================================================= */
(function () {
  'use strict';
  const view = document.getElementById('aboutView');
  if (!view) return;

  const reduceQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  if (reduceQuery && reduceQuery.matches) return;

  view.classList.add('about-motion');

  const isVisible = () => view.offsetParent !== null || getComputedStyle(view).display !== 'none';
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  // ---------- Story: split paragraphs into words ----------
  // Korean and English split at spaces. Japanese and Chinese mostly have none, so they split into
  // words with Intl.Segmenter (one character at a time where it is missing).
  function splitWords(text) {
    const lang = document.documentElement.lang;
    if (lang === 'ja' || lang === 'zh') {
      if (typeof Intl !== 'undefined' && Intl.Segmenter) {
        return Array.from(new Intl.Segmenter(lang, { granularity: 'word' }).segment(text), s => s.segment);
      }
      return text.split(/(\s+)/).flatMap(part => (/^\s+$/.test(part) ? [part] : Array.from(part)));
    }
    return text.split(/(\s+)/);
  }

  function splitPara(p) {
    let index = p.querySelectorAll('.about-w').length;
    if (!index) {
      const walk = node => {
        Array.from(node.childNodes).forEach(child => {
          if (child.nodeType === Node.TEXT_NODE) {
            const frag = document.createDocumentFragment();
            splitWords(child.textContent).forEach(part => {
              if (!part) return;
              if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
              const w = document.createElement('span');
              w.className = 'about-w';
              w.style.setProperty('--i', String(index++));
              w.textContent = part;
              frag.appendChild(w);
            });
            child.replaceWith(frag);
          } else if (child.nodeType === Node.ELEMENT_NODE) {
            walk(child);
          }
        });
      };
      walk(p);
    }
    p.style.setProperty('--n', String(Math.max(1, index)));
    if (!p.style.getPropertyValue('--t')) p.style.setProperty('--t', '0');
  }

  let storyParas = [];
  function splitStory() {
    storyParas = Array.from(view.querySelectorAll('.about-letter p:not(.about-sign)'));
    storyParas.forEach(splitPara);
  }
  splitStory();

  // ---------- One-time rise-in for blocks ----------
  const revealTargets = view.querySelectorAll('.about-hero, .about-values li, .about-steps li, .about-faq, .about-cta');
  view.querySelectorAll('.about-values li, .about-steps li').forEach(el => {
    el.style.setProperty('--d', String(Array.from(el.parentElement.children).indexOf(el)));
  });
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(entries => {
      entries.forEach(e => {
        if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
      });
    }, { threshold: 0.18, rootMargin: '0px 0px -6% 0px' });
    revealTargets.forEach(el => io.observe(el));
  } else {
    revealTargets.forEach(el => el.classList.add('is-in'));
  }

  // ---------- Waveform ----------
  const wavePath = view.querySelector('#aboutWave path');
  const W = 1000, H = 80, MID = H / 2, STEPS = 120;
  let phase = 0;
  let energy = 0;          // 0..1, rises with scroll speed and decays back
  let lastY = window.scrollY;
  let lastT = performance.now();

  function drawWave() {
    if (!wavePath) return;
    const amp = 3 + energy * 26;
    let d = '';
    for (let k = 0; k <= STEPS; k++) {
      const x = (k / STEPS) * W;
      const u = k / STEPS;
      // Taper to the ends so it reads as a sound wave, not a sine band.
      const env = Math.sin(Math.PI * u);
      const y = MID
        + amp * env * Math.sin(u * 14 + phase)
        + amp * 0.45 * env * Math.sin(u * 31 - phase * 1.6)
        + amp * 0.2 * env * Math.sin(u * 63 + phase * 2.3);
      d += (k ? ' L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(2);
    }
    wavePath.setAttribute('d', d);
  }

  // ---------- Per-frame scroll work ----------
  const blocks = Array.from(view.querySelectorAll('.about-block'));
  let ticking = false;
  let running = false;

  function update() {
    ticking = false;
    if (!isVisible()) { running = false; return; }
    const vh = window.innerHeight || 800;

    // Story words: --t goes 0 → 1 as the paragraph travels from 85% to 35% of the screen.
    storyParas.forEach(p => {
      const r = p.getBoundingClientRect();
      const start = vh * 0.88, end = vh * 0.4;
      const t = clamp((start - r.top) / (start - end + r.height * 0.6), 0, 1);
      p.style.setProperty('--t', t.toFixed(3));
    });

    // Section label hairlines.
    blocks.forEach(b => {
      const r = b.getBoundingClientRect();
      const t = clamp((vh * 0.6 - r.top) / Math.max(1, r.height), 0, 1);
      b.style.setProperty('--p', t.toFixed(3));
    });

    // Waveform energy from scroll speed.
    const now = performance.now();
    const y = window.scrollY;
    const dt = Math.max(16, now - lastT);
    const delta = y - lastY;
    const speed = Math.abs(delta) / dt; // px per ms
    lastY = y; lastT = now;
    energy = clamp(energy * 0.92 + speed * 0.09, 0, 1);
    phase += 0.04 + delta * 0.004;
    drawWave();

    // Keep animating while the wave is still settling.
    if (energy > 0.01) { running = true; requestAnimationFrame(update); }
    else running = false;
  }

  function requestUpdate() {
    if (ticking || running) return;
    ticking = true;
    requestAnimationFrame(update);
  }

  window.addEventListener('scroll', requestUpdate, { passive: true });
  window.addEventListener('resize', requestUpdate, { passive: true });

  // The About view is shown by flipping display; catch that and lay out the first frame.
  new MutationObserver(() => { if (isVisible()) { energy = Math.max(energy, 0.6); requestUpdate(); } })
    .observe(view, { attributes: true, attributeFilter: ['style'] });

  // The site language changed and the story text was replaced (app.js applyLocaleStaticUI).
  window.PlugAzitAboutMotion = {
    refresh() { splitStory(); requestUpdate(); }
  };

  drawWave();
  requestUpdate();
})();
