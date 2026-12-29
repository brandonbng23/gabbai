import { useState } from 'react';
import type { SubmitEvent } from 'react';
import type { Shul } from '../api.ts';
import { ShulCodeField } from '../Components/shulCodeField.tsx';
import { ProfilePicture } from '../Components/profilePicture.tsx';
import { scheduleHref } from '../readingAnchor.ts';
import { forgetShul, rememberShul } from '../guestMemory.ts';
import { useGuestMemory } from '../useGuestMemory.ts';

export default function BrowseShulsPage({ userId }: { userId?: string }) {
    const memory = useGuestMemory(userId);
    const [shul, setShul] = useState<Shul | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    async function find(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy) return;
        const code = String(new FormData(event.currentTarget).get('shulCode') ?? '').trim().toUpperCase();
        setBusy(true); setError('');
        try {
            const response = await fetch(`/api/shuls/by-code/${encodeURIComponent(code)}`);
            const match = await response.json();
            if (!response.ok) throw new Error(match.error || 'Unable to find that shul.');
            const details = await fetch(`/api/shuls/${encodeURIComponent(match.id)}`);
            const profile = await details.json();
            if (!details.ok) throw new Error(profile.error || 'Unable to load this shul.');
            setShul(profile);
            rememberShul({ id: profile.id, name: profile.name }, undefined, userId);
        } catch (failure) { setError(failure instanceof Error ? failure.message : 'Unable to find that shul.'); }
        finally { setBusy(false); }
    }

    return <main className="shul-selector-page guest-browse-page">
        <header className="shul-selector-heading">
            <h1>{userId ? 'Browse Shuls' : 'Browse as Guest'}</h1>
            <p>Find a shul by code, name, or location.{!userId && ' No account needed.'}</p>
        </header>
        <section className="guest-browse-panel" aria-label="Find a shul to browse">
            {!shul ? <form onSubmit={event => { void find(event); }}><fieldset disabled={busy}>
                <legend className="visually-hidden">Find a shul</legend>
                <ShulCodeField idPrefix="guest-browse" />
                <button type="submit" className="guest-browse-primary">{busy ? 'Finding Shul…' : 'Find Shul'}</button>
            </fieldset></form> : <>
                <div className="guest-browse-identity">
                    <ProfilePicture src={shul.pictureUrl} name={shul.name} square />
                    <div><h2>{shul.name}</h2>{shul.address && <p>{shul.address}</p>}</div>
                </div>
                <div className="guest-browse-actions">
                    <a className="guest-browse-primary" href={scheduleHref(shul.id)}>View Schedule</a>
                    <a className="guest-browse-secondary" href={`/shul?${new URLSearchParams({ shul: shul.id })}`}>View Shul</a>
                </div>
                <button type="button" className="guest-browse-another" onClick={() => { setShul(null); setError(''); }}>Find Another Shul</button>
            </>}
            {error && <p className="guest-browse-error" role="alert">{error}</p>}
        </section>
        <section className="guest-recent-shuls" aria-labelledby="recent-shuls-heading">
            {memory.shuls.length > 0 && <><h2 id="recent-shuls-heading">Recent Shuls</h2>
                <p>Remembered on this browser.</p>
                <ul>{memory.shuls.map(item => <li key={item.id}><a href={scheduleHref(item.id)}>
                    <span className="guest-recent-shul-identity">
                        {/* Without a version, this address always serves the shul's current picture. */}
                        <span aria-hidden="true"><ProfilePicture src={`/api/shuls/${encodeURIComponent(item.id)}/picture`} name={item.name} square small /></span>
                        {item.name}
                    </span>
                    <span className="guest-recent-shul-action">View Schedule →</span></a>
                    <button type="button" className="guest-memory-forget" aria-label={`Forget ${item.name}`} onClick={() => {
                        if (!forgetShul(item.id, undefined, userId)) setError('This browser could not forget that shul.');
                    }}>Forget</button></li>)}</ul></>}
            <a className="guest-memory-readings-link" href={userId ? '/userSettings#local-memory' : '/guest-readings'}>{userId ? 'Local Memory' : 'My Readings & Local Memory'}</a>
        </section>
    </main>;
}
