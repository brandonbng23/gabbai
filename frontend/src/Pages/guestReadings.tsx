import { useState } from 'react';
import { clearGuestMemory, readingKey, updateGuestMemory } from '../guestMemory.ts';
import { useGuestMemory } from '../useGuestMemory.ts';
import { readingScheduleHref } from '../readingAnchor.ts';
import { localToday } from '../scheduleHighlights.ts';

const labels = ['Rishon', 'Sheni', 'Shlishi', "Revi’i", 'Chamishi', 'Shishi', "Shvi’i", 'Maftir', 'Haftarah'];
export default function GuestReadingsPage({ userId }: { userId?: string }) {
    const memory = useGuestMemory(userId);
    const [view, setView] = useState<'all' | 'upcoming' | 'completed' | 'starred'>('all');
    const [query, setQuery] = useState('');
    const [notice, setNotice] = useState('');
    const today = localToday();
    const source = view === 'starred' ? memory.stars : memory.readings;
    const visible = source.filter(item => (view !== 'upcoming' || item.dateString >= today)
        && (view !== 'completed' || item.dateString < today)
        && `${item.desc} ${item.shulName} ${'readerName' in item ? item.readerName : ''}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
        .sort((a, b) => (view === 'completed' ? -1 : 1) * a.dateString.localeCompare(b.dateString) || a.aliyah - b.aliyah);

    return <main className="account-page user-readings-page guest-memory-page">
        <header className="account-page-header"><div><h1>{userId ? 'Local Memory' : 'My Readings'}</h1><p>{userId ? 'Saved for your account on this browser' : 'Saved on this browser'}</p></div></header>
        <div className="account-page-content">
            <section className="content-panel user-readings-panel" aria-labelledby="local-readings-heading">
                <div className="user-readings-toolbar">
                    <div className="user-readings-filters" role="group" aria-label="Filter saved readings">
                        {(['all', 'upcoming', 'completed', 'starred'] as const).map(option => <button key={option} type="button"
                            aria-pressed={view === option} onClick={() => setView(option)}>
                            {{ all: 'All', upcoming: 'Upcoming', completed: 'Past', starred: 'Starred' }[option]}
                            <span>{option === 'starred' ? memory.stars.length : memory.readings.filter(item => option === 'all' || (option === 'upcoming' ? item.dateString >= today : item.dateString < today)).length}</span>
                        </button>)}
                    </div>
                    <div className="user-readings-search"><label htmlFor="guest-reading-search">Search readings, shuls, or readers</label>
                        <input id="guest-reading-search" type="search" value={query} onChange={event => setQuery(event.target.value)} /></div>
                </div>
                <h2 id="local-readings-heading">{view === 'starred' ? 'Starred Readings' : userId ? 'Saved Reading Confirmations' : 'Guest Registrations'}</h2>
                <p className="user-readings-filter-note">{view === 'starred' ? 'Stars are a local shortlist and do not reserve a reading.'
                    : 'These are confirmations saved on this device. Check the shul’s schedule for current assignments. Contact the shul to change a registration.'}</p>
                {notice && <p role="status">{notice}</p>}
                {visible.length ? <div className="user-readings-list">{visible.map(item => <article className="reading-card" key={readingKey(item)}>
                    <div className="reading-card-header"><div className="reading-card-title"><h3>{item.desc}</h3><span className="reading-card-aliyah">{labels[item.aliyah - 1]}</span></div></div>
                    <div className="reading-card-body"><div className="reading-card-dates"><time dateTime={item.dateString}>{item.gregDate || item.dateString}</time>{item.hDate && <span>{item.hDate}</span>}</div>
                        {item.psukim && <div className="reading-card-verses">{item.psukim}</div>}
                        {'readerName' in item && <p>{String(item.readerName)}</p>}
                    </div>
                    <a className="reading-card-shul-name" href={`/shul?${new URLSearchParams({ shul: item.shulId })}`}>{item.shulName}</a>
                    <div className="reading-card-footer"><a href={readingScheduleHref(item, item.shulId)}>View in Schedule</a>
                        <button type="button" className="guest-memory-forget" onClick={() => {
                            if (!window.confirm(view === 'starred' ? userId ? 'Forget this local star? Account stars stay saved to your account.' : 'Remove this star from this browser?' : 'Forget this saved confirmation? This does not cancel the reading registration.')) return;
                            const saved = updateGuestMemory(current => ({ ...current, [view === 'starred' ? 'stars' : 'readings']:
                                current[view === 'starred' ? 'stars' : 'readings'].filter(value => readingKey(value) !== readingKey(item)) }), undefined, userId);
                            setNotice(saved ? 'Removed from this browser.' : 'This browser could not remove the saved item.');
                        }}>Forget</button>
                    </div>
                </article>)}</div> : <div className="user-readings-empty"><p>{query ? 'No saved readings match your search.' : 'No saved readings here yet.'}</p><a href="/browse">Find a Shul</a></div>}
            </section>
            <section className="content-panel guest-memory-controls" aria-labelledby="guest-memory-heading"><h2 id="guest-memory-heading">Local Memory</h2>
                <p>Remembered form details, reading confirmations, stars, recent shuls, and preferences stay on this browser. Anyone with access to this browser can read its local data. Local memory does not sync across devices. Clearing browser data removes them.</p>
                {userId && <p>Account readings and stars stay saved to your account. Fresh copies can be remembered again when you revisit those pages.</p>}
                <button type="button" className="guest-memory-forget" onClick={() => {
                    if (!window.confirm('Clear this local memory, including saved reading confirmations, stars, details, recent shuls, and preferences? This does not cancel registrations or remove account stars.')) return;
                    setNotice(clearGuestMemory(undefined, userId) ? 'Local memory cleared on this browser.' : 'This browser could not clear local memory.');
                }}>{userId ? 'Clear Account Memory on This Browser' : 'Clear Guest Memory'}</button>
                {userId && <a href="/userReadings">My Readings</a>}
                <a href="/browse">Browse Shuls</a>
            </section>
        </div>
    </main>;
}
