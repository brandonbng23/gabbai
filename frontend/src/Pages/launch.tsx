import type { DonationDisplaySettings } from '../../../interfaces/donation.mts';
import type { ShulEvent } from '../../../interfaces/shulEvent.mts';
import type { SignificantPortion } from '../../../interfaces/significantPortions.mts';
import type { ParshaObj } from '../Components/parsha.tsx';
import { QuickStart } from '../Components/quickStart.tsx';
import { ScheduleHighlights } from '../Components/scheduleHighlights.tsx';
import { LoadingSkeleton } from '../Components/loadingSkeleton.tsx';
import { upcomingReadings } from '../scheduleFilters.ts';
import { localToday } from '../scheduleHighlights.ts';

export default function LaunchPage({ firstName, shulId, shulName, shulPictureUrl, donationUrl, donationSettings, readings: publishedReadings, loading, error,
    currentUserId, signedIn = Boolean(currentUserId), significantParshiyot = [], events, eventsLoading, eventsError }: {
    firstName?: string;
    shulId?: string;
    shulName?: string;
    shulPictureUrl?: string;
    donationUrl?: string;
    donationSettings?: DonationDisplaySettings;
    readings: ParshaObj[];
    loading: boolean;
    error: string | null;
    currentUserId?: string;
    signedIn?: boolean;
    significantParshiyot?: SignificantPortion[];
    events: ShulEvent[];
    eventsLoading: boolean;
    eventsError: string;
}) {
    const readings = upcomingReadings(publishedReadings, localToday());
    return <main className="schedule-page launch-page">
        <QuickStart firstName={firstName} readings={readings} loading={loading} error={error} shulId={shulId}
            shulName={shulName} shulPictureUrl={shulPictureUrl} signedIn={signedIn} />
        <div className="schedule-content">
            {loading ? <LoadingSkeleton variant="highlights" />
                : error ? <p className="page-message" role="alert">{error}</p>
                : <ScheduleHighlights readings={readings} saved={significantParshiyot} shulId={shulId}
                    donationUrl={donationUrl} donationSettings={donationSettings} events={events}
                    eventsLoading={eventsLoading} eventsError={eventsError} signedIn={Boolean(currentUserId)} />}
        </div>
    </main>;
}
