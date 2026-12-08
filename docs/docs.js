import { themes, defaultTheme, applyTheme } from '../themes.js';

const selectEl = document.getElementById('doc-theme-select');
const gridEl = document.getElementById('theme-swatch-grid');

function setActiveTheme(id) {
  const valid = themes.some((t) => t.id === id) ? id : defaultTheme;
  applyTheme(valid);
  const chosen = themes.find((t) => t.id === valid);
  if (chosen) {
    document.documentElement.style.colorScheme = chosen.colorScheme;
  }
  try {
    localStorage.setItem('chromatic-theme', valid);
  } catch {
    // Ignore storage errors in restricted contexts
  }
  if (selectEl) selectEl.value = valid;
  if (gridEl) {
    for (const card of gridEl.querySelectorAll('.swatch-card')) {
      card.classList.toggle('active', card.dataset.themeId === valid);
    }
  }
}

function init() {
  let saved = defaultTheme;
  try {
    saved = localStorage.getItem('chromatic-theme') || defaultTheme;
  } catch {
    saved = defaultTheme;
  }

  if (selectEl) {
    selectEl.innerHTML = '';
    for (const t of themes) {
      const opt = document.createElement('option');
      opt.value = t.id;
      opt.textContent = `${t.label} (${t.colorScheme})`;
      selectEl.append(opt);
    }
    selectEl.addEventListener('change', (e) => {
      setActiveTheme(e.target.value);
    });
  }

  if (gridEl) {
    gridEl.innerHTML = '';
    for (const t of themes) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'swatch-card';
      card.dataset.themeId = t.id;

      const head = document.createElement('div');
      head.className = 'swatch-card-head';
      const name = document.createElement('span');
      name.textContent = t.label;
      const scheme = document.createElement('span');
      scheme.className = 'swatch-scheme';
      scheme.textContent = t.colorScheme;
      head.append(name, scheme);

      const bar = document.createElement('div');
      bar.className = 'swatch-bar';
      for (const key of ['canvas', 'surface', 'text', 'brand', 'accent']) {
        const chip = document.createElement('i');
        chip.style.background = t.swatches[key];
        bar.append(chip);
      }

      card.append(head, bar);
      card.addEventListener('click', () => setActiveTheme(t.id));
      gridEl.append(card);
    }
  }

  setActiveTheme(saved);
}

init();
