import { useEffect, useId, useRef, useState } from 'react';
import type { SubmitEvent } from 'react';
import { disbandShul } from '../api.ts';
import type { Shul } from '../api.ts';

function DisbandConfirmation({ shul, onCancel }: { shul: Shul; onCancel: () => void }) {
    const dialog = useRef<HTMLDialogElement>(null);
    const cancelButton = useRef<HTMLButtonElement>(null);
    const headingId = useId();
    const descriptionId = useId();
    const nameId = useId();
    const [name, setName] = useState('');
    const [acknowledged, setAcknowledged] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        const element = dialog.current;
        element?.showModal();
        cancelButton.current?.focus();
        return () => element?.close();
    }, []);

    async function submit(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy || !acknowledged || name !== shul.name) return;
        setBusy(true);
        setError('');
        try {
            await disbandShul(shul.id, name);
            window.location.assign('/userSettings?disbanded=1');
        } catch (failure) {
            setError(failure instanceof Error ? failure.message : 'Unable to disband your shul.');
            setBusy(false);
        }
    }

    return <dialog ref={dialog} className="confirmation-dialog disband-shul-dialog" aria-labelledby={headingId} aria-describedby={descriptionId}
        onCancel={event => { event.preventDefault(); if (!busy) onCancel(); }}>
        <span className="confirmation-dialog-eyebrow">PERMANENT DELETION</span>
        <h2 id={headingId}>Disband {shul.name}?</h2>
        <div id={descriptionId}>
            <p>This affects every member and administrator. <strong>This cannot be undone.</strong></p>
            <ul>
                <li>Delete all saved schedules, reading registrations and history, notes, locks, and starred readings for this shul.</li>
                <li>Delete its events, picture, settings, donation configuration, and analytics.</li>
                <li>Delete all messages and replies associated with this shul, including members’ copies, and cancel queued notifications. Emails already sent or being sent cannot be recalled.</li>
                <li>Remove everyone from this shul, including you. Administrator access ends; user accounts, passwords, personal preferences, and profile pictures remain.</li>
            </ul>
            <p>The shul’s code and existing registration links will stop working. Save anything you need before continuing.</p>
        </div>
        <form onSubmit={event => { void submit(event); }}>
            <fieldset disabled={busy}>
                <legend className="visually-hidden">Confirm permanent shul deletion</legend>
                <label htmlFor={nameId}>Type <strong>{shul.name}</strong> exactly to confirm</label>
                <input id={nameId} className="disband-name-input" value={name} onChange={event => setName(event.target.value)} required autoComplete="off" spellCheck={false} />
                <label className="disband-acknowledgement"><input type="checkbox" checked={acknowledged} onChange={event => setAcknowledged(event.target.checked)} required />
                    I understand this permanently deletes the shul’s data for everyone.</label>
                {error && <p className="disband-error" role="alert">{error} <a href="/signin?next=%2FshulSettings">Sign in again</a></p>}
                <div className="confirmation-dialog-actions">
                    <button ref={cancelButton} type="button" className="confirmation-dialog-cancel" onClick={onCancel}>Keep shul</button>
                    <button type="submit" className="confirmation-dialog-confirm" disabled={name !== shul.name || !acknowledged}>{busy ? 'Disbanding…' : 'Permanently disband shul'}</button>
                </div>
                {busy && <span className="visually-hidden" role="status">Disbanding your shul</span>}
            </fieldset>
        </form>
    </dialog>;
}

export function DisbandShul({ shul, disabled = false }: { shul: Shul; disabled?: boolean }) {
    const [open, setOpen] = useState(false);
    const trigger = useRef<HTMLButtonElement>(null);
    const headingId = 'disband-shul-heading';
    return <section className="content-panel disband-shul-section" aria-labelledby={headingId}>
        <h2 id={headingId}>Disband shul</h2>
        <p>Permanently delete {shul.name} and its saved data for everyone. All members and administrators will be removed from the shul. Their Gabbai accounts will remain.</p>
        <p><strong>This cannot be undone.</strong> Review the consequences before continuing.</p>
        <button ref={trigger} type="button" className="disband-shul-button" disabled={disabled} onClick={() => setOpen(true)}>Disband shul…</button>
        {open && <DisbandConfirmation shul={shul} onCancel={() => { setOpen(false); trigger.current?.focus(); }} />}
    </section>;
}
