import type { GuestRegistration } from './api.ts';
import type { StarredReading } from '../../interfaces/user.mts';
import { userTitles } from '../../interfaces/titles.mts';

export const GUEST_MEMORY_KEY = 'gabbai.guest.v1';
export const GUEST_MEMORY_EVENT = 'gabbai:guest-memory';
export interface RememberedReading extends StarredReading { readerName: string; savedAt: string; kind?: 'profile' | 'guest' }
export interface RecentShul { id: string; name: string }
export interface GuestMemory {
    version: 1;
    rememberDetails: boolean;
    details?: GuestRegistration;
    emailConfirmation: boolean;
    readings: RememberedReading[];
    stars: StarredReading[];
    shuls: RecentShul[];
    readingsView?: 'all' | 'upcoming' | 'completed' | 'guest' | 'starred';
    readingsQuery?: string;
}
export const emptyGuestMemory = (): GuestMemory => ({ version: 1, rememberDetails: true, emailConfirmation: true, readings: [], stars: [], shuls: [] });
type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const object = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === 'object' && !Array.isArray(value));
const text = (value: unknown, max = 254): value is string => typeof value === 'string' && value.length <= max;
const reading = (value: unknown): value is StarredReading => object(value) && text(value.shulId) && Boolean(value.shulId)
    && text(value.shulName) && text(value.desc) && text(value.dateString) && /^\d{4}-\d{2}-\d{2}$/.test(value.dateString)
    && Number.isInteger(value.aliyah) && Number(value.aliyah) >= 1 && Number(value.aliyah) <= 9;
function cleanReading(value: StarredReading): StarredReading {
    return { shulId: value.shulId, shulName: value.shulName, desc: value.desc, dateString: value.dateString, aliyah: value.aliyah,
        gregDate: text(value.gregDate) ? value.gregDate : null, hDate: text(value.hDate) ? value.hDate : null,
        psukim: text(value.psukim, 2000) ? value.psukim : null, verseCount: typeof value.verseCount === 'number' ? value.verseCount : null };
}
export function readingKey(value: Pick<StarredReading, 'shulId' | 'dateString' | 'desc' | 'aliyah'>): string {
    return JSON.stringify([value.shulId, value.dateString, value.desc, value.aliyah]);
}
export function browserMemoryKey(userId?: string): string {
    return userId ? `gabbai.member.v1.${encodeURIComponent(userId)}` : GUEST_MEMORY_KEY;
}
export function readGuestMemory(storage: StorageLike | undefined = browserStorage(), userId?: string): GuestMemory {
    try {
        const value: unknown = JSON.parse(storage?.getItem(browserMemoryKey(userId)) ?? 'null');
        if (!object(value) || value.version !== 1) return emptyGuestMemory();
        const result = emptyGuestMemory();
        result.rememberDetails = value.rememberDetails !== false;
        result.emailConfirmation = value.emailConfirmation !== false;
        const details = value.details;
        if (result.rememberDetails && object(details) && text(details.title) && (details.title === '' || userTitles.includes(details.title as GuestRegistration['title']))
            && ['firstName', 'lastName', 'hebrewName', 'email'].every(key => text(details[key]))) {
            result.details = { title: details.title as GuestRegistration['title'], firstName: String(details.firstName), lastName: String(details.lastName),
                hebrewName: String(details.hebrewName), email: String(details.email) };
        }
        if (Array.isArray(value.readings)) result.readings = value.readings.filter(item => reading(item) && object(item)
            && text(item.readerName, 600) && text(item.savedAt)).slice(0, 200).map(item => ({ ...cleanReading(item), readerName: item.readerName, savedAt: item.savedAt, kind: item.kind === 'profile' ? 'profile' : 'guest' }));
        if (Array.isArray(value.stars)) result.stars = value.stars.filter(reading).slice(0, 200).map(cleanReading);
        if (Array.isArray(value.shuls)) result.shuls = value.shuls.filter(item => object(item) && text(item.id) && Boolean(item.id) && text(item.name))
            .slice(0, 12).map(item => ({ id: item.id, name: item.name }));
        if (['all', 'upcoming', 'completed', 'guest', 'starred'].includes(String(value.readingsView))) result.readingsView = value.readingsView as GuestMemory['readingsView'];
        if (text(value.readingsQuery)) result.readingsQuery = value.readingsQuery;
        return result;
    } catch { return emptyGuestMemory(); }
}
export function browserStorage(): StorageLike | undefined {
    try { return typeof window === 'undefined' ? undefined : window.localStorage; } catch { return undefined; }
}
export function updateGuestMemory(update: (memory: GuestMemory) => GuestMemory, storage: StorageLike | undefined = browserStorage(), userId?: string): boolean {
    try {
        if (!storage) return false;
        storage.setItem(browserMemoryKey(userId), JSON.stringify(update(readGuestMemory(storage, userId))));
        if (typeof window !== 'undefined') window.dispatchEvent(new Event(GUEST_MEMORY_EVENT));
        return true;
    } catch { return false; }
}
export function clearGuestMemory(storage: StorageLike | undefined = browserStorage(), userId?: string): boolean {
    try {
        if (!storage) return false;
        storage.removeItem(browserMemoryKey(userId));
        if (typeof window !== 'undefined') window.dispatchEvent(new Event(GUEST_MEMORY_EVENT));
        return true;
    } catch { return false; }
}
export function rememberShul(shul: RecentShul, storage: StorageLike | undefined = browserStorage(), userId?: string): boolean {
    return updateGuestMemory(memory => ({ ...memory, shuls: [shul, ...memory.shuls.filter(item => item.id !== shul.id)].slice(0, 12) }), storage, userId);
}
export function forgetShul(shulId: string, storage: StorageLike | undefined = browserStorage(), userId?: string): boolean {
    return updateGuestMemory(memory => ({ ...memory, shuls: memory.shuls.filter(item => item.id !== shulId) }), storage, userId);
}
export function setRememberDetails(rememberDetails: boolean, storage: StorageLike | undefined = browserStorage(), userId?: string): boolean {
    return updateGuestMemory(memory => ({ ...memory, rememberDetails, details: rememberDetails ? memory.details : undefined }), storage, userId);
}
export function rememberReading(value: RememberedReading, storage: StorageLike | undefined = browserStorage(), userId?: string): boolean {
    return updateGuestMemory(memory => ({ ...memory,
        readings: [value, ...memory.readings.filter(item => readingKey(item) !== readingKey(value))].slice(0, 200) }), storage, userId);
}

export function cacheMemberReadings(userId: string, kind: 'profile' | 'guest', readings: RememberedReading[], shulId?: string, storage: StorageLike | undefined = browserStorage()): boolean {
    return updateGuestMemory(memory => ({ ...memory, readings: [
        ...readings.map(item => ({ ...cleanReading(item), readerName: item.readerName, savedAt: item.savedAt, kind })),
        ...memory.readings.filter(item => !(item.kind === kind && (!shulId || item.shulId === shulId))
            && !readings.some(reading => readingKey(reading) === readingKey(item))),
    ].slice(0, 200) }), storage, userId);
}
