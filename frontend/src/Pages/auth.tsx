import { useEffect, useState } from 'react';
import { ShulCodeField } from '../Components/shulCodeField.tsx';
import type { KeyboardEvent, MouseEvent, SubmitEvent } from 'react';
import { userTitles } from '../../../interfaces/titles.mts';
import type { User } from '../../../interfaces/user.mts';
import { ShulRegistrationReview } from '../Components/shulRegistrationReview.tsx';
import { clearShulRegistrationDraft, loadShulRegistrationDraft, saveShulRegistrationDraft } from '../shulRegistrationDraft.ts';
import { useGuestMemory } from '../useGuestMemory.ts';

function authReturnPath(value: string | null): string {
    if (!value || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return '/';
    try {
        const path = new URL(value, window.location.origin);
        const shulSetup = path.pathname.replace(/\/$/, '') === '/signup'
            && path.searchParams.get('shul') === 'new' && path.searchParams.get('account') === 'existing';
        if (path.origin !== window.location.origin || (!shulSetup && ['/signin', '/signup'].includes(path.pathname.replace(/\/$/, '')))) return '/';
        return path.pathname + path.search + path.hash;
    } catch { return '/'; }
}

export function AuthPage({ mode, inline }: { mode: 'signin' | 'signup'; inline?: {
    onModeChange: (mode: 'signin' | 'signup') => void;
    shulCode?: string;
    shulName?: string;
} }) {
    const signup = mode === 'signup';
    const guestMemory = useGuestMemory();
    const newShul = !inline && signup && new URLSearchParams(window.location.search).get('shul') === 'new';
    const existingAccount = newShul && new URLSearchParams(window.location.search).get('account') === 'existing';
    const reviewingShul = existingAccount && new URLSearchParams(window.location.search).get('step') === 'review';
    const [shulDraft] = useState(() => {
        try { return loadShulRegistrationDraft(window.sessionStorage); } catch { return null; }
    });
    const [account, setAccount] = useState<User | null>(null);
    const currentPath = window.location.pathname + window.location.search;
    const next = authReturnPath(inline ? currentPath : new URLSearchParams(window.location.search).get('next')
        ?? (['/signin', '/signup'].includes(window.location.pathname.replace(/\/$/, '')) ? '/' : currentPath));
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [demoAvailable, setDemoAvailable] = useState(false);
    const [demoBusy, setDemoBusy] = useState(false);
    const otherUrl = `${signup ? '/signin' : '/signup'}?${new URLSearchParams({ next })}`;

    useEffect(() => {
        if (!reviewingShul) return;
        const controller = new AbortController();
        void fetch('/api/me?session=required', { signal: controller.signal }).then(async response => {
            if (response.status === 401) {
                window.location.replace(`/signin?${new URLSearchParams({ next: '/signup?shul=new&account=existing&step=review' })}`);
                return;
            }
            if (!response.ok) throw new Error('Unable to load your account. Reload to try again.');
            const user: User = await response.json();
            if (!controller.signal.aborted) setAccount(user);
        }).catch(failure => {
            if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'Unable to load your account.');
        });
        return () => controller.abort();
    }, [reviewingShul]);

    useEffect(() => {
        const controller = new AbortController();
        void fetch('/api/auth/options', { signal: controller.signal }).then(async response => {
            if (!response.ok) return;
            const options = await response.json();
            if (!controller.signal.aborted) setDemoAvailable(options.demoAvailable === true);
        }).catch(() => { /* Regular sign-in remains available if demo discovery fails. */ });
        return () => controller.abort();
    }, []);

    async function signinDemo() {
        if (busy) return;
        setBusy(true);
        setDemoBusy(true);
        setError('');
        try {
            const response = await fetch('/api/auth/demo', {
                method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
            });
            if (!response.ok) {
                const failure = await response.json().catch(() => null);
                throw new Error(failure?.error || 'Unable to sign in to the demo. Please try again.');
            }
            window.location.assign(next);
        } catch (failure) {
            setError(failure instanceof Error ? failure.message : 'Unable to sign in to the demo.');
            setBusy(false);
            setDemoBusy(false);
        }
    }

    function navigateFields(event: KeyboardEvent<HTMLFormElement>): void {
        if (event.key !== 'Enter' || event.defaultPrevented || event.nativeEvent.isComposing
            || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        const field = event.target;
        if (!(field instanceof HTMLInputElement || field instanceof HTMLSelectElement)
            || (field instanceof HTMLInputElement && ['checkbox', 'search', 'hidden'].includes(field.type))) return;
        event.preventDefault();
        if (busy || event.repeat || !field.reportValidity()) return;
        const fields = Array.from(event.currentTarget.querySelectorAll<HTMLInputElement | HTMLSelectElement>(
            'input:enabled:not([type="hidden"]):not([type="checkbox"]):not([type="search"]), select:enabled',
        ));
        const index = fields.indexOf(field);
        if (index < 0) return;
        const nextField = fields[index + 1];
        if (nextField) nextField.focus();
        else event.currentTarget.requestSubmit();
    }

    async function submit(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy) return;
        const form = new FormData(event.currentTarget);
        const value = (key: string) => String(form.get(key) ?? '');
        const submitter = event.nativeEvent.submitter;
        if (newShul && (existingAccount || submitter?.getAttribute('value') === 'existing')) {
            setError('');
            for (const key of ['shulName', 'shulAddress']) {
                const field = event.currentTarget.querySelector<HTMLInputElement>(`[name="${key}"]`);
                if (field && !field.reportValidity()) return;
            }
            if (!value('shulName').trim()) {
                setError('Enter your shul’s name.');
                event.currentTarget.querySelector<HTMLInputElement>('[name="shulName"]')?.focus();
                return;
            }
            try {
                saveShulRegistrationDraft(window.sessionStorage, { shulName: value('shulName'), shulAddress: value('shulAddress') });
                window.location.assign('/signup?shul=new&account=existing&step=review');
            } catch {
                setError('Unable to keep your shul details for sign-in. Allow storage for this site and try again.');
            }
            return;
        }
        const password = value('password');
        setError('');
        if (signup && password !== value('confirmPassword')) { setError('Your passwords don’t match.'); return; }
        setBusy(true);
        try {
            const details = signup ? { title: value('title'), firstName: value('firstName').trim(), lastName: value('lastName').trim(),
                ...(newShul ? { shulName: value('shulName').trim(), shulAddress: value('shulAddress').trim() }
                    : { shulCode: value('shulCode').trim().toUpperCase() }) } : {};
            const response = await fetch(`/api/auth/${signup ? newShul ? 'register-shul' : 'register' : 'signin'}`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: value('email').trim(), password, ...details }),
            });
            if (!response.ok) {
                const failure = await response.json().catch(() => null);
                throw new Error(failure?.error || 'Unable to sign in. Please try again.');
            }
            if (newShul) {
                try { clearShulRegistrationDraft(window.sessionStorage); } catch { /* Registration has already succeeded. */ }
            }
            // A private shul's code creates the account but leaves it waiting for approval.
            const waiting = signup && !newShul && !(await response.json()).shulId;
            window.location.assign(newShul ? '/shulSettings' : waiting ? '/' : next);
        } catch (failure) {
            setError(failure instanceof Error ? failure.message : 'Unable to sign in. Please try again.');
            setBusy(false);
        }
    }

    if (reviewingShul) return <ShulRegistrationReview draft={shulDraft} account={account} accountError={error} />;

    const Container = inline ? 'div' : 'main';
    const Heading = inline ? 'h2' : 'h1';
    function switchMode(event: MouseEvent<HTMLAnchorElement>): void {
        if (!inline) return;
        event.preventDefault();
        inline.onModeChange(signup ? 'signin' : 'signup');
    }

    return <Container className={`auth-page${inline ? ' auth-page-inline' : ''}`}>
        {!inline && <a className="auth-brand" href="/">Gabbai</a>}
        <section className={`auth-card${signup ? ' auth-card-signup' : ''}`} aria-labelledby="auth-heading">
            <Heading id="auth-heading">{newShul ? 'Register your shul' : signup ? 'Create your account' : 'Sign In'}</Heading>
            <p className={newShul ? 'auth-shul-intro' : undefined}>{existingAccount ? 'Enter your shul details, then review the changes using your existing account.'
                : newShul ? 'Add your congregation and create your administrator account. You’ll receive a shul code to share with your members.'
                : inline ? signup ? `Create an account${inline.shulName ? ` and connect to ${inline.shulName}` : ''}, then review and confirm your reading.`
                    : 'Sign in to use your saved profile. You’ll return to this reading to confirm your registration.'
                : signup ? 'Enter your shul code or search for your congregation to get started.' : 'Your shul, readings, and preferences in one place.'}</p>
            <form onSubmit={submit} onKeyDown={navigateFields}>
                <fieldset disabled={busy}>
                    <legend className="visually-hidden">{newShul ? 'Register shul and administrator' : signup ? 'Create Account' : 'Sign In'}</legend>
                    {signup && <>
                        {newShul ? <>
                            <div className="auth-field"><label htmlFor="auth-shulName">Shul name</label><input id="auth-shulName" name="shulName" autoComplete="organization" required maxLength={254} defaultValue={shulDraft?.shulName ?? ''} /></div>
                            <div className="auth-field"><label htmlFor="auth-shulAddress">Shul address <span>(optional)</span></label><input id="auth-shulAddress" name="shulAddress" autoComplete="street-address" maxLength={254} defaultValue={shulDraft?.shulAddress ?? ''} /></div>
                            {!existingAccount && <>
                                <h2 className="auth-section-heading">Your administrator account</h2>
                                <button type="submit" name="accountAction" value="existing" formNoValidate className="auth-demo-button auth-existing-account">Use My Existing Account</button>
                            </>}
                        </> : inline?.shulCode ? <input type="hidden" name="shulCode" value={inline.shulCode} /> : <ShulCodeField />}
                        {!existingAccount && <div className="auth-name-fields">
                            <div className="auth-field"><label htmlFor="auth-title">Title</label>
                                <select id="auth-title" name="title" autoComplete="honorific-prefix" required defaultValue="">
                                    <option value="" disabled>Select</option>
                                    {userTitles.map(title => <option key={title} value={title}>{title}</option>)}
                                </select>
                            </div>
                            <div className="auth-field"><label htmlFor="auth-firstName">First name</label><input id="auth-firstName" name="firstName" autoComplete="given-name" required maxLength={254} /></div>
                            <div className="auth-field"><label htmlFor="auth-lastName">Last name</label><input id="auth-lastName" name="lastName" autoComplete="family-name" required maxLength={254} /></div>
                        </div>}
                    </>}
                    {existingAccount ? <div className="auth-existing-account-details">
                        <p className="auth-hint">You’ll review your shul and any membership changes before confirming. Sign in on the next step if needed.</p>
                        <a href="/signup?shul=new">Create a New Account Instead</a>
                    </div> : <>
                        <div className="auth-field"><label htmlFor="auth-email">Email</label><input id="auth-email" name="email" type="email" autoComplete="username" required maxLength={254} /></div>
                        <div className={signup ? 'auth-pair' : undefined}>
                            <div className="auth-field"><label htmlFor="auth-password">Password</label>
                                <input id="auth-password" name="password" type={showPassword ? 'text' : 'password'} autoComplete={signup ? 'new-password' : 'current-password'}
                                    required minLength={signup ? 12 : 1} maxLength={128} aria-describedby={signup ? 'auth-password-hint' : undefined} />
                            </div>
                            {signup && <div className="auth-field"><label htmlFor="auth-confirmPassword">Confirm password</label>
                                <input id="auth-confirmPassword" name="confirmPassword" type={showPassword ? 'text' : 'password'} autoComplete="new-password" required minLength={12} maxLength={128} />
                            </div>}
                        </div>
                        <div className="auth-password-options">
                            {signup && <span id="auth-password-hint">Use 12–128 characters.</span>}
                            <label><input type="checkbox" checked={showPassword} onChange={event => setShowPassword(event.target.checked)} />Show password</label>
                        </div>
                    </>}
                    {error && <p className="auth-error" role="alert">{error}</p>}
                    <button className="auth-submit" type="submit">{busy ? newShul ? 'Registering Shul…' : signup ? 'Creating Account…' : 'Signing In…' : existingAccount ? 'Continue to Review' : newShul ? 'Register Shul & Create Account' : signup ? 'Create Account' : 'Sign In'}</button>
                    {!signup && !newShul && <p className="auth-switch">New to Gabbai? <a href={otherUrl} onClick={switchMode}>Create an account</a></p>}
                    {!inline && !newShul && <div className="auth-guest-browse"><a href="/browse">Browse as Guest</a><span>View a shul’s schedule and page without an account.</span>
                        {(guestMemory.readings.length > 0 || guestMemory.stars.length > 0) && <a href="/guest-readings">My Readings on This Browser</a>}
                    </div>}
                    {!inline && !signup && demoAvailable && <div className="auth-demo-signin">
                        <span>Explore with the demo account</span>
                        <button type="button" className="auth-demo-button" onClick={() => { void signinDemo(); }}>
                            {demoBusy ? 'Signing In to Demo…' : 'Sign In to Demo'}
                        </button>
                    </div>}
                    {busy && <span className="visually-hidden" role="status">{signup ? 'Creating your account' : 'Signing in'}</span>}
                </fieldset>
            </form>
            {signup && !newShul && <p className="auth-switch">Already have an account? <a href={otherUrl} onClick={switchMode}>Sign In</a></p>}
        </section>
        {!inline && <p className="auth-switch auth-shul-registration">{newShul ? 'Joining an existing shul?' : 'Setting up your congregation?'} <a href={newShul ? `/signup?${new URLSearchParams({ next })}` : '/signup?shul=new'}>{newShul ? 'Join your shul' : 'Register your shul'}</a></p>}
    </Container>;
}
