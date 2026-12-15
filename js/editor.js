/**
 * Accessible code editor module for CodeNest.
 * Manages HTML/CSS/JS tabs, synced line numbers, 2-space Tab indentation,
 * Shift+Tab outdenting, and Esc-then-Tab keyboard focus escape.
 */

const TAB_SIZE = 2;
const INDENT = ' '.repeat(TAB_SIZE);
const TAB_LABELS = {
  html: 'HTML code editor',
  css: 'CSS code editor',
  js: 'JavaScript code editor',
};

export function createEditor({
  tabButtons,
  editorPanel,
  textarea,
  lineNumbersEl,
  cursorPosEl,
  labelEl,
  getCode,
  getActiveTab,
  onTabChange,
  onCodeChange,
}) {
  let renderedLineCount = 0;
  let escArmed = false;

  function updateLineNumbers() {
    const value = textarea.value;
    let count = 1;
    for (let i = 0; i < value.length; i += 1) {
      if (value.charCodeAt(i) === 10) count += 1;
    }

    if (count !== renderedLineCount) {
      const fragment = document.createDocumentFragment();
      for (let line = 1; line <= count; line += 1) {
        const div = document.createElement('div');
        div.textContent = String(line);
        fragment.appendChild(div);
      }
      lineNumbersEl.replaceChildren(fragment);
      renderedLineCount = count;
    }

    lineNumbersEl.scrollTop = textarea.scrollTop;
  }

  function updateCursorPos() {
    const pos = textarea.selectionStart || 0;
    const before = textarea.value.slice(0, pos);
    const lines = before.split('\n');
    const line = lines.length;
    const col = lines[lines.length - 1].length + 1;
    cursorPosEl.textContent = `Ln ${line}, Col ${col}`;
  }

  function syncFromState() {
    const activeTab = getActiveTab();
    const code = getCode(activeTab);

    tabButtons.forEach((btn) => {
      const isSelected = btn.dataset.tab === activeTab;
      btn.setAttribute('aria-selected', String(isSelected));
      btn.tabIndex = isSelected ? 0 : -1;
      if (isSelected) {
        editorPanel.setAttribute('aria-labelledby', btn.id);
      }
    });

    labelEl.textContent = TAB_LABELS[activeTab] || 'Code editor';
    if (textarea.value !== code) {
      textarea.value = code;
    }

    renderedLineCount = 0;
    updateLineNumbers();
    updateCursorPos();
  }

  function setTab(nextTab, { focusEditor = false } = {}) {
    if (!TAB_LABELS[nextTab]) return;
    onTabChange(nextTab);
    syncFromState();
    if (focusEditor) {
      textarea.focus();
    }
  }

  function handleTabIndent(shiftKey) {
    const value = textarea.value;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;

    // Single caret without selection: insert 2 spaces unless Shift+Tab
    if (start === end && !shiftKey) {
      const nextValue = value.slice(0, start) + INDENT + value.slice(end);
      textarea.value = nextValue;
      textarea.selectionStart = textarea.selectionEnd = start + TAB_SIZE;
      emitInput();
      return;
    }

    // Line-based indent/outdent for selections or Shift+Tab
    const lineStart = value.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
    const selectionEndsAtNewline = end > start && value[end - 1] === '\n';
    const blockEndIndex = selectionEndsAtNewline ? end - 1 : end;
    const nextNewline = value.indexOf('\n', blockEndIndex);
    const lineEnd = nextNewline === -1 ? value.length : nextNewline;

    const block = value.slice(lineStart, lineEnd);
    const lines = block.split('\n');
    let firstLineDelta = 0;
    let totalDelta = 0;

    const updatedLines = lines.map((line, index) => {
      if (!shiftKey) {
        if (index === 0) firstLineDelta = TAB_SIZE;
        totalDelta += TAB_SIZE;
        return INDENT + line;
      }

      let removed = 0;
      if (line.startsWith(INDENT)) {
        removed = TAB_SIZE;
      } else if (line.startsWith(' ') || line.startsWith('\t')) {
        removed = 1;
      }
      if (index === 0) firstLineDelta = -removed;
      totalDelta -= removed;
      return line.slice(removed);
    });

    const replacement = updatedLines.join('\n');
    textarea.value = value.slice(0, lineStart) + replacement + value.slice(lineEnd);

    const newStart = Math.max(lineStart, start + firstLineDelta);
    const newEnd = Math.max(newStart, end + totalDelta);
    textarea.selectionStart = newStart;
    textarea.selectionEnd = newEnd;
    emitInput();
  }

  function emitInput() {
    updateLineNumbers();
    updateCursorPos();
    onCodeChange(getActiveTab(), textarea.value);
  }

  // Tablist click & arrow key navigation
  tabButtons.forEach((btn, index) => {
    btn.addEventListener('click', () => {
      setTab(btn.dataset.tab, { focusEditor: true });
    });

    btn.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'Home' || e.key === 'End') {
        e.preventDefault();
        let nextIndex = index;
        if (e.key === 'ArrowRight') nextIndex = (index + 1) % tabButtons.length;
        if (e.key === 'ArrowLeft') nextIndex = (index - 1 + tabButtons.length) % tabButtons.length;
        if (e.key === 'Home') nextIndex = 0;
        if (e.key === 'End') nextIndex = tabButtons.length - 1;
        const nextBtn = tabButtons[nextIndex];
        setTab(nextBtn.dataset.tab);
        nextBtn.focus();
      }
    });
  });

  // Textarea listeners
  textarea.addEventListener('input', () => {
    escArmed = false;
    emitInput();
  });

  textarea.addEventListener('scroll', () => {
    lineNumbersEl.scrollTop = textarea.scrollTop;
  });

  textarea.addEventListener('click', () => {
    escArmed = false;
    updateCursorPos();
  });

  textarea.addEventListener('keyup', updateCursorPos);

  textarea.addEventListener('blur', () => {
    escArmed = false;
  });

  textarea.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      escArmed = true;
      return;
    }

    if (e.key === 'Tab') {
      if (escArmed) {
        // Allow native Tab navigation out of the textarea
        escArmed = false;
        return;
      }
      e.preventDefault();
      handleTabIndent(e.shiftKey);
      return;
    }

    escArmed = false;
  });

  syncFromState();

  return {
    syncFromState,
    setTab,
    focus: () => textarea.focus(),
  };
}
