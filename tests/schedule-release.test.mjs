import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { test } from 'node:test';
import { createApp } from '../backend/app.mjs';
import { openDatabase } from '../backend/database/index.mjs';
import { getReleasedShulSchedule } from '../backend/schedule.mjs';
import { scheduleRelease, shulScheduleCalendar } from '../backend/scheduleRelease.mjs';
import { hashPassword } from '../backend/passwords.mjs';

function fixture(t) {
    const db = openDatabase(':memory:');
    t.after(() => db.close());
    const shul = db.createShul({ name: 'Rolling calendar', settings: { hebYear: 5787 } });
    return { db, shul };
}

test('release dates follow the Hebrew year beginning that fall, in the shul timezone', t => {
    const { db, shul } = fixture(t);
    assert.deepEqual(scheduleRelease(5788, '2027-03-31'), {
        year: 5788, previewDate: '2027-04-01', congregationDate: '2027-07-01', status: 'upcoming',
    });
    assert.equal(scheduleRelease(5788, '2027-04-01').status, 'preview');
    assert.equal(scheduleRelease(5788, '2027-06-30').status, 'preview');
    assert.equal(scheduleRelease(5788, '2027-07-01').status, 'published');
    for (const [instant, expected] of [
        ['2027-04-01T03:59:59Z', 'upcoming'], ['2027-04-01T04:00:00Z', 'preview'],
        ['2027-07-01T03:59:59Z', 'preview'], ['2027-07-01T04:00:00Z', 'published'],
    ]) {
        const calendar = shulScheduleCalendar(db, shul.id, new Date(instant));
        assert.equal(calendar.timezone, 'America/New_York');
        assert.equal(calendar.years[1].status, expected);
    }
    const admin = db.createUser({ shulId: shul.id, role: 'admin', firstName: 'Time', lastName: 'Admin', email: 'time@release.test' });
    db.updateNotificationSettings(admin.id, shul.id, { timezone: 'Asia/Jerusalem' });
    assert.equal(shulScheduleCalendar(db, shul.id, new Date('2027-03-31T21:00:00Z')).years[1].status, 'preview');
});

test('schedules roll forward every year without changing saved settings and use unique IDs', t => {
    const { db, shul } = fixture(t);
    for (const [instant, expected] of [
        ['2027-03-31T12:00:00Z', [5787]], ['2027-07-01T12:00:00Z', [5787, 5788]],
        ['2028-01-01T12:00:00Z', [5788]], ['2028-07-01T12:00:00Z', [5788, 5789]],
        ['2029-01-01T12:00:00Z', [5789]],
    ]) {
        const readings = getReleasedShulSchedule(db, shul.id, { now: new Date(instant) });
        assert.deepEqual([...new Set(readings.map(reading => reading.hebrewYear))], expected);
        assert.equal(new Set(readings.map(reading => reading.id)).size, readings.length);
        assert.ok(readings.every(reading => !reading.privatePreview));
        assert.deepEqual(readings.map(reading => reading.dateString), readings.map(reading => reading.dateString).sort());
    }
    assert.equal(db.getShul(shul.id).settings.hebYear, 5787);
});

test('July 1 minimum follows the target year and prevents older overrides from releasing early', t => {
    const { db, shul } = fixture(t);
    const early = scheduleRelease(5788, '2027-06-30', '2027-06-01');
    assert.equal(early.congregationDate, '2027-07-01');
    assert.equal(early.status, 'preview');
    assert.equal(scheduleRelease(5788, '2027-07-01', '2027-06-01').status, 'published');
    assert.throws(() => db.setSchedulePublicationDate(shul.id, 5789, '2027-07-01'), /July 1, 2028/);
    assert.throws(() => db.setSchedulePublicationDate(shul.id, 5789, '2028-06-30'), /July 1, 2028/);
    db.setSchedulePublicationDate(shul.id, 5789, '2028-07-01');
    assert.deepEqual(db.listSchedulePublicationDates(shul.id), [{ year: 5789, congregationDate: '2028-07-01' }]);
});

test('private previews are admin-only; assignments, notes and locks become public on July 1', async t => {
    const db = openDatabase(':memory:');
    const shul = db.createShul({ name: 'Private preview', settings: { hebYear: 5787 } });
    const other = db.createShul({ name: 'Another shul', settings: { hebYear: 5787 } });
    const admin = db.createUser({ shulId: shul.id, firstName: 'Local', lastName: 'Admin', email: 'admin@release.test', role: 'admin' });
    const member = db.createUser({ shulId: shul.id, firstName: 'Local', lastName: 'Member', email: 'member@release.test' });
    const foreign = db.createUser({ shulId: other.id, firstName: 'Foreign', lastName: 'Admin', email: 'foreign@release.test', role: 'admin' });
    const cookies = new Map([admin, member, foreign].map((user, index) => {
        const token = String(index + 1).repeat(64);
        db.createSession(user.id, createHash('sha256').update(token).digest('hex'), Date.now() + 60_000);
        return [user.id, `gabbai_session=${token}`];
    }));
    let now = new Date('2027-03-31T12:00:00Z');
    const app = createApp(db, { development: false, preview: false, clock: () => now });
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(async () => { await new Promise(resolve => server.close(resolve)); db.close(); });
    const request = (path, user = null, method = 'GET', body) => fetch(`http://127.0.0.1:${server.address().port}${path}`, {
        method, headers: { 'Content-Type': 'application/json', ...(user ? { Cookie: cookies.get(user.id) } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const schedulePath = `/api/schedule?shul=${shul.id}`;
    const futurePath = `${schedulePath}&year=5788`;
    assert.equal((await request(`${futurePath}&preview=true`, admin)).status, 404);
    now = new Date('2027-04-01T04:00:00Z');
    for (const viewer of [null, member, foreign]) {
        assert.equal((await request(`${futurePath}&preview=true`, viewer)).status, 403);
        assert.equal((await request(futurePath, viewer)).status, 404);
    }
    assert.equal((await request(`${schedulePath}&year=9999&preview=true`, admin)).status, 404);
    assert.equal((await request(`${schedulePath}&preview=invalid`, admin)).status, 400);
    const previewResponse = await request(`${futurePath}&preview=true`, admin);
    assert.equal(previewResponse.headers.get('cache-control'), 'no-store');
    const preview = await previewResponse.json();
    assert.ok(preview.length > 0 && preview.every(reading => reading.privatePreview && reading.hebrewYear === 5788));
    const reading = preview.find(item => item.desc === 'Bereshit');
    const current = (await (await request(schedulePath)).json()).find(item => item.desc === 'Bereshit');
    const key = { dateString: reading.dateString, desc: reading.desc };
    const changes = [
        { ...key, aliyahCount: 3 },
        { ...key, aliyah: 1, readerId: member.id }, { ...key, aliyah: 3, locked: true },
        { ...key, aliyah: 1, note: 'Private preparation note' }, { ...key, manualOccasions: ['Prepared next year'] },
        { dateString: current.dateString, desc: current.desc, aliyah: 1, readerId: member.id },
    ];
    assert.equal((await request(`/api/shuls/${shul.id}/readings/locks`, admin, 'PATCH', { changes })).status, 200);
    now = new Date('2027-03-31T12:00:00Z');
    assert.equal((await request(`/api/shuls/${shul.id}/readings/lock`, admin, 'PATCH', { ...key, aliyah: 2, locked: true })).status, 404);
    now = new Date('2027-04-01T04:00:00Z');
    for (const viewer of [null, member, admin]) {
        const body = { ...key, aliyah: 2, ...(viewer ? {} : { guest: { title: 'Mr.', firstName: 'Guest', lastName: 'Reader', hebrewName: '', email: 'guest@release.test' } }) };
        assert.equal((await request(`/api/shuls/${shul.id}/readings/register`, viewer, 'POST', body)).status, 404);
    }
    assert.equal((await request('/api/me/starred-readings', member, 'PUT', { shulId: shul.id, ...key, aliyah: 2 })).status, 404);
    const publicReadings = await (await request(schedulePath)).json();
    assert.ok(publicReadings.every(item => item.hebrewYear === 5787));
    const assigned = publicReadings.find(item => item.desc === current.desc && item.dateString === current.dateString).readers[0];
    assert.equal(assigned.assignedReadings.length, 1, 'Nested reader cards cannot reveal private assignments');
    assert.equal((await (await request('/api/me', member)).json()).assignedReadings.length, 1);
    const profile = await (await request(`/api/users/${member.id}`, member)).json();
    assert.equal(profile.assignedReadingCount, 1);
    assert.equal(profile.assignedReadings.length, 1);
    await db.setPasswordHash(member.id, await hashPassword('Release schedule password!'));
    const signedIn = await request('/api/auth/signin', null, 'POST', { email: member.email, password: 'Release schedule password!' });
    assert.equal(signedIn.status, 200);
    cookies.set(member.id, signedIn.headers.get('set-cookie').split(';')[0]);
    assert.equal((await signedIn.json()).assignedReadings.length, 1, 'Sign-in responses must also hide private assignments');
    now = new Date('2027-07-01T03:59:59Z');
    assert.equal((await request(futurePath)).status, 404);
    now = new Date('2027-07-01T04:00:00Z');
    const published = await (await request(futurePath)).json();
    const saved = published.find(item => item.dateString === key.dateString && item.desc === key.desc);
    assert.equal(saved.privatePreview, false);
    assert.equal(saved.aliyahCount, 3);
    assert.equal(saved.readers[0].id, member.id);
    assert.equal(saved.lockedArr[2], true);
    assert.equal(saved.aliyahNotes[0], 'Private preparation note');
    assert.deepEqual(saved.manualOccasions, ['Prepared next year']);
    assert.equal((await request(`/api/shuls/${shul.id}/readings/register`, member, 'POST', { ...key, aliyah: 2 })).status, 201);
    assert.equal((await (await request('/api/me', member)).json()).assignedReadings.length, 3);
});

test('custom publication dates persist per shul and year, validate calendar days, and survive reopening', async t => {
    const { mkdtempSync, rmSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const directory = mkdtempSync(join(tmpdir(), 'schedule-publication-'));
    const path = join(directory, 'calendar.sqlite');
    let db = openDatabase(path);
    t.after(() => { db.close(); rmSync(directory, { recursive: true, force: true }); });
    const shul = db.createShul({ name: 'Custom publication', settings: { hebYear: 5787 } });
    const other = db.createShul({ name: 'Other publication', settings: { hebYear: 5787 } });
    for (const date of ['2027-02-29', '2027-13-01', '2027-06-31', 'invalid', '2027-6-01', '2027-06-30', '2026-07-01', null, 2027])
        assert.throws(() => db.setSchedulePublicationDate(shul.id, 5788, date), TypeError);
    assert.deepEqual(db.listSchedulePublicationDates(shul.id), []);
    db.setSchedulePublicationDate(shul.id, 5788, '2027-08-01');
    db.close();
    db = openDatabase(path);
    assert.deepEqual(db.listSchedulePublicationDates(shul.id), [{ year: 5788, congregationDate: '2027-08-01' }]);
    const now = new Date('2027-07-15T12:00:00Z');
    assert.equal(shulScheduleCalendar(db, shul.id, now).years[1].status, 'preview');
    assert.equal(shulScheduleCalendar(db, other.id, now).years[1].status, 'published');
    assert.equal(shulScheduleCalendar(db, shul.id, new Date('2028-06-01T12:00:00Z')).years[1].congregationDate, '2028-07-01');
    db.setSchedulePublicationDate(other.id, 5788, '2027-07-01');
    const admin = db.createUser({ shulId: shul.id, firstName: 'Owner', lastName: 'Admin', email: 'owner@publication.test', role: 'admin' });
    db.disbandShul(shul.id, admin.id, { name: shul.name, acknowledgeDeletion: true });
    assert.deepEqual(db.listSchedulePublicationDates(shul.id), []);
    assert.deepEqual(db.listSchedulePublicationDates(other.id), [{ year: 5788, congregationDate: '2027-07-01' }]);
});

test('publication settings enforce admin ownership and control schedules, registration and assignment privacy', async t => {
    const db = openDatabase(':memory:');
    const shul = db.createShul({ name: 'Release controls', settings: { hebYear: 5787 } });
    const other = db.createShul({ name: 'Other controls', settings: { hebYear: 5787 } });
    const admin = db.createUser({ shulId: shul.id, firstName: 'Release', lastName: 'Admin', email: 'control-admin@release.test', role: 'admin' });
    const member = db.createUser({ shulId: shul.id, firstName: 'Release', lastName: 'Member', email: 'control-member@release.test' });
    const foreign = db.createUser({ shulId: other.id, firstName: 'Other', lastName: 'Admin', email: 'control-other@release.test', role: 'admin' });
    const cookies = new Map([admin, member, foreign].map((user, index) => {
        const token = String(index + 4).repeat(64);
        db.createSession(user.id, createHash('sha256').update(token).digest('hex'), Date.now() + 120_000);
        return [user.id, `gabbai_session=${token}`];
    }));
    let now = new Date('2027-05-31T12:00:00Z');
    const server = createApp(db, { development: false, preview: false, clock: () => now }).listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(async () => { await new Promise(resolve => server.close(resolve)); db.close(); });
    const request = (path, user = null, method = 'GET', body) => fetch(`http://127.0.0.1:${server.address().port}${path}`, {
        method, headers: { 'Content-Type': 'application/json', ...(user ? { Cookie: cookies.get(user.id) } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const publication = `/api/shuls/${shul.id}/schedule-years/5788`;
    const save = (date, user = admin) => request(publication, user, 'PATCH', { congregationDate: date });
    assert.equal((await save('2027-07-01', null)).status, 401);
    assert.equal((await save('2027-07-01', member)).status, 403);
    assert.equal((await save('2027-07-01', foreign)).status, 403);
    assert.equal((await request(`/api/shuls/${shul.id}/schedule-years/5789`, admin, 'PATCH', { congregationDate: '2028-06-01' })).status, 400);
    for (const date of ['2027-02-29', '2027-06-30', '2026-07-01', '', null]) assert.equal((await save(date)).status, 400);
    assert.equal((await request(publication, admin, 'PATCH', { congregationDate: '2027-07-01', unknown: true })).status, 400);
    assert.deepEqual(db.listSchedulePublicationDates(shul.id), []);
    const response = await save('2027-07-01');
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal((await response.json()).years[1].congregationDate, '2027-07-01');
    const schedulePath = `/api/schedule?shul=${shul.id}&year=5788`;
    now = new Date('2027-07-01T03:59:59Z');
    assert.equal((await request(schedulePath)).status, 404);
    now = new Date('2027-07-01T04:00:00Z');
    const readings = await (await request(schedulePath)).json();
    const reading = readings.find(item => item.desc === 'Bereshit');
    const key = { dateString: reading.dateString, desc: reading.desc, aliyah: 1 };
    assert.equal(reading.privatePreview, false);
    assert.equal((await request(`/api/shuls/${shul.id}/readings/register`, member, 'POST', key)).status, 201);
    assert.equal((await request('/api/me/starred-readings', member, 'PUT', { shulId: shul.id, ...key, aliyah: 2 })).status, 200);
    assert.equal((await (await request('/api/me', member)).json()).assignedReadings.length, 1);
    await save('2027-08-01');
    now = new Date('2027-07-15T12:00:00Z');
    assert.equal((await request(schedulePath)).status, 404, 'The explicit-year route must honor a later custom date');
    const privateReading = (await (await request(`${schedulePath}&preview=true`, admin)).json()).find(item => item.desc === reading.desc);
    assert.equal(privateReading.congregationReleaseDate, '2027-08-01');
    assert.equal(privateReading.privatePreview, true);
    assert.equal(privateReading.readers[0].id, member.id);
    assert.equal((await (await request('/api/me', member)).json()).assignedReadings.length, 0);
    assert.deepEqual(await (await request('/api/me/starred-readings', member)).json(), []);
    assert.equal((await (await request(`/api/users/${member.id}`, member)).json()).assignedReadingCount, 0);
    assert.equal((await request(`/api/shuls/${shul.id}/readings/register`, member, 'POST', { ...key, aliyah: 2 })).status, 404);
    now = new Date('2027-08-01T03:59:59Z');
    assert.equal((await request(schedulePath)).status, 404);
    now = new Date('2027-08-01T04:00:00Z');
    assert.equal((await request(schedulePath)).status, 200);
    assert.equal((await (await request('/api/me', member)).json()).assignedReadings.length, 1);
    assert.equal((await request(`/api/shuls/${shul.id}/readings/register`, member, 'POST', { ...key, aliyah: 2 })).status, 201);
    now = new Date('2027-03-31T12:00:00Z');
    assert.equal((await request(schedulePath)).status, 404);
    const tooEarly = await save('2027-03-31');
    assert.equal(tooEarly.status, 400);
    assert.match((await tooEarly.json()).error, /July 1, 2027/);
    assert.equal(db.listSchedulePublicationDates(shul.id)[0].congregationDate, '2027-08-01');
    assert.equal((await request(schedulePath)).status, 404);
});
