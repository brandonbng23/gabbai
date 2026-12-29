import { useState } from 'react';
import { createPortal } from 'react-dom';
import type { User } from '../../../interfaces/user.mts';
import { ConnectShulDialog } from './connectShulDialog.tsx';

// Made-up text for the blurred backdrop. Never put the shul's real details here, since a blur is easy to remove.
const previewRows = [['Torah Service Time', 'Shabbat, 10:00 AM'], ['Address', '123 Main Street'], ['Phone', '(555) 555-0100'], ['Email', 'office@example.com'], ['Website', 'www.example.com']];

export function PrivateShulInfo({ user, onConnected }: { user: User | null; onConnected: (user: User) => void }) {
    const [connecting, setConnecting] = useState(false);
    const next = window.location.pathname + window.location.search;
    return <section className="my-shul-card private-shul-info" aria-labelledby="private-shul-info-heading">
        <dl className="private-shul-info-preview" aria-hidden="true">
            {previewRows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
        </dl>
        <div className="private-shul-info-prompt">
            <h2 id="private-shul-info-heading">Private Shul</h2>
            <p>Only members can see this shul’s information. {user ? 'Enter its shul code to request to join.' : 'Sign in, then enter its shul code to request to join.'}</p>
            <div className="guest-browse-actions">
                {user ? <button type="button" className="guest-browse-primary" disabled={user.frozen} onClick={() => setConnecting(true)}>Request to Join</button>
                    : <a className="guest-browse-primary" href={`/signin?${new URLSearchParams({ next })}`}>Sign In & Request to Join</a>}
            </div>
        </div>
        {user && connecting && createPortal(<ConnectShulDialog user={user} onClose={() => setConnecting(false)}
            onConnected={onConnected} onRequested={() => { /* The dialog confirms the request. */ }} />, document.body)}
    </section>;
}
