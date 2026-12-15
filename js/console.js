/**
 * Console panel module for CodeNest.
 * Renders log, info, warn, and error entries safely with textContent
 * and keeps at most the last 200 entries.
 */

const MAX_LOG_LINES = 200;

export function createConsole({ listEl, emptyEl, countEl, bodyEl, clearBtn, toggleBtn, outputColumn, onToggleCollapse }) {
  const entries = [];

  function updateSummary() {
    const count = entries.length;
    const hasErrors = entries.some((entry) => entry.level === 'error');
    countEl.textContent = String(count);
    countEl.dataset.hasErrors = String(hasErrors);
    emptyEl.hidden = count > 0;
    listEl.hidden = count === 0;
  }

  function addEntry({ level = 'log', message = '' }) {
    if (entries.length >= MAX_LOG_LINES) {
      entries.shift();
      if (listEl.firstElementChild) {
        listEl.firstElementChild.remove();
      }
    }

    entries.push({ level, message });

    const li = document.createElement('li');
    li.className = 'console-entry';
    li.dataset.level = level;

    const tag = document.createElement('span');
    tag.className = 'console-level-tag';
    tag.textContent = level;

    const msg = document.createElement('span');
    msg.className = 'console-message';
    msg.textContent = message;

    li.appendChild(tag);
    li.appendChild(msg);
    listEl.appendChild(li);

    updateSummary();
    bodyEl.scrollTop = bodyEl.scrollHeight;
  }

  function clear() {
    entries.length = 0;
    listEl.replaceChildren();
    updateSummary();
  }

  function setCollapsed(collapsed) {
    const isCollapsed = Boolean(collapsed);
    outputColumn.dataset.consoleCollapsed = String(isCollapsed);
    toggleBtn.setAttribute('aria-expanded', String(!isCollapsed));
    toggleBtn.setAttribute('aria-label', isCollapsed ? 'Expand console' : 'Collapse console');
    toggleBtn.title = isCollapsed ? 'Expand console' : 'Collapse console';

    const svg = toggleBtn.querySelector('svg');
    if (svg) {
      svg.style.transform = isCollapsed ? 'rotate(180deg)' : '';
    }
  }

  clearBtn.addEventListener('click', clear);

  toggleBtn.addEventListener('click', () => {
    const currentlyCollapsed = outputColumn.dataset.consoleCollapsed === 'true';
    const next = !currentlyCollapsed;
    setCollapsed(next);
    if (onToggleCollapse) onToggleCollapse(next);
  });

  updateSummary();

  return {
    addEntry,
    clear,
    setCollapsed,
  };
}
