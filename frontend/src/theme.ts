export type Theme = 'light' | 'dark';

// index.html reads this same key before the first paint, so keep the two in step.
const storageKey = 'gabbai-theme';

export function getTheme(): Theme {
    return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
}

export function setTheme(theme: Theme): void {
    document.documentElement.dataset.theme = theme;
    try { window.localStorage.setItem(storageKey, theme); }
    catch { /* The theme still applies to this page when browser storage is unavailable. */ }
}
