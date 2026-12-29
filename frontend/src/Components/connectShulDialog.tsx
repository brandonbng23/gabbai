import { useEffect, useId, useRef, useState } from 'react';
import type { SubmitEvent } from 'react';
import type { User } from '../../../interfaces/user.mts';
import { ShulCodeField } from './shulCodeField.tsx';

export function ConnectShulDialog({ user, onClose, onConnected, onRequested }: { user: User; onClose: () => void; onRequested: () => void; onConnected: (user: User) => void }) {
    const dialog = useRef<HTMLDialogElement>(null);
    const headingId = useId();
    const descriptionId = useId();
    const [match, setMatch] = useState<{ id: string; name: string; code: string; isPrivate?: boolean } | null>(null);
    const [requested, setRequested] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    useEffect(() => {
        const element = dialog.current;
        element?.showModal();
        return () => element?.close();
    }, []);

    async function find(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy) return;
        const code = String(new FormData(event.currentTarget).get('shulCode') ?? '').trim().toUpperCase();
        setBusy(true); setError('');
        try {
            const response = await fetch(`/api/shuls/by-code/${encodeURIComponent(code)}`);
            const result = await response.json();
            if (!response.ok) throw new Error(result.error || 'Unable to find this shul.');
            setMatch({ ...result, code });
        } catch (failure) { setError(failure instanceof Error ? failure.message : 'Unable to find this shul.'); }
        finally { setBusy(false); }
    }
    async function connect() {
        if (!match || busy) return;
        setBusy(true); setError('');
        try {
            const response = await fetch('/api/auth/join-shul', { method: 'POST',
                headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ shulCode: match.code }) });
            const result = await response.json();
            if (!response.ok) throw new Error(result.error || 'Unable to connect to this shul.');
            if (result.pending) { setRequested(true); setBusy(false); onRequested(); }
            else onConnected(result);
        } catch (failure) { setError(failure instanceof Error ? failure.message : 'Unable to connect to this shul.'); setBusy(false); }
    }

    return <dialog ref={dialog} className="confirmation-dialog connect-shul-dialog" aria-labelledby={headingId} aria-describedby={descriptionId}
        onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}>
        <h2 id={headingId}>Connect Another Shul</h2>
        <p id={descriptionId}>Join with {user.email}. Your existing shul memberships and roles will stay connected.</p>
        {requested && match ? <>
            <h3>Request sent</h3>
            <p role="status">An administrator of {match.name} needs to approve you. You’ll get a message in Gabbai when they do.</p>
            <div className="confirmation-dialog-actions"><button type="button" className="connect-shul-confirm" onClick={onClose}>Done</button></div>
        </> : !match ? <form onSubmit={event => { void find(event); }}><fieldset disabled={busy || user.frozen}>
            <legend className="visually-hidden">Find a shul to connect</legend>
            <ShulCodeField idPrefix="connect-shul" />
            <div className="confirmation-dialog-actions">
                <button type="button" className="confirmation-dialog-cancel" onClick={onClose}>Cancel</button>
                <button type="submit" className="connect-shul-confirm">{busy ? 'Finding…' : 'Find Shul'}</button>
            </div>
        </fieldset></form> : <>
            <h3>{match.name}</h3>
            <p>{match.isPrivate ? 'This shul is private, so an administrator must approve you before you can join. They’ll see your name and email. If approved, its' : 'You’ll join as a member and switch to this shul’s schedule. Its'} administrators can view your profile and manage your membership here.</p>
            <div className="confirmation-dialog-actions">
                <button type="button" className="confirmation-dialog-cancel" disabled={busy} onClick={() => { setMatch(null); setError(''); }}>Choose Another</button>
                <button type="button" className="confirmation-dialog-cancel" disabled={busy} onClick={onClose}>Cancel</button>
                <button type="button" className="connect-shul-confirm" disabled={busy || user.frozen} onClick={() => { void connect(); }}>{match.isPrivate ? busy ? 'Sending…' : 'Request to Join' : busy ? 'Connecting…' : 'Connect & Switch'}</button>
            </div>
        </>}
        {error && <p className="connect-shul-error" role="alert">{error}</p>}
    </dialog>;
}

