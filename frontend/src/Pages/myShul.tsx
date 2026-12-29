import { LoadingSkeleton } from '../Components/loadingSkeleton.tsx';
import { ShulIdentity } from '../Components/shulIdentity.tsx';
import type { Shul } from '../api.js';
import type { User } from '../../../interfaces/user.mts';
import { PrivateShulInfo } from '../Components/privateShulInfo.tsx';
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

export default function MyShul({ shul, user, onConnected, events, eventsLoading, eventsError }: { shul: Shul; user: User | null; onConnected: (user: User) => void; events: ShulEvent[]; eventsLoading: boolean; eventsError: string }): React.JSX.Element {
    const settings = shul.settings;
    const website = publicLink(shul.websiteUrl);
    const donation = publicLink(shul.donationUrl);
    return (
        <main className="my-shul-page">
            <header className="my-shul-header">
                <ShulIdentity name={shul.name} pictureUrl={shul.pictureUrl} code={shul.code} />
                <a className="my-shul-schedule-link" href={`/schedule?${new URLSearchParams({ shul: shul.id })}`}>View reading schedule <span aria-hidden="true">→</span></a>
            </header>
            {!shul.viewerAccess && <section className="my-shul-events" aria-labelledby="my-shul-events-heading">
                <h2 id="my-shul-events-heading">Upcoming events</h2>
                {eventsLoading ? <LoadingSkeleton variant="events" />
                    : eventsError ? <div className="event-feedback" role="alert">{eventsError}</div>
                    : events.some(event => event.date >= localToday()) ? <div className="my-shul-events-grid">
                        {events.filter(event => event.date >= localToday()).map(event => <EventCard key={event.id} event={event} />)}
                    </div> : <div className="event-feedback">No upcoming events have been featured yet.</div>}
            </section>}
            <div className="my-shul-sections">
              {shul.viewerAccess ? <PrivateShulInfo user={user} onConnected={onConnected} />
              : <section className="my-shul-card" aria-labelledby="shul-contact-heading">
                <h2 id="shul-contact-heading">Shul Information</h2>
                <dl>
                
                {shul.torahServiceTime && <div className="shul-info">
                    <svg className="shul-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640"><path d="M568.4 196.5C563.9 207 550 206.3 543.5 196.9C515.7 156.9 477.4 124.7 432.5 104.3C422.1 99.6 418.8 86 428.4 79.7C443.4 69.8 461.4 64 480.7 64C533.3 64 575.9 106.6 575.9 159.2C575.9 172.4 573.2 185 568.3 196.5zM96.5 196.9C90 206.3 76 207 71.6 196.5C66.7 185 64 172.4 64 159.2C64 106.6 106.6 64 159.2 64C178.5 64 196.5 69.8 211.5 79.7C221.1 86 217.8 99.6 207.4 104.3C162.6 124.7 124.3 156.9 96.4 196.9zM454.2 531.4C416.8 559.4 370.3 576 320 576C269.7 576 223.2 559.4 185.9 531.4L150.6 566.6C138.1 579.1 117.8 579.1 105.3 566.6C92.8 554.1 92.8 533.8 105.3 521.3L140.5 486.1C112.6 448.8 96 402.3 96 352C96 228.3 196.3 128 320 128C443.7 128 544 228.3 544 352C544 402.3 527.4 448.8 499.4 486.2L534.6 521.4C547.1 533.9 547.1 554.2 534.6 566.7C522.1 579.2 501.8 579.2 489.3 566.7L454.1 531.5zM344 248C344 234.7 333.3 224 320 224C306.7 224 296 234.7 296 248L296 352C296 358.4 298.5 364.5 303 369L359 425C368.4 434.4 383.6 434.4 392.9 425C402.2 415.6 402.3 400.4 392.9 391.1L343.9 342.1L343.9 248z"/></svg>
                    <div><dt>Torah Service Time</dt><dd>{formatTorahServiceTime(shul.torahServiceDay, shul.torahServiceTime)}</dd></div>
                </div>}
                
                {shul.address && <div className="shul-info">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640"><path d="M128 252.6C128 148.4 214 64 320 64C426 64 512 148.4 512 252.6C512 371.9 391.8 514.9 341.6 569.4C329.8 582.2 310.1 582.2 298.3 569.4C248.1 514.9 127.9 371.9 127.9 252.6zM320 320C355.3 320 384 291.3 384 256C384 220.7 355.3 192 320 192C284.7 192 256 220.7 256 256C256 291.3 284.7 320 320 320z"/></svg>
                    <div><dt>Address</dt><dd>{shul.address}</dd></div>
                </div>}
                
                {shul.phone && <div className="shul-info">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640"><path d="M224.2 89C216.3 70.1 195.7 60.1 176.1 65.4L170.6 66.9C106 84.5 50.8 147.1 66.9 223.3C104 398.3 241.7 536 416.7 573.1C493 589.3 555.5 534 573.1 469.4L574.6 463.9C580 444.2 569.9 423.6 551.1 415.8L453.8 375.3C437.3 368.4 418.2 373.2 406.8 387.1L368.2 434.3C297.9 399.4 241.3 341 208.8 269.3L253 233.3C266.9 222 271.6 202.9 264.8 186.3L224.2 89z"/></svg>
                    <div><dt>Phone</dt><dd><a href={`tel:${shul.phone}`}>{shul.phone}</a></dd></div>
                </div>}
                
                {shul.email && <div className="shul-info">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640"><path d="M320 128C214 128 128 214 128 320C128 426 214 512 320 512C337.7 512 352 526.3 352 544C352 561.7 337.7 576 320 576C178.6 576 64 461.4 64 320C64 178.6 178.6 64 320 64C461.4 64 576 178.6 576 320L576 352C576 405 533 448 480 448C450.7 448 424.4 434.8 406.8 414.1C384 435.1 353.5 448 320 448C249.3 448 192 390.7 192 320C192 249.3 249.3 192 320 192C347.9 192 373.7 200.9 394.7 216.1C400.4 211.1 407.8 208 416 208C433.7 208 448 222.3 448 240L448 352C448 369.7 462.3 384 480 384C497.7 384 512 369.7 512 352L512 320C512 214 426 128 320 128zM384 320C384 284.7 355.3 256 320 256C284.7 256 256 284.7 256 320C256 355.3 284.7 384 320 384C355.3 384 384 355.3 384 320z"/></svg>
                    <div><dt>Email</dt><dd><a href={`mailto:${shul.email}`}>{shul.email}</a></dd></div>
                </div>}
                
                {website && <div className="shul-info">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640"><path d="M451.5 160C434.9 160 418.8 164.5 404.7 172.7C388.9 156.7 370.5 143.3 350.2 133.2C378.4 109.2 414.3 96 451.5 96C537.9 96 608 166 608 252.5C608 294 591.5 333.8 562.2 363.1L491.1 434.2C461.8 463.5 422 480 380.5 480C294.1 480 224 410 224 323.5C224 322 224 320.5 224.1 319C224.6 301.3 239.3 287.4 257 287.9C274.7 288.4 288.6 303.1 288.1 320.8C288.1 321.7 288.1 322.6 288.1 323.4C288.1 374.5 329.5 415.9 380.6 415.9C405.1 415.9 428.6 406.2 446 388.8L517.1 317.7C534.4 300.4 544.2 276.8 544.2 252.3C544.2 201.2 502.8 159.8 451.7 159.8zM307.2 237.3C305.3 236.5 303.4 235.4 301.7 234.2C289.1 227.7 274.7 224 259.6 224C235.1 224 211.6 233.7 194.2 251.1L123.1 322.2C105.8 339.5 96 363.1 96 387.6C96 438.7 137.4 480.1 188.5 480.1C205 480.1 221.1 475.7 235.2 467.5C251 483.5 269.4 496.9 289.8 507C261.6 530.9 225.8 544.2 188.5 544.2C102.1 544.2 32 474.2 32 387.7C32 346.2 48.5 306.4 77.8 277.1L148.9 206C178.2 176.7 218 160.2 259.5 160.2C346.1 160.2 416 230.8 416 317.1C416 318.4 416 319.7 416 321C415.6 338.7 400.9 352.6 383.2 352.2C365.5 351.8 351.6 337.1 352 319.4C352 318.6 352 317.9 352 317.1C352 283.4 334 253.8 307.2 237.5z"/></svg>
                    <div><dt>Website</dt><dd><a href={website}>{website}</a></dd></div>
                </div>}
                
                {donation && <div className="shul-info">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640"><path d="M305 151.1L320 171.8L335 151.1C360 116.5 400.2 96 442.9 96C516.4 96 576 155.6 576 229.1L576 231.7C576 343.9 436.1 474.2 363.1 529.9C350.7 539.3 335.5 544 320 544C304.5 544 289.2 539.4 276.9 529.9C203.9 474.2 64 343.9 64 231.7L64 229.1C64 155.6 123.6 96 197.1 96C239.8 96 280 116.5 305 151.1z"/></svg>
                    <div><dt>Donations</dt><dd><a href={`/api/shuls/${encodeURIComponent(shul.id)}/donate`}>{donation}</a></dd></div>
                </div>}
                
                {shul.contactHidden && <div><dt>Contact details</dt><dd className="my-shul-empty">Shared with members only.</dd></div>}
                
                
                {!shul.contactHidden && !shul.address && !shul.email && !shul.phone && !website && !donation
                    && <div><dt>Contact details</dt><dd className="my-shul-empty">Contact information hasn’t been added yet.</dd></div>}
                </dl>
              </section>}
              <section className="my-shul-card" aria-labelledby="shul-schedule-heading">
                <h2 id="shul-schedule-heading">Reading Preferences</h2>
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
