(() => {
  if (window.__plugazitFlowerEggLoaded) return;
  window.__plugazitFlowerEggLoaded = true;

  const SECRET_WORD = "life";
  const CANVAS_W = 160;
  const CANVAS_H = 100;

  const POEM_LINES = [
    "사람들은 저마다 목표를 위해 달려가지만,",
    "가끔은 고개를 돌려",
    "들판에 핀 꽃에도 눈길을 주세요.",
    "",
    "당신이 만드는 음악이 누군가에게 들판의 꽃이 되고,",
    "그런 앞만 보고 달리는 당신에게도 꽃이 필요합니다."
  ];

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

  let phase = "seed";
  let growth = 0;
  let waterCount = 0;
  let sunCount = 0;
  let lastActionType = "water";
  let paletteKey = "meadow";
  let droplets = [];
  let sparkles = [];
  let pulseTimer = 0;
  let poemTimers = [];
  let rafId = null;
  let lastFrameTime = 0;

  let overlayEl, canvasEl, ctx, statusEl, muteBtn, endingEl, poemContainerEl;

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

  function resetGame() {
    clearPoemTimers();
    phase = "seed";
    growth = 0;
    waterCount = 0;
    sunCount = 0;
    lastActionType = "water";
    paletteKey = "meadow";
    droplets = [];
    sparkles = [];
    pulseTimer = 0;
    if (endingEl) endingEl.classList.remove("is-visible");
    if (poemContainerEl) {
      poemContainerEl.innerHTML = POEM_LINES.map(line =>
        `<div class="plugazit-flower-poem-line">${line || " "}</div>`
      ).join("");
    }
    updateStatusText();
  }

  function choosePalette() {
    if (waterCount > sunCount + 2) return "moonlight";
    if (sunCount > waterCount + 2) return "sunset";
    return "meadow";
  }

  function triggerCare(mode = "auto") {
    if (!isOpen || phase === "bloomed") return;

    const chosenMode = mode === "sun" ? "sun" : (mode === "water" ? "water" : (lastActionType === "water" ? "sun" : "water"));
    lastActionType = chosenMode;

    if (chosenMode === "water") {
      waterCount += 1;
      playTone(440 + Math.min(260, growth * 2.5), 0.13, "sine", 0.045);
      for (let i = 0; i < 6; i++) {
        droplets.push({
          x: 74 + Math.random() * 12,
          y: 26 + i * 5,
          vy: 1.4 + Math.random() * 0.8
        });
      }
    } else {
      sunCount += 1;
      playTone(587.33 + Math.min(240, growth * 2), 0.15, "triangle", 0.04);
      for (let i = 0; i < 7; i++) {
        sparkles.push({
          x: 64 + Math.random() * 32,
          y: 34 + Math.random() * 28,
          life: 24 + Math.floor(Math.random() * 14),
          color: i % 2 === 0 ? "#fde047" : "#fef08a"
        });
      }
    }

    growth = Math.min(100, growth + 14);
    pulseTimer = 14;
    if (growth > 0 && phase === "seed") {
      phase = "growing";
    }

    if (growth >= 100) {
      phase = "bloomed";
      paletteKey = choosePalette();
      playBloomChord();
      showEndingSequence();
    }
    updateStatusText();
  }

  function showEndingSequence() {
    if (!endingEl || !poemContainerEl) return;
    endingEl.classList.add("is-visible");
    const lineEls = Array.from(poemContainerEl.querySelectorAll(".plugazit-flower-poem-line"));
    lineEls.forEach((el, idx) => {
      const timer = setTimeout(() => {
        el.classList.add("is-shown");
      }, 450 + idx * 750);
      poemTimers.push(timer);
    });
  }

  function updateStatusText() {
    if (!statusEl) return;
    if (phase === "seed") {
      statusEl.textContent = "STAGE 1/3 · 씨앗 심기 — SPACE / ↑ / 클릭으로 돌봐주세요";
    } else if (phase === "growing") {
      const stageLabel = growth < 45 ? "줄기 성장" : (growth < 80 ? "잎·봉오리 성장" : "개화 직전");
      statusEl.textContent = `STAGE 2/3 · ${stageLabel} (${growth}%)`;
    } else {
      statusEl.textContent = `BLOOMED · ${FLOWER_PALETTES[paletteKey].name}`;
    }
  }

  function drawSkyAndGround() {
    if (phase === "bloomed") {
      px(0, 0, CANVAS_W, 38, "#0b132b");
      px(0, 38, CANVAS_W, 24, "#1c2541");
      px(0, 62, CANVAS_W, 14, "#3a506b");
      const stars = [[16, 10], [42, 18], [118, 12], [140, 24], [96, 8], [28, 30]];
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

    px(0, 76, CANVAS_W, 4, phase === "bloomed" ? "#15803d" : "#166534");
    px(0, 80, CANVAS_W, 20, "#3b2314");
    for (let gx = 4; gx < CANVAS_W; gx += 12) {
      px(gx, 84, 3, 2, "#5c3822");
      px(gx + 5, 91, 2, 2, "#29170c");
    }
  }

  function drawPlant() {
    const cx = 80;
    const baseY = 76;
    const bob = pulseTimer > 0 ? -1 : 0;

    if (growth === 0) {
      px(cx - 2, baseY - 2, 4, 3, "#d97706");
      px(cx - 1, baseY - 3, 2, 1, "#fbbf24");
      return;
    }

    const stemHeight = Math.min(34, Math.round((growth / 100) * 34));
    const topY = baseY - stemHeight + bob;

    px(cx - 1, topY, 3, stemHeight, "#22c55e");
    px(cx, topY, 1, stemHeight, "#4ade80");

    if (growth >= 28) {
      const leafY = baseY - Math.round(stemHeight * 0.45) + bob;
      px(cx - 7, leafY, 6, 3, "#16a34a");
      px(cx - 6, leafY - 1, 4, 1, "#4ade80");
    }
    if (growth >= 52) {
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
    resetGame();
    overlayEl.classList.add("is-open");
    playTone(523.25, 0.16, "sine", 0.04);
    rafId = requestAnimationFrame(renderLoop);
  }

  function closeFlowerEgg() {
    if (!isOpen) return;
    isOpen = false;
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
    triggerBtn.title = "Tiny Pixel Seed (or type 'life')";
    triggerBtn.setAttribute("aria-label", "Open Pixel Flower Easter Egg");
    triggerBtn.innerHTML = '<span class="plugazit-flower-trigger-dot"></span>';
    triggerBtn.addEventListener("click", openFlowerEgg);
    document.body.appendChild(triggerBtn);

    overlayEl = document.createElement("div");
    overlayEl.className = "plugazit-flower-overlay";
    overlayEl.setAttribute("role", "dialog");
    overlayEl.setAttribute("aria-modal", "true");
    overlayEl.setAttribute("aria-label", "PlugAzit Pixel Flower Garden");

    overlayEl.innerHTML = `
      <div class="plugazit-flower-shell">
        <div class="plugazit-flower-topbar">
          <span class="plugazit-flower-status" id="plugazitFlowerStatus"></span>
          <div class="plugazit-flower-controls">
            <button type="button" class="plugazit-flower-btn" id="plugazitFlowerMuteBtn">Sound: ON</button>
            <button type="button" class="plugazit-flower-btn" id="plugazitFlowerCloseBtn" aria-label="Close">×</button>
          </div>
        </div>
        <div class="plugazit-flower-stage" id="plugazitFlowerStage">
          <canvas class="plugazit-flower-canvas" id="plugazitFlowerCanvas" width="${CANVAS_W}" height="${CANVAS_H}"></canvas>
          <div class="plugazit-flower-ending" id="plugazitFlowerEnding">
            <div class="plugazit-flower-poem" id="plugazitFlowerPoem"></div>
            <div class="plugazit-flower-ending-actions">
              <button type="button" class="plugazit-flower-btn is-primary" id="plugazitFlowerReplayBtn">다시 피워보기</button>
              <button type="button" class="plugazit-flower-btn" id="plugazitFlowerReturnBtn">사이트로 돌아가기</button>
            </div>
          </div>
        </div>
        <div class="plugazit-flower-hintbar">
          <span>조작: [SPACE / ↑ / 클릭] 돌보기 · [← 물 / → 햇살]</span>
          <span>종료: [ESC / ×]</span>
        </div>
      </div>
    `;

    document.body.appendChild(overlayEl);

    canvasEl = document.getElementById("plugazitFlowerCanvas");
    ctx = canvasEl.getContext("2d");
    statusEl = document.getElementById("plugazitFlowerStatus");
    muteBtn = document.getElementById("plugazitFlowerMuteBtn");
    endingEl = document.getElementById("plugazitFlowerEnding");
    poemContainerEl = document.getElementById("plugazitFlowerPoem");

    document.getElementById("plugazitFlowerStage").addEventListener("click", (e) => {
      if (e.target && e.target.closest("button")) return;
      triggerCare("auto");
    });

    document.getElementById("plugazitFlowerCloseBtn").addEventListener("click", closeFlowerEgg);
    document.getElementById("plugazitFlowerReturnBtn").addEventListener("click", closeFlowerEgg);
    document.getElementById("plugazitFlowerReplayBtn").addEventListener("click", () => {
      resetGame();
      playTone(493.88, 0.14, "sine", 0.04);
    });

    muteBtn.addEventListener("click", () => {
      isMuted = !isMuted;
      muteBtn.textContent = isMuted ? "Sound: OFF" : "Sound: ON";
    });
  }

  document.addEventListener("keydown", (e) => {
    if (isOpen) {
      if (e.key === "Escape") {
        e.preventDefault();
        closeFlowerEgg();
        return;
      }
      if (phase !== "bloomed") {
        if (e.code === "Space" || e.key === "ArrowUp") {
          e.preventDefault();
          triggerCare("auto");
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          triggerCare("water");
        } else if (e.key === "ArrowRight") {
          e.preventDefault();
          triggerCare("sun");
        }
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
