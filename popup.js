// popup.js — FormLens Popup Logic

(() => {
  // ── State ──────────────────────────────────────────────────
  let allFields = [];
  let filteredFields = [];
  let activeFilter = "all";
  let searchQuery = "";
  let ttsRate = 1.0;
  let ttsPitch = 1.0;
  let selectedVoice = null;
  let isSpeaking = false;

  // ── DOM References ─────────────────────────────────────────
  const $ = (sel) => document.querySelector(sel);
  const pageInfo = $("#pageInfo");
  const fieldsList = $("#fieldsList");
  const loadingState = $("#loadingState");
  const emptyState = $("#emptyState");
  const searchInput = $("#searchInput");
  const fieldCount = $("#fieldCount");
  const editableCount = $("#editableCount");
  const btnReadAll = $("#btnReadAll");
  const btnStopRead = $("#btnStopRead");
  const btnRefresh = $("#btnRefresh");
  const btnRetry = $("#btnRetry");
  const filterChips = $("#filterChips");
  const ttsSettings = $("#ttsSettings");
  const btnTheme = $("#btnTheme");
  const btnTtsSettings = $("#btnTtsSettings");
  const btnCloseTts = $("#btnCloseTts");
  const voiceSelect = $("#voiceSelect");
  const rateSlider = $("#rateSlider");
  const pitchSlider = $("#pitchSlider");
  const rateValue = $("#rateValue");
  const pitchValue = $("#pitchValue");

  // ── Initialize ─────────────────────────────────────────────
  function init() {
    applyTheme();
    loadVoices();
    scanPage();
    bindEvents();
  }

  // ── Theme ──────────────────────────────────────────────────
  const MOON_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`;
  const SUN_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>`;

  function applyTheme() {
    const saved = localStorage.getItem("formlens-theme") || "dark";
    document.body.classList.toggle("light-theme", saved === "light");
    updateThemeIcon();
  }

  function updateThemeIcon() {
    const isLight = document.body.classList.contains("light-theme");
    btnTheme.innerHTML = isLight ? MOON_SVG : SUN_SVG;
    btnTheme.title = isLight ? "Switch to dark theme" : "Switch to light theme";
  }

  // ── Events ─────────────────────────────────────────────────
  function bindEvents() {
    btnRefresh.addEventListener("click", scanPage);
    btnRetry.addEventListener("click", scanPage);
    btnReadAll.addEventListener("click", readAllFields);
    btnStopRead.addEventListener("click", stopReading);

    searchInput.addEventListener("input", (e) => {
      searchQuery = e.target.value.toLowerCase();
      applyFilters();
    });

    filterChips.addEventListener("click", (e) => {
      if (!e.target.classList.contains("chip")) return;
      filterChips.querySelectorAll(".chip").forEach(c => c.classList.remove("active"));
      e.target.classList.add("active");
      activeFilter = e.target.dataset.filter;
      applyFilters();
    });

    btnTheme.addEventListener("click", () => {
      document.body.classList.toggle("light-theme");
      const isLight = document.body.classList.contains("light-theme");
      localStorage.setItem("formlens-theme", isLight ? "light" : "dark");
      updateThemeIcon();
    });

    btnTtsSettings.addEventListener("click", () => {
      ttsSettings.style.display = ttsSettings.style.display === "none" ? "block" : "none";
    });

    btnCloseTts.addEventListener("click", () => {
      ttsSettings.style.display = "none";
    });

    rateSlider.addEventListener("input", (e) => {
      ttsRate = parseFloat(e.target.value);
      rateValue.textContent = ttsRate.toFixed(1);
    });

    pitchSlider.addEventListener("input", (e) => {
      ttsPitch = parseFloat(e.target.value);
      pitchValue.textContent = ttsPitch.toFixed(1);
    });

    voiceSelect.addEventListener("change", (e) => {
      const voices = speechSynthesis.getVoices();
      selectedVoice = voices.find(v => v.name === e.target.value) || null;
    });

    // Listen for dynamic field changes from content script
    chrome.runtime.onMessage.addListener((message) => {
      if (message.type === "FIELDS_CHANGED") {
        scanPage();
      }
    });
  }

  // ── Load TTS Voices ────────────────────────────────────────
  function loadVoices() {
    function populateVoices() {
      const voices = speechSynthesis.getVoices();
      voiceSelect.innerHTML = "";
      voices.forEach(voice => {
        const opt = document.createElement("option");
        opt.value = voice.name;
        opt.textContent = `${voice.name} (${voice.lang})`;
        if (voice.default) opt.selected = true;
        voiceSelect.appendChild(opt);
      });
      if (voices.length > 0 && !selectedVoice) {
        selectedVoice = voices.find(v => v.default) || voices[0];
      }
    }
    populateVoices();
    speechSynthesis.onvoiceschanged = populateVoices;
  }

  // ── Scan Page ──────────────────────────────────────────────
  function scanPage() {
    showLoading();
    chrome.runtime.sendMessage({ type: "GET_FIELDS" }, (response) => {
      if (chrome.runtime.lastError || !response || response.error) {
        showEmpty();
        pageInfo.textContent = "Could not access page";
        return;
      }

      allFields = response.fields || [];
      pageInfo.textContent = truncate(response.title || response.url, 35);

      if (allFields.length === 0) {
        showEmpty();
      } else {
        applyFilters();
        showFields();
      }
    });
  }

  // ── Filter Logic ───────────────────────────────────────────
  function applyFilters() {
    filteredFields = allFields.filter(field => {
      // Type filter
      if (activeFilter !== "all") {
        if (activeFilter === "text" && !["text", "textarea", "date", "color"].includes(field.type)) return false;
        if (activeFilter === "select" && field.type !== "select") return false;
        if (activeFilter === "number" && !["number", "range"].includes(field.type)) return false;
        if (activeFilter === "checkbox" && field.type !== "checkbox") return false;
        if (activeFilter === "radio" && field.type !== "radio") return false;
      }
      // Search filter
      if (searchQuery) {
        const haystack = `${field.label} ${field.value} ${field.name} ${field.placeholder}`.toLowerCase();
        if (!haystack.includes(searchQuery)) return false;
      }
      return true;
    });

    updateStats();
    renderFields();
  }

  function updateStats() {
    fieldCount.textContent = `${allFields.length} field${allFields.length !== 1 ? "s" : ""}`;
    const editable = allFields.filter(f => !f.disabled && !f.readOnly).length;
    editableCount.textContent = `${editable} editable`;
  }

  // ── Render Fields ──────────────────────────────────────────
  function renderFields() {
    fieldsList.innerHTML = "";

    if (filteredFields.length === 0 && allFields.length > 0) {
      fieldsList.innerHTML = `<div class="empty-state"><p>No fields match your filter.</p></div>`;
      return;
    }

    filteredFields.forEach(field => {
      const card = document.createElement("div");
      card.className = `field-card${field.disabled ? " disabled" : ""}`;
      card.innerHTML = buildFieldCard(field);
      fieldsList.appendChild(card);
      bindFieldEvents(card, field);
    });
  }

  function buildFieldCard(field) {
    const typeClass = field.type;
    let inputHTML = "";

    if (field.type === "select" && field.options) {
      const options = field.options.map(o =>
        `<option value="${escapeAttr(o.value)}" ${o.selected ? "selected" : ""}>${escapeHTML(o.text)}</option>`
      ).join("");
      inputHTML = `<select class="field-select" data-field-id="${field.id}" ${field.disabled ? "disabled" : ""}>${options}</select>`;
    } else if (field.type === "checkbox") {
      inputHTML = `
        <div class="field-checkbox-wrapper">
          <input type="checkbox" class="field-checkbox" data-field-id="${field.id}" 
            ${field.value === "Checked" ? "checked" : ""} ${field.disabled ? "disabled" : ""}>
          <span class="field-checkbox-label">${field.value === "Checked" ? "Checked" : "Unchecked"}</span>
        </div>`;
    } else if (field.type === "radio") {
      inputHTML = `
        <div class="field-checkbox-wrapper">
          <input type="radio" class="field-checkbox" data-field-id="${field.id}" 
            name="${escapeAttr(field.radioGroup)}"
            ${field.value === "Checked" ? "checked" : ""} ${field.disabled ? "disabled" : ""}>
          <span class="field-checkbox-label">${field.radioValue || field.value}</span>
        </div>`;
    } else if (field.type === "range") {
      inputHTML = `<input type="range" class="field-input" data-field-id="${field.id}"
        value="${escapeAttr(field.value)}" min="${field.min || 0}" max="${field.max || 100}"
        step="${field.step || 1}" ${field.disabled ? "disabled" : ""}>`;
    } else if (field.type === "textarea") {
      inputHTML = `<textarea class="field-textarea" data-field-id="${field.id}"
        placeholder="${escapeAttr(field.placeholder)}"
        ${field.disabled ? "disabled" : ""} ${field.readOnly ? "readonly" : ""}>${escapeHTML(field.value)}</textarea>`;
    } else {
      inputHTML = `<input type="${field.type === "number" ? "number" : "text"}" class="field-input"
        data-field-id="${field.id}" value="${escapeAttr(field.value)}"
        placeholder="${escapeAttr(field.placeholder)}"
        ${field.disabled ? "disabled" : ""} ${field.readOnly ? "readonly" : ""}>`;
    }

    return `
      <div class="field-card-header">
        <span class="field-label" title="${escapeAttr(field.label)}">${escapeHTML(field.label)}</span>
        <span class="field-type-badge ${typeClass}">${field.type}</span>
      </div>
      <div class="field-body">
        ${inputHTML}
        <div class="field-actions">
          <button class="btn-field btn-read" title="Read this field aloud" data-field-id="${field.id}">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/>
              <path d="M15.54 8.46a5 5 0 0 1 0 7.07"/>
            </svg>
          </button>
          <button class="btn-field btn-locate" title="Find on page" data-field-id="${field.id}">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="12" r="10"/>
              <circle cx="12" cy="12" r="3"/>
            </svg>
          </button>
        </div>
      </div>`;
  }

  function bindFieldEvents(card, field) {
    // Input/Select change → update page
    const input = card.querySelector("[data-field-id]");
    if (input && (input.tagName === "INPUT" || input.tagName === "SELECT" || input.tagName === "TEXTAREA")) {
      const eventName = (field.type === "checkbox" || field.type === "radio") ? "change" : "input";
      input.addEventListener(eventName, (e) => {
        let value;
        if (field.type === "checkbox") {
          value = e.target.checked ? "true" : "false";
        } else if (field.type === "radio") {
          value = "true";
        } else {
          value = e.target.value;
        }
        updateField(field.id, value);
      });

      // Also handle Enter key for text inputs
      if (input.tagName === "INPUT" && input.type === "text") {
        input.addEventListener("keydown", (e) => {
          if (e.key === "Enter") {
            updateField(field.id, input.value);
          }
        });
      }
    }

    // Read button
    const readBtn = card.querySelector(".btn-read");
    if (readBtn) {
      readBtn.addEventListener("click", () => {
        const text = `${field.label}: ${getDisplayValue(field, card)}`;
        speak(text, readBtn);
      });
    }

    // Locate button
    const locateBtn = card.querySelector(".btn-locate");
    if (locateBtn) {
      locateBtn.addEventListener("click", () => {
        chrome.runtime.sendMessage({ type: "HIGHLIGHT_FIELD", fieldId: field.id });
        setTimeout(() => {
          chrome.runtime.sendMessage({ type: "REMOVE_HIGHLIGHT", fieldId: field.id });
        }, 2500);
      });
    }

    // Hover highlight
    card.addEventListener("mouseenter", () => {
      chrome.runtime.sendMessage({ type: "HIGHLIGHT_FIELD", fieldId: field.id });
    });
    card.addEventListener("mouseleave", () => {
      chrome.runtime.sendMessage({ type: "REMOVE_HIGHLIGHT", fieldId: field.id });
    });
  }

  function getDisplayValue(field, card) {
    if (field.type === "select") {
      const sel = card.querySelector("select");
      return sel ? sel.options[sel.selectedIndex]?.text || "" : field.value;
    }
    if (field.type === "checkbox") {
      const cb = card.querySelector('input[type="checkbox"]');
      return cb ? (cb.checked ? "Checked" : "Unchecked") : field.value;
    }
    const inp = card.querySelector("input, select, textarea");
    return inp ? inp.value : field.value;
  }

  // ── Update Field on Page ───────────────────────────────────
  function updateField(fieldId, value) {
    chrome.runtime.sendMessage({
      type: "UPDATE_FIELD",
      fieldId: fieldId,
      value: value
    }, (response) => {
      if (response && response.success) {
        showToast("Field updated", "success");
      } else {
        showToast(response?.error || "Update failed", "error");
      }
    });
  }

  // ── Text-to-Speech ─────────────────────────────────────────
  function speak(text, btnElement) {
    speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = ttsRate;
    utterance.pitch = ttsPitch;
    if (selectedVoice) utterance.voice = selectedVoice;

    if (btnElement) {
      btnElement.classList.add("speaking");
    }

    isSpeaking = true;
    btnReadAll.style.display = "none";
    btnStopRead.style.display = "flex";

    utterance.onend = () => {
      isSpeaking = false;
      btnReadAll.style.display = "flex";
      btnStopRead.style.display = "none";
      if (btnElement) btnElement.classList.remove("speaking");
    };

    utterance.onerror = () => {
      isSpeaking = false;
      btnReadAll.style.display = "flex";
      btnStopRead.style.display = "none";
      if (btnElement) btnElement.classList.remove("speaking");
    };

    speechSynthesis.speak(utterance);
  }

  function readAllFields() {
    if (filteredFields.length === 0) {
      showToast("No fields to read", "error");
      return;
    }

    const lines = filteredFields.map(f => {
      let val = f.value;
      if (f.type === "select" && f.options) {
        const sel = f.options.find(o => o.selected);
        val = sel ? sel.text : val;
      }
      return `${f.label}: ${val || "empty"}`;
    });

    const fullText = `Found ${filteredFields.length} fields. ` + lines.join(". ");
    speak(fullText);
  }

  function stopReading() {
    speechSynthesis.cancel();
    isSpeaking = false;
    btnReadAll.style.display = "flex";
    btnStopRead.style.display = "none";
    document.querySelectorAll(".btn-field.speaking").forEach(b => b.classList.remove("speaking"));
  }

  // ── UI State Helpers ───────────────────────────────────────
  function showLoading() {
    loadingState.style.display = "flex";
    emptyState.style.display = "none";
    fieldsList.innerHTML = "";
  }

  function showEmpty() {
    loadingState.style.display = "none";
    emptyState.style.display = "flex";
    fieldsList.innerHTML = "";
    updateStats();
  }

  function showFields() {
    loadingState.style.display = "none";
    emptyState.style.display = "none";
  }

  function showToast(message, type = "") {
    const existing = document.querySelector(".toast");
    if (existing) existing.remove();

    const toast = document.createElement("div");
    toast.className = `toast ${type}`;
    toast.textContent = message;
    document.body.appendChild(toast);

    requestAnimationFrame(() => toast.classList.add("show"));
    setTimeout(() => {
      toast.classList.remove("show");
      setTimeout(() => toast.remove(), 300);
    }, 2000);
  }

  // ── Utilities ──────────────────────────────────────────────
  function escapeHTML(str) {
    const div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
  }

  function escapeAttr(str) {
    return String(str || "").replace(/"/g, "&quot;").replace(/'/g, "&#39;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function truncate(str, len) {
    if (!str) return "";
    return str.length > len ? str.substring(0, len) + "..." : str;
  }

  // ── Boot ───────────────────────────────────────────────────
  init();
})();
