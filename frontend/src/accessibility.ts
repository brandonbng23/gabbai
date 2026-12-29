export type TextSize = 'default' | 'large' | 'larger';
export interface AccessibilitySettings { textSize: TextSize; highContrast: boolean; reduceMotion: boolean }

// index.html reads this same key before the first paint, so keep the two in step.
const storageKey = 'gabbai-accessibility';

export function getAccessibility(): AccessibilitySettings {
    const { textSize, contrast, motion } = document.documentElement.dataset;
    return { textSize: textSize === 'large' || textSize === 'larger' ? textSize : 'default',
        highContrast: contrast === 'high', reduceMotion: motion === 'reduce' };
}

/** Applies the settings to this page. Returns false when the browser could not remember them. */
export function setAccessibility(settings: AccessibilitySettings): boolean {
    const root = document.documentElement;
    root.dataset.textSize = settings.textSize;
    root.dataset.contrast = settings.highContrast ? 'high' : 'default';
    root.dataset.motion = settings.reduceMotion ? 'reduce' : 'default';
    try { window.localStorage.setItem(storageKey, JSON.stringify(settings)); return true; }
    catch { return false; }
}

/** True when either Gabbai's setting or the device asks for less motion. */
export function prefersReducedMotion(): boolean {
    return getAccessibility().reduceMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
