/**
 * Main entry point for CodeNest.
 * Connects state, editor, sandboxed preview, console, storage, share,
 * split-pane resizing, project management, and keyboard shortcuts.
 */

import {
  createProject,
  getActiveProject,
  getTotalCodeLength,
  MAX_TOTAL_CHARS,
  TEMPLATES,
} from './state.js';
import { createEditor } from './editor.js';
import { createPreviewRunner } from './preview.js';
import { createConsole } from './console.js';
import { createAutosaver, loadState } from './storage.js';
import { decodeShareHash, downloadProjectAsHtml, encodeShareUrl } from './share.js';

const AUTORUN_DELAY_MS = 650;

function init() {
  const loaded = loadState();
  const state = loaded.state;
  const shareResult = decodeShareHash(window.location.hash);

  let loadedFromShare = false;
  if (shareResult.found && shareResult.project) {
    state.projects.unshift(shareResult.project);
    state.activeProjectId = shareResult.project.id;
    loadedFromShare = true;
  }

  // DOM references
  const workspaceEl = document.getElementById('workspace');
  const outputColumnEl = document.getElementById('output-column');
  const saveStatusEl = document.getElementById('save-status');
  const currentProjectNameEl = document.getElementById('current-project-name');

  const runBtn = document.getElementById('run-btn');
  const rerunBtn = document.getElementById('rerun-btn');
  const autoRunToggle = document.getElementById('autorun-toggle');
  const shareBtn = document.getElementById('share-btn');
  const downloadBtn = document.getElementById('download-btn');
  const themeBtn = document.getElementById('theme-btn');
  const sunIcon = document.getElementById('theme-icon-sun');
  const moonIcon = document.getElementById('theme-icon-moon');
  const shortcutsBtn = document.getElementById('shortcuts-btn');

  const projectMenuBtn = document.getElementById('project-menu-btn');
  const projectMenuEl = document.getElementById('project-menu');
  const projectListEl = document.getElementById('project-list');
  const templateListEl = document.getElementById('template-list');
  const newProjectBtn = document.getElementById('new-project-btn');
  const renameProjectBtn = document.getElementById('rename-project-btn');

  const shareModal = document.getElementById('share-modal');
  const shareUrlInput = document.getElementById('share-url-input');
  const copyShareBtn = document.getElementById('copy-share-btn');

  const renameModal = document.getElementById('rename-modal');
  const renameForm = document.getElementById('rename-form');
  const renameInput = document.getElementById('rename-input');

  const shortcutsModal = document.getElementById('shortcuts-modal');
  const toastEl = document.getElementById('toast');

  const previewGateEl = document.getElementById('preview-gate');
  const previewGateRunBtn = document.getElementById('preview-gate-run');

  let toastTimer = null;
  let autoRunTimer = null;
  let lastModalTrigger = null;

  function showToast(message, tone = 'info') {
    clearTimeout(toastTimer);
    toastEl.textContent = message;
    toastEl.dataset.tone = tone;
    toastEl.hidden = false;
    toastTimer = setTimeout(() => {
      toastEl.hidden = true;
    }, 3000);
  }

  function setSaveStatus(text, tone = 'idle') {
    saveStatusEl.textContent = text;
    saveStatusEl.dataset.tone = tone;
  }

  function applyTheme(theme) {
    const resolved = theme === 'dark' ? 'dark' : 'light';
    state.settings.theme = resolved;
    document.documentElement.dataset.theme = resolved;
    const isDark = resolved === 'dark';
    sunIcon.hidden = !isDark;
    moonIcon.hidden = isDark;
    themeBtn.setAttribute('aria-label', isDark ? 'Switch to light theme' : 'Switch to dark theme');
  }

  function applySplitSizes() {
    workspaceEl.style.setProperty('--editor-fraction', `${state.settings.editorFraction}%`);
    outputColumnEl.style.setProperty('--preview-fraction', `${state.settings.previewFraction}%`);

    const vSplit = document.getElementById('split-vertical');
    const hSplit = document.getElementById('split-horizontal');
    if (vSplit) vSplit.setAttribute('aria-valuenow', String(Math.round(state.settings.editorFraction)));
    if (hSplit) hSplit.setAttribute('aria-valuenow', String(Math.round(state.settings.previewFraction)));
  }

  const autosaver = createAutosaver({
    onSaving: () => setSaveStatus('Saving…', 'saving'),
    onSaved: (result) => {
      setSaveStatus(result.message, result.ok ? 'idle' : 'error');
    },
  });

  const consolePanel = createConsole({
    listEl: document.getElementById('console-list'),
    emptyEl: document.getElementById('console-empty'),
    countEl: document.getElementById('console-count'),
    bodyEl: document.getElementById('console-body'),
    clearBtn: document.getElementById('console-clear-btn'),
    toggleBtn: document.getElementById('console-toggle-btn'),
    outputColumn: outputColumnEl,
    onToggleCollapse: (collapsed) => {
      state.settings.consoleCollapsed = collapsed;
      autosaver.flush(state);
    },
  });

  const previewRunner = createPreviewRunner({
    iframe: document.getElementById('preview'),
    statusEl: document.getElementById('preview-status'),
    gateEl: previewGateEl,
    onConsoleMessage: (entry) => consolePanel.addEntry(entry),
    onClearConsole: () => consolePanel.clear(),
  });

  function runActiveProject() {
    clearTimeout(autoRunTimer);
    previewRunner.run(getActiveProject(state));
  }

  const editor = createEditor({
    tabButtons: Array.from(document.querySelectorAll('.tab-btn')),
    editorPanel: document.getElementById('editor-panel'),
    textarea: document.getElementById('code-input'),
    lineNumbersEl: document.getElementById('line-numbers'),
    cursorPosEl: document.getElementById('cursor-pos'),
    labelEl: document.getElementById('code-input-label'),
    getActiveTab: () => state.activeTab,
    getCode: (tab) => getActiveProject(state)[tab] || '',
    onTabChange: (nextTab) => {
      state.activeTab = nextTab;
      autosaver.schedule(state);
    },
    onCodeChange: (tab, nextValue) => {
      const project = getActiveProject(state);
      const previous = project[tab];
      project[tab] = nextValue;

      if (getTotalCodeLength(project) > MAX_TOTAL_CHARS) {
        project[tab] = previous;
        editor.syncFromState();
        showToast('Project reached the 300 KB editor size limit.', 'error');
        return;
      }

      project.updatedAt = Date.now();
      autosaver.schedule(state);

      if (state.settings.autoRun) {
        clearTimeout(autoRunTimer);
        autoRunTimer = setTimeout(() => {
          previewRunner.run(getActiveProject(state));
        }, AUTORUN_DELAY_MS);
      }
    },
  });

  function renderProjectMenu() {
    const active = getActiveProject(state);
    currentProjectNameEl.textContent = active.name;

    const projectFrag = document.createDocumentFragment();
    state.projects.forEach((proj) => {
      const row = document.createElement('div');
      row.className = 'menu-item-row';

      const selectBtn = document.createElement('button');
      selectBtn.type = 'button';
      selectBtn.className = 'menu-item';
      if (proj.id === active.id) {
        selectBtn.setAttribute('aria-current', 'true');
      }

      const titleSpan = document.createElement('span');
      titleSpan.textContent = proj.name;
      selectBtn.appendChild(titleSpan);

      selectBtn.addEventListener('click', () => {
        state.activeProjectId = proj.id;
        editor.syncFromState();
        renderProjectMenu();
        closeProjectMenu();
        autosaver.flush(state);
        if (state.settings.autoRun) {
          runActiveProject();
        } else {
          consolePanel.clear();
          previewRunner.showGate(
            `"${proj.name}" loaded`,
            'Click Run preview when you are ready to run this project.'
          );
        }
      });

      row.appendChild(selectBtn);

      if (state.projects.length > 1) {
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn btn-ghost btn-sm btn-icon';
        delBtn.setAttribute('aria-label', `Delete ${proj.name}`);
        delBtn.title = `Delete ${proj.name}`;
        delBtn.textContent = '×';
        delBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          const idx = state.projects.findIndex((item) => item.id === proj.id);
          if (idx === -1) return;
          state.projects.splice(idx, 1);
          if (state.activeProjectId === proj.id) {
            state.activeProjectId = state.projects[0].id;
            editor.syncFromState();
            consolePanel.clear();
            previewRunner.showGate(
              `"${state.projects[0].name}" loaded`,
              'Click Run preview when you are ready to run this project.'
            );
          }
          renderProjectMenu();
          autosaver.flush(state);
          showToast(`Deleted "${proj.name}"`);
        });
        row.appendChild(delBtn);
      }

      projectFrag.appendChild(row);
    });
    projectListEl.replaceChildren(projectFrag);

    const templateFrag = document.createDocumentFragment();
    TEMPLATES.forEach((tpl) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'menu-item';

      const nameSpan = document.createElement('span');
      nameSpan.textContent = tpl.name;
      const descSpan = document.createElement('span');
      descSpan.className = 'menu-item-sub';
      descSpan.textContent = tpl.description;

      btn.appendChild(nameSpan);
      btn.appendChild(descSpan);

      btn.addEventListener('click', () => {
        const created = createProject({
          name: tpl.name,
          html: tpl.html,
          css: tpl.css,
          js: tpl.js,
        });
        state.projects.unshift(created);
        state.activeProjectId = created.id;
        editor.syncFromState();
        renderProjectMenu();
        closeProjectMenu();
        autosaver.flush(state);
        runActiveProject();
        showToast(`Created from "${tpl.name}"`);
      });

      templateFrag.appendChild(btn);
    });
    templateListEl.replaceChildren(templateFrag);
  }

  function openProjectMenu() {
    renderProjectMenu();
    projectMenuEl.hidden = false;
    projectMenuBtn.setAttribute('aria-expanded', 'true');
  }

  function closeProjectMenu() {
    projectMenuEl.hidden = true;
    projectMenuBtn.setAttribute('aria-expanded', 'false');
  }

  function openModal(modal, triggerEl, focusEl) {
    lastModalTrigger = triggerEl || document.activeElement;
    modal.hidden = false;
    if (focusEl) focusEl.focus();
  }

  function closeModal(modal) {
    if (modal.hidden) return;
    modal.hidden = true;
    if (lastModalTrigger && typeof lastModalTrigger.focus === 'function') {
      lastModalTrigger.focus();
    }
    lastModalTrigger = null;
  }

  function closeAllModals() {
    [shareModal, renameModal, shortcutsModal].forEach((modal) => {
      if (!modal.hidden) closeModal(modal);
    });
  }

  // Splitters (mouse/touch drag + keyboard arrows)
  function setupSplitter(splitterEl, orientation) {
    let dragging = false;

    const updateFromClientPos = (clientX, clientY) => {
      if (orientation === 'vertical') {
        const rect = workspaceEl.getBoundingClientRect();
        if (rect.width <= 0) return;
        const pct = ((clientX - rect.left) / rect.width) * 100;
        state.settings.editorFraction = Math.min(75, Math.max(25, pct));
      } else {
        const rect = outputColumnEl.getBoundingClientRect();
        if (rect.height <= 0) return;
        const pct = ((clientY - rect.top) / rect.height) * 100;
        state.settings.previewFraction = Math.min(85, Math.max(30, pct));
      }
      applySplitSizes();
    };

    splitterEl.addEventListener('pointerdown', (e) => {
      if (window.matchMedia('(max-width: 768px)').matches) return;
      dragging = true;
      splitterEl.classList.add('is-dragging');
      splitterEl.setPointerCapture(e.pointerId);
      document.getElementById('preview').style.pointerEvents = 'none';
    });

    splitterEl.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      updateFromClientPos(e.clientX, e.clientY);
    });

    const endDrag = () => {
      if (!dragging) return;
      dragging = false;
      splitterEl.classList.remove('is-dragging');
      document.getElementById('preview').style.pointerEvents = '';
      autosaver.flush(state);
    };

    splitterEl.addEventListener('pointerup', endDrag);
    splitterEl.addEventListener('pointercancel', endDrag);

    splitterEl.addEventListener('keydown', (e) => {
      const step = e.shiftKey ? 5 : 2;
      if (orientation === 'vertical' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        e.preventDefault();
        const delta = e.key === 'ArrowLeft' ? -step : step;
        state.settings.editorFraction = Math.min(75, Math.max(25, state.settings.editorFraction + delta));
        applySplitSizes();
        autosaver.schedule(state);
      } else if (orientation === 'horizontal' && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
        e.preventDefault();
        const delta = e.key === 'ArrowUp' ? -step : step;
        state.settings.previewFraction = Math.min(85, Math.max(30, state.settings.previewFraction + delta));
        applySplitSizes();
        autosaver.schedule(state);
      }
    });
  }

  // Event wiring
  runBtn.addEventListener('click', runActiveProject);
  rerunBtn.addEventListener('click', runActiveProject);
  previewGateRunBtn.addEventListener('click', runActiveProject);

  autoRunToggle.checked = state.settings.autoRun;
  autoRunToggle.addEventListener('change', () => {
    state.settings.autoRun = autoRunToggle.checked;
    autosaver.flush(state);
    if (state.settings.autoRun && previewGateEl.hidden) {
      runActiveProject();
    }
  });

  themeBtn.addEventListener('click', () => {
    applyTheme(state.settings.theme === 'dark' ? 'light' : 'dark');
    autosaver.flush(state);
  });

  downloadBtn.addEventListener('click', () => {
    downloadProjectAsHtml(getActiveProject(state));
    showToast('Downloaded single HTML file');
  });

  shareBtn.addEventListener('click', () => {
    const result = encodeShareUrl(getActiveProject(state));
    if (!result.ok) {
      showToast(result.error, 'error');
      return;
    }
    shareUrlInput.value = result.url;
    openModal(shareModal, shareBtn, shareUrlInput);
    shareUrlInput.select();
  });

  copyShareBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(shareUrlInput.value);
      showToast('Share link copied to clipboard');
    } catch {
      shareUrlInput.select();
      showToast('Select and copy the link from the box');
    }
  });

  projectMenuBtn.addEventListener('click', () => {
    if (projectMenuEl.hidden) {
      openProjectMenu();
    } else {
      closeProjectMenu();
    }
  });

  newProjectBtn.addEventListener('click', () => {
    const num = state.projects.length + 1;
    const created = createProject({
      name: `Sketch ${num}`,
      html: '<h1>New sketch</h1>',
      css: 'body {\n  font-family: system-ui, sans-serif;\n  padding: 24px;\n}',
      js: '',
    });
    state.projects.unshift(created);
    state.activeProjectId = created.id;
    editor.syncFromState();
    renderProjectMenu();
    closeProjectMenu();
    autosaver.flush(state);
    runActiveProject();
    editor.focus();
  });

  renameProjectBtn.addEventListener('click', () => {
    closeProjectMenu();
    renameInput.value = getActiveProject(state).name;
    openModal(renameModal, projectMenuBtn, renameInput);
    renameInput.select();
  });

  renameForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const trimmed = renameInput.value.trim();
    if (!trimmed) return;
    const active = getActiveProject(state);
    active.name = trimmed.slice(0, 60);
    active.updatedAt = Date.now();
    renderProjectMenu();
    autosaver.flush(state);
    closeModal(renameModal);
    showToast('Project renamed');
  });

  shortcutsBtn.addEventListener('click', () => {
    openModal(shortcutsModal, shortcutsBtn, shortcutsModal.querySelector('[data-close-modal]'));
  });

  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetId = btn.getAttribute('data-close-modal');
      const modal = document.getElementById(targetId);
      if (modal) closeModal(modal);
    });
  });

  [shareModal, renameModal, shortcutsModal].forEach((modal) => {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeModal(modal);
    });
  });

  document.addEventListener('click', (e) => {
    if (!projectMenuEl.hidden && !projectMenuEl.contains(e.target) && !projectMenuBtn.contains(e.target)) {
      closeProjectMenu();
    }
  });

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      runActiveProject();
      return;
    }

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      const result = autosaver.flush(state);
      showToast(result.ok ? 'Saved just now' : result.message, result.ok ? 'info' : 'error');
      return;
    }

    if (e.key === 'Escape') {
      if (!projectMenuEl.hidden) {
        closeProjectMenu();
        projectMenuBtn.focus();
      }
      closeAllModals();
    }
  });

  // Initial render
  applyTheme(state.settings.theme);
  applySplitSizes();
  consolePanel.setCollapsed(state.settings.consoleCollapsed);
  renderProjectMenu();
  editor.syncFromState();
  setupSplitter(document.getElementById('split-vertical'), 'vertical');
  setupSplitter(document.getElementById('split-horizontal'), 'horizontal');

  if (loaded.error) {
    showToast(loaded.error, 'error');
  }

  if (shareResult.found && shareResult.error) {
    showToast(shareResult.error, 'error');
  }

  // Never auto-run shared or restored code
  if (loadedFromShare) {
    autosaver.flush(state);
    history.replaceState(null, '', window.location.pathname + window.location.search);
    previewRunner.showGate(
      'Shared project ready to review',
      'Shared code never runs automatically. Inspect it on the left, then click Run preview.'
    );
  } else if (loaded.restored) {
    setSaveStatus('Saved just now');
    previewRunner.showGate(
      'Saved workspace restored',
      'Click Run preview whenever you are ready to run your saved code.'
    );
  } else {
    autosaver.flush(state);
    runActiveProject();
  }
}

init();
