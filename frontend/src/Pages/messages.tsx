import PaperPlaneIcon from '../Components/paperPlaneIcon.tsx';
import { useEffect, useRef, useState } from 'react';
import { getCurrentUserMessages, getMessageCounts } from '../api.ts';
import { saveLocally, settleChanges, subscribeToSync, withPendingMessages } from '../localFirst.ts';
import type { LocalChange } from '../localFirst.ts';
import type { Message, MessageCounts, User } from '../api.ts';
import MessageCard from '../Components/messageCard.tsx';
import { ProfilePicture } from '../Components/profilePicture.tsx';
import MessageComposer from '../Components/messageComposer.tsx';
import MessageThread from '../Components/messageThread.tsx';
import { LoadingSkeleton } from '../Components/loadingSkeleton.tsx';
import type { MessageDraft } from '../Components/messageComposer.tsx';
import { useMessageTrashConfirmation } from '../Components/useMessageTrashConfirmation.tsx';

const pageSize = 50;

export default function Messages({ user }: { user: User }) {
    const [messages, setMessages] = useState<Message[]>([]);
    const [counts, setCounts] = useState<MessageCounts | null>(null);
    const [loading, setLoading] = useState<boolean>(true);
    const [error, setError] = useState<string>('');
    const [offset, setOffset] = useState<number>(0);
    const [attempt, setAttempt] = useState<number>(0);
    const [selectedMsg, setSelectedMsg] = useState<Message | null>(null);
    const [localChanges, setLocalChanges] = useState(0);
    const refreshedChanges = useRef(0);
    const [unreadOnly, setUnreadOnly] = useState(false);
    const [sort, setSort] = useState<'oldest' | 'newest'>('newest');
    const [folder, setFolder] = useState<'inbox' | 'trash'>('inbox');
    const [actionBusy, setActionBusy] = useState(false);
    const visibleMessages = unreadOnly ? messages.filter(message => message.readAt === null) : messages;
    const [compose, setCompose] = useState<boolean>(false);
    const [draft, setDraft] = useState<MessageDraft>({ destination: user.role === 'admin' ? 'members' : 'shul', subject: '', body: '', recipientIds: [] });
    const [composeNotice, setComposeNotice] = useState('');
    const { confirmTrash, confirmationDialog } = useMessageTrashConfirmation();

    // Read and trash changes show and save in this browser at once, then sync in the background.
    function applyMessageChange(change: LocalChange) {
        saveLocally(user.id, change);
        setLocalChanges(previous => previous + 1);
    }

    function updatedSelectedMsg(message: Message) {
        const readAt = message.readAt ?? new Date().toISOString();
        setSelectedMsg({ ...message, readAt });
        setCompose(false);
        if (message.readAt !== null) return;
        setMessages(previous => previous.map(item => item.id === message.id ? { ...item, readAt } : item));
        if (folder === 'inbox') setCounts(previous => previous && { ...previous, unread: Math.max(0, previous.unread - 1) });
        applyMessageChange({ kind: 'message-read', messageId: message.id, read: true });
    }

    async function updateSelectedMessage(action: 'unread' | 'trash') {
        const message = selectedMsg;
        if (!message || actionBusy) return;
        const unread = message.readAt === null ? 1 : 0;
        if (action === 'unread') {
            setMessages(previous => previous.map(item => item.id === message.id ? { ...item, readAt: null } : item));
            setSelectedMsg({ ...message, readAt: null });
            if (folder === 'inbox' && !unread) setCounts(previous => previous && { ...previous, unread: previous.unread + 1 });
            applyMessageChange({ kind: 'message-read', messageId: message.id, read: false });
            return;
        }
        const trashed = folder !== 'trash';
        if (trashed && !await confirmTrash(message)) return;
        const moved = trashed ? 1 : -1;
        setMessages(previous => previous.filter(item => item.id !== message.id));
        setCounts(previous => previous && { ...previous, all: Math.max(0, previous.all - moved),
            trash: Math.max(0, previous.trash + moved), unread: Math.max(0, previous.unread - moved * unread) });
        setSelectedMsg(null);
        setComposeNotice(!trashed ? 'Message restored.' : message.replyRestoresInbox
            ? 'Moved to your Trash only. A new reply will return this conversation to your inbox, even after the 30-day Trash period.'
            : 'Moved to Trash. It will be permanently deleted after 30 days.');
        applyMessageChange({ kind: 'message-trash', messageId: message.id, trashed });
    }

    useEffect(() => subscribeToSync(event => {
        // The page-level notice explains a refused change; reload what the database has.
        if (event.userId === user.id && event.outcome === 'rejected' && event.change && 'messageId' in event.change) setAttempt(previous => previous + 1);
    }), [user.id]);

    useEffect(() => {
        const controller = new AbortController();
        setLoading(true);
        setError('');
        setSelectedMsg(null);
        settleChanges(user.id).then(() => Promise.all([
            getCurrentUserMessages(controller.signal, { limit: pageSize, offset, folder, sort, unread: unreadOnly }),
            getMessageCounts(controller.signal),
        ]))
            .then(([result, totals]) => {
                if (!controller.signal.aborted) {
                    setMessages(withPendingMessages(user.id, result, folder));
                    setCounts(totals);
                }
            })
            .catch(failure => {
                if (!controller.signal.aborted)
                    setError(failure instanceof Error ? failure.message : 'Unable to load your messages.');
            })
            .finally(() => { if (!controller.signal.aborted) setLoading(false); });
        return () => controller.abort();
    }, [offset, attempt, folder, sort, unreadOnly, user.id]);

    useEffect(() => {
        if (actionBusy || loading) return;
        const controller = new AbortController();
        let pending = false;
        async function refreshInbox() {
            if (pending || document.visibilityState === 'hidden') return;
            pending = true;
            try {
                await settleChanges(user.id);
                if (controller.signal.aborted) return;
                const [loaded, totals] = await Promise.all([
                    getCurrentUserMessages(controller.signal, { limit: pageSize, offset, folder, sort, unread: unreadOnly }),
                    getMessageCounts(controller.signal),
                ]);
                if (!controller.signal.aborted) {
                    const result = withPendingMessages(user.id, loaded, folder);
                    setMessages(result);
                    setCounts(totals);
                    setSelectedMsg(previous => {
                        if (!previous || (previous.trashExpiresAt && new Date(previous.trashExpiresAt).getTime() <= Date.now())) return null;
                        return result.find(message => message.id === previous.id) ?? previous;
                    });
                }
            } catch {
                // Keep the current inbox visible; the next refresh can retry.
            } finally { pending = false; }
        }
        if (refreshedChanges.current !== localChanges) {
            refreshedChanges.current = localChanges;
            void refreshInbox();
        }
        const interval = window.setInterval(() => void refreshInbox(), 10000);
        const focus = () => void refreshInbox();
        window.addEventListener('focus', focus);
        return () => { controller.abort(); window.clearInterval(interval); window.removeEventListener('focus', focus); };
    }, [offset, folder, sort, unreadOnly, actionBusy, loading, localChanges, user.id]);

    return <main className="messages-page" aria-label="My messages" aria-busy={loading}>
        {confirmationDialog}
        <header className="inbox-header">
            <div>
                <h1>My Messages</h1>
                {composeNotice && <p role="status">{composeNotice}</p>}
            </div>
            {!compose ? <button
                type="button"
                className="inbox-compose"
                disabled={actionBusy || !user.shulId || user.frozen}
                title={!user.shulId ? 'Join a shul to send messages' : undefined}
                onClick={() => { setCompose(true); setSelectedMsg(null); setComposeNotice(''); }}
            >
                <PaperPlaneIcon />
                Compose
            </button> : <button
                type="button"
                className="inbox-compose"
                disabled={actionBusy}
                onClick={() => setCompose(false)}
            >
                <svg xmlns="http://www.w3.org/2000/svg" width="15" height="16"viewBox="0 0 640 640" fill="currentColor" aria-hidden="true">
                    <path d="M183.1 137.4C170.6 124.9 150.3 124.9 137.8 137.4C125.3 149.9 125.3 170.2 137.8 182.7L275.2 320L137.9 457.4C125.4 469.9 125.4 490.2 137.9 502.7C150.4 515.2 170.7 515.2 183.2 502.7L320.5 365.3L457.9 502.6C470.4 515.1 490.7 515.1 503.2 502.6C515.7 490.1 515.7 469.8 503.2 457.3L365.8 320L503.1 182.6C515.6 170.1 515.6 149.8 503.1 137.3C490.6 124.8 470.3 124.8 457.8 137.3L320.5 274.7L183.1 137.4z"/></svg>
                    Close
             </button>
            }
        </header>
        {!user.shulId && <p className="membership-notice">You can read and organize your saved messages. <a href="/schedule">Join a Shul</a> to send new messages or reply to its conversations.</p>}
        <div className="inbox">
            <div className="message-list-panel">
                <div className="msg-filters" role="group" aria-label="Message filters">
                    <div className="msg-filter-group" role="group" aria-label="Sort order">
                    <button type="button" disabled={actionBusy} aria-pressed={sort === 'newest'} onClick={() => { setSort('newest'); setOffset(0); }}>Newest</button>
                    <button type="button" disabled={actionBusy} aria-pressed={sort === 'oldest'} onClick={() => { setSort('oldest'); setOffset(0); }}>Oldest</button>
                    </div>
                    <span className="msg-filter-separator" aria-hidden="true">·</span>
                    <div className="msg-filter-group" role="group" aria-label="Message status">
                    <button type="button" disabled={actionBusy} aria-pressed={folder === 'inbox' && !unreadOnly} onClick={() => { setFolder('inbox'); setUnreadOnly(false); setOffset(0); }}>Inbox <span className="msg-filter-count">{counts?.all ?? '–'}</span></button>
                    <button type="button" disabled={actionBusy} aria-pressed={folder === 'inbox' && unreadOnly} onClick={() => { setFolder('inbox'); setUnreadOnly(true); setOffset(0); }}>Unread <span className="msg-filter-count">{counts?.unread ?? '–'}</span></button>
                    <button type="button" disabled={actionBusy} aria-pressed={folder === 'trash'} onClick={() => { setFolder('trash'); setUnreadOnly(false); setOffset(0); }}>Trash <span className="msg-filter-count">{counts?.trash ?? '–'}</span></button>
                    </div>
                </div>

                {folder === 'trash' && <p className="trash-retention-notice" role="note">Trash is cleared after 30 days. {user.role === 'admin'
                    ? 'Deleting a shul conversation only hides it from your inbox. A new reply brings it back, even after it has been removed from Trash.'
                    : 'Restore messages before then to keep them.'}</p>}
                <div className="message-list">
                    {loading ? <LoadingSkeleton variant="messages" />
                        : error ? <div role="alert">
                            <p>{error}</p>
                            <button type="button" onClick={() => setAttempt(previous => previous + 1)}>Try again</button>
                        </div>
                        : visibleMessages.length ? visibleMessages.map(message => (
                            <button
                                key={message.id}
                                type="button"
                                className="message-select"
                                disabled={actionBusy}
                                aria-pressed={selectedMsg?.id === message.id}
                                onClick={() => updatedSelectedMsg(message)}
                            >
                                <MessageCard message={message} />
                            </button>
                        ))
                        : <p>{offset ? 'No more messages.' : folder === 'trash' ? 'Trash is empty.' : unreadOnly ? 'No unread messages.' : 'No messages yet.'}</p>}
                    {!loading && !error && (offset > 0 || messages.length === pageSize) && <nav aria-label="Message pages">
                        <button type="button" disabled={actionBusy || offset === 0} onClick={() => setOffset(previous => Math.max(0, previous - pageSize))}>Previous page</button>
                        <button type="button" disabled={actionBusy || messages.length < pageSize} onClick={() => setOffset(previous => previous + pageSize)}>Next page</button>
                    </nav>}
                </div>
            </div>
            { !compose ? <>
                <section key={selectedMsg?.id ?? 'empty'} className={selectedMsg || loading ? "message-view" : "no-message-view"} aria-label="Message details">
                    {loading && !selectedMsg ? <LoadingSkeleton variant="message-view" /> : selectedMsg ?
                    <>
                        <header className="message-detail-header">
                            <div className="msg-buttons">
                                <button
                                    type="button"
                                    disabled={actionBusy}
                                    onClick={() => {
                                        if (selectedMsg.readAt === null) updatedSelectedMsg(selectedMsg);
                                        else void updateSelectedMessage('unread');
                                    }}
                                >
                                    {selectedMsg.readAt === null ? 'Mark as Read' : 'Mark as Unread'}
                                </button>
                                <button type="button" className={folder === 'trash' ? '' : 'msg-delete'} disabled={actionBusy} title={folder === 'trash' ? 'Restore before the 30-day deadline' : selectedMsg.replyRestoresInbox ? 'Move to your Trash only. A new reply will bring it back.' : 'Move to Trash. Permanently deleted after 30 days.'} onClick={() => void updateSelectedMessage('trash')}>{folder === 'trash' ? 'Restore' : 'Delete'}</button>
                            </div>
                            {selectedMsg.trashExpiresAt && <p className="message-trash-policy">{selectedMsg.replyRestoresInbox
                                    ? `Removed from your Trash on ${new Date(selectedMsg.trashExpiresAt).toLocaleString()}. A new reply will still return it to your inbox.`
                                    : `Will be permanently deleted on ${new Date(selectedMsg.trashExpiresAt).toLocaleString()}. Restore before then to keep it.`}</p>}

                            <h2>{selectedMsg.subject}</h2>
                            {(selectedMsg.recipient || selectedMsg.sharedInbox) && <div className="message-shul-recipient">
                                <span className="msg-shul-recipient">{selectedMsg.recipient ? `To: ${selectedMsg.recipient.name}` : `${selectedMsg.sharedInbox?.name} · Shul inbox`}</span>
                                <p>{user.role === 'admin' && user.shulId === selectedMsg.shulId
                                    ? 'Shared shul conversation. Read status is shared; deleting only affects your inbox.'
                                    : 'This conversation is shared with the shul’s administrators.'}</p>
                            </div>}
                            <div className="message-detail-sender">
                                <ProfilePicture src={selectedMsg.sender.pictureUrl} name={selectedMsg.sender.name} small />
                                <div>
                                    <strong>{selectedMsg.sender.name}</strong>
                                    <time dateTime={selectedMsg.sendAt}>{Number.isNaN(new Date(selectedMsg.sendAt).getTime()) ? 'Unknown date' : new Date(selectedMsg.sendAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</time>
                                </div>
                            </div>
                        </header>
                        <div key={selectedMsg.id} className="message-detail-body" tabIndex={0} role="region" aria-label="Message conversation">
                            <MessageThread key={selectedMsg.id} userId={user.id} message={selectedMsg} busy={actionBusy} onBusyChange={setActionBusy}
                                onUpdate={(thread, totals) => {
                                    setCounts(totals);
                                    setMessages(previous => previous.map(message => message.id === selectedMsg.id
                                        ? { ...message, replyCount: thread.message.replyCount, lastReplyAt: thread.message.lastReplyAt }
                                        : message));
                                }} />
                        </div>
                    </>
                    : <div>
                        <svg className="inbox-empty-icon" xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 640 640" fill="currentColor" aria-hidden="true">
                            <path d="M112 128C85.5 128 64 149.5 64 176C64 191.1 71.1 205.3 83.2 214.4L291.2 370.4C308.3 383.2 331.7 383.2 348.8 370.4L556.8 214.4C568.9 205.3 576 191.1 576 176C576 149.5 554.5 128 528 128L112 128zM64 260L64 448C64 483.3 92.7 512 128 512L512 512C547.3 512 576 483.3 576 448L576 260L377.6 408.8C343.5 434.4 296.5 434.4 262.4 408.8L64 260z" />
                        </svg>
                        <p>Select a message to read it here.</p>
                    </div>}
                </section>
            </> : <>
                <MessageComposer user={user} draft={draft} onChange={setDraft}
                    busy={actionBusy} onBusyChange={setActionBusy}
                    onClose={() => setCompose(false)}
                    onDiscard={() => {
                        setDraft({ destination: user.role === 'admin' ? 'members' : 'shul', subject: '', body: '', recipientIds: [] });
                        setCompose(false);
                    }}
                    onSent={() => {
                        setCompose(false);
                        setDraft({ destination: user.role === 'admin' ? 'members' : 'shul', subject: '', body: '', recipientIds: [] });
                        setComposeNotice('Message sent.');
                        setAttempt(previous => previous + 1);
                    }} />
            </>}
        </div>
    </main>;
}
