import { SchedulePublication } from '../Components/schedulePublication.tsx';
import { ShulDonationsEditor } from '../Components/shulDonationsEditor.tsx';
import { useShulLinkAnalytics } from '../shulLinkAnalytics.ts';
import { DismissMessageButton } from '../Components/dismissMessageButton.tsx';
import { PictureEditor, ProfilePicture } from '../Components/profilePicture.tsx';
import type { Shul, ShulInfo, Settings, ShulUser, ShulUserChange, UserProfile } from '../api.js';
import searchIcon from '../Assets/magnifying-glass-solid-full-white.svg';
import type { ParshaObj } from '../Components/parsha.tsx';
import type { Yontifs } from "../../../interfaces/yontifs.mts"
import { getShulUsers, getShulUserProfile, getInitialShulVersion, publishReadingLocks, publishShulUsers, updateShul, updateShulSettings } from '../api.js';
import { useEffect, useRef, useState } from "react";
import { BackToTopButton } from '../Components/backToTopButton.tsx';
import type { SubmitEvent } from "react";
import { SearchResult } from "../Components/searchResults.tsx";
import { occasionChangeLog, pendingReadingCounts, stageReadingCount, pendingReadingLocks, pendingReadingOccasions, previewReadingLocks, readingKey, stageReadingLock, stageReadingOccasions, stageReadingReader, pendingReadingReaders, pendingReadingNotes, readingNoteKey, editReadingNote, toggleNoteApplication, noteChangeLog } from '../readingAdjustments.ts';
import type { CountDrafts, ReadingDrafts, OccasionDrafts, ReaderDrafts, NoteDraftState, NoteScope } from '../readingAdjustments.ts';
import { UserCard } from "../Components/userCard.tsx";
import { LoadingSkeleton } from '../Components/loadingSkeleton.tsx';
import { UserEditor } from '../Components/userEditor.tsx';
import { JoinRequests, ShulPrivacy } from '../Components/shulPrivacy.tsx';
import { MemberCreator } from '../Components/memberCreator.tsx';
import InfoIcon  from "../Components/infoTip.tsx"
import NotificationSettings from '../Components/notificationSettings.tsx';
import { ShulEventsEditor } from '../Components/shulEventsEditor.tsx';
import { ShulAnalytics } from '../Components/shulAnalytics.tsx';
import type { ShulEvent } from '../../../interfaces/shulEvent.mts';
import ShulSettingsNavigation from '../Components/shulSettingsNavigation.tsx';
import { DisbandShul } from '../Components/disbandShul.tsx';
import { formatTorahServiceTime } from '../torahServiceTime.ts';

type SettingsSection = 'info' | 'schedule' | 'readings' | 'permissions';
type AdministrationView = 'management' | 'settings';
type SubmissionFeedback = { tone: 'progress' | 'success' | 'error' | 'info'; text: string };

function SubmissionMessage({ message, onDismiss }: { message: SubmissionFeedback | null; onDismiss?: () => void }) {
    return (
        <div className={`submission-msg${message ? ` submission-msg-${message.tone}` : ''}`}
            role={message?.tone === 'error' ? 'alert' : 'status'} aria-atomic="true">
            {message && <>
                <span>{message.text}</span>
                {message.tone !== 'progress' && onDismiss && <DismissMessageButton onDismiss={onDismiss} />}
            </>}
        </div>
    );
}

function SettingsNoResults() {
    return (
        <div className="settings-no-results" role="status">
            <h3>Oy Gevalt!</h3>
            <p>No Results. Try a Different Search Phrase</p>
        </div>
    );
}

function FieldReset({ label, changed, onReset }: { label: string; changed: boolean; onReset: () => void }) {
    return (
        <div className="settings-field-reset-row">
            <button type="button" className="settings-field-reset" tabIndex={-1} disabled={!changed}
                aria-label={`Reset ${label} to its last saved value`} title="Reset to last saved value" onClick={onReset}>Reset</button>
        </div>
    );
}

function RestoreMenu({ section, disabled, onRestore }: { section: string; disabled: boolean; onRestore: () => void }) {
    return (
        <details className="settings-restore-menu" onKeyDown={(event) => {
            if (event.key === 'Escape') {
                event.currentTarget.open = false;
                event.currentTarget.querySelector('summary')?.focus();
            }
        }}>
            <summary aria-label={`${section} actions`} aria-disabled={disabled}
                onClick={(event) => { if (disabled) event.preventDefault(); }}>
                <svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="5" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="12" cy="19" r="2" /></svg>
            </summary>
            <div className="settings-restore-popover">
                <button type="button" disabled={disabled} onClick={(event) => {
                    event.currentTarget.closest('details')?.removeAttribute('open');
                    onRestore();
                }}>Restore first saved version</button>
                <span>Review the changes, then save to apply.</span>
            </div>
        </details>
    );
}

export default function ShulSettings({ shul, currentUserId, onSaved, schedule, scheduleLoading = false, scheduleError = null, onReadingUpdated, events, eventsLoading, eventsError, onEventsChanged, onEventsRetry }: {
    shul: Shul;
    events: ShulEvent[];
    eventsLoading: boolean;
    eventsError: string;
    onEventsChanged: (events: ShulEvent[]) => void;
    onEventsRetry: () => void;
    currentUserId: string;
    onSaved: (shul: Shul) => void;
    schedule: ParshaObj[];
    scheduleLoading?: boolean;
    scheduleError?: string | null;
    onReadingUpdated: (reading: ParshaObj) => void;
}): React.JSX.Element {
    const settings = shul.settings;
    const page = useRef<HTMLDivElement>(null);
    const [view, setView] = useState<AdministrationView>(() => window.location.pathname.replace(/\/$/, '') === '/shulSettings' ? 'settings' : 'management');
    const linkAnalytics = useShulLinkAnalytics(shul.id, view === 'management', events);
    function switchView(next: AdministrationView) {
        if (next === view) return;
        const url = new URL(window.location.href);
        url.pathname = next === 'management' ? '/shulManagement' : '/shulSettings';
        url.hash = '';
        window.history.pushState(null, '', url);
        setView(next);
        window.scrollTo({ top: 0, behavior: 'instant' });
    }
    

    const [restoring, setRestoring] = useState<'info' | 'schedule' | null>(null);
    const [messages, setMessages] = useState<Record<SettingsSection, SubmissionFeedback | null>>({ info: null, schedule: null, readings: null, permissions: null });
    const [permissionDrafts, setPermissionDrafts] = useState<Record<string, 'admin' | 'member' | null>>({});
    const [freezeDrafts, setFreezeDrafts] = useState<Record<string, boolean>>({});
    const [openEditorId, setOpenEditorId] = useState<string | null>(null);
    const [editableProfiles, setEditableProfiles] = useState<Record<string, UserProfile>>({});
    const [profileDrafts, setProfileDrafts] = useState<Record<string, Partial<UserProfile>>>({});
    const [userPictureDrafts, setUserPictureDrafts] = useState<Record<string, string | null>>({});
    const [editorErrors, setEditorErrors] = useState<Record<string, string>>({});

    const [readingDrafts, setReadingDrafts] = useState<ReadingDrafts>({});
    const [countDrafts, setCountDrafts] = useState<CountDrafts>({});
    const [occasionDrafts, setOccasionDrafts] = useState<OccasionDrafts>({});
    const [readerDrafts, setReaderDrafts] = useState<ReaderDrafts>({});
    const [noteEdits, setNoteEdits] = useState<NoteDraftState>({ drafts: {}, applications: {} });
    const noteDrafts = noteEdits.drafts;
    const [users, setUsers] = useState<ShulUser[]>([]);
    const [usersLoading, setUsersLoading] = useState(true);
    const [usersError, setUsersError] = useState('');

    useEffect(() => {
        const controller = new AbortController();
        setUsers([]);
        setUsersLoading(true);
        setUsersError('');
        getShulUsers(shul.id, controller.signal)
            .then(data => { if (!controller.signal.aborted) setUsers(data); })
            .catch(() => { if (!controller.signal.aborted) setUsersError('Unable to load shul users. Please try again.'); })
            .finally(() => { if (!controller.signal.aborted) setUsersLoading(false); });
        return () => controller.abort();
    }, [shul.id]);

    const members = users.filter(user => user.role === 'member');
    const admins = users.filter(user => user.role === 'admin');
    const [userSort, setUserSort] = useState<'name' | 'email' | 'role'>("name");
    const [nameSortClicks, setNameSortClicks] = useState<number>(0);
    const [emailSortClicks, setEmailSortClicks] = useState<number>(0);
    const [roleSortClicks, setRoleSortClicks] = useState<number>(0);
    const [userSearch, setUserSearch] = useState<string>("");
    const [nameClick, setNameClick] = useState<boolean>(false);

    function searchUsers(usersToSort: ShulUser[]): ShulUser[] {
        return usersToSort.filter((u: ShulUser) => `${u.firstName} ${u.lastName}`.toLowerCase().includes(userSearch.trim().toLowerCase()))
    }

    function sortUsers(): ShulUser[] {
        if (userSort === "name") {
            if (nameSortClicks % 2 === 1) {
                return users.sort((a, b) => b.lastName.localeCompare(a.lastName));
            } 
        } else if (userSort === "email") {
            if (emailSortClicks % 2 === 0) {
                return users.sort((a, b) => a.email.localeCompare(b.email));
            } else {
                return users.sort((a, b) => b.email.localeCompare(a.email));
            }
        } else if (userSort === "role") {
            if (roleSortClicks % 3 === 0) {
                return [
                    ...users.filter((u: ShulUser) => u.role === "admin"),
                    ...users.filter((u: ShulUser) => u.role === "member"),
                    ...users.filter((u: ShulUser) => u.role === "guest")
                ]
            } else if (roleSortClicks % 3 === 1){
                return [
                    ...users.filter((u: ShulUser) => u.role === "guest"),
                    ...users.filter((u: ShulUser) => u.role === "admin"),
                    ...users.filter((u: ShulUser) => u.role === "member")
                ]
            } else {
                return [
                    ...users.filter((u: ShulUser) => u.role === "member"),
                    ...users.filter((u: ShulUser) => u.role === "guest"),
                    ...users.filter((u: ShulUser) => u.role === "admin")
                ]
            }
        } 

        return users.sort((a, b) => a.lastName.localeCompare(b.lastName));
    }

    const [name, setName] = useState<string>(shul.name);
    const [address, setAddress] = useState<string>(shul.address);
    const [phone, setPhone] = useState<string>(shul.phone);
    const [email, setEmail] = useState<string>(shul.email);
    const [website, setWebsite] = useState<string>(shul.websiteUrl);
    const [torahServiceDay, setTorahServiceDay] = useState(shul.torahServiceDay);
    const [torahServiceTime, setTorahServiceTime] = useState(shul.torahServiceTime);
    const serviceTimeChanged = torahServiceDay !== shul.torahServiceDay || torahServiceTime !== shul.torahServiceTime;
    const [saving, setSaving] = useState(false);
    const [pictureBusy, setPictureBusy] = useState(false);
    const [creatingMember, setCreatingMember] = useState(false);
    const [pictureDraft, setPictureDraft] = useState<string | null | undefined>();
    const picturePreview = pictureDraft === undefined ? shul.pictureUrl : pictureDraft ?? undefined;
    const [activeForm, setActiveForm] = useState<SettingsSection>('info');

    const [a, setA] = useState<number>(settings.a);
    const [il, setIl] = useState<boolean>(settings.il);
    const [hhRespect, setHhRespect] = useState<boolean>(settings.hhRespect);
    const [yRespect, setYRespect] = useState<boolean>(settings.yRespect);
    const [yontifs, setYontifs] = useState<Yontifs>(settings.yontifs);
    const [specialSeventh, setSpecialSeventh] = useState<boolean>(settings.specialSeventh);
    const [tri, setTri] = useState<boolean>(settings.triennial.tri);
    const [triMaftir, setTriMaftir] = useState<boolean>(settings.triennial.triMaftir);
    const [tradMaftir, setTradMaftir] = useState<boolean>(settings.triennial.tradMaftir);
    const [yitro, setYitro] = useState<boolean>(settings.triennial.yitro);
    const [vaetchanan, setVaetchanan] = useState<boolean>(settings.triennial.vaetchanan);
        
    const yontifAbr: (keyof Yontifs)[] = ["rh1", "rh2", "yk", "sukkot1", "sukkot2", "sukkotSA", "sukkotST", "pesach1", "pesach2", "pesach7", "pesach8", "shavuot1", "shavuot2"]
    const yontifNames = ["Rosh Hashana Day I",
                         "Rosh Hashana Day II",
                         "Yom Kippur",
                         "Sukkot Day I",
                         "Sukkot Day II",
                         "Shmini Atzeret",
                         "Simchat Torah",
                         "Pesach Day I",
                         "Pesach Day II",
                         "Pesach Day VII",
                         "Pesach Day VIII",
                         "Shavuot Day I",
                         "Shavuot Day II"];

    const contactFields = [
        { id: 'name', label: 'Shul Name', value: name, savedValue: shul.name, setValue: setName, multiline: true },
        { id: 'address', label: 'Shul Address', value: address, savedValue: shul.address, setValue: setAddress, multiline: true },
        { id: 'phone', label: 'Phone', value: phone, savedValue: shul.phone, setValue: setPhone, type: 'tel' },
        { id: 'email', label: 'Email', value: email, savedValue: shul.email, setValue: setEmail, type: 'email' },
        { id: 'website', label: 'Website URL', value: website, savedValue: shul.websiteUrl, setValue: setWebsite, type: 'url' },
    ];
    const contactChangeLog = contactFields
        .filter((field) => field.value !== field.savedValue)
        .map((field) => `Changed ${field.label} to ${field.value ? `“${field.value}”` : '(empty)'}.`);

    if (serviceTimeChanged) contactChangeLog.push(`Changed Torah Service Time to ${torahServiceTime ? formatTorahServiceTime(torahServiceDay, torahServiceTime) : '(empty)'}.`);
    if (pictureDraft !== undefined) contactChangeLog.push(pictureDraft === null ? 'Remove shul picture.' : 'Change shul picture.');

    const scheduleChanges = [
        { label: 'Shabbat aliyot', value: a, savedValue: settings.a },
        { label: 'Calendar', value: il ? 'Israel' : 'Diaspora', savedValue: settings.il ? 'Israel' : 'Diaspora' },
        { label: 'High Holiday aliyot', value: hhRespect ? 'Traditional' : 'Shabbat', savedValue: settings.hhRespect ? 'Traditional' : 'Shabbat' },
        { label: 'Yontif aliyot', value: yRespect ? 'Traditional' : 'Shabbat', savedValue: settings.yRespect ? 'Traditional' : 'Shabbat' },
        { label: 'Special final aliyah', value: specialSeventh, savedValue: settings.specialSeventh },
        { label: 'Triennial schedule', value: tri, savedValue: settings.triennial.tri },
        { label: 'Maftir', value: triMaftir ? 'Triennial' : tradMaftir ? 'Traditional' : 'None', savedValue: settings.triennial.triMaftir ? 'Triennial' : settings.triennial.tradMaftir ? 'Traditional' : 'None' },
        { label: 'Yitro triennial reading', value: yitro, savedValue: settings.triennial.yitro },
        { label: 'Vaetchanan triennial reading', value: vaetchanan, savedValue: settings.triennial.vaetchanan },
        ...yontifAbr.map((abbreviation, index) => ({
            label: `Observe ${yontifNames[index]}`,
            value: yontifs[abbreviation],
            savedValue: settings.yontifs[abbreviation],
        })),
    ];
    const scheduleChangeLog = scheduleChanges
        .filter((field) => field.value !== field.savedValue)
        .map((field) => `Changed ${field.label} to ${typeof field.value === 'boolean' ? (field.value ? 'enabled' : 'disabled') : field.value}.`);

    const countChanges = pendingReadingCounts(countDrafts, schedule);
    const readingChanges = pendingReadingLocks(readingDrafts, schedule);
    const occasionChanges = pendingReadingOccasions(occasionDrafts, schedule);
    const readerChanges = pendingReadingReaders(readerDrafts, schedule);
    const noteChanges = pendingReadingNotes(noteDrafts, schedule);
    const hasReadingChanges = countChanges.length > 0 || readingChanges.length > 0 || occasionChanges.length > 0 || readerChanges.length > 0 || noteChanges.length > 0;
    const hasUnsavedChanges = contactChangeLog.length > 0 || scheduleChangeLog.length > 0 || hasReadingChanges;

    useEffect(() => {
        if (!hasUnsavedChanges) return;
        const warnBeforeLeaving = (event: BeforeUnloadEvent) => {
            event.preventDefault();
            event.returnValue = '';
        };
        window.addEventListener('beforeunload', warnBeforeLeaving);
        return () => window.removeEventListener('beforeunload', warnBeforeLeaving);
    }, [hasUnsavedChanges]);

    const aliyahLabels = ["Rishon", "Sheni", "Shlishi", "Revi'i", "Chamishi", "Shishi", "Shvi'i", "Maftir", "Haftarah"];
    const readingDates = new Map(schedule.map(reading => [readingKey(reading), reading.gregDate]));
    const readingAdjustmentChangeLog = readingChanges.map(change =>
        `${change.locked ? 'Lock' : 'Unlock'} ${change.desc} (${readingDates.get(readingKey(change)) ?? change.dateString})${change.aliyah === undefined ? '' : ` — ${aliyahLabels[change.aliyah - 1]}`}.`);

    for (const change of countChanges) {
        readingAdjustmentChangeLog.push(`Set ${change.desc} (${readingDates.get(readingKey(change)) ?? change.dateString}) to ${change.aliyahCount === null ? 'the schedule rule' : `${change.aliyahCount} aliyot`}.`);
    }
    readingAdjustmentChangeLog.push(...occasionChangeLog(occasionDrafts, schedule));
    readingAdjustmentChangeLog.push(...noteChangeLog(noteEdits, schedule));

    for (const change of readerChanges) {
        const saved = schedule.find(reading => readingKey(reading) === readingKey(change));
        const previousReader = saved?.readers[change.aliyah - 1];
        const reader = users.find(user => user.id === change.readerId)
            ?? Object.values(readerDrafts).find(draft => readingKey(draft) === readingKey(change) && draft.aliyah === change.aliyah)?.reader;
        const readerName = reader ? [reader.title, reader.firstName, reader.lastName].filter(Boolean).join(' ') : `user ${change.readerId}`;
        const previousName = previousReader
            ? [previousReader.title, previousReader.firstName, previousReader.lastName].filter(Boolean).join(' ')
            : 'the assigned reader';
        const target = `${aliyahLabels[change.aliyah - 1]} of ${change.desc} (${readingDates.get(readingKey(change)) ?? change.dateString})`;
        if (change.readerId === null && !change.guest)
            readingAdjustmentChangeLog.push(`Remove ${previousName} from ${target}.`);
        else if (previousReader)
            readingAdjustmentChangeLog.push(`Replace ${previousName} with ${readerName} for ${target}.`);
        else
            readingAdjustmentChangeLog.push(`Assign ${readerName} to ${target}.`);
    }

    const allYontifsSelected = yontifAbr.every((abbreviation) => yontifs[abbreviation]);

    const [adjustmentYear, setAdjustmentYear] = useState('all');
    const scheduleYears = [...new Set(schedule.map(reading => reading.hebrewYear).filter((year): year is number => year !== undefined))];
    const adjustmentSchedule = schedule.filter(reading => adjustmentYear === 'all' || String(reading.hebrewYear) === adjustmentYear);
    const [search, setSearch] = useState<string>("");
    const [readingToReveal, setReadingToReveal] = useState<{ key: string; request: number } | null>(null);
    function revealReading(reading: Pick<ParshaObj, 'dateString' | 'desc'>) {
        setAdjustmentYear('all');
        setSearch(reading.desc);
        setReadingToReveal(previous => ({ key: readingKey(reading), request: (previous?.request ?? 0) + 1 }));
    }
    const matchingReadings = adjustmentSchedule.filter(reading => [reading.desc, ...reading.searchTerms].some(term =>
        term.toLowerCase().includes(search.trim().toLowerCase())));
    const matchingUsers = searchUsers(sortUsers());


    const busy = saving || pictureBusy || creatingMember || restoring !== null;
    const permissionChanges: ShulUserChange[] = [...new Set([...Object.keys(permissionDrafts), ...Object.keys(profileDrafts), ...Object.keys(userPictureDrafts), ...Object.keys(freezeDrafts)])].flatMap(userId => {
        const saved = users.find(user => user.id === userId);
        if (!saved) return [];
        const role = permissionDrafts[userId];
        const profile = Object.fromEntries(Object.entries(profileDrafts[userId] ?? {}).map(([key, value]) =>
            [key, key === 'email' ? value.trim().toLowerCase() : value.trim()])
            .filter(([key, value]) => value !== editableProfiles[userId]?.[key as keyof UserProfile])) as Partial<UserProfile>;
        const hasProfile = role !== null && Object.keys(profile).length > 0;
        const hasPicture = role !== null && userPictureDrafts[userId] !== undefined;
        const frozen = role !== null ? freezeDrafts[userId] : undefined;
        if (role === undefined && !hasProfile && !hasPicture && frozen === undefined) return [];
        return [{ userId, previousRole: saved.role, ...(role !== undefined ? { role } : {}),
            ...(frozen !== undefined ? { frozen, previousFrozen: Boolean(saved.frozen) } : {}),
            ...(hasPicture ? { picture: userPictureDrafts[userId], previousPictureUrl: saved.pictureUrl ?? null } : {}),
            ...(hasProfile ? { profile, previousProfile: Object.fromEntries(Object.keys(profile).map(key =>
                [key, editableProfiles[userId][key as keyof UserProfile]])) } : {}) }];
    });
    const permissionChangeLog = permissionChanges.flatMap(change => {
        const user = users.find(user => user.id === change.userId)!;
        const name = `${user.firstName} ${user.lastName}`;
        const entries = change.role === undefined ? [] : [change.role === null ? `Remove ${name} from this shul and clear their reader assignments.`
            : change.role === 'admin' ? `Promote ${name} to admin.` : `Demote ${name} to member.`];
        const labels: Record<keyof UserProfile, string> = { title: 'title', firstName: 'first name', lastName: 'last name', hebrewName: 'Hebrew name', email: 'email', phone: 'phone' };
        const pictureEntry = 'picture' in change ? [`${change.picture === null ? 'Remove' : 'Update'} ${name}’s profile picture.`] : [];
        const freezeEntry = change.frozen === undefined ? [] : [`${change.frozen ? 'Freeze' : 'Unfreeze'} ${name}’s account.`];
        return [...entries, ...Object.entries(change.profile ?? {}).map(([key, value]) => `Set ${name}’s ${labels[key as keyof UserProfile]} to ${value || '-'}.`), ...pictureEntry, ...freezeEntry];
    });

    function resetUserPicture(userId: string): void {
        setUserPictureDrafts(previous => {
            const next = { ...previous };
            delete next[userId];
            return next;
        });
        clearFeedback('permissions');
    }

    async function toggleUserEditor(user: ShulUser): Promise<void> {
        if (busy) return;
        if (openEditorId === user.id) { setOpenEditorId(null); return; }
        setOpenEditorId(user.id);
        if (editableProfiles[user.id]) return;
        setEditorErrors(previous => ({ ...previous, [user.id]: '' }));
        try {
            const profile = await getShulUserProfile(shul.id, user.id);
            setEditableProfiles(previous => ({ ...previous, [user.id]: profile }));
        } catch (failure) {
            setEditorErrors(previous => ({ ...previous, [user.id]: failure instanceof Error ? failure.message : 'Unable to load user details.' }));
        }
    }

    function changeUserField(userId: string, key: keyof UserProfile, value: string): void {
        if (busy) return;
        setProfileDrafts(previous => {
            const draft = { ...previous[userId] };
            if (value === editableProfiles[userId][key]) delete draft[key];
            else draft[key] = value;
            return { ...previous, [userId]: draft };
        });
        clearFeedback('permissions');
    }

    function stageUserChange(user: ShulUser, role: 'admin' | 'member' | null | undefined): void {
        if (busy || user.id === currentUserId) return;
        if (role === null) setOpenEditorId(previous => previous === user.id ? null : previous);
        setPermissionDrafts(previous => {
            const next = { ...previous };
            if (role === undefined || role === user.role) delete next[user.id];
            else next[user.id] = role;
            return next;
        });
        clearFeedback('permissions');
    }

    function renderUserCard(user: ShulUser): React.JSX.Element {
        const draft = permissionDrafts[user.id];
        const editorId = `user-editor-${user.id}`;
        return <div className="user-list-entry" key={user.id}>
            <UserCard user={user}
            nameClick={nameClick} setNameClick={setNameClick}
            disabled={busy || user.id === currentUserId} pendingRemoval={draft === null} canDiscard={user.role !== 'admin'} canEdit={user.role !== 'admin'}
            pendingRole={draft !== undefined && draft !== null}
            frozen={freezeDrafts[user.id] ?? Boolean(user.frozen)}
            onFreeze={() => {
                if (busy || user.id === currentUserId) return;
                setFreezeDrafts(previous => {
                    const next = { ...previous };
                    if (next[user.id] !== undefined) delete next[user.id];
                    else next[user.id] = !user.frozen;
                    return next;
                });
                clearFeedback('permissions');
            }}
            onRoleChange={role => stageUserChange(user, draft === role ? undefined : role)}
            onDiscard={() => stageUserChange(user, draft === null ? undefined : null)}
            onEdit={() => { void toggleUserEditor(user); }} editorOpen={openEditorId === user.id} editorId={editorId} />
            {openEditorId === user.id && <section id={editorId} className="inline-user-editor" aria-label={`Edit ${user.firstName} ${user.lastName}`}>
                {editorErrors[user.id] ? <div role="alert">{editorErrors[user.id]} <button type="button" className="settings-reset-btn"
                    onClick={() => { setOpenEditorId(null); }}>Close editor</button></div>
                : !editableProfiles[user.id] ? <LoadingSkeleton variant="readings" />
                : <UserEditor id={editorId} saved={editableProfiles[user.id]} draft={profileDrafts[user.id] ?? {}}
                    pictureUrl={userPictureDrafts[user.id] === undefined ? user.pictureUrl : userPictureDrafts[user.id] ?? undefined}
                    pictureChanged={userPictureDrafts[user.id] !== undefined} onPictureBusyChange={setPictureBusy}
                    onPictureChange={picture => {
                        if (picture === null && !user.pictureUrl) resetUserPicture(user.id);
                        else {
                            setUserPictureDrafts(previous => ({ ...previous, [user.id]: picture }));
                            clearFeedback('permissions');
                        }
                    }} onPictureReset={() => resetUserPicture(user.id)}
                    disabled={busy || draft === null} onChange={(key, value) => changeUserField(user.id, key, value)}
                    onClose={() => setOpenEditorId(null)} onReset={() => {
                        setProfileDrafts(previous => ({ ...previous, [user.id]: {} }));
                        resetUserPicture(user.id);
                        clearFeedback('permissions');
                    }} />}
            </section>}
        </div>;
    }

    async function publishPermissions(): Promise<void> {
        if (busy || permissionChanges.length === 0) return;
        setActiveForm('permissions');
        setSaving(true);
        showFeedback('permissions', 'progress', 'Publishing user changes…');
        try {
            const updated = await publishShulUsers(shul.id, permissionChanges);
            setUsers(updated);
            setPermissionDrafts({});
            setFreezeDrafts({});
            setProfileDrafts({});
            setUserPictureDrafts({});
            setEditableProfiles({});
            setOpenEditorId(null);
            const byId = new Map(updated.map(user => [user.id, user]));
            setReaderDrafts(previous => Object.fromEntries(Object.entries(previous)
                .filter(([, draft]) => !draft.readerId || byId.has(draft.readerId))
                .map(([key, draft]) => [key, { ...draft, reader: draft.guest ? draft.reader : draft.readerId ? byId.get(draft.readerId)! : null }])));
            schedule.forEach(reading => {
                if (reading.readers.some(Boolean)) onReadingUpdated({ ...reading,
                    readers: reading.readers.map(reader => reader ? byId.get(reader.id) ?? null : null) });
            });
            showFeedback('permissions', 'success', 'User changes published.');
        } catch (failure) {
            showFeedback('permissions', 'error', failure instanceof Error ? failure.message : 'Could not publish user changes. Your changes are still here.');
        } finally {
            setSaving(false);
        }
    }

    function showFeedback(section: SettingsSection, tone: SubmissionFeedback['tone'], text: string): void {
        setMessages((previous) => ({ ...previous, [section]: { tone, text } }));
    }

    function clearFeedback(section: SettingsSection): void {
        setMessages((previous) => previous[section] ? { ...previous, [section]: null } : previous);
    }

    function changeReadingLock(reading: ParshaObj, locked: boolean, aliyah?: number): void {
        if (busy) return;
        const saved = schedule.find(item => readingKey(item) === readingKey(reading));
        if (!saved) return;
        setReadingDrafts(previous => stageReadingLock(previous, saved, locked, aliyah));
        clearFeedback('readings');
    }

    function changeReadingCount(reading: ParshaObj, count: number | null): void {
        if (busy) return;
        const saved = schedule.find(item => readingKey(item) === readingKey(reading));
        if (!saved) return;
        setCountDrafts(previous => stageReadingCount(previous, saved, count));
        clearFeedback('readings');
    }

    function changeReadingOccasions(reading: ParshaObj, labels: string[]): void {
        if (busy) return;
        const saved = schedule.find(item => readingKey(item) === readingKey(reading));
        if (!saved) return;
        setOccasionDrafts(previous => stageReadingOccasions(previous, saved, labels));
        clearFeedback('readings');
    }

    function changeReadingReader(reading: ParshaObj, aliyah: number, reader: ShulUser | null): void {
        if (busy) return;
        const saved = schedule.find(item => readingKey(item) === readingKey(reading));
        if (!saved) return;
        setReaderDrafts(previous => stageReadingReader(previous, saved, aliyah, reader));
        clearFeedback('readings');
    }

    function changeReadingGuest(reading: ParshaObj, aliyah: number, guest: UserProfile): void {
        if (busy) return;
        const key = JSON.stringify([reading.dateString, reading.desc, aliyah]);
        const reader: ShulUser = { id: `pending-guest:${key}`, ...guest, role: 'guest', assignedReadings: [] };
        setReaderDrafts(previous => ({ ...previous, [key]: {
            dateString: reading.dateString, desc: reading.desc, aliyah, readerId: null, guest, reader,
        } }));
        clearFeedback('readings');
    }

    function changeReadingNote(reading: ParshaObj, aliyah: number, note: string): void {
        if (busy) return;
        const saved = schedule.find(item => readingKey(item) === readingKey(reading));
        if (!saved) return;
        setNoteEdits(previous => editReadingNote(previous, saved, aliyah, note));
        clearFeedback('readings');
    }

    function applyNoteToScope(reading: ParshaObj, aliyah: number, note: string, scope: NoteScope): void {
        if (busy || !note.trim()) return;
        const reverting = noteEdits.applications[readingNoteKey(reading, aliyah)]?.scope === scope;
        setNoteEdits(previous => toggleNoteApplication(previous, adjustmentSchedule, reading, aliyah, note, scope, countDrafts));
        const target = scope === 'aliyah' ? `all ${aliyahLabels[aliyah - 1]} aliyot in the selected schedule years` : `all aliyot of ${reading.desc} on ${reading.gregDate}`;
        showFeedback('readings', 'info', reverting ? 'Note applies only to this aliyah. Other notes restored; publish changes to save.'
            : `Note applied to ${target}. Publish Changes to save.`);
    }

    function resetReadingAdjustments(): void {
        if (busy) return;
        setReadingDrafts({});
        setOccasionDrafts({});
        setReaderDrafts({});
        setCountDrafts({});
        setNoteEdits({ drafts: {}, applications: {} });
        showFeedback('readings', 'info', 'Unsaved reading adjustments reset.');
    }

    async function publishReadingAdjustments(event: SubmitEvent<HTMLFormElement>): Promise<void> {
        event.preventDefault();
        if (busy || !hasReadingChanges) return;
        setActiveForm('readings');
        setSaving(true);
        showFeedback('readings', 'progress', 'Publishing reading adjustments…');
        try {
            const updated = await publishReadingLocks(shul.id, [...countChanges, ...readingChanges, ...occasionChanges, ...readerChanges, ...noteChanges]);
            setUsers(previous => {
                const byId = new Map(previous.map(user => [user.id, user]));
                for (const reading of updated) for (const reader of reading.readers) {
                    if (reader) byId.set(reader.id, { ...byId.get(reader.id), ...reader });
                }
                return [...byId.values()];
            });
            updated.forEach(onReadingUpdated);
            setReadingDrafts({});
            setOccasionDrafts({});
            setReaderDrafts({});
            setCountDrafts({});
            setNoteEdits({ drafts: {}, applications: {} });
            showFeedback('readings', 'success', 'Reading adjustments published.');
        } catch (failure) {
            showFeedback('readings', 'error', failure instanceof Error ? failure.message : 'Could not publish reading adjustments. Your changes are still here.');
        } finally {
            setSaving(false);
        }
    }

    function applyContactValues(values: ShulInfo): void {
        setName(values.name);
        setAddress(values.address);
        setPhone(values.phone);
        setEmail(values.email);
        setWebsite(values.websiteUrl);
        setTorahServiceDay(values.torahServiceDay);
        setTorahServiceTime(values.torahServiceTime);
    }

    function applyScheduleValues(values: Settings): void {
        setA(values.a);
        setIl(values.il);
        setHhRespect(values.hhRespect);
        setYRespect(values.yRespect);
        setYontifs({ ...values.yontifs });
        setSpecialSeventh(values.specialSeventh);
        setTri(values.triennial.tri);
        setTriMaftir(values.triennial.triMaftir);
        setTradMaftir(values.triennial.tradMaftir);
        setYitro(values.triennial.yitro);
        setVaetchanan(values.triennial.vaetchanan);
    }

    function resetContactChanges(): void {
        setPictureDraft(undefined);
        applyContactValues(shul);
        showFeedback('info', 'info', 'Unsaved changes reset.');
    }

    function resetScheduleChanges(): void {
        applyScheduleValues(settings);
        showFeedback('schedule', 'info', 'Unsaved changes reset.');
    }

    function resetField(action: () => void, section: 'info' | 'schedule' = 'schedule'): void {
        action();
        clearFeedback(section);
    }

    async function restoreFirstVersion(section: 'info' | 'schedule'): Promise<void> {
        if (busy) return;
        showFeedback(section, 'progress', 'Loading first saved version…');
        setActiveForm(section);
        setRestoring(section);
        try {
            const initial = await getInitialShulVersion(shul.id);
            if (section === 'info') applyContactValues(initial.info);
            else applyScheduleValues(initial.settings);
            clearFeedback(section);
        } catch (failure) {
            showFeedback(section, 'error', failure instanceof Error ? failure.message : 'Could not load the first saved version. Please try again.');
        } finally {
            setRestoring(null);
        }
    }

    function updateAliyot(aliyot: number): void {
        if (aliyot < 1) {
            setA(1);
        } else if (aliyot > 7) {
            setA(7);
        } else {
            setA(aliyot);
        }
    }

    function updateMaftir(maftir: string): void {
        if (maftir === "none") {
            setTriMaftir(false);
            setTradMaftir(false);
        } else if (maftir === "tri") {
            setTriMaftir(true);
            setTradMaftir(false);
        } else if (maftir === "trad") {
            setTriMaftir(false);
            setTradMaftir(true);
        }
    }

    function updateTenCommandments(tri: boolean): void {
        setYitro(tri);
        setVaetchanan(tri);
    }

    async function updateShulInfo(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy || contactChangeLog.length === 0) return;
        setActiveForm('info');
        setSaving(true);
        showFeedback('info', 'progress', 'Publishing changes…');
        try {
            const updated = await updateShul(shul.id, {
                name, address, phone, email, websiteUrl: website,
                torahServiceDay, torahServiceTime,
                ...(pictureDraft !== undefined ? { picture: pictureDraft } : {}),
            });
            setPictureDraft(undefined);
            setName(updated.name);
            setAddress(updated.address);
            setPhone(updated.phone);
            setEmail(updated.email);
            setWebsite(updated.websiteUrl);
            setTorahServiceDay(updated.torahServiceDay);
            setTorahServiceTime(updated.torahServiceTime);
            onSaved(updated);
            showFeedback('info', 'success', 'Shul information published.');
        } catch (failure) {
            showFeedback('info', 'error', failure instanceof Error ? failure.message : 'Could not publish changes. Please try again.');
        } finally {
            setSaving(false);
        }
    }

    // Shown under both Users and Privacy; only the visible view mounts it, so each visit loads the current requests.
    const joinRequests = <JoinRequests key={`requests-${shul.id}`} shul={shul} disabled={busy || usersLoading || Boolean(usersError)}
        onApproved={user => setUsers(previous => [...previous.filter(item => item.id !== user.id), user])} />;

    function ChangeLog({ changes }: { changes: string[] }): React.JSX.Element {
        return (
            <div className="change-log">
                <h5>Section Change Log</h5>
                {changes.length > 0 ? (
                    <ul>{changes.map((change) => <li key={change}>{change}</li>)}</ul>
                ) : "Your changes will be summarized here."}
            </div>
        )
    }

    async function updateShulSchedule(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy || scheduleChangeLog.length === 0) return;
        setActiveForm('schedule');
        setSaving(true);
        showFeedback('schedule', 'progress', 'Saving schedule settings…');
        try {
            const updated = await updateShulSettings(shul.id, {
                a, il, hhRespect, yRespect, yontifs, specialSeventh, triennial: {tri, triMaftir, tradMaftir, yitro, vaetchanan}

            });
            setA(updated.settings.a);
            setIl(updated.settings.il);
            setHhRespect(updated.settings.hhRespect);
            setYRespect(updated.settings.yRespect);
            setYontifs(updated.settings.yontifs);
            setSpecialSeventh(updated.settings.specialSeventh);
            setTri(updated.settings.triennial.tri);
            setTriMaftir(updated.settings.triennial.triMaftir);
            setTradMaftir(updated.settings.triennial.tradMaftir);
            setYitro(updated.settings.triennial.yitro);
            setVaetchanan(updated.settings.triennial.vaetchanan);
            onSaved(updated);
            showFeedback('schedule', 'success', 'Schedule settings saved.');
        } catch (failure) {
            showFeedback('schedule', 'error', failure instanceof Error ? failure.message : 'Could not save schedule settings. Please try again.');
        } finally {
            setSaving(false);
        }
    }

    return (
        <div ref={page} className="account-page" tabIndex={-1}>
            <main className="account-page-content">
                <div className="account-page-sections shul-admin-summary">
                    <aside className="summary-card" aria-label="Published shul information">
                        <div className="summary-card-heading shul-profile-heading">
                            <ProfilePicture src={shul.pictureUrl} name={shul.name} square />
                            <div>
                                <h2>{shul.name}</h2>
                            </div>
                            <span className="settings-published-badge">Published details</span>
                        </div>
                        <div className="settings-contact-grid">
                            <div className="summary-card-item">
                                <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640"><path fill="currentColor" d="M128 252.6C128 148.4 214 64 320 64C426 64 512 148.4 512 252.6C512 371.9 391.8 514.9 341.6 569.4C329.8 582.2 310.1 582.2 298.3 569.4C248.1 514.9 127.9 371.9 127.9 252.6zM320 320C355.3 320 384 291.3 384 256C384 220.7 355.3 192 320 192C284.7 192 256 220.7 256 256C256 291.3 284.7 320 320 320z"/></svg>
                                <div><span className="summary-field-label">Address</span><span>{shul.address || 'Not provided'}</span></div>
                            </div>
                            <div className="summary-card-item">
                                <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640"><path fill="currentColor" d="M224.2 89C216.3 70.1 195.7 60.1 176.1 65.4L170.6 66.9C106 84.5 50.8 147.1 66.9 223.3C104 398.3 241.7 536 416.7 573.1C493 589.3 555.5 534 573.1 469.4L574.6 463.9C580 444.2 569.9 423.6 551.1 415.8L453.8 375.3C437.3 368.4 418.2 373.2 406.8 387.1L368.2 434.3C297.9 399.4 241.3 341 208.8 269.3L253 233.3C266.9 222 271.6 202.9 264.8 186.3L224.2 89z"/></svg>
                                <div><span className="summary-field-label">Phone</span><span>{shul.phone || 'Not provided'}</span></div>
                            </div>
                            <div className="summary-card-item">
                                <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640"><path fill="currentColor" d="M320 128C214 128 128 214 128 320C128 426 214 512 320 512C337.7 512 352 526.3 352 544C352 561.7 337.7 576 320 576C178.6 576 64 461.4 64 320C64 178.6 178.6 64 320 64C461.4 64 576 178.6 576 320L576 352C576 405 533 448 480 448C450.7 448 424.4 434.8 406.8 414.1C384 435.1 353.5 448 320 448C249.3 448 192 390.7 192 320C192 249.3 249.3 192 320 192C347.9 192 373.7 200.9 394.7 216.1C400.4 211.1 407.8 208 416 208C433.7 208 448 222.3 448 240L448 352C448 369.7 462.3 384 480 384C497.7 384 512 369.7 512 352L512 320C512 214 426 128 320 128zM384 320C384 284.7 355.3 256 320 256C284.7 256 256 284.7 256 320C256 355.3 284.7 384 320 384C355.3 384 384 355.3 384 320z"/></svg>
                                <div><span className="summary-field-label">Email</span><span>{shul.email || 'Not provided'}</span></div>
                            </div>
                            <div className="summary-card-item">
                                <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640"><path fill="currentColor" d="M451.5 160C434.9 160 418.8 164.5 404.7 172.7C388.9 156.7 370.5 143.3 350.2 133.2C378.4 109.2 414.3 96 451.5 96C537.9 96 608 166 608 252.5C608 294 591.5 333.8 562.2 363.1L491.1 434.2C461.8 463.5 422 480 380.5 480C294.1 480 224 410 224 323.5C224 322 224 320.5 224.1 319C224.6 301.3 239.3 287.4 257 287.9C274.7 288.4 288.6 303.1 288.1 320.8C288.1 321.7 288.1 322.6 288.1 323.4C288.1 374.5 329.5 415.9 380.6 415.9C405.1 415.9 428.6 406.2 446 388.8L517.1 317.7C534.4 300.4 544.2 276.8 544.2 252.3C544.2 201.2 502.8 159.8 451.7 159.8zM307.2 237.3C305.3 236.5 303.4 235.4 301.7 234.2C289.1 227.7 274.7 224 259.6 224C235.1 224 211.6 233.7 194.2 251.1L123.1 322.2C105.8 339.5 96 363.1 96 387.6C96 438.7 137.4 480.1 188.5 480.1C205 480.1 221.1 475.7 235.2 467.5C251 483.5 269.4 496.9 289.8 507C261.6 530.9 225.8 544.2 188.5 544.2C102.1 544.2 32 474.2 32 387.7C32 346.2 48.5 306.4 77.8 277.1L148.9 206C178.2 176.7 218 160.2 259.5 160.2C346.1 160.2 416 230.8 416 317.1C416 318.4 416 319.7 416 321C415.6 338.7 400.9 352.6 383.2 352.2C365.5 351.8 351.6 337.1 352 319.4C352 318.6 352 317.9 352 317.1C352 283.4 334 253.8 307.2 237.5z"/></svg>
                                <div><span className="summary-field-label">Website</span><span>{shul.websiteUrl.replace("https://", "") || 'Not provided'}</span></div>
                            </div>
                            <div className="summary-card-item">
                                <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640"><path fill="currentColor" d="M305 151.1L320 171.8L335 151.1C360 116.5 400.2 96 442.9 96C516.4 96 576 155.6 576 229.1L576 231.7C576 343.9 436.1 474.2 363.1 529.9C350.7 539.3 335.5 544 320 544C304.5 544 289.2 539.4 276.9 529.9C203.9 474.2 64 343.9 64 231.7L64 229.1C64 155.6 123.6 96 197.1 96C239.8 96 280 116.5 305 151.1z"/></svg>
                                <div><span className="summary-field-label">Donations</span><span>{shul.donationUrl.replace("https://", "") || 'Not provided'}</span></div>
                            </div>
                            <div className="summary-card-item">
                                <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640">{/* Font Awesome Free v7.3.1 by @fontawesome - https://fontawesome.com License - https://fontawesome.com/license/free Copyright 2026 Fonticons, Inc. */}<path fill="currentColor" d="M280 88C280 57.1 254.9 32 224 32C193.1 32 168 57.1 168 88C168 118.9 193.1 144 224 144C254.9 144 280 118.9 280 88zM304 300.7L341 350.6C353.8 333.1 369.5 317.9 387.3 305.6L331.1 229.9C306 196 266.3 176 224 176C181.7 176 142 196 116.8 229.9L46.3 324.9C35.8 339.1 38.7 359.1 52.9 369.7C67.1 380.3 87.1 377.3 97.7 363.1L144 300.7L144 576C144 593.7 158.3 608 176 608C193.7 608 208 593.7 208 576L208 416C208 407.2 215.2 400 224 400C232.8 400 240 407.2 240 416L240 576C240 593.7 254.3 608 272 608C289.7 608 304 593.7 304 576L304 300.7zM496 608C575.5 608 640 543.5 640 464C640 384.5 575.5 320 496 320C416.5 320 352 384.5 352 464C352 543.5 416.5 608 496 608zM512 400L512 448L560 448C568.8 448 576 455.2 576 464C576 472.8 568.8 480 560 480L512 480L512 528C512 536.8 504.8 544 496 544C487.2 544 480 536.8 480 528L480 480L432 480C423.2 480 416 472.8 416 464C416 455.2 423.2 448 432 448L480 448L480 400C480 391.2 487.2 384 496 384C504.8 384 512 391.2 512 400z"/></svg>
                                <div><span className="summary-field-label">Shul Code</span><span>{shul.code}</span></div>
                            </div>
                        </div>
                    </aside>
                </div>
                <div className={`shul-admin-switch${view === 'settings' ? ' shul-admin-switch-settings' : ''}`} role="group" aria-label="Shul administration view">
                    <button type="button" aria-pressed={view === 'management'} onClick={() => switchView('management')}>Shul Management</button>
                    <button type="button" aria-pressed={view === 'settings'} onClick={() => switchView('settings')}>Shul Settings</button>
                </div>
                <header className="account-page-header">
                    <div>
                        <h1>{view === 'management' ? 'Shul Management' : 'Shul Settings'}</h1>
                        <p>{view === 'management' ? 'Manage reading assignments, featured events, and your congregation.' : 'Set your shul’s details, reading traditions, and communication preferences.'}</p>
                    </div>
                </header>
                <ShulSettingsNavigation key={view} view={view} />
                <div className="account-page-sections">
                    <div className="shul-admin-view" hidden={view !== 'settings'}>
                    <section className="content-panel" aria-labelledby="shul-info-heading">
                        <div className="settings-section-header">
                            <div><h2 id="shul-info-heading">Shul Information</h2><p>Keep your congregation’s contact details up to date.</p></div>
                            <RestoreMenu section="Shul information" disabled={busy} onRestore={() => { void restoreFirstVersion('info'); }} />
                        </div>
                        <form className="settings-edit-form" onSubmit={updateShulInfo} onChange={() => clearFeedback('info')}>
                            <fieldset className="settings-fieldset" disabled={busy}>
                                <legend className="visually-hidden">Shul information</legend>
                                <div className="settings-field-row shul-picture-field">
                                    <div className="settings-field-edit">
                                        <span className="settings-field-label">Shul Profile Picture</span>
                                        <PictureEditor pictureUrl={picturePreview} name={shul.name} square showPicture={false}
                                            onChange={picture => {
                                                setPictureDraft(picture === null && !shul.pictureUrl ? undefined : picture);
                                                clearFeedback('info');
                                            }} onReset={() => setPictureDraft(undefined)} changed={pictureDraft !== undefined}
                                            disabled={busy} onBusyChange={setPictureBusy} />
                                    </div>
                                    <div className="settings-field-preview">
                                        <span className="settings-field-label">Shul Profile Picture</span>
                                        <ProfilePicture src={picturePreview} name={shul.name} square />
                                    </div>
                                </div>
                                {contactFields.map((field) => (
                                    <div className="settings-field-row" key={field.id}>
                                        <div className="settings-field-edit">
                                            <div className="settings-field-heading">
                                                <label htmlFor={`shul-${field.id}`}>{field.label}</label>
                                            </div>
                                            {field.multiline ? (
                                                <textarea
                                                    id={`shul-${field.id}`}
                                                    rows={1}
                                                    value={field.value}
                                                    required
                                                    onChange={(event) => field.setValue(event.target.value)}
                                                />
                                            ) : (
                                                <input
                                                    id={`shul-${field.id}`}
                                                    type={field.type}
                                                    value={field.value}
                                                    required
                                                    onChange={(event) => field.setValue(event.target.value)}
                                                />
                                            )}
                                            <FieldReset label={field.label} changed={field.value !== field.savedValue}
                                                    onReset={() => resetField(() => field.setValue(field.savedValue), 'info')} />
                                        </div>
                                        <div className="settings-field-preview">
                                            <span className="settings-field-label">{field.label}</span>
                                            <div className="settings-preview-value">{field.value}</div>
                                        </div>
                                    </div>
                                ))}
                                <div className="settings-field-row">
                                    <div className="settings-field-edit">
                                        <span className="settings-field-label" id="torah-service-label">Torah Service Time</span>
                                        <div className="torah-service-inputs" role="group" aria-labelledby="torah-service-label">
                                            <label className="visually-hidden" htmlFor="shul-service-day">Service day</label>
                                            <select id="shul-service-day" value={torahServiceDay}
                                                onChange={event => setTorahServiceDay(event.target.value as Shul['torahServiceDay'])}>
                                                <option value="Friday">Friday</option>
                                                <option value="Saturday">Saturday</option>
                                            </select>
                                            <label className="visually-hidden" htmlFor="shul-service-time">Service time</label>
                                            <input id="shul-service-time" type="time" value={torahServiceTime}
                                                onChange={event => setTorahServiceTime(event.target.value)} />
                                        </div>
                                        <FieldReset label="Torah Service Time" changed={serviceTimeChanged} onReset={() => resetField(() => {
                                            setTorahServiceDay(shul.torahServiceDay);
                                            setTorahServiceTime(shul.torahServiceTime);
                                        }, 'info')} />
                                    </div>
                                    <div className="settings-field-preview">
                                        <span className="settings-field-label">Torah Service Time</span>
                                        <div className="settings-preview-value">{formatTorahServiceTime(torahServiceDay, torahServiceTime)}</div>
                                    </div>
                                </div>
                                <div className="settings-form-footer">
                                    <ChangeLog changes={contactChangeLog} />
                                    <div className="settings-footer-actions">
                                        <span>Changes appear after publishing.</span>
                                        <div className="settings-footer-buttons">
                                            <button className="settings-reset-btn" type="button" onClick={resetContactChanges} disabled={busy || contactChangeLog.length === 0}>Reset changes</button>
                                            <button className="submit-btn" type="submit" disabled={busy || contactChangeLog.length === 0}>{saving && activeForm === 'info' ? 'Publishing…' : 'Publish Changes'}</button>
                                        </div>
                                        <SubmissionMessage message={messages.info} onDismiss={() => clearFeedback('info')} />
                                    </div>
                                </div>
                            </fieldset>
                        </form>
                    </section>

                    </div>
                    <div className="shul-admin-view" hidden={view !== 'management'}>
                    <ShulAnalytics schedule={schedule.filter(reading => !reading.privatePreview)} loading={scheduleLoading} error={scheduleError}
                        shulId={shul.id} active={view === 'management'} linkAnalytics={linkAnalytics}
                        users={users} usersLoading={usersLoading} usersError={usersError} onSelectReading={revealReading} />
                    <section className="content-panel" aria-labelledby="adjustments-heading">
                        <div className="settings-section-header">
                            <div><h2 id="adjustments-heading">Reading Adjustments</h2><p>Search for a reading. Then, manage its details, aliyot, and readers.</p></div>
                        </div>
                        <div className="schedule-year-controls">
                                {scheduleYears.length > 0 && <div className="schedule-year-filter">
                                    <label htmlFor="adjustment-year">Hebrew year</label>
                                    <select disabled={busy || scheduleLoading} id="adjustment-year" value={adjustmentYear} onChange={event => { setAdjustmentYear(event.target.value); setReadingToReveal(null); }}>
                                        <option value="all">Next 30 Days</option>
                                        {scheduleYears.map(year => <option value={year} key={year}>{year}{schedule.some(reading => reading.hebrewYear === year && reading.privatePreview) ? ' · Private preview' : ' · Published'}</option>)}
                                    </select>
                                </div>}
                            {shul.scheduleCalendar && <SchedulePublication
                                key={`${shul.id}:${adjustmentYear}`}
                                shulId={shul.id} calendar={shul.scheduleCalendar}
                                year={adjustmentYear === 'all' ? shul.scheduleCalendar.currentYear + 1 : Number(adjustmentYear)}
                                disabled={busy || scheduleLoading}
                                onSaved={scheduleCalendar => onSaved({ ...shul, scheduleCalendar })} />}
                        </div>
                        <form className="settings-edit-form" onSubmit={publishReadingAdjustments}>
                            <fieldset className="settings-fieldset" disabled={busy || scheduleLoading || Boolean(scheduleError)}>
                                <legend className="visually-hidden">Reading adjustments</legend>
                                <div className="reading-search">
                                    <label htmlFor="reading-search">Search by Parsha or Yontif name</label>
                                    <div className="reading-search-control">
                                        <input
                                            id="reading-search"
                                            type="text"
                                            placeholder="e.g. Pinchas or Pesach"
                                            value={search}
                                            onChange={(event) => { setSearch(event.target.value); setReadingToReveal(null); }}
                                            onKeyDown={(event) => { if (event.key === 'Enter') event.preventDefault(); }}
                                        />
                                        <img className="reading-search-icon" src={searchIcon} alt="" aria-hidden="true" />
                                    </div>
                                </div>

                                <div className="results">
                                        {scheduleLoading ? <LoadingSkeleton variant="readings" />
                                        : scheduleError ? <p role="alert">{scheduleError}</p>
                                        : <>
                                        {search.trim() && matchingReadings.length === 0 && <SettingsNoResults />}
                                        {search ? matchingReadings
                                            .map((reading) => (
                                                <SearchResult
                                                    key={`${reading.dateString}:${reading.desc}`}
                                                    savedOccasions={reading.manualOccasions ?? []}
                                                    reading={previewReadingLocks(reading, readingDrafts, occasionDrafts, readerDrafts, countDrafts, noteDrafts)}
                                                    revealRequest={readingToReveal?.key === readingKey(reading) ? readingToReveal.request : undefined}
                                                    users={users}
                                                    disabled={busy}
                                                    onLockChange={changeReadingLock}
                                                    onCountChange={changeReadingCount}
                                                    onOccasionsChange={changeReadingOccasions}
                                                    onReaderChange={changeReadingReader}
                                                    onGuestChange={changeReadingGuest}
                                                    onNoteChange={changeReadingNote}
                                                    noteApplications={noteEdits.applications}
                                                    onApplyNoteScope={applyNoteToScope}
                                                />
                                            ))
                                        : 
                                        <>
                                            <span style={{ color: 'var(--text-secondary)'}}>{adjustmentYear === 'all' ? 'Readings Upcoming in the Next 30 Days' : `Readings for Hebrew Year ${adjustmentYear}`}</span>
                                            {adjustmentSchedule
                                                .filter((reading) => adjustmentYear !== 'all' || (new Date(reading.dateString) >= new Date() && new Date(reading.dateString) <= new Date(new Date().setDate(new Date().getDate() + 30))))
                                                .map((reading) => (
                                                    <SearchResult
                                                        key={`${reading.dateString}:${reading.desc}`}
                                                        savedOccasions={reading.manualOccasions ?? []}
                                                        reading={previewReadingLocks(reading, readingDrafts, occasionDrafts, readerDrafts, countDrafts, noteDrafts)}
                                                        revealRequest={readingToReveal?.key === readingKey(reading) ? readingToReveal.request : undefined}
                                                        users={users}
                                                        disabled={busy}
                                                        onLockChange={changeReadingLock}
                                                        onCountChange={changeReadingCount}
                                                        onOccasionsChange={changeReadingOccasions}
                                                        onReaderChange={changeReadingReader}
                                                        onGuestChange={changeReadingGuest}
                                                        onNoteChange={changeReadingNote}
                                                        noteApplications={noteEdits.applications}
                                                        onApplyNoteScope={applyNoteToScope}
                                                    />

                                                ))}
                                        </>
                                        }
                                        </>}
                                </div>

                                <div className="settings-form-footer">
                                    <ChangeLog changes={readingAdjustmentChangeLog} />
                                    <div className="settings-footer-actions">
                                        <span>Changes take effect after publishing.</span>
                                        <div className="settings-footer-buttons">
                                            <button className="settings-reset-btn" type="button" onClick={resetReadingAdjustments} disabled={busy || !hasReadingChanges}>Reset changes</button>
                                            <button className="submit-btn" type="submit" disabled={busy || !hasReadingChanges}>{saving && activeForm === 'readings' ? 'Publishing…' : 'Publish Changes'}</button>
                                        </div>
                                        <SubmissionMessage message={messages.readings} onDismiss={() => clearFeedback('readings')} />
                                    </div>
                                </div>
                            </fieldset>
                        </form>
                    </section>

                    </div>
                    <div className="shul-admin-view" hidden={view !== 'settings'}>
                    <section className="content-panel" aria-labelledby="schedule-heading">
                        <div className="settings-section-header">
                            <div><h2 id="schedule-heading">Schedule Settings</h2><p>Set reading preferences for all available years. Use Reading Adjustments to customize individual readings.</p></div>
                            <RestoreMenu section="Schedule settings" disabled={busy} onRestore={() => { void restoreFirstVersion('schedule'); }} />
                        </div>
                        <form className="settings-edit-form" onSubmit={updateShulSchedule} onChange={() => clearFeedback('schedule')}>
                            <fieldset className="settings-fieldset" disabled={busy}>
                                <legend className="visually-hidden">Schedule settings</legend>
                                <div className="settings-preference-row">
                                    <div>
                                        <div className="settings-field-heading">
                                            <label htmlFor="shul-aliyot">Shabbat Aliyot</label>
                                        </div>
                                        <p>Number of aliyot to be read each Shabbat.</p>
                                    </div>
                                    <div className="settings-field-controls">
                                        <div className="settings-aliyot-control">
                                            <input id="shul-aliyot" type="number" min="1" max="7" step="1" value={a}
                                                onChange={(event) => updateAliyot(+event.target.value )} />
                                            <div className="slide-container">
                                                <input type="range" min="1" max="7" step="1" value={a} className="slider" aria-label="Shabbat aliyot"
                                                    onChange={(event) => updateAliyot(+event.target.value )} />
                                                <div className="slider-labels" aria-hidden="true">
                                                    {[1, 2, 3, 4, 5, 6, 7].map((value) => <span className="slider-tick" key={value}><span>{value}</span></span>)}
                                                </div>
                                            </div>
                                        </div>
                                        <FieldReset label="Shabbat aliyot" changed={a !== settings.a} onReset={() => resetField(() => setA(settings.a))} />
                                    </div>
                                </div>

                                {a < 7 ? <>
                                    <div className="settings-preference-row">
                                        <div>
                                            <div className="settings-field-heading">
                                                <span id="special-seven-label" className="settings-field-label">Special Seven</span>
                                            </div>
                                            <p>Rarely, the seventh aliyot is replaced by a special reading. When<br></br>reading less than seven aliyot, choose to read the special seventh<br></br>aliyah in place of the last aliyah.</p>
                                        </div>
                                        <div className="settings-field-controls">
                                            <div className="settings-bi-radio-options" role="group" aria-labelledby="yRespect-label">
                                                <label className={specialSeventh ? 'is-selected' : ''}>
                                                    <input
                                                        name="special-seventh"
                                                        type="radio"
                                                        value="traditional"
                                                        checked={specialSeventh}
                                                        onChange={() => setSpecialSeventh(true)}
                                                    />
                                                    <span>Special Final Aliyah</span>
                                                </label>

                                                <label className={!specialSeventh ? 'is-selected' : ''}>
                                                    <input
                                                        name="special-seventh"
                                                        type="radio"
                                                        value="scheduled"
                                                        checked={!specialSeventh}
                                                        onChange={() => setSpecialSeventh(false)}
                                                    />
                                                    <span>Traditional{a === 1 ? " First "
                                                                : (a === 2 ? " Second "
                                                                    : (a === 3 ? " Third "
                                                                        : (a === 4 ? " Fourth  "
                                                                            : (a === 5 ? " Fifth "
                                                                                : " Sixth "
                                                                            )
                                                                        )
                                                                    )
                                                                )
                                                        }Aliyah</span>
                                                </label>
                                            </div>
                                            <FieldReset label="Special final aliyah" changed={specialSeventh !== settings.specialSeventh} onReset={() => resetField(() => setSpecialSeventh(settings.specialSeventh))} />
                                        </div>
                                    </div>
                                </> : null}

                                <div className="settings-preference-row">
                                    <div>
                                        <div className="settings-field-heading">
                                            <span id="hhRespect-label" className="settings-field-label">High Holiday Aliyot</span>
                                        </div>
                                        <p>On High Holidays, follow traditional aliyot count for Rosh Hashana (5)<br></br>and Yom Kippur (6), or your congregation's Shabbat aliyot count.</p>
                                    </div>
                                    <div className="settings-field-controls">
                                        <div className="settings-bi-radio-options" role="group" aria-labelledby="hhRespect-label">
                                            <label className={hhRespect ? 'is-selected' : ''}>
                                                <input
                                                    name="hhRespect"
                                                    type="radio"
                                                    value="traditional"
                                                    checked={hhRespect}
                                                    onChange={() => setHhRespect(true)}
                                                />
                                                <span>Traditional High Holiday</span>
                                            </label>

                                            <label className={!hhRespect ? 'is-selected' : ''}>
                                                <input
                                                    name="hhRespect"
                                                    type="radio"
                                                    value="shabbat"
                                                    checked={!hhRespect}
                                                    onChange={() => setHhRespect(false)}
                                                />
                                                <span>Shabbat</span>
                                            </label>
                                        </div>
                                        <FieldReset label="High Holiday aliyot" changed={hhRespect !== settings.hhRespect} onReset={() => resetField(() => setHhRespect(settings.hhRespect))} />
                                    </div>
                                </div>

                                <div className="settings-preference-row">
                                    <div>
                                        <div className="settings-field-heading">
                                            <span id="yRespect-label" className="settings-field-label">Yontif Aliyot</span>
                                        </div>
                                        <p>On Yontifs, follow traditional aliyot count for Sukkot, Shmini Atzeret,<br></br>Pesach, Shavuot (5), and Simchat Torah (7), or your congregation's<br></br>Shabbat aliyot count.</p>
                                    </div>
                                    <div className="settings-field-controls">
                                        <div className="settings-bi-radio-options" role="group" aria-labelledby="yRespect-label">
                                            <label className={yRespect ? 'is-selected' : ''}>
                                                <input
                                                    name="yRespect"
                                                    type="radio"
                                                    value="yontif"
                                                    checked={yRespect}
                                                    onChange={() => setYRespect(true)}
                                                />
                                                <span>Traditional Yontif</span>
                                            </label>

                                            <label className={!yRespect ? 'is-selected' : ''}>
                                                <input
                                                    name="yRespect"
                                                    type="radio"
                                                    value="shabbat"
                                                    checked={!yRespect}
                                                    onChange={() => setYRespect(false)}
                                                />
                                                <span>Shabbat</span>
                                            </label>
                                        </div>
                                        <FieldReset label="Yontif aliyot" changed={yRespect !== settings.yRespect} onReset={() => resetField(() => setYRespect(settings.yRespect))} />
                                    </div>
                                </div>

                                <div className="settings-preference-row">
                                    <div>
                                        <div className="settings-field-heading">
                                            <span id="calendar-label" className="settings-field-label">Calendar</span>
                                        </div>
                                        <p>The geographical calendar your shul follows.</p>
                                    </div>
                                    <div className="settings-field-controls">
                                        <div className="settings-bi-radio-options" role="group" aria-labelledby="calendar-label">
                                            <label className={!il ? 'is-selected' : ''}>
                                                <input
                                                    name="calendar"
                                                    type="radio"
                                                    value="diaspora"
                                                    checked={!il}
                                                    onChange={() => setIl(false)}
                                                />
                                                <span>Diaspora</span>
                                            </label>
                                            <label className={il ? 'is-selected' : ''}>
                                                <input
                                                    name="calendar"
                                                    type="radio"
                                                    value="israel"
                                                    checked={il}
                                                    onChange={() => setIl(true)}
                                                />
                                                <span>Israel</span>
                                            </label>
                                        </div>
                                        <FieldReset label="Calendar" changed={il !== settings.il} onReset={() => resetField(() => setIl(settings.il))} />
                                    </div>
                                </div>

                                <div className="settings-preference-row settings-preference-row-top">
                                    <div>
                                        <div className="settings-field-heading">
                                            <span id="yontifs-label" className="settings-field-label">Observed Yontifs</span>
                                        </div>
                                        <p>Select all Yontifs your shul observes with a Torah reading.</p>
                                    </div>
                                    <div className="settings-field-controls">
                                        <div className="settings-check-options" role="group" aria-labelledby="yontifs-label">
                                            {yontifNames.map((y: string, index) => {
                                                const abbreviation = yontifAbr[index];
                                                return (
                                                    <label key={abbreviation} className={yontifs[abbreviation] ? 'is-selected' : ''}>
                                                            <input
                                                                type="checkbox"
                                                                checked={yontifs[abbreviation]}
                                                                onChange={(event) => setYontifs({ ...yontifs, [abbreviation]: event.target.checked })}
                                                            />
                                                            <span>{y}</span>
                                                    </label>
                                                );
                                            })}
                                            <button
                                                type="button"
                                                className="settings-select-all"
                                                onClick={() => {
                                                    clearFeedback('schedule');
                                                    setYontifs((previous) => {
                                                        const checked = !yontifAbr.every((abbreviation) => previous[abbreviation]);
                                                        const updated = { ...previous };
                                                        yontifAbr.forEach((abbreviation) => {
                                                            updated[abbreviation] = checked;
                                                        });
                                                        return updated;
                                                    });
                                                }}
                                            >
                                                {allYontifsSelected ? 'Unselect all' : 'Select all'}
                                            </button>
                                        </div>
                                        <FieldReset label="Observed Yontifs" changed={yontifAbr.some((key) => yontifs[key] !== settings.yontifs[key])} onReset={() => resetField(() => setYontifs({ ...settings.yontifs }))} />
                                    </div>
                                </div>

                                <div className="settings-preference-row">
                                    <div>
                                        <div className="settings-field-heading">
                                            <span id="triennial-label" className="settings-field-label">Triennial</span>
                                        </div>
                                        <p>Subscribe to the triennial or traditional reading schedule.</p>
                                    </div>
                                    <div className="settings-field-controls">
                                        <div className="settings-bi-radio-options" role="group" aria-labelledby="triennial-label">
                                            <label className={!tri ? 'is-selected' : ''}>
                                                <input
                                                    name="triennial"
                                                    type="radio"
                                                    value="traditional"
                                                    checked={!tri}
                                                    onChange={() => setTri(false)}
                                                ></input>
                                                <span>Traditional Schedule</span>
                                            </label>

                                            <label className={tri ? 'is-selected' : ''}>
                                                <input
                                                    name="triennial"
                                                    type="radio"
                                                    value="triennial"
                                                    checked={tri}
                                                    onChange={() => setTri(true)}
                                                ></input>
                                                <span>Triennial Schedule</span>
                                            </label>
                                        </div>
                                        <FieldReset label="Triennial" changed={tri !== settings.triennial.tri} onReset={() => resetField(() => setTri(settings.triennial.tri))} />
                                    </div>
                                </div>

                                {tri? <>
                                    <div className="settings-preference-row">
                                        <div>
                                            <div className="settings-field-heading">
                                                <span id="maftir-label" className="settings-field-label">Maftir</span>
                                            </div>
                                            <p>Select the maftir to be read each week.</p>
                                        </div>
                                        <div className="settings-field-controls">
                                            <div className="settings-bi-radio-options" role="group" aria-labelledby="maftir-label">
                                                <label className={triMaftir ? 'is-selected' : ''}>
                                                    <input
                                                        name="maftir"
                                                        type="radio"
                                                        value="tri"
                                                        checked={triMaftir}
                                                        onChange={() => updateMaftir("tri")}
                                                    ></input>
                                                    <span>Triennial Maftir</span>
                                                </label>


                                                <label className={tradMaftir ? 'is-selected' : ''}>
                                                    <input
                                                        name="maftir"
                                                        type="radio"
                                                        value="trad"
                                                        checked={tradMaftir}
                                                        onChange={() => updateMaftir("trad")}
                                                    ></input>
                                                    <span>Annual Maftir</span>
                                                </label>

                                                <label className={!triMaftir && !tradMaftir ? 'is-selected' : ''}>
                                                    <input
                                                        name="maftir"
                                                        type="radio"
                                                        value="tri"
                                                        checked={!triMaftir && !tradMaftir}
                                                        onChange = {() => updateMaftir("none")}
                                                    ></input>
                                                    <span>No Maftir</span>
                                                </label>
                                            </div>
                                            <FieldReset label="Maftir" changed={triMaftir !== settings.triennial.triMaftir || tradMaftir !== settings.triennial.tradMaftir} onReset={() => resetField(() => { setTriMaftir(settings.triennial.triMaftir); setTradMaftir(settings.triennial.tradMaftir); })} />
                                        </div>
                                    </div>

                                    <div className="settings-preference-row">
                                        <div>
                                            <div className="settings-field-heading">
                                                <span id="ten-commandments-label" className="settings-field-label">Ten Commandments</span>
                                            </div>
                                            <p>For parshiyot that include the Ten Commandments, Yitro<br></br>and Vaetchanan, choose to apply the traditional or triennial<br></br>schedule.</p>
                                        </div>
                                        <div className="settings-field-controls">
                                            <div className="settings-bi-radio-options" role="group" aria-labelledby="ten-commendments-label">
                                            <label className={!yitro ? 'is-selected' : ''}>
                                                <input
                                                    name="ten-commandments"
                                                    type="radio"
                                                    value="traditional"
                                                    checked={!yitro}
                                                    onChange={() => updateTenCommandments(false)}
                                                ></input>
                                                <span>Traditional Schedule</span>
                                            </label>

                                            <label className={yitro ? 'is-selected' : ''}>
                                                <input
                                                    name="ten-commandments"
                                                    type="radio"
                                                    value="triennial"
                                                    checked={yitro}
                                                    onChange={() => updateTenCommandments(true)}
                                                ></input>
                                                <span>Triennial Schedule</span>
                                            </label>
                                        </div>
                                            <FieldReset label="Ten Commandments" changed={yitro !== settings.triennial.yitro || vaetchanan !== settings.triennial.vaetchanan} onReset={() => resetField(() => { setYitro(settings.triennial.yitro); setVaetchanan(settings.triennial.vaetchanan); })} />
                                        </div>
                                    </div>
                                </>
                                : null}

                                <div className="settings-form-footer">
                                    <ChangeLog changes={scheduleChangeLog} />
                                    <div className="settings-footer-actions">
                                        <span>Changes take effect after publishing.</span>
                                        <div className="settings-footer-buttons">
                                            <button className="settings-reset-btn" type="button" onClick={resetScheduleChanges} disabled={busy || scheduleChangeLog.length === 0}>Reset changes</button>
                                            <button className="submit-btn" type="submit" disabled={busy || scheduleChangeLog.length === 0}>{saving && activeForm === 'schedule' ? 'Saving…' : 'Publish Changes'}</button>
                                        </div>
                                        <SubmissionMessage message={messages.schedule} onDismiss={() => clearFeedback('schedule')} />
                                    </div>
                                </div>
                            </fieldset>
                        </form>
                    </section>

                    </div>
                    <div className="shul-admin-view" hidden={view !== 'management'}>
                    <section className="content-panel" aria-labelledby="permissions-heading">
                        <div className="settings-section-header">
                            <div><h2 id="permissions-heading">Users &amp; Permissions</h2><p>Guests, members, and administrators of {shul.name}. Frozen accounts can sign in and view the app, but cannot register or make account changes.</p></div>
                        </div>
                        {view === 'management' && joinRequests}
                        <MemberCreator key={shul.id} shulId={shul.id} disabled={busy || usersLoading || Boolean(usersError)}
                            onBusyChange={setCreatingMember} onCreated={user => {
                                setUsers(previous => [...previous, user]);
                                setUserSearch('');
                            }} />
                        <div className="settings-users" aria-busy={usersLoading}>
                            <div className="user-search">
                                <label htmlFor="user-search">Search Users by Name</label>
                                <div className="reading-search-control">
                                <input
                                    id="user-search"
                                    type="text"
                                    placeholder="e.g. Josh Cohen"
                                    value={userSearch}
                                    onChange={(event) => setUserSearch(event.target.value)}
                                    onKeyDown={(event) => { if (event.key === 'Enter') event.preventDefault(); }}
                                />
                                <img className="reading-search-icon" src={searchIcon} alt="" aria-hidden="true" />
                                </div>
                            </div>

                            <div className="user-list">
                                {usersLoading && <LoadingSkeleton variant="users" />}
                                {usersError && <p role="alert">{usersError}</p>}
                                
                                {!usersLoading && !usersError && userSearch.trim() && matchingUsers.length === 0 && <SettingsNoResults />}
                                {matchingUsers.map((u: ShulUser, index) => {
                                    return index % 10 === 0 ? <>
                                        {index !== 0 ? <br></br> : null}
                                        <div className="list-heading">
                                            <div className="user-name-heading">
                                                <button
                                                    onClick={() => {
                                                        setUserSort("name")
                                                        setNameSortClicks(nameSortClicks+1)
                                                    }}
                                                    className="field-btn"
                                                    style={{ color: 'var(--text-secondary)', fontWeight: "800"}}
                                                    >
                                                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640"><path d="M130.4 268.2C135.4 280.2 147 288 160 288L480 288C492.9 288 504.6 280.2 509.6 268.2C514.6 256.2 511.8 242.5 502.7 233.3L342.7 73.3C330.2 60.8 309.9 60.8 297.4 73.3L137.4 233.3C128.2 242.5 125.5 256.2 130.5 268.2zM130.4 371.7C125.4 383.7 128.2 397.4 137.3 406.6L297.3 566.6C309.8 579.1 330.1 579.1 342.6 566.6L502.6 406.6C511.8 397.4 514.5 383.7 509.5 371.7C504.5 359.7 492.9 352 480 352L160 352C147.1 352 135.4 359.8 130.4 371.8z"/></svg>
                                                        Name
                                                        </button>
                                                <InfoIcon message="Click on a name to toggle name formatting"
                                                    iconStyle={{ width: '14px', height: '14px', fontSize: '9px' }}
                                                    style={{
                                                        width: '220px',
                                                        left: '50%',
                                                        right: 'auto',
                                                        top: 'calc(100% + 10px)',
                                                        transform: 'translateX(-50%)',
                                                        backgroundColor: 'var(--settings-surface)',
                                                        color: 'var(--text-primary)',
                                                        border: '1px solid var(--settings-border)',
                                                        fontSize: '13px',
                                                        zIndex: 350,
                                                    }} />
                                            </div>
                                            <div>
                                                <button
                                                    onClick={() => {
                                                        setUserSort("email")
                                                        setEmailSortClicks(emailSortClicks+1)}}
                                                    className="field-btn"
                                                    style={{ color: 'var(--text-secondary)', fontWeight: "800"}}
                                                    >
                                                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640"><path d="M130.4 268.2C135.4 280.2 147 288 160 288L480 288C492.9 288 504.6 280.2 509.6 268.2C514.6 256.2 511.8 242.5 502.7 233.3L342.7 73.3C330.2 60.8 309.9 60.8 297.4 73.3L137.4 233.3C128.2 242.5 125.5 256.2 130.5 268.2zM130.4 371.7C125.4 383.7 128.2 397.4 137.3 406.6L297.3 566.6C309.8 579.1 330.1 579.1 342.6 566.6L502.6 406.6C511.8 397.4 514.5 383.7 509.5 371.7C504.5 359.7 492.9 352 480 352L160 352C147.1 352 135.4 359.8 130.4 371.8z"/></svg>
                                                        Email</button>
                                            </div>
                                            <div>
                                                <button
                                                    onClick={() => {
                                                        setUserSort("role")
                                                        setRoleSortClicks(roleSortClicks+1)
                                                    }}
                                                    className="field-btn"
                                                    style={{ color: 'var(--text-secondary)', fontWeight: "800"}}
                                                    >
                                                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640"><path d="M130.4 268.2C135.4 280.2 147 288 160 288L480 288C492.9 288 504.6 280.2 509.6 268.2C514.6 256.2 511.8 242.5 502.7 233.3L342.7 73.3C330.2 60.8 309.9 60.8 297.4 73.3L137.4 233.3C128.2 242.5 125.5 256.2 130.5 268.2zM130.4 371.7C125.4 383.7 128.2 397.4 137.3 406.6L297.3 566.6C309.8 579.1 330.1 579.1 342.6 566.6L502.6 406.6C511.8 397.4 514.5 383.7 509.5 371.7C504.5 359.7 492.9 352 480 352L160 352C147.1 352 135.4 359.8 130.4 371.8z"/></svg>
                                                        Role
                                                        </button>
                                            </div>
                                            <div className="user-name-heading">
                                                Actions
                                                <InfoIcon message={ <>
                                                    <div className="action-icon-info">
                                                        <svg style={{padding: "3px"}} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640"><path d="M320 96C239.2 96 174.5 132.8 127.4 176.6C80.6 220.1 49.3 272 34.4 307.7C31.1 315.6 31.1 324.4 34.4 332.3C49.3 368 80.6 420 127.4 463.4C174.5 507.1 239.2 544 320 544C400.8 544 465.5 507.2 512.6 463.4C559.4 419.9 590.7 368 605.6 332.3C608.9 324.4 608.9 315.6 605.6 307.7C590.7 272 559.4 220 512.6 176.6C465.5 132.9 400.8 96 320 96zM176 320C176 240.5 240.5 176 320 176C399.5 176 464 240.5 464 320C464 399.5 399.5 464 320 464C240.5 464 176 399.5 176 320zM320 256C320 291.3 291.3 320 256 320C244.5 320 233.7 317 224.3 311.6C223.3 322.5 224.2 333.7 227.2 344.8C240.9 396 293.6 426.4 344.8 412.7C396 399 426.4 346.3 412.7 295.1C400.5 249.4 357.2 220.3 311.6 224.3C316.9 233.6 320 244.4 320 256z"/></svg>
                                                        Click to view user's profile
                                                    </div>

                                                    <div className="action-icon-info" style={{marginTop: "5.5px"}}>
                                                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640"><path d="M285.7 368C384.2 368 464 447.8 464 546.3C464 562.7 450.7 576 434.3 576L77.7 576C61.3 576 48 562.7 48 546.3C48 447.8 127.8 368 226.3 368L285.7 368zM528 144C541.3 144 552 154.7 552 168L552 216L600 216C613.3 216 624 226.7 624 240C624 253.3 613.3 264 600 264L552 264L552 312C552 325.3 541.3 336 528 336C514.7 336 504 325.3 504 312L504 264L456 264C442.7 264 432 253.3 432 240C432 226.7 442.7 216 456 216L504 216L504 168C504 154.7 514.7 144 528 144zM256 312C189.7 312 136 258.3 136 192C136 125.7 189.7 72 256 72C322.3 72 376 125.7 376 192C376 258.3 322.3 312 256 312z"/></svg>
                                                        Click to add member as an admin
                                                    </div>

                                                    <div className="action-icon-info" style={{marginTop: "5.5px"}}>
                                                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640"><path d="M285.7 368C384.2 368 464 447.8 464 546.3C464 562.7 450.7 576 434.3 576L77.7 576C61.3 576 48 562.7 48 546.3C48 447.8 127.8 368 226.3 368L285.7 368zM256 312C189.7 312 136 258.3 136 192C136 125.7 189.7 72 256 72C322.3 72 376 125.7 376 192C376 258.3 322.3 312 256 312zM600 216C613.3 216 624 226.7 624 240C624 253.3 613.3 264 600 264L456 264C442.7 264 432 253.3 432 240C432 226.7 442.7 216 456 216L600 216z"/></svg>
                                                        Click to demote admin to a member
                                                    </div>

                                                    <div className="action-icon-info" style={{marginTop: "5.5px"}}>
                                                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640"><path d="M256.1 312C322.4 312 376.1 258.3 376.1 192C376.1 125.7 322.4 72 256.1 72C189.8 72 136.1 125.7 136.1 192C136.1 258.3 189.8 312 256.1 312zM226.4 368C127.9 368 48.1 447.8 48.1 546.3C48.1 562.7 61.4 576 77.8 576L274.3 576L285.2 521.5C289.5 499.8 300.2 479.9 315.8 464.3L383.1 397C355.1 378.7 321.7 368.1 285.7 368.1L226.3 368.1zM332.3 530.9L320.4 590.5C320.2 591.4 320.1 592.4 320.1 593.4C320.1 601.4 326.6 608 334.7 608C335.7 608 336.6 607.9 337.6 607.7L397.2 595.8C409.6 593.3 421 587.2 429.9 578.3L548.8 459.4L468.8 379.4L349.9 498.3C341 507.2 334.9 518.6 332.4 531zM600.1 407.9C622.2 385.8 622.2 350 600.1 327.9C578 305.8 542.2 305.8 520.1 327.9L491.3 356.7L571.3 436.7L600.1 407.9z"/></svg>
                                                        Click to edit a member
                                                    </div>

                                                    <div className="action-icon-info" style={{marginTop: "5.5px"}}>
                                                        <svg style={{padding: "0", marginLeft: "2px"}} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640"><path d="M73 39.1C63.6 29.7 48.4 29.7 39.1 39.1C29.8 48.5 29.7 63.7 39 73.1L567 601.1C576.4 610.5 591.6 610.5 600.9 601.1C610.2 591.7 610.3 576.5 600.9 567.2L343.5 309.7C398.5 298.8 440 250.2 440 192C440 125.7 386.3 72 320 72C261.8 72 213.2 113.5 202.3 168.5L73 39.1zM267.6 369.4C179.9 380.6 112 455.5 112 546.3C112 562.7 125.3 576 141.7 576L474.2 576L267.6 369.4z"/></svg>
                                                        <span style={{marginLeft: "4px"}}>Click to remove member's association with your shul</span>
                                                    </div>

                                                     <div className="action-icon-info" style={{marginTop: "5.5px"}}>
                                                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640"><path d="M344.1 56C344.1 42.7 333.4 32 320.1 32C306.8 32 296.1 42.7 296.1 56L296.1 134.1L273.1 111.1C263.7 101.7 248.5 101.7 239.2 111.1C229.9 120.5 229.8 135.7 239.2 145L296.2 202L296.2 278.5L230 240.3L209.1 162.5C205.7 149.7 192.5 142.1 179.7 145.5C166.9 148.9 159.2 162 162.7 174.8L171.1 206.3L103.5 167.3C92 160.6 77.3 164.5 70.7 176C64.1 187.5 68 202.2 79.5 208.8L147.1 247.8L115.6 256.2C102.8 259.6 95.2 272.8 98.6 285.6C102 298.4 115.2 306 128 302.6L205.8 281.7L272 319.9L205.8 358.1L128 337.2C115.2 333.8 102 341.4 98.6 354.2C95.2 367 102.8 380.2 115.6 383.6L147.1 392L79.5 431C68 437.8 64.1 452.5 70.7 464C77.3 475.5 92 479.4 103.5 472.8L171.1 433.8L162.7 465.3C159.3 478.1 166.9 491.3 179.7 494.7C192.5 498.1 205.7 490.5 209.1 477.7L230 399.9L296.2 361.7L296.2 438.2L239.2 495.2C229.8 504.6 229.8 519.8 239.2 529.1C248.6 538.4 263.8 538.5 273.1 529.1L296.1 506.1L296.1 584.2C296.1 597.5 306.8 608.2 320.1 608.2C333.4 608.2 344.1 597.5 344.1 584.2L344.1 506.1L367.1 529.1C376.5 538.5 391.7 538.5 401 529.1C410.3 519.7 410.4 504.5 401 495.2L344 438.2L344 361.7L410.2 399.9L431.1 477.7C434.5 490.5 447.7 498.1 460.5 494.7C473.3 491.3 480.9 478.1 477.5 465.3L469.1 433.8L536.7 472.8C548.2 479.4 562.9 475.5 569.5 464C576.1 452.5 572.2 437.8 560.7 431.2L493.1 392.2L524.6 383.8C537.4 380.4 545 367.2 541.6 354.4C538.2 341.6 525 334 512.2 337.4L434.4 358.3L368.2 320.1L434.4 281.9L512.2 302.8C525 306.2 538.2 298.6 541.6 285.8C545 273 537.4 259.8 524.6 256.4L493.1 248L560.7 209C572.2 202.4 576.1 187.7 569.5 176.2C562.9 164.7 548.2 160.8 536.7 167.4L469.1 206.4L477.5 174.9C480.9 162.1 473.3 148.9 460.5 145.5C447.7 142.1 434.5 149.7 431.1 162.5L410.2 240.3L344 278.5L344 202L401 145C410.4 135.6 410.4 120.4 401 111.1C391.6 101.8 376.4 101.7 367.1 111.1L344.1 134.1L344.1 56z"/></svg>
                                                        <span>Click to freeze a user's account</span>
                                                    </div>

                                                    <div className="divider" style={{width: "100%"}}></div>
                                                    An action may be hidden if it cannot be applied to a user's role.
                                                </>}
                                                    iconStyle={{ width: '14px', height: '14px', fontSize: '9px' }}
                                                    style={{
                                                        width: '265px',
                                                        left: '50%',
                                                        right: 'auto',
                                                        top: 'calc(100% + 10px)',
                                                        transform: 'translateX(-50%)',
                                                        backgroundColor: 'var(--settings-surface)',
                                                        color: 'var(--text-primary)',
                                                        border: '1px solid var(--settings-border)',
                                                        fontSize: '13px',
                                                        zIndex: 350,
                                                    }} />
                                                </div>
                                        </div>
                                        <div className="divider" style={{ width: "100%", borderBottom: "0.5px solid var(--border-default)"}}></div>
                                        {renderUserCard(u)}
                                    </> : <> {renderUserCard(u)} </>;
                                })}
                                    
                            </div>
                            <div className="settings-form-footer">
                                <ChangeLog changes={permissionChangeLog} />
                                <div className="settings-footer-actions">
                                    <span>Changes take effect after publishing.</span>
                                    <div className="settings-footer-buttons">
                                        <button className="settings-reset-btn" type="button" disabled={busy || permissionChanges.length === 0}
                                            onClick={() => { setPermissionDrafts({}); setFreezeDrafts({}); setProfileDrafts({}); setUserPictureDrafts({}); showFeedback('permissions', 'info', 'Unsaved user changes reset.'); }}>Reset changes</button>
                                        <button className="submit-btn" type="button" disabled={busy || permissionChanges.length === 0}
                                            onClick={() => { void publishPermissions(); }}>{saving && activeForm === 'permissions' ? 'Publishing…' : 'Publish Changes'}</button>
                                    </div>
                                    <SubmissionMessage message={messages.permissions} onDismiss={() => clearFeedback('permissions')} />
                                </div>
                            </div>
                        </div>
                    </section>
                    </div>
                    <div className="shul-admin-view" hidden={view !== 'settings'}>
                    <ShulPrivacy key={shul.id} shul={shul} onSaved={onSaved}>{view === 'settings' && joinRequests}</ShulPrivacy>
                    <NotificationSettings shulId={shul.id} />
                    </div>
                    <div className="shul-admin-view" hidden={view !== 'management'}>
                    <ShulEventsEditor linkAnalytics={linkAnalytics} shulId={shul.id} events={events} loading={eventsLoading} error={eventsError}
                        onChanged={onEventsChanged} onRetry={onEventsRetry} />
                    <ShulDonationsEditor key={shul.id} shul={shul} onSaved={onSaved} />
                    </div>
                    <div className="shul-admin-view" hidden={view !== 'settings'}>
                        <DisbandShul key={shul.id} shul={shul} disabled={busy} />
                    </div>
                </div>
            </main>
            <BackToTopButton focusTarget={page} />
        </div>
    );
}
