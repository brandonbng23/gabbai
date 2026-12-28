import type { LinkAnalyticsState } from '../shulLinkAnalytics.ts';
import { useState } from 'react';
import type { ParshaObj } from './parsha.tsx';
import type { ShulUser } from '../api.ts';
import { shulAnalytics } from '../shulAnalytics.ts';
import { localToday } from '../scheduleHighlights.ts';
import { formatEventDate } from '../../../interfaces/shulEvent.mts';
import { readingAdjustmentAnchor } from '../readingAnchor.ts';
import { availableAliyot } from '../quickStartReadings.ts';
import { MonthlyEngagementComparison } from './monthlyEngagementComparison.tsx';
import { AnalyticsEmptyState, AnalyticsLoading, AnalyticsUnavailable } from './analyticsFeedback.tsx';

const weekDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

const aliyahLabels = ['Rishon', 'Sheni', 'Shlishi', 'Revi’i', 'Chamishi', 'Shishi', 'Shvi’i', 'Maftir', 'Haftarah'];

function AdjustmentLink({ reading, onSelect }: { reading: Pick<ParshaObj, 'dateString' | 'desc'>; onSelect: (reading: Pick<ParshaObj, 'dateString' | 'desc'>) => void }) {
    return <a className="analytics-reading-link" href={`#${encodeURIComponent(readingAdjustmentAnchor(reading))}`} onClick={event => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault(); onSelect(reading);
    }}>{reading.desc}</a>;
}

export function ShulAnalytics({ schedule, loading, error, users, usersLoading, usersError, onSelectReading, shulId, active, linkAnalytics }: {
    linkAnalytics: LinkAnalyticsState;
    schedule: ParshaObj[]; loading: boolean; error: string | null;
    users: ShulUser[]; usersLoading: boolean; usersError: string;
    onSelectReading: (reading: Pick<ParshaObj, 'dateString' | 'desc'>) => void;
    shulId: string;
    active: boolean;
}) {
    const [weeks, setWeeks] = useState(8);
    const today = localToday();
    const stats = shulAnalytics(schedule, today, weeks);
    return <section className="content-panel shul-analytics" aria-labelledby="shul-analytics-heading">
        <div className="settings-section-header">
            <div><h2 id="shul-analytics-heading">Analytics</h2><p>Reading coverage and participation in your published schedule.</p></div>
            <div className="analytics-range">
                <label htmlFor="analytics-weeks">Look ahead</label>
                <select id="analytics-weeks" value={weeks} onChange={event => setWeeks(Number(event.target.value))}>
                    {[4, 8, 12].map(value => <option key={value} value={value}>Next {value} weeks</option>)}
                </select>
            </div>
        </div>
        {loading ? <AnalyticsLoading>Reading totals…</AnalyticsLoading>
            : error ? <div className="analytics-feedback" role="alert">{error}</div> : <>
                <p className="analytics-period"><span className="analytics-field-label">Period</span> <time dateTime={today}>{formatEventDate(today)}</time> – <time dateTime={stats.buckets.at(-1)!.end}>{formatEventDate(stats.buckets.at(-1)!.end)}</time></p>
                <dl className="analytics-metrics">
                    <div><dt>Reading coverage</dt><dd>{stats.coverage === null ? <AnalyticsUnavailable /> : `${stats.coverage}%`}</dd><dd className="analytics-metric-note"><span className="analytics-data-value">{stats.assigned}</span> assigned aliyot</dd></div>
                    <div><dt>Open aliyot</dt><dd>{stats.open}</dd><dd className="analytics-metric-note"><span className="analytics-data-value">{stats.locked}</span> unassigned locked aliyot</dd></div>
                    <div><dt>Scheduled readers</dt><dd>{stats.readerCount}</dd><dd className="analytics-metric-note">Distinct people assigned</dd></div>
                    <div><dt>Upcoming readings</dt><dd>{stats.readingCount}</dd><dd className="analytics-metric-note">In this date range</dd></div>
                </dl>
                <p className="analytics-explanation">Coverage includes assigned and open aliyot. Unassigned locked aliyot are excluded. Figures update when changes are published.</p>
            </>}
        <div className="analytics-dashboard">
            <div className="analytics-main-column">
                {!loading && !error && <>
                <div className="analytics-coverage-panel">
                {stats.readingCount === 0 ? <AnalyticsEmptyState label="No readings">Weekly coverage will appear here when readings fall in the selected date range.</AnalyticsEmptyState> : <>
                    <div className="analytics-subheading"><h3>Coverage by week</h3><div className="analytics-legend">
                        <span><i className="analytics-assigned" />Assigned</span><span><i className="analytics-open" />Open</span><span><i className="analytics-locked" />Locked</span>
                    </div></div>
                    <ul className="analytics-weeks">{stats.buckets.map(bucket => {
                        const total = bucket.assigned + bucket.open + bucket.locked;
                        return <li key={bucket.start}>
                            <time className="analytics-week-label" dateTime={bucket.start} aria-label={formatEventDate(bucket.start)}>{weekDate.format(new Date(`${bucket.start}T12:00:00Z`))}</time>
                            <div className="analytics-bar" role="img" aria-label={`${bucket.assigned} assigned, ${bucket.open} open, ${bucket.locked} unassigned locked aliyot`}>
                                {total > 0 && <>
                                    <span className="analytics-assigned" style={{ width: `${100 * bucket.assigned / total}%` }} />
                                    <span className="analytics-open" style={{ width: `${100 * bucket.open / total}%` }} />
                                    <span className="analytics-locked" style={{ width: `${100 * bucket.locked / total}%` }} />
                                </>}
                            </div>
                            <span className="analytics-week-count">{total ? <><span className="analytics-data-value">{bucket.assigned}</span> assigned · <span className="analytics-data-value">{bucket.open}</span> open</> : <span className="analytics-empty-label">No readings</span>}</span>
                        </li>;
                    })}</ul>
                </>}
                </div>
                {stats.readingCount > 0 && <div className="analytics-open-readings">
                    <h3>Next open readings</h3>
                    {stats.attention.length ? <ul className="analytics-attention">{stats.attention.map(({ reading, open }) => <li key={`${reading.dateString}:${reading.desc}`}>
                        <div>
                            <div className="analytics-opening-line"><AdjustmentLink reading={reading} onSelect={onSelectReading} />
                                <span className="analytics-opening-names"><span className="analytics-field-label">Open:</span> {availableAliyot(reading).map(aliyah => aliyahLabels[aliyah - 1] ?? `Aliyah ${aliyah}`).join(', ')}</span>
                            </div>
                            <span>{reading.gregDate}</span>
                        </div>
                        <span className="analytics-open-count">{open} {open === 1 ? 'aliyah' : 'aliyot'} open</span>
                    </li>)}</ul> : <AnalyticsEmptyState label="Fully assigned">All unlocked aliyot in this range have readers.</AnalyticsEmptyState>}
                </div>}
                </>}
            </div>
            <div className="analytics-side-column">
                <MonthlyEngagementComparison shulId={shulId} schedule={schedule} active={active} />
            </div>
        </div>
        {!loading && !error && <>
                <div className="analytics-reader-panel">
                <h3>Registered readers</h3>
                <p className="analytics-explanation">By reading date, including guests and admin assignments.</p>
                {stats.registeredReaders.length ? <div className="analytics-reader-table-wrap" role="region" aria-label="Registered readers and assignments" tabIndex={0}><table className="analytics-reader-table">
                    <caption className="visually-hidden">Registered readers and their readings in the selected timeframe</caption>
                    <thead><tr><th scope="col">Reader</th><th scope="col">Registered readings</th></tr></thead>
                    <tbody>{stats.registeredReaders.map(({ reader, aliyahCount, readings }) => <tr key={reader.id}>
                        <th scope="row">
                            <a href={`/userView?${new URLSearchParams({ user: reader.id })}`}>
                                {[reader.title, reader.firstName, reader.lastName].filter(Boolean).join(' ')}
                            </a>
                            <span className="analytics-reader-summary">{reader.role === 'guest' ? 'Guest · ' : ''}{aliyahCount} {aliyahCount === 1 ? 'aliyah' : 'aliyot'}</span>
                        </th>
                        <td><ul className="analytics-reader-assignments">{readings.map(reading => <li key={`${reading.dateString}:${reading.desc}`}>
                            <AdjustmentLink reading={reading} onSelect={onSelectReading} /><span aria-hidden="true"> · </span>
                            <time dateTime={reading.dateString}>{formatEventDate(reading.dateString)}</time><span aria-hidden="true"> · </span>
                            <span>{reading.aliyot.map(aliyah => aliyahLabels[aliyah - 1] ?? `Aliyah ${aliyah}`).join(', ')}</span>
                        </li>)}</ul></td>
                    </tr>)}</tbody>
                </table></div> : <AnalyticsEmptyState label="No registrations">Reader names and assigned readings will appear here for the selected timeframe.</AnalyticsEmptyState>}
                </div>
        </>}
        <div className="analytics-community">
        <section className="analytics-congregation" aria-labelledby="analytics-congregation-heading">
        <h3 id="analytics-congregation-heading">Congregation</h3>
        {usersLoading ? <AnalyticsLoading>Account totals…</AnalyticsLoading>
            : usersError ? <div className="analytics-feedback" role="alert">{usersError}</div>
            : <dl className="analytics-roster">
                <div><dt>Members</dt><dd>{users.filter(user => user.role === 'member').length}</dd></div>
                <div><dt>Guests</dt><dd>{users.filter(user => user.role === 'guest').length}</dd></div>
                <div><dt>Admins</dt><dd>{users.filter(user => user.role === 'admin').length}</dd></div>
                <div><dt>Frozen accounts</dt><dd>{users.filter(user => user.frozen).length}</dd></div>
            </dl>}
        </section>
        <section className="analytics-link-activity" aria-labelledby="analytics-link-heading">
        <div className="analytics-subheading"><h3 id="analytics-link-heading">Events &amp; links</h3>
            <button type="button" className="settings-reset-btn" onClick={linkAnalytics.refresh} disabled={linkAnalytics.loading}>Refresh</button>
        </div>
        {linkAnalytics.loading ? <AnalyticsLoading>Event and link totals…</AnalyticsLoading>
            : linkAnalytics.error ? <div className="analytics-feedback" role="alert">{linkAnalytics.error}</div>
            : linkAnalytics.data ? <dl className="analytics-metrics analytics-link-metrics">
                <div><dt>Current events</dt><dd>{linkAnalytics.data.currentEventCount}</dd><dd className="analytics-metric-note">Today and upcoming</dd></div>
                <div><dt>Event link clicks</dt><dd>{linkAnalytics.data.eventRegistrationClicks}</dd><dd className="analytics-metric-note">Today’s and upcoming events only</dd></div>
                <div><dt>Donation link clicks</dt><dd>{linkAnalytics.data.donationClicks}</dd><dd className="analytics-metric-note">All time</dd></div>
            </dl> : <AnalyticsEmptyState label="No activity data">Event and link totals will appear here when available.</AnalyticsEmptyState>}
        <p className="analytics-explanation">Repeat link opens are included from the start of tracking, across My Shul and highlights. Counts are independent of the reading timeframe and do not measure completed registrations or donations.</p>
        </section>
        </div>
    </section>;
}
