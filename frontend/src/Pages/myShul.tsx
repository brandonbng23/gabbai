import { LoadingSkeleton } from '../Components/loadingSkeleton.tsx';
import { ShulIdentity } from '../Components/shulIdentity.tsx';
import type { Shul } from '../api.js';
import { formatTorahServiceTime } from '../torahServiceTime.ts';
import { EventCard } from '../Components/eventCard.tsx';
import type { ShulEvent } from '../../../interfaces/shulEvent.mts';
import { localToday } from '../scheduleHighlights.ts';

function publicLink(value: string): string | undefined {
    try {
        const url = new URL(value);
        return ['https:', 'http:'].includes(url.protocol) ? url.href : undefined;
    } catch {
        return undefined;
    }
}

export default function MyShul({ shul, events, eventsLoading, eventsError }: { shul: Shul; events: ShulEvent[]; eventsLoading: boolean; eventsError: string }): React.JSX.Element {
    const settings = shul.settings;
    const website = publicLink(shul.websiteUrl);
    const donation = publicLink(shul.donationUrl);
    return (
        <main className="my-shul-page">
            <header className="my-shul-header">
                <ShulIdentity name={shul.name} pictureUrl={shul.pictureUrl} code={shul.code} />
                <a className="my-shul-schedule-link" href={`/schedule?${new URLSearchParams({ shul: shul.id })}`}>View reading schedule <span aria-hidden="true">→</span></a>
            </header>
            <section className="my-shul-events" aria-labelledby="my-shul-events-heading">
                <h2 id="my-shul-events-heading">Upcoming events</h2>
                {eventsLoading ? <LoadingSkeleton variant="events" />
                    : eventsError ? <div className="event-feedback" role="alert">{eventsError}</div>
                    : events.some(event => event.date >= localToday()) ? <div className="my-shul-events-grid">
                        {events.filter(event => event.date >= localToday()).map(event => <EventCard key={event.id} event={event} />)}
                    </div> : <div className="event-feedback">No upcoming events have been featured yet.</div>}
            </section>
            <div className="my-shul-sections">
              <section className="my-shul-card" aria-labelledby="shul-contact-heading">
                <h2 id="shul-contact-heading">Shul information</h2>
                <dl>
                {shul.torahServiceTime && <div><dt>Torah Service Time</dt><dd>{formatTorahServiceTime(shul.torahServiceDay, shul.torahServiceTime)}</dd></div>}
                {shul.address && <div><dt>Address</dt><dd>{shul.address}</dd></div>}
                {shul.phone && <div><dt>Phone</dt><dd><a href={`tel:${shul.phone}`}>{shul.phone}</a></dd></div>}
                {shul.email && <div><dt>Email</dt><dd><a href={`mailto:${shul.email}`}>{shul.email}</a></dd></div>}
                {website && <div><dt>Website</dt><dd><a href={website}>{website}</a></dd></div>}
                {donation && <div><dt>Donations</dt><dd><a href={`/api/shuls/${encodeURIComponent(shul.id)}/donate`}>{donation}</a></dd></div>}
                {shul.contactHidden && <div><dt>Contact details</dt><dd className="my-shul-empty">Shared with members only.</dd></div>}
                {!shul.contactHidden && !shul.address && !shul.email && !shul.phone && !website && !donation
                    && <div><dt>Contact details</dt><dd className="my-shul-empty">Contact information hasn’t been added yet.</dd></div>}
                </dl>
              </section>
              <section className="my-shul-card" aria-labelledby="shul-schedule-heading">
                <h2 id="shul-schedule-heading">Reading preferences</h2>
                <dl>
                <div><dt>Hebrew Year</dt><dd>{shul.scheduleCalendar?.currentYear ?? settings.hebYear}</dd></div>
                <div><dt>Calendar</dt><dd>{settings.il ? 'Israel' : 'Diaspora'}</dd></div>
                <div><dt>Aliyot</dt><dd>{settings.a}</dd></div>
                <div><dt>Reading Cycle</dt><dd>{settings.triennial.tri ? 'Triennial' : 'Annual'}</dd></div>
                {settings.triennial.tri && <div><dt>Triennial Year</dt><dd>{['First', 'Second', 'Third'][((shul.scheduleCalendar?.currentYear ?? settings.hebYear) + 1) % 3]}</dd></div>}
                <div><dt>Maftir</dt><dd>{settings.triennial.triMaftir ? 'Triennial' : settings.triennial.tradMaftir ? 'Traditional' : 'Disabled'}</dd></div>
                </dl>
              </section>
            </div>
        </main>
    );
}
