(function () {
  "use strict";

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ============================================================
     Ambient header trace — the signature "signal" line.
     Idle: gentle irregular breathing wave.
     Thinking: fast flat pulse (like a monitor mid-read).
     Resolved: settles to an amplitude derived from the score.
     ============================================================ */
  const traceSvg = document.getElementById("trace-svg");
  const tracePath = document.getElementById("trace-path");
  const traceDot = document.getElementById("trace-dot");
  const W = 1000, H = 90, MID = 45;
  let traceMode = "idle"; // idle | thinking | result
  let resultAmplitude = 14;
  let rafId = null;
  let t = 0;

  function buildWave(phase, amp, freq, jitter) {
    const points = [];
    const steps = 100;
    for (let i = 0; i <= steps; i++) {
      const x = (W / steps) * i;
      let y = MID + Math.sin((i / steps) * Math.PI * 2 * freq + phase) * amp;
      if (jitter) y += Math.sin((i / steps) * Math.PI * 2 * freq * 3.3 + phase * 1.7) * (amp * 0.18);
      points.push(`${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`);
    }
    return points.join(" ");
  }

  function buildPulseTrace(phase) {
    // ECG-like blips traveling across the strip
    const steps = 200;
    const points = [];
    const blipEvery = 40;
    for (let i = 0; i <= steps; i++) {
      const x = (W / steps) * i;
      const local = (i + phase) % blipEvery;
      let y = MID;
      if (local < 3) y = MID + 6;
      else if (local < 6) y = MID - 30;
      else if (local < 9) y = MID + 16;
      else if (local < 12) y = MID;
      points.push(`${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`);
    }
    return points.join(" ");
  }

  function animateTrace() {
    t += 1;
    let d, dotX;
    if (traceMode === "idle") {
      d = buildWave(t * 0.02, 8, 2.2, true);
      dotX = (Math.sin(t * 0.008) * 0.5 + 0.5) * W;
    } else if (traceMode === "thinking") {
      d = buildPulseTrace(Math.floor(t * 0.9));
      dotX = (t * 6) % W;
    } else {
      d = buildWave(t * 0.015, resultAmplitude, 1.4, false);
      dotX = (Math.sin(t * 0.01) * 0.5 + 0.5) * W;
    }
    tracePath.setAttribute("d", d);
    // approximate dot y from current d by re-sampling
    const idx = Math.round((dotX / W) * 100);
    const sampleY = MID - (traceMode === "thinking" ? 0 : Math.sin((idx / 100) * Math.PI * 2 * (traceMode === "idle" ? 2.2 : 1.4) + t * (traceMode === "idle" ? 0.02 : 0.015)) * (traceMode === "idle" ? 8 : resultAmplitude));
    traceDot.setAttribute("cx", dotX.toFixed(1));
    traceDot.setAttribute("cy", sampleY.toFixed(1));
    rafId = requestAnimationFrame(animateTrace);
  }

  if (!reduceMotion) {
    animateTrace();
  } else {
    tracePath.setAttribute("d", buildWave(0, 6, 2, false));
  }

  /* ============================================================
     Segmented control — stress level
     ============================================================ */
  const segGroup = document.getElementById("stress_level_group");
  const segPill = document.getElementById("seg-pill");
  const stressInput = document.getElementById("stress_level");
  const segButtons = Array.from(segGroup.querySelectorAll(".seg-btn"));

  function positionPill(btn, animate) {
    if (!btn) return;
    const groupRect = segGroup.getBoundingClientRect();
    const btnRect = btn.getBoundingClientRect();
    if (!animate) segPill.style.transition = "none";
    segPill.style.width = btnRect.width - 2 + "px";
    segPill.style.height = btnRect.height - 2 + "px";
    segPill.style.transform = `translate(${btnRect.left - groupRect.left - 4}px, ${btnRect.top - groupRect.top - 4}px)`;
    segPill.setAttribute("data-level", btn.dataset.value);
    if (!animate) {
      // force reflow then restore transition
      void segPill.offsetWidth;
      segPill.style.transition = "";
    }
  }

  segButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      segButtons.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      stressInput.value = btn.dataset.value;
      positionPill(btn, true);
      clearFieldError(segGroup.closest(".field"));
    });
  });

  window.addEventListener("resize", () => {
    const active = segButtons.find((b) => b.classList.contains("active"));
    if (active) positionPill(active, false);
  });

  /* ============================================================
     Validation
     ============================================================ */
  const form = document.getElementById("predict-form");

  function fieldOf(el) {
    return el.closest(".field");
  }

  function setFieldError(fieldEl, message) {
    fieldEl.classList.add("has-error");
    const msg = fieldEl.querySelector(".error-msg");
    if (msg) msg.textContent = message;
  }

  function clearFieldError(fieldEl) {
    if (!fieldEl) return;
    fieldEl.classList.remove("has-error");
    const msg = fieldEl.querySelector(".error-msg");
    if (msg) msg.textContent = "";
  }

  function shake(fieldEl) {
    fieldEl.classList.remove("shake");
    void fieldEl.offsetWidth;
    fieldEl.classList.add("shake");
  }

  form.querySelectorAll("input, select").forEach((el) => {
    el.addEventListener("input", () => clearFieldError(fieldOf(el)));
    el.addEventListener("change", () => clearFieldError(fieldOf(el)));
  });

  function validate() {
    let firstInvalid = null;
    const errors = [];

    form.querySelectorAll("input[required], select[required]").forEach((el) => {
      if (el.type === "hidden") return;
      const fieldEl = fieldOf(el);
      const value = el.value.trim();
      if (!value) {
        setFieldError(fieldEl, "Required");
        shake(fieldEl);
        errors.push(fieldEl);
        if (!firstInvalid) firstInvalid = el;
        return;
      }
      if (el.type === "number") {
        const num = parseFloat(value);
        const min = el.min !== "" ? parseFloat(el.min) : null;
        const max = el.max !== "" ? parseFloat(el.max) : null;
        if (Number.isNaN(num) || (min !== null && num < min) || (max !== null && num > max)) {
          setFieldError(fieldEl, `Between ${el.min}–${el.max}`);
          shake(fieldEl);
          errors.push(fieldEl);
          if (!firstInvalid) firstInvalid = el;
        }
      }
    });

    if (!stressInput.value) {
      const fieldEl = segGroup.closest(".field");
      setFieldError(fieldEl, "Choose one");
      shake(fieldEl);
      errors.push(fieldEl);
      if (!firstInvalid) firstInvalid = segGroup;
    }

    if (firstInvalid && firstInvalid !== segGroup) {
      firstInvalid.focus();
    }

    return errors.length === 0;
  }

  /* ============================================================
     Result panel state machine
     ============================================================ */
  const stateIdle = document.getElementById("state-idle");
  const stateLoading = document.getElementById("state-loading");
  const stateResult = document.getElementById("state-result");
  const stateError = document.getElementById("state-error");
  const submitBtn = document.getElementById("submit-btn");
  const liveStatus = document.getElementById("live-status");
  const loadingCopy = document.getElementById("loading-copy");

  const loadingMessages = [
    "Running your habits through the model.",
    "Weighing sleep against screen time.",
    "Cross-referencing stress and study load.",
    "Settling on a read.",
  ];

  function showState(el) {
    [stateIdle, stateLoading, stateResult, stateError].forEach((s) => {
      s.hidden = s !== el;
    });
  }

  /* ============================================================
     Heuristic scoring model (client-side, illustrative only)
     ============================================================ */
  function computeScore(data) {
    let score = 5.6;
    const factors = [];

    const stressMap = { Low: 1.3, Medium: 0.1, High: -1.1, "Very High": -2.1 };
    const stressDelta = stressMap[data.stress_level] ?? 0;
    score += stressDelta;
    factors.push({ label: "Stress", delta: stressDelta, span: 2.1 });

    const usage = parseFloat(data.avg_daily_usage_hours);
    const usageDelta = usage > 5 ? -Math.min((usage - 5) * 0.3, 2.4) : Math.min((5 - usage) * 0.1, 0.4);
    score += usageDelta;
    factors.push({ label: "Screen time", delta: usageDelta, span: 2.4 });

    const sleep = parseFloat(data.sleep_hours_per_night);
    let sleepDelta = -Math.abs(sleep - 7.8) * 0.35;
    if (sleep < 6) sleepDelta -= 0.5;
    score += sleepDelta;
    factors.push({ label: "Sleep", delta: sleepDelta, span: 1.8 });

    const activity = parseFloat(data.physical_activity_hours);
    const activityDelta = Math.min(activity * 0.45, 1.6);
    score += activityDelta;
    factors.push({ label: "Activity", delta: activityDelta, span: 1.6 });

    const study = parseFloat(data.study_hours);
    const studyDelta = study > 8 ? -Math.min((study - 8) * 0.18, 1) : 0;
    score += studyDelta;

    const unlocks = parseFloat(data.daily_unlocks);
    let unlockDelta = 0;
    if (unlocks > 150) unlockDelta = -0.6;
    else if (unlocks > 80) unlockDelta = -0.3;
    score += unlockDelta;

    score = Math.max(0.2, Math.min(9.8, score));
    return { score, factors };
  }

  function bandFor(score) {
    if (score >= 7) return { label: "Steady", tone: "calm", context: "Sleep and activity look like they're doing real work here — keep the rhythm you've got." };
    if (score >= 5) return { label: "Mixed signal", tone: "mid", context: "A few habits are pulling in opposite directions. Small shifts in sleep or screen time could tip this." };
    if (score >= 3) return { label: "Strained", tone: "elevated", context: "Stress and screen time seem to be outweighing recovery time lately." };
    return { label: "Under pressure", tone: "elevated", context: "This pattern looks like it's asking for more rest and support than it's getting. If stress feels heavy, it's worth talking to someone you trust." };
  }

  function renderFactors(factors) {
    const container = document.getElementById("score-factors");
    container.innerHTML = "";
    factors.forEach((f, i) => {
      const pct = Math.max(6, Math.min(100, ((f.delta + f.span) / (f.span * 2)) * 100));
      const tone = f.delta > 0.15 ? "var(--accent-calm)" : f.delta < -0.15 ? "var(--accent-elevated)" : "var(--ink-faint)";
      const row = document.createElement("div");
      row.className = "factor-row";
      row.style.animationDelay = `${0.15 + i * 0.08}s`;
      row.innerHTML = `
        <span class="factor-label">${f.label}</span>
        <span class="factor-track"><span class="factor-fill" style="background:${tone}"></span></span>
      `;
      container.appendChild(row);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          row.querySelector(".factor-fill").style.width = pct + "%";
        });
      });
    });
  }

  function animateGauge(score) {
    const gaugeFill = document.getElementById("gauge-fill");
    const needle = document.getElementById("gauge-needle").querySelector("line");
    const circumference = gaugeFill.getTotalLength();
    const pct = score / 10;
    const offset = circumference * (1 - pct);
    // reset then animate
    gaugeFill.style.transition = "none";
    gaugeFill.style.strokeDashoffset = circumference;
    needle.style.transition = "none";
    needle.style.transform = "rotate(-90deg)";
    void gaugeFill.offsetWidth;
    gaugeFill.style.transition = "";
    needle.style.transition = "";
    requestAnimationFrame(() => {
      gaugeFill.style.strokeDashoffset = offset;
      const angle = -90 + pct * 180;
      needle.style.transform = `rotate(${angle}deg)`;
    });
  }

  function countUp(el, target, duration) {
    if (reduceMotion) {
      el.textContent = target.toFixed(1);
      return;
    }
    const start = performance.now();
    function step(now) {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      el.textContent = (target * eased).toFixed(1);
      if (progress < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  function drawTicks(groupEl) {
    if (groupEl.childElementCount) return;
    for (let i = 0; i <= 10; i++) {
      const angle = Math.PI - (i / 10) * Math.PI;
      const rOuter = 100, rInner = 90;
      const cx = 120, cy = 140;
      const x1 = cx + Math.cos(angle) * rOuter;
      const y1 = cy - Math.sin(angle) * rOuter;
      const x2 = cx + Math.cos(angle) * rInner;
      const y2 = cy - Math.sin(angle) * rInner;
      const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
      line.setAttribute("x1", x1.toFixed(1));
      line.setAttribute("y1", y1.toFixed(1));
      line.setAttribute("x2", x2.toFixed(1));
      line.setAttribute("y2", y2.toFixed(1));
      groupEl.appendChild(line);
    }
  }
  drawTicks(document.getElementById("gauge-ticks-idle"));
  drawTicks(document.getElementById("gauge-ticks-result"));

  (function initGaugeDash() {
    const gaugeFill = document.getElementById("gauge-fill");
    const len = gaugeFill.getTotalLength();
    gaugeFill.style.strokeDasharray = len;
    gaugeFill.style.strokeDashoffset = len;
  })();

  /* ============================================================
     Submit flow
     ============================================================ */
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!validate()) return;

    const formData = new FormData(form);
    const data = Object.fromEntries(formData.entries());

    submitBtn.classList.add("is-loading");
    submitBtn.disabled = true;
    traceMode = "thinking";
    liveStatus.textContent = "reading…";
    showState(stateLoading);

    let msgIndex = 0;
    loadingCopy.textContent = loadingMessages[0];
    const msgInterval = setInterval(() => {
      msgIndex = (msgIndex + 1) % loadingMessages.length;
      loadingCopy.textContent = loadingMessages[msgIndex];
    }, 550);

    setTimeout(() => {
      clearInterval(msgInterval);
      let result;
      try {
        result = computeScore(data);
      } catch (err) {
        submitBtn.classList.remove("is-loading");
        submitBtn.disabled = false;
        traceMode = "idle";
        liveStatus.textContent = "reading ambient signal";
        document.getElementById("error-copy").textContent = "Something in your answers didn't compute. Check the highlighted fields and try again.";
        showState(stateError);
        return;
      }

      const { score, factors } = result;
      const band = bandFor(score);

      resultAmplitude = 6 + (score / 10) * 22;
      traceMode = "result";
      liveStatus.textContent = `signal read · ${score.toFixed(1)}/10`;

      document.getElementById("score-band").textContent = band.label;
      document.getElementById("score-band").className = "score-band tone-" + band.tone;
      document.getElementById("score-context").textContent = band.context;

      submitBtn.classList.remove("is-loading");
      submitBtn.disabled = false;

      showState(stateResult);
      countUp(document.getElementById("score-number"), score, 900);
      animateGauge(score);
      renderFactors(factors);
    }, 1900);
  });

  /* ============================================================
     Reset
     ============================================================ */
  function resetAll() {
    form.reset();
    segButtons.forEach((b) => b.classList.remove("active"));
    stressInput.value = "";
    segPill.style.width = "";
    segPill.style.transform = "translateX(0)";
    segPill.removeAttribute("data-level");
    form.querySelectorAll(".field").forEach(clearFieldError);
    traceMode = "idle";
    liveStatus.textContent = "reading ambient signal";
    showState(stateIdle);
  }

  document.getElementById("reset-btn").addEventListener("click", resetAll);
  document.getElementById("error-retry-btn").addEventListener("click", () => showState(stateIdle));

})();