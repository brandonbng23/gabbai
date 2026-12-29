import type { DonationDisplaySettings } from '../../interfaces/donation.mts';
import type { UserTitle } from '../../interfaces/titles.mts';
import type { User, ShulUser } from '../../interfaces/user.mts';
import type { ShulMembership } from '../../interfaces/user.mts';
import type { Yontifs } from '../../interfaces/yontifs.mts';
import type { ParshaObj } from './Components/parsha.tsx';

export type MessageSender =
    | { type: 'system'; name: string; pictureUrl: string }
    | (Shul & { type: 'shul' })
    | (ShulUser & { type: 'user'; name: string });

export interface Message {
    id: string;
    shulId: string;
    kind: 'message' | 'confirmation' | 'reading_invitation';
    sender: MessageSender;
    recipient?: { type: 'shul'; id: string; name: string };
    sharedInbox?: { id: string; name: string };
    subject: string;
    body: string;
    sendAt: string;
    readAt: string | null;
    replyCount?: number;
    lastReplyAt?: string | null;
    trashExpiresAt?: string;
    replyRestoresInbox?: boolean;
    recipientIds?: string[];
    recipientCount?: number;
}

export async function getCurrentUserMessages(signal: AbortSignal, {
    limit = 50, offset = 0, folder = 'inbox', sort = 'newest', unread = false,
}: { limit?: number; offset?: number; folder?: 'inbox' | 'sent' | 'trash'; sort?: 'newest' | 'oldest'; unread?: boolean } = {}): Promise<Message[]> {
    const query = new URLSearchParams({ limit: String(limit), offset: String(offset), folder, sort, unread: String(unread) });
    const response = await fetch(`/api/me/messages?${query}`, { signal, cache: 'no-store' });
    if (!response.ok) {
        const failure = await response.json().catch(() => null);
        throw new Error(failure?.error || 'Unable to load your messages. Please try again.');
    }
    return response.json();
}

export interface MessageThread {
    message: Message;
    replies: Array<{ id: string; body: string; sendAt: string; sender: { type: 'user' | 'shul'; name: string }; authorName?: string; participantId?: string; participantName?: string }>;
    canReply: boolean;
    replyUnavailableReason?: string;
    replyAs: string;
    participants?: Array<{ id: string; name: string }>;
}

export async function getMessageThread(messageId: string, signal: AbortSignal): Promise<MessageThread> {
    const response = await fetch(`/api/me/messages/${encodeURIComponent(messageId)}/thread`, { signal, cache: 'no-store' });
    if (!response.ok) {
        const failure = await response.json().catch(() => null);
        throw new Error(failure?.error || 'Unable to load the conversation.');
    }
    return response.json();
}

export async function replyToMessage(messageId: string, body: string, participantId?: string): Promise<MessageThread> {
    const response = await fetch(`/api/me/messages/${encodeURIComponent(messageId)}/replies`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ body, ...(participantId ? { participantId } : {}) }),
    });
    if (!response.ok) {
        const failure = await response.json().catch(() => null);
        throw new Error(failure?.error || 'Unable to send the reply.');
    }
    return response.json();
}

export async function sendMessage(user: User, subject: string, body: string, recipientIds: string[], destination: 'shul' | 'members'): Promise<Message> {
    const fromShul = user.role === 'admin' && destination === 'members';
    const response = await fetch(fromShul
        ? `/api/shuls/${encodeURIComponent(user.shulId ?? '')}/messages`
        : '/api/me/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subject, body, ...(fromShul ? { recipientIds } : {}) }),
    });
    if (!response.ok) {
        const failure = await response.json().catch(() => null);
        throw new Error(failure?.error || 'Unable to send your message. Please try again.');
    }
    return response.json();
}

export interface MessageCounts {
    all: number;
    unread: number;
    trash: number;
}

export async function getMessageCounts(signal: AbortSignal): Promise<MessageCounts> {
    const response = await fetch('/api/me/messages/counts', { signal, cache: 'no-store' });
    if (!response.ok) throw new Error('Unable to load message totals. Please try again.');
    return response.json();
}

export interface ReadingCountChange {
    dateString: string;
    desc: string;
    aliyahCount: number | null;
}

export interface ReadingLockChange {
    dateString: string;
    desc: string;
    locked: boolean;
    aliyah?: number;
}

export interface ReadingOccasionChange {
    dateString: string;
    desc: string;
    manualOccasions: string[];
}

export interface ReadingReaderChange {
    dateString: string;
    desc: string;
    aliyah: number;
    readerId: string | null;
    guest?: UserProfile;
}

export interface ReadingNoteChange {
    dateString: string;
    desc: string;
    aliyah: number;
    note: string;
}

export async function publishReadingLocks(shulId: string, changes: (ReadingLockChange | ReadingOccasionChange | ReadingReaderChange | ReadingCountChange | ReadingNoteChange)[]): Promise<ParshaObj[]> {
    const response = await fetch(`/api/shuls/${encodeURIComponent(shulId)}/readings/locks`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ changes }),
    });
    if (!response.ok) {
        const failure = await response.json().catch(() => null);
        throw new Error(failure?.error || 'Unable to publish reading adjustments. Please try again.');
    }
    return response.json();
}

export interface ShulSummary {
    id: string;
    name: string;
}

export type GuestAccess = 'none' | 'view' | 'register';

export interface Shul extends ShulSummary, DonationDisplaySettings {
    scheduleCalendar?: {
        timezone: string;
        day: string;
        currentYear: number;
        years: Array<{ year: number; previewDate: string; congregationDate: string; status: 'published' | 'preview' | 'upcoming' }>;
    };
    code: string;
    isPrivate: boolean;
    guestAccess: GuestAccess;
    guestContactVisible: boolean;
    // Only sent to people who are not members. viewerAccess is only set for private shuls, which hide events and donations from guests.
    viewerAccess?: 'view' | 'register';
    contactHidden?: boolean;
    pictureUrl?: string;
    websiteUrl: string;
    donationUrl: string;
    donationButtonText: string;
    email: string;
    phone: string;
    address: string;
    torahServiceDay: 'Friday' | 'Saturday';
    torahServiceTime: string;
    settings: {
        hebYear: number;
        il: boolean;
        a: number;
        hhRespect: boolean;
        yRespect: boolean;
        specialSeventh: boolean;
        yontifs: Yontifs;
        triennial: { tri: boolean; triMaftir: boolean; tradMaftir: boolean; yitro: boolean; vaetchanan: boolean };
    };
}

export type Settings = Shul['settings'];
export type ScheduleCalendar = NonNullable<Shul['scheduleCalendar']>;

export async function updateSchedulePublication(id: string, year: number, congregationDate: string): Promise<ScheduleCalendar> {
    const response = await fetch(`/api/shuls/${encodeURIComponent(id)}/schedule-years/${year}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ congregationDate }),
    });
    if (!response.ok) {
        const failure = await response.json().catch(() => null);
        throw new Error(failure?.error || 'Unable to save the publication date. Please try again.');
    }
    return response.json();
}

export type SettingsPatch = Partial<Omit<Settings, 'yontifs' | 'triennial'>> & {
    yontifs?: Partial<Settings['yontifs']>;
    triennial?: Partial<Settings['triennial']>;
};

export async function updateShulSettings(id: string, settings: SettingsPatch): Promise<Shul> {
    const response = await fetch(`/api/shuls/${encodeURIComponent(id)}/settings`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
    });
    if (!response.ok) {
        const failure = await response.json().catch(() => null);
        throw new Error(failure?.error || 'Unable to save reading settings. Please try again.');
    }
    return response.json();
}

export type { User, ShulUser, UserReading, UserViewProfile, GuestReading } from '../../interfaces/user.mts';

export type UserProfile = Pick<User, 'title' | 'firstName' | 'lastName' | 'hebrewName' | 'email' | 'phone'>;

export async function updateCurrentUser(changes: Partial<UserProfile> & { picture?: string | null }): Promise<User> {
    const response = await fetch('/api/me', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(changes),
    });
    if (!response.ok) {
        const failure = await response.json().catch(() => null);
        throw new Error(failure?.error || 'Unable to save your profile. Please try again.');
    }
    return response.json();
}

export type ShulInfo = Pick<Shul, 'name' | 'address' | 'phone' | 'email' | 'websiteUrl' | 'donationUrl' | 'donationButtonText' | keyof DonationDisplaySettings | 'torahServiceDay' | 'torahServiceTime'>;

export interface InitialShulVersion {
    info: ShulInfo;
    settings: Settings;
    source: 'creation' | 'migration';
    capturedAt: string;
}

export async function getInitialShulVersion(id: string): Promise<InitialShulVersion> {
    const response = await fetch(`/api/shuls/${encodeURIComponent(id)}/initial-version`, { cache: 'no-store' });
    if (!response.ok) {
        const failure = await response.json().catch(() => null);
        throw new Error(failure?.error || 'Unable to load the first saved version.');
    }
    return response.json();
}

export async function updateShul(id: string, info: Partial<ShulInfo> & { picture?: string | null }): Promise<Shul> {
    const response = await fetch(`/api/shuls/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(info),
    });
    if (!response.ok) {
        const failure = await response.json().catch(() => null);
        throw new Error(failure?.error || 'Unable to save your shul. Please try again.');
    }
    return response.json();
}

export async function disbandShul(id: string, name: string): Promise<void> {
    const response = await fetch(`/api/shuls/${encodeURIComponent(id)}`, {
        method: 'DELETE', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, acknowledgeDeletion: true }),
    });
    if (!response.ok) {
        const failure = await response.json().catch(() => null);
        throw new Error(failure?.error || 'Unable to disband your shul. Please try again.');
    }
}

export async function getJson<T>(path: string, signal: AbortSignal): Promise<T> {
    const response = await fetch(path, { signal });
    if (!response.ok) {
        const failure = await response.json().catch(() => null);
        throw Object.assign(new Error('Unable to load your shul. Please try again.'), { status: response.status, privateShul: failure?.privateShul === true });
    }
    return response.json();
}

export async function getCurrentUser(signal: AbortSignal): Promise<User | null> {
    const response = await fetch('/api/me?session=required', { signal, cache: 'no-store' });
    if (response.status === 401) return null;
    if (!response.ok) throw new Error('Unable to load your profile. Please try again.');
    return response.json();
}

export interface PendingJoinRequest { shulId: string; shulName: string; createdAt: string }
export interface JoinRequest { userId: string; title: string; firstName: string; lastName: string; email: string; createdAt: string }

async function accessRequest(path: string, message: string, init: RequestInit): Promise<Response> {
    const response = await fetch(path, { cache: 'no-store', ...init, ...(init.body ? { headers: { 'Content-Type': 'application/json' } } : {}) });
    if (!response.ok) {
        const failure = await response.json().catch(() => null);
        throw new Error(failure?.error || message);
    }
    return response;
}

export async function updateShulPrivacy(shulId: string, privacy: Pick<Shul, 'isPrivate' | 'guestAccess' | 'guestContactVisible'>): Promise<Shul> {
    return (await accessRequest(`/api/shuls/${encodeURIComponent(shulId)}/privacy`, 'Unable to change your shul’s privacy.',
        { method: 'PATCH', body: JSON.stringify(privacy) })).json();
}

export async function getJoinRequests(shulId: string, signal: AbortSignal): Promise<JoinRequest[]> {
    return (await accessRequest(`/api/shuls/${encodeURIComponent(shulId)}/join-requests`, 'Unable to load requests to join.', { signal })).json();
}

export async function decideJoinRequest(shulId: string, userId: string, approve: boolean): Promise<ShulUser | null> {
    const response = await accessRequest(`/api/shuls/${encodeURIComponent(shulId)}/join-requests/${encodeURIComponent(userId)}`,
        'Unable to update this request.', { method: 'POST', body: JSON.stringify({ approve }) });
    return (await response.json()).user;
}

export async function cancelJoinRequest(shulId: string): Promise<void> {
    await accessRequest(`/api/me/join-requests/${encodeURIComponent(shulId)}`, 'Unable to cancel this request.', { method: 'DELETE' });
}

export async function getConnectedShuls(signal: AbortSignal): Promise<{ activeShulId: string | null; memberships: ShulMembership[]; requests: PendingJoinRequest[] }> {
    const response = await fetch('/api/me/shuls', { signal, cache: 'no-store' });
    if (!response.ok) throw new Error('Unable to load your connected shuls.');
    return response.json();
}

export async function switchShul(shulId: string): Promise<User> {
    const response = await fetch('/api/auth/switch-shul', { method: 'POST',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ shulId }) });
    if (!response.ok) {
        const failure = await response.json().catch(() => null);
        throw new Error(failure?.error || 'Unable to switch shuls.');
    }
    return response.json();
}



export async function getShulUsers(id: string, signal: AbortSignal): Promise<ShulUser[]> {
    const response = await fetch(`/api/shuls/${encodeURIComponent(id)}/users`, { signal, cache: 'no-store' });
    if (!response.ok) throw new Error('Unable to load shul users. Please try again.');
    return response.json();
}

export async function createShulMember(shulId: string, profile: UserProfile, password: string, picture?: string): Promise<ShulUser> {
    const response = await fetch(`/api/shuls/${encodeURIComponent(shulId)}/users`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...profile, password, ...(picture ? { picture } : {}) }),
    });
    if (!response.ok) {
        const failure = await response.json().catch(() => null);
        throw new Error(failure?.error || 'Unable to create this member. Your details are still here.');
    }
    return response.json();
}

export interface ShulUserChange {
    userId: string;
    previousRole: ShulUser['role'];
    frozen?: boolean;
    previousFrozen?: boolean;
    role?: 'admin' | 'member' | null;
    profile?: Partial<UserProfile>;
    previousProfile?: Partial<UserProfile>;
    picture?: string | null;
    previousPictureUrl?: string | null;
}

export async function getShulUserProfile(shulId: string, userId: string): Promise<UserProfile> {
    const response = await fetch(`/api/shuls/${encodeURIComponent(shulId)}/users/${encodeURIComponent(userId)}/profile`, { cache: 'no-store' });
    if (!response.ok) {
        const failure = await response.json().catch(() => null);
        throw new Error(failure?.error || 'Unable to load this user’s details.');
    }
    return response.json();
}

export async function publishShulUsers(id: string, changes: ShulUserChange[]): Promise<ShulUser[]> {
    const response = await fetch(`/api/shuls/${encodeURIComponent(id)}/users`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ changes }),
    });
    if (!response.ok) {
        const failure = await response.json().catch(() => null);
        throw new Error(failure?.error || 'Unable to publish user changes. Your changes are still here.');
    }
    return response.json();
}

export interface GuestRegistration {
    title: UserTitle;
    firstName: string;
    lastName: string;
    hebrewName: string;
    email: string;
}

export interface NotificationPolicy {
    timezone: string;
    emailAvailable: boolean;
    memberDailyLimit: number;
    guestDailyLimit: number;
    globalDailyLimit: number;
    globalResetTimezone: string;
    roundupHour: number;
    reportTime: string;
    reportDays: number[];
    reportRange: '2weeks' | '4weeks' | '6weeks' | '8weeks' | '10weeks' | '12weeks';
}
export interface NotificationSettings {
    timezone: string;
    instantAdminUserId: string | null;
    dailyReports: Array<{ userId: string; enabled: boolean }>;
    reportTime: string;
    reportDays: number[];
    reportRange: '2weeks' | '4weeks' | '6weeks' | '8weeks' | '10weeks' | '12weeks';
}
export async function getNotificationPolicy(shulId: string, signal: AbortSignal): Promise<NotificationPolicy> {
    const response = await fetch(`/api/shuls/${encodeURIComponent(shulId)}/notification-policy`, { signal, cache: 'no-store' });
    if (!response.ok) throw new Error('Unable to load email availability.');
    return response.json();
}

export interface ConfirmationEmailQuota {
    limit: number;
    used: number;
    remaining: number;
    timezone: string;
    localDay: string;
}

export async function getConfirmationEmailQuota(shulId: string, registrationType: 'profile' | 'guest', guestEmail: string | undefined, signal: AbortSignal): Promise<ConfirmationEmailQuota> {
    const response = await fetch(`/api/shuls/${encodeURIComponent(shulId)}/confirmation-email-quota`, {
        method: 'POST', signal, cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ registrationType, ...(guestEmail ? { guestEmail } : {}) }),
    });
    if (!response.ok) throw new Error('Your confirmation email allowance could not be checked.');
    return response.json();
}
export async function getNotificationSettings(shulId: string, signal: AbortSignal): Promise<NotificationSettings> {
    const response = await fetch(`/api/shuls/${encodeURIComponent(shulId)}/notifications`, { signal, cache: 'no-store' });
    if (!response.ok) throw new Error('Unable to load notification settings.');
    return response.json();
}
export async function updateNotificationSettings(shulId: string, settings: NotificationSettings): Promise<NotificationSettings> {
    const response = await fetch(`/api/shuls/${encodeURIComponent(shulId)}/notifications`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(settings),
    });
    if (!response.ok) {
        const failure = await response.json().catch(() => null);
        throw new Error(failure?.error || 'Unable to save notification settings.');
    }
    return response.json();
}
export interface RegistrationResult { registered: boolean; emailConfirmation?: { status: 'queued' | 'daily_limit' | 'unavailable' | 'not_requested'; timezone: string } }
export async function registerForReading(shulId: string, reading: ParshaObj, aliyah: number, guest?: GuestRegistration, emailConfirmation = false): Promise<RegistrationResult> {
    const response = await fetch(`/api/shuls/${encodeURIComponent(shulId)}/readings/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dateString: reading.dateString, desc: reading.desc, aliyah, ...(guest ? { guest } : {}), emailConfirmation }),
    });
    if (!response.ok) {
        const failure = await response.json().catch(() => null);
        throw new Error(failure?.error || 'Unable to register. Please try again.');
    }
    return response.json();
}

export async function cancelReading(shulId: string, dateString: string, desc: string, aliyah: number): Promise<void> {
    const response = await fetch(`/api/shuls/${encodeURIComponent(shulId)}/readings/register`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dateString, desc, aliyah }),
    });
    if (!response.ok) {
        const failure = await response.json().catch(() => null);
        throw new Error(failure?.error || 'Unable to cancel your reading. Please try again.');
    }
}
