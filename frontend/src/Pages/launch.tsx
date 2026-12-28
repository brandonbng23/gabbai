import type { DonationDisplaySettings } from '../../../interfaces/donation.mts';
import type { ShulEvent } from '../../../interfaces/shulEvent.mts';
import type { SignificantPortion } from '../../../interfaces/significantPortions.mts';
import type { ParshaObj } from '../Components/parsha.tsx';
import { QuickStart } from '../Components/quickStart.tsx';
import { ScheduleHighlights } from '../Components/scheduleHighlights.tsx';
import { LoadingSkeleton } from '../Components/loadingSkeleton.tsx';

export default function LaunchPage({ firstName, shulId, donationUrl, donationSettings, readings, loading, error,
    currentUserId, significantParshiyot = [], events, eventsLoading, eventsError }: {
    firstName?: string;
    shulId?: string;
    donationUrl?: string;
    donationSettings?: DonationDisplaySettings;
    readings: ParshaObj[];
    loading: boolean;
    error: string | null;
    currentUserId?: string;
    significantParshiyot?: SignificantPortion[];
    events: ShulEvent[];
    eventsLoading: boolean;
    eventsError: string;
}) {
    return <main className="schedule-page launch-page">
        <QuickStart firstName={firstName} readings={readings} loading={loading} error={error} shulId={shulId} />
        <div className="schedule-content">
            {loading ? <LoadingSkeleton variant="highlights" />
                : error ? <p className="page-message" role="alert">{error}</p>
                : <ScheduleHighlights readings={readings} saved={significantParshiyot} shulId={shulId}
                    donationUrl={donationUrl} donationSettings={donationSettings} events={events}
                    eventsLoading={eventsLoading} eventsError={eventsError} signedIn={Boolean(currentUserId)} />}
        </div>
    </main>;
}
