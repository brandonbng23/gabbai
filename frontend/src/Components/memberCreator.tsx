import { useEffect, useState } from 'react';
import type { SubmitEvent } from 'react';
import { createShulMember } from '../api.ts';
import type { ShulUser, UserProfile } from '../api.ts';
import { UserEditor } from './userEditor.tsx';

const emptyProfile: UserProfile = { title: '', firstName: '', lastName: '', hebrewName: '', email: '', phone: '' };

export function MemberCreator({ shulId, disabled, onBusyChange, onCreated }: {
    shulId: string; disabled: boolean; onBusyChange: (busy: boolean) => void; onCreated: (user: ShulUser) => void;
}) {
    const [open, setOpen] = useState(false);
    const [draft, setDraft] = useState<Partial<UserProfile>>({});
    const [picture, setPicture] = useState<string | undefined>();
    const [pictureBusy, setPictureBusy] = useState(false);
    const [password, setPassword] = useState('');
    const [confirmation, setConfirmation] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [creating, setCreating] = useState(false);
    const [feedback, setFeedback] = useState<{ error: boolean; text: string } | null>(null);
    const hasDraft = Object.values(draft).some(Boolean) || Boolean(picture || password || confirmation);
    const busy = disabled || creating || pictureBusy;

    useEffect(() => {
        if (!open || !hasDraft) return;
        const warn = (event: BeforeUnloadEvent) => event.preventDefault();
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, [open, hasDraft]);

    function clear() {
        setDraft({}); setPicture(undefined); setPassword(''); setConfirmation(''); setShowPassword(false);
    }

    async function submit(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy) return;
        if (password !== confirmation) { setFeedback({ error: true, text: 'The passwords don’t match.' }); return; }
        setCreating(true);
        onBusyChange(true);
        setFeedback(null);
        try {
            const profile = Object.fromEntries(Object.entries({ ...emptyProfile, ...draft }).map(([key, value]) => [key, value.trim()])) as UserProfile;
            const user = await createShulMember(shulId, profile, password, picture);
            clear();
            setOpen(false);
            onCreated(user);
            setFeedback({ error: false, text: `${user.firstName} ${user.lastName} was added as a member. They can sign in with ${user.email} and the initial password you set.` });
        } catch (failure) {
            setFeedback({ error: true, text: failure instanceof Error ? failure.message : 'Unable to create this member.' });
        } finally { setCreating(false); onBusyChange(false); }
    }

    return <div className="member-creator">
        <div className="member-creator-heading">
            <div><h3>Create a Member &amp; Login</h3><p>Add someone to your shul and set up their sign-in using their email and an initial password.</p></div>
            {!open && <button type="button" className="settings-reset-btn" disabled={disabled} aria-expanded={open} aria-controls="create-member-form"
                onClick={() => { setOpen(true); setFeedback(null); }}>Add Member</button>}
        </div>
        {open && <form id="create-member-form" className="inline-user-editor member-create-form" autoComplete="off" onSubmit={event => { void submit(event); }}>
            <UserEditor mode="create" id="create-member" saved={emptyProfile} draft={draft} disabled={busy}
                pictureUrl={picture} pictureChanged={Boolean(picture)}
                onPictureChange={value => setPicture(value ?? undefined)} onPictureReset={() => setPicture(undefined)}
                onPictureBusyChange={value => { setPictureBusy(value); onBusyChange(value); }}
                onChange={(key, value) => { setDraft(previous => ({ ...previous, [key]: value })); setFeedback(null); }}
                onReset={() => { setDraft({}); setPicture(undefined); }}
                onClose={() => { clear(); setOpen(false); setFeedback(null); }} />
            <fieldset className="settings-fieldset member-login-fields" disabled={busy}>
                <legend className="visually-hidden">Member login</legend>
                <div className="account-password-fields">
                    <div className="settings-field-edit"><label htmlFor="create-member-password">Initial Password</label>
                        <input id="create-member-password" type={showPassword ? 'text' : 'password'} value={password} onChange={event => setPassword(event.target.value)}
                            autoComplete="new-password" required minLength={12} maxLength={128} aria-describedby="create-member-password-hint" /></div>
                    <div className="settings-field-edit"><label htmlFor="create-member-confirm-password">Confirm Password</label>
                        <input id="create-member-confirm-password" type={showPassword ? 'text' : 'password'} value={confirmation} onChange={event => setConfirmation(event.target.value)}
                            autoComplete="new-password" required minLength={12} maxLength={128} /></div>
                </div>
                <div className="member-login-options"><span id="create-member-password-hint">Use 12–128 characters.</span>
                    <label><input type="checkbox" checked={showPassword} onChange={event => setShowPassword(event.target.checked)} />Show Password</label></div>
                <p className="member-login-note">Share the email and initial password directly with the member. They can change their password in My Preferences. This creates the account immediately; other pending user changes still need publishing.</p>
                <button type="submit" className="submit-btn">{creating ? 'Creating Member…' : 'Create Member & Login'}</button>
            </fieldset>
        </form>}
        {feedback && <div className={`submission-msg submission-msg-${feedback.error ? 'error' : 'success'}`} role={feedback.error ? 'alert' : 'status'}>{feedback.text}</div>}
    </div>;
}
