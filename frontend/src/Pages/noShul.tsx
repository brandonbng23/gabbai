import { useEffect, useState } from 'react';
import type { SubmitEvent } from 'react';
import type { User } from '../../../interfaces/user.mts';
import { ShulCodeField } from '../Components/shulCodeField.tsx';
import { PendingJoinRequests } from '../Components/pendingJoinRequests.tsx';
import { getConnectedShuls } from '../api.ts';
import type { PendingJoinRequest } from '../api.ts';

export function NoShul({ user }: { user: User }) {
    const [match, setMatch] = useState<{ id: string; name: string; code: string; isPrivate?: boolean } | null>(null);
    const [requests, setRequests] = useState<PendingJoinRequest[]>([]);
    const [requestVersion, setRequestVersion] = useState(0);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [needsSignin, setNeedsSignin] = useState(false);

    useEffect(() => {
        const controller = new AbortController();
        getConnectedShuls(controller.signal).then(result => { if (!controller.signal.aborted) setRequests(result.requests); })
            .catch(() => { /* Joining still works without the list of earlier requests. */ });
        return () => controller.abort();
    }, [requestVersion]);

    async function find(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy || user.frozen) return;
        const code = String(new FormData(event.currentTarget).get('shulCode') ?? '').trim().toUpperCase();
        setBusy(true);
        setError('');
        setNeedsSignin(false);
        try {
            const response = await fetch(`/api/shuls/by-code/${encodeURIComponent(code)}`);
            if (!response.ok) {
                const failure = await response.json().catch(() => null);
                throw new Error(failure?.error || 'Unable to find that shul. Please try again.');
            }
            const shul: { id: string; name: string; isPrivate?: boolean } = await response.json();
            setMatch({ ...shul, code });
        } catch (failure) { setError(failure instanceof Error ? failure.message : 'Unable to find that shul.'); }
        finally { setBusy(false); }
    }

    async function join() {
        if (!match || busy || user.frozen) return;
        setBusy(true);
        setError('');
        try {
            const response = await fetch('/api/auth/join-shul', {
                method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ shulCode: match.code }),
            });
            if (!response.ok) {
                const failure = await response.json().catch(() => null);
                setNeedsSignin(response.status === 401);
                throw new Error(failure?.error || 'Unable to join this shul. Please try again.');
            }
            if ((await response.json()).pending) {
                setMatch(null); setBusy(false); setRequestVersion(value => value + 1);
                window.scrollTo({ top: 0 });
                return;
            }
            window.location.assign('/');
        } catch (failure) {
            setError(failure instanceof Error ? failure.message : 'Unable to join this shul.');
            setBusy(false);
        }
    }

    return <main className="account-page no-shul-page">
        <header className="account-page-header"><div>
            <h1>Find your community, {user.firstName}</h1>
            <p>Your account isn’t connected to a shul. Join your congregation or start a new shul using this account.</p>
            <a className="no-shul-browse-link" href="/browse">Browse Without Joining</a>
        </div></header>
        <div className="account-page-content">
            <PendingJoinRequests requests={requests} onCancelled={id => setRequests(previous => previous.filter(item => item.shulId !== id))} />
            <div className="no-shul-options">
                <section className="content-panel no-shul-option" aria-labelledby="join-shul-heading">
                    <h2 id="join-shul-heading">Join a shul</h2>
                    <p>Enter its code or search by name or location. You’ll join as a member with your existing profile and password.</p>
                    {user.frozen && <p role="status">Your account is frozen. Joining or starting a shul is unavailable until access is restored.</p>}
                    {!match ? <form onSubmit={event => { void find(event); }}><fieldset disabled={busy || user.frozen}>
                        <legend className="visually-hidden">Find a shul to join</legend>
                        <ShulCodeField />
                        <button type="submit" className="submit-btn">{busy ? 'Finding Shul…' : 'Find Shul'}</button>
                    </fieldset></form> : <div className="no-shul-match">
                        <h3>{match.name}</h3>
                        {match.isPrivate && <p>This shul is private, so an administrator must approve you before you can join.</p>}
                        <p>Joining gives you access to this shul’s member features and lets its administrators manage your membership and view your profile.</p>
                        <div className="no-shul-actions">
                            <button type="button" className="submit-btn" disabled={busy || user.frozen} onClick={() => { void join(); }}>{match.isPrivate ? busy ? 'Sending…' : 'Request to Join' : busy ? 'Joining…' : 'Join Shul'}</button>
                            <button type="button" className="settings-reset-btn" disabled={busy} onClick={() => { setMatch(null); setError(''); }}>Choose Another</button>
                        </div>
                    </div>}
                    {error && <p className="no-shul-error" role="alert">{error} {needsSignin && <a href="/signin?next=%2Fschedule">Sign In Again</a>}</p>}
                </section>
                <section className="content-panel no-shul-option" aria-labelledby="start-shul-heading">
                    <h2 id="start-shul-heading">Start your own shul</h2>
                    <p>Register your congregation and become its first administrator. Review your shul details before confirming.</p>
                    {!user.frozen && <a className="no-shul-primary-link" href="/signup?shul=new&account=existing">Register Your Shul</a>}
                    <div className="no-shul-account-access">
                        <h3>Take Control of Your Account</h3>
                        <p>Manage your profile, personal preferences, and sign-in security. Your saved readings and messages remain available while the shuls that own them still exist.</p>
                        <div className="no-shul-account-links"><a href="/userSettings">My Preferences</a><a href="/userReadings">My Readings</a><a href="/messages">My Messages</a></div>
                        <p>Joining a shul enables its schedule and member actions. Shul administration requires an administrator role.</p>
                    </div>
                </section>
            </div>
        </div>
    </main>;
}
