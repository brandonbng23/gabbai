type SkeletonVariant = 'browse' | 'shuls' | 'launch' | 'quick-start' | 'highlights' | 'events' | 'schedule' | 'profile' | 'settings' | 'shul-management' | 'user-settings' | 'user-readings' | 'reading-cards' | 'shul' | 'registration' | 'users' | 'readings' | 'messages' | 'message-view' | 'message-thread' | 'message-recipients' | 'security' | 'notifications' | 'shul-search';

function Block({ width = '100%', className = '' }: { width?: string; className?: string }) {
    return <span className={`skeleton-block ${className}`} style={{ width }} />;
}

/** Stands in for the sidebar links until we know whether someone is signed in. */
export function SidebarSkeleton({ count }: { count: number }) {
    return <>{Array.from({ length: count }, (_, index) => <div className="sidebar-item mx-2" key={index} aria-hidden="true">
        <div className="sidebar-link sidebar-link-skeleton">
            <Block width="31px" className="sidebar-icon" />
            <span className="sidebar-text"><Block width={index % 2 ? '60%' : '80%'} /></span>
        </div>
    </div>)}</>;
}

export function AccountSkeleton() {
    return <span className="navbar-account-skeleton" role="status" aria-label="Loading your account"><Block width="32px" /></span>;
}

function Details({ count = 6, editable = false, className = '' }: { count?: number; editable?: boolean; className?: string }) {
    return <div className={`skeleton-details${count === 1 ? ' skeleton-details-single' : ''} ${className}`}>
        {Array.from({ length: count }, (_, index) => <div className="skeleton-field" key={index}>
            <Block width="35%" className="skeleton-label" /><Block width={editable ? '100%' : index % 2 ? '70%' : '85%'} className={editable ? 'skeleton-input' : ''} />
        </div>)}
    </div>;
}

function Profile({ personal = false }: { personal?: boolean }) {
    return <div className="summary-card skeleton-profile">
        <div className="summary-card-heading">
            <Block className="skeleton-avatar" width="80px" />
            <div className="skeleton-profile-name"><Block width="35%" className="skeleton-label" /><Block width="70%" className="skeleton-title" /></div>
        </div>
        <Details count={personal ? 6 : 4} />
    </div>;
}

function ReadingCardPlaceholder({ showTags = true }: { showTags?: boolean }) {
    return <div className="reading-card">
        <div className="reading-card-header">
            <div className="reading-card-title"><Block width="150px" className="skeleton-title" /><Block width="70px" className="skeleton-label" /></div>
            <div className="assigned-reader-profile"><Block width="32px" className="skeleton-avatar-small" /></div>
        </div>
        <div className="reading-card-body">
            <div className="reading-card-dates skeleton-card-content"><Block width="140px" /><Block width="110px" className="skeleton-label" /></div>
            <Block width="190px" />
        </div>
        {showTags && <div className="reading-card-footer">
            <div className="reading-card-tags"><Block width="85px" className="skeleton-pill" /></div>
            <div className="reading-card-actions" />
        </div>}
    </div>;
}

function ReadingStats() {
    return <div className="summary-card user-stats">
        <div className="summary-card-heading">
            <div className="skeleton-stats-heading">
                <Block width="64px" className="skeleton-label" />
                <Block width="240px" className="skeleton-title" />
            </div>
            <Block width="130px" className="skeleton-label" />
        </div>
        <div className="user-reading-stats">
            {Array.from({ length: 4 }, (_, index) => <div className="stat-group" key={index}>
                <Block className="skeleton-stat-number" />
                <div className="skeleton-stat-label">
                    <Block width="75px" /><Block width="60px" />
                </div>
            </div>)}
        </div>
        <div className="activity-readings">
            <h3><Block width="140px" /></h3>
            <div className="reading-list">
                {Array.from({ length: 3 }, (_, index) => <ReadingCardPlaceholder key={index} showTags={false} />)}
            </div>
        </div>
    </div>;
}

function UpcomingReadings() {
    return <div className="quick-start-preview-grid">
        {Array.from({ length: 3 }, (_, index) => <div className="quick-start-preview" key={index}>
            <Block width="100px" className="skeleton-label" />
            <Block width={index % 2 ? '65%' : '80%'} className="skeleton-title" />
            <Block width="120px" className="skeleton-reading-tag" />
            <Block width="90%" className="skeleton-label" />
        </div>)}
    </div>;
}

function Highlights() {
    return <div className="schedule-highlights skeleton-highlights">
        <Block width="120px" className="skeleton-title" />
        <div className="highlight-row"><ul className="highlight-track">{Array.from({ length: 5 }, (_, index) => <li key={index}><div className="highlight-parsha-card skeleton-card-content">
            <Block width="40%" className="skeleton-label" /><Block width="75%" className="skeleton-title" />
            <Block width="95%" /><Block width="120px" className="skeleton-pill" /><Block width="85%" />
        </div></li>)}</ul></div>
    </div>;
}

function Events() {
    return <div className="my-shul-events-grid">{Array.from({ length: 2 }, (_, index) => <div className="shul-event-card skeleton-card-content" key={index}>
        <Block width="70px" className="skeleton-label" /><Block width="65%" className="skeleton-title" />
        <Block width="70%" /><Block width="55%" /><Block width="90%" /><Block width="100px" />
    </div>)}</div>;
}

function FormPanel({ fields = 6 }: { fields?: number }) {
    return <div className="content-panel skeleton-form"><Block width="220px" className="skeleton-title" />
        <Block width="70%" className="skeleton-label" /><Details count={fields} editable /><FormFooter />
    </div>;
}

function FormFooter() {
    return <div className="settings-form-footer skeleton-form-footer">
        <Block className="skeleton-change-log" />
        <div className="skeleton-panel-heading"><Block width="220px" className="skeleton-label" /><div className="skeleton-actions"><Block width="110px" className="skeleton-input" /><Block width="140px" className="skeleton-input" /></div></div>
    </div>;
}

function Users() {
    return <div className="skeleton-users">
        <div className="list-heading">{['65%', '65%', '60%', '70%'].map((width, index) => <div key={index}><Block width={width} className="skeleton-label" /></div>)}</div>
        {Array.from({ length: 4 }, (_, index) => <div className="user-card" key={index}>
            <div className="skeleton-user-identity"><Block width="32px" className="skeleton-avatar-small" /><Block width={index % 2 ? '55%' : '70%'} /></div>
            <div><Block width="85%" /></div>
            <div><Block width="60%" className="skeleton-pill" /></div>
            <div className="skeleton-user-actions">{Array.from({ length: 5 }, (_, action) => <Block width="20px" key={action} />)}</div>
        </div>)}
    </div>;
}

function UsersPanel() {
    return <div className="content-panel">
        <div className="settings-section-header"><div className="skeleton-card-content"><Block width="220px" className="skeleton-title" /><Block width="90%" className="skeleton-label" /></div></div>
        <div className="member-creator">
            <div className="member-creator-heading">
                <div className="skeleton-card-content skeleton-member-description"><Block width="240px" className="skeleton-title" /><Block width="90%" className="skeleton-label" /></div>
                <Block width="110px" className="skeleton-input" />
            </div>
        </div>
        <div className="settings-users">
            <div className="user-search skeleton-field"><Block width="160px" className="skeleton-label" /><Block className="skeleton-input" /></div>
            <Users /><FormFooter />
        </div>
    </div>;
}

function Security() {
    return <div className="skeleton-form"><Details count={3} editable className="account-password-fields" />
        <div className="account-password-footer"><Block width="180px" className="skeleton-label" /><Block width="150px" className="skeleton-input" /></div>
    </div>;
}

function Notifications() {
    return <div className="skeleton-form">
        <div className="notification-section skeleton-card-content"><Block width="180px" /><Block width="85%" className="skeleton-label" />
            <Details count={4} editable className="notification-report-fields" />
            {Array.from({ length: 2 }, (_, index) => <div className="notification-admin-row" key={index}><Block width="150px" /><Block width="38px" className="skeleton-toggle" /></div>)}
        </div>
        <div className="notification-section skeleton-card-content"><Block width="200px" /><Block width="80%" className="skeleton-label" /><Details count={1} editable /></div>
        <div className="notification-delivery-note skeleton-card-content"><Block width="160px" /><Block /><Block width="85%" /></div>
        <FormFooter />
    </div>;
}

function Preferences() {
    return <><ReadingStats />
        <div className="content-panel skeleton-form"><Block width="220px" className="skeleton-title" /><Block width="65%" className="skeleton-label" />
            <div className="skeleton-profile-summary"><Block width="80px" className="skeleton-avatar" /><Block width="140px" className="skeleton-input" /></div>
            <div className="user-settings-fields">{Array.from({ length: 6 }, (_, index) => <div className={`user-settings-field${index < 3 ? '' : ' user-settings-field-full'}`} key={index}><Details count={1} editable /></div>)}</div><FormFooter />
        </div>
        <div className="content-panel skeleton-form"><Block width="240px" className="skeleton-title" /><Block width="85%" className="skeleton-label" />
            <div className="skeleton-actions"><Block width="120px" className="skeleton-input" /><Block width="120px" className="skeleton-input" /></div>
            <Details count={2} editable /><FormFooter />
        </div>
        <div className="content-panel skeleton-form"><Block width="200px" className="skeleton-title" /><Block width="75%" className="skeleton-label" /><Security /></div>
    </>;
}

function DonationBanner() {
    return <div className="skeleton-donation-banner"><div className="skeleton-card-content">
        <Block width="180px" /><Block width="95%" /><Block width="80%" />
    </div><Block width="130px" className="skeleton-input" /></div>;
}

function AnalyticsPlaceholder() {
    return <div className="content-panel shul-analytics skeleton-analytics">
        <div className="settings-section-header"><div className="skeleton-card-content"><Block width="140px" className="skeleton-title" /><Block width="280px" className="skeleton-label" /></div><Block width="140px" className="skeleton-input" /></div>
        <Block width="190px" className="skeleton-label skeleton-analytics-period" />
        <div className="analytics-metrics">{Array.from({ length: 4 }, (_, index) => <div className="skeleton-card-content" key={index}>
            <Block width="75%" className="skeleton-label" /><Block width="60px" className="skeleton-title" /><Block width="90%" className="skeleton-label" />
        </div>)}</div>
        <div className="analytics-dashboard">
            <div className="analytics-main-column">
                <div className="analytics-open-readings skeleton-card-content"><Block width="140px" />{Array.from({ length: 3 }, (_, index) => <Block width={index % 2 ? '75%' : '90%'} key={index} />)}</div>
                    <div className="analytics-congregation skeleton-card-content"><Block width="110px" /><div className="analytics-roster">{Array.from({ length: 4 }, (_, index) => <div className="skeleton-card-content" key={index}><Block className="skeleton-label" /><Block width="24px" /></div>)}</div></div>
            </div>
            <div className="analytics-side-column">
                <div className="analytics-month-comparison skeleton-card-content"><Block width="170px" />
                    <div className="analytics-month-selectors"><Block className="skeleton-input" /><Block className="skeleton-input" /></div>
                    {Array.from({ length: 7 }, (_, index) => <div className="skeleton-comparison-row" key={index}>{Array.from({ length: 4 }, (_, cell) => <Block key={cell} />)}</div>)}
                </div>
            </div>
        </div>
        <div className="analytics-reader-panel skeleton-card-content"><Block width="140px" />
            <div className="analytics-reader-table-wrap"><table className="analytics-reader-table">
                <colgroup><col className="analytics-reader-identity-column" /><col className="analytics-reader-reading-column" /><col className="analytics-reader-date-column" /><col className="analytics-reader-aliyot-column" /><col className="analytics-reader-verses-column" /></colgroup>
                <thead><tr>{Array.from({ length: 5 }, (_, index) => <th key={index}><Block width="70%" className="skeleton-label" /></th>)}</tr></thead>
                <tbody>{Array.from({ length: 4 }, (_, index) => <tr key={index}>
                    <th><Block width="85%" /></th><td><Block width="75%" /></td>
                    <td><div className="skeleton-card-content"><Block width="85%" /><Block width="70%" className="skeleton-label" /></div></td>
                    <td><Block width="80%" /></td><td><Block width="24px" /></td>
                </tr>)}</tbody>
            </table></div>
        </div>
                    <div className="analytics-link-activity skeleton-card-content"><Block width="120px" />{Array.from({ length: 3 }, (_, index) => <div className="skeleton-list-row" key={index}><Block width="55%" className="skeleton-label" /><Block width="24px" /></div>)}</div>
    </div>;

}

function Administration({ management }: { management: boolean }) {
    return <div className="account-page-content">
        <div className="account-page-sections shul-admin-summary"><Profile /></div>
        <div className="skeleton-admin-switch"><Block className="skeleton-input" /><Block className="skeleton-input" /></div>
        <div className="skeleton-page-heading account-page-header">
            <div className="skeleton-card-content"><Block width="240px" className="skeleton-page-title" /><Block width="320px" /></div>
        </div>
        <div className="skeleton-admin-navigation">{Array.from({ length: management ? 5 : 4 }, (_, index) => <Block className="skeleton-input" key={index} />)}</div>
        <div className="account-page-sections">
            {management ? <>
                <AnalyticsPlaceholder />
                <div className="content-panel skeleton-form"><Block width="220px" className="skeleton-title" />
                    <div className="schedule-year-controls">
                        <div className="skeleton-field"><Block width="90px" className="skeleton-label" /><Block width="190px" className="skeleton-input" /></div>
                        <div className="skeleton-actions"><Block width="230px" className="skeleton-label" /><Block width="70px" className="skeleton-label" /></div>
                    </div>
                    <Details count={1} editable /><FormFooter />
                </div><UsersPanel />
                <div className="content-panel skeleton-form"><Block width="180px" className="skeleton-title" /><Events /><Details count={6} /><Block className="skeleton-change-log" /></div>
                <div className="content-panel skeleton-form"><Block width="140px" className="skeleton-title" /><Details count={2} /><Block className="skeleton-textarea" />
                    <Block width="38px" className="skeleton-toggle" /><div className="donation-highlight-preview"><div className="shul-event-card skeleton-card-content"><Block width="80%" /><Block /><Block width="90%" /></div></div>
                    <Block width="38px" className="skeleton-toggle" /><DonationBanner /><Block className="skeleton-change-log" />
                </div>
            </> : <><FormPanel /><FormPanel fields={8} />
                <div className="content-panel skeleton-form"><Block width="220px" className="skeleton-title" /><Notifications /></div>
                <div className="content-panel skeleton-form"><Block width="180px" className="skeleton-title" /><Block width="85%" /><Block width="150px" className="skeleton-input" /></div>
            </>}
        </div>
    </div>;
}

function ShulInformation() {
    return <>
        <header className="my-shul-header">
            <div className="my-shul-identity">
                <Block width="80px" className="skeleton-avatar skeleton-shul-picture" />
                <div className="skeleton-profile-name"><Block width="260px" className="skeleton-title" /><Block width="130px" /></div>
            </div>
            <Block width="200px" className="skeleton-input" />
        </header>
        <section className="my-shul-events skeleton-card-content"><Block width="200px" className="skeleton-title" /><Events /></section>
        <div className="my-shul-sections">
            {Array.from({ length: 2 }, (_, index) => <section className="my-shul-card" key={index}>
                <h2><Block width="180px" /></h2>
                <dl>{Array.from({ length: 5 }, (_, row) => <div key={row}>
                    <dt><Block width="90px" className="skeleton-label" /></dt>
                    <dd><Block width={row % 2 ? '60%' : '80%'} /></dd>
                </div>)}</dl>
            </section>)}
        </div>
    </>;
}

export function LoadingSkeleton({ variant = 'schedule', page = false, showDonation = false, guestRegistration = false }: { variant?: SkeletonVariant; page?: boolean; showDonation?: boolean; guestRegistration?: boolean }) {
    if (page && variant === 'browse') return <main className="shul-selector-page guest-browse-page skeleton-state" role="status" aria-label="Loading shul finder" aria-busy="true">
        <span className="visually-hidden">Loading shul finder…</span>
        <header className="shul-selector-heading skeleton-card-content" aria-hidden="true"><Block width="280px" className="skeleton-page-title" /><Block width="320px" /></header>
        <div className="guest-browse-panel skeleton-card-content" aria-hidden="true"><Block width="100px" className="skeleton-label" /><div className="skeleton-actions">{Array.from({ length: 4 }, (_, index) => <Block width="48px" className="skeleton-input" key={index} />)}</div><Block width="200px" /><Block className="skeleton-input" /></div>
    </main>;
    if (page && variant === 'shuls') return <main className="shul-selector-page skeleton-state" role="status" aria-label="Loading your shuls" aria-busy="true">
        <span className="visually-hidden">Loading your shuls…</span>
        <header className="shul-selector-heading skeleton-card-content" aria-hidden="true"><Block width="280px" className="skeleton-page-title" /></header>
        <ul className="shul-selector-grid" aria-hidden="true">{Array.from({ length: 4 }, (_, index) => <li key={index}>
            <div className="shul-selector-card"><Block width="136px" className="skeleton-avatar profile-picture profile-picture-square" /><Block width="80%" /><Block width="60%" className="skeleton-label" /></div>
        </li>)}</ul>
    </main>;
    if (page && variant === 'launch') return <main className="schedule-page launch-page skeleton-state" role="status" aria-label="Loading Launchpad" aria-busy="true">
        <span className="visually-hidden">Loading Launchpad…</span>
        <div className="quick-start" aria-hidden="true">
            <div className="launchpad-shul-menu"><Block width="56px" className="skeleton-avatar skeleton-shul-picture" /></div>
            <div className="welcome-bar skeleton-welcome"><Block width="min(480px, 85%)" className="skeleton-title" /></div>
            <div className="quick-start-search skeleton-quick-start-search"><Block width="240px" className="skeleton-label" /><Block className="skeleton-input" /></div>
            <div className="quick-start-upcoming"><UpcomingReadings /></div>
            <div className="quick-start-reveal"><Block width="140px" className="skeleton-label" /></div>
        </div>
        <div className="schedule-content" aria-hidden="true"><Highlights /></div>
    </main>;
    if (page && variant === 'schedule') return <main className="schedule-page full-schedule-page skeleton-state" role="status" aria-label="Loading schedule" aria-busy="true">
        <span className="visually-hidden">Loading schedule…</span>
        <header className="full-schedule-header my-shul-header" aria-hidden="true">
            <div className="my-shul-identity">
                <Block width="80px" className="skeleton-avatar skeleton-shul-picture" />
                <div className="skeleton-profile-name"><div className="shul-name-row"><Block width="280px" className="skeleton-page-title" /><div className="shul-schedule-tags"><Block width="90px" className="skeleton-pill" /><Block width="70px" className="skeleton-pill" /></div></div></div>
            </div>
        </header>
        <div className="schedule-content" aria-hidden="true"><LoadingSkeleton variant="schedule" /></div>
    </main>;
    if (page && variant === 'messages') return <main className="messages-page skeleton-state" role="status" aria-label="Loading messages" aria-busy="true">
        <span className="visually-hidden">Loading messages…</span>
        <header className="inbox-header" aria-hidden="true"><Block width="200px" className="skeleton-title" /><Block width="120px" className="skeleton-input" /></header>
        <div className="inbox" aria-hidden="true">
            <div className="message-list-panel">
                <div className="msg-filters">{Array.from({ length: 5 }, (_, index) => <Block width="60px" className="skeleton-pill" key={index} />)}</div>
                <div className="message-list"><LoadingSkeleton variant="messages" /></div>
            </div>
            <section className="message-view"><LoadingSkeleton variant="message-view" /></section>
        </div>
    </main>;
    const label = ({ browse: 'shul finder', shuls: 'your shuls', launch: 'Launchpad', 'quick-start': 'upcoming readings', highlights: 'highlights', events: 'events', schedule: 'schedule', profile: 'user profile', settings: 'shul settings', 'shul-management': 'shul management', 'user-settings': 'user settings', 'user-readings': 'user readings', 'reading-cards': 'readings', security: 'password settings', notifications: 'communication settings', 'shul-search': 'matching shuls', shul: 'shul information',
        registration: 'registration details', users: 'shul users', readings: 'readings', messages: 'messages', 'message-view': 'message', 'message-thread': 'conversation', 'message-recipients': 'recipients' })[variant];
    const settingsPage = page && ['profile', 'settings', 'shul-management', 'user-settings', 'user-readings'].includes(variant);
    return <div className={`skeleton-state skeleton-state-${variant}${settingsPage ? ' account-page' : ''}${variant === 'shul' ? ' my-shul-page' : ''}`}
        role="status" aria-label={`Loading ${label}`} aria-busy="true">
        <span className="visually-hidden">Loading {label}…</span>
        <div aria-hidden="true">
            {page && !['shul', 'settings', 'shul-management'].includes(variant) && <div className={`skeleton-page-heading${settingsPage ? ' account-page-header' : ''}`}>
                <div className="skeleton-card-content">
                    {['profile', 'user-settings'].includes(variant) && <Block width="140px" className="skeleton-label" />}
                    <Block width="240px" className="skeleton-page-title" />
                    {variant === 'user-settings' && <Block width="320px" />}
                </div>
            </div>}
            {variant === 'browse' ? <LoadingSkeleton page variant="browse" /> : variant === 'shuls' ? <LoadingSkeleton page variant="shuls" /> : variant === 'launch' ? <><UpcomingReadings /><Highlights /></> : variant === 'shul' ? <ShulInformation /> : variant === 'highlights' ? <Highlights /> : variant === 'events' ? <Events />
                : variant === 'security' ? <Security /> : variant === 'notifications' ? <Notifications />
                : variant === 'shul-search' ? <div className="auth-shul-search-skeleton"><Block width="75%" /><Block width="50%" className="skeleton-label" /></div>
                : variant === 'reading-cards' ? <div className="user-readings-list">{Array.from({ length: 3 }, (_, index) => <ReadingCardPlaceholder key={index} />)}</div>
                : variant === 'settings' || variant === 'shul-management' ? <Administration management={variant === 'shul-management'} />
                : variant === 'quick-start' ? <UpcomingReadings /> : variant === 'messages' ? <div className="skeleton-message-list">
                {Array.from({ length: 6 }, (_, index) => <div className="msg-card skeleton-message-card" key={index}>
                    <div className="skeleton-message-sender"><Block width="6.5px" className="skeleton-message-dot" /><Block width="30px" className="skeleton-message-avatar" /><Block width={index % 2 ? '42%' : '58%'} /></div>
                    <div className="skeleton-message-info"><Block width={index % 2 ? '80%' : '65%'} /><Block width="40%" className="skeleton-label" /></div>
                </div>)}
            </div> : variant === 'message-view' ? <div className="skeleton-message-view">
                <div className="skeleton-message-actions"><Block width="100px" className="skeleton-input" /><Block width="65px" className="skeleton-input" /></div>
                <Block width="68%" className="skeleton-title" />
                <div className="skeleton-message-sender"><Block width="32px" className="skeleton-message-avatar" /><div className="skeleton-message-author"><Block width="130px" /><Block width="95px" className="skeleton-label" /></div></div>
                <div className="skeleton-message-lines">{['95%', '100%', '83%', '92%', '58%'].map((width, index) => <Block width={width} key={index} />)}</div>
            </div> : variant === 'message-thread' ? <div className="skeleton-message-thread">
                <div className="skeleton-message-sender"><Block width="35%" /><Block width="20%" className="skeleton-label" /></div>
                <div className="skeleton-message-lines"><Block /><Block width="85%" /><Block width="60%" /></div>
                <Block className="skeleton-reply-editor" />
            </div> : variant === 'message-recipients' ? <div className="skeleton-message-recipients">
                {Array.from({ length: 3 }, (_, index) => <div className="skeleton-message-sender" key={index}><Block width="16px" /><Block width={index % 2 ? '45%' : '65%'} /></div>)}
            </div> : variant === 'user-readings' ? <div className="account-page-content user-readings-page">
                <div className="content-panel user-readings-panel">
                    <div className="user-readings-toolbar">
                        <div className="user-readings-filters skeleton-reading-filters">{['68px', '115px', '122px', '176px', '100px'].map((width, index) => <Block width={width} className="skeleton-input" key={index} />)}</div>
                        <div className="user-readings-search skeleton-reading-search"><Block width="170px" className="skeleton-label" /><Block className="skeleton-input" /></div>
                        <Block width="110px" className="skeleton-label" />
                    </div>
                    <h2 className="user-readings-list-heading"><Block width="180px" className="skeleton-title" /></h2>
                    <div className="user-readings-list">
                        {Array.from({ length: 4 }, (_, index) => <ReadingCardPlaceholder key={index} />)}
                    </div>
                </div>
            </div> : variant === 'profile' || variant === 'user-settings' ? <div className="account-page-content">
                <div className="account-page-sections">
                    <Profile personal={variant === 'user-settings'} />
                    {variant === 'profile' ? <ReadingStats /> : <Preferences />}
                </div>
            </div> : variant === 'users' ? <Users /> : variant === 'readings' ? <div className="skeleton-list">
                {Array.from({ length: 4 }, (_, index) => <div className="skeleton-list-row" key={index}>
                    <Block width="30%" /><Block width="25%" /><Block width="15%" />
                </div>)}
            </div> : variant === 'registration' ? <div className="skeleton-registration">
                <div className="register-identity skeleton-card-content"><div className="skeleton-registration-switch"><Block className="skeleton-input" /><Block className="skeleton-input" /></div><Block width="85%" className="skeleton-label" /></div>
                <div className="registration-details"><Block width="150px" /><Details count={4} /><div className="registration-shul-banner"><div className="registration-shul-row" />{showDonation && <DonationBanner />}</div></div>
                <div className="registration-details skeleton-card-content"><Block width="150px" />{guestRegistration ? <div className="skeleton-guest-fields"><div className="registration-names"><Details count={3} editable /></div><Details count={2} editable /></div> : <div className="skeleton-profile-summary"><Block width="48px" className="skeleton-avatar-small" /><div className="skeleton-card-content"><Block width="160px" /><Block width="220px" /></div></div>}</div>
                <div className="skeleton-card-content"><Block width="150px" /><Block width="270px" /><Block width="220px" className="skeleton-label" /></div>
                <div className="registration-actions"><Block width="260px" /><Block width="190px" className="skeleton-input" /></div>
            </div> : <div className="schedule">
                <div className="schedule-toolbar"><Block width="180px" className="skeleton-input" /></div>
                <div className="filterBar filterBar-collapsed"><div className="default-filters">
                    {Array.from({ length: 2 }, (_, index) => <div className="schedule-filter-field" key={index}><div className="filter skeleton-card-content"><Block width="100px" className="skeleton-label" /><Block className="skeleton-input" /></div></div>)}
                    <div className="filterButtons"><Block width="90px" /><Block width="110px" /></div>
                </div></div>
                <Block width="130px" className="skeleton-label" />
                <div className="parshiyot">
                    {Array.from({ length: 3 }, (_, index) => <div className="parsha" key={index}><div className="parsha-content skeleton-card-content">
                        <div className="parsha-title"><Block width="45%" className="skeleton-title" /></div>
                        <div className="parsha-dates"><Block width="130px" /><Block width="110px" className="skeleton-label" /></div>
                        <div className="divider" />
                        <div className="aliyot">{Array.from({ length: 9 }, (_, row) => <div className="parsha-aliyah aliyah skeleton-aliyah" key={row}>
                            <div className="aliyah-assignment"><Block width="70px" /><Block width="100px" className="skeleton-pill" /></div>
                            <div className="aliyah-verse-count"><Block width="60px" className="skeleton-label" /></div>
                            <div className="aliyah-verse-range"><Block width="160px" /></div>
                        </div>)}</div>
                    </div></div>)}
                </div>
            </div>}
        </div>
    </div>;
}
