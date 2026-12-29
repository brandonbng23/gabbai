import { useEffect, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { decideJoinRequest, getJoinRequests, updateShulPrivacy } from '../api.ts';
import type { GuestAccess, JoinRequest, Shul, ShulUser } from '../api.ts';

const guestAccessOptions: { value: GuestAccess; label: string; description: string }[] = [
    { value: 'none', label: 'No guests', description: 'Only approved members can see your shul.' },
    { value: 'view', label: 'View only', description: 'Guests can see your shul page and schedule, but not events or donations.' },
    { value: 'register', label: 'View and register', description: 'Guests can also register for open aliyot.' },
];
const guestAccessLabel = (value: GuestAccess) => guestAccessOptions.find(option => option.value === value)?.label;

export function ShulPrivacy({ shul, onSaved, children }: { shul: Shul; onSaved: (shul: Shul) => void; children?: ReactNode }) {
    const [isPrivate, setIsPrivate] = useState(shul.isPrivate);
    const [saving, setSaving] = useState(false);
    const [feedback, setFeedback] = useState<{ error: boolean; text: string } | null>(null);
    const [guestAccess, setGuestAccess] = useState(shul.guestAccess);
    const [contactVisible, setContactVisible] = useState(shul.guestContactVisible);
    const guestsAllowed = !isPrivate || guestAccess !== 'none';
    const changes: string[] = [];
    if (isPrivate !== shul.isPrivate) changes.push(`Private shul: ${shul.isPrivate ? 'On' : 'Off'} → ${isPrivate ? 'On' : 'Off'}`);
    if (guestAccess !== shul.guestAccess) changes.push(`Guest access: ${guestAccessLabel(shul.guestAccess)} → ${guestAccessLabel(guestAccess)}`);
    if (contactVisible !== shul.guestContactVisible) changes.push(`Contact details for guests: ${shul.guestContactVisible ? 'Shown' : 'Hidden'} → ${contactVisible ? 'Shown' : 'Hidden'}`);
    const changed = changes.length > 0;
    const guestLink = `${window.location.origin}/shul?${new URLSearchParams({ shul: shul.id })}`;

    function togglePrivate() {
        const next = !isPrivate;
        setIsPrivate(next);
        // Going private hides contact details unless the administrator turns them back on.
        setContactVisible(next && !shul.isPrivate ? false : shul.guestContactVisible);
        if (!next) setGuestAccess(shul.guestAccess);
        setFeedback(null);
    }

    async function save(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (saving || !changed) return;
        setSaving(true); setFeedback(null);
        try {
            onSaved(await updateShulPrivacy(shul.id, { isPrivate, guestAccess, guestContactVisible: contactVisible }));
            setFeedback({ error: false, text: 'Privacy settings saved.' });
        }
        catch (failure) { setFeedback({ error: true, text: failure instanceof Error ? failure.message : 'Unable to change your shul’s privacy.' }); }
        finally { setSaving(false); }
    }

    return <section className="content-panel" aria-labelledby="shul-privacy-heading">
        <div className="settings-section-header">
            <div><h2 id="shul-privacy-heading">Privacy</h2><p>Manage your shul's visibility on Gabbai.</p></div>
        </div>
        <form className="settings-edit-form" onSubmit={save}>
            <fieldset className="settings-fieldset" disabled={saving}>
                <legend className="visually-hidden">Privacy settings</legend>
                <button type="button" className="donation-visibility-toggle" role="switch" aria-checked={isPrivate}
                    aria-describedby="shul-privacy-description" onClick={togglePrivate}>
                    <span className="donation-visibility-track" aria-hidden="true" />
                    <span>Private shul</span>
                </button>
                <p id="shul-privacy-description" className="shul-privacy-description">{isPrivate
                    ? "Your shul is hidden from Gabbai search results. New users must possess your shul's code and be approved by an administrator."
                    : "Your shul appears in Gabbai search results and new users can immediately connect their account to your shul."}</p>
                {isPrivate && <fieldset className="shul-guest-access">
                    <legend>Guest access</legend>
                    {guestAccessOptions.map(option => <label key={option.value}>
                        <input type="radio" name="guest-access" value={option.value} checked={guestAccess === option.value}
                            onChange={() => { setGuestAccess(option.value); setFeedback(null); }} />
                        <span><strong>{option.label}</strong>{option.description}</span>
                    </label>)}
                    {guestAccess !== 'none' && <p className="shul-privacy-description">Guests need your shul’s link or code, and anyone who has the link can share it. Assigned aliyot show as “Unavailable” instead of naming the reader.
                        {shul.isPrivate && shul.guestAccess !== 'none' && <> Your guest link: <a href={guestLink}>{guestLink}</a></>}</p>}
                </fieldset>}
                {guestsAllowed && <>
                    <button type="button" className="donation-visibility-toggle" role="switch" aria-checked={contactVisible}
                        aria-describedby="shul-contact-description" onClick={() => { setContactVisible(!contactVisible); setFeedback(null); }}>
                        <span className="donation-visibility-track" aria-hidden="true" />
                        <span>Show address and contact details to guests</span>
                    </button>
                    <p id="shul-contact-description" className="shul-privacy-description">{contactVisible
                        ? isPrivate ? 'Guests can see your shul’s address when they register for an aliyah. Your shul page still keeps its information to members.'
                        : 'Anyone who can view your shul can see its address, phone, email, website, and event locations.'
                        : isPrivate ? 'Only members can see your shul’s address, phone, email, and website.'
                        : 'Only members can see your shul’s address, phone, email, website, and event locations. Guests can still read event names and details, so leave addresses out of those.'}</p>
                </>}
                <div className="settings-form-footer">
                    <div className="change-log">
                        <h5>Section Change Log</h5>
                        {changed ? <ul>{changes.map(change => <li key={change}>{change}</li>)}</ul> : 'Your changes will be summarized here.'}
                    </div>
                    <div className="settings-footer-actions">
                        <span>Changes take effect after saving.</span>
                        <div className="settings-footer-buttons">
                            <button type="button" className="settings-reset-btn" disabled={!changed} onClick={() => { setIsPrivate(shul.isPrivate); setGuestAccess(shul.guestAccess); setContactVisible(shul.guestContactVisible); setFeedback(null); }}>Reset changes</button>
                            <button type="submit" className="submit-btn" disabled={!changed}>{saving ? 'Saving…' : 'Save Changes'}</button>
                        </div>
                        <div className="event-feedback" role={feedback?.error ? 'alert' : 'status'}>{feedback?.text}</div>
                    </div>
                </div>
            </fieldset>
        </form>
        {children}
    </section>;
}

export function JoinRequests({ shul, disabled, onApproved }: { shul: Shul; disabled: boolean; onApproved: (user: ShulUser) => void }) {
    const [requests, setRequests] = useState<JoinRequest[] | null>(null);
    const [busyId, setBusyId] = useState<string | null>(null);
    const [error, setError] = useState('');
    const [status, setStatus] = useState('');
    const [retry, setRetry] = useState(0);

    useEffect(() => {
        const controller = new AbortController();
        setError('');
        getJoinRequests(shul.id, controller.signal)
            .then(result => { if (!controller.signal.aborted) setRequests(result); })
            .catch(() => { if (!controller.signal.aborted) setError('Unable to load requests to join.'); });
        return () => controller.abort();
    }, [shul.id, shul.isPrivate, retry]);

    async function decide(request: JoinRequest, approve: boolean) {
        if (busyId || disabled) return;
        setBusyId(request.userId); setError(''); setStatus('');
        try {
            const user = await decideJoinRequest(shul.id, request.userId, approve);
            setRequests(previous => previous?.filter(item => item.userId !== request.userId) ?? null);
            setStatus(`${request.firstName} ${request.lastName} was ${approve ? 'approved' : 'declined'}.`);
            if (user) onApproved(user);
        } catch (failure) { setError(failure instanceof Error ? failure.message : 'Unable to update this request.'); }
        finally { setBusyId(null); }
    }

    // A public shul only shows this while earlier requests still need an answer.
    if (!shul.isPrivate && !requests?.length && !status && !error) return null;
    return <div className="member-creator join-requests">
        <div className="member-creator-heading">
            <div><h3>Requests to Join{requests?.length ? ` (${requests.length})` : ''}</h3>
                <p>These people used your shul code. They can’t see your shul until you approve them.</p></div>
        </div>
        {requests && requests.length > 0 && <ul>{requests.map(request => <li key={request.userId}>
            <div><strong>{[request.title, request.firstName, request.lastName].filter(Boolean).join(' ')}</strong>
                <span>{request.email}</span><span>Requested {new Date(request.createdAt).toLocaleDateString()}</span></div>
            <div className="join-request-actions">
                <button type="button" className="settings-reset-btn" disabled={disabled || Boolean(busyId)}
                    aria-label={`Decline ${request.firstName} ${request.lastName}`} onClick={() => { void decide(request, false); }}>Decline</button>
                <button type="button" className="submit-btn" disabled={disabled || Boolean(busyId)}
                    aria-label={`Approve ${request.firstName} ${request.lastName}`} onClick={() => { void decide(request, true); }}>{busyId === request.userId ? 'Saving…' : 'Approve'}</button>
            </div>
        </li>)}</ul>}
        {requests?.length === 0 && <p className="join-requests-empty">No one is waiting.</p>}
        {status && <p className="join-requests-empty" role="status">{status}</p>}
        {error && <p className="shul-privacy-error" role="alert">{error} <button type="button" className="settings-reset-btn" onClick={() => setRetry(value => value + 1)}>Reload Requests</button></p>}
    </div>;
}
