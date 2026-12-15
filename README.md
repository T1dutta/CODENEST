# CodeNest

A calm, zero-backend HTML, CSS, and JavaScript editor that runs entirely in your browser.

## Features

- **HTML, CSS, and JS tabs** with synced line numbers, 2-space `Tab` / `Shift+Tab` indentation, and `Esc` then `Tab` keyboard exit so focus is never trapped.
- **Sandboxed live preview** with manual **Run** (`Ctrl+Enter`) and optional **Auto-run** toggle.
- **Built-in console** capturing `console.log`, `console.info`, `console.warn`, `console.error`, `console.clear`, uncaught errors, and unhandled promise rejections (capped at 200 lines).
- **Multiple saved projects & starter templates** stored locally in `localStorage` with 500ms debounced autosave.
- **Export & Unicode-safe sharing**: download a standalone `.html` file or share a link encoded in the URL hash (supports emoji and non-Latin scripts).
- **Light & dark themes**, draggable split panes (with keyboard arrow support), reduced-motion support, and a stacked mobile layout below `768px`.

## Security Decisions

- **Opaque-origin sandbox**: The preview `<iframe>` uses `sandbox="allow-scripts"` without `allow-same-origin`, preventing user code from reading `localStorage`, cookies, or `parent.document`.
- **Separate preview document**: `preview.html` is reloaded before every run and only executes code received from `parent` while `self.origin === 'null'`.
- **Validated `postMessage` & safe rendering**: The parent app checks `event.source === iframe.contentWindow` and `event.origin === 'null'`, and renders every console message via `textContent` (never `innerHTML`).
- **Click-to-run gate**: Shared and restored code never auto-runs on page load; you can inspect it first and click **Run preview**.
- **Strict CSP on `index.html`**: Restricts scripts to `'self'`, disables plugins (`object-src 'none'`), and locks `base-uri 'none'`.

## Known Limits

- An infinite loop in user JS can still freeze the preview tab's main thread (auto-run defaults to off to minimize this risk).
- Sandboxed code can still initiate outbound network requests from the browser unless restricted further.
- Browser `localStorage` and URL hashes have size limits (capped at 300 KB per project).

## Running Locally

Because ES modules require HTTP(S), serve the folder with any static server:

```bash
npx serve .
```

Then open the printed `http://localhost:...` URL in your browser.
