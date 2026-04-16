// content.js — Injected into every page
// Scans DOM for form fields, highlights them, and updates values

(() => {
  // Unique attribute to tag fields we've found
  const ATTR = "data-formlens-id";
  let fieldIndex = 0;

  // ── Field Discovery ──────────────────────────────────────────────
  function getLabel(el) {
    // 1. Explicit <label for="...">
    if (el.id) {
      const label = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      if (label) return label.textContent.trim();
    }
    // 2. Wrapping <label>
    const parentLabel = el.closest("label");
    if (parentLabel) {
      const clone = parentLabel.cloneNode(true);
      clone.querySelectorAll("input,select,textarea").forEach(c => c.remove());
      const text = clone.textContent.trim();
      if (text) return text;
    }
    // 3. aria-label
    if (el.getAttribute("aria-label")) return el.getAttribute("aria-label");
    // 4. aria-labelledby (supports multiple space-separated IDs)
    if (el.getAttribute("aria-labelledby")) {
      const texts = el.getAttribute("aria-labelledby").split(/\s+/)
        .map(id => document.getElementById(id)?.textContent.trim())
        .filter(Boolean);
      if (texts.length) return texts.join(" ");
    }
    // 5. data-label attribute (used by some component libraries)
    if (el.getAttribute("data-label")) return el.getAttribute("data-label");
    // 6. Fieldset legend (radio/checkbox groups)
    const fieldset = el.closest("fieldset");
    if (fieldset) {
      const legend = fieldset.querySelector("legend");
      if (legend) return legend.textContent.trim();
    }
    // 7. Preceding sibling that looks like a label (not another input)
    const prevSibling = el.previousElementSibling;
    if (prevSibling && !["INPUT","SELECT","TEXTAREA","BUTTON"].includes(prevSibling.tagName)) {
      const text = prevSibling.textContent.trim();
      if (text && text.length < 100) return text;
    }
    // 8. Preceding <td> in table layout
    const prevTd = el.closest("td")?.previousElementSibling;
    if (prevTd) {
      const text = prevTd.textContent.trim();
      if (text) return text;
    }
    // 9. Nearest parent container text (exclude the input itself)
    const parent = el.parentElement;
    if (parent && !["FORM","BODY","HTML","TABLE","TBODY","TR"].includes(parent.tagName)) {
      const clone = parent.cloneNode(true);
      clone.querySelectorAll("input,select,textarea,button,svg").forEach(c => c.remove());
      const text = clone.textContent.trim();
      if (text && text.length < 80) return text;
    }
    // 10. Placeholder or name
    if (el.placeholder) return el.placeholder;
    if (el.name) return el.name.replace(/([A-Z])/g, " $1").replace(/[_-]/g, " ").trim();
    // 11. Title attribute
    if (el.title) return el.title;
    return "Unlabeled Field";
  }

  function getFieldType(el) {
    if (el.isContentEditable) return "text";
    if (el.tagName === "SELECT") return "select";
    if (el.tagName === "TEXTAREA") return "textarea";
    if (el.type === "checkbox") return "checkbox";
    if (el.type === "radio") return "radio";
    if (el.type === "range") return "range";
    if (el.type === "number") return "number";
    if (el.type === "date" || el.type === "datetime-local") return "date";
    if (el.type === "color") return "color";
    if (el.type === "file") return "file";
    return "text";
  }

  function getFieldValue(el) {
    if (el.isContentEditable) return el.innerText.trim();
    if (el.tagName === "SELECT") {
      const opt = el.options[el.selectedIndex];
      return opt ? opt.text : "";
    }
    if (el.type === "checkbox" || el.type === "radio") {
      return el.checked ? "Checked" : "Unchecked";
    }
    return el.value || "";
  }

  function getSelectOptions(el) {
    if (el.tagName !== "SELECT") return null;
    return Array.from(el.options).map(opt => ({
      value: opt.value,
      text: opt.text,
      selected: opt.selected
    }));
  }

  function isVisible(el) {
    if (el.tagName === "INPUT" && el.type === "hidden") return false;
    const style = window.getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") return false;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return false;
    return true;
  }

  function scanFields() {
    fieldIndex = 0;
    // Remove old tags
    document.querySelectorAll(`[${ATTR}]`).forEach(el => el.removeAttribute(ATTR));

    const selectors = "input, select, textarea, [contenteditable='true'], [contenteditable='']";
    const elements = document.querySelectorAll(selectors);
    const fields = [];

    elements.forEach(el => {
      // Skip hidden, submit, button, image, reset types for regular inputs
      if (el.tagName === "INPUT" && ["hidden", "submit", "button", "image", "reset"].includes(el.type)) return;
      // Skip contenteditable on elements that are too large (likely rich-text editors, not form fields)
      if (el.isContentEditable && el.getBoundingClientRect().height > 300) return;
      if (!isVisible(el)) return;

      const id = `fl-${fieldIndex++}`;
      el.setAttribute(ATTR, id);

      const fieldType = getFieldType(el);
      const field = {
        id: id,
        label: getLabel(el),
        type: fieldType,
        value: getFieldValue(el),
        tagName: el.tagName,
        disabled: el.disabled,
        readOnly: el.readOnly,
        options: getSelectOptions(el),
        name: el.name || "",
        placeholder: el.placeholder || ""
      };

      // For radio buttons, group them
      if (fieldType === "radio") {
        field.radioGroup = el.name;
        field.radioValue = el.value;
      }

      // For range inputs
      if (fieldType === "range") {
        field.min = el.min;
        field.max = el.max;
        field.step = el.step;
      }

      // For number inputs
      if (fieldType === "number") {
        field.min = el.min;
        field.max = el.max;
        field.step = el.step;
      }

      fields.push(field);
    });

    return fields;
  }

  // ── Field Manipulation ───────────────────────────────────────────
  function setFieldValue(fieldId, value) {
    const el = document.querySelector(`[${ATTR}="${fieldId}"]`);
    if (!el) return { success: false, error: "Field not found" };

    try {
      if (el.isContentEditable) {
        el.focus();
        const sel = window.getSelection();
        const range = document.createRange();
        range.selectNodeContents(el);
        sel.removeAllRanges();
        sel.addRange(range);
        document.execCommand("insertText", false, value);
        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.dispatchEvent(new Event("change", { bubbles: true }));
        return { success: true, newValue: el.innerText.trim() };
      } else if (el.tagName === "SELECT") {
        // Find option by value or text
        let found = false;
        for (let i = 0; i < el.options.length; i++) {
          if (el.options[i].value === value || el.options[i].text === value) {
            el.selectedIndex = i;
            found = true;
            break;
          }
        }
        if (!found) return { success: false, error: `Option "${value}" not found` };
      } else if (el.type === "checkbox") {
        el.checked = value === "true" || value === true || value === "Checked";
      } else if (el.type === "radio") {
        el.checked = true;
      } else {
        // Use native input setter to trigger React/Angular change detection
        const proto = el.tagName === "TEXTAREA"
          ? window.HTMLTextAreaElement.prototype
          : window.HTMLInputElement.prototype;
        const nativeInputValueSetter = Object.getOwnPropertyDescriptor(proto, "value")?.set;

        if (nativeInputValueSetter) {
          nativeInputValueSetter.call(el, value);
        } else {
          el.value = value;
        }
      }

      // Dispatch events to trigger framework change handlers
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
      el.dispatchEvent(new Event("blur", { bubbles: true }));

      return { success: true, newValue: getFieldValue(el) };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }

  // ── Highlighting ─────────────────────────────────────────────────
  function highlightField(fieldId) {
    const el = document.querySelector(`[${ATTR}="${fieldId}"]`);
    if (!el) return;
    el.classList.add("formlens-highlight");
    el.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function removeHighlight(fieldId) {
    const el = document.querySelector(`[${ATTR}="${fieldId}"]`);
    if (!el) return;
    el.classList.remove("formlens-highlight");
  }

  // ── Message Handler ──────────────────────────────────────────────
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === "SCAN_FIELDS") {
      sendResponse({ fields: scanFields(), url: window.location.href, title: document.title });
      return false; // synchronous — channel can close immediately
    }

    if (message.type === "SET_FIELD_VALUE") {
      sendResponse(setFieldValue(message.fieldId, message.value));
      return false; // synchronous — channel can close immediately
    }

    if (message.type === "HIGHLIGHT") {
      highlightField(message.fieldId);
      return false; // fire-and-forget — no response needed
    }

    if (message.type === "REMOVE_HIGHLIGHT") {
      removeHighlight(message.fieldId);
      return false; // fire-and-forget — no response needed
    }
  });

  // ── Mutation Observer for Dynamic Pages ──────────────────────────
  // Re-scan when DOM changes significantly (SPA navigation, AJAX forms)
  let debounceTimer = null;
  const observer = new MutationObserver((mutations) => {
    let hasRelevantChange = false;
    for (const mutation of mutations) {
      if (mutation.addedNodes.length > 0 || mutation.removedNodes.length > 0) {
        for (const node of [...mutation.addedNodes, ...mutation.removedNodes]) {
          if (node.nodeType === Node.ELEMENT_NODE) {
            if (node.matches?.("input,select,textarea,form") ||
                node.querySelector?.("input,select,textarea,form")) {
              hasRelevantChange = true;
              break;
            }
          }
        }
      }
      if (hasRelevantChange) break;
    }

    if (hasRelevantChange) {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        // Notify popup that fields changed
        chrome.runtime.sendMessage({ type: "FIELDS_CHANGED" }).catch(() => {});
      }, 500);
    }
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true
  });
})();
