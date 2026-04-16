// background.js — Service Worker for FormLens
// Handles messaging between side panel and content script

// Open the side panel when the toolbar icon is clicked
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});

// Safely call sendResponse — the channel may already be closed if the side
// panel was closed, or the page moved into bfcache (back/forward cache).
function trySend(sendResponse, data) {
  try {
    sendResponse(data);
  } catch (_) {
    // Channel closed — nothing to do
  }
}

// Suppress "Unchecked runtime.lastError" for fire-and-forget sendMessage calls
function noop() { void chrome.runtime.lastError; }

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === "GET_FIELDS") {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (!tabs[0]) { trySend(sendResponse, { error: "No active tab found" }); return; }
      chrome.tabs.sendMessage(tabs[0].id, { type: "SCAN_FIELDS" }, (response) => {
        if (chrome.runtime.lastError) {
          trySend(sendResponse, { error: chrome.runtime.lastError.message });
        } else {
          trySend(sendResponse, response);
        }
      });
    });
    return true; // async — keep channel open until trySend is called
  }

  if (message.type === "UPDATE_FIELD") {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (!tabs[0]) { trySend(sendResponse, { error: "No active tab found" }); return; }
      chrome.tabs.sendMessage(tabs[0].id, {
        type: "SET_FIELD_VALUE",
        fieldId: message.fieldId,
        value: message.value
      }, (response) => {
        if (chrome.runtime.lastError) {
          trySend(sendResponse, { error: chrome.runtime.lastError.message });
        } else {
          trySend(sendResponse, response);
        }
      });
    });
    return true; // async — keep channel open until trySend is called
  }

  if (message.type === "HIGHLIGHT_FIELD") {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (!tabs[0]) return;
      chrome.tabs.sendMessage(tabs[0].id, { type: "HIGHLIGHT", fieldId: message.fieldId }, noop);
    });
    return false; // fire-and-forget
  }

  if (message.type === "REMOVE_HIGHLIGHT") {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (!tabs[0]) return;
      chrome.tabs.sendMessage(tabs[0].id, { type: "REMOVE_HIGHLIGHT", fieldId: message.fieldId }, noop);
    });
    return false; // fire-and-forget
  }
});
