# Schedule releases

Shul schedules follow the current Hebrew year automatically. The following
Hebrew year (beginning that fall) opens to the shul's administrators on April 1,
and to the congregation for viewing and registration on July 1. Both boundaries
use midnight in the shul's Communication Settings timezone. No scheduled job or
manual publication is required; the server evaluates release dates on requests.

`GET /api/schedule?shul=ID` includes the current year and, from July onward, the
following year. Administrators of that shul can request `preview=true` to include
the following year from April onward. An explicit `year` never bypasses release
rules. Public registration and starring use the congregation's released calendar,
even when the caller is an administrator.

Shul Management provides a year selector and labels the private preview.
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
