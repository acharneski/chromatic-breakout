import { themes, applyTheme } from '../themes.js';
import { createThemeSync } from '../src/color/themeSync.js';

const selectEl = document.getElementById('doc-theme-select');
const gridEl = document.getElementById('theme-swatch-grid');

let themeSync;

function updateUi(valid) {
  applyTheme(valid);
  const chosen = themes.find((t) => t.id === valid);
  if (chosen) {
    document.documentElement.style.colorScheme = chosen.colorScheme;
  }
  if (selectEl) selectEl.value = valid;
  if (gridEl) {
    for (const card of gridEl.querySelectorAll('.swatch-card')) {
      card.classList.toggle('active', card.dataset.themeId === valid);
    }
  }
}

function init() {
  if (selectEl) {
    selectEl.innerHTML = '';
    for (const t of themes) {
      const opt = document.createElement('option');
      opt.value = t.id;
      opt.textContent = `${t.label} (${t.colorScheme})`;
      selectEl.append(opt);
    }
    selectEl.addEventListener('change', (e) => {
      themeSync.select(e.target.value);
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
      card.addEventListener('click', () => themeSync.select(t.id));
      gridEl.append(card);
    }
  }

  themeSync = createThemeSync({
    gameId: 'chromatic-breakout',
    themes,
    legacyStorageKeys: ['chromatic-theme'],
    onApply: (themeId) => updateUi(themeId),
  });
}

init();
