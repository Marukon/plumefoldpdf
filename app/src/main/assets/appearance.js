// WebView gets the host's live uiMode; the same assets follow the browser outside Android.
(() => {
  const media = matchMedia('(prefers-color-scheme: dark)');
  const vars = ['paper','ink','muted','green','mint','line','rust','surface','control','well','on-accent','nav-bg','empty-bg','chip-bg','chip-ink','selection-bg','selection-border','notice-bg','notice-ink','stage-bg'];
  function apply() {
    const root = document.documentElement;
    const dark = window.FolioFiles?.isNight ? FolioFiles.isNight() : media.matches;
    root.dataset.scheme = dark ? 'dark' : 'light';
    let applied = false;
    try {
      const raw = window.FolioFiles?.systemPalette?.();
      if (raw) {
        const pal = JSON.parse(raw);
        for (const [k, v] of Object.entries(pal)) root.style.setProperty('--' + k, v);
        applied = true;
      }
    } catch {}
    if (!applied) for (const k of vars) root.style.removeProperty('--' + k);
  }
  window.updatePlumeTheme = apply;
  media.addEventListener('change', apply);
  apply();
})();