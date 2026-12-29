import { useEffect, useRef, useState } from 'react';
import { clearGuestMemory, forgetShul, setRememberDetails, updateGuestMemory } from '../guestMemory.ts';
import { useGuestMemory } from '../useGuestMemory.ts';
import { scheduleHref } from '../readingAnchor.ts';

// Account holders manage this in My Preferences. Guests have no preferences page, so theirs sits below their readings.
export function LocalMemorySettings({ userId, onCleared }: { userId?: string; onCleared?: () => void }) {
    const memory = useGuestMemory(userId);
    const [memoryNotice, setMemoryNotice] = useState('');
    const panel = useRef<HTMLElement>(null);
    useEffect(() => {
        if (window.location.hash === '#local-memory') panel.current?.scrollIntoView({ block: 'start' });
    }, []);

    function report(saved: boolean, success: string) {
        setMemoryNotice(saved ? success : 'This browser could not update local memory.');
    }
    const details = memory.details;
    const detailRows = details ? [
        ['Name', [details.title, details.firstName, details.lastName].filter(Boolean).join(' ')],
        ['Hebrew Name', details.hebrewName],
        ['Email', details.email],
    ].filter(([, value]) => value) : [];

    return <section ref={panel} id="local-memory" className="content-panel guest-memory-controls" aria-labelledby="guest-memory-heading">
        <h2 id="guest-memory-heading">Local Memory</h2>
        <p>Remembered form details, reading confirmations, stars, recent shuls, and preferences stay on this browser. Anyone with access to this browser can read its local data. Local memory does not sync across devices. Clearing browser data removes them.</p>
        {userId && <p>Account readings and stars stay saved to your account. Fresh copies can be remembered again when you revisit those pages.</p>}
        <div className="guest-memory-group">
            <h3>Guest Registration Details</h3>
            {detailRows.length > 0 ? <>
                <dl>{detailRows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
                <button type="button" className="guest-memory-forget" onClick={() => report(
                    updateGuestMemory(current => ({ ...current, details: undefined }), undefined, userId), 'Saved details forgotten.')}>Forget Details</button>
            </> : <p>No details saved.</p>}
            <div className="guest-memory-options">
                <label><input type="checkbox" checked={memory.rememberDetails} onChange={event => {
                    const enabled = event.target.checked;
                    report(setRememberDetails(enabled, undefined, userId), enabled ? 'Details will be remembered the next time you fill in the guest form.' : 'Details will no longer be remembered.');
                }} />Remember my details on this browser</label>
                <label><input type="checkbox" checked={memory.emailConfirmation} onChange={event => {
                    const enabled = event.target.checked;
                    report(updateGuestMemory(current => ({ ...current, emailConfirmation: enabled }), undefined, userId), 'Email preference saved.');
                }} />Email me registration confirmations by default</label>
            </div>
        </div>
        <div className="guest-memory-group">
            <h3>Recent Shuls</h3>
            {memory.shuls.length > 0 ? <ul>{memory.shuls.map(item => <li key={item.id}>
                <a href={scheduleHref(item.id)}>{item.name}</a>
                <button type="button" className="guest-memory-forget" aria-label={`Forget ${item.name}`}
                    onClick={() => report(forgetShul(item.id, undefined, userId), `${item.name} forgotten.`)}>Forget</button>
            </li>)}</ul> : <p>No recent shuls.</p>}
        </div>
        <p role="status">{memoryNotice}</p>
        <button type="button" className="guest-memory-forget" onClick={() => {
            if (!window.confirm('Clear this local memory, including saved reading confirmations, stars, details, recent shuls, and preferences? This does not cancel registrations or remove account stars.')) return;
            const cleared = clearGuestMemory(undefined, userId);
            if (cleared) onCleared?.();
            setMemoryNotice(cleared ? 'Local memory cleared on this browser.' : 'This browser could not clear local memory.');
        }}>{userId ? 'Clear Account Memory on This Browser' : 'Clear Guest Memory'}</button>
        {userId && <a href="/guest-readings">Readings on This Browser</a>}
        <a href="/browse">Browse Shuls</a>
    </section>;
}
