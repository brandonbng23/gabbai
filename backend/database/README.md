# Database

Run with Node.js 24 or newer. The database uses Node's built-in `node:sqlite` module;
there is no separate database server or additional package to install.

```sh
npm run db:init
npm run test:db
npm run test:api
npm run test:auth
npm run test:messages
npm run test:dev
```

The server also initializes the database on startup. The default file is
`data/gabbai.sqlite`, resolved relative to the repository. Set
`GABBAI_DATABASE_PATH` to use a different location. Database files and SQLite
journal files are ignored by Git. Hosting must provide a persistent writable
directory for this file; an ephemeral filesystem will lose saved data.

## Frontend development

```sh
npm run dev
```

This starts the backend on `http://localhost:3000` and Vite on
`http://localhost:5173`. Open the Vite URL. Ctrl+C stops both processes; if either
server exits, the other is stopped too. Frontend changes reload through Vite;
restart the combined command after backend changes. Use `npm run dev:frontend`
or `npm run dev:backend` to run either server separately.

The combined command uses `data/gabbai.dev.sqlite` and creates a Demo Shul and
Demo User on its first run. Subsequent runs keep their saved settings. The normal
`npm start` command continues to use `data/gabbai.sqlite` and serves the built
frontend. `PORT` changes the backend port and the combined command adjusts the
Vite proxy automatically. Frontend flags can be passed as `npm run dev -- --port 5174`.

To use your existing database instead of demo data:

```sh
GABBAI_DATABASE_PATH=./data/gabbai.sqlite npm run dev
```

An explicit database path is never seeded. Optionally set `GABBAI_DEV_USER_ID`
to an existing user UUID to load that profile during local development. This is
an optional local development identity. Real sessions take precedence, and
explicit sign-out suppresses this fallback. User IDs cannot be selected through
query parameters. Development binds the
backend to loopback; browser API requests use the same-origin Vite proxy.

The frontend loads the current user from `/api/me`, reads their assigned shul
from `/api/shuls/:id`, and generates its schedule from saved settings. The user's
membership selects their active shul. The public `/browse` page finds shuls by
code, name, or location and links to their schedule and shul page using the
`shul` URL parameter. These links work without an account and take precedence
over a signed-in user's active shul for public viewing. Browsing does not create
an account, add a membership, or change the account's selected shul. Account
actions continue to require a session and the appropriate membership.
My Shul displays the saved profile and reading preferences. The development
user's first name appears in the greeting. Signed-in guest bookings start blank
so they do not accidentally submit the signed-in profile's email as a guest.

Anonymous guest memory uses the versioned `gabbai.guest.v1` localStorage key.
It remembers guest form details (with an opt-out), confirmation-email preference,
up to 200 successful registration confirmations, up to 200 local stars, and the
12 most recently browsed shuls. `/guest-readings` exposes these confirmations
and stars without an account, with search, date filters, and per-item forgetting.
`/guest-preferences` shows the saved form details and recent shuls with their own
Forget controls, edits the remember-details and confirmation-email preferences,
and has the clear-memory control and accessibility settings. Guests' reading filter and search are restored on
return. A recent shul is dropped automatically when its page returns 404. Data is local to the browser, visible to anyone
using it, and updates across tabs. It does not store credentials, authenticate
the visitor, or authorize cancellation. Forgetting a record never cancels a
registration. Saved confirmations are historical snapshots; public schedule
links provide the current assignments. Blocked or full storage never prevents
registration, and the success screen explains when a local save fails.

Signed-in accounts use separate `gabbai.member.v1.<encoded-user-id>` keys for the
same browser memory. Their guest-booking drafts and email preference are separate
from anonymous guests and other accounts. Successful profile and guest bookings,
loaded profile readings, and account stars have local snapshots; My Readings
remembers its filter and search. Its Local Memory link opens the account's
browser snapshots with the same forget/clear controls. Current bookings, stars,
roles, and memberships still come from authenticated server APIs. Clearing local
memory does not change those server records, and visiting account pages can
cache fresh copies again. Profile snapshots are refreshed only for the selected
community, preserving snapshots from other shuls. No passwords or session tokens
are stored in browser memory, and signing out does not expose another account's
memory through the guest view.

Signed-in stars, message read/trash status, and significant parshiyot are saved in
the browser first and sent to the database in the background. Unsent changes wait
in `gabbai.pending.v1.<encoded-user-id>`, survive reloads, and retry on load, on
focus, when the connection returns, and with increasing delays. A newer change to
the same item replaces the unsent one. Refused changes are undone with a notice.
Each request names its account in `X-Gabbai-User`, and the API returns 401 when a
different account is signed in, so a shared browser cannot apply one person's
changes to another. Registrations, cancellations, sent messages, profiles, roles,
and shul settings still wait for the server's answer.

Preferences supports editing the current user's title, first and last name,
Hebrew name, email, and phone through `PATCH /api/me`. The endpoint uses the
current identity, validates a partial profile update, and rejects changes to
IDs, role, membership, or stored preferences. Duplicate emails return a conflict
without saving any fields. The form includes field/section resets and save
feedback. Sign-in & Security lets the authenticated user set or change a password.
Online registration supports both the current profile and guest details.

## Sign-in and account registration

`/signin` and `/signup` provide email/password access. The navbar links to sign-in,
preferences, and sign-out; protected pages without a user show the sign-in form.
Registration requires a predefined title, first/last name, email, a 12–128 character
password, and a four-letter shul code. Hebrew name and phone are optional. New
accounts always become members of the code's shul, including `DEMO` when seeded.
Existing profiles cannot be claimed just by supplying their email. Existing seeded
users can open Preferences → Sign-in & Security under their trusted development
identity and set a password for their own account. Public email verification,
password-recovery email, and guest-to-member account claiming are not implemented.

On `/signin`, **Sign in to demo** restores access to the existing sample account
after signing out, including when its profile email has been edited. This creates
a normal session without needing a shared password or replacing any saved password.
It is available only during development with the `DEMO` shul's configured sample
identity, or when preview mode is explicitly enabled. Ordinary production deployments
do not offer demo sign-in.

- `POST /api/auth/register`: create the member, password hash, and session atomically.
- `POST /api/auth/signin`: verify email/password, rotate the current session.
- `GET /api/auth/options`: report whether demo sign-in is available.
- `POST /api/auth/demo`: sign in to the configured sample identity in development/preview.
- `POST /api/auth/signout`: revoke the session and suppress demo fallback in this browser.
- `GET /api/auth/password`: report whether the current account has a password.
- `POST /api/auth/password`: set/change the current account's password; changing
  an existing password requires the current password and revokes other sessions.

Version 14 adds `user_credentials`, `user_sessions`, and `auth_attempts`. Passwords
use salted scrypt (`N=32768, r=8, p=3`); raw passwords are never stored or returned.
Sessions use random 256-bit tokens, stored as SHA-256 hashes in SQLite, and expire
after seven days. Cookies are HttpOnly and SameSite=Lax, with Secure enabled
outside development. Deploy production behind HTTPS. With one trusted reverse
proxy terminating TLS, set `GABBAI_TRUST_PROXY=true` so origin checks use HTTPS.
Mutating requests reject cross-site browser origins. Registration and sign-in
attempts are rate-limited with persistent 15-minute buckets; application permissions
always use the current database role and membership for the session user.

The normal development Vite proxy preserves same-origin auth requests and cookies.
The frontend and backend bind to loopback by default. The backend rejects
unexpected Host headers in development, and Vite only serves frontend code,
shared modules, and dependencies. Environment files, SQLite databases, and backend
source are excluded from Vite's file serving. These controls are covered by
`npm run test:dev`.
`npm run dev` keeps its opt-in seed identity for requests without a session cookie;
real sessions override it, including for newly registered members. Production has
no demo fallback unless `GABBAI_PREVIEW_MODE=true` is explicitly configured.
Credentials and sessions persist with the database across restarts. A trusted
operator can provision an existing profile using `hashPassword()` and
`database.setPasswordHash(userId, hash)`; this is never a public user-ID endpoint.

Implementation references: [Node crypto](https://nodejs.org/docs/latest-v24.x/api/crypto.html),
[OWASP session management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html).

## Render preview

The repository's `render.yaml` defines a free Node web service that serves the
built React app and API together. Create a Render Blueprint from this repository
to use it. For an existing Render web service, set these values manually:

| Setting | Value |
| --- | --- |
| Root directory | Repository root (leave blank) |
| Build command | `npm ci` (postinstall installs and builds the frontend) |
| Start command | `npm start` |
| Health check path | `/api/test` |
| `NODE_VERSION` | `24.18.0` |
| `NODE_ENV` | `production` |
| `GABBAI_PREVIEW_MODE` | `true` |
| `GABBAI_TRUST_PROXY` | `true` |
| `GABBAI_DATABASE_PATH` | `./data/gabbai.preview.sqlite` |

Render terminates HTTPS at its reverse proxy. `GABBAI_TRUST_PROXY=true`
lets the API recognize the browser's HTTPS origin; without it, sign-in and other
writes can fail with "This request must come from Gabbai."
`GABBAI_PREVIEW_MODE=true` enables **Sign in to demo** on the sign-in page.
Both flags accept `true` regardless of capitalization or surrounding whitespace.
For a manually configured service, add these variables in Render's Environment
settings and save and deploy; deploying updated source alone does not apply
the repository's Blueprint configuration. After deployment,
`GET /api/auth/options` should return `{"demoAvailable":true}` for the preview.

Preview mode supplies a shared Demo User and Demo Shul so the frontend works
without requiring a sign-in. Records are created at server startup if missing; existing
demo settings are preserved on subsequent starts when the database survives.
Demo contact information is synchronized from `backend/database/demo.mjs` on
startup, including for existing demo records. This synchronization is limited to
the demo user's shul and does not change saved reading settings or user preferences.
The demo user's missing title, Hebrew name, and phone are populated with sample
values. Known dummy member profiles in the demo shul also receive missing Hebrew
names and fictional 202-555-01xx phone numbers. Existing profile values are preserved.
The frontend fetches the saved shul profile on page load, so refresh the page
after updating a profile in the database. Editing the demo seed requires a server
restart (or a Render redeploy) to apply its updated information.
The demo user belongs to its own demo shul; unrelated users are never selected.
The frontend initially displays that user's selected shul. The shul selector
switches among connected shuls, while public links can display another shul
without changing the selected membership.

The preview database is separate from the normal application database. Free
Render services have ephemeral storage, so demo data resets after restarts or
redeploys and is recreated automatically. No persistent disk is needed for this
preview. Preview mode is opt-in; ordinary deployments still require login.
All preview visitors see the same sample profile.

To test this mode locally after `npm run build`:

```sh
NODE_ENV=production GABBAI_PREVIEW_MODE=true npm start
```

Open `http://localhost:3000`. Render supplies its own `PORT`, which the server
already uses while binding to `0.0.0.0`.

## Messaging

Version 16 adds persistent system, shul, and member messaging, private deliveries,
read receipts, and automatic registration confirmations. See
[the messaging API and permissions](../MESSAGING.md) for routes, system invitation
sending, and delivery scope.

## Relationships

Version 37 stores each account's shuls in `shul_memberships`, with a separate
`guest`, `member`, or `admin` role and frozen status for each membership.
Existing users are backfilled automatically. `users.shul_id`, `users.role`, and
`users.frozen` identify the account's selected shul and mirror that membership;
selection is remembered across sessions. Account profile, credentials, picture,
and personal preferences stay shared. Joining or creating another shul preserves
earlier memberships, roles, assignments, and messages.

Use `listShulUsers(shulId)` or `getUser(userId, shulId)` for shul-scoped reads;
`getUser(userId)` returns the selected shul's context. Authorization uses the
selected context. Member lists, reader assignments, messages to members, and
background administrator notifications resolve membership in the owning shul,
independently of which shul a recipient currently views. Removing a membership
or disbanding a shul leaves the account and other memberships intact, selecting
a remaining membership when necessary.

`GET /api/me/shuls` lists the signed-in account's memberships and active shul.
`POST /api/auth/join-shul` accepts `{ shulCode }` to connect and select a shul
as a member. `POST /api/auth/switch-shul` accepts `{ shulId }` and selects only
an existing membership; it cannot change roles. These endpoints require a real
session, and writes retain same-origin checks. A frozen membership can still be
viewed or switched away from, but cannot make changes in that shul. The browser
provides a shul picture menu on the Launchpad. Its Switch Shuls link opens
`/shuls`, a picture-card selector with an Add a Shul connection dialog.

Version 38 adds `shuls.is_private` and `shul_join_requests`. Shuls are public by
default. For a private shul, a valid code only creates a request: `joinShul`
returns `{ pending: true, shulId, shulName }` (HTTP 202), and signing up with the
code creates an account with no shul plus a request. Every active administrator
gets a system message and, when email is available, an email. Active administrators change
the setting with `PATCH /api/shuls/:id/privacy` (`{ isPrivate }`), list requests
with `GET /api/shuls/:id/join-requests`, and answer them with
`POST /api/shuls/:id/join-requests/:userId` (`{ approve }`). Approval adds a
member; it selects the shul only when the person has no other. Requesters see
their requests in `GET /api/me/shuls` and withdraw them with
`DELETE /api/me/join-requests/:shulId`. Administrators can still create member
accounts directly, and existing members are unaffected by the setting.

Private shuls are left out of the public list and search. All of their
`/api/shuls/:id` routes and schedule return 403 with `privateShul: true` to
nonmembers, so guests cannot register. Only the shul picture stays reachable by
its ID. Requests that are waiting when a shul becomes public remain until they are
answered, withdrawn, or the person joins with the code.

Version 39 adds `shuls.guest_access` (`none`, `view`, or `register`) and
`shuls.guest_contact_visible`, both changed through the same privacy route. Guest
access only applies to private shuls and starts at `none`; `view` rejects every
write from nonmembers. Guests of a private shul never receive its join code or
reader names: assigned aliyot carry an `unavailable` placeholder. When contact
details are hidden, nonmembers of any shul receive blank address, phone, email,
website, and event locations, and search neither shows nor matches the address.
Going private hides them unless the administrator chooses otherwise. Schedules
sent to nonmembers never include reader email addresses. `backend/shulAccess.mjs`
holds these rules.

Guest registration requires a predefined title, first name, last name, and email.
Hebrew name is optional; phone is not collected. Titles are shared between the
form and backend in `interfaces/titles.mts`. Guests can be assigned as readers but
have no administrator permissions. Version 7 extends the role constraint while
preserving existing profiles, settings, and reader assignments. Online registration uses `POST /api/shuls/:id/readings/register` with
`{ dateString, desc, aliyah }` for the current profile, or those fields plus
`guest: { title, firstName, lastName, hebrewName?, email }` for a guest. Guest requests
cannot set a user ID or role. Email identifies an existing guest in the same
shul, regardless of later name/title differences or omitted Hebrew names. All
registrations using that normalized email share one user and reading history.
A successful registration replaces the guest's saved title and names with the
latest submitted details without granting account access. An omitted Hebrew name
is preserved; an explicitly blank value clears it. Existing
member/admin emails or profiles from another shul require the associated profile.
Availability checks and guest creation/assignment run in one write transaction;
locked, hidden, missing, or already assigned aliyot cannot be registered.
Responses contain only confirmation, and failed registrations save no changes,
including no profile updates. Member/admin profiles are never overwritten by
guest registration.
Email addresses are normalized and unique across users, regardless of case.
Moving a user to another shul changes this same membership field.

`user_settings` and `shul_settings` have one row per owner. Creating a profile and
its settings is atomic. Foreign keys prevent orphaned records, prevent deleting
a shul that still has users, and remove settings when their owner is deleted.

User information: first name, last name, Hebrew name, email, phone, membership,
role, and title. Shul information: name, website, donation URL, email, phone, and
address. IDs are UUIDs. Profiles and settings have UTC creation/update metadata
(settings record only their update time).

## Usage

```js
import { openDatabase } from './backend/database/index.mjs';
import { getShulSchedule } from './backend/schedule.mjs';

const db = openDatabase();
try {
    const shul = db.createShul({
        name: 'Example Shul',
        settings: { hebYear: 5787, il: false, a: 7 },
    });
    const user = db.createUser({
        shulId: shul.id,
        firstName: 'Josh',
        lastName: 'Cohen',
        email: 'josh@example.com',
    });

    db.updateShulSettings(shul.id, { yontifs: { rh2: false } });
    db.setUserSettings(user.id, { notifications: { email: true } });
    const members = db.listShulUsers(shul.id);
    const userShul = db.getUserShul(user.id);
    const schedule = getShulSchedule(db, shul.id);
} finally {
    db.close();
}
```

Shul settings use the names and defaults from `core/settings.mts`: `hebYear`,
`il`, `a`, `hhRespect`, `yRespect`, `yontifs`, `triennial`, and `specialSeventh`.
Creating a shul requires an explicit active Hebrew year. Partial settings updates
merge nested holiday and triennial values. Unknown keys, incorrect types, aliyot
counts outside 1–7, and conflicting maftir settings are rejected.

User settings start as `{}`. Their product fields have not yet been defined;
`setUserSettings` replaces the entire JSON preferences object. The example
notification preference demonstrates storage only; it does not send email.

`getShul` and `getUser` include their settings. Missing records return `null`;
updates to missing records throw. `updateShul` and `updateUser` modify profile
fields only. `getUserByEmail` and `listShuls` are also available.

`GET /api/schedule?shul=<shul-id>` generates a public reading schedule from the
saved shul settings. An optional `year` query overrides the year for that request
without updating storage. The existing schedule endpoint without a shul retains
the default schedule. It does not return user contact information or preferences.

Profile writes currently use the backend repository, not public HTTP endpoints.
Login, credentials, authorization, registration records, and frontend profile
forms are separate follow-up work. The legacy in-memory `User`, `Admin`, and
`Shul` classes are not automatically persisted.

## Migrations

`PATCH /api/shuls/:id/users` publishes the Users & Permissions section atomically.
Each change has `userId`, `previousRole`, and `role` (`admin`, `member`, or `null`
to discard the association), or a `profile` patch and matching `previousProfile`
values for edited fields. Profile edits support title, first/last/Hebrew name,
email, and phone for members and guests. The pencil opens an editor in normal
page flow beneath that user; its changes join the section log and Publish batch.
The compact editor also previews picture uploads, removals, and resets. Picture
changes use `picture` (PNG data URL or null) and `previousPictureUrl` for stale
change detection, and commit in the same transaction as fields and role changes.
Selecting an image only changes the draft; the saved card updates after Publish.
`GET /api/shuls/:id/users/:userId/profile` provides these six fields only to the
owning shul's admins. Profile edits reject stale values, invalid fields, and email
conflicts atomically with role changes. Only another administrator of the same shul may
promote members, demote administrators, or discard members and guests. Self
changes, guest promotions, admin removals, duplicate users, and stale roles are
rejected. The UI stages changes in the section log until Publish Changes; Reset
restores saved values. Failed batches keep all saved users unchanged.

Version 13 allows a user's `shulId` to be null. Discarding clears this association
and the user's assignments in that shul while preserving their account, profile,
picture, and preferences. Creating a user still requires a valid shul ID or code.

`GET /api/users/:id` supplies the read-only user view at `/userView?user=<id>`.
Only signed-in members and admins from the same shul may access it, including
when the viewed user is a guest. The response contains name, Hebrew name, title,
role, optional picture URL, shul name, and assigned readings with resolved dates
and verse counts. Email, phone, and settings are excluded. The view has no edit
controls or save actions; the eye button in Users & Permissions opens it.

Version 15 records the signed-in booker on guest registrations separately from
the assigned guest reader. `GET /api/me/guest-readings` requires an active session
and returns only that account's guest bookings, including bookings at other shuls.
They appear in My Readings but are never added to the booker's `assignedReadings`
or activity statistics. Admin reassignment clears this attribution. Existing
anonymous bookings remain unlinked; ownership is not inferred from email or name.

Version 26 stores private starred aliyot in `starred_readings`, keyed by user,
shul, date, reading name, and aliyah. `GET /api/me/starred-readings` returns only
the current user's shortlist with resolved reading details. `PUT` and `DELETE`
on the same endpoint accept `{ shulId, dateString, desc, aliyah }` and save or
remove a star idempotently. Saving requires a real aliyah in the user's shul
schedule; removing also works after changing shuls or schedule settings. Stars
appear in the schedule and the My Readings “Starred” filter, never in another
user's profile, shared schedules, assignments, activity statistics, or
registration notifications. Starring does not reserve or register a reading.
Successful profile registration removes the assigned reader's matching star in
the same transaction. Failed registrations and guest registrations preserve all
stars, including the reader's and the booker's stars.

Version 10 introduces persistent, unique shul join codes. Version 11 replaces
numeric codes with four uppercase letters; the demo shul keeps `DEMO`, which is
reserved from automatic allocation. Existing numeric codes are reassigned once.
Version 12 restores `DEMO` using the original demo shul snapshot when its user's
email has changed, preserving edited profiles and other shul codes.
Codes remain unchanged when contact details or settings are edited. The shul
information and administration pages display the code.

`GET /api/shuls/by-code/:code` resolves a code to `{ id, name }`. User creation
can pass `shulCode` instead of `shulId`; the database resolves membership and
rejects unknown codes before creating the user. Codes accept surrounding spaces
and are case-insensitive. Account registration uses this lookup to assign new
members to their shul. Guest reading
registration continues to use the shul from the reading link.

`schema_migrations` tracks applied numbered SQL migrations. Version 1 initializes
the four profile/settings tables. Version 2 adds `shul_initial_versions` and
captures each new shul's initial contact information and settings atomically at
creation. Later saves never replace that snapshot. Existing shuls receive their
current saved values as the earliest available snapshot, marked `migration`;
values overwritten before this migration cannot be reconstructed.

`GET /api/shuls/:id/initial-version` is restricted to that shul's administrator.
The admin form loads the snapshot as unsaved edits; normal profile/settings save
endpoints apply those edits after review. Reset controls instead restore the
latest saved values, either per field, per section, or across the whole form.
Migrations run transactionally and are safe to reopen; do not edit an applied migration.

Version 3 adds `reading_locks`, keyed by shul, reading date/name, and aliyah slot.
Slot 0 stores the whole-reading lock; slots 1–7 are aliyot, 8 is maftir, and 9 is
haftarah. Schedule generation overlays saved locks onto the reading data, with
new readings unlocked by default. Whole-reading locks preserve individual locks
so those choices remain when the reading is unlocked.

`PATCH /api/shuls/:id/readings/lock` accepts `{ dateString, desc, locked, aliyah? }`.
It requires an administrator of that shul and validates that the reading and
optional aliyah exist in its current schedule. Omit `aliyah` to lock the whole
reading. The response contains the updated reading.

The admin UI keeps reading adjustments as local drafts and publishes them with
`PATCH /api/shuls/:id/readings/locks`, accepting `{ changes: [...] }` with the same
fields per change. Every entry is validated before a single transaction saves
the batch; a failed publication saves none of the changes. The response contains
each affected reading once. Reset discards local drafts, and publication updates
the schedule used by the member-facing pages. Search changes do not discard drafts.

Version 27 adds public notes per aliyah in `reading_aliyah_notes`, keyed by shul,
date, reading name, and aliyah. The same admin-only adjustments endpoint accepts
`{ dateString, desc, aliyah, note }`. Notes must be single-line strings of at most
120 characters (expanded from 60 by version 28); surrounding whitespace is
trimmed and an empty note removes it. The version 28 migration preserves existing notes.
Notes publish atomically with other adjustments and may be edited on locked
aliyot. Schedule responses include `aliyahNotes`, indexed like `psukim`, with
empty strings for slots without notes. Notes for hidden slots are retained.
Manage Shul provides Add/Edit note buttons that expand editors below aliyah rows
with character counters, and the public
schedule uses the remaining row space with a two-line display cap. Hovering a
note exposes its full text when narrow screens require truncation.
The editor can apply a note to the same aliyah throughout the current schedule,
or to all visible aliyot of that dated reading. Before publishing, the active
button changes to “Apply only to this aliyah” and restores the other notes to
their prior saved or draft values. Later individual edits are preserved. Reset
and publication clear the bulk-selection state.

Version 6 adds `reading_aliyah_counts`, keyed by shul and reading date/name.
The batch adjustments endpoint also accepts `{ dateString, desc, aliyahCount }`.
An integer from 1 to 7 overrides the schedule rule for that reading; `null`
removes the override. Counts are limited to the available verse ranges, exclude
maftir and haftarah, and persist across schedule rule changes. Saved assignments
and locks for hidden slots are retained. Count changes are applied before
validating other adjustments, allowing newly visible aliyot to receive readers
or locks in the same atomic publication.

Version 8 adds `user_pictures` and `shul_pictures`. Each owner has at most one
PNG stored in SQLite, alongside a version used to refresh browser caches.
Pictures are included in the same database backup and persistence lifecycle as
profiles; no separate uploads directory is needed.

Preferences uploads to `PUT /api/me/picture`; shul administrators upload to
`PUT /api/shuls/:id/picture`. Both accept PNG bytes up to 1 MB and dimensions up
to 1024 × 1024. `DELETE` on those endpoints removes the current picture. User
uploads always target the current identity, and shul uploads require an admin
from that shul. Versioned picture URLs in profiles and reader assignments use
`GET /api/users/:id/picture` or `GET /api/shuls/:id/picture` and can be displayed
on public-facing cards.

The browser accepts PNG, JPG, and WebP source images up to 10 MB, crops the center
to a square, and resizes to 512 × 512. Selection and removal stay as local drafts
until Save Changes or Publish Changes is clicked. Reset restores the saved picture.
The user and shul profile PATCH endpoints accept an optional `picture` value:
a PNG data URL to replace the image, or `null` to remove it. Picture changes and
profile fields commit in one transaction, so failed saves retain the old image
and fields. Missing or unreadable pictures display initials.

Version 9 indexes assignments by user. User profiles and the administrator's
shul-user list expose `assignedReadings`, an array of `{ dateString, desc, aliyah }`
ordered by date, reading name, and aliyah number. The list is derived directly
from `reading_readers`, scoped to the user's current shul. Registration,
reassignment, and removal update it automatically; users without assignments
receive an empty array. Stored assignments to temporarily hidden aliyot remain
associated with the user. This list cannot be edited through profile updates.
The array is always defined, including on schedule reader summaries and core
user profiles. Entries contain only reading identifiers, never nested user
profiles, so serialization stays nonrecursive.
