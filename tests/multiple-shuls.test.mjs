import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { openDatabase } from '../backend/database/index.mjs';
import { createApp } from '../backend/app.mjs';

const profile = (shulId, name, role = 'member') => ({ shulId, firstName: name, lastName: 'Member', email: `${name.toLowerCase()}@example.com`, role });
const booking = { dateString: '2027-01-02', desc: 'Shemot', aliyah: 1 };

test('joining and switching preserve identity, all memberships, roles and shul-specific assignments', t => {
    const db = openDatabase(':memory:'); t.after(() => db.close());
    const first = db.createShul({ name: 'First', settings: { hebYear: 5787 } });
    const second = db.createShul({ name: 'Second', settings: { hebYear: 5787 } });
    const user = db.createUser({ ...profile(first.id, 'Reader', 'admin'), settings: { language: 'he' } });
    db.registerReading(first.id, { ...booking, readerId: user.id }, () => {});
    const connected = db.joinShul(user.id, second.code.toLowerCase());
    assert.equal(connected.id, user.id);
    assert.equal(connected.shulId, second.id);
    assert.equal(connected.role, 'member');
    assert.deepEqual(connected.settings, user.settings);
    assert.equal(db.listMemberships(user.id).length, 2);
    assert.equal(db.listShulUsers(first.id)[0].role, 'admin');
    assert.equal(db.listReadingReaders(first.id)[0].reader.id, user.id, 'Switching cannot hide an existing reader');
    assert.equal(db.listReadingReaders(first.id)[0].reader.role, 'admin');
    assert.deepEqual(connected.assignedReadings, []);
    db.registerReading(second.id, { ...booking, readerId: user.id }, () => {});
    assert.equal(db.listReadingReaders(second.id)[0].reader.role, 'member');
    assert.equal(db.switchShul(user.id, first.id).role, 'admin');
    assert.deepEqual(db.getUser(user.id).assignedReadings, [booking]);
    assert.equal(db.listReadingReaders(second.id)[0].reader.id, user.id);
    assert.throws(() => db.joinShul(user.id, second.code), error => error.status === 409);
    assert.throws(() => db.switchShul(user.id, 'unconnected'), error => error.status === 403);
});

test('freezes, role changes and membership removal affect only the owning shul', t => {
    const db = openDatabase(':memory:'); t.after(() => db.close());
    const first = db.createShul({ name: 'First', settings: { hebYear: 5787 } });
    const second = db.createShul({ name: 'Second', settings: { hebYear: 5787 } });
    const admin = db.createUser(profile(first.id, 'Admin', 'admin'));
    const target = db.createUser(profile(first.id, 'Target'));
    db.joinShul(target.id, second.code);
    db.registerReading(second.id, { ...booking, readerId: target.id }, () => {});
    db.updateShulUsers(first.id, admin.id, [{ userId: target.id, previousRole: 'member', frozen: true, previousFrozen: false }]);
    assert.equal(db.getUser(target.id).frozen, false);
    assert.equal(db.getUser(target.id, first.id).frozen, true);
    assert.equal(db.switchShul(target.id, first.id).frozen, true);
    assert.equal(db.switchShul(target.id, second.id).frozen, false, 'A freeze must not trap a user in that community');
    db.updateShulUsers(first.id, admin.id, [{ userId: target.id, previousRole: 'member', role: 'admin' }]);
    assert.equal(db.getUser(target.id, first.id).role, 'admin');
    assert.equal(db.getUser(target.id).role, 'member');
    db.updateShulUsers(first.id, admin.id, [{ userId: target.id, previousRole: 'admin', role: 'member' }]);
    db.updateShulUsers(first.id, admin.id, [{ userId: target.id, previousRole: 'member', role: null }]);
    assert.equal(db.getUser(target.id, first.id), null);
    assert.equal(db.getUser(target.id).shulId, second.id);
    assert.equal(db.listReadingReaders(second.id)[0].reader.id, target.id);
    assert.equal(db.listMemberships(target.id).length, 1);
});

test('inactive memberships still receive shul messages and administrator reports; disbanding selects a remaining shul', t => {
    const db = openDatabase(':memory:'); t.after(() => db.close());
    const first = db.createShul({ name: 'First', settings: { hebYear: 5787 } });
    const second = db.createShul({ name: 'Second', settings: { hebYear: 5787 } });
    const admin = db.createUser(profile(first.id, 'Admin', 'admin'));
    const otherAdmin = db.createUser(profile(second.id, 'Other', 'admin'));
    const member = db.createUser(profile(first.id, 'Recipient'));
    db.joinShul(member.id, second.code);
    assert.doesNotThrow(() => db.sendShulMessage(admin.id, first.id, { recipientIds: [member.id], subject: 'First shul', body: 'Still connected' }));
    db.updateNotificationSettings(admin.id, first.id, { instantAdminUserId: admin.id });
    db.joinShul(admin.id, second.code);
    assert.ok(db.getNotificationSettings(first.id).dailyReports.some(item => item.userId === admin.id));
    assert.equal(db.needsDailyRoundup(first.id, '2027-01-04'), true);
    assert.equal(db.recordDailyRoundup(first.id, '2027-01-04', 'First shul report', { emailEnabled: true, now: new Date('2027-01-04T12:00:00Z') }), 1);
    const job = db.claimNotificationEmail(new Date('2027-01-04T12:01:00Z'));
    assert.equal(job.to, admin.email, 'Reports use the role in their shul, even while the recipient views another');
    db.disbandShul(second.id, otherAdmin.id, { name: second.name, acknowledgeDeletion: true });
    assert.equal(db.getUser(admin.id).shulId, first.id);
    assert.equal(db.getUser(admin.id).role, 'admin');
    assert.equal(db.getUser(member.id).shulId, first.id);
    assert.equal(db.listMemberships(admin.id).length, 1);
});

test('membership migration backfills existing profiles and connections persist across reopening', t => {
    const directory = mkdtempSync(join(tmpdir(), 'gabbai-memberships-'));
    t.after(() => rmSync(directory, { recursive: true, force: true }));
    const filename = join(directory, 'profiles.sqlite');
    let db = openDatabase(filename);
    const first = db.createShul({ name: 'Existing Shul', settings: { hebYear: 5787 } });
    const user = db.createUser(profile(first.id, 'Existing', 'admin'));
    db.registerReading(first.id, { ...booking, readerId: user.id }, () => {});
    db.close();
    const legacy = new DatabaseSync(filename);
    legacy.exec('DROP TRIGGER users_insert_membership; DROP TRIGGER users_update_membership; DROP TABLE shul_memberships; DELETE FROM schema_migrations WHERE version = 37');
    legacy.close();
    db = openDatabase(filename);
    assert.deepEqual(db.getUser(user.id), { ...user, assignedReadings: [booking] });
    assert.equal(db.listMemberships(user.id)[0].role, 'admin');
    const second = db.createShul({ name: 'New Shul', settings: { hebYear: 5787 } });
    db.joinShul(user.id, second.code);
    db.close();
    db = openDatabase(filename); t.after(() => db.close());
    assert.equal(db.getUser(user.id).shulId, second.id);
    assert.equal(db.listMemberships(user.id).length, 2);
    assert.equal(db.switchShul(user.id, first.id).role, 'admin');
    assert.equal(db.listReadingReaders(first.id)[0].reader.id, user.id);
});

test('membership endpoints require real sessions, enforce membership and isolate admin permissions on switching', async t => {
    const db = openDatabase(':memory:');
    const first = db.createShul({ name: 'First', settings: { hebYear: 5787 } });
    const second = db.createShul({ name: 'Second', settings: { hebYear: 5787 } });
    const third = db.createShul({ name: 'Unconnected', settings: { hebYear: 5787 } });
    const user = db.createUser(profile(first.id, 'Account', 'admin'));
    const token = 'a'.repeat(64);
    db.createSession(user.id, createHash('sha256').update(token).digest('hex'), Date.now() + 60000);
    const server = createApp(db, { development: true, devUserId: user.id }).listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(async () => { await new Promise(resolve => server.close(resolve)); db.close(); });
    const base = `http://127.0.0.1:${server.address().port}`;
    const request = (path, body, headers = {}, authenticated = true) => fetch(base + path, {
        ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}),
        headers: { 'Content-Type': 'application/json', ...(authenticated ? { Cookie: `gabbai_session=${token}` } : {}), ...headers },
    });
    assert.equal((await request('/api/me/shuls', null, {}, false)).status, 401);
    assert.equal((await request('/api/auth/switch-shul', { shulId: first.id }, {}, false)).status, 401);
    assert.equal((await request('/api/auth/join-shul', { shulCode: second.code })).status, 200);
    const choices = await (await request('/api/me/shuls')).json();
    assert.equal(choices.activeShulId, second.id);
    assert.equal(choices.memberships.length, 2);
    assert.equal((await request(`/api/shuls/${second.id}/users`)).status, 403, 'Joining must not inherit admin privileges');
    assert.equal((await request('/api/auth/switch-shul', { shulId: third.id })).status, 403);
    assert.equal((await request('/api/auth/switch-shul', { shulId: first.id, role: 'admin' })).status, 400);
    assert.equal((await request('/api/auth/switch-shul', { shulId: first.id }, { Origin: 'https://foreign.example' })).status, 403);
    assert.equal(db.getUser(user.id).shulId, second.id);
    const response = await request('/api/auth/switch-shul', { shulId: first.id });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).role, 'admin');
    assert.equal((await request(`/api/shuls/${first.id}/users`)).status, 200);
});
