import { useState } from 'react';
import { getAccessibility, setAccessibility } from '../accessibility.ts';
import { setTheme, useTheme } from '../theme.ts';
import type { AccessibilitySettings as Settings, TextSize } from '../accessibility.ts';

const textSizes: { value: TextSize; label: string }[] = [
    { value: 'default', label: 'Default' },
    { value: 'large', label: 'Large' },
    { value: 'larger', label: 'Larger' },
];
const switches: { key: 'highContrast' | 'reduceMotion'; label: string; description: string }[] = [
    { key: 'highContrast', label: 'Higher contrast', description: 'Makes secondary text and borders stand out more.' },
    { key: 'reduceMotion', label: 'Reduce motion', description: 'Turns off animations and smooth scrolling. If your device already asks for less motion, Gabbai follows it even when this is off.' },
];

export function AccessibilitySettings() {
    const [settings, setSettings] = useState(getAccessibility);
    const isLight = useTheme() === 'light';
    const [notSaved, setNotSaved] = useState(false);

    function change(update: Partial<Settings>) {
        const next = { ...getAccessibility(), ...update };
        setSettings(next);
        setNotSaved(!setAccessibility(next));
    }

    return <section className="content-panel accessibility-settings" aria-labelledby="accessibility-heading">
        <div className="settings-section-header">
            <div>
                <h2 id="accessibility-heading">Accessibility</h2>
                <p>Changes apply right away and are saved on this browser.</p>
            </div>
        </div>
        <fieldset className="accessibility-text-size">
            <legend>Text size</legend>
            {textSizes.map(size => <label key={size.value}>
                <input type="radio" name="text-size" value={size.value} checked={settings.textSize === size.value}
                    onChange={() => change({ textSize: size.value })} />
                {size.label}
            </label>)}
        </fieldset>
        <div className="accessibility-option">
            <button type="button" className="donation-visibility-toggle" role="switch" aria-checked={isLight}
                aria-describedby="accessibility-light-mode" onClick={() => setTheme(isLight ? 'dark' : 'light')}>
                <span className="donation-visibility-track" aria-hidden="true" />
                <span>Light mode</span>
            </button>
            <p id="accessibility-light-mode">Uses dark text on a light background.</p>
        </div>
        {switches.map(({ key, label, description }) => <div key={key} className="accessibility-option">
            <button type="button" className="donation-visibility-toggle" role="switch" aria-checked={settings[key]}
                aria-describedby={`accessibility-${key}`} onClick={() => change({ [key]: !settings[key] })}>
                <span className="donation-visibility-track" aria-hidden="true" />
                <span>{label}</span>
            </button>
            <p id={`accessibility-${key}`}>{description}</p>
        </div>)}
        <p role="status">{notSaved && 'This browser could not save your choice, so it will reset when you leave this page.'}</p>
    </section>;
}
