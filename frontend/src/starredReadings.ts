import { useEffect, useRef, useState } from 'react';
import type { StarredReading, UserReading } from '../../interfaces/user.mts';
import { readGuestMemory, updateGuestMemory } from './guestMemory.ts';
import { pendingChanges, saveLocally, subscribeToSync } from './localFirst.ts';

export type StarTarget = UserReading & { shulId?: string };
export interface ReadingStarActions {
    starredReadings?: StarredReading[];
    starError?: string;
    onReadingStarred?: (reading: StarTarget, starred: boolean) => Promise<void>;
}

export function sameReading(a: StarTarget, b: StarTarget): boolean {
    return a.shulId === b.shulId && a.dateString === b.dateString && a.desc === b.desc && a.aliyah === b.aliyah;
}

type LocalStar = { reading: StarredReading; starred: boolean };
export function applyLocalStars(readings: StarredReading[], changes: LocalStar[]): StarredReading[] {
    return changes.reduce((result, { reading, starred }) => {
        const existing = result.find(item => sameReading(item, reading));
        if (starred) return existing ? result : [...result, reading];
        return existing ? result.filter(item => item !== existing) : result;
    }, readings);
}

export function useStarredReadings(userId?: string, shulId?: string): ReadingStarActions {
    const [state, setState] = useState<{ userId?: string; readings?: StarredReading[]; error?: string }>({});
    const [attempt, setAttempt] = useState(0);
    // Stars changed since this page loaded are newer than any response still on its way.
    const localStars = useRef<LocalStar[]>([]);
    const readings = state.userId === userId ? state.readings : undefined;
    const error = state.userId === userId ? state.error : undefined;
    useEffect(() => {
        if (!userId) return;
        localStars.current = pendingChanges(userId).filter(change => change.kind === 'star');
        const remembered = applyLocalStars(readGuestMemory(undefined, userId).stars, localStars.current);
        // Show this browser's copy right away; the database copy replaces it below.
        if (remembered.length) setState({ userId, readings: remembered });
        const controller = new AbortController();
        fetch('/api/me/starred-readings', { signal: controller.signal, cache: 'no-store' })
            .then(async response => {
                if (!response.ok) throw new Error('Unable to load your starred readings. Refresh and try again.');
                return response.json() as Promise<StarredReading[]>;
            })
            .then(result => { if (!controller.signal.aborted) setState({ userId, readings: applyLocalStars(result, localStars.current) }); })
            .catch(failure => {
                if (!controller.signal.aborted) setState(previous => previous.userId === userId && previous.readings ? previous
                    : { userId, error: failure instanceof Error ? failure.message : 'Unable to load your starred readings.' });
            });
        return () => controller.abort();
    }, [userId, attempt]);

    useEffect(() => userId ? subscribeToSync(event => {
        if (event.userId !== userId || event.change?.kind !== 'star') return;
        const { reading, starred } = event.change;
        if (event.outcome === 'rejected') {
            // Drop the refused star from this browser and show what the database has.
            updateGuestMemory(memory => ({ ...memory, stars: applyLocalStars(memory.stars, [{ reading, starred: !starred }]) }), undefined, userId);
            setAttempt(value => value + 1);
        } else if (event.outcome === 'saved' && starred && event.result) {
            const saved = event.result as StarredReading;
            setState(previous => previous.userId === userId ? { ...previous,
                readings: previous.readings?.map(item => sameReading(item, saved) ? saved : item) } : previous);
        }
    }) : undefined, [userId]);

    useEffect(() => {
        if (userId && readings) updateGuestMemory(memory => ({ ...memory, stars: readings.slice(0, 200) }), undefined, userId);
    }, [userId, readings]);

    async function onReadingStarred(target: StarTarget, starred: boolean): Promise<void> {
        if (!userId || !readings) throw new Error('Your starred readings are not loaded. Refresh and try again.');
        const reading: StarredReading = { shulName: '', ...target, shulId: target.shulId ?? shulId ?? '' };
        localStars.current = [...localStars.current.filter(item => !sameReading(item.reading, reading)), { reading, starred }];
        setState(previous => previous.userId === userId ? { userId, readings: applyLocalStars(previous.readings ?? [], [{ reading, starred }]) } : previous);
        saveLocally(userId, { kind: 'star', reading, starred });
    }

    return { starredReadings: userId ? readings : undefined, starError: error,
        onReadingStarred: userId ? onReadingStarred : undefined };
}
