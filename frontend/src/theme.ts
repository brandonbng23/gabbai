import { useSyncExternalStore } from 'react';

export type Theme = 'light' | 'dark';

// index.html reads this same key before the first paint, so keep the two in step.
const storageKey = 'gabbai-theme';
const changeEvent = 'gabbai:theme';

export function getTheme(): Theme {
    return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
}

export function setTheme(theme: Theme): void {
    document.documentElement.dataset.theme = theme;
    window.dispatchEvent(new Event(changeEvent));
    try { window.localStorage.setItem(storageKey, theme); }
    catch { /* The theme still applies to this page when browser storage is unavailable. */ }
}

function subscribe(onChange: () => void): () => void {
    window.addEventListener(changeEvent, onChange);
    return () => window.removeEventListener(changeEvent, onChange);
}

/** The current theme, kept in step between the account menu and My Preferences. */
export function useTheme(): Theme {
    return useSyncExternalStore(subscribe, getTheme);
}
