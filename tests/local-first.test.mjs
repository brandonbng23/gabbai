import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { test } from 'node:test';
import { createApp } from '../backend/app.mjs';
import { openDatabase } from '../backend/database/index.mjs';
import { flushChanges, pendingChanges, queueChange, subscribeToSync, withPendingMessages, withPendingPortions } from '../frontend/src/localFirst.ts';
import { applyLocalStars } from '../frontend/src/starredReadings.ts';

function storage() {
    const values = new Map();
    return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
}
const reading = { shulId: 'shul', shulName: 'Shul', dateString: '2027-01-02', desc: 'Shemot', aliyah: 1 };
const star = (starred, aliyah = 1) => ({ kind: 'star', reading: { ...reading, aliyah }, starred });
const answer = (status, body = {}) => new Response(JSON.stringify(body), { status });

test('changes are saved before sending, coalesced per item, sent in order, and cleared once accepted', async () => {
    const local = storage();
    const sent = [];
    queueChange('one', star(true), local);
    queueChange('one', star(true, 2), local);
    queueChange('one', star(false), local);
    assert.deepEqual(pendingChanges('one', local).map(change => [change.reading.aliyah, change.starred]), [[2, true], [1, false]]);
    await flushChanges('one', local, async (path, init) => { sent.push([init.method, JSON.parse(init.body).aliyah, init.headers['X-Gabbai-User']]); return answer(200); });
    assert.deepEqual(sent, [['PUT', 2, 'one'], ['DELETE', 1, 'one']]);
    assert.deepEqual(pendingChanges('one', local), []);
});

test('outages, sign-outs and rate limits keep changes; refusals drop only that change and are reported', async () => {
    const local = storage();
    const events = [];
    const stop = subscribeToSync(event => events.push(event.outcome));
    queueChange('two', star(true), local);
    await flushChanges('two', local, async () => { throw new TypeError('offline'); });
    for (const status of [401, 429, 500, 503]) await flushChanges('two', local, async () => answer(status));
    assert.equal(pendingChanges('two', local).length, 1);
    assert.deepEqual(events, Array(5).fill('waiting'));
    queueChange('two', { kind: 'message-read', messageId: 'message', read: true }, local);
    events.length = 0;
    await flushChanges('two', local, async path => path.includes('starred') ? answer(404, { error: 'Reading not found.' }) : answer(200));
    assert.deepEqual(events, ['rejected', 'saved', 'synced']);
    assert.deepEqual(pendingChanges('two', local), []);
    stop();
});

test('a newer change made while an older one is in flight is kept and sent afterwards', async () => {
    const local = storage();
    const sent = [];
    queueChange('three', star(true), local);
    await flushChanges('three', local, async (_path, init) => {
        sent.push(init.method);
        if (sent.length === 1) queueChange('three', star(false), local);
        return answer(sent.length === 1 ? 404 : 200);
    });
    assert.deepEqual(sent, ['PUT', 'DELETE']);
    assert.deepEqual(pendingChanges('three', local), []);
});

test('accounts are separate, corrupt queues are ignored, and blocked storage still sends', async () => {
    const local = storage();
    queueChange('four', star(true), local);
    assert.deepEqual(pendingChanges('five', local), []);
    local.setItem('gabbai.pending.v1.five', '[null,{"key":"x","stamp":"y","change":{"kind":"delete-everything"}}]');
    assert.deepEqual(pendingChanges('five', local), []);
    const blocked = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('quota'); }, removeItem() { throw new Error('blocked'); } };
    queueChange('six', star(true), blocked);
    let sent = 0;
    await flushChanges('six', blocked, async () => { sent++; return answer(200); });
    assert.equal(sent, 1);
    assert.deepEqual(pendingChanges('six', blocked), []);
});

test('unsent changes are laid over database copies', t => {
    const local = storage();
    globalThis.window = { localStorage: local };
    t.after(() => { delete globalThis.window; });
    queueChange('seven', { kind: 'message-read', messageId: 'a', read: true });
    queueChange('seven', { kind: 'message-trash', messageId: 'b', trashed: true });
    queueChange('seven', { kind: 'significant-portions', portions: [{ portion: 'Noach', occasion: '' }] });
    const inbox = withPendingMessages('seven', [{ id: 'a', readAt: null }, { id: 'b', readAt: null }, { id: 'c', readAt: null }], 'inbox');
    assert.deepEqual(inbox.map(message => [message.id, Boolean(message.readAt)]), [['a', true], ['c', false]]);
    assert.equal(withPendingPortions({ id: 'seven', settings: { other: 1 } }).settings.significantPortions[0].portion, 'Noach');
    assert.deepEqual(applyLocalStars([reading], [{ reading, starred: false }]), []);
    assert.equal(applyLocalStars([reading], [{ reading, starred: true }]).length, 1);
});

test('the server refuses a queued change from another account and accepts the right one', async t => {
    const db = openDatabase(':memory:');
    const shul = db.createShul({ name: 'Sync', settings: { hebYear: 5787 } });
    const [first, second] = ['first', 'second'].map(name => db.createUser({ shulId: shul.id, firstName: name, lastName: 'Reader', email: `${name}@example.com` }));
    const token = 'c'.repeat(64);
    db.createSession(second.id, createHash('sha256').update(token).digest('hex'), Date.now() + 60_000);
    const server = createApp(db, { development: false, preview: false }).listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(async () => { await new Promise(resolve => server.close(resolve)); db.close(); });
    const local = storage();
    const send = (path, init) => fetch(`http://127.0.0.1:${server.address().port}${path}`, { ...init, headers: { ...init.headers, Cookie: `gabbai_session=${token}` } });
    for (const user of [first, second]) {
        queueChange(user.id, { kind: 'significant-portions', portions: [{ portion: 'Noach', occasion: '' }] }, local);
        await flushChanges(user.id, local, send);
    }
    assert.equal(pendingChanges(first.id, local).length, 1, 'The first account keeps its change for its own next sign-in');
    assert.equal(db.getUser(first.id).settings.significantPortions?.length ?? 0, 0);
    assert.equal(pendingChanges(second.id, local).length, 0);
    assert.equal(db.getUser(second.id).settings.significantPortions.length, 1);
});
