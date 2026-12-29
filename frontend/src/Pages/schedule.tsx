import { useEffect, useRef } from 'react';
import Schedule from '../Components/schedule.tsx';
import type { ScheduleHandle } from '../Components/schedule.tsx';
import { BackToTopButton } from '../Components/backToTopButton.tsx';
import { LoadingSkeleton } from '../Components/loadingSkeleton.tsx';
import type { ParshaObj, ReadingActions } from '../Components/parsha.tsx';
import { readingAnchor } from '../readingAnchor.ts';
import { ShulIdentity } from '../Components/shulIdentity.tsx';
import type { Settings } from '../api.ts';
import { upcomingReadings } from '../scheduleFilters.ts';
import { localToday } from '../scheduleHighlights.ts';

export default function SchedulePage({ shulId, shulName, shulPictureUrl, shulSettings, readings, loading, error, localMemory = false, ...actions }: {
    shulId?: string;
    shulName: string;
    shulPictureUrl?: string;
    shulSettings?: Pick<Settings, 'a' | 'triennial'>;
    readings: ParshaObj[];
    loading: boolean;
    error: string | null;
    localMemory?: boolean;
} & ReadingActions) {
    const page = useRef<HTMLElement>(null);
    const schedule = useRef<ScheduleHandle>(null);
    const tags: string[] = [];
    if (shulSettings) {
        const { a, triennial } = shulSettings;
        tags.push(triennial.tri ? 'Triennial' : 'Annual Maftir', `${a} ${a === 1 ? 'Aliyah' : 'Aliyot'}`);
        const maftir = triennial.triMaftir ? 'Triennial Maftir' : triennial.tradMaftir ? 'Traditional Maftir' : 'No Maftir';
        if (triennial.tri || maftir === 'No Maftir') tags.push(maftir);
    }
    if (tags.length === 0) tags.push('Traditional Schedule');

    useEffect(() => {
        if (loading || error) return;
        function revealLinkedReading() {
            const reading = upcomingReadings(readings, localToday()).find(item => `#${encodeURIComponent(readingAnchor(item))}` === window.location.hash);
            if (reading) schedule.current?.revealReading(reading);
        }
        revealLinkedReading();
        window.addEventListener('hashchange', revealLinkedReading);
        return () => window.removeEventListener('hashchange', revealLinkedReading);
    }, [readings, loading, error]);

    return <main ref={page} className="schedule-page full-schedule-page" tabIndex={-1}>
        <header className="full-schedule-header my-shul-header">
            <ShulIdentity name={shulName} pictureUrl={shulPictureUrl}
                tags={tags}
                href={shulId ? `/shul?${new URLSearchParams({ shul: shulId })}` : '/shul'} />
        </header>
        <div id="full-schedule" className="schedule-content" aria-label="Full schedule">
            {localMemory && <p className="guest-schedule-memory">Stars and guest registrations are remembered on this browser. <a href="/guest-readings">My Readings</a></p>}
            {actions.starError && <p className="page-message" role="alert">Starred readings could not be loaded. {actions.starError}</p>}
            {loading ? <LoadingSkeleton variant="schedule" />
                : error ? <p className="page-message" role="alert">{error}</p>
                : <Schedule ref={schedule} shulId={shulId} parshiyot={readings} {...actions} />}
        </div>
        <BackToTopButton focusTarget={page} />
    </main>;
}
