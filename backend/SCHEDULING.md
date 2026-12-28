# Schedule releases

Shul schedules follow the current Hebrew year automatically. The following
Hebrew year (beginning that fall) opens to the shul's administrators on April 1,
and to the congregation for viewing and registration on July 1 by default. Both boundaries
use midnight in the shul's Communication Settings timezone. No scheduled job or
manual publication is required; the server evaluates release dates on requests.

`GET /api/schedule?shul=ID` includes published years from the current and
following Hebrew year. Administrators of that shul can request `preview=true` to include
the following year from April onward. An explicit `year` never bypasses release
rules. Public registration and starring use the congregation's released calendar,
even when the caller is an administrator.

Shul Management provides a year selector and labels the private preview. Beside
the selector, a compact release summary offers a Change date editor for the
selected year (or the next year when viewing all years). It is stored per shul
and Hebrew year. The earliest allowed date is July 1 of the Gregorian year in
which that Hebrew year begins. This limit is enforced by the date picker,
server validation, and release calculations (including previously stored early
dates). An allowed date at or before the shul's local day publishes immediately.
Later dates keep congregation
viewing and registration closed until the chosen day. Changing this date does
not remove existing registrations or reading adjustments. Future years retain
their July 1 default unless separately changed.

`PATCH /api/shuls/ID/schedule-years/YEAR` accepts `{ "congregationDate": "YYYY-MM-DD" }`
for the current or next year, requires the owning shul's administrator, and
returns refreshed calendar metadata. The default April administrator preview
date remains fixed. Public schedule queries, registration, stars, profiles,
sign-in responses, and nested reader cards all honor the saved publication date.
Reading adjustments, including counts, locks, notes, occasions, and reader
assignments, remain keyed by shul, date, and reading name. July publication
preserves those adjustments. Member profiles, sign-in responses, and embedded
reader cards omit private assignments until publication. Shul-wide reading
preferences apply across years; use Reading Adjustments for individual changes.

`GET /api/shuls/ID` includes `scheduleCalendar` metadata (timezone, local day,
current Hebrew year, and release dates/statuses). The same metadata is available
at `/api/shuls/ID/schedule-years`. The stored `settings.hebYear` remains supported
for existing records and single-year internal generation; it does not control
the rolling calendar's year or bypass release rules. Explicit requests for
previously released years remain available for historical views.

Run `node --test tests/schedule-release.test.mjs` for timezone boundaries,
multi-year rollover, preview authorization, assignment privacy, and preservation
of adjustments through congregation publication.
