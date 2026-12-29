import { useState } from 'react';
import { cancelJoinRequest } from '../api.ts';
import type { PendingJoinRequest } from '../api.ts';

export function PendingJoinRequests({ requests, onCancelled }: { requests: PendingJoinRequest[]; onCancelled: (shulId: string) => void }) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    async function cancel(shulId: string) {
        if (busy) return;
        setBusy(true); setError('');
        try { await cancelJoinRequest(shulId); onCancelled(shulId); }
        catch (failure) { setError(failure instanceof Error ? failure.message : 'Unable to cancel this request.'); }
        finally { setBusy(false); }
    }

    if (!requests.length) return null;
    return <section className="pending-joins" aria-labelledby="pending-joins-heading">
        <h2 id="pending-joins-heading">Waiting for Approval</h2>
        <ul>{requests.map(request => <li key={request.shulId}>
            <div><strong>{request.shulName}</strong><span>An administrator needs to approve your request.</span></div>
            <button type="button" className="settings-reset-btn" disabled={busy} aria-label={`Cancel request to join ${request.shulName}`}
                onClick={() => { void cancel(request.shulId); }}>Cancel Request</button>
        </li>)}</ul>
        {error && <p className="shul-privacy-error" role="alert">{error}</p>}
    </section>;
}
