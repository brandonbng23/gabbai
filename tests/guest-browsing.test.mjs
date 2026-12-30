import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { createApp } from '../backend/app.mjs';
import { openDatabase } from '../backend/database/index.mjs';

test('anonymous guests can find shuls and read their schedules and pages without an account or membership', async t => {
    const db = openDatabase(':memory:');
    const shul = db.createShul({ name: 'Public Community', address: 'Brooklyn', settings: { hebYear: 5787 } });
    const admin = db.createUser({ shulId: shul.id, firstName: 'Existing', lastName: 'Admin', email: 'existing@example.com', role: 'admin' });
    const server = createApp(db, { development: false, preview: false, clock: () => new Date('2026-12-28T12:00:00Z') }).listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(async () => { await new Promise(resolve => server.close(resolve)); db.close(); });
    const base = `http://127.0.0.1:${server.address().port}`;
    const get = async path => {
        const response = await fetch(base + path);
        assert.equal(response.headers.get('set-cookie'), null, 'Browsing must not establish an account session');
        return response;
    };
    for (const path of ['/home', '/home/', '/browse', '/browse/', '/guest-readings', '/guest-readings/', '/guest-preferences', '/guest-preferences/', `/schedule?shul=${shul.id}`, `/shul?shul=${shul.id}`]) {
        const response = await get(path);
        assert.equal(response.status, 200, path);
        assert.match(response.headers.get('content-type'), /text\/html/);
        assert.equal(response.headers.get('cache-control'), 'no-store');
    }
    const search = await (await get('/api/shuls/search?q=Brooklyn')).json();
    assert.equal(search[0].id, shul.id);
    const found = await (await get(`/api/shuls/by-code/${shul.code}`)).json();
    assert.equal(found.id, shul.id);
    const profile = await (await get(`/api/shuls/${shul.id}`)).json();
    assert.equal(profile.name, shul.name);
    const schedule = await (await get(`/api/schedule?shul=${shul.id}`)).json();
    assert.ok(schedule.length > 0);
    for (const path of ['/api/me?session=required', '/api/me/shuls', `/api/shuls/${shul.id}/users`, `/api/users/${admin.id}`])
        assert.equal((await get(path)).status, 401, path);
    const registration = await fetch(`${base}/api/shuls/${shul.id}/readings/register`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dateString: schedule[0].dateString, desc: schedule[0].desc, aliyah: 1 }),
    });
    assert.equal(registration.status, 401, 'Public browsing must not authenticate profile actions');
    assert.deepEqual(db.listShulUsers(shul.id).map(user => user.id), [admin.id]);
    assert.equal(db.listMemberships(admin.id).length, 1);
    assert.deepEqual(db.listReadingReaders(shul.id), []);
});
