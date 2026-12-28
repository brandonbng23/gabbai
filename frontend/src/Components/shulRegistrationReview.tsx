import { useState } from 'react';
import type { SubmitEvent } from 'react';
import type { User } from '../../../interfaces/user.mts';
import { clearShulRegistrationDraft } from '../shulRegistrationDraft.ts';
import type { ShulRegistrationDraft } from '../shulRegistrationDraft.ts';

export function ShulRegistrationReview({ draft, account, accountError }: {
    draft: ShulRegistrationDraft | null; account: User | null; accountError: string;
}) {
    const [confirmed, setConfirmed] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const signinUrl = `/signin?${new URLSearchParams({ next: '/signup?shul=new&account=existing&step=review' })}`;

    async function submit(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!draft || !account || !confirmed || busy) return;
        setBusy(true);
        setError('');
        try {
            const response = await fetch('/api/auth/create-shul', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ...draft, currentShulId: account.shulId }),
            });
            if (!response.ok) {
                const failure = await response.json().catch(() => null);
                throw new Error(failure?.error || 'Unable to register your shul. Please try again.');
            }
            try { clearShulRegistrationDraft(window.sessionStorage); } catch { /* Registration has already succeeded. */ }
            window.location.assign('/shulSettings');
        } catch (failure) {
            setError(failure instanceof Error ? failure.message : 'Unable to register your shul.');
            setBusy(false);
        }
    }

    return <main className="auth-page">
        <a className="auth-brand" href="/">Gabbai</a>
        <section className="auth-card auth-card-signup" aria-labelledby="shul-review-heading">
            <span className="section-eyebrow">REVIEW &amp; CONFIRM</span>
            <h1 id="shul-review-heading">Start your shul</h1>
            {!draft ? <>
                <p className="auth-error" role="alert">Your shul details are unavailable. Enter them to continue.</p>
                <a className="auth-review-back" href="/signup?shul=new&account=existing">Enter Shul Details</a>
            </> : <>
                <dl className="auth-shul-review-details">
                    <div><dt>Shul name</dt><dd>{draft.shulName}</dd></div>
                    {draft.shulAddress && <div><dt>Address</dt><dd>{draft.shulAddress}</dd></div>}
                </dl>
                {account ? <>
                    <p className="auth-shul-intro">Using {account.firstName} {account.lastName}’s account ({account.email}). Your profile, password, and personal preferences will remain.</p>
                    <div className="auth-shul-review-notice">
                        <h2>Before you continue</h2>
                        <ul>
                            <li>You’ll become the administrator of {draft.shulName}, responsible for its settings and member access.</li>
                            <li>You’ll be removed from any shul you’re currently associated with.</li>
                            {account.shulId && <>
                                <li>Your account can belong to one shul at a time. Creating this shul moves your membership and ends your member or administrator access to your current shul.</li>
                                <li>Your previous shul’s records remain there. Its settings and registrations stay with that shul.</li>
                                {account.role === 'admin' && <li>If you’re the only active administrator of your current shul, appoint another in <a href="/shulManagement" target="_blank" rel="noreferrer">Users &amp; Permissions (new tab)</a> before continuing.</li>}
                            </>}
                        </ul>
                    </div>
                    <form onSubmit={event => { void submit(event); }}>
                        <fieldset disabled={busy}>
                            <legend className="visually-hidden">Confirm shul registration</legend>
                            <label className="auth-membership-confirmation"><input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} required />
                                {account.shulId ? 'I understand the membership change and want to start this shul with my existing account.' : 'I want to start this shul and become its administrator.'}</label>
                            {error && <p className="auth-error" role="alert">{error} <a href={signinUrl}>Sign In Again</a></p>}
                            <button className="auth-submit" type="submit" disabled={!confirmed}>{busy ? 'Registering Shul…' : 'Confirm & Register Shul'}</button>
                            {busy && <span className="visually-hidden" role="status">Registering your shul</span>}
                        </fieldset>
                    </form>
                </> : accountError ? <p className="auth-error" role="alert">{accountError} <a href={signinUrl}>Sign In Again</a></p>
                    : <p className="auth-shul-intro" role="status">Loading your account…</p>}
                <a className="auth-review-back" href="/signup?shul=new&account=existing" aria-disabled={busy} onClick={event => { if (busy) event.preventDefault(); }}>Edit Shul Details</a>
            </>}
        </section>
    </main>;
}
