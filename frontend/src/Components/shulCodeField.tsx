import { useEffect, useRef, useState } from 'react';
import { LoadingSkeleton } from './loadingSkeleton.tsx';

type ShulMatch = { id: string; name: string; address: string; code: string };

export function ShulCodeField({ idPrefix = 'auth' }: { idPrefix?: string } = {}) {
    const [letters, setLetters] = useState(['', '', '', '']);
    const inputs = useRef<(HTMLInputElement | null)[]>([]);
    const searchToggle = useRef<HTMLButtonElement>(null);
    const [searchOpen, setSearchOpen] = useState(false);
    const [query, setQuery] = useState('');
    const [matches, setMatches] = useState<ShulMatch[]>([]);
    const [searchStatus, setSearchStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
    const [selected, setSelected] = useState<ShulMatch | null>(null);
    const [retry, setRetry] = useState(0);

    useEffect(() => {
        if (!searchOpen || query.trim().length < 2) return;
        const controller = new AbortController();
        const timer = window.setTimeout(async () => {
            try {
                const response = await fetch(`/api/shuls/search?${new URLSearchParams({ q: query.trim() })}`, { signal: controller.signal });
                if (!response.ok) throw new Error('Unable to search for shuls.');
                const results: ShulMatch[] = await response.json();
                if (!controller.signal.aborted) {
                    setMatches(results);
                    setSearchStatus('ready');
                }
            } catch {
                if (!controller.signal.aborted) setSearchStatus('error');
            }
        }, 250);
        return () => { window.clearTimeout(timer); controller.abort(); };
    }, [searchOpen, query, retry]);

    function enterCode(value: string, position: number) {
        const code = value.replace(/[^a-z]/gi, '').toUpperCase().slice(0, 4);
        if (!code) return;
        setSelected(null);
        const start = code.length === 4 ? 0 : position;
        const next = [...letters];
        for (let index = start; index < Math.min(start + code.length, 4); index++) next[index] = code[index - start];
        setLetters(next);
        inputs.current[Math.min(start + code.length, 3)]?.focus();
    }

    return <div className="auth-field auth-code-field" role="group" aria-labelledby={`${idPrefix}-code-label`} aria-describedby={`${idPrefix}-code-hint`}>
        <label id={`${idPrefix}-code-label`} htmlFor={`${idPrefix}-shulCode`}>Shul code</label>
        <div className="auth-code-slots">
            {letters.map((letter, index) => <input key={index}
                ref={input => { inputs.current[index] = input; }}
                id={index === 0 ? `${idPrefix}-shulCode` : `${idPrefix}-shulCode-${index + 1}`}
                className={`auth-code-letter${letter ? ' auth-code-letter-filled' : ''}`} value={letter} type="text" inputMode="text"
                required pattern="[A-Z]" maxLength={4} autoCapitalize="characters" autoComplete="off" spellCheck={false}
                data-1p-ignore="true" data-lpignore="true" data-bwignore="true"
                aria-label={`Shul code, letter ${index + 1} of 4`} aria-describedby={`${idPrefix}-code-hint`}
                onFocus={event => event.currentTarget.select()}
                onChange={event => {
                    setSelected(null);
                    if (!event.target.value) setLetters(previous => previous.map((value, at) => at === index ? '' : value));
                    else enterCode(event.target.value, index);
                }}
                onPaste={event => {
                    event.preventDefault();
                    enterCode(event.clipboardData.getData('text'), index);
                }}
                onKeyDown={event => {
                    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
                        event.preventDefault();
                        inputs.current[Math.max(0, Math.min(3, index + (event.key === 'ArrowLeft' ? -1 : 1)))]?.focus();
                    } else if (event.key === 'Backspace' && !letter && index > 0) {
                        event.preventDefault();
                        setSelected(null);
                        setLetters(previous => previous.map((value, at) => at === index - 1 ? '' : value));
                        inputs.current[index - 1]?.focus();
                    }
                }} />)}
        </div>
        <input type="hidden" name="shulCode" value={letters.join('')} />
        <span id={`${idPrefix}-code-hint`} className="auth-hint">Enter your shul’s four-letter code, or DEMO to try it out.</span>
        {selected && <span className="auth-shul-selected" role="status">Selected: {selected.name}</span>}
        <button ref={searchToggle} type="button" className="auth-shul-search-toggle" aria-expanded={searchOpen} aria-controls={`${idPrefix}-shul-search`}
            onClick={() => setSearchOpen(open => !open)}>
            {searchOpen ? 'Close Search' : 'Don’t Know Your Code? Find Your Shul'}
        </button>
        {searchOpen && <div id={`${idPrefix}-shul-search`} className={`${idPrefix}-shul-search`} onKeyDown={event => {
            if (event.key === 'Escape') {
                event.preventDefault();
                setSearchOpen(false);
                searchToggle.current?.focus();
            }
        }}>
            <label htmlFor={`${idPrefix}-shul-query`}>Search by name or location</label>
            <input id={`${idPrefix}-shul-query`} type="search" placeholder="Shul name or city" value={query} maxLength={100} autoComplete="off"
                onKeyDown={event => { if (event.key === 'Enter') event.preventDefault(); }}
                onChange={event => {
                    setQuery(event.target.value);
                    setMatches([]);
                    setSearchStatus(event.target.value.trim().length >= 2 ? 'loading' : 'idle');
                }} />
            <div className="auth-shul-search-feedback" role="status">
                {searchStatus === 'idle' && <span>Enter at least two characters to search.</span>}
                {searchStatus === 'loading' && <>
                    <span className="visually-hidden">Searching for shuls…</span>
                    <div aria-hidden="true"><LoadingSkeleton variant="shul-search" /></div>
                </>}
                {searchStatus === 'ready' && <span>{matches.length ? `${matches.length === 20 ? 'First 20' : matches.length} matching shuls. Select yours below.` : 'No shuls found. Try another name or city. Private shuls aren’t listed, so ask yours for its code.'}</span>}
                {searchStatus === 'error' && <span>Unable to search. <button type="button" className="auth-shul-search-toggle" onClick={() => {
                    setSearchStatus('loading');
                    setRetry(attempt => attempt + 1);
                }}>Try Again</button></span>}
            </div>
            {matches.length > 0 && <ul className="auth-shul-results">
                {matches.map(shul => <li key={shul.id}><button type="button" onClick={() => {
                    setLetters(shul.code.split(''));
                    setSelected(shul);
                    setSearchOpen(false);
                    inputs.current[3]?.focus();
                }}><span>{shul.name}</span>{shul.address && <small>{shul.address}</small>}</button></li>)}
            </ul>}
        </div>}
    </div>;
}

