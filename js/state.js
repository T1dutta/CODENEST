/**
 * Central state store and starter templates for CodeNest.
 * Keeps active code, projects, and settings in one predictable place.
 */

export const MAX_TOTAL_CHARS = 300000;

export const TEMPLATES = [
  {
    id: 'greeting',
    name: 'Hello, CodeNest',
    description: 'Simple card with interactive button',
    html: `<main class="card">
  <h1>Tidy desk, clear mind.</h1>
  <p>Edit the HTML, CSS, or JS on the left and press <strong>Run</strong>.</p>
  <button id="greet-btn" type="button">Say hello</button>
</main>`,
    css: `body {
  margin: 0;
  min-height: 100vh;
  display: grid;
  place-items: center;
  background: #FAF8F5;
  color: #23252B;
  font-family: system-ui, -apple-system, sans-serif;
}

.card {
  max-width: 360px;
  padding: 28px;
  background: #FFFFFF;
  border: 1px solid #E5E0D7;
  border-radius: 12px;
  box-shadow: 0 4px 16px rgba(35, 37, 43, 0.06);
}

h1 {
  margin: 0 0 8px;
  font-size: 20px;
}

p {
  margin: 0 0 20px;
  color: #62666F;
  line-height: 1.5;
}

button {
  padding: 9px 16px;
  border: 0;
  border-radius: 8px;
  background: #5B5BD6;
  color: #FFFFFF;
  font-weight: 600;
  cursor: pointer;
}

button:hover {
  background: #4C4CC2;
}`,
    js: `const button = document.getElementById('greet-btn');
let clicks = 0;

button.addEventListener('click', () => {
  clicks += 1;
  button.textContent = clicks === 1 ? 'Clicked once' : \`Clicked \${clicks} times\`;
  console.log('Button clicked:', clicks);
});`,
  },
  {
    id: 'notes',
    name: 'Quick Scratchpad',
    description: 'Two-column responsive note layout',
    html: `<section class="board">
  <header>
    <h2>Study Notes</h2>
    <span class="tag">Week 4</span>
  </header>
  <div class="grid">
    <article class="note">
      <h3>Sandbox Isolation</h3>
      <p>Use <code>sandbox="allow-scripts"</code> without <code>allow-same-origin</code>.</p>
    </article>
    <article class="note">
      <h3>Debounced Save</h3>
      <p>Wait 500ms after typing stops before writing to localStorage.</p>
    </article>
  </div>
</section>`,
    css: `body {
  margin: 0;
  padding: 24px;
  background: #F6F4EF;
  color: #23252B;
  font-family: system-ui, sans-serif;
}

.board {
  max-width: 640px;
  margin: 0 auto;
}

header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
}

.tag {
  padding: 4px 10px;
  border-radius: 999px;
  background: #EAE8FF;
  color: #4545B8;
  font-size: 12px;
  font-weight: 600;
}

.grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 12px;
}

.note {
  padding: 16px;
  background: #FFFFFF;
  border: 1px solid #E5E0D7;
  border-radius: 10px;
}

.note h3 {
  margin: 0 0 6px;
  font-size: 15px;
}

.note p {
  margin: 0;
  color: #5A5E68;
  font-size: 14px;
  line-height: 1.5;
}`,
    js: `console.log('Loaded study notes:', document.querySelectorAll('.note').length);`,
  },
  {
    id: 'blank',
    name: 'Blank Sketch',
    description: 'Empty HTML, CSS, and JS canvas',
    html: `<h1>Hello world</h1>`,
    css: `body {
  font-family: system-ui, sans-serif;
  padding: 24px;
}`,
    js: `console.log('Ready');`,
  },
];

export function createId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `proj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function createProject({ id = createId(), name = 'Untitled sketch', html = '', css = '', js = '', updatedAt = Date.now() } = {}) {
  return { id, name, html, css, js, updatedAt };
}

export function getDefaultState() {
  const starter = TEMPLATES[0];
  const initialProject = createProject({
    name: starter.name,
    html: starter.html,
    css: starter.css,
    js: starter.js,
  });

  return {
    activeTab: 'html',
    activeProjectId: initialProject.id,
    projects: [initialProject],
    settings: {
      theme: 'light',
      autoRun: false,
      consoleCollapsed: false,
      editorFraction: 50,
      previewFraction: 68,
    },
  };
}

export function getActiveProject(state) {
  return state.projects.find((p) => p.id === state.activeProjectId) || state.projects[0];
}

export function getTotalCodeLength(project) {
  return (project.html?.length || 0) + (project.css?.length || 0) + (project.js?.length || 0);
}
