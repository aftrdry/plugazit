(() => {
  if (window.__plugazitFlowerEggLoaded) return;
  window.__plugazitFlowerEggLoaded = true;

  const SECRET_WORD = "life";
  const CANVAS_W = 160;
  const CANVAS_H = 100;

  const I18N = {
    ko: {
      introLabel: "이름을 남겨주세요",
      namePlaceholder: "이름",
      startBtn: "꽃 심기",
      admireBtn: "꽃 감상하기",
      replayBtn: "다시 피워보기",
      returnBtn: "사이트로 돌아가기",
      defaultHonorific: (name) => name.endsWith("(님)") ? name : `${name}(님)`,
      lines: (honorific) => [
        "사람들은 저마다 목표를 위해 달려가지만,",
        "가끔은 고개를 돌려",
        "들판에 핀 꽃에도 눈길을 주세요.",
        "",
        "당신이 만드는 음악이 누군가에게 들판의 꽃이 되고,",
        `그런 앞만 보고 달리는 ${honorific}에게도 꽃이 필요합니다.`
      ]
    },
    en: {
      introLabel: "Leave your name",
      namePlaceholder: "Your name",
      startBtn: "Plant Seed",
      admireBtn: "Admire Flower",
      replayBtn: "Bloom Again",
      returnBtn: "Back to Site",
      defaultHonorific: (name) => name,
      lines: (honorific) => [
        "Everyone runs toward their own goals,",
        "yet sometimes we must look up",
        "and notice the flowers blooming in the field.",
        "",
        "The music you make becomes a field flower for someone,",
        `and ${honorific}, who keeps looking straight ahead, needs a flower too.`
      ]
    },
    ja: {
      introLabel: "お名前を残してください",
      namePlaceholder: "お名前",
      startBtn: "種をまく",
      admireBtn: "花を眺める",
      replayBtn: "もう一度咲かせる",
      returnBtn: "サイトへ戻る",
      defaultHonorific: (name) => name.endsWith("さん") ? name : `${name}さん`,
      lines: (honorific) => [
        "人はそれぞれ目標に向かって走り続けますが、",
        "たまには顔を上げて",
        "野原に咲く花にも目を向けてみてください。",
        "",
        "あなたが作る音楽は誰かにとって野原の花となり、",
        `前だけを見て走る${honorific}にも、きっと花が必要です。`
      ]
    },
    zh: {
      introLabel: "留下你的名字",
      namePlaceholder: "名字",
      startBtn: "種下花種",
      admireBtn: "欣賞花朵",
      replayBtn: "再綻放一次",
      returnBtn: "回到網站",
      defaultHonorific: (name) => name,
      lines: (honorific) => [
        "每個人都為了各自的目標向前奔跑，",
        "但偶爾也該抬起頭，",
        "看一看田野間盛開的花朵。",
        "",
        "你創作的音樂會成為某人眼中的野花，",
        `而總是一路向前奔跑的${honorific}，也需要一朵花。`
      ]
    }
  };

  const FLOWER_PALETTES = {
    moonlight: {
      name: "Moonlight Bloom",
      petalMain: "#93c5fd",
      petalAccent: "#c4b5fd",
      center: "#fde047"
    },
    sunset: {
      name: "Sunset Bloom",
      petalMain: "#fb923c",
      petalAccent: "#f472b6",
      center: "#fef08a"
    },
    meadow: {
      name: "Meadow Bloom",
      petalMain: "#f8fafc",
      petalAccent: "#6ee7b7",
      center: "#fbbf24"
    }
  };

  let typedSeq = "";
  let isOpen = false;
  let isMuted = false;
  let audioCtx = null;

  let phase = "intro";
  let isAdmiring = false;
  let currentLocale = "ko";
  let rawPlayerName = "";
  let growth = 0;
  let clickCount = 0;
  let paletteKey = "meadow";
  let droplets = [];
  let sparkles = [];
  let pulseTimer = 0;
  let poemTimers = [];
  let rafId = null;
  let lastFrameTime = 0;

  let overlayEl, canvasEl, ctx, muteBtn, introEl, introLabelEl, nameInputEl, startBtnEl, endingEl, poemContainerEl, admireBtnEl, replayBtnEl, returnBtnEl;

  function detectLocale() {
    const activeBtn = document.querySelector(".locale-spread-item.active[data-locale]");
    if (activeBtn && I18N[activeBtn.dataset.locale]) {
      return activeBtn.dataset.locale;
    }
    const fabLabel = (document.getElementById("currentLocaleFabLabel")?.textContent || "").trim().toLowerCase();
    if (fabLabel === "en" || fabLabel === "ja" || fabLabel === "zh" || fabLabel === "ko") {
      return fabLabel;
    }
    try {
      const saved = JSON.parse(localStorage.getItem("plugazit_locale") || "null");
      if (typeof saved === "string" && I18N[saved]) return saved;
      if (saved && typeof saved.locale === "string" && I18N[saved.locale]) return saved.locale;
    } catch {}
    const htmlLang = (document.documentElement.lang || "").slice(0, 2).toLowerCase();
    if (I18N[htmlLang]) return htmlLang;
    return "ko";
  }

  function applyLocaleTexts(locale) {
    const pack = I18N[locale] || I18N.ko;
    if (introLabelEl) introLabelEl.textContent = pack.introLabel;
    if (nameInputEl) nameInputEl.placeholder = pack.namePlaceholder;
    if (startBtnEl) startBtnEl.textContent = pack.startBtn;
    if (admireBtnEl) admireBtnEl.textContent = pack.admireBtn;
    if (replayBtnEl) replayBtnEl.textContent = pack.replayBtn;
    if (returnBtnEl) returnBtnEl.textContent = pack.returnBtn;

    if (phase === "bloomed" && endingEl && poemContainerEl && !isAdmiring) {
      renderEndingLines(locale, true);
    }
  }

  function syncLocale(force = false) {
    const nextLocale = detectLocale();
    if (force || nextLocale !== currentLocale) {
      currentLocale = nextLocale;
      applyLocaleTexts(currentLocale);
    }
  }

  function isMobileViewport() {
    return window.innerWidth <= 768;
  }

  function getGroundY() {
    const mobile = isMobileViewport();
    if (phase === "bloomed" && isAdmiring) {
      return mobile ? 84 : 82;
    }
    if (phase === "bloomed") {
      return mobile ? 52 : 66;
    }
    return 76;
  }

  function getMaxStem() {
    const mobile = isMobileViewport();
    if (phase === "bloomed" && isAdmiring) {
      return mobile ? 22 : 24;
    }
    if (phase === "bloomed") {
      return mobile ? 14 : 18;
    }
    return mobile ? 24 : 24;
  }

  function formatHonorific(locale, rawName) {
    const pack = I18N[locale] || I18N.ko;
    const trimmed = (rawName || "").trim();
    if (!trimmed) {
      return locale === "ko" ? "당신(님)" : (locale === "ja" ? "あなた" : (locale === "zh" ? "你" : "you"));
    }
    return pack.defaultHonorific(trimmed);
  }

  function buildPoemLines(locale, rawName) {
    const pack = I18N[locale] || I18N.ko;
    const honorific = formatHonorific(locale, rawName);
    return pack.lines(honorific);
  }

  function ensureAudio() {
    if (isMuted) return null;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === "suspended") audioCtx.resume();
      return audioCtx;
    } catch {
      return null;
    }
  }

  function playTone(freq, duration = 0.14, type = "triangle", volume = 0.045) {
    const ac = ensureAudio();
    if (!ac) return;
    try {
      const now = ac.currentTime;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(80, freq * 1.18), now + duration);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(volume, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {}
  }

  function playBloomChord() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      setTimeout(() => playTone(n, 0.32, "sine", 0.04), i * 110);
    });
  }

  function px(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  function clearPoemTimers() {
    poemTimers.forEach(t => clearTimeout(t));
    poemTimers = [];
  }

  function clearSelection() {
    try {
      const sel = window.getSelection && window.getSelection();
      if (sel && sel.removeAllRanges) sel.removeAllRanges();
    } catch {}
  }

  function setAdmireMode(enabled) {
    isAdmiring = Boolean(enabled);
    if (!endingEl) return;
    endingEl.classList.toggle("is-admiring", isAdmiring);
  }

  function prepareIntro() {
    clearSelection();
    clearPoemTimers();
    isAdmiring = false;
    phase = "intro";
    growth = 0;
    clickCount = 0;
    paletteKey = "meadow";
    droplets = [];
    sparkles = [];
    pulseTimer = 0;
    if (endingEl) {
      endingEl.classList.remove("is-visible");
      endingEl.classList.remove("is-admiring");
    }
    if (poemContainerEl) poemContainerEl.innerHTML = "";
    syncLocale(true);
    if (introEl) introEl.classList.add("is-visible");
    if (nameInputEl) {
      nameInputEl.value = rawPlayerName;
      setTimeout(() => nameInputEl.focus(), 40);
    }
  }

  function startGrowingWithName() {
    clearSelection();
    rawPlayerName = nameInputEl ? nameInputEl.value.trim() : "";
    phase = "growing";
    if (introEl) introEl.classList.remove("is-visible");
    playTone(493.88, 0.14, "sine", 0.04);
  }

  function choosePalette() {
    const keys = Object.keys(FLOWER_PALETTES);
    return keys[clickCount % keys.length] || "meadow";
  }

  function triggerCareByClick() {
    if (!isOpen || phase !== "growing") return;
    clearSelection();

    clickCount += 1;
    if (clickCount % 2 === 1) {
      playTone(440 + Math.min(260, growth * 2.5), 0.13, "sine", 0.045);
      for (let i = 0; i < 6; i++) {
        droplets.push({
          x: 74 + Math.random() * 12,
          y: 24 + i * 4,
          vy: 1.45 + Math.random() * 0.8
        });
      }
    } else {
      playTone(587.33 + Math.min(240, growth * 2), 0.15, "triangle", 0.04);
      for (let i = 0; i < 7; i++) {
        sparkles.push({
          x: 64 + Math.random() * 32,
          y: 30 + Math.random() * 28,
          life: 24 + Math.floor(Math.random() * 14),
          color: i % 2 === 0 ? "#fde047" : "#fef08a"
        });
      }
    }

    growth = Math.min(100, growth + 14);
    pulseTimer = 14;

    if (growth >= 100) {
      phase = "bloomed";
      isAdmiring = false;
      paletteKey = choosePalette();
      playBloomChord();
      showEndingSequence();
    }
  }

  function renderEndingLines(locale, immediate = false) {
    if (!poemContainerEl) return;
    clearPoemTimers();
    const lines = buildPoemLines(locale, rawPlayerName);
    poemContainerEl.innerHTML = lines
      .map((line) => {
        const shownClass = immediate ? " is-shown" : "";
        return `<div class="plugazit-flower-poem-line${shownClass}">${line || " "}</div>`;
      })
      .join("");

    if (!immediate) {
      const lineEls = Array.from(poemContainerEl.querySelectorAll(".plugazit-flower-poem-line"));
      lineEls.forEach((el, idx) => {
        const timer = setTimeout(() => {
          el.classList.add("is-shown");
        }, 450 + idx * 750);
        poemTimers.push(timer);
      });
    }
  }

  function showEndingSequence() {
    if (!endingEl || !poemContainerEl) return;
    clearSelection();
    setAdmireMode(false);
    syncLocale(true);
    endingEl.classList.add("is-visible");
    renderEndingLines(currentLocale, false);
  }

  function drawSkyAndGround() {
    if (ctx) ctx.imageSmoothingEnabled = false;
    const groundY = getGroundY();

    if (phase === "bloomed") {
      px(0, 0, CANVAS_W, Math.round(groundY * 0.5), "#0b132b");
      px(0, Math.round(groundY * 0.5), CANVAS_W, Math.round(groundY * 0.32), "#1c2541");
      px(0, Math.round(groundY * 0.82), CANVAS_W, groundY - Math.round(groundY * 0.82), "#3a506b");
      const stars = [[16, 10], [42, 18], [118, 12], [140, 24], [96, 8], [28, 28]];
      stars.forEach(([sx, sy], idx) => {
        if ((Math.floor(performance.now() / 500) + idx) % 2 === 0) {
          px(sx, sy, 2, 2, "#e2e8f0");
        }
      });
    } else {
      px(0, 0, CANVAS_W, 44, "#111827");
      px(0, 44, CANVAS_W, 20, "#1e293b");
      px(0, 64, CANVAS_W, 12, "#1f3a3d");
    }

    const dirtHeight = Math.max(4, CANVAS_H - groundY - 4);
    px(0, groundY, CANVAS_W, 4, phase === "bloomed" ? "#15803d" : "#166534");
    px(0, groundY + 4, CANVAS_W, dirtHeight, "#3b2314");
    if (dirtHeight >= 6) {
      for (let gx = 4; gx < CANVAS_W; gx += 12) {
        px(gx, groundY + 6, 3, 2, "#5c3822");
        if (dirtHeight >= 11) {
          px(gx + 5, groundY + 10, 2, 2, "#29170c");
        }
      }
    }
  }

  function drawPlant() {
    const cx = 80;
    const baseY = getGroundY();
    const maxStem = getMaxStem();
    const bob = pulseTimer > 0 ? -1 : 0;

    if (growth === 0) {
      px(cx - 2, baseY - 2, 4, 3, "#d97706");
      px(cx - 1, baseY - 3, 2, 1, "#fbbf24");
      return;
    }

    const stemHeight = Math.max(4, Math.min(maxStem, Math.round((growth / 100) * maxStem)));
    const topY = baseY - stemHeight + bob;

    px(cx - 1, topY, 3, stemHeight, "#22c55e");
    px(cx, topY, 1, stemHeight, "#4ade80");

    if (growth >= 28 && stemHeight >= 8) {
      const leafY = baseY - Math.round(stemHeight * 0.45) + bob;
      px(cx - 7, leafY, 6, 3, "#16a34a");
      px(cx - 6, leafY - 1, 4, 1, "#4ade80");
    }
    if (growth >= 52 && stemHeight >= 12) {
      const leafY2 = baseY - Math.round(stemHeight * 0.7) + bob;
      px(cx + 2, leafY2, 6, 3, "#16a34a");
      px(cx + 3, leafY2 - 1, 4, 1, "#4ade80");
    }

    if (phase !== "bloomed") {
      if (growth >= 70) {
        px(cx - 3, topY - 5, 7, 5, "#f472b6");
        px(cx - 2, topY - 6, 5, 2, "#fbcfe8");
      }
      return;
    }

    const pal = FLOWER_PALETTES[paletteKey];
    const fy = topY - 6;

    px(cx - 2, fy - 7, 5, 4, pal.petalMain);
    px(cx - 2, fy + 4, 5, 4, pal.petalMain);
    px(cx - 8, fy - 2, 5, 5, pal.petalAccent);
    px(cx + 4, fy - 2, 5, 5, pal.petalAccent);

    px(cx - 1, fy - 6, 3, 2, "#ffffff");
    px(cx - 7, fy - 1, 2, 2, "#ffffff");
    px(cx + 6, fy - 1, 2, 2, "#ffffff");

    px(cx - 2, fy - 2, 5, 5, pal.center);
    px(cx - 1, fy - 1, 3, 3, "#fef9c3");
  }

  function drawParticles() {
    droplets = droplets.filter(d => {
      px(d.x, d.y, 2, 3, "#38bdf8");
      d.y += d.vy;
      return d.y < 78;
    });

    sparkles = sparkles.filter(s => {
      px(s.x, s.y, 2, 2, s.color);
      s.y -= 0.45;
      s.life -= 1;
      return s.life > 0;
    });

    if (pulseTimer > 0) pulseTimer -= 1;
  }

  function renderLoop(now = 0) {
    if (!isOpen) return;
    if (now - lastFrameTime >= 33) {
      lastFrameTime = now;
      drawSkyAndGround();
      drawParticles();
      drawPlant();
    }
    rafId = requestAnimationFrame(renderLoop);
  }

  function openFlowerEgg() {
    if (isOpen) return;
    isOpen = true;
    overlayEl.classList.add("is-open");
    prepareIntro();
    playTone(523.25, 0.16, "sine", 0.04);
    rafId = requestAnimationFrame(renderLoop);
  }

  function closeFlowerEgg() {
    if (!isOpen) return;
    isOpen = false;
    isAdmiring = false;
    clearSelection();
    clearPoemTimers();
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    overlayEl.classList.remove("is-open");
  }

  function isEditableTarget(el) {
    if (!el) return false;
    const tag = (el.tagName || "").toLowerCase();
    return tag === "input" || tag === "textarea" || tag === "select" || Boolean(el.isContentEditable);
  }

  function mountDom() {
    const triggerBtn = document.createElement("button");
    triggerBtn.type = "button";
    triggerBtn.className = "plugazit-flower-trigger-btn";
    triggerBtn.setAttribute("aria-label", "Open Flower Easter Egg");
    triggerBtn.innerHTML = `
      <span class="plugazit-flower-petal-icon" aria-hidden="true">
        <span class="p-top"></span>
        <span class="p-bottom"></span>
        <span class="p-left"></span>
        <span class="p-right"></span>
        <span class="p-center"></span>
      </span>
    `;
    triggerBtn.addEventListener("click", openFlowerEgg);
    document.body.appendChild(triggerBtn);

    overlayEl = document.createElement("div");
    overlayEl.className = "plugazit-flower-overlay";
    overlayEl.setAttribute("role", "dialog");
    overlayEl.setAttribute("aria-modal", "true");
    overlayEl.setAttribute("aria-label", "Flower Garden");

    overlayEl.innerHTML = `
      <div class="plugazit-flower-shell">
        <div class="plugazit-flower-topbar">
          <button type="button" class="plugazit-flower-btn" id="plugazitFlowerMuteBtn">Sound: ON</button>
          <button type="button" class="plugazit-flower-btn" id="plugazitFlowerCloseBtn" aria-label="Close">×</button>
        </div>
        <div class="plugazit-flower-stage" id="plugazitFlowerStage">
          <canvas class="plugazit-flower-canvas" id="plugazitFlowerCanvas" width="${CANVAS_W}" height="${CANVAS_H}"></canvas>
          <div class="plugazit-flower-intro" id="plugazitFlowerIntro">
            <div class="plugazit-flower-intro-label" id="plugazitFlowerIntroLabel">이름을 남겨주세요</div>
            <input
              type="text"
              class="plugazit-flower-name-input"
              id="plugazitFlowerNameInput"
              maxlength="16"
              placeholder="이름"
              autocomplete="off"
            />
            <button type="button" class="plugazit-flower-btn is-primary" id="plugazitFlowerStartBtn">꽃 심기</button>
          </div>
          <div class="plugazit-flower-ending" id="plugazitFlowerEnding">
            <div class="plugazit-flower-poem" id="plugazitFlowerPoem"></div>
            <div class="plugazit-flower-ending-actions">
              <button type="button" class="plugazit-flower-btn is-primary" id="plugazitFlowerAdmireBtn">꽃 감상하기</button>
              <button type="button" class="plugazit-flower-btn" id="plugazitFlowerReplayBtn">다시 피워보기</button>
              <button type="button" class="plugazit-flower-btn" id="plugazitFlowerReturnBtn">사이트로 돌아가기</button>
            </div>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(overlayEl);

    canvasEl = document.getElementById("plugazitFlowerCanvas");
    ctx = canvasEl.getContext("2d");
    muteBtn = document.getElementById("plugazitFlowerMuteBtn");
    introEl = document.getElementById("plugazitFlowerIntro");
    introLabelEl = document.getElementById("plugazitFlowerIntroLabel");
    nameInputEl = document.getElementById("plugazitFlowerNameInput");
    startBtnEl = document.getElementById("plugazitFlowerStartBtn");
    endingEl = document.getElementById("plugazitFlowerEnding");
    poemContainerEl = document.getElementById("plugazitFlowerPoem");
    admireBtnEl = document.getElementById("plugazitFlowerAdmireBtn");
    replayBtnEl = document.getElementById("plugazitFlowerReplayBtn");
    returnBtnEl = document.getElementById("plugazitFlowerReturnBtn");

    syncLocale(true);

    startBtnEl.addEventListener("click", (e) => {
      e.stopPropagation();
      startGrowingWithName();
    });

    nameInputEl.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        e.stopPropagation();
        startGrowingWithName();
      }
    });

    document.getElementById("plugazitFlowerStage").addEventListener("click", (e) => {
      if (e.target && e.target.closest("button, input")) return;
      if (phase === "growing") {
        triggerCareByClick();
      } else if (phase === "bloomed" && isAdmiring) {
        setAdmireMode(false);
        renderEndingLines(currentLocale, true);
      }
    });

    admireBtnEl.addEventListener("click", (e) => {
      e.stopPropagation();
      setAdmireMode(true);
    });

    document.getElementById("plugazitFlowerCloseBtn").addEventListener("click", closeFlowerEgg);
    returnBtnEl.addEventListener("click", closeFlowerEgg);
    replayBtnEl.addEventListener("click", () => {
      prepareIntro();
      playTone(493.88, 0.14, "sine", 0.04);
    });

    muteBtn.addEventListener("click", () => {
      isMuted = !isMuted;
      muteBtn.textContent = isMuted ? "Sound: OFF" : "Sound: ON";
    });

    document.addEventListener("click", () => setTimeout(() => syncLocale(false), 30), true);
    window.addEventListener("storage", () => syncLocale(false));
  }

  document.addEventListener("keydown", (e) => {
    if (isOpen) {
      if (e.key === "Escape") {
        e.preventDefault();
        closeFlowerEgg();
      }
      return;
    }

    if (isEditableTarget(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
    if (typeof e.key === "string" && e.key.length === 1) {
      typedSeq = (typedSeq + e.key.toLowerCase()).slice(-SECRET_WORD.length);
      if (typedSeq === SECRET_WORD) {
        typedSeq = "";
        openFlowerEgg();
      }
    }
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mountDom);
  } else {
    mountDom();
  }
})();
