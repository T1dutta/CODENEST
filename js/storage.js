/**
 * LocalStorage persistence module for CodeNest.
 * Handles debounced autosave (500ms), safe JSON parsing,
 * schema validation, and friendly error reporting.
 */

import { createProject, getDefaultState, MAX_TOTAL_CHARS } from './state.js';

const STORAGE_KEY = 'codenest.workspace.v1';
const AUTOSAVE_DELAY_MS = 500;
const MAX_STORED_BYTES = 1500000;
const VALID_TABS = new Set(['html', 'css', 'js']);
const VALID_THEMES = new Set(['light', 'dark']);

function clampNumber(val, min, max, fallback) {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.min(max, Math.max(min, val));
}

function validateProject(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const html = typeof raw.html === 'string' ? raw.html : '';
  const css = typeof raw.css === 'string' ? raw.css : '';
  const js = typeof raw.js === 'string' ? raw.js : '';

  if (html.length + css.length + js.length > MAX_TOTAL_CHARS) {
    return null;
  }

  return createProject({
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.slice(0, 64) : undefined,
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 60) : 'Untitled sketch',
    html,
    css,
    js,
    updatedAt: typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : Date.now(),
  });
}

export function loadState() {
  const fallback = getDefaultState();
  try {
    const rawText = localStorage.getItem(STORAGE_KEY);
    if (!rawText) {
      return { state: fallback, restored: false, error: null };
    }

    const parsed = JSON.parse(rawText);
    if (!parsed || typeof parsed !== 'object') {
      return { state: fallback, restored: false, error: 'Saved workspace looked corrupted, so a fresh one was loaded.' };
    }

    const projects = Array.isArray(parsed.projects)
      ? parsed.projects.map(validateProject).filter(Boolean).slice(0, 25)
      : [];

    if (projects.length === 0) {
      return { state: fallback, restored: false, error: null };
    }

    const activeTab = VALID_TABS.has(parsed.activeTab) ? parsed.activeTab : 'html';
    const hasActive = projects.some((p) => p.id === parsed.activeProjectId);
    const activeProjectId = hasActive ? parsed.activeProjectId : projects[0].id;

    const rawSettings = parsed.settings && typeof parsed.settings === 'object' ? parsed.settings : {};
    const settings = {
      theme: VALID_THEMES.has(rawSettings.theme) ? rawSettings.theme : 'light',
      autoRun: typeof rawSettings.autoRun === 'boolean' ? rawSettings.autoRun : false,
      consoleCollapsed: typeof rawSettings.consoleCollapsed === 'boolean' ? rawSettings.consoleCollapsed : false,
      editorFraction: clampNumber(rawSettings.editorFraction, 25, 75, 50),
      previewFraction: clampNumber(rawSettings.previewFraction, 30, 85, 68),
    };

    return {
      state: { activeTab, activeProjectId, projects, settings },
      restored: true,
      error: null,
    };
  } catch {
    return {
      state: fallback,
      restored: false,
      error: 'Could not read saved data from this browser.',
    };
  }
}

export function saveStateNow(state) {
  try {
    const serialized = JSON.stringify(state);
    if (serialized.length > MAX_STORED_BYTES) {
      return { ok: false, message: 'Project is too large to autosave in browser storage.' };
    }
    localStorage.setItem(STORAGE_KEY, serialized);
    return { ok: true, message: 'Saved just now' };
  } catch (err) {
    if (err && err.name === 'QuotaExceededError') {
      return { ok: false, message: 'Browser storage is full — export your HTML to keep a copy.' };
    }
    return { ok: false, message: 'Autosave unavailable in this browser mode.' };
  }
}

export function createAutosaver({ onSaving, onSaved }) {
  let timerId = null;

  function schedule(state) {
    if (onSaving) onSaving();
    clearTimeout(timerId);
    timerId = setTimeout(() => {
      const result = saveStateNow(state);
      if (onSaved) onSaved(result);
    }, AUTOSAVE_DELAY_MS);
  }

  function flush(state) {
    clearTimeout(timerId);
    const result = saveStateNow(state);
    if (onSaved) onSaved(result);
    return result;
  }

  function cancel() {
    clearTimeout(timerId);
  }

  return { schedule, flush, cancel };
}
