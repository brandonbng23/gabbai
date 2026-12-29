import type { DonationDisplaySettings } from '../../../interfaces/donation.mts';
import { useEffect, useState } from 'react';
import type { SubmitEvent } from 'react';
import { userTitles } from '../../../interfaces/titles.mts';
import { getNotificationPolicy, getConfirmationEmailQuota, registerForReading } from '../api.js';
import type { GuestRegistration, User, NotificationPolicy, ConfirmationEmailQuota } from '../api.js';
import type { ParshaObj } from '../Components/parsha.tsx';
import InfoIcon from '../Components/infoTip.tsx';
import { LoadingSkeleton } from '../Components/loadingSkeleton.tsx';
import { ProfilePicture } from '../Components/profilePicture.tsx';
import { SefariaLinks } from '../Components/sefariaLinks.tsx';
import { donationHighlightLink, RegistrationDonationBanner } from '../Components/donationHighlight.tsx';
import { formatTorahServiceTime } from '../torahServiceTime.ts';
import { settleChanges } from '../localFirst.ts';
import { AuthPage } from './auth.tsx';
import { readGuestMemory, rememberReading, updateGuestMemory } from '../guestMemory.ts';

interface RegistrationProps {
    shulId?: string;
    shulCode?: string;
    shulName?: string;
    shulPictureUrl?: string;
    shulAddress?: string;
    torahServiceDay?: string;
    torahServiceTime?: string;
    donationUrl?: string;
    donationSettings?: DonationDisplaySettings;
    schedule: ParshaObj[];
    loading: boolean;
    error: string | null;
    user: User | null;
}

const aliyahLabels = ['Rishon', 'Sheni', 'Shlishi', "Revi'i", 'Chamishi', 'Shishi', "Shvi'i", 'Maftir', 'Haftarah'];
const englishLabels = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh'];

export default function AliyahRegistration({ shulId, shulCode, shulName, shulPictureUrl, shulAddress, torahServiceDay, torahServiceTime, donationUrl, donationSettings, schedule, loading, error, user }: RegistrationProps) {
    const donationLink = donationHighlightLink(shulId, donationUrl);
    const [remembered] = useState(() => readGuestMemory(undefined, user?.id));
    const [rememberDetails, setRememberDetails] = useState(remembered?.rememberDetails ?? true);
    const [memoryNotice, setMemoryNotice] = useState('');
    const [selectedMode, setMode] = useState<'profile' | 'guest' | null>(null);
    const mode = selectedMode ?? (user ? 'profile' : 'guest');
    const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
    const needsAuthentication = mode === 'profile' && !user;
    const [submitting, setSubmitting] = useState(false);
    const [registered, setRegistered] = useState(false);
    const [registrationError, setRegistrationError] = useState('');
    const [emailConfirmation, setEmailConfirmation] = useState(remembered?.emailConfirmation ?? true);
    const [guestEmail, setGuestEmail] = useState(remembered?.details?.email ?? '');
    const [quotaState, setQuotaState] = useState<{ key: string; quota?: ConfirmationEmailQuota; error?: string } | null>(null);
    const [emailNotice, setEmailNotice] = useState('');
    const [emailPolicy, setEmailPolicy] = useState<NotificationPolicy | null>(null);
    const [policyError, setPolicyError] = useState('');
    const useProfile = mode === 'profile' && Boolean(user);
    const memberBooker = Boolean(user && user.shulId === shulId && ['member', 'admin'].includes(user.role));
    const quotaEmail = !useProfile && !memberBooker ? guestEmail.trim().toLowerCase() : undefined;
    const validQuotaEmail = Boolean(quotaEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(quotaEmail));
    const quotaIdentity = useProfile && user ? `profile:${user.id}:${user.role}`
        : memberBooker ? `guest-booker:${user!.id}` : validQuotaEmail ? `guest:${quotaEmail}` : null;
    const quotaKey = shulId && quotaIdentity ? `${shulId}:${quotaIdentity}` : null;
    const emailQuota = quotaState?.key === quotaKey ? quotaState?.quota : undefined;
    const quotaError = quotaState?.key === quotaKey ? quotaState?.error : undefined;
    const quotaPending = Boolean(quotaKey && !emailQuota && !quotaError);
    const quotaReached = emailQuota?.remaining === 0;
    const requestConfirmationEmail = emailConfirmation && !quotaReached && !quotaError && Boolean(emailPolicy?.emailAvailable);
    const backUrl = shulId ? `/schedule?${new URLSearchParams({ shul: shulId })}` : '/schedule';

    const params = new URLSearchParams(window.location.search);
    const parshaId = Number(params.get('parsha'));
    const aliyah = Number(params.get('aliyah'));
    const parsha = schedule.find(reading => {
        if (params.has('date') && params.has('desc')) {
            return reading.dateString === params.get('date') && reading.desc === params.get('desc');
        }
        return params.has('parsha') && Number.isInteger(parshaId) && reading.id === parshaId;
    });
    const validSelection = parsha && Number.isInteger(aliyah) && aliyah >= 1 && aliyah <= aliyahLabels.length
        && Boolean(parsha.psukim[aliyah - 1]) && parsha.psukim[aliyah - 1] !== 'null';
    const locked = Boolean(parsha?.locked || parsha?.lockedArr[aliyah - 1]);
    const unavailable = Boolean(parsha?.readers[aliyah - 1]);
    const canRegister = Boolean(validSelection && shulId && !locked && !unavailable && !loading && !error);

    useEffect(() => {
        if (!shulId) return;
        const controller = new AbortController();
        getNotificationPolicy(shulId, controller.signal)
            .then(policy => { if (!controller.signal.aborted) { setEmailPolicy(policy); setPolicyError(''); } })
            .catch(() => { if (!controller.signal.aborted) setPolicyError('Email availability could not be checked. You can still register.'); });
        return () => controller.abort();
    }, [shulId]);

    useEffect(() => {
        if (!shulId || !quotaKey) return;
        const controller = new AbortController();
        const timer = window.setTimeout(() => {
            getConfirmationEmailQuota(shulId, useProfile ? 'profile' : 'guest', quotaEmail, controller.signal)
                .then(quota => { if (!controller.signal.aborted) setQuotaState({ key: quotaKey, quota }); })
                .catch(() => {
                    if (!controller.signal.aborted) setQuotaState({ key: quotaKey,
                        error: 'Your email allowance could not be checked. You can still register.' });
                });
        }, quotaEmail ? 300 : 0);
        return () => { window.clearTimeout(timer); controller.abort(); };
    }, [shulId, quotaKey, quotaEmail, useProfile]);

    useEffect(() => {
        const previousTitle = document.title;
        document.title = 'Aliyah registration | Gabbai';
        return () => { document.title = previousTitle; };
    }, []);

    function selectMode(next: 'profile' | 'guest'): void {
        if (submitting) return;
        setMode(next);
        setRegistrationError('');
    }

    async function confirmRegistration(details?: GuestRegistration): Promise<void> {
        if (submitting || !canRegister || !parsha || !shulId) return;
        setSubmitting(true);
        setRegistrationError('');
        try {
            // Registering clears a matching star, so earlier star changes must arrive first.
            if (user) await settleChanges(user.id);
            const result = await registerForReading(shulId, parsha, aliyah, details, requestConfirmationEmail);
            if (details || user) {
                const reader = details ?? user!;
                const saved = rememberReading({ shulId, shulName: shulName ?? 'Shul', dateString: parsha.dateString, desc: parsha.desc, aliyah,
                    gregDate: parsha.gregDate, hDate: parsha.hDate, psukim: parsha.psukim[aliyah - 1], verseCount: parsha.verseCounts[aliyah - 1],
                    readerName: [reader.title, reader.firstName, reader.lastName].filter(Boolean).join(' '), savedAt: new Date().toISOString(), kind: details ? 'guest' : 'profile' }, undefined, user?.id);
                setMemoryNotice(saved ? 'Saved in My Readings on this browser.' : 'Registration succeeded, but this browser could not save it locally. Keep a copy of these reading details.');
            }
            const status = result.emailConfirmation?.status;
            setEmailNotice(status === 'queued' ? 'Confirmation email requested. Delivery is subject to the app-wide daily limit.'
                : status === 'daily_limit' ? 'Your daily confirmation email limit has been reached. Your registration is saved.'
                : status === 'unavailable' ? 'Email is currently unavailable. Your registration is saved.'
                : user ? 'Your system confirmation has been saved to the platform inbox.' : 'Your reading registration has been saved.');
            setRegistered(true);
        } catch (failure) {
            setRegistrationError(failure instanceof Error ? failure.message : 'Unable to register. Please try again.');
        } finally {
            setSubmitting(false);
        }
    }

    function saveGuestDraft(form: HTMLFormElement): void {
        if (useProfile) return;
        const values = new FormData(form);
        const value = (key: string) => String(values.get(key) ?? '').slice(0, 254);
        const saved = updateGuestMemory(memory => ({ ...memory, rememberDetails,
            details: rememberDetails ? { title: value('titleRegister') as GuestRegistration['title'], firstName: value('firstNameRegister'),
                lastName: value('lastNameRegister'), hebrewName: value('hebrewNameRegister'), email: value('emailRegister') } : undefined }), undefined, user?.id);
        if (!saved) setMemoryNotice('This browser could not save your details. You can still register.');
    }

    function submitRegistration(event: SubmitEvent<HTMLFormElement>): void {
        event.preventDefault();
        if (useProfile) {
            void confirmRegistration();
            return;
        }
        const form = new FormData(event.currentTarget);
        const value = (name: string) => String(form.get(name) ?? '').trim();
        const title = userTitles.find(item => item === value('titleRegister'));
        if (!title) {
            setRegistrationError('Choose a title from the list.');
            return;
        }
        void confirmRegistration({
            title,
            firstName: value('firstNameRegister'),
            lastName: value('lastNameRegister'),
            hebrewName: value('hebrewNameRegister'),
            email: value('emailRegister'),
        });
    }

    let heading = `Register for ${parsha?.desc ?? 'a reading'}`;
    if (loading) heading = 'Aliyah Registration';
    else if (!validSelection) heading = 'Oy Gevalt!';
    else if (locked || unavailable) heading = 'Registration is closed';
    if (registered) heading = 'Registration confirmed';

    return (
        <main className="aliyah-registration registration-page">
            <a className="registration-back" href={backUrl}>← Back to schedule</a>
            <header className="registration-header">
                <span className="registration-eyebrow">Aliyah registration</span>
                <h1>{heading}</h1>
                {canRegister && !registered && <p>Review your reading and choose how you’d like to register.</p>}
            </header>
            {registrationError && <p role="alert">{registrationError}</p>}
            {registered ? (
                <section className="registration-details registration-success" aria-label="Registration complete">
                    <p role="status">You’re registered for {aliyahLabels[aliyah - 1]} of {parsha?.desc} on {parsha?.gregDate}.</p>
                    {parsha && <p>Psukim: <SefariaLinks psukim={parsha.psukim[aliyah - 1]} /></p>}
                    <p>{emailNotice}</p>
                    <p>{memoryNotice}</p><a className="registration-back" href={user ? "/userReadings" : "/guest-readings"}>View My Readings</a>
                    <a className="registration-back" href={backUrl}>← Return to schedule</a>
                </section>
            ) : loading ? (
                <LoadingSkeleton variant="registration" guestRegistration={!useProfile} showDonation={Boolean(donationLink) && donationSettings?.donationBannerEnabled !== false} />
            ) : error ? (
                <p role="alert">{error}</p>
            ) : !validSelection || !parsha ? (
                <p role="alert">This reading could not be found. Choose another aliyah from the schedule.</p>
            ) : (
                <>
                    {canRegister && <div className="register-identity">
                        <div className={`register-switch${mode === 'profile' ? '' : ' register-switch-guest'}`}>
                            <div className="register-switch-options" role="group" aria-label="Registration method">
                                <button type="button" disabled={submitting} aria-pressed={mode === 'profile'}
                                    className={`register-option${mode === 'profile' ? ' register-option-focus' : ''}`}
                                    onClick={() => selectMode('profile')}>Register with Profile</button>
                                <button type="button" disabled={submitting} aria-pressed={mode === 'guest'}
                                    className={`register-option${mode === 'guest' ? ' register-option-focus' : ''}`}
                                    onClick={() => selectMode('guest')}>Register as Guest</button>
                            </div>
                        </div>
                        <div className="register-switch-info">
                            Use your Gabbai profile to register with your saved details, or register as a guest.
                        </div>
                    </div>}
                    <section className="registration-details" aria-labelledby="aliyah-summary-heading">
                        <h2 id="aliyah-summary-heading">Your reading</h2>
                        <dl>
                            <div><dt>Date</dt><dd>{parsha.gregDate}<span className="registration-hebrew-date">{parsha.hDate}</span></dd></div>
                            <div><dt>Parsha</dt><dd>{parsha.desc}</dd></div>
                            <div><dt>Aliyah</dt><dd>
                                <span className="registration-aliyah-label">{aliyahLabels[aliyah - 1]}</span>
                                {englishLabels[aliyah - 1] && <InfoIcon message={englishLabels[aliyah - 1]} />}
                            </dd></div>
                            <div><dt>Psukim</dt><dd><SefariaLinks psukim={parsha.psukim[aliyah - 1]} /></dd></div>
                        </dl>
                        {shulName && <div className="registration-shul-banner">
                            <div className="registration-shul-row">
                                <div className="registration-shul-name">
                                    <ProfilePicture src={shulPictureUrl} name={shulName} square />
                                    <strong>{shulName}</strong>
                                </div>
                                {shulAddress && <div className="registration-shul-detail"><span>Address</span>{shulAddress}</div>}
                                {torahServiceDay && torahServiceTime && <div className="registration-shul-detail"><span>Torah service</span>{formatTorahServiceTime(torahServiceDay, torahServiceTime)}</div>}
                            </div>
                            {donationLink && donationSettings?.donationBannerEnabled !== false && canRegister && <RegistrationDonationBanner href={donationLink} settings={donationSettings} />}
                        </div>}
                    </section>
                    {canRegister && needsAuthentication && <AuthPage key={authMode} mode={authMode}
                        inline={{ onModeChange: setAuthMode, shulCode, shulName }} />}
                    <div hidden={needsAuthentication}>
                    <form id="guest-registration" onSubmit={submitRegistration} onChange={event => saveGuestDraft(event.currentTarget)} aria-busy={submitting}>
                        {canRegister && useProfile && user && (
                            <section className="registration-details" aria-labelledby="profile-heading">
                                <h2 id="profile-heading">Registering as</h2>
                                <div className="registration-profile">
                                    <ProfilePicture src={user.pictureUrl} name={`${user.firstName} ${user.lastName}`} small />
                                    <div>
                                        <strong>{[user.title, user.firstName, user.lastName].filter(Boolean).join(' ')}</strong>
                                        <span>{user.email}</span>
                                    </div>
                                </div>
                            </section>
                        )}
                        {canRegister && !useProfile && <section className="registration-details" aria-labelledby="guest-heading">
                            <h2 id="guest-heading">Guest details</h2>
                            <fieldset className="guest-registration-fields" disabled={submitting}>
                                <legend className="visually-hidden">Guest details</legend>
                                <div className="registration-names">
                                    <div className="registration-item">
                                        <label className="registration-label" htmlFor="guest-title">Title</label>
                                        <select id="guest-title" name="titleRegister" required defaultValue={remembered?.details?.title ?? ''}>
                                            <option value="" disabled>Select</option>
                                            {userTitles.map(title => <option key={title} value={title}>{title}</option>)}
                                        </select>
                                    </div>
                                    <div className="registration-item">
                                        <label className="registration-label" htmlFor="guest-first-name">First Name</label>
                                        <input id="guest-first-name" type="text" name="firstNameRegister" required maxLength={254}
                                            autoComplete="given-name" placeholder="e.g. Josh" defaultValue={remembered?.details?.firstName ?? ''} />
                                    </div>
                                    <div className="registration-item">
                                        <label className="registration-label" htmlFor="guest-last-name">Last Name</label>
                                        <input id="guest-last-name" type="text" name="lastNameRegister" required maxLength={254}
                                            autoComplete="family-name" placeholder="e.g. Cohen" defaultValue={remembered?.details?.lastName ?? ''} />
                                    </div>
                                </div>
                                <div className="registration-item">
                                    <label className="registration-label" htmlFor="guest-hebrew-name">Hebrew Name <span className="registration-optional">(optional)</span></label>
                                    <input id="guest-hebrew-name" type="text" name="hebrewNameRegister" maxLength={254}
                                        placeholder="e.g. Moishe ben Shlomo v'et Devorah" defaultValue={remembered?.details?.hebrewName ?? ''} />
                                </div>
                                <div className="registration-item">
                                    <label className="registration-label" htmlFor="guest-email">Email</label>
                                    <input id="guest-email" type="email" name="emailRegister" required maxLength={254}
                                        value={guestEmail} onChange={event => setGuestEmail(event.target.value)}
                                        autoComplete="email" placeholder="e.g. josh@example.com" />
                                </div>
                            </fieldset>
                            <div className="guest-memory-preference">
                                <label><input type="checkbox" checked={rememberDetails} disabled={submitting} onChange={event => {
                                    event.stopPropagation();
                                    const enabled = event.target.checked;
                                    setRememberDetails(enabled);
                                    const form = event.target.form;
                                    const values = form ? new FormData(form) : null;
                                    if (!updateGuestMemory(memory => ({ ...memory, rememberDetails: enabled,
                                        details: enabled && values ? { title: String(values.get('titleRegister') ?? '') as GuestRegistration['title'],
                                            firstName: String(values.get('firstNameRegister') ?? ''), lastName: String(values.get('lastNameRegister') ?? ''),
                                            hebrewName: String(values.get('hebrewNameRegister') ?? ''), email: String(values.get('emailRegister') ?? '') } : undefined }), undefined, user?.id))
                                        setMemoryNotice('This browser could not update your remembered details.');
                                }} />Remember my details on this browser</label>
                                <p>Reading confirmations are saved here on this browser. Anyone using this browser can see them. <a href={user ? '/userSettings#local-memory' : '/guest-preferences#local-memory'}>Manage local memory</a></p>
                                {memoryNotice && <p role="status">{memoryNotice}</p>}
                            </div>
                        </section>}
                        <section className="registration-email-options" aria-labelledby="confirmation-email-heading">
                            <h3 id="confirmation-email-heading">Communication</h3>
                            <div className="settings-check-options"><label>
                                <input type="checkbox" checked={requestConfirmationEmail}
                                    disabled={submitting || !canRegister || !emailPolicy?.emailAvailable || quotaPending || quotaReached || Boolean(quotaError)}
                                    onChange={event => {
                                        setEmailConfirmation(event.target.checked);
                                        if (!updateGuestMemory(memory => ({ ...memory, emailConfirmation: event.target.checked }), undefined, user?.id))
                                            setMemoryNotice('This browser could not save your email preference.');
                                    }} aria-describedby="confirmation-email-rules" />
                                Email me a registration confirmation
                            </label></div>
                            <p id="confirmation-email-rules">You are limited to {emailQuota?.limit ?? (memberBooker
                                ? emailPolicy?.memberDailyLimit ?? 5
                                : emailPolicy?.guestDailyLimit ?? 1)} confirmation emails per day.</p>
                            {quotaReached && <p role="status">Your daily confirmation email limit has been reached. It resets at midnight ({emailQuota.timezone}). You can still register.</p>}
                            {quotaError && <p role="status">{quotaError}</p>}
                            {policyError ? <p role="status">{policyError}</p> : emailPolicy && !emailPolicy.emailAvailable && <p>Email is currently unavailable. You can still register.</p>}
                        </section>
                        <div className="registration-actions">
                          <p id="registration-status" role="status">
                            {locked ? 'Your shul has locked this aliyah. Choose another aliyah from the schedule.'
                                : unavailable ? 'Another reader has already registered for this reading. Choose another aliyah from the schedule.'
                                : submitting ? 'Registering…'
                                : useProfile ? 'Register using your saved profile details.'
                                : 'Confirm your details to reserve this aliyah.'}
                          </p>
                          {canRegister && <button type="submit" className="registration-confirm" disabled={submitting}
                            aria-describedby="registration-status">{submitting ? 'Registering…' : 'Confirm registration'}</button>}
                        </div>
                    </form>
                    </div>
                </>
            )}
        </main>
    );
}
