import { useEffect, useState } from 'react';
import { GUEST_MEMORY_EVENT, browserMemoryKey, readGuestMemory } from './guestMemory.ts';

export function useGuestMemory(userId?: string) {
    const [state, setState] = useState(() => ({ userId, memory: readGuestMemory(undefined, userId) }));
    useEffect(() => {
        const refresh = () => setState({ userId, memory: readGuestMemory(undefined, userId) });
        const changed = (event: StorageEvent) => { if (event.key === browserMemoryKey(userId) || event.key === null) refresh(); };
        window.addEventListener(GUEST_MEMORY_EVENT, refresh);
        window.addEventListener('storage', changed);
        refresh();
        return () => { window.removeEventListener(GUEST_MEMORY_EVENT, refresh); window.removeEventListener('storage', changed); };
    }, [userId]);
    return state.userId === userId ? state.memory : readGuestMemory(undefined, userId);
}
