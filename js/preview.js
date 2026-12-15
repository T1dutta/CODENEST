/**
 * Sandboxed preview runner for CodeNest.
 * Reloads preview.html before each run, injects a console/error bridge,
 * and validates postMessage replies from the opaque-origin iframe.
 */

const BRIDGE_SCRIPT = `<script>
(function () {
  if (self.origin !== 'null') return;
  var SOURCE = 'codenest-preview';
  var MAX_ARGS_CHARS = 8000;

  function formatValue(val, depth, seen) {
    if (val === null) return 'null';
    if (val === undefined) return 'undefined';
    var type = typeof val;
    if (type === 'string') return val;
    if (type === 'number' || type === 'boolean' || type === 'bigint') return String(val);
    if (type === 'symbol') return val.toString();
    if (type === 'function') return '[Function' + (val.name ? ': ' + val.name : '') + ']';
    if (val instanceof Error) {
      return val.name + ': ' + val.message;
    }
    if (depth > 2) return '[Object]';

    if (!seen) seen = [];
    if (seen.indexOf(val) !== -1) return '[Circular]';
    seen.push(val);

    try {
      if (Array.isArray(val)) {
        var items = [];
        var limit = Math.min(val.length, 50);
        for (var i = 0; i < limit; i += 1) {
          items.push(formatValue(val[i], depth + 1, seen));
        }
        if (val.length > limit) items.push('... (' + (val.length - limit) + ' more)');
        return '[' + items.join(', ') + ']';
      }
      if (typeof Element !== 'undefined' && val instanceof Element) {
        return '<' + val.tagName.toLowerCase() + (val.id ? '#' + val.id : '') + '>';
      }
      var keys = Object.keys(val);
      var pairs = [];
      var maxKeys = Math.min(keys.length, 30);
      for (var k = 0; k < maxKeys; k += 1) {
        var key = keys[k];
        pairs.push(key + ': ' + formatValue(val[key], depth + 1, seen));
      }
      if (keys.length > maxKeys) pairs.push('...');
      return '{' + pairs.join(', ') + '}';
    } catch (err) {
      return Object.prototype.toString.call(val);
    }
  }

  function send(level, text) {
    var safeText = String(text);
    if (safeText.length > MAX_ARGS_CHARS) {
      safeText = safeText.slice(0, MAX_ARGS_CHARS) + '… (truncated)';
    }
    try {
      parent.postMessage({ source: SOURCE, type: 'console', level: level, message: safeText }, '*');
    } catch (_) {
      // Ignore postMessage failures if detached
    }
  }

  ['log', 'info', 'warn', 'error'].forEach(function (level) {
    var original = console[level];
    console[level] = function () {
      var parts = [];
      for (var i = 0; i < arguments.length; i += 1) {
        parts.push(formatValue(arguments[i], 0));
      }
      send(level, parts.join(' '));
      if (typeof original === 'function') {
        original.apply(console, arguments);
      }
    };
  });

  var originalClear = console.clear;
  console.clear = function () {
    send('clear', '');
    if (typeof originalClear === 'function') {
      originalClear.apply(console);
    }
  };

  window.addEventListener('error', function (event) {
    var msg = event.message || 'Uncaught error';
    if (event.error && event.error.name && msg.indexOf(event.error.name) === -1) {
      msg = event.error.name + ': ' + msg;
    }
    if (event.lineno) {
      msg += ' (line ' + event.lineno + (event.colno ? ':' + event.colno : '') + ')';
    }
    send('error', msg);
  });

  window.addEventListener('unhandledrejection', function (event) {
    var reason = event.reason;
    var msg = reason instanceof Error
      ? reason.name + ': ' + reason.message
      : formatValue(reason, 0);
    send('error', 'Unhandled Promise Rejection: ' + msg);
  });
})();
<\\/script>`.replace('<\\/script>', '</' + 'script>');

function escapeStyleContent(css) {
  return String(css || '').replace(/<\/style/gi, '<\\/style');
}

function escapeScriptContent(js) {
  return String(js || '').replace(/<\/script/gi, '<\\/script');
}

export function buildPreviewDocument({ html, css, js }) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  ${BRIDGE_SCRIPT}
  <style>
${escapeStyleContent(css)}
  </style>
</head>
<body>
${String(html || '')}
  <script>${escapeScriptContent(js)}
  </script>
</body>
</html>`;
}

export function buildStandaloneDocument({ title = 'CodeNest Export', html, css, js }) {
  const safeTitle = String(title)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${safeTitle}</title>
  <style>
${escapeStyleContent(css)}
  </style>
</head>
<body>
${String(html || '')}
  <script>${escapeScriptContent(js)}
  </script>
</body>
</html>
`;
}

export function createPreviewRunner({ iframe, statusEl, gateEl, onConsoleMessage, onClearConsole }) {
  let runCounter = 0;

  window.addEventListener('message', (event) => {
    if (event.source !== iframe.contentWindow) return;
    if (event.origin !== 'null') return;
    const payload = event.data;
    if (!payload || typeof payload !== 'object' || payload.source !== 'codenest-preview') return;
    if (payload.type !== 'console') return;

    if (payload.level === 'clear') {
      onClearConsole();
      return;
    }

    const allowedLevels = new Set(['log', 'info', 'warn', 'error']);
    const level = allowedLevels.has(payload.level) ? payload.level : 'log';
    const message = typeof payload.message === 'string' ? payload.message : String(payload.message ?? '');
    onConsoleMessage({ level, message });
  });

  function showGate(title, description) {
    const titleEl = gateEl.querySelector('#preview-gate-title');
    const descEl = gateEl.querySelector('#preview-gate-desc');
    if (titleEl && title) titleEl.textContent = title;
    if (descEl && description) descEl.textContent = description;
    gateEl.hidden = false;
    statusEl.textContent = 'Paused';
  }

  function hideGate() {
    gateEl.hidden = true;
  }

  function run(project) {
    hideGate();
    onClearConsole();

    const currentRun = ++runCounter;
    const doc = buildPreviewDocument(project);
    statusEl.textContent = 'Running…';

    const handleLoad = () => {
      iframe.removeEventListener('load', handleLoad);
      if (currentRun !== runCounter) return;
      if (!iframe.contentWindow) return;

      iframe.contentWindow.postMessage({ type: 'run', code: doc }, '*');
      statusEl.textContent = 'Updated just now';
    };

    iframe.addEventListener('load', handleLoad);
    // Force a clean reload of preview.html so every run gets a fresh sandbox document
    iframe.src = `preview.html?r=${currentRun}`;
  }

  return {
    run,
    showGate,
    hideGate,
  };
}
