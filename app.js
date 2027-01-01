(function () {
  const cfg = window.SITE_CONFIG;
  if (!cfg) return;

  // 1. Aplică valorile din config.js în pagină
  const priceText = `${cfg.priceLei} ${cfg.currency}`;
  const oldPriceText = `${cfg.oldPriceLei} ${cfg.currency}`;

  document.title = `${cfg.brandName} — ${cfg.tagline}`;
  document.querySelectorAll("[data-brand-name]").forEach((el) => (el.textContent = cfg.brandName));

  const heroBgImg = document.getElementById("hero-bg-img");
  if (heroBgImg && cfg.heroImage) {
    heroBgImg.src = cfg.heroImage;
    heroBgImg.hidden = false;
  }
  document.querySelectorAll("[data-price]").forEach((el) => (el.textContent = priceText));
  document.querySelectorAll("[data-old-price]").forEach((el) => (el.textContent = oldPriceText));
  document.querySelectorAll("[data-delivery]").forEach((el) => (el.textContent = cfg.deliveryWindow));
  document.querySelectorAll("[data-company-name]").forEach((el) => (el.textContent = cfg.companyName));

  const savings = Math.max(0, (cfg.oldPriceLei || 0) - (cfg.priceLei || 0));
  if (savings > 0) {
    const pct = Math.round((savings / cfg.oldPriceLei) * 100);
    document
      .querySelectorAll("[data-savings]")
      .forEach((el) => (el.textContent = `Ofertă de Revelion · Economisești ${savings} ${cfg.currency} (-${pct}%)`));
  }

  // Cronometru 4 ore (salvat în localStorage ca să nu se reseteze la refresh)
  const countdownEls = document.querySelectorAll("[data-countdown]");
  if (countdownEls.length) {
    const durationMs = (cfg.offerCountdownHours || 4) * 60 * 60 * 1000;
    const storageKey = "cantecul_tau_offer_ends_at";
    let endsAt = Number(localStorage.getItem(storageKey) || 0);
    if (!endsAt || endsAt <= Date.now() || endsAt - Date.now() > durationMs) {
      endsAt = Date.now() + durationMs;
      try {
        localStorage.setItem(storageKey, String(endsAt));
      } catch {
        // Ignoră
      }
    }

    const renderCountdown = () => {
      let diff = Math.max(0, Math.floor((endsAt - Date.now()) / 1000));
      if (diff === 0) {
        endsAt = Date.now() + durationMs;
        try {
          localStorage.setItem(storageKey, String(endsAt));
        } catch {
          // Ignoră
        }
        diff = Math.floor(durationMs / 1000);
      }
      const h = String(Math.floor(diff / 3600)).padStart(2, "0");
      const m = String(Math.floor((diff % 3600) / 60)).padStart(2, "0");
      const s = String(diff % 60).padStart(2, "0");
      const formatted = `${h}:${m}:${s}`;
      countdownEls.forEach((el) => (el.textContent = formatted));
    };

    renderCountdown();
    setInterval(renderCountdown, 1000);
  }

  const footerEmail = document.getElementById("footer-email");
  if (footerEmail) {
    footerEmail.textContent = cfg.contactEmail;
    footerEmail.href = `mailto:${cfg.contactEmail}`;
  }

  const faqEmail = document.getElementById("faq-email-link");
  if (faqEmail) {
    faqEmail.textContent = cfg.contactEmail;
    faqEmail.href = `mailto:${cfg.contactEmail}`;
  }
  document.querySelectorAll("[data-contact-email]").forEach((el) => (el.textContent = cfg.contactEmail));

  const waUrl = cfg.whatsappNumber
    ? `https://wa.me/${cfg.whatsappNumber}?text=${encodeURIComponent(
        `Salut! Am o întrebare despre o melodie personalizată pe ${cfg.brandName}.`
      )}`
    : "#comanda";

  const footerWa = document.getElementById("footer-wa-link");
  if (footerWa) footerWa.href = waUrl;
  const faqWa = document.getElementById("faq-wa-link");
  if (faqWa) faqWa.href = waUrl;

  const banner = document.getElementById("seasonal-banner");
  const bannerText = document.getElementById("seasonal-banner-text");
  if (banner && bannerText) {
    if (!cfg.showSeasonalBanner) {
      banner.hidden = true;
    } else {
      bannerText.textContent = cfg.seasonalBannerText;
    }
  }

  // 2. Player audio + fallback demo Web Audio (cât timp nu sunt încărcate MP3-uri reale)
  const samples = cfg.samples || [];
  let activeSampleIdx = 0;
  let isPlaying = false;
  let audioEl = new Audio();
  let synthTimer = null;
  let synthStep = 0;
  let audioCtx = null;

  const heroPlayerCard = document.getElementById("hero-player-card");
  const playBtn = document.getElementById("main-play-btn");
  const prevTrackBtn = document.getElementById("btn-prev-track");
  const nextTrackBtn = document.getElementById("btn-next-track");
  const volumeSlider = document.getElementById("volume-slider");
  const waveformEl = document.getElementById("waveform");
  const heroVinylImg = document.getElementById("hero-vinyl-img");
  const currentTimeEl = document.getElementById("player-current");
  const durationEl = document.getElementById("player-duration");
  let currentVolume = 0.85;

  // 42 bare fine de waveform (exact ca într-un player studio)
  const barHeights = [
    26, 42, 68, 52, 88, 60, 38, 76, 94, 58, 44, 82, 64, 34,
    72, 96, 62, 48, 86, 70, 40, 78, 92, 54, 46, 84, 66, 36,
    74, 90, 56, 42, 80, 62, 34, 68, 84, 50, 38, 60, 44, 28,
  ];
  if (waveformEl) {
    waveformEl.innerHTML = barHeights
      .map((h) => `<span class="waveform__bar" style="height:${h}%"></span>`)
      .join("");
  }

  let playbackToken = 0;
  let isScrubbing = false;
  let currentRatio = 0;

  volumeSlider?.addEventListener("input", () => {
    currentVolume = Number(volumeSlider.value);
    audioEl.volume = currentVolume;
  });

  prevTrackBtn?.addEventListener("click", () => {
    if (!samples.length) return;
    const prev = (activeSampleIdx - 1 + samples.length) % samples.length;
    renderActiveSample(prev, true);
  });

  nextTrackBtn?.addEventListener("click", () => {
    if (!samples.length) return;
    const next = (activeSampleIdx + 1) % samples.length;
    renderActiveSample(next, true);
  });

  function formatSec(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${r < 10 ? "0" : ""}${r}`;
  }

  function syncRowPlayingUI(progressRatio = 0) {
    document.querySelectorAll(".story-card").forEach((card) => {
      const idx = Number(card.dataset.idx);
      const playingThis = isPlaying && idx === activeSampleIdx;
      card.classList.toggle("is-playing", playingThis);
      card.setAttribute("aria-pressed", playingThis ? "true" : "false");
      const bar = card.querySelector(".story-card__progress");
      if (bar) bar.style.width = playingThis ? `${Math.round(progressRatio * 100)}%` : "0%";
    });
  }

  function stopPlayback() {
    playbackToken += 1;
    isPlaying = false;
    audioEl.pause();
    if (synthTimer) {
      clearInterval(synthTimer);
      synthTimer = null;
    }
    heroPlayerCard?.classList.remove("is-playing");
    playBtn?.setAttribute("aria-pressed", "false");
    syncRowPlayingUI(0);
  }

  function playSynthNote(freq) {
    try {
      if (!audioCtx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        audioCtx = new Ctx();
      }
      if (audioCtx.state === "suspended") audioCtx.resume();
      const now = audioCtx.currentTime;

      const osc1 = audioCtx.createOscillator();
      const osc2 = audioCtx.createOscillator();
      const gain = audioCtx.createGain();

      osc1.type = "triangle";
      osc2.type = "sine";
      osc1.frequency.setValueAtTime(freq, now);
      osc2.frequency.setValueAtTime(freq * 0.5, now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(Math.max(0.002, 0.26 * currentVolume), now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);

      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(audioCtx.destination);

      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + 0.6);
      osc2.stop(now + 0.6);
    } catch {
      // Ignoră dacă browserul blochează audio
    }
  }

  function updateWaveformProgress(ratio) {
    currentRatio = Math.min(1, Math.max(0, ratio));
    const bars = waveformEl?.querySelectorAll(".waveform__bar") || [];
    const activeCount = Math.round(currentRatio * bars.length);
    bars.forEach((b, i) => b.classList.toggle("is-played", i < activeCount));
    syncRowPlayingUI(currentRatio);
  }

  function seekToRatio(ratio) {
    const sample = samples[activeSampleIdx];
    if (!sample) return;
    const clamped = Math.min(1, Math.max(0, ratio));
    updateWaveformProgress(clamped);

    if (sample.audioSrc) {
      const startAt = Number(sample.startAtSec || 0);
      const isLoadedForSample = audioEl.dataset.sampleId === sample.id && audioEl.duration && !Number.isNaN(audioEl.duration);
      if (isLoadedForSample) {
        const effDuration = Math.max(1, audioEl.duration - startAt);
        const target = startAt + clamped * effDuration;
        try {
          audioEl.currentTime = target;
        } catch {
          // Ignoră
        }
        if (currentTimeEl) currentTimeEl.textContent = formatSec(target - startAt);
      } else {
        // Încarcă audio și sare la poziția aleasă
        const token = playbackToken;
        audioEl.src = sample.audioSrc;
        audioEl.dataset.sampleId = sample.id;
        audioEl.addEventListener(
          "loadedmetadata",
          () => {
            if (token !== playbackToken) return;
            const effDuration = Math.max(1, audioEl.duration - startAt);
            const target = startAt + clamped * effDuration;
            try {
              audioEl.currentTime = target;
            } catch {
              // Ignoră
            }
            if (currentTimeEl) currentTimeEl.textContent = formatSec(target - startAt);
            if (durationEl) durationEl.textContent = formatSec(effDuration);
          },
          { once: true }
        );
        audioEl.load();
      }
    } else {
      synthStep = Math.floor(clamped * 16);
      if (currentTimeEl) currentTimeEl.textContent = formatSec(synthStep);
    }
  }

  function getWaveformRatioFromEvent(e) {
    if (!waveformEl) return 0;
    const rect = waveformEl.getBoundingClientRect();
    if (!rect.width) return 0;
    return Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
  }

  if (waveformEl) {
    waveformEl.addEventListener("pointerdown", (e) => {
      isScrubbing = true;
      waveformEl.setPointerCapture?.(e.pointerId);
      seekToRatio(getWaveformRatioFromEvent(e));
    });

    waveformEl.addEventListener("pointermove", (e) => {
      if (!isScrubbing) return;
      seekToRatio(getWaveformRatioFromEvent(e));
    });

    const endScrub = (e) => {
      if (!isScrubbing) return;
      isScrubbing = false;
      try {
        waveformEl.releasePointerCapture?.(e.pointerId);
      } catch {
        // Ignoră
      }
    };

    waveformEl.addEventListener("pointerup", endScrub);
    waveformEl.addEventListener("pointercancel", endScrub);
  }

  function startPlayback(fromStart = false) {
    const sample = samples[activeSampleIdx];
    if (!sample) return;

    stopPlayback();
    const myToken = playbackToken;
    isPlaying = true;
    heroPlayerCard?.classList.add("is-playing");
    playBtn?.setAttribute("aria-pressed", "true");

    if (sample.audioSrc) {
      const startAt = Number(sample.startAtSec || 0);
      const isSameSrc = audioEl.dataset.sampleId === sample.id;

      if (!isSameSrc) {
        audioEl.src = sample.audioSrc;
        audioEl.dataset.sampleId = sample.id;
      }
      audioEl.volume = currentVolume;

      const seekAndPlay = () => {
        if (myToken !== playbackToken) return;
        const effDuration = Math.max(1, (audioEl.duration || 1) - startAt);
        if (fromStart || !isSameSrc || audioEl.currentTime < startAt || audioEl.ended) {
          const target = fromStart ? startAt : startAt + currentRatio * effDuration;
          try {
            audioEl.currentTime = target;
          } catch {
            // Ignoră
          }
        }
        audioEl.play().catch(() => {
          if (myToken === playbackToken) stopPlayback();
        });
      };

      if (audioEl.readyState >= 1 && isSameSrc) {
        seekAndPlay();
      } else {
        audioEl.addEventListener("loadedmetadata", seekAndPlay, { once: true });
        audioEl.load();
      }
    } else {
      // Demo instrumental integrat până când pui fișierele tale MP3
      if (fromStart || synthStep >= 16) synthStep = 0;
      const notes = sample.synthNotes || [261.63, 329.63, 392.0, 523.25];
      playSynthNote(notes[synthStep % notes.length]);
      updateWaveformProgress(Math.max(0.04, synthStep / 16));
      synthTimer = setInterval(() => {
        if (myToken !== playbackToken) {
          clearInterval(synthTimer);
          synthTimer = null;
          return;
        }
        synthStep += 1;
        if (synthStep >= 16) {
          stopPlayback();
          synthStep = 0;
          updateWaveformProgress(0);
          if (currentTimeEl) currentTimeEl.textContent = "0:00";
          return;
        }
        playSynthNote(notes[synthStep % notes.length]);
        updateWaveformProgress(synthStep / 16);
        if (currentTimeEl) currentTimeEl.textContent = formatSec(synthStep);
      }, 650);
    }
  }

  audioEl.addEventListener("timeupdate", () => {
    if (isScrubbing || !isPlaying || !audioEl.duration) return;
    const sample = samples[activeSampleIdx] || {};
    if (!sample.audioSrc || audioEl.dataset.sampleId !== sample.id) return;
    const startAt = Number(sample.startAtSec || 0);
    const effCurrent = Math.max(0, audioEl.currentTime - startAt);
    const effDuration = Math.max(1, audioEl.duration - startAt);
    if (currentTimeEl) currentTimeEl.textContent = formatSec(effCurrent);
    if (durationEl) durationEl.textContent = formatSec(effDuration);
    updateWaveformProgress(effCurrent / effDuration);
  });

  audioEl.addEventListener("ended", () => {
    stopPlayback();
    updateWaveformProgress(0);
    if (currentTimeEl) currentTimeEl.textContent = "0:00";
  });

  playBtn?.addEventListener("click", () => {
    if (isPlaying) {
      stopPlayback();
    } else {
      startPlayback(false);
    }
  });

  function renderActiveSample(idx, autoPlay = false) {
    activeSampleIdx = idx;
    const sample = samples[idx];
    if (!sample) return;

    stopPlayback();
    synthStep = 0;
    updateWaveformProgress(0);
    if (currentTimeEl) currentTimeEl.textContent = "0:00";

    const occEl = document.getElementById("hero-player-occasion");
    const titEl = document.getElementById("hero-player-title");
    const recEl = document.getElementById("hero-player-recipient");

    if (occEl) occEl.textContent = sample.tab;
    if (titEl) titEl.textContent = sample.title;
    if (recEl) recEl.textContent = `${sample.recipient} · ${sample.genre}`;
    if (durationEl) durationEl.textContent = sample.duration;
    playBtn?.setAttribute("aria-label", `Redă ${sample.title}`);
    const thumb = sample.thumbSrc || sample.imageSrc;
    if (heroVinylImg && thumb) {
      heroVinylImg.src = thumb;
      heroVinylImg.alt = sample.title;
    }

    document.querySelectorAll(".story-card").forEach((el) => {
      el.classList.toggle("is-active", Number(el.dataset.idx) === idx);
    });

    if (autoPlay) startPlayback(true);
  }

  // Randare carduri tip carte poștală (Poză + Play + Dedicație scrisă de mână)
  const stripContainer = document.getElementById("sample-strip");

  if (stripContainer && samples.length) {
    stripContainer.innerHTML = samples
      .map((s, i) => ({ s, i }))
      .filter(({ s }) => !s.featuredOnly)
      .map(
        ({ s, i }) => `
        <button type="button" class="story-card" data-idx="${i}">
          <span class="story-card__media" style="background: ${s.fallbackGradient || "#3c2320"}">
            ${
              s.imageSrc
                ? `<img class="story-card__img" src="${s.imageSrc}" alt="${s.title}" onerror="this.remove()" />`
                : ""
            }
            <span class="story-card__scrim" aria-hidden="true"></span>
            <span class="story-card__overlay">
              <span class="story-card__play" aria-hidden="true">
                <svg class="row-icon-play" width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                  <polygon points="7 4 20 12 7 20 7 4"/>
                </svg>
                <svg class="row-icon-pause" width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                  <rect x="6" y="4" width="4" height="16" rx="1"/>
                  <rect x="14" y="4" width="4" height="16" rx="1"/>
                </svg>
              </span>
              <span class="story-card__meta">
                <span class="story-card__title">${s.title}</span>
                <span class="story-card__sub">${s.tab} · ${s.duration}</span>
              </span>
            </span>
            <span class="story-card__progress" aria-hidden="true"></span>
          </span>
          <span class="story-card__note">
            <span class="story-card__handwriting">${s.handwrittenNote || s.recipient}</span>
            <svg class="story-card__heart" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
              <path d="M12 20.5s-6.8-4.3-8.6-8.9C2 7.9 4.8 4.5 8.1 4.5c1.9 0 3.1 1 3.9 2.1.8-1.1 2-2.1 3.9-2.1 3.3 0 6.1 3.4 4.7 7.1-1.8 4.6-8.6 8.9-8.6 8.9z" stroke-linejoin="round"/>
            </svg>
          </span>
        </button>`
      )
      .join("");

    stripContainer.addEventListener("click", (e) => {
      const card = e.target.closest(".story-card");
      if (!card) return;
      const idx = Number(card.dataset.idx);
      if (idx === activeSampleIdx && isPlaying) {
        stopPlayback();
      } else {
        renderActiveSample(idx, true);
      }
    });

    renderActiveSample(0, false);
  }

  // 3. Formular interactiv în 4 pași + Stripe Payment Link + WhatsApp
  const form = document.getElementById("song-order-form");
  const checkoutPanel = document.getElementById("checkout-panel");
  const errorBox = document.getElementById("form-error");
  const btnPrev = document.getElementById("btn-prev");
  const btnNext = document.getElementById("btn-next");
  const btnSubmit = document.getElementById("btn-submit");
  const stepIndicator = document.getElementById("step-indicator");
  const progressFill = document.getElementById("step-progress-fill");

  const orderState = {
    recipientRelation: "Partener / Parteneră",
    recipientName: "",
    occasion: "Aniversare",
    genre: "Pop",
    mood: "Emoționantă",
    voice: "Voce feminină",
    memories: "",
    message: "",
    phone: "",
    email: "",
  };

  let currentStep = 1;
  const totalSteps = 2;

  const DRAFT_KEY = "cantecul_tau_order_draft";

  function saveDraft() {
    syncInputsToState();
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ step: currentStep, state: orderState }));
    } catch {
      // Ignoră
    }
  }

  function loadDraft() {
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.state) {
        Object.assign(orderState, parsed.state);
        const setVal = (id, v) => {
          const el = document.getElementById(id);
          if (el && v) el.value = v;
        };
        setVal("recipient-name", orderState.recipientName);
        setVal("story-memories", orderState.memories);
        setVal("story-message", orderState.message);
        setVal("customer-phone", orderState.phone);
        setVal("customer-email", orderState.email);
      }
      if (parsed && parsed.step >= 1 && parsed.step <= totalSteps) {
        currentStep = parsed.step;
      }
    } catch {
      // Ignoră
    }
  }

  loadDraft();

  // Pre-selectează chip-urile (din draft sau implicite)
  document.querySelectorAll(".chip-grid").forEach((grid) => {
    const field = grid.dataset.field;
    const defaultVal = orderState[field];
    grid.querySelectorAll(".chip").forEach((chip) => {
      const selected = chip.dataset.value === defaultVal;
      chip.classList.toggle("is-selected", selected);
      chip.setAttribute("aria-pressed", selected ? "true" : "false");
      chip.addEventListener("click", () => {
        grid.querySelectorAll(".chip").forEach((c) => {
          c.classList.remove("is-selected");
          c.setAttribute("aria-pressed", "false");
        });
        chip.classList.add("is-selected");
        chip.setAttribute("aria-pressed", "true");
        orderState[field] = chip.dataset.value;
        hideError();
        updateLiveSummary();
        saveDraft();
      });
    });
  });

  ["recipient-name", "story-memories", "story-message", "customer-phone", "customer-email"].forEach((id) => {
    document.getElementById(id)?.addEventListener("input", saveDraft);
  });

  if (currentStep > 1) {
    goToStep(currentStep);
  }

  function showError(msg) {
    if (!errorBox) return;
    errorBox.textContent = msg;
    errorBox.hidden = false;
  }

  function hideError() {
    if (!errorBox) return;
    errorBox.hidden = true;
    errorBox.textContent = "";
  }

  function syncInputsToState() {
    orderState.recipientName = (document.getElementById("recipient-name")?.value || "").trim();
    orderState.memories = (document.getElementById("story-memories")?.value || "").trim();
    orderState.message = (document.getElementById("story-message")?.value || "").trim();
    orderState.phone = (document.getElementById("customer-phone")?.value || "").trim();
    orderState.email = (document.getElementById("customer-email")?.value || "").trim();
  }

  function updateLiveSummary() {
    syncInputsToState();
    const titleEl = document.getElementById("summary-title");
    const tagsEl = document.getElementById("summary-tags");
    if (titleEl) {
      titleEl.textContent = orderState.recipientName
        ? `O melodie pentru ${orderState.recipientName}`
        : "O melodie personalizată";
    }
    if (tagsEl) {
      const tags = [
        orderState.recipientRelation,
        orderState.genre,
        orderState.voice,
      ].filter(Boolean);
      tagsEl.innerHTML = tags.map((t) => `<span class="summary-tag">${t}</span>`).join("");
    }
  }

  function goToStep(step) {
    currentStep = step;
    hideError();

    document.querySelectorAll(".form-step").forEach((el) => {
      el.classList.toggle("is-active", Number(el.dataset.step) === currentStep);
    });

    if (stepIndicator) stepIndicator.textContent = `Pasul ${currentStep} din ${totalSteps}`;
    if (progressFill) progressFill.style.width = `${(currentStep / totalSteps) * 100}%`;

    if (btnPrev) btnPrev.hidden = currentStep === 1;
    if (btnNext) btnNext.hidden = currentStep === totalSteps;
    if (btnSubmit) btnSubmit.hidden = currentStep !== totalSteps;

    if (currentStep === 2) updateLiveSummary();
    const modalEl = document.getElementById("order-modal");
    if (modalEl && !modalEl.hidden) modalEl.scrollTop = 0;
  }

  function validateStep(step) {
    syncInputsToState();
    if (step === 1 && orderState.recipientName.length < 2) {
      showError("Scrie numele persoanei pentru care facem melodia.");
      document.getElementById("recipient-name")?.focus();
      return false;
    }
    if (step === 2) {
      if (orderState.memories.length < 6) {
        showError("Scrie cel puțin câteva cuvinte sau apasă pe una din ideile rapide de mai sus.");
        document.getElementById("story-memories")?.focus();
        return false;
      }
      const digitsOnly = orderState.phone.replace(/\D/g, "");
      if (digitsOnly.length < 9 || digitsOnly.length > 15) {
        showError("Introdu un număr de WhatsApp valid (ex. 07xx xxx xxx) pentru livrarea melodiei.");
        document.getElementById("customer-phone")?.focus();
        return false;
      }
      if (orderState.email && (!orderState.email.includes("@") || !orderState.email.includes("."))) {
        showError("Adresa de email nu pare validă (sau lasă câmpul gol dacă vrei livrarea doar pe WhatsApp).");
        document.getElementById("customer-email")?.focus();
        return false;
      }
    }
    return true;
  }

  // Idei rapide 1-tap pentru amintiri (Pasul 2 — toggle on/off fără duplicate și fără să ridice tastatura)
  document.querySelectorAll("[data-memory-idea]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idea = btn.getAttribute("data-memory-idea") || "";
      const ta = document.getElementById("story-memories");
      if (!ta || !idea) return;
      const isSelected = btn.classList.toggle("is-selected");
      btn.setAttribute("aria-pressed", isSelected ? "true" : "false");
      let cur = ta.value.trim();
      if (isSelected) {
        if (!cur.includes(idea)) {
          ta.value = cur ? `${cur}. ${idea}` : idea;
        }
      } else {
        ta.value = cur
          .replace(`. ${idea}`, "")
          .replace(`${idea}. `, "")
          .replace(idea, "")
          .trim();
      }
      hideError();
      saveDraft();
    });
  });

  btnNext?.addEventListener("click", () => {
    if (validateStep(currentStep)) goToStep(currentStep + 1);
  });

  btnPrev?.addEventListener("click", () => {
    if (currentStep > 1) goToStep(currentStep - 1);
  });

  function generateOrderCode() {
    return `CT-${Math.floor(1000 + Math.random() * 9000)}`;
  }

  function buildStripeUrl(orderCode) {
    const base = cfg.stripePaymentLink || "#";
    if (!base.startsWith("http")) return base;
    try {
      const url = new URL(base);
      url.searchParams.set("client_reference_id", orderCode);
      if (orderState.email) url.searchParams.set("prefilled_email", orderState.email);
      return url.toString();
    } catch {
      return base;
    }
  }

  function buildWhatsAppUrl(orderCode) {
    const lines = [
      `Salut! Am plasat comanda ${orderCode} pe ${cfg.brandName} (${priceText}).`,
      `Pentru: ${orderState.recipientName} (${orderState.recipientRelation})`,
      `Ocazie: ${orderState.occasion}`,
      `Stil: ${orderState.genre} · ${orderState.mood} · ${orderState.voice}`,
      `Amintiri: ${orderState.memories}`,
      orderState.message ? `Mesaj final: ${orderState.message}` : "",
      orderState.email ? `Email livrare: ${orderState.email}` : "",
    ].filter(Boolean);

    return `https://wa.me/${cfg.whatsappNumber}?text=${encodeURIComponent(lines.join("\n"))}`;
  }

  async function sendToFormspreeIfConfigured(orderCode) {
    if (!cfg.formspreeEndpoint) return;
    try {
      await fetch(cfg.formspreeEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          orderCode,
          price: priceText,
          ...orderState,
        }),
      });
    } catch {
      // Nu blocăm plata dacă Formspree nu răspunde
    }
  }

  let isSubmittingOrder = false;

  form?.addEventListener("submit", async (e) => {
    e.preventDefault();
    // Dacă utilizatorul apasă Enter pe Pașii 1–3, avansează la pasul următor în loc să valideze Pasul 4
    if (currentStep < totalSteps) {
      if (validateStep(currentStep)) {
        goToStep(currentStep + 1);
        saveDraft();
      }
      return;
    }
    if (isSubmittingOrder || !validateStep(2)) return;

    isSubmittingOrder = true;
    const originalSubmitHtml = btnSubmit ? btnSubmit.innerHTML : "";
    if (btnSubmit) {
      btnSubmit.disabled = true;
      btnSubmit.textContent = "Se pregătește comanda...";
    }

    const orderCode = generateOrderCode();
    // Raportează InitiateCheckout spre TikTok Pixel
    try {
      window.ttq?.track("InitiateCheckout", {
        contents: [{ content_id: orderCode, content_type: "product", content_name: "Melodie Personalizata" }],
        value: Number(cfg.priceLei || 39),
        currency: "RON",
      });
    } catch {}
    // Trimite copie de rezervă și pe Formspree (nu blochează plata)
    sendToFormspreeIfConfigured(orderCode);

    // 1. Încearcă fluxul 100% automat (/api/create-checkout -> Stripe -> /melodie.html)
    try {
      const [autoRes] = await Promise.all([
        fetch("/api/create-checkout", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(orderState),
        }),
        new Promise((r) => setTimeout(r, 200)),
      ]);
      if (autoRes.ok) {
        const autoData = await autoRes.json();
        if (autoData && autoData.url) {
          window.location.href = autoData.url;
          return;
        }
      }
    } catch {
      // Dacă serverul automat nu are încă cheile setate, continuăm cu Payment Link-ul standard
    }

    isSubmittingOrder = false;
    if (btnSubmit) {
      btnSubmit.disabled = false;
      btnSubmit.innerHTML = originalSubmitHtml;
    }

    // Salvează ultima comandă (păstrăm draft-ul în caz că utilizatorul revine din 3DS/bancă)
    try {
      localStorage.setItem("cantecul_tau_last_order", JSON.stringify({ orderCode, ...orderState }));
    } catch {
      // Ignoră
    }

    // Populează panoul de finalizare + plată Stripe
    const codeEl = document.getElementById("checkout-order-code");
    const titleEl = document.getElementById("checkout-song-title");
    const metaEl = document.getElementById("checkout-song-meta");
    const stripeBtn = document.getElementById("stripe-pay-btn");
    const waBtn = document.getElementById("whatsapp-confirm-btn");

    if (codeEl) codeEl.textContent = `Cod comandă: #${orderCode}`;
    if (titleEl) titleEl.textContent = `O melodie pentru ${orderState.recipientName}`;
    if (metaEl) {
      metaEl.textContent = `${orderState.recipientRelation} · ${orderState.genre} · ${orderState.voice}`;
    }
    if (stripeBtn) stripeBtn.href = buildStripeUrl(orderCode);
    if (waBtn) waBtn.href = buildWhatsAppUrl(orderCode);

    form.hidden = true;
    if (checkoutPanel) checkoutPanel.hidden = false;
    const modalEl = document.getElementById("order-modal");
    if (modalEl) modalEl.scrollTop = 0;
  });

  document.getElementById("btn-edit-order")?.addEventListener("click", () => {
    if (checkoutPanel) checkoutPanel.hidden = true;
    if (form) form.hidden = false;
    goToStep(2);
  });

  // 4. Deschidere/Închidere modal formular la click pe orice buton "Creează melodia"
  const orderModal = document.getElementById("order-modal");
  const closeModalBtn = document.getElementById("btn-close-modal");

  function openOrderModal() {
    if (!orderModal) return;
    orderModal.hidden = false;
    document.body.classList.add("modal-open");
    orderModal.scrollTop = 0;
    try {
      window.ttq?.track("AddToCart", {
        contents: [{ content_id: "melodie-personalizata", content_type: "product", content_name: "Melodie Personalizata" }],
        value: Number(cfg.priceLei || 39),
        currency: "RON",
      });
    } catch {}
  }

  function closeOrderModal() {
    if (!orderModal) return;
    orderModal.hidden = true;
    document.body.classList.remove("modal-open");
  }

  document.querySelectorAll('a[href="#comanda"]').forEach((link) => {
    link.addEventListener("click", (e) => {
      e.preventDefault();
      openOrderModal();
    });
  });

  // 1-tap quick-start chips din Hero (resetează curat la Pasul 1 și pre-selectează destinatarul)
  document.querySelectorAll("[data-quick-relation]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const rel = btn.getAttribute("data-quick-relation");
      if (rel) {
        orderState.recipientRelation = rel;
        document.querySelectorAll('[data-field="recipientRelation"] .chip').forEach((c) => {
          const match = c.dataset.value === rel;
          c.classList.toggle("is-selected", match);
          c.setAttribute("aria-pressed", match ? "true" : "false");
        });
      }
      if (checkoutPanel) checkoutPanel.hidden = true;
      if (form) form.hidden = false;
      goToStep(1);
      saveDraft();
      openOrderModal();
      setTimeout(() => {
        const nameInput = document.getElementById("recipient-name");
        if (nameInput) nameInput.focus();
      }, 120);
    });
  });

  closeModalBtn?.addEventListener("click", closeOrderModal);
  orderModal?.querySelector("[data-close-modal]")?.addEventListener("click", closeOrderModal);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (orderModal && !orderModal.hidden) closeOrderModal();
      if (legalModal && !legalModal.hidden) closeLegalModal();
    }
  });

  // 5. Modal Termeni și Condiții / Politica de Confidențialitate (GDPR)
  const legalModal = document.getElementById("legal-modal");
  const legalTitle = document.getElementById("legal-modal-title");
  const legalBody = document.getElementById("legal-modal-body");
  const closeLegalBtn = document.getElementById("btn-close-legal");

  const legalDocs = {
    terms: {
      title: "Termeni și condiții",
      html: `
        <p>Prin plasarea unei comenzi pe <strong>${cfg.brandName}</strong>, ești de acord cu termenii de mai jos privind crearea și livrarea melodiilor personalizate.</p>
        <h3>1. Produsul și livrarea</h3>
        <p>Fiecare comandă constă într-o melodie digitală personalizată (format MP3, 2–3 minute) și versurile aferente, create pe baza detaliilor furnizate în formular. Livrarea se face digital pe WhatsApp (și opțional pe email) în <strong>${cfg.deliveryWindow}</strong> în intervalul <strong>09:00–23:00</strong>; comenzile plasate noaptea sunt livrate dimineața la prima oră.</p>
        <h3>2. Preț și plată</h3>
        <p>Prețul este afișat transparent în lei (${priceText} — plată unică, fără abonament recurent). Plata se procesează securizat online prin Stripe (Visa, Mastercard, Apple Pay, Google Pay).</p>
        <h3>3. Revizii și conținut digital</h3>
        <p>Fiecare comandă include <strong>1 ajustare gratuită</strong> la versuri sau pronunție. Întrucât melodia este un produs digital creat la comandă conform specificațiilor tale, după începerea procesului de creare și livrare produsul nu poate fi returnat, conform OUG 34/2014 art. 16 lit. c) și m).</p>
        <h3>4. Contact</h3>
        <p>Pentru suport sau solicitări de ajustare ne poți scrie oricând la <strong>${cfg.contactEmail}</strong> sau pe WhatsApp.</p>
      `,
    },
    privacy: {
      title: "Politica de confidențialitate (GDPR)",
      html: `
        <p><strong>${cfg.brandName}</strong> respectă confidențialitatea datelor tale personale conform Regulamentului (UE) 2016/679 (GDPR).</p>
        <h3>1. Ce date colectăm</h3>
        <p>Colectăm doar datele pe care le introduci voluntar în formularul de comandă: numele persoanei căreia îi dedici melodia, detaliile/amintirile dorite în versuri, numărul tău de WhatsApp și, opțional, adresa de email.</p>
        <h3>2. Cum folosim aceste date</h3>
        <p>Folosim datele strict pentru a compune melodia personalizată, a ți-o livra pe WhatsApp/email și a gestiona eventuala ajustare gratuită. Nu vindem și nu transmitem datele tale către terți în scopuri de marketing.</p>
        <h3>3. Plăți securizate</h3>
        <p>Datele cardului tău bancar sunt procesate exclusiv de <strong>Stripe</strong>; site-ul nostru nu vede și nu stochează date de card.</p>
        <h3>4. Drepturile tale</h3>
        <p>Poți solicita oricând ștergerea datelor tale trimițând un email la <strong>${cfg.contactEmail}</strong>.</p>
      `,
    },
  };

  function openLegalModal(type) {
    const doc = legalDocs[type];
    if (!legalModal || !doc) return;
    if (legalTitle) legalTitle.textContent = doc.title;
    if (legalBody) legalBody.innerHTML = doc.html;
    legalModal.hidden = false;
    document.body.classList.add("modal-open");
    legalModal.scrollTop = 0;
  }

  function closeLegalModal() {
    if (!legalModal) return;
    legalModal.hidden = true;
    document.body.classList.remove("modal-open");
  }

  document.querySelectorAll("[data-legal]").forEach((link) => {
    link.addEventListener("click", (e) => {
      e.preventDefault();
      openLegalModal(link.dataset.legal);
    });
  });

  closeLegalBtn?.addEventListener("click", closeLegalModal);
  legalModal?.querySelector("[data-close-legal]")?.addEventListener("click", closeLegalModal);
})();
