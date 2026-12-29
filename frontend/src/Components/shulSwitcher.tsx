import { useEffect, useId, useRef, useState } from 'react';
import type { SubmitEvent } from 'react';
import { createPortal } from 'react-dom';
import type { ShulMembership, User } from '../../../interfaces/user.mts';
import { getConnectedShuls, switchShul } from '../api.ts';
import { ShulCodeField } from './shulCodeField.tsx';

function confirmLeavingDrafts() {
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    return !event.defaultPrevented || window.confirm('You have unsaved changes. Leave them and switch shuls?');
}

function ConnectShulDialog({ user, onClose, onConnected }: { user: User; onClose: () => void; onConnected: (user: User) => void }) {
    const dialog = useRef<HTMLDialogElement>(null);
    const headingId = useId();
    const descriptionId = useId();
    const [match, setMatch] = useState<{ id: string; name: string; code: string } | null>(null);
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
        if (!match || busy || !confirmLeavingDrafts()) return;
        setBusy(true); setError('');
        try {
            const response = await fetch('/api/auth/join-shul', { method: 'POST',
                headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ shulCode: match.code }) });
            const result = await response.json();
            if (!response.ok) throw new Error(result.error || 'Unable to connect to this shul.');
            onConnected(result);
        } catch (failure) { setError(failure instanceof Error ? failure.message : 'Unable to connect to this shul.'); setBusy(false); }
    }

    return <dialog ref={dialog} className="confirmation-dialog connect-shul-dialog" aria-labelledby={headingId} aria-describedby={descriptionId}
        onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}>
        <h2 id={headingId}>Connect Another Shul</h2>
        <p id={descriptionId}>Join with {user.email}. Your existing shul memberships and roles will stay connected.</p>
        {!match ? <form onSubmit={event => { void find(event); }}><fieldset disabled={busy || user.frozen}>
            <legend className="visually-hidden">Find a shul to connect</legend>
            <ShulCodeField idPrefix="connect-shul" />
            <div className="confirmation-dialog-actions">
                <button type="button" className="confirmation-dialog-cancel" onClick={onClose}>Cancel</button>
                <button type="submit" className="connect-shul-confirm">{busy ? 'Finding…' : 'Find Shul'}</button>
            </div>
        </fieldset></form> : <>
            <h3>{match.name}</h3>
            <p>You’ll join as a member and switch to this shul’s schedule. Its administrators can view your profile and manage your membership here.</p>
            <div className="confirmation-dialog-actions">
                <button type="button" className="confirmation-dialog-cancel" disabled={busy} onClick={() => { setMatch(null); setError(''); }}>Choose Another</button>
                <button type="button" className="confirmation-dialog-cancel" disabled={busy} onClick={onClose}>Cancel</button>
                <button type="button" className="connect-shul-confirm" disabled={busy || user.frozen} onClick={() => { void connect(); }}>{busy ? 'Connecting…' : 'Connect & Switch'}</button>
            </div>
        </>}
        {error && <p className="connect-shul-error" role="alert">{error}</p>}
    </dialog>;
}

export function ShulSwitcher({ user, shulName, onChanged }: { user: User; shulName?: string; onChanged: (user: User) => void }) {
    const id = useId();
    const [memberships, setMemberships] = useState<ShulMembership[]>([]);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [joining, setJoining] = useState(false);
    const [error, setError] = useState('');
    const [retry, setRetry] = useState(0);
    useEffect(() => {
        const controller = new AbortController();
        setLoading(true);
        getConnectedShuls(controller.signal).then(result => {
            if (!controller.signal.aborted) { setMemberships(result.memberships); setError(''); }
        }).catch(failure => { if (!controller.signal.aborted) setError(failure.message); })
            .finally(() => { if (!controller.signal.aborted) setLoading(false); });
        return () => controller.abort();
    }, [user.id, user.shulId, retry]);
    async function select(shulId: string) {
        if (shulId === '__connect') { setJoining(true); return; }
        if (shulId === user.shulId || !shulId || !confirmLeavingDrafts()) return;
        setBusy(true); setError('');
        try { onChanged(await switchShul(shulId)); }
        catch (failure) { setError(failure instanceof Error ? failure.message : 'Unable to switch shuls.'); setBusy(false); }
    }

    return <div className="navbar-shul-switcher">
        <label htmlFor={id} className="visually-hidden">Switch shul</label>
        <select id={id} value={user.shulId ?? ''} disabled={loading || busy} aria-busy={loading || busy}
            onChange={event => { void select(event.target.value); }}>
            {!user.shulId && <option value="">My Shuls</option>}
            {user.shulId && !memberships.some(item => item.shulId === user.shulId)
                && <option value={user.shulId}>{shulName || 'Current Shul'}</option>}
            {memberships.map(item => <option value={item.shulId} key={item.shulId}>{item.shulName}{item.role === 'admin' ? ' · Admin' : ''}{item.frozen ? ' · Frozen' : ''}</option>)}
            <option value="__connect" disabled={user.frozen}>+ Connect Another Shul</option>
        </select>
        {error && <div className="shul-switcher-error" role="alert">{error} <button type="button" onClick={() => setRetry(value => value + 1)}>Retry</button></div>}
        {joining && createPortal(<ConnectShulDialog user={user} onClose={() => setJoining(false)} onConnected={onChanged} />, document.body)}
    </div>;
}
