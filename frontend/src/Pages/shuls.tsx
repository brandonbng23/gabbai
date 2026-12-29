import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ShulMembership, User } from '../../../interfaces/user.mts';
import { getConnectedShuls, switchShul } from '../api.ts';
import type { PendingJoinRequest } from '../api.ts';
import { PendingJoinRequests } from '../Components/pendingJoinRequests.tsx';
import { settleChanges } from '../localFirst.ts';
import { ConnectShulDialog } from '../Components/connectShulDialog.tsx';
import { LoadingSkeleton } from '../Components/loadingSkeleton.tsx';
import { ProfilePicture } from '../Components/profilePicture.tsx';

export default function ShulSelectorPage({ user, onSelected }: { user: User; onSelected: (user: User) => void }) {
    const [memberships, setMemberships] = useState<ShulMembership[]>([]);
    const [requests, setRequests] = useState<PendingJoinRequest[]>([]);
    const [activeShulId, setActiveShulId] = useState(user.shulId);
    const [loading, setLoading] = useState(true);
    const [switchingId, setSwitchingId] = useState<string | null>(null);
    const [connecting, setConnecting] = useState(false);
    const [error, setError] = useState('');
    const [retry, setRetry] = useState(0);

    useEffect(() => {
        const controller = new AbortController();
        setLoading(true); setError('');
        getConnectedShuls(controller.signal).then(result => {
            if (!controller.signal.aborted) { setMemberships(result.memberships); setRequests(result.requests); setActiveShulId(result.activeShulId); }
        }).catch(failure => { if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'Unable to load your shuls.'); })
            .finally(() => { if (!controller.signal.aborted) setLoading(false); });
        return () => controller.abort();
    }, [user.id, retry]);

    async function select(shulId: string) {
        if (switchingId) return;
        setSwitchingId(shulId); setError('');
        try {
            // Stars belong to the shul that is active when they arrive.
            await settleChanges(user.id);
            onSelected(await switchShul(shulId));
        }
        catch (failure) { setError(failure instanceof Error ? failure.message : 'Unable to switch shuls.'); setSwitchingId(null); }
    }

    if (loading) return <LoadingSkeleton page variant="shuls" />;

    return <main className="shul-selector-page">
        <header className="shul-selector-heading">
            <h1>Choose Your Shul</h1>
            {memberships.length === 0 && <p>Connect your first shul to get started.</p>}
        </header>
        {error && <div className="shul-selector-feedback" role="alert">{error}
            <button type="button" disabled={Boolean(switchingId)} onClick={() => setRetry(value => value + 1)}>Try Again</button>
        </div>}
        <ul className="shul-selector-grid" aria-label="Your shuls" aria-busy={Boolean(switchingId)}>
            {memberships.map(membership => <li key={membership.shulId}>
                <button type="button" className="shul-selector-card" disabled={Boolean(switchingId)}
                    aria-label={`Open ${membership.shulName}`} aria-current={membership.shulId === activeShulId ? 'true' : undefined}
                    onClick={() => { void select(membership.shulId); }}>
                    <ProfilePicture src={membership.pictureUrl} name={membership.shulName} square />
                    <strong>{membership.shulName}</strong>
                    <span className="shul-selector-role">{switchingId === membership.shulId ? 'Opening…' : ({ admin: 'Administrator', member: 'Member', guest: 'Guest' })[membership.role]}</span>
                    <span className="shul-selector-badges">
                        {membership.shulId === activeShulId && <span>Current Shul</span>}
                        {membership.frozen && <span className="shul-selector-frozen">Frozen</span>}
                    </span>
                </button>
            </li>)}
            <li><button type="button" className="shul-selector-card shul-selector-add" disabled={Boolean(switchingId) || user.frozen}
                onClick={() => setConnecting(true)}>
                <span className="shul-selector-add-picture" aria-hidden="true">+</span>
                <strong>Add a Shul</strong>
                <span className="shul-selector-role">Connect another community</span>
            </button></li>
        </ul>
        <PendingJoinRequests requests={requests} onCancelled={id => setRequests(previous => previous.filter(item => item.shulId !== id))} />
        <a className="shul-selector-browse" href="/browse">Browse Without Joining</a>
        {user.frozen && <p className="shul-selector-note">Connecting another shul is unavailable while your current membership is frozen. You can still select a connected shul.</p>}
        {switchingId && <span className="visually-hidden" role="status">Opening your shul…</span>}
        {connecting && createPortal(<ConnectShulDialog user={user} onClose={() => setConnecting(false)} onConnected={onSelected}
            onRequested={() => { getConnectedShuls(new AbortController().signal).then(result => setRequests(result.requests)).catch(() => { /* Shown on the next visit. */ }); }} />, document.body)}
    </main>;
}
