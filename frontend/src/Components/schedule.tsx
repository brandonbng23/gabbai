import { useImperativeHandle, useState } from 'react';
import type { JSX, Ref } from 'react';
import { flushSync } from 'react-dom';
import { readingAnchor } from '../readingAnchor.ts';
import { hasStarredAliyah, upcomingReadings } from '../scheduleFilters.ts';
import { localToday } from '../scheduleHighlights.ts';
import Filter from './filter.tsx';
import Parsha from './parsha.tsx';
import type { ParshaObj, ReadingActions } from './parsha.tsx';

function formatDateString(date: Date, addYears: number): string {
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${date.getFullYear() + addYears}-${month}-${day}`;
}

function toDate(value: string): Date {
    const [year, month, day] = value.split('-').map(Number);
    return new Date(year, month - 1, day);
}

export interface ScheduleHandle {
    revealReading: (reading: Pick<ParshaObj, 'dateString' | 'desc'>) => void;
}

export default function Schedule({ ref, parshiyot, shulId, currentUserId, onReadingCancelled, ...readingStars }: {
    ref?: Ref<ScheduleHandle>;
    parshiyot: ParshaObj[];
    shulId?: string;
} & ReadingActions): JSX.Element {
    const [nameFilter, setNameFilter] = useState('');
    const [dateFilter, setDateFilter] = useState('');
    const [bookFilter, setBookFilter] = useState<string[]>([]);
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [starredOnly, setStarredOnly] = useState(false);
    const [showPast, setShowPast] = useState(false);
    const [selectedYear, setSelectedYear] = useState('all');
    const visibleReadings = showPast ? parshiyot : upcomingReadings(parshiyot, localToday());
    const scheduleYears = [...new Set(visibleReadings.map(reading => reading.hebrewYear).filter((year): year is number => year !== undefined))];

    useImperativeHandle(ref, () => ({
        revealReading(reading) {
            const id = readingAnchor(reading);
            if (!document.getElementById(id)) {
                // Commit cleared filters before looking up a previously hidden card.
                flushSync(() => {
                    setNameFilter('');
                    setDateFilter('');
                    setBookFilter([]);
                    setStartDate('');
                    setEndDate('');
                    setStarredOnly(false);
                    setSelectedYear('all');
                });
            }
            const card = document.getElementById(id);
            if (!card) return;
            card.scrollIntoView({ behavior: 'instant', block: 'start' });
            card.focus({ preventScroll: true });
        },
    }), []);

    const searchTerm = nameFilter.trim().toLowerCase();
    const hasDateRange = Boolean(startDate || endDate);
    const today = new Date();
    const rangeStart = toDate(startDate || formatDateString(today, 0));
    const rangeEnd = toDate(endDate || formatDateString(today, 1));
    const filteredReadings = visibleReadings.filter(reading => {
        if (selectedYear !== 'all' && String(reading.hebrewYear) !== selectedYear) return false;
        if (starredOnly && !hasStarredAliyah(reading, readingStars.starredReadings, shulId)) return false;
        if (searchTerm && !reading.searchTerms.some(term => term.toLowerCase().includes(searchTerm))) return false;
        if (dateFilter && reading.dateString !== dateFilter) return false;
        if (bookFilter.length && !bookFilter.includes(reading.book)) return false;
        if (hasDateRange) {
            const date = toDate(reading.dateString);
            if (!(date >= rangeStart && date <= rangeEnd)) return false;
        }
        return true;
    });

    return (
        <div className="schedule">
            {scheduleYears.length > 1 && <div className="schedule-toolbar">
                <div className="schedule-year-filter">
                    <label htmlFor="schedule-year">Hebrew year</label>
                    <select id="schedule-year" value={selectedYear} onChange={event => setSelectedYear(event.target.value)}>
                        <option value="all">All published years</option>
                        {scheduleYears.map(year => <option value={year} key={year}>{year}</option>)}
                    </select>
                </div>
            </div>}
            <Filter
                yearFilterActive={selectedYear !== 'all'}
                onClearYear={() => setSelectedYear('all')}
                nameFilter={nameFilter}
                setNameFilter={setNameFilter}
                dateFilter={dateFilter}
                setDateFilter={setDateFilter}
                bookFilter={bookFilter}
                setBookFilter={setBookFilter}
                startDate={startDate}
                setStartDate={setStartDate}
                endDate={endDate}
                setEndDate={setEndDate}
                starredOnly={starredOnly}
                setStarredOnly={setStarredOnly}
                showPast={showPast}
                setShowPast={value => { setShowPast(value); setSelectedYear('all'); }}
                showStarredFilter={Boolean(readingStars.onReadingStarred)}
                starredFilterDisabled={!readingStars.starredReadings}
            />
            <p className="schedule-result-count" role="status" aria-live="polite" aria-atomic="true">
                {filteredReadings.length} of {visibleReadings.length} readings
            </p>
            <div className="parshiyot">
                {filteredReadings.length ? filteredReadings.map(reading => (
                    <Parsha key={`${reading.dateString}-${reading.desc}`} {...reading} shulId={shulId}
                        currentUserId={currentUserId} onReadingCancelled={onReadingCancelled} {...readingStars} />
                )) : (
                    <div className="no-results" role="status">
                        <h3>Oy Gevalt!</h3>
                        No readings match your filters. Try another name or date, or clear your filters.
                    </div>
                )}
            </div>
        </div>
    );
}
