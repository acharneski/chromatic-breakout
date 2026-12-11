(() => {
  try {
    const localIds = new Set([
      'mainMenu',
      'newGame',
      'hardcoreMode',
      'synthwave',
      'hydroZone',
      'jungleBiome',
      'questLog',
      'powerUp',
      'rosewood',
      'amberCrt',
      'solstice',
    ]);
    const lightSet = new Set([
      'newGame',
      'questLog',
      'powerUp',
      'rainbowRoad',
      'light',
      'paper',
      'ivory',
      'classic',
      'terracotta',
      'ochrePaper',
      'matcha',
      'solarpunk',
      'sakura',
    ]);
    const aliases = {
      dark: 'mainMenu',
      slate: 'mainMenu',
      midnight: 'mainMenu',
      cosmic: 'mainMenu',
      light: 'newGame',
      paper: 'newGame',
      ivory: 'newGame',
      classic: 'newGame',
      highContrast: 'hardcoreMode',
      contrast: 'hardcoreMode',
      blueprint: 'hydroZone',
      aegean: 'hydroZone',
      nile: 'hydroZone',
      forest: 'jungleBiome',
      emeraldCavern: 'jungleBiome',
      amazonia: 'jungleBiome',
      terracotta: 'questLog',
      ochrePaper: 'questLog',
      matcha: 'powerUp',
      solarpunk: 'powerUp',
      neon: 'synthwave',
      vaporwave: 'synthwave',
      saveRoom: 'hydroZone',
      voidRunner: 'mainMenu',
      finalBoss: 'synthwave',
      lavaLevel: 'synthwave',
      rainbowRoad: 'questLog',
    };

    const urlTheme = new URLSearchParams(window.location.search).get('theme');
    const override = localStorage.getItem('cognotik:theme:game:chromatic-breakout');
    const siteChoice = localStorage.getItem('cognotik:theme');
    const legacy = !siteChoice ? localStorage.getItem('chromatic-theme') : null;
    const choice =
      urlTheme ||
      (override && localIds.has(override) ? override : null) ||
      siteChoice ||
      legacy ||
      'auto';

    const dark = !window.matchMedia || window.matchMedia('(prefers-color-scheme: dark)').matches;
    let resolved = choice === 'auto' ? (dark ? 'mainMenu' : 'newGame') : choice;
    if (!localIds.has(resolved)) {
      let hop = resolved;
      for (let i = 0; i < 3; i++) {
        const next = aliases[hop];
        if (!next) break;
        if (localIds.has(next)) {
          resolved = next;
          break;
        }
        hop = next;
      }
    }
    if (!localIds.has(resolved)) {
      resolved = lightSet.has(choice) ? 'newGame' : 'mainMenu';
    }

    const scheme = lightSet.has(resolved) ? 'light' : 'dark';
    const root = document.documentElement;
    root.setAttribute('data-theme', resolved);
    root.dataset.themeChoice = choice;
    root.dataset.themeScheme = scheme;
    root.style.colorScheme = scheme;
  } catch (_) {
    const root = document.documentElement;
    root.setAttribute('data-theme', 'mainMenu');
    root.dataset.themeScheme = 'dark';
    root.style.colorScheme = 'dark';
  }
})();
