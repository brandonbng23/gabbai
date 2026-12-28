import { useEffect, useRef } from 'react';
import Schedule from '../Components/schedule.tsx';
import type { ScheduleHandle } from '../Components/schedule.tsx';
import { BackToTopButton } from '../Components/backToTopButton.tsx';
import { LoadingSkeleton } from '../Components/loadingSkeleton.tsx';
import type { ParshaObj, ReadingActions } from '../Components/parsha.tsx';
import { readingAnchor } from '../readingAnchor.ts';

export default function SchedulePage({ shulId, shulName, readings, loading, error, ...actions }: {
    shulId?: string;
    shulName: string;
    readings: ParshaObj[];
    loading: boolean;
    error: string | null;
} & ReadingActions) {
    const page = useRef<HTMLElement>(null);
    const schedule = useRef<ScheduleHandle>(null);

    useEffect(() => {
        if (loading || error) return;
        function revealLinkedReading() {
            const reading = readings.find(item => `#${encodeURIComponent(readingAnchor(item))}` === window.location.hash);
            if (reading) schedule.current?.revealReading(reading);
        }
        revealLinkedReading();
        window.addEventListener('hashchange', revealLinkedReading);
        return () => window.removeEventListener('hashchange', revealLinkedReading);
    }, [readings, loading, error]);

    return <main ref={page} className="schedule-page full-schedule-page" tabIndex={-1}>
        <header className="full-schedule-header">
            <div><p className="full-schedule-eyebrow">{shulName}</p><h1>Reading Schedule</h1>
                <p>Browse published readings and find an aliyah by parsha, date, or book.</p></div>
            <a className="schedule-home-link" href={shulId ? `/?${new URLSearchParams({ shul: shulId })}` : '/'}>← Back to Launchpad</a>
        </header>
        <div id="full-schedule" className="schedule-content" aria-label="Full schedule">
            {actions.starError && <p className="page-message" role="alert">Starred readings could not be loaded. {actions.starError}</p>}
            {loading ? <LoadingSkeleton variant="schedule" />
                : error ? <p className="page-message" role="alert">{error}</p>
                : <Schedule ref={schedule} shulId={shulId} parshiyot={readings} {...actions} />}
        </div>
        <BackToTopButton focusTarget={page} />
    </main>;
}
