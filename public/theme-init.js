(() => {
  try {
    const root = document.documentElement;
    const theme = localStorage.getItem('bookstack_theme_v1');
    const prefersDark =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches;
    const isAmoled = theme === 'amoled';
    const isDark = isAmoled || theme === 'dark' || (theme !== 'light' && prefersDark);
    const colorMode = isAmoled ? 'amoled' : isDark ? 'dark' : 'light';

    root.classList.toggle('dark', isDark);
    root.setAttribute('data-color-mode', colorMode);
    root.style.colorScheme = isDark ? 'dark' : 'light';

    const accent = localStorage.getItem('bookstack_accent_v1');
    const validAccents = ['blue', 'indigo', 'emerald', 'amber', 'rose'];
    root.setAttribute('data-accent', accent && validAccents.includes(accent) ? accent : 'blue');

    const validThemePacks = ['editorial', 'minimal', 'feline'];
    let themePack = localStorage.getItem('bookstack_theme_pack_v1');

    const widthMap = {
      standard: '1720px',
      wide: '2048px',
      fluid: '100%',
    };
    let contentWidth = 'standard';
    const rawPrefs = localStorage.getItem('bookstack_app_preferences_v1');
    if (rawPrefs) {
      const prefs = JSON.parse(rawPrefs);
      if (prefs && prefs.reducedMotion === 'reduce') {
        root.setAttribute('data-reduced-motion', 'reduce');
      }
      if (prefs && typeof prefs.contentWidth === 'string' && prefs.contentWidth in widthMap) {
        contentWidth = prefs.contentWidth;
      }
      if (
        (!themePack || !validThemePacks.includes(themePack)) &&
        prefs &&
        typeof prefs.themePack === 'string' &&
        validThemePacks.includes(prefs.themePack)
      ) {
        themePack = prefs.themePack;
      }
    }
    root.setAttribute(
      'data-theme-pack',
      themePack && validThemePacks.includes(themePack) ? themePack : 'editorial'
    );
    root.setAttribute('data-content-width', contentWidth);
    root.style.setProperty('--page-max-width', widthMap[contentWidth]);
  } catch {
    // Ignore storage/parsing failures in restricted environments.
  }
})();
