import React, { useState } from 'react';
import { getTheme, setTheme } from '../theme.ts';

/** Switches light mode on and off, as a labelled row inside the account menu. */
export function ThemeToggle(): React.JSX.Element {
    const [theme, setCurrentTheme] = useState(getTheme);
    const isLight = theme === 'light';
    const label = isLight ? 'Dark mode' : 'Light mode';

    function toggle(): void {
        const nextTheme = isLight ? 'dark' : 'light';
        setTheme(nextTheme);
        setCurrentTheme(nextTheme);
    }

    return (
        <button type="button" className="theme-menu-item" aria-label={label} title={label} onClick={toggle}>
            {isLight ? <MoonIcon /> : <SunIcon />}
            <span>{label}</span>
        </button>
    );
}

function SunIcon(): React.JSX.Element {
    return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </svg>
    );
}

function MoonIcon(): React.JSX.Element {
    return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
            <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z" />
        </svg>
    );
}
