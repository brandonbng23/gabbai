import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createApp } from '../backend/app.mjs';
import { openDatabase } from '../backend/database/index.mjs';
import { ensureDemoUser } from '../backend/database/demo.mjs';
import { hashPassword, verifyPassword } from '../backend/passwords.mjs';
import { HDate } from '@hebcal/core';

const password = 'Correct horse 2026!';
const digest = value => createHash('sha256').update(value).digest('hex');
const cookie = response => response.headers.getSetCookie()[0]?.split(';')[0];
const json = (body, session, headers = {}) => ({ method: 'POST', headers: { 'Content-Type': 'application/json', ...(session ? { Cookie: session } : {}), ...headers }, body: JSON.stringify(body) });
async function setup(t, options = {}) {
    const db = openDatabase(':memory:');
    const shul = db.createShul({ name: 'Auth shul', settings: { hebYear: 5788 } });
    let actor;
    if (options.demo) actor = ensureDemoUser(db);
    else if (options.fallback) actor = db.createUser({ shulId: shul.id, firstName: 'Existing', lastName: 'Admin', email: 'existing@example.com', role: 'admin' });
    const app = createApp(db, { development: options.production ? false : true,
        preview: options.previewFromEnvironment ? undefined : options.preview ?? false, devUserId: actor?.id ?? '' });
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(async () => { await new Promise(resolve => server.close(resolve)); db.close(); });
    const base = `http://127.0.0.1:${server.address().port}`;
    return { db, shul, actor, base, request: (path, options) => fetch(base + path, options),
        details: { shulCode: shul.code.toLowerCase(), title: 'Mr.', firstName: 'New', lastName: 'Member', email: 'new@example.com', password } };
}

test('app documents disable HTTP caching so history navigation revalidates sessions', async t => {
    const { request } = await setup(t);
    for (const path of ['/', '/index.html', '/schedule', '/schedule/', '/signin', '/userSettings', '/userView?user=example', '/userReadings', '/userReadings/']) {
        const response = await request(path);
        assert.equal(response.status, 200, path);
        assert.equal(response.headers.get('cache-control'), 'no-store', path);
        assert.match(response.headers.get('content-type'), /text\/html/);
    }
});

test('the main URL defaults to the standalone schedule and preserves the selected shul', async t => {
    const { request } = await setup(t);
    for (const path of ['/', '/index.html']) {
        const response = await request(`${path}?shul=example`, { redirect: 'manual' });
        assert.equal(response.status, 302);
        assert.equal(response.headers.get('location'), '/schedule?shul=example');
        assert.equal(response.headers.get('cache-control'), 'no-store');
    }
});

test('demo sign-in creates and rotates normal sessions after sign-out without replacing credentials', async t => {
    const { request, db, actor, base } = await setup(t, { demo: true });
    db.updateUser(actor.id, { email: 'edited-demo@example.com', firstName: 'Edited' });
    const hash = await hashPassword(password);
    db.setPasswordHash(actor.id, hash);
    assert.deepEqual(await (await request('/api/auth/options')).json(), { demoAvailable: true });
    assert.equal((await request('/api/me?session=required')).status, 401, 'No cookie must not silently sign the browser into the demo');
    const out = await request('/api/auth/signout', json({}));
    assert.equal((await request('/api/me', { headers: { Cookie: cookie(out) } })).status, 401);
    assert.equal((await request('/api/auth/demo', json({ userId: actor.id }))).status, 400);
    assert.equal((await request('/api/auth/demo', json({}, undefined, { Origin: 'https://foreign.example' }))).status, 403);
    const signed = await request('/api/auth/demo', json({}, cookie(out), { Origin: base }));
    assert.equal(signed.status, 200);
    assert.equal((await signed.json()).id, actor.id);
    assert.match(signed.headers.get('set-cookie'), /HttpOnly/);
    const session = cookie(signed);
    assert.equal((await (await request('/api/me?session=required', { headers: { Cookie: session } })).json()).id, actor.id);
    assert.equal((await (await request('/api/me', { headers: { Cookie: session } })).json()).id, actor.id);
    assert.equal((await request(`/api/shuls/${actor.shulId}/users`, { headers: { Cookie: session } })).status, 200);
    assert.equal(db.getCredentials('edited-demo@example.com').passwordHash, hash);
    const second = await request('/api/auth/demo', json({}, session));
    assert.notEqual(cookie(second), session);
    assert.equal((await request('/api/me', { headers: { Cookie: session } })).status, 401);
    const loggedOut = await request('/api/auth/signout', json({}, cookie(second)));
    assert.equal((await request('/api/me?session=required', { headers: { Cookie: cookie(loggedOut) } })).status, 401);
    assert.equal((await request('/api/me?session=required', { headers: { Cookie: session } })).status, 401);
    assert.equal((await request('/api/me', { headers: { Cookie: cookie(loggedOut) } })).status, 401);
});

test('demo sign-in is unavailable for ordinary deployments and unrelated development identities', async t => {
    for (const options of [{ production: true, demo: true }, { fallback: true }, {}]) {
        const { request } = await setup(t, options);
        assert.deepEqual(await (await request('/api/auth/options')).json(), { demoAvailable: false });
        assert.equal((await request('/api/auth/demo', json({}))).status, 404);
    }
    const { request } = await setup(t, { production: true, preview: true });
    assert.deepEqual(await (await request('/api/auth/options')).json(), { demoAvailable: true });
    const signed = await request('/api/auth/demo', json({}));
    assert.equal(signed.status, 200);
    assert.match(signed.headers.get('set-cookie'), /Secure/);
    assert.equal((await signed.json()).email, 'demo@example.com');
});

test('HTTPS proxy sign-in requires proxy trust and still rejects cross-site writes', async t => {
    const previous = process.env.GABBAI_TRUST_PROXY;
    const previousPreview = process.env.GABBAI_PREVIEW_MODE;
    try {
        for (const value of ['false', 'true', 'TRUE', ' True ']) {
            const trusted = value !== 'false';
            process.env.GABBAI_TRUST_PROXY = value;
            process.env.GABBAI_PREVIEW_MODE = trusted ? value : 'true';
            const { request, db } = await setup(t, { production: true, previewFromEnvironment: true });
            const demo = db.getUserByEmail('demo@example.com');
            db.setPasswordHash(demo.id, await hashPassword(password));
            const headers = {
                Origin: 'https://gabbai.onrender.com',
                'X-Forwarded-Host': 'gabbai.onrender.com',
                'X-Forwarded-Proto': 'https',
                'Sec-Fetch-Site': 'same-origin',
            };
            assert.deepEqual(await (await request('/api/auth/options')).json(), { demoAvailable: true });
            const signed = await request('/api/auth/signin', json({ email: demo.email, password }, undefined, headers));
            assert.equal(signed.status, trusted ? 200 : 403);
            const demoSigned = await request('/api/auth/demo', json({}, undefined, headers));
            assert.equal(demoSigned.status, trusted ? 200 : 403);
            if (trusted) {
                assert.match(signed.headers.get('set-cookie'), /Secure/);
                assert.equal((await signed.json()).id, demo.id);
                assert.equal((await request('/api/auth/demo', json({}, undefined,
                    { ...headers, Origin: 'https://foreign.example' }))).status, 403);
                assert.equal((await request('/api/auth/demo', json({}, undefined,
                    { ...headers, 'Sec-Fetch-Site': 'cross-site' }))).status, 403);
            }
        }
        for (const value of ['false', 'FALSE', '', 'yes']) {
            process.env.GABBAI_PREVIEW_MODE = value;
            const { request } = await setup(t, { production: true, previewFromEnvironment: true });
            assert.deepEqual(await (await request('/api/auth/options')).json(), { demoAvailable: false });
            assert.equal((await request('/api/auth/demo', json({}))).status, 404);
            assert.equal((await request('/api/me')).status, 401);
        }
    } finally {
        if (previous === undefined) delete process.env.GABBAI_TRUST_PROXY;
        else process.env.GABBAI_TRUST_PROXY = previous;
        if (previousPreview === undefined) delete process.env.GABBAI_PREVIEW_MODE;
        else process.env.GABBAI_PREVIEW_MODE = previousPreview;
    }
});

test('registration uses shul codes, creates only members, and establishes a private session', async t => {
    const { db, shul, request, details } = await setup(t);
    assert.equal((await request('/api/me')).status, 401);
    for (const invalid of [{ ...details, shulCode: 'BAD' }, { ...details, password: 'short' }, { ...details, role: 'admin' }]) {
        assert.equal((await request('/api/auth/register', json(invalid))).status, 400);
        assert.equal(db.listShulUsers(shul.id).length, 0);
    }
    const response = await request('/api/auth/register', json(details));
    assert.equal(response.status, 201);
    const user = await response.json();
    assert.equal(user.shulId, shul.id);
    assert.equal(user.role, 'member');
    assert.deepEqual(user.assignedReadings, []);
    assert.ok(!JSON.stringify(user).includes('password'));
    const session = cookie(response);
    assert.match(response.headers.get('set-cookie'), /HttpOnly/);
    assert.match(response.headers.get('set-cookie'), /SameSite=Lax/);
    assert.equal((await (await request('/api/me', { headers: { Cookie: session } })).json()).id, user.id);
    assert.equal((await request(`/api/shuls/${shul.id}/users`, { headers: { Cookie: session } })).status, 403);
    const token = session.split('=')[1];
    assert.equal(db.getSessionUserId(digest(token)), user.id);
    assert.equal(db.getSessionUserId(token), null, 'Raw tokens are never stored as session keys');
    const credentials = db.getCredentials(details.email);
    assert.notEqual(credentials.passwordHash, password);
    assert.equal(await verifyPassword(password, credentials.passwordHash), true);
    assert.equal((await request('/api/me', { headers: { Cookie: `gabbai_session=${digest(token)}` } })).status, 401);
    assert.equal((await request('/api/auth/register', json(details))).status, 409);
    assert.equal(db.listShulUsers(shul.id).length, 1);
    assert.equal((await request('/signin')).status, 200);
    assert.equal((await request('/signup')).status, 200);
});

test('shul registration creates its first admin, settings, join code and private session together', async t => {
    const { db, shul: existingShul, request, details } = await setup(t, { production: true });
    const { shulCode: _code, ...profile } = details;
    const registration = { ...profile, shulName: ' New Congregation ', shulAddress: ' 123 Main Street ' };
    const registered = await request('/api/auth/register-shul', json(registration));
    assert.equal(registered.status, 201);
    assert.match(registered.headers.get('set-cookie'), /HttpOnly/);
    assert.match(registered.headers.get('set-cookie'), /Secure/);
    const admin = await registered.json();
    assert.equal(admin.role, 'admin');
    assert.notEqual(admin.shulId, existingShul.id);
    const shul = db.getShul(admin.shulId);
    assert.equal(shul.name, 'New Congregation');
    assert.equal(shul.address, '123 Main Street');
    assert.match(shul.code, /^[A-Z]{4}$/);
    assert.notEqual(shul.code, 'DEMO');
    assert.equal(shul.settings.hebYear, new HDate().getFullYear());
    assert.equal(db.getInitialShulVersion(shul.id).source, 'creation');
    const session = cookie(registered);
    assert.equal((await (await request('/api/me', { headers: { Cookie: session } })).json()).id, admin.id);
    assert.equal((await request(`/api/shuls/${shul.id}/users`, { headers: { Cookie: session } })).status, 200);
    assert.equal((await request(`/api/shuls/${existingShul.id}/users`, { headers: { Cookie: session } })).status, 403);
    const signin = await request('/api/auth/signin', json({ email: profile.email, password }));
    assert.equal(signin.status, 200);
    assert.equal((await signin.json()).id, admin.id);
    const member = await request('/api/auth/register', json({ ...details, email: 'member@example.com', shulCode: shul.code }));
    assert.equal(member.status, 201);
    assert.equal((await member.json()).role, 'member');
    assert.equal(db.listShulUsers(shul.id).length, 2);
    const duplicate = await request('/api/auth/register-shul', json({ ...registration, shulName: 'Must be rolled back' }));
    assert.equal(duplicate.status, 409);
    assert.equal(db.listShuls().length, 2, 'A duplicate email must not leave an orphan shul');
    assert.equal(db.getUser(admin.id).shulId, shul.id);
});

test('shul registration validates input, rejects existing-shul claims and cross-site writes, and limits attempts', async t => {
    const { db, request, details, shul } = await setup(t);
    const { shulCode: _code, ...profile } = details;
    const registration = { ...profile, shulName: 'New Congregation' };
    assert.equal((await request('/api/auth/register-shul', json(registration, undefined, { Origin: 'https://foreign.example' }))).status, 403);
    for (const invalid of [{ ...registration, shulName: '' }, { ...registration, shulName: null },
        { ...registration, role: 'admin' }, { ...registration, shulId: shul.id }, { ...registration, password: 'short' }]) {
        assert.equal((await request('/api/auth/register-shul', json(invalid))).status, 400);
        assert.equal(db.listShuls().length, 1);
        assert.equal(db.getUserByEmail(profile.email), null);
    }
    assert.equal((await request('/api/auth/register-shul', json(registration))).status, 429);
});

test('existing members can start a shul with the same account, credentials, preferences and session', async t => {
    const { db, request, details, shul } = await setup(t);
    const registered = await request('/api/auth/register', json(details));
    const original = await registered.json();
    const session = cookie(registered);
    db.updateUserSettings(original.id, { language: 'hebrew' });
    const credentials = db.getCredentials(original.email);
    const body = { shulName: 'My own shul', shulAddress: 'Brooklyn', currentShulId: shul.id };
    assert.equal((await request('/api/auth/create-shul', json(body))).status, 401);
    assert.equal((await request('/api/auth/create-shul', json(body, session, { Origin: 'https://foreign.example' }))).status, 403);
    assert.equal((await request('/api/auth/create-shul', json({ ...body, userId: original.id }, session))).status, 400);
    const response = await request('/api/auth/create-shul', json(body, session));
    assert.equal(response.status, 201);
    const admin = await response.json();
    assert.equal(admin.id, original.id);
    assert.equal(admin.email, original.email);
    assert.equal(admin.role, 'admin');
    assert.notEqual(admin.shulId, shul.id);
    assert.deepEqual(admin.settings, { language: 'hebrew' });
    assert.deepEqual(db.getCredentials(admin.email), credentials);
    assert.equal(db.getShul(admin.shulId).name, body.shulName);
    assert.equal(db.listShulUsers(shul.id).length, 0);
    assert.equal(db.listShulUsers(admin.shulId).length, 1);
    assert.equal((await request(`/api/shuls/${admin.shulId}/users`, { headers: { Cookie: session } })).status, 200);
    assert.equal((await request('/api/auth/create-shul', json(body, session))).status, 409, 'Repeated submissions must not create another shul');
    assert.equal(db.listShuls().length, 2);
    const signin = await request('/api/auth/signin', json({ email: admin.email, password }));
    assert.equal(signin.status, 200);
    assert.equal((await signin.json()).shulId, admin.shulId);
});

test('existing-account shul creation requires a real session and keeps the previous shul administered', async t => {
    const { db, actor, request, shul } = await setup(t, { fallback: true });
    const body = { shulName: 'Next shul', currentShulId: shul.id };
    assert.equal((await request('/api/auth/create-shul', json(body))).status, 401, 'Development identity alone is insufficient');
    const configured = await request('/api/auth/password', json({ password }));
    const session = cookie(configured);
    const blocked = await request('/api/auth/create-shul', json(body, session));
    assert.equal(blocked.status, 409);
    assert.match((await blocked.json()).error, /another active administrator/);
    assert.equal(db.listShuls().length, 1);
    assert.equal(db.getUser(actor.id).shulId, shul.id);
    db.createUser({ shulId: shul.id, firstName: 'Other', lastName: 'Admin', email: 'other-admin@example.com', role: 'admin' });
    const response = await request('/api/auth/create-shul', json(body, session));
    assert.equal(response.status, 201);
    assert.equal((await response.json()).id, actor.id);
    assert.equal(db.listShulUsers(shul.id).filter(user => user.role === 'admin').length, 1);
});

test('accounts without a shul can create one, and invalid details never create a shul', async t => {
    const { db, request, details } = await setup(t);
    const registered = await request('/api/auth/register', json(details));
    const user = await registered.json();
    const session = cookie(registered);
    db.updateUser(user.id, { shulId: null });
    for (const body of [{ shulName: '', currentShulId: null }, { shulName: 'New', currentShulId: 7 }, { shulName: 'New' }]) {
        assert.equal((await request('/api/auth/create-shul', json(body, session))).status, 400);
        assert.equal(db.listShuls().length, 1);
    }
    const response = await request('/api/auth/create-shul', json({ shulName: 'New', currentShulId: null }, session));
    assert.equal(response.status, 201);
    assert.equal((await response.json()).role, 'admin');
});

test('sign-in normalizes email, rotates sessions, rejects bad passwords, and sign-out revokes access', async t => {
    const { request, details } = await setup(t, { production: true });
    const registered = await request('/api/auth/register', json(details));
    const original = cookie(registered);
    assert.match(registered.headers.get('set-cookie'), /Secure/);
    for (const email of [details.email, 'missing@example.com']) {
        const failed = await request('/api/auth/signin', json({ email, password: 'incorrect password' }));
        assert.equal(failed.status, 401);
        assert.deepEqual(await failed.json(), { error: 'Email or password is incorrect.' });
    }
    const signed = await request('/api/auth/signin', json({ email: ' NEW@EXAMPLE.COM ', password }, original));
    assert.equal(signed.status, 200);
    const session = cookie(signed);
    assert.notEqual(session, original);
    assert.equal((await request('/api/me', { headers: { Cookie: original } })).status, 401);
    assert.equal((await request('/api/me', { headers: { Cookie: session } })).status, 200);
    const out = await request('/api/auth/signout', json({}, session));
    assert.equal(out.status, 204);
    assert.equal((await request('/api/me', { headers: { Cookie: session } })).status, 401);
    assert.equal((await request('/api/me', { headers: { Cookie: cookie(out) } })).status, 401);
});

test('real sessions override development identity and invalid cookies never fall back to an admin', async t => {
    const { actor, request, details } = await setup(t, { fallback: true });
    assert.equal((await (await request('/api/me')).json()).id, actor.id);
    const registered = await request('/api/auth/register', json(details));
    const member = await registered.json();
    const response = await request('/api/me', { headers: { Cookie: cookie(registered) } });
    assert.equal((await response.json()).id, member.id);
    assert.equal((await request('/api/me', { headers: { Cookie: 'gabbai_session=invalid' } })).status, 401);
});

test('existing guest/member profiles cannot be claimed through registration', async t => {
    const { db, shul, request, details } = await setup(t);
    const guest = db.createUser({ shulId: shul.id, firstName: 'Guest', lastName: 'Reader', email: details.email, role: 'guest' });
    assert.equal((await request('/api/auth/register', json(details))).status, 409);
    assert.deepEqual(db.getUser(guest.id), guest);
    assert.equal(db.getCredentials(guest.email).passwordHash, null);
    assert.equal((await request('/api/auth/signin', json({ email: guest.email, password }))).status, 401);
});

test('cross-site writes are rejected and auth attempts are rate-limited', async t => {
    const { db, request, details, base } = await setup(t);
    const registered = await request('/api/auth/register', json(details));
    const session = cookie(registered);
    assert.equal((await request('/api/auth/signout', json({}, session, { Origin: 'https://other.example' }))).status, 403);
    assert.equal((await request('/api/auth/signin', json({ email: details.email, password }, undefined, { 'Sec-Fetch-Site': 'cross-site' }))).status, 403);
    assert.equal((await request('/api/me', { headers: { Cookie: session } })).status, 200);
    assert.equal((await request('/api/auth/signout', json({}, session, { Origin: base }))).status, 204);
    for (let i = 0; i < 20; i++) db.recordAuthAttempt(digest('signin:127.0.0.1'), 20);
    const limited = await request('/api/auth/signin', json({ email: details.email, password }));
    assert.equal(limited.status, 429);
    assert.equal(limited.headers.get('retry-after'), '900');
});

test('existing authenticated accounts can set passwords, and changing one revokes other sessions', async t => {
    const { db, actor, request } = await setup(t, { fallback: true });
    assert.deepEqual(await (await request('/api/auth/password')).json(), { configured: false });
    const setupResponse = await request('/api/auth/password', json({ password }));
    assert.equal(setupResponse.status, 200);
    const first = cookie(setupResponse);
    const login = await request('/api/auth/signin', json({ email: actor.email, password }));
    const second = cookie(login);
    assert.equal((await request('/api/auth/password', json({ password: 'New password 2026!', currentPassword: 'wrong' }, first))).status, 401);
    assert.equal((await request('/api/me', { headers: { Cookie: second } })).status, 200);
    const changed = await request('/api/auth/password', json({ password: 'New password 2026!', currentPassword: password }, first));
    assert.equal(changed.status, 200);
    const third = cookie(changed);
    assert.equal((await request('/api/me', { headers: { Cookie: first } })).status, 401);
    assert.equal((await request('/api/me', { headers: { Cookie: second } })).status, 401);
    assert.equal((await (await request('/api/me', { headers: { Cookie: third } })).json()).role, 'admin');
    assert.equal(db.getUser(actor.id).role, 'admin');
    assert.equal((await request('/api/auth/signin', json({ email: actor.email, password }))).status, 401);
    assert.equal((await request('/api/auth/signin', json({ email: actor.email, password: 'New password 2026!' }))).status, 200);
    const signedOut = await request('/api/auth/signout', json({}, third));
    assert.equal((await request('/api/me', { headers: { Cookie: cookie(signedOut) } })).status, 401, 'Sign-out suppresses development fallback');
});

test('password hashes and sessions survive reopening, and expired sessions are rejected', async t => {
    const directory = mkdtempSync(join(tmpdir(), 'gabbai-auth-'));
    t.after(() => rmSync(directory, { recursive: true, force: true }));
    const path = join(directory, 'auth.sqlite');
    let db = openDatabase(path);
    const hash = await hashPassword(password);
    let user;
    try {
        const shul = db.createShul({ name: 'Persisted auth', settings: { hebYear: 5788 } });
        user = db.createAccount({ shulCode: shul.code, title: 'Mr.', firstName: 'Saved', lastName: 'User', email: 'saved@example.com' }, hash, digest('session'), Date.now() + 60000);
        db.createSession(user.id, digest('expired'), Date.now() - 1);
    } finally { db.close(); }
    db = openDatabase(path);
    try {
        assert.equal(db.getCredentials(user.email).passwordHash, hash);
        assert.equal(db.getSessionUserId(digest('session')), user.id);
        assert.equal(db.getSessionUserId(digest('expired')), null);
        assert.equal(await verifyPassword(password, hash), true);
        assert.equal(await verifyPassword('wrong', hash), false);
        db.setPasswordHash(user.id, await hashPassword('Updated account password!'));
        assert.throws(() => db.createSession(user.id, digest('stale'), Date.now() + 60000, hash), /Email or password/);
        assert.equal(db.getSessionUserId(digest('stale')), null, 'A concurrent password change blocks sign-in using the old hash');
        assert.notEqual(await hashPassword(password), hash, 'Each hash uses a fresh salt');
    } finally { db.close(); }
});
