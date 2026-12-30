import { AuthPage } from "./Pages/auth.tsx"
import HomePage from './Pages/home.tsx';
import { NoShul } from './Pages/noShul.tsx';
import Navbar from "./Components/navbar.tsx"
import Aside from "./Components/aside.tsx"
import Footer from "./Components/footer.tsx"
import SchedulePage from "./Pages/schedule.tsx"
import LaunchPage from "./Pages/launch.tsx"
import ShulSelectorPage from './Pages/shuls.tsx';
import PrivateShulPage from './Pages/privateShul.tsx';
import BrowseShulsPage from './Pages/browseShuls.tsx';
import GuestReadingsPage from './Pages/guestReadings.tsx';
import GuestPreferencesPage from './Pages/guestPreferences.tsx';
import { useGuestMemory } from './useGuestMemory.ts';
import { cacheMemberReadings, forgetShul, readingKey, rememberShul, updateGuestMemory } from './guestMemory.ts';
import { useShulEvents } from './shulEvents.ts';
import AliyahRegistration from "./Pages/aliyahRegistration.tsx"
import type { ParshaObj } from "./Components/parsha.tsx"
import { useEffect, useRef, useState } from "react"
import MyShul from "./Pages/myShul.js"
import ShulSettings from "./Pages/shulSettings.js"
import { UserSettings } from "./Pages/userSettings.tsx"
import { UserView } from "./Pages/userView.tsx"
import { UserReadings } from './Pages/userReadings.tsx';
import Messages from './Pages/messages.tsx';
import { LoadingSkeleton } from "./Components/loadingSkeleton.tsx"
import { getCurrentUser, getJson } from "./api.js"
import type { Shul, User } from "./api.js"
import { installSessionHistoryGuard } from './sessionHistory.ts';
import { useStarredReadings } from './starredReadings.ts';
import type { StarTarget } from './starredReadings.ts';
import { subscribeToSync, useBackgroundSync, withPendingPortions } from './localFirst.ts';

function App() {
    useEffect(() => installSessionHistoryGuard(window, document.body), []);
    const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
        try {
            const saved = window.localStorage.getItem('gabbai-sidebar-collapsed');
            if (saved !== null) return saved === 'true';
        } catch { /* Navigation still works when browser storage is unavailable. */ }
        return window.matchMedia('(max-width: 715px)').matches;
    });
    useEffect(() => {
        try { window.localStorage.setItem('gabbai-sidebar-collapsed', String(sidebarCollapsed)); }
        catch { /* Keep the preference for this page even without browser storage. */ }
    }, [sidebarCollapsed]);
    const [schedule, setSchedule] = useState<ParshaObj[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [scheduleLoading, setScheduleLoading] = useState(true);
    const [scheduleError, setScheduleError] = useState<string | null>(null);
    const [shul, setShul] = useState<Shul | null>(null);
    const [user, setUser] = useState<User | null>(null);
    const [shulSelectionVersion, setShulSelectionVersion] = useState(0);
    const contextVersion = useRef(0);
    function changeShul(nextUser: User) {
        contextVersion.current += 1;
        window.history.pushState(null, '', '/');
        setUser(nextUser);
        setShul(null);
        setSchedule([]);
        setLoading(true);
        setScheduleLoading(true);
        setError(null);
        setScheduleError(null);
        setShulSelectionVersion(contextVersion.current);
        window.scrollTo({ top: 0, behavior: 'instant' });
    }
    const withoutShul = Boolean(user && !user.shulId);
    const [privateShul, setPrivateShul] = useState(false);
    const readingStars = useStarredReadings(user?.id, user?.shulId ?? undefined);
    const sync = useBackgroundSync(user?.id);
    const syncUserId = user?.id;
    useEffect(() => syncUserId ? subscribeToSync(event => {
        if (event.userId !== syncUserId || event.outcome !== 'rejected' || event.change?.kind !== 'significant-portions') return;
        // The database refused this change, so show what it still has.
        getCurrentUser(new AbortController().signal)
            .then(current => setUser(previous => previous && current?.id === previous.id
                ? { ...previous, settings: { ...previous.settings, significantPortions: current.settings.significantPortions } } : previous))
            .catch(() => { /* The next page load shows the saved copy. */ });
    }) : undefined, [syncUserId]);
    const guestMemory = useGuestMemory();
    // Until the account loads, a missing user may still turn out to be signed in.
    const accountPending = loading && !user;
    const [guestStarError, setGuestStarError] = useState('');
    const isRegistrationPage = window.location.pathname.replace(/\/$/, "") === "/registration";
    const isShulPage = window.location.pathname.replace(/\/$/, "") === "/shul";
    const isShulSettingsPage = ['/shulManagement', '/shulSettings'].includes(window.location.pathname.replace(/\/$/, ''));
    const isUserSettingsPage = window.location.pathname.replace(/\/$/, "") === "/userSettings";
    const isUserViewPage = window.location.pathname.replace(/\/$/, "") === "/userView";
    const isUserReadingsPage = window.location.pathname.replace(/\/$/, '') === '/userReadings';
    const isMessagesPage = window.location.pathname.replace(/\/$/, '') === '/messages';
    const authPath = window.location.pathname.replace(/\/$/, '');
    const isAuthPage = authPath === '/signin' || authPath === '/signup';
    const isHomePage = authPath === '/home';
    const isDefaultPage = authPath === '' || authPath === '/index.html';
    const isLaunchPage = isDefaultPage;
    const isSchedulePage = authPath === '/schedule';
    const isShulSelectorPage = authPath === '/shuls';
    const isBrowsePage = authPath === '/browse';
    const isGuestReadingsPage = authPath === '/guest-readings';
    const isGuestPreferencesPage = authPath === '/guest-preferences';
    const isGuestPage = isGuestReadingsPage || isGuestPreferencesPage;
    const needsSchedule = isLaunchPage || isSchedulePage;
    const shulEvents = useShulEvents((isLaunchPage || isShulPage || isShulSettingsPage) && !shul?.viewerAccess ? shul?.id : undefined);
    useEffect(() => {
        if (isDefaultPage && (window.location.hash.startsWith('#reading-') || window.location.hash === '#full-schedule'))
            window.location.replace(`/schedule${window.location.search}${window.location.hash}`);
    }, [isDefaultPage]);
    // Account holders have their own preferences page with the same sections.
    useEffect(() => {
        if (isGuestPreferencesPage && user) window.location.replace(`/userSettings${window.location.hash}`);
    }, [isGuestPreferencesPage, user]);
    const viewedUserId = new URLSearchParams(window.location.search).get('user') || '';

    useEffect(() => {
        const controller = new AbortController();
        async function load() {
            setPrivateShul(false);
            try {
                const currentUser = await getCurrentUser(controller.signal);
                if (controller.signal.aborted) return;
                setUser(currentUser && withPendingPortions(currentUser));
                if (isHomePage || isAuthPage || isShulSelectorPage || isBrowsePage || isGuestPage) return;
                const requestedShul = needsSchedule || isShulPage || isRegistrationPage
                    ? new URLSearchParams(window.location.search).get('shul') : null;
                const selected = requestedShul || currentUser?.shulId;
                if (!selected) {
                    if (isRegistrationPage && !currentUser) throw new Error('Open a reading registration link to choose a shul and aliyah.');
                    return;
                }
                const profile = await getJson<Shul>(`/api/shuls/${encodeURIComponent(selected)}`, controller.signal).catch(failure => {
                    // A shul that no longer exists, or is closed to this person, should not stay in this browser's shortcuts.
                    if (!controller.signal.aborted && (failure?.status === 404 || failure?.privateShul)) forgetShul(selected, undefined, currentUser?.id);
                    if (!controller.signal.aborted && failure?.privateShul) setPrivateShul(true);
                    throw failure;
                });
                if (controller.signal.aborted) return;
                setUser(currentUser && withPendingPortions(currentUser));
                setShul(profile);
                rememberShul({ id: profile.id, name: profile.name }, undefined, currentUser?.id);
                if (currentUser?.shulId === profile.id) cacheMemberReadings(currentUser.id, 'profile', currentUser.assignedReadings.map(reading => ({
                    ...reading, shulId: profile.id, shulName: profile.name,
                    readerName: [currentUser.title, currentUser.firstName, currentUser.lastName].filter(Boolean).join(' '), savedAt: new Date().toISOString(),
                })), profile.id);
            } catch (failure) {
                if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'Unable to load your shul.');
            } finally {
                if (!controller.signal.aborted) setLoading(false);
            }
        }
        void load();
        return () => controller.abort();
    }, [isHomePage, isAuthPage, isRegistrationPage, needsSchedule, isShulPage, isShulSelectorPage, isBrowsePage, isGuestPage, shulSelectionVersion]);

    const shulId = shul?.id;
    const viewingOwnShul = Boolean(shulId && user?.shulId === shulId);
    const scheduleSettings = shul?.settings;
    const scheduleCalendar = shul?.scheduleCalendar;
    useEffect(() => {
        if (!shulId || !scheduleSettings || (!needsSchedule && !isRegistrationPage && !isShulSettingsPage)
            || (withoutShul && (isRegistrationPage || isShulSettingsPage))) return;
        const controller = new AbortController();
        const path = `/api/schedule?${new URLSearchParams({ shul: shulId, ...(isShulSettingsPage ? { preview: 'true' } : {}) })}`;
        async function loadSchedule() {
            setScheduleLoading(true);
            setScheduleError(null);
            try {
                const readings = await getJson<ParshaObj[]>(
                    path,
                    controller.signal,
                );
                if (!controller.signal.aborted) setSchedule(readings);
            } catch (failure) {
                if (!controller.signal.aborted) {
                    setScheduleError(failure instanceof Error ? failure.message : 'Unable to load your schedule.');
                }
            } finally {
                if (!controller.signal.aborted) setScheduleLoading(false);
            }
        }
        void loadSchedule();
        return () => controller.abort();
    }, [shulId, scheduleSettings, scheduleCalendar, needsSchedule, isRegistrationPage, isShulSettingsPage, withoutShul]);

    function handleReadingCancelled(dateString: string, desc: string, aliyah: number): void {
        if (contextVersion.current !== shulSelectionVersion) return;
        const keepReading = (reading: { dateString: string; desc: string; aliyah: number }) =>
            reading.dateString !== dateString || reading.desc !== desc || reading.aliyah !== aliyah;
        setSchedule(previous => previous.map(reading => ({
            ...reading,
            readers: reading.readers.map((reader, index) => {
                if (reading.dateString === dateString && reading.desc === desc && index === aliyah - 1) return null;
                return reader && reader.id === user?.id
                    ? { ...reader, assignedReadings: reader.assignedReadings.filter(keepReading) } : reader;
            }),
        })));
        setUser(previous => previous ? { ...previous, assignedReadings: previous.assignedReadings.filter(keepReading) } : previous);
        if (user) updateGuestMemory(memory => ({ ...memory, readings: memory.readings.filter(reading => reading.shulId !== shulId || keepReading(reading)) }), undefined, user.id);
    }

    function starSnapshot(target: StarTarget) {
        const reading = schedule.find(item => item.dateString === target.dateString && item.desc === target.desc);
        return { ...target, shulId: target.shulId ?? shul?.id ?? '', shulName: shul?.name ?? '', gregDate: reading?.gregDate,
            hDate: reading?.hDate, psukim: reading?.psukim[target.aliyah - 1], verseCount: reading?.verseCounts[target.aliyah - 1] };
    }

    if (isHomePage) return <HomePage user={user} loading={loading} />;
    // Visitors start on the home page. Members, and links to a particular shul, open the Launchpad.
    if (isDefaultPage && !loading && !error && !user && !new URLSearchParams(window.location.search).get('shul')) return <HomePage user={null} loading={false} />;
    if (isAuthPage) return <AuthPage key={authPath} mode={authPath === '/signup' ? 'signup' : 'signin'} />;
    if (!loading && !error && !user && !isRegistrationPage && !isBrowsePage && !isGuestPage
        && (!shul || isUserSettingsPage || isShulSettingsPage || isUserViewPage || isUserReadingsPage || isMessagesPage)) return <AuthPage mode="signin" />;

    const showShulSetup = withoutShul && !isUserSettingsPage && !isMessagesPage && !isShulSelectorPage && !isBrowsePage && !isGuestPage
        && (!isUserReadingsPage || Boolean(viewedUserId && viewedUserId !== user?.id))
        && (isShulSettingsPage || isUserViewPage || isRegistrationPage || isUserReadingsPage || !shul);

    // Pages with the fullscreen gradient background stand alone, without the sidebar.
    const isFullscreenPage = isShulSelectorPage || isBrowsePage || (!loading && privateShul);

    return (
        <div className={`app-shell${isFullscreenPage ? ' app-shell-no-sidebar' : ''}`} data-sidebar-collapsed={sidebarCollapsed}>
            <div className="app-layout" key={shulSelectionVersion}>
              <Navbar user={user} loading={loading} selectedShulId={shulId ?? (!user && !loading ? guestMemory.shuls[0]?.id : undefined)}></Navbar>
              {!isFullscreenPage && <Aside user={user} pending={accountPending} selectedShulId={shulId ?? (!user && !loading ? guestMemory.shuls[0]?.id : undefined)} collapsed={sidebarCollapsed} onToggle={() => setSidebarCollapsed(value => !value)} />}
            <div className={`content-window${withoutShul || isShulSettingsPage || isUserSettingsPage || isUserViewPage || isUserReadingsPage || isGuestPage || isMessagesPage || isRegistrationPage || isShulPage || isShulSelectorPage ? ' content-window-with-sidebar' : ''}${needsSchedule ? ' content-window-schedule' : ''}`}>
              {user?.frozen && <p className="page-message" role="status">Your account is frozen. You can view the app, but registrations and account changes are disabled. Contact your shul administrator.</p>}
              {sync.error ? <p className="membership-notice" role="alert">A recent change couldn’t be saved, so it was undone. {sync.error} <button type="button" className="sync-dismiss" onClick={sync.dismiss}>Dismiss</button></p>
                  : sync.waiting && <p className="membership-notice" role="status">Your latest changes are saved on this browser and will finish syncing when Gabbai can be reached.</p>}
              {!loading && withoutShul && !privateShul && !showShulSetup && !isMessagesPage && !isShulSelectorPage && !isBrowsePage && !isGuestPage && <p className="membership-notice" role="status">Your account isn’t connected to a shul. Personal account features are available. <a href="/schedule">Join or Start a Shul</a></p>}
              {!loading && privateShul ? <PrivateShulPage signedIn={Boolean(user)} /> : !loading && showShulSetup && user ? <NoShul user={user} /> : isMessagesPage ? (user ? <Messages key={user.id} user={user} /> : loading ? <LoadingSkeleton page variant="messages" /> : error ? <p className="page-message" role="alert">{error}</p> : null) : isRegistrationPage ? (
                <AliyahRegistration key={`${user?.id ?? 'guest'}:${shulId ?? ''}`} shulId={shulId} shulCode={shul?.code} shulName={shul?.name} shulPictureUrl={shul?.pictureUrl} shulAddress={shul?.address} torahServiceDay={shul?.torahServiceDay} torahServiceTime={shul?.torahServiceTime} donationUrl={shul?.donationUrl} donationSettings={shul ?? undefined} schedule={schedule} loading={loading || (!error && scheduleLoading)} error={error || scheduleError || (shul?.viewerAccess === 'view' ? 'This shul only takes registrations from its members.' : null)} user={user} />
              ) : loading ? <LoadingSkeleton page variant={isBrowsePage ? 'browse' : isShulSelectorPage ? 'shuls' : isUserReadingsPage || isGuestReadingsPage ? 'user-readings' : isUserSettingsPage || isGuestPreferencesPage ? 'user-settings' : isShulSettingsPage ? (authPath === '/shulSettings' ? 'settings' : 'shul-management') : isUserViewPage ? 'profile' : isShulPage ? 'shul' : isLaunchPage ? 'launch' : 'schedule'} />
              : isGuestReadingsPage ? <GuestReadingsPage key={user?.id ?? "guest"} userId={user?.id} />
              : isGuestPreferencesPage ? (user ? null : <GuestPreferencesPage />)
              : isBrowsePage ? <BrowseShulsPage key={user?.id ?? "guest"} userId={user?.id} />
              : isShulSelectorPage && user ? <ShulSelectorPage user={user} onSelected={changeShul} />
              : isUserReadingsPage && user ? <UserReadings key={viewedUserId || user.id} user={user}
                  userId={viewedUserId || user.id} onReadingCancelled={handleReadingCancelled} {...readingStars} />
              : isUserViewPage ? (
                user && ['member', 'admin'].includes(user.role)
                    ? <UserView key={viewedUserId} userId={viewedUserId} />
                    : <p className="page-message" role="alert">Only signed-in members and administrators can view user profiles.</p>
              )
              : isUserSettingsPage ? (
                user ? <>
                    {!user.shulId && new URLSearchParams(window.location.search).get('disbanded') === '1' && <p className="page-message" role="status">Your shul has been disbanded. Your account and preferences are still available. <a href="/signup?shul=new&account=existing">Start a new shul</a></p>}
                    <UserSettings key={user.id} user={user} shul={shul} onSaved={updated => { if (contextVersion.current === shulSelectionVersion) setUser(withPendingPortions(updated)); }}
                        onReadingCancelled={handleReadingCancelled} />
                </> : <p className="page-message" role="alert">Sign in to view your preferences.</p>
              )
              : error ? <div className="page-message" role="alert">{error} <a href="/schedule">Back to schedule</a></div>
              : !shul ? <p className="page-message">Your account is not associated with a shul. Contact your shul administrator.</p>
              : isShulSettingsPage ? (
                user?.role === 'admin' ? <ShulSettings shul={shul} currentUserId={user.id} schedule={schedule} scheduleLoading={scheduleLoading} scheduleError={scheduleError} onSaved={updated => { if (contextVersion.current === shulSelectionVersion) setShul(previous => ({ ...updated, scheduleCalendar: updated.scheduleCalendar ?? previous?.scheduleCalendar })); }}
                    events={shulEvents.events} eventsLoading={shulEvents.loading} eventsError={shulEvents.error}
                    onEventsChanged={updated => { if (contextVersion.current === shulSelectionVersion) shulEvents.setEvents(updated); }} onEventsRetry={shulEvents.retry}
                    onReadingUpdated={(updated) => { if (contextVersion.current === shulSelectionVersion) setSchedule((previous) => previous.map((reading) =>
                        reading.dateString === updated.dateString && reading.desc === updated.desc ? updated : reading)); }} />
                : <p className="page-message" role="alert">Only shul administrators can access these settings.</p>
              ) : isShulPage ? <MyShul shul={shul} user={user} onConnected={changeShul} events={shulEvents.events} eventsLoading={shulEvents.loading} eventsError={shulEvents.error} /> : isLaunchPage ? <LaunchPage
                  shulName={shul.name} shulPictureUrl={shul.pictureUrl}
                  signedIn={Boolean(user)}
                  firstName={user?.firstName} shulId={shulId} donationUrl={shul.donationUrl} donationSettings={shul} readings={schedule}
                  significantParshiyot={user?.settings.significantPortions}
                  events={shulEvents.events} eventsLoading={shulEvents.loading} eventsError={shulEvents.error}
                  loading={scheduleLoading} error={scheduleError}
                  currentUserId={viewingOwnShul ? user?.id : undefined} />
              : isSchedulePage ? <SchedulePage shulId={shulId} shulName={shul.name} readings={schedule}
                  shulPictureUrl={shul.pictureUrl} shulSettings={shul.settings}
                  loading={scheduleLoading} error={scheduleError}
                  currentUserId={viewingOwnShul ? user?.id : undefined} viewOnly={shul.viewerAccess === 'view'} onReadingCancelled={handleReadingCancelled}
                  {...(!user ? { starredReadings: guestMemory.stars, starError: guestStarError,
                    onReadingStarred: async (target, starred) => {
                        const snapshot = starSnapshot(target);
                        if (!updateGuestMemory(memory => ({ ...memory, stars: [...memory.stars.filter(item => readingKey(item) !== readingKey(snapshot)), ...(starred ? [snapshot] : [])].slice(-200) }))) {
                            setGuestStarError('This browser could not save your star.');
                            throw new Error('This browser could not save your star.');
                        }
                        setGuestStarError('');
                    } } : viewingOwnShul ? { ...readingStars,
                    onReadingStarred: (target, starred) => readingStars.onReadingStarred!(starSnapshot(target), starred) } : {})} />
              : <main className="page-message"><h1>Page not found</h1><a href="/">Go to Launchpad</a></main>}
            </div>
        </div>
          <Footer></Footer>
        </div>
    );
}

export default App;
