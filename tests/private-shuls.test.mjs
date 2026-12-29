import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { openDatabase } from '../backend/database/index.mjs';
import { createApp } from '../backend/app.mjs';

const person = (shulId, firstName, role = 'member') => ({ shulId, firstName, lastName: 'Person', email: `${firstName.toLowerCase()}@example.com`, role });

function community(t) {
    const db = openDatabase(':memory:'); t.after(() => db.close());
    const shul = db.createShul({ name: 'Hidden Community', address: 'Brooklyn', settings: { hebYear: 5787 } });
    const other = db.createShul({ name: 'Open Community', settings: { hebYear: 5787 } });
    const admin = db.createUser(person(shul.id, 'Admin', 'admin'));
    const member = db.createUser(person(shul.id, 'Member'));
    const outsider = db.createUser(person(other.id, 'Outsider'));
    return { db, shul, other, admin, member, outsider };
}

test('a private shul needs both its code and an administrator’s approval', t => {
    const { db, shul, other, admin, member, outsider } = community(t);
    assert.equal(shul.isPrivate, false);
    for (const actor of [member, outsider]) assert.throws(() => db.setShulPrivacy(shul.id, actor.id, true), error => error.status === 403);
    assert.throws(() => db.setShulPrivacy(shul.id, admin.id, 'yes'), TypeError);
    assert.equal(db.setShulPrivacy(shul.id, admin.id, true).isPrivate, true);
    assert.equal(db.updateShul(shul.id, { name: 'Renamed' }).isPrivate, true, 'Other edits keep the setting');
    assert.throws(() => db.joinShul(outsider.id, 'QQQQ'), TypeError);

    const joined = db.joinShul(outsider.id, shul.code);
    assert.deepEqual(joined, { pending: true, shulId: shul.id, shulName: 'Renamed' });
    db.joinShul(outsider.id, shul.code);
    assert.equal(db.getUser(outsider.id, shul.id), null);
    assert.throws(() => db.switchShul(outsider.id, shul.id), error => error.status === 403);
    assert.equal(db.listShulJoinRequests(shul.id, admin.id).length, 1, 'Asking twice keeps one request');
    assert.equal(db.getUserMessageCounts(admin.id).all, 1, 'Administrators are notified once');
    for (const actor of [member, outsider]) {
        assert.throws(() => db.listShulJoinRequests(shul.id, actor.id), error => error.status === 403);
        assert.throws(() => db.decideJoinRequest(shul.id, actor.id, outsider.id, true), error => error.status === 403);
    }

    assert.equal(db.decideJoinRequest(shul.id, admin.id, outsider.id, false), null);
    assert.equal(db.getUser(outsider.id, shul.id), null);
    assert.throws(() => db.decideJoinRequest(shul.id, admin.id, outsider.id, true), error => error.status === 404);

    db.joinShul(outsider.id, shul.code);
    assert.equal(db.decideJoinRequest(shul.id, admin.id, outsider.id, true).role, 'member');
    assert.equal(db.getUser(outsider.id).shulId, other.id, 'Approval does not switch the shul someone is using');
    assert.equal(db.switchShul(outsider.id, shul.id).shulId, shul.id);
    assert.deepEqual(db.listUserJoinRequests(outsider.id), []);
});

test('requests can be withdrawn, end when a public shul is joined, and are removed on disband', t => {
    const { db, shul, admin, outsider } = community(t);
    db.setShulPrivacy(shul.id, admin.id, true);
    db.joinShul(outsider.id, shul.code);
    assert.equal(db.cancelJoinRequest(outsider.id, shul.id), true);
    assert.throws(() => db.decideJoinRequest(shul.id, admin.id, outsider.id, true), error => error.status === 404);
    db.joinShul(outsider.id, shul.code);
    db.setShulPrivacy(shul.id, admin.id, false);
    assert.equal(db.listShulJoinRequests(shul.id, admin.id).length, 1, 'Going public never admits people by itself');
    assert.equal(db.joinShul(outsider.id, shul.code).shulId, shul.id);
    assert.deepEqual(db.listShulJoinRequests(shul.id, admin.id), []);
    db.setShulPrivacy(shul.id, admin.id, true);
    const { shulId, role, ...lateProfile } = person(null, 'Late');
    const late = db.createAccount({ ...lateProfile, shulCode: shul.code }, 'hash', 'token', Date.now() + 1000);
    assert.equal(late.shulId, null);
    assert.equal(db.listUserJoinRequests(late.id).length, 1);
    db.disbandShul(shul.id, admin.id, { name: shul.name, acknowledgeDeletion: true });
    assert.deepEqual(db.listUserJoinRequests(late.id), []);
});

test('the API hides private shuls, blocks nonmembers, and completes signup through approval', async t => {
    const { db, shul, other, admin, member, outsider } = community(t);
    const server = createApp(db, { development: false, preview: false }).listen(0, '127.0.0.1');
    t.after(() => server.close()); await once(server, 'listening');
    const origin = `http://127.0.0.1:${server.address().port}`;
    const session = user => {
        const token = createHash('sha256').update(user.id).digest('hex');
        db.createSession(user.id, createHash('sha256').update(token).digest('hex'), Date.now() + 3600000);
        return `gabbai_session=${token}`;
    };
    const cookies = { admin: session(admin), member: session(member), outsider: session(outsider) };
    const call = (path, { cookie, method = 'GET', body } = {}) => fetch(origin + path, { method, redirect: 'manual',
        headers: { Origin: origin, ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
    const base = `/api/shuls/${shul.id}`;

    assert.equal((await call(base)).status, 200);
    assert.equal((await call(`${base}/privacy`, { method: 'PATCH', body: { isPrivate: true } })).status, 401);
    assert.equal((await call(`${base}/privacy`, { method: 'PATCH', cookie: cookies.member, body: { isPrivate: true } })).status, 403);
    const saved = await call(`${base}/privacy`, { method: 'PATCH', cookie: cookies.admin, body: { isPrivate: true } });
    assert.equal(saved.status, 200); assert.equal((await saved.json()).isPrivate, true);

    assert.deepEqual((await (await call('/api/shuls')).json()).map(item => item.id), [other.id]);
    assert.deepEqual(await (await call('/api/shuls/search?q=hidden')).json(), []);
    const found = await (await call(`/api/shuls/by-code/${shul.code}`)).json();
    assert.deepEqual(found, { id: shul.id, name: shul.name, isPrivate: true });
    for (const cookie of [undefined, cookies.outsider]) {
        for (const path of [base, `/api/SHULS/${shul.id}/`, `${base}/events`, `${base}/schedule-years`, `${base}/donate`, `${base}/notification-policy`, `/api/schedule?shul=${shul.id}`]) {
            const response = await call(path, { cookie });
            assert.equal(response.status, 403, path);
            assert.equal((await response.text()).includes(shul.code), false);
        }
        assert.equal((await call(`${base}/readings/register`, { cookie, method: 'POST', body: { dateString: '2027-01-02', desc: 'Shemot', aliyah: 1,
            guest: { title: 'Mr.', firstName: 'A', lastName: 'B', email: 'guest@example.com' } } })).status, 403);
    }
    for (const path of [base, `${base}/events`, `/api/schedule?shul=${shul.id}`]) assert.equal((await call(path, { cookie: cookies.member })).status, 200, path);

    const pending = await call('/api/auth/join-shul', { method: 'POST', cookie: cookies.outsider, body: { shulCode: shul.code } });
    assert.equal(pending.status, 202); assert.equal((await pending.json()).pending, true);
    assert.equal((await call(base, { cookie: cookies.outsider })).status, 403, 'A pending request gives no access');
    assert.equal((await (await call('/api/me/shuls', { cookie: cookies.outsider })).json()).requests[0].shulId, shul.id);
    assert.equal((await call(`/api/me/join-requests/${shul.id}`, { method: 'DELETE' })).status, 401);
    assert.equal((await call(`/api/me/join-requests/${shul.id}`, { method: 'DELETE', cookie: cookies.outsider })).status, 204);

    const signup = await call('/api/auth/register', { method: 'POST', body: { title: 'Mr.', firstName: 'New', lastName: 'Comer',
        email: 'new@example.com', password: 'a long password', shulCode: shul.code } });
    assert.equal(signup.status, 201);
    const created = await signup.json(); assert.equal(created.shulId, null);
    const cookie = signup.headers.get('set-cookie').split(';')[0];
    assert.equal((await call(base, { cookie })).status, 403);
    assert.equal((await call(`${base}/join-requests`, { cookie: cookies.member })).status, 403);
    const requests = await (await call(`${base}/join-requests`, { cookie: cookies.admin })).json();
    assert.deepEqual(requests.map(item => item.userId), [created.id]);
    assert.equal((await call(`${base}/join-requests/${created.id}`, { method: 'POST', cookie: cookies.member, body: { approve: true } })).status, 403);
    const approved = await call(`${base}/join-requests/${created.id}`, { method: 'POST', cookie: cookies.admin, body: { approve: true } });
    assert.equal(approved.status, 200); assert.equal((await approved.json()).user.role, 'member');
    assert.equal(db.getUser(created.id).shulId, shul.id, 'Someone with no shul goes straight to the one that approved them');
    assert.equal((await call(base, { cookie })).status, 200);
});

test('administrators are emailed once a day about each person asking to join', t => {
    const { db, shul, admin, member, outsider } = community(t);
    const second = db.createUser(person(shul.id, 'Second', 'admin'));
    db.setShulPrivacy(shul.id, admin.id, true);
    const now = new Date('2026-11-04T15:00:00Z'); // A Wednesday
    const options = { emailEnabled: true, now };
    const drain = at => { const jobs = []; for (let job; (job = db.claimNotificationEmail(at));) if (!job.skipped) jobs.push(job); return jobs; };

    db.joinShul(outsider.id, shul.code, options);
    db.joinShul(outsider.id, shul.code, options);
    const jobs = drain(now);
    assert.deepEqual(jobs.map(job => job.to).sort(), [admin.email, second.email].sort(), 'Only administrators, and only once');
    assert.ok(!jobs.some(job => job.to === member.email));
    assert.equal(jobs[0].subject, 'New request to join your shul');
    assert.match(jobs[0].text, /Outsider Person \(outsider@example\.com\) asked to join Hidden Community/);

    db.cancelJoinRequest(outsider.id, shul.id);
    db.joinShul(outsider.id, shul.code, options);
    assert.deepEqual(drain(now), [], 'Asking again the same day sends nothing more');
    db.cancelJoinRequest(outsider.id, shul.id);
    const tomorrow = new Date('2026-11-05T15:00:00Z');
    db.joinShul(outsider.id, shul.code, { emailEnabled: true, now: tomorrow });
    assert.equal(drain(tomorrow).length, 2);
    db.cancelJoinRequest(outsider.id, shul.id);

    const friday = new Date('2026-11-06T15:00:00Z');
    const sunday = new Date('2026-11-08T15:00:00Z');
    db.joinShul(outsider.id, shul.code, { emailEnabled: true, now: friday });
    assert.deepEqual(drain(friday), [], 'Emails wait through Shabbat');
    db.decideJoinRequest(shul.id, admin.id, outsider.id, true);
    assert.deepEqual(drain(sunday), [], 'An answered request is not emailed afterwards');

    const { shulId, role, ...profile } = person(null, 'Signup');
    db.createAccount({ ...profile, shulCode: shul.code }, 'hash', 'token', Date.now() + 1000, { emailEnabled: true, now: sunday });
    assert.equal(drain(sunday).length, 2, 'Signing up with a private code also notifies administrators');
});

test('join and signup requests queue email through the API when email is available', async t => {
    const { db, shul, admin, outsider } = community(t);
    db.setShulPrivacy(shul.id, admin.id, true);
    const app = createApp(db, { development: false, preview: false });
    app.locals.mailer = { enabled: true, send: async () => ({ status: 'accepted', id: 'test' }) };
    const server = app.listen(0, '127.0.0.1');
    t.after(() => server.close()); await once(server, 'listening');
    const origin = `http://127.0.0.1:${server.address().port}`;
    const token = 'a'.repeat(64);
    db.createSession(outsider.id, createHash('sha256').update(token).digest('hex'), Date.now() + 3600000);
    const post = (path, body, cookie) => fetch(origin + path, { method: 'POST', body: JSON.stringify(body),
        headers: { Origin: origin, 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) } });
    assert.equal((await post('/api/auth/join-shul', { shulCode: shul.code }, `gabbai_session=${token}`)).status, 202);
    assert.equal((await post('/api/auth/register', { title: 'Mr.', firstName: 'New', lastName: 'Comer',
        email: 'new@example.com', password: 'a long password', shulCode: shul.code })).status, 201);
    const weekday = new Date('2030-01-02T15:00:00Z');
    assert.equal(db.claimNotificationEmail(weekday).to, admin.email);
    assert.match(db.claimNotificationEmail(weekday).text, /New Comer/);
    assert.equal(db.claimNotificationEmail(weekday), null);
});

test('private shuls choose what guests can do without revealing readers, contact details, or the join code', async t => {
    const { db, shul, admin, member, outsider } = community(t);
    db.updateShul(shul.id, { phone: '555-0100', email: 'office@example.com', websiteUrl: 'https://hidden.example.com', donationUrl: 'https://give.example.com/' });
    const event = db.createShulEvent(shul.id, admin.id, { name: 'Kiddush', date: '2030-01-05', time: '12:00', location: '1 Secret Street', registrationLink: 'https://rsvp.example.com/', details: '' });
    const server = createApp(db, { development: false, preview: false }).listen(0, '127.0.0.1');
    t.after(() => server.close()); await once(server, 'listening');
    const origin = `http://127.0.0.1:${server.address().port}`;
    const session = user => {
        const token = createHash('sha256').update(`guest-${user.id}`).digest('hex');
        db.createSession(user.id, createHash('sha256').update(token).digest('hex'), Date.now() + 3600000);
        return `gabbai_session=${token}`;
    };
    const cookies = { admin: session(admin), member: session(member), outsider: session(outsider) };
    const call = (path, { cookie, method = 'GET', body } = {}) => fetch(origin + path, { method,
        headers: { Origin: origin, ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
    const json = async (...args) => (await call(...args)).json();
    const base = `/api/shuls/${shul.id}`;
    const schedule = `/api/schedule?shul=${shul.id}`;
    const setPrivacy = body => call(`${base}/privacy`, { method: 'PATCH', cookie: cookies.admin, body });

    const readings = await json(schedule, { cookie: cookies.member });
    const reading = readings.findLast(item => !item.locked && !item.lockedArr[0] && !item.lockedArr[1]);
    const slot = { dateString: reading.dateString, desc: reading.desc };
    const find = list => list.find(item => item.dateString === slot.dateString && item.desc === slot.desc);
    assert.equal((await call(`${base}/readings/register`, { method: 'POST', cookie: cookies.member, body: { ...slot, aliyah: 1 } })).status, 201);
    const guest = (aliyah, email) => ({ method: 'POST', body: { ...slot, aliyah, guest: { title: 'Mr.', firstName: 'Visiting', lastName: 'Guest', email } } });

    // Public shuls keep reader names, but never send reader emails to nonmembers.
    for (const cookie of [undefined, cookies.outsider]) {
        const reader = find(await json(schedule, { cookie })).readers[0];
        assert.equal(reader.firstName, 'Member'); assert.equal('email' in reader, false);
    }
    assert.equal(find(await json(schedule, { cookie: cookies.member })).readers[0].email, member.email);
    assert.equal((await json(base)).address, 'Brooklyn');
    assert.equal((await json('/api/shuls/search?q=brooklyn')).length, 1);
    assert.equal((await setPrivacy({ isPrivate: false, guestContactVisible: false })).status, 200);
    assert.deepEqual(await json('/api/shuls/search?q=brooklyn'), [], 'A hidden address cannot be found by searching for it');
    assert.equal((await json('/api/shuls/search?q=hidden'))[0].address, '');
    assert.equal((await json(base)).address, '');
    await setPrivacy({ isPrivate: false, guestContactVisible: true });

    const follow = (path, cookie) => fetch(origin + base + path, { redirect: 'manual', headers: cookie ? { Cookie: cookie } : {} });
    const links = ['/donate', `/events/${event.id}/register`];
    assert.equal((await json(base)).donationUrl, 'https://give.example.com/');
    assert.equal((await json(`${base}/events`)).length, 1);
    for (const link of links) assert.equal((await follow(link)).status, 302, 'Public shuls share links with guests');

    const closed = await (await setPrivacy({ isPrivate: true })).json();
    assert.equal(closed.guestAccess, 'none'); assert.equal(closed.guestContactVisible, false, 'Going private hides contact details');
    assert.equal((await call(base)).status, 403);
    assert.equal((await setPrivacy({ isPrivate: true, guestAccess: 'everything' })).status, 400);
    assert.equal((await call(`${base}/privacy`, { method: 'PATCH', cookie: cookies.member, body: { isPrivate: true, guestAccess: 'view' } })).status, 403);

    assert.equal((await setPrivacy({ isPrivate: true, guestAccess: 'view' })).status, 200);
    assert.deepEqual(await json('/api/shuls/search?q=hidden'), [], 'Allowing guests does not list the shul');
    for (const cookie of [undefined, cookies.outsider]) {
        const profile = await json(base, { cookie });
        assert.equal(profile.viewerAccess, 'view'); assert.equal(profile.contactHidden, true);
        for (const field of ['address', 'phone', 'email', 'websiteUrl', 'donationUrl', 'code']) assert.equal(profile[field], '', field);
        assert.deepEqual(await json(`${base}/events`, { cookie }), []);
        for (const link of links) assert.equal((await follow(link, cookie)).status, 403);
        const text = await (await call(schedule, { cookie })).text();
        for (const secret of [member.id, member.email]) assert.equal(text.includes(secret), false);
        const [taken, open] = find(JSON.parse(text)).readers;
        assert.equal(taken.unavailable, true); assert.equal(taken.firstName, 'Unavailable'); assert.equal(open, null);
        assert.equal((await call(`${base}/readings/register`, { cookie, ...guest(2, 'view@example.com') })).status, 403);
        assert.ok((await call(`${base}/users`, { cookie })).status >= 401);
    }
    assert.equal((await json(base, { cookie: cookies.member })).address, 'Brooklyn');
    assert.equal((await json(`${base}/events`, { cookie: cookies.member }))[0].location, '1 Secret Street');
    assert.equal((await json(base, { cookie: cookies.member })).donationUrl, 'https://give.example.com/');
    for (const link of links) assert.equal((await follow(link, cookies.member)).status, 302);

    await setPrivacy({ isPrivate: true, guestAccess: 'register', guestContactVisible: true });
    const shown = await json(base);
    assert.equal(shown.address, 'Brooklyn'); assert.equal(shown.code, '', 'The join code always stays hidden');
    assert.equal(shown.donationUrl, ''); assert.deepEqual(await json(`${base}/events`), [], 'Sharing contact details does not share events or donations');
    assert.equal((await call(`${base}/readings/register`, guest(2, 'visit@example.com'))).status, 201);
    assert.equal((await call(`${base}/readings/register`, guest(1, 'visit@example.com'))).status, 409);
    const visitor = db.getUserByEmail('visit@example.com');
    await setPrivacy({ isPrivate: true, guestAccess: 'none' });
    assert.equal((await call(base, { cookie: session(visitor) })).status, 403, 'Registering as a guest is not membership');
});
