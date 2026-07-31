(() => {
  "use strict";

  const API_BASE = "https://mental-health-score-l954.onrender.com";

  const form = document.getElementById("predict-form");
  const submitBtn = document.getElementById("submit-btn");
  const resetBtn = document.getElementById("reset-btn");
  const errorRetryBtn = document.getElementById("error-retry-btn");

  const stateIdle = document.getElementById("state-idle");
  const stateLoading = document.getElementById("state-loading");
  const stateResult = document.getElementById("state-result");
  const stateError = document.getElementById("state-error");

  const scoreNumberEl = document.getElementById("score-number");
  const scoreBandEl = document.getElementById("score-band");
  const scoreContextEl = document.getElementById("score-context");
  const gaugeFill = document.getElementById("gauge-fill");
  const errorLabelEl = document.getElementById("error-label");
  const errorCopyEl = document.getElementById("error-copy");

  const GAUGE_ARC_LENGTH = 314; // approx pi * r(100)

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---------------------------------------------------------
  // Draw tick marks on both gauges (0..10, every 2 units)
  // ---------------------------------------------------------
  function drawTicks() {
    document.querySelectorAll(".gauge-ticks").forEach((g) => {
      g.innerHTML = "";
      const cx = 120, cy = 140, rOuter = 100, rInner = 90;
      for (let i = 0; i <= 10; i += 2) {
        const angle = Math.PI - (i / 10) * Math.PI; // 180deg -> 0deg
        const x1 = cx + rOuter * Math.cos(angle);
        const y1 = cy - rOuter * Math.sin(angle);
        const x2 = cx + rInner * Math.cos(angle);
        const y2 = cy - rInner * Math.sin(angle);
        const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
        line.setAttribute("x1", x1.toFixed(1));
        line.setAttribute("y1", y1.toFixed(1));
        line.setAttribute("x2", x2.toFixed(1));
        line.setAttribute("y2", y2.toFixed(1));
        g.appendChild(line);
      }
    });
  }
  drawTicks();

  // ===========================================================
  // === PURELY VISUAL: ambient header signal trace ===
  // Reflects idle / thinking / result — decorative only,
  // never reads or writes form data or the API response.
  // ===========================================================
  (function ambientTrace() {
    const tracePath = document.getElementById("trace-path");
    const traceDot = document.getElementById("trace-dot");
    if (!tracePath || !traceDot) return;
    const W = 1000, MID = 45;
    let t = 0;

    window.__traceMode = "idle";

    function buildWave(phase, amp, freq, jitter) {
      const steps = 100;
      const points = [];
      for (let i = 0; i <= steps; i++) {
        const x = (W / steps) * i;
        let y = MID + Math.sin((i / steps) * Math.PI * 2 * freq + phase) * amp;
        if (jitter) y += Math.sin((i / steps) * Math.PI * 2 * freq * 3.3 + phase * 1.7) * (amp * 0.18);
        points.push(`${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`);
      }
      return points.join(" ");
    }

    function buildPulseTrace(phase) {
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

    function frame() {
      t += 1;
      const mode = window.__traceMode;
      const amp = window.__traceAmplitude || 14;
      let d, dotX;
      if (mode === "idle") {
        d = buildWave(t * 0.02, 8, 2.2, true);
        dotX = (Math.sin(t * 0.008) * 0.5 + 0.5) * W;
      } else if (mode === "thinking") {
        d = buildPulseTrace(Math.floor(t * 0.9));
        dotX = (t * 6) % W;
      } else {
        d = buildWave(t * 0.015, amp, 1.4, false);
        dotX = (Math.sin(t * 0.01) * 0.5 + 0.5) * W;
      }
      tracePath.setAttribute("d", d);
      traceDot.setAttribute("cx", dotX.toFixed(1));
      requestAnimationFrame(frame);
    }

    if (!reduceMotion) {
      requestAnimationFrame(frame);
    } else {
      tracePath.setAttribute("d", buildWave(0, 6, 2, false));
    }
  })();

  // ---------------------------------------------------------
  // Segmented control (stress_level) wiring
  // ---------------------------------------------------------
  const segGroup = document.getElementById("stress_level_group");
  const stressHiddenInput = document.getElementById("stress_level");
  const segPill = document.getElementById("seg-pill");

  function positionPill(btn, animate) {
    if (!btn || !segPill) return;
    const groupRect = segGroup.getBoundingClientRect();
    const btnRect = btn.getBoundingClientRect();
    if (!animate) segPill.style.transition = "none";
    segPill.style.width = btnRect.width - 2 + "px";
    segPill.style.height = btnRect.height - 2 + "px";
    segPill.style.transform = `translate(${btnRect.left - groupRect.left - 4}px, ${btnRect.top - groupRect.top - 4}px)`;
    segPill.setAttribute("data-level", btn.dataset.value);
    if (!animate) {
      void segPill.offsetWidth;
      segPill.style.transition = "";
    }
  }

  segGroup.querySelectorAll(".seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      segGroup.querySelectorAll(".seg-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      stressHiddenInput.value = btn.dataset.value;
      clearFieldError(stressHiddenInput);
      positionPill(btn, true);
    });
  });

  window.addEventListener("resize", () => {
    const active = segGroup.querySelector(".seg-btn.active");
    if (active) positionPill(active, false);
  });

  // ---------------------------------------------------------
  // Field-level error helpers
  // ---------------------------------------------------------
  function fieldWrapper(input) {
    return input.closest(".field");
  }

  function shakeField(wrap) {
    if (!wrap || reduceMotion) return;
    wrap.classList.remove("shake");
    void wrap.offsetWidth;
    wrap.classList.add("shake");
  }

  function setFieldError(input, message) {
    const wrap = fieldWrapper(input);
    if (!wrap) return;
    wrap.classList.add("field-error");
    const msgEl = wrap.querySelector(".error-msg");
    if (msgEl) msgEl.textContent = message;
    shakeField(wrap);
  }

  function clearFieldError(input) {
    const wrap = fieldWrapper(input);
    if (!wrap) return;
    wrap.classList.remove("field-error");
    const msgEl = wrap.querySelector(".error-msg");
    if (msgEl) msgEl.textContent = "";
  }

  function clearAllErrors() {
    form.querySelectorAll(".field").forEach((f) => f.classList.remove("field-error"));
    form.querySelectorAll(".error-msg").forEach((m) => (m.textContent = ""));
  }

  // ---------------------------------------------------------
  // Client-side validation mirroring the StudentData model
  // ---------------------------------------------------------
  function validate(payload) {
    const errors = [];

    const numericChecks = [
      ["age", 10, 100],
      ["avg_daily_usage_hours", 0, 24],
      ["daily_unlocks", 0, Infinity],
      ["study_hours", 0, 24],
      ["physical_activity_hours", 0, 24],
      ["sleep_hours_per_night", 0, 24],
    ];

    numericChecks.forEach(([key, min, max]) => {
      const input = document.getElementById(key);
      const val = payload[key];
      if (val === "" || val === null || Number.isNaN(val)) {
        errors.push([input, "This field is required."]);
      } else if (val < min || val > max) {
        errors.push([input, `Must be between ${min} and ${max === Infinity ? "0+" : max}.`]);
      }
    });

    ["gender", "country", "academic_level", "most_used_platform", "purpose_of_use"].forEach((key) => {
      const input = document.getElementById(key);
      if (!payload[key] || String(payload[key]).trim() === "") {
        errors.push([input, "This field is required."]);
      }
    });

    if (!payload.stress_level) {
      errors.push([stressHiddenInput, "Pick a stress level."]);
    }

    return errors;
  }

  // ---------------------------------------------------------
  // Gather form data into the exact StudentData shape
  // ---------------------------------------------------------
  function collectPayload() {
    const fd = new FormData(form);
    return {
      age: fd.get("age") === "" ? NaN : parseInt(fd.get("age"), 10),
      gender: fd.get("gender") || "",
      country: (fd.get("country") || "").trim(),
      academic_level: fd.get("academic_level") || "",
      most_used_platform: fd.get("most_used_platform") || "",
      purpose_of_use: fd.get("purpose_of_use") || "",
      avg_daily_usage_hours: fd.get("avg_daily_usage_hours") === "" ? NaN : parseFloat(fd.get("avg_daily_usage_hours")),
      daily_unlocks: fd.get("daily_unlocks") === "" ? NaN : parseInt(fd.get("daily_unlocks"), 10),
      study_hours: fd.get("study_hours") === "" ? NaN : parseFloat(fd.get("study_hours")),
      physical_activity_hours: fd.get("physical_activity_hours") === "" ? NaN : parseFloat(fd.get("physical_activity_hours")),
      sleep_hours_per_night: fd.get("sleep_hours_per_night") === "" ? NaN : parseFloat(fd.get("sleep_hours_per_night")),
      stress_level: fd.get("stress_level") || "",
    };
  }

  // ---------------------------------------------------------
  // UI state switching
  // ---------------------------------------------------------
  function showState(name) {
    [stateIdle, stateLoading, stateResult, stateError].forEach((el) => (el.hidden = true));
    ({ idle: stateIdle, loading: stateLoading, result: stateResult, error: stateError }[name]).hidden = false;

    // visual-only: sync the ambient trace + status line to the state
    const liveStatus = document.getElementById("live-status");
    if (name === "loading") {
      window.__traceMode = "thinking";
      if (liveStatus) liveStatus.textContent = "reading…";
    } else if (name === "result") {
      if (liveStatus) liveStatus.textContent = "signal read";
    } else if (name === "idle") {
      window.__traceMode = "idle";
      if (liveStatus) liveStatus.textContent = "reading ambient signal";
    } else if (name === "error") {
      window.__traceMode = "idle";
      if (liveStatus) liveStatus.textContent = "reading ambient signal";
    }
  }

  function setSubmitting(isSubmitting) {
    submitBtn.disabled = isSubmitting;
    submitBtn.classList.toggle("loading", isSubmitting);
  }

  // visual-only: rotating status lines under the loading spinner
  let loadingMsgInterval = null;
  function startLoadingMessages() {
    const loadingCopy = document.getElementById("loading-copy");
    if (!loadingCopy) return;
    const messages = [
      "Running your habits through the model.",
      "Sending your responses to the API.",
      "Waiting on a prediction.",
    ];
    let i = 0;
    loadingCopy.textContent = messages[0];
    loadingMsgInterval = setInterval(() => {
      i = (i + 1) % messages.length;
      loadingCopy.textContent = messages[i];
    }, 1400);
  }
  function stopLoadingMessages() {
    if (loadingMsgInterval) clearInterval(loadingMsgInterval);
    loadingMsgInterval = null;
  }

  function bandFor(score) {
    if (score < 4) {
      return {
        label: "Signal: strained",
        context: "Your responses suggest elevated strain right now. Small shifts in sleep or screen time can go a long way.",
      };
    }
    if (score < 7) {
      return {
        label: "Signal: balanced",
        context: "Your rhythm looks fairly steady, with some room to recover and reset.",
      };
    }
    return {
      label: "Signal: strong",
      context: "Your habits point to a well-supported, resilient baseline. Keep it up.",
    };
  }

  // visual-only: animate the displayed number up to the final value;
  // the final text is always set to the exact same score.toFixed(2)
  // the un-animated version would have used.
  function animateScoreNumber(target) {
    if (reduceMotion) {
      scoreNumberEl.textContent = target.toFixed(2);
      return;
    }
    const start = performance.now();
    const duration = 900;
    function step(now) {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      scoreNumberEl.textContent = (target * eased).toFixed(2);
      if (progress < 1) requestAnimationFrame(step);
      else scoreNumberEl.textContent = target.toFixed(2);
    }
    requestAnimationFrame(step);
  }

  // visual-only: sweep the needle to match the arc fill, purely decorative
  function animateNeedle(clamped) {
    const needleGroup = document.getElementById("gauge-needle");
    if (!needleGroup) return;
    const line = needleGroup.querySelector("line");
    if (!line) return;
    const pct = clamped / 10;
    const angle = -90 + pct * 180;
    requestAnimationFrame(() => {
      line.style.transform = `rotate(${angle}deg)`;
    });
  }

  function renderResult(score) {
    const clamped = Math.max(0, Math.min(10, score));
    const { label, context } = bandFor(clamped);

    animateScoreNumber(score);
    scoreBandEl.textContent = label;
    // visual-only: color the band pill using the same thresholds bandFor() already applies
    scoreBandEl.className =
      "score-band " + (clamped < 4 ? "tone-elevated" : clamped < 7 ? "tone-mid" : "tone-calm");
    scoreContextEl.textContent = context;

    // reset then animate the arc fill on next frame
    gaugeFill.style.transition = "none";
    gaugeFill.style.strokeDashoffset = String(GAUGE_ARC_LENGTH);
    requestAnimationFrame(() => {
      gaugeFill.style.transition = "";
      const offset = GAUGE_ARC_LENGTH * (1 - clamped / 10);
      gaugeFill.style.strokeDashoffset = String(offset);
    });
    animateNeedle(clamped);
    window.__traceAmplitude = 6 + (clamped / 10) * 22;

    showState("result");
  }

  function renderError(label, copy) {
    errorLabelEl.textContent = label;
    errorCopyEl.textContent = copy;
    showState("error");
  }

  // ---------------------------------------------------------
  // Parse FastAPI / Pydantic 422 error responses into
  // field-level messages where possible
  // ---------------------------------------------------------
  function applyServerValidationErrors(detail) {
    if (!Array.isArray(detail)) return false;
    let matched = false;
    detail.forEach((err) => {
      const field = Array.isArray(err.loc) ? err.loc[err.loc.length - 1] : null;
      const input = field ? document.getElementById(field) : null;
      const target = field === "stress_level" ? stressHiddenInput : input;
      if (target) {
        setFieldError(target, err.msg || "Invalid value.");
        matched = true;
      }
    });
    return matched;
  }

  // ---------------------------------------------------------
  // Submit handler
  // ---------------------------------------------------------
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    clearAllErrors();

    const payload = collectPayload();
    const clientErrors = validate(payload);

    if (clientErrors.length > 0) {
      clientErrors.forEach(([input, msg]) => input && setFieldError(input, msg));
      clientErrors[0][0]?.focus?.();
      return;
    }

    setSubmitting(true);
    showState("loading");
    startLoadingMessages();

    try {
      const res = await fetch(`${API_BASE}/predict`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (res.status === 422) {
        const body = await res.json().catch(() => null);
        const matched = body && applyServerValidationErrors(body.detail);
        renderError(
          "Check your inputs",
          matched
            ? "The API rejected a few fields — details are marked on the form."
            : "The API rejected this submission. Please review your inputs and try again."
        );
        return;
      }

      if (!res.ok) {
        let detailMsg = `The API responded with status ${res.status}.`;
        const body = await res.json().catch(() => null);
        if (body && typeof body.detail === "string") detailMsg = body.detail;
        renderError("Prediction failed", detailMsg);
        return;
      }

      const data = await res.json();
      if (typeof data.predicted_mental_health_score !== "number") {
        renderError("Unexpected response", "The API responded, but the score was missing or malformed.");
        return;
      }

      renderResult(data.predicted_mental_health_score);
    } catch (err) {
      renderError(
        "Can't reach the server",
        `Couldn't connect to ${API_BASE}. Make sure the backend is running (uvicorn main:app --port 2200 --reload) and reachable from this page.`
      );
    } finally {
      setSubmitting(false);
      stopLoadingMessages();
    }
  });

  // live-clear errors as the user edits
  form.querySelectorAll("input, select").forEach((el) => {
    el.addEventListener("input", () => clearFieldError(el));
    el.addEventListener("change", () => clearFieldError(el));
  });

  resetBtn.addEventListener("click", () => {
    form.reset();
    segGroup.querySelectorAll(".seg-btn").forEach((b) => b.classList.remove("active"));
    stressHiddenInput.value = "";
    if (segPill) {
      segPill.style.width = "";
      segPill.style.height = "";
      segPill.style.transform = "translate(0, 0)";
      segPill.removeAttribute("data-level");
    }
    clearAllErrors();
    showState("idle");
  });

  errorRetryBtn.addEventListener("click", () => {
    showState("idle");
  });
})();