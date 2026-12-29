import { useEffect, useState } from 'react';
import type { SignificantPortion } from '../../interfaces/significantPortions.mts';
import type { StarredReading, User } from '../../interfaces/user.mts';
import { browserStorage } from './guestMemory.ts';

/**
 * Personal changes are saved in this browser first and sent to the database in
 * the background. Only idempotent changes to one person's own view belong here:
 * anything the server may refuse (registrations, roles, shul settings) must
 * still wait for its answer.
 */
export type LocalChange =
    | { kind: 'star'; reading: StarredReading; starred: boolean }
    | { kind: 'message-read'; messageId: string; read: boolean }
    | { kind: 'message-trash'; messageId: string; trashed: boolean }
    | { kind: 'significant-portions'; portions: SignificantPortion[] };
export interface SyncEvent { userId: string; outcome: 'saved' | 'rejected' | 'waiting' | 'synced'; change?: LocalChange; result?: unknown; error?: string }
interface PendingChange { key: string; stamp: string; change: LocalChange }
type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const storageKey = (userId: string) => `gabbai.pending.v1.${encodeURIComponent(userId)}`;
// Used only while browser storage is blocked or full.
const unsaved = new Map<string, PendingChange[]>();
const listeners = new Set<(event: SyncEvent) => void>();
const running = new Map<string, Promise<void>>();
const text = (value: unknown): value is string => typeof value === 'string' && value.length > 0;

function changeKey(change: LocalChange): string {
    if (change.kind === 'star') return JSON.stringify(['star', change.reading.shulId, change.reading.dateString, change.reading.desc, change.reading.aliyah]);
    return 'messageId' in change ? `${change.kind}:${change.messageId}` : change.kind;
}

function validChange(change: LocalChange | undefined): boolean {
    if (change?.kind === 'star') return typeof change.starred === 'boolean' && text(change.reading?.shulId) && text(change.reading.dateString)
        && text(change.reading.desc) && Number.isInteger(change.reading.aliyah);
    if (change?.kind === 'message-read') return text(change.messageId) && typeof change.read === 'boolean';
    if (change?.kind === 'message-trash') return text(change.messageId) && typeof change.trashed === 'boolean';
    return change?.kind === 'significant-portions' && Array.isArray(change.portions);
}

function readPending(userId: string, storage: StorageLike | undefined): PendingChange[] {
    const held = unsaved.get(userId);
    if (held) return held;
    try {
        const value: unknown = JSON.parse(storage?.getItem(storageKey(userId)) ?? '[]');
        return Array.isArray(value) ? value.filter(item => text(item?.key) && text(item.stamp) && validChange(item.change)) : [];
    } catch { return []; }
}

function writePending(userId: string, pending: PendingChange[], storage: StorageLike | undefined): void {
    try {
        if (!storage) throw new Error('Storage unavailable');
        if (pending.length) storage.setItem(storageKey(userId), JSON.stringify(pending));
        else storage.removeItem(storageKey(userId));
        unsaved.delete(userId);
    } catch {
        if (pending.length) unsaved.set(userId, pending);
        else unsaved.delete(userId);
    }
}

export function pendingChanges(userId: string, storage: StorageLike | undefined = browserStorage()): LocalChange[] {
    return readPending(userId, storage).map(item => item.change);
}

export function subscribeToSync(listener: (event: SyncEvent) => void): () => void {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
}
const emit = (event: SyncEvent) => { for (const listener of [...listeners]) listener(event); };

/** Save in this browser now; a newer change to the same thing replaces the older one. */
export function queueChange(userId: string, change: LocalChange, storage: StorageLike | undefined = browserStorage()): void {
    const key = changeKey(change);
    writePending(userId, [...readPending(userId, storage).filter(item => item.key !== key),
        { key, stamp: `${Date.now()}-${Math.random()}`, change }], storage);
}
export function saveLocally(userId: string, change: LocalChange): void {
    queueChange(userId, change);
    void flushChanges(userId);
}

function requestFor(change: LocalChange): { path: string; method: string; body: unknown } {
    switch (change.kind) {
        case 'star': {
            const { shulId, dateString, desc, aliyah } = change.reading;
            return { path: '/api/me/starred-readings', method: change.starred ? 'PUT' : 'DELETE', body: { shulId, dateString, desc, aliyah } };
        }
        case 'message-read':
            return { path: `/api/me/messages/${encodeURIComponent(change.messageId)}/${change.read ? 'read' : 'unread'}`, method: 'PATCH', body: {} };
        case 'message-trash':
            return { path: `/api/me/messages/${encodeURIComponent(change.messageId)}/trash`, method: 'PATCH', body: { trashed: change.trashed } };
        case 'significant-portions':
            return { path: '/api/me/significant-portions', method: 'PATCH', body: { portions: change.portions } };
    }
}

async function drain(userId: string, storage: StorageLike | undefined, send: typeof fetch): Promise<boolean> {
    let sent = false;
    for (;;) {
        const next = readPending(userId, storage)[0];
        if (!next) {
            if (sent) emit({ userId, outcome: 'synced' });
            return true;
        }
        const { path, method, body } = requestFor(next.change);
        let response: Response;
        try {
            response = await send(path, { method, keepalive: true, signal: AbortSignal.timeout(15_000),
                // The server refuses the change if another account has since signed in here.
                headers: { 'Content-Type': 'application/json', 'X-Gabbai-User': encodeURIComponent(userId) }, body: JSON.stringify(body) });
        } catch {
            emit({ userId, outcome: 'waiting' });
            return false;
        }
        // Signed out, rate limited, or a server problem: keep the change for later.
        if (response.status === 401 || response.status === 408 || response.status === 429 || response.status >= 500) {
            emit({ userId, outcome: 'waiting' });
            return false;
        }
        const result = await response.json().catch(() => null);
        const pending = readPending(userId, storage);
        const superseded = !pending.some(item => item.stamp === next.stamp);
        writePending(userId, pending.filter(item => item.stamp !== next.stamp), storage);
        sent = true;
        if (superseded) continue;
        if (response.ok) emit({ userId, outcome: 'saved', change: next.change, result });
        else emit({ userId, outcome: 'rejected', change: next.change, error: result?.error || 'Please try again.' });
    }
}

export function flushChanges(userId: string, storage: StorageLike | undefined = browserStorage(), send: typeof fetch = fetch): Promise<void> {
    const current = running.get(userId);
    if (current) return current;
    if (!readPending(userId, storage).length) return Promise.resolve();
    const work = () => drain(userId, storage, send);
    const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
    // One tab at a time, so changes reach the database in the order they were made.
    const run = (locks ? locks.request(storageKey(userId), work) : work()).then(done => {
        running.delete(userId);
        if (done && readPending(userId, storage).length) return flushChanges(userId, storage, send);
    }, () => { running.delete(userId); });
    running.set(userId, run);
    return run;
}

/** Give pending changes a moment to arrive before something that depends on them. */
export async function settleChanges(userId: string, wait = 3000): Promise<void> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([flushChanges(userId), new Promise<void>(resolve => { timer = setTimeout(resolve, wait); })]);
    clearTimeout(timer);
}

export function withPendingPortions(user: User): User {
    const change = pendingChanges(user.id).find(item => item.kind === 'significant-portions');
    return change ? { ...user, settings: { ...user.settings, significantPortions: change.portions } } : user;
}

export function withPendingMessages<T extends { id: string; readAt: string | null }>(userId: string, messages: T[], folder: 'inbox' | 'trash'): T[] {
    const changes = pendingChanges(userId);
    return messages.filter(message => !changes.some(change => change.kind === 'message-trash' && change.messageId === message.id
        && change.trashed !== (folder === 'trash'))).map(message => {
        const read = changes.find(change => change.kind === 'message-read' && change.messageId === message.id);
        return read?.kind === 'message-read' ? { ...message, readAt: read.read ? message.readAt ?? new Date().toISOString() : null } : message;
    });
}

/** Send leftovers on load, retry while waiting, and report only what needs attention. */
export function useBackgroundSync(userId?: string) {
    const [state, setState] = useState<{ userId?: string; waiting: boolean; error: string }>({ waiting: false, error: '' });
    useEffect(() => {
        if (!userId) return;
        let delay = 5000;
        let timer: ReturnType<typeof setTimeout> | undefined;
        const flush = () => { void flushChanges(userId); };
        const unsubscribe = subscribeToSync(event => {
            if (event.userId !== userId) return;
            if (event.outcome === 'waiting') {
                clearTimeout(timer);
                timer = setTimeout(flush, delay);
                delay = Math.min(delay * 2, 60_000);
            } else delay = 5000;
            setState(previous => ({ userId, waiting: event.outcome === 'waiting',
                error: event.outcome === 'rejected' ? event.error ?? '' : previous.userId === userId ? previous.error : '' }));
        });
        flush();
        window.addEventListener('online', flush);
        window.addEventListener('focus', flush);
        return () => { unsubscribe(); clearTimeout(timer); window.removeEventListener('online', flush); window.removeEventListener('focus', flush); };
    }, [userId]);
    const current = state.userId === userId ? state : { waiting: false, error: '' };
    return { waiting: current.waiting, error: current.error, dismiss: () => setState(previous => ({ ...previous, error: '' })) };
}
