# FormLens — Chrome Extension for Reading & Writing Web Forms

A Chrome Extension (Manifest V3) that dynamically detects, reads aloud, and edits any form field on any webpage via a side panel interface.

## Quick Setup (2 minutes)

1. Open Chrome → go to `chrome://extensions/`
2. Enable **Developer Mode** (toggle in top-right)
3. Click **Load unpacked**
4. Select this `FormLens` folder (the root — where `manifest.json` lives)
5. Pin the FormLens icon in your toolbar
6. Navigate to any page with forms (e.g., `https://www.calculator.net/calories-burned-calculator.html`)
7. Click the FormLens icon → the side panel opens and scans all form fields

## Features

- **Auto-detection**: Finds all `input`, `select`, and `textarea` elements on any page
- **Read aloud**: Text-to-speech for individual fields or all fields at once
- **Edit from panel**: Change any field value from the side panel — updates the actual page in real-time
- **Highlight & locate**: Hover a field card to highlight it on the page; click locate to scroll to it
- **Smart labeling**: Extracts labels via `<label>`, `aria-label`, table cells, placeholders, and `name` attributes
- **Filter & search**: Filter by field type (text, dropdown, number, checkbox, radio) and search by keyword
- **Dynamic detection**: MutationObserver watches for new form fields added via AJAX or SPA navigation
- **Voice settings**: Configurable voice, speed, and pitch for TTS
- **Framework-aware**: Uses native property setters + event dispatching to work with React, Angular, and Vue forms

## File Structure

```
FormLens/
├── manifest.json      # Extension config (Manifest V3) — declares permissions & side panel
├── background.js      # Service worker — routes messages between side panel and content script
├── content.js         # Injected into every page — scans DOM, manipulates fields
├── content.css        # Highlight styles injected into pages
├── popup.html         # Side panel UI (referenced as side_panel.default_path)
├── popup.css          # Side panel styling
├── popup.js           # Side panel logic — rendering, filtering, TTS, event handling
└── icons/
    ├── icon16.png
    ├── icon48.png
    └── icon128.png
```

## Permissions Used

| Permission   | Purpose                                      |
|-------------|----------------------------------------------|
| `activeTab`  | Access the current tab's DOM                 |
| `scripting`  | Inject content scripts programmatically      |
| `tts`        | Chrome's native Text-to-Speech API           |
| `sidePanel`  | Display the panel as a persistent side panel |

## Browser Support

Chrome 114+ (required for Side Panel API / Manifest V3 `sidePanel` support)

## Development

No build step needed — this is plain HTML/CSS/JS. Load the folder as an unpacked extension and reload after edits via `chrome://extensions/`.
