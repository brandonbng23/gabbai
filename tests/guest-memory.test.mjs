import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GUEST_MEMORY_KEY, clearGuestMemory, forgetShul, readGuestMemory, readingKey, rememberReading, rememberShul, setRememberDetails, updateGuestMemory } from '../frontend/src/guestMemory.ts';

function storage() {
    const values = new Map();
    return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
}
const reading = { shulId: 'first', shulName: 'First Community', dateString: '2027-01-02', desc: 'Shemot', aliyah: 1,
    psukim: 'Exodus 1:1-1:17', readerName: 'Guest Reader', savedAt: '2026-12-28T12:00:00Z' };

test('guest confirmations persist separately by shul, reading, date and aliyah without duplicates', () => {
    const local = storage();
    assert.equal(rememberReading(reading, local), true);
    rememberReading({ ...reading, readerName: 'Updated Guest' }, local);
    rememberReading({ ...reading, shulId: 'second' }, local);
    rememberReading({ ...reading, aliyah: 2 }, local);
    const saved = readGuestMemory(local).readings;
    assert.equal(saved.length, 3);
    assert.equal(saved.find(item => readingKey(item) === readingKey(reading)).readerName, 'Updated Guest');
    assert.equal(saved[0].psukim, reading.psukim);
    assert.equal('email' in saved[0], false);
    for (let i = 0; i < 205; i++) rememberReading({ ...reading, desc: `Reading ${i}` }, local);
    assert.equal(readGuestMemory(local).readings.length, 200);
});

test('recent communities are deduplicated and capped without affecting saved readings', () => {
    const local = storage();
    rememberReading(reading, local);
    for (let i = 0; i < 14; i++) rememberShul({ id: String(i), name: `Shul ${i}` }, local);
    rememberShul({ id: '3', name: 'Renamed Shul' }, local);
    assert.equal(readGuestMemory(local).shuls.length, 12);
    assert.deepEqual(readGuestMemory(local).shuls[0], { id: '3', name: 'Renamed Shul' });
    assert.equal(readGuestMemory(local).readings.length, 1);
});

test('details can be forgotten independently, preferences persist, and clear preserves other application storage', () => {
    const local = storage();
    local.setItem('unrelated-preference', 'keep');
    updateGuestMemory(memory => ({ ...memory, details: { title: '', firstName: 'A', lastName: 'Guest', hebrewName: '', email: 'a@example.com' },
        emailConfirmation: false, stars: [reading] }), local);
    assert.equal(readGuestMemory(local).details.firstName, 'A');
    assert.equal(readGuestMemory(local).emailConfirmation, false);
    updateGuestMemory(memory => ({ ...memory, rememberDetails: false, details: undefined }), local);
    assert.equal(readGuestMemory(local).details, undefined);
    assert.equal(readGuestMemory(local).stars.length, 1);
    assert.equal(clearGuestMemory(local), true);
    assert.equal(local.getItem(GUEST_MEMORY_KEY), null);
    assert.equal(local.getItem('unrelated-preference'), 'keep');
    assert.equal(readGuestMemory(local).readings.length, 0);
});

test('corrupt, unknown, oversized and blocked storage fail safely', () => {
    const local = storage();
    for (const value of ['oops', 'null', '[]', '{"version":2}']) {
        local.setItem(GUEST_MEMORY_KEY, value);
        assert.equal(readGuestMemory(local).readings.length, 0);
    }
    local.setItem(GUEST_MEMORY_KEY, JSON.stringify({ version: 1, details: { password: 'never-read' },
        readings: [null, { ...reading, aliyah: 20 }, { ...reading, desc: 'x'.repeat(300) }, reading],
        stars: [null, reading], shuls: [null, { id: 5 }, { id: 'safe', name: 'Shul', password: 'discard' }] }));
    assert.equal(readGuestMemory(local).details, undefined);
    assert.equal(readGuestMemory(local).readings.length, 1);
    assert.equal(readGuestMemory(local).stars.length, 1);
    assert.deepEqual(readGuestMemory(local).shuls, [{ id: 'safe', name: 'Shul' }]);
    const blocked = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('quota'); }, removeItem() { throw new Error('blocked'); } };
    assert.equal(readGuestMemory(blocked).readings.length, 0);
    assert.equal(rememberReading(reading, blocked), false);
    assert.equal(clearGuestMemory(blocked), false);
});

test('member memory is isolated from guests and other accounts, including clearing and preferences', () => {
    const local = storage();
    rememberReading(reading, local);
    rememberReading({ ...reading, readerName: 'First Member' }, local, 'member/one');
    rememberReading({ ...reading, readerName: 'Second Member' }, local, 'member/two');
    updateGuestMemory(memory => ({ ...memory, readingsView: 'starred', readingsQuery: 'Shemot', emailConfirmation: false }), local, 'member/one');
    assert.equal(readGuestMemory(local).readings[0].readerName, 'Guest Reader');
    assert.equal(readGuestMemory(local, 'member/one').readings[0].readerName, 'First Member');
    assert.equal(readGuestMemory(local, 'member/two').readings[0].readerName, 'Second Member');
    assert.equal(readGuestMemory(local, 'member/one').readingsView, 'starred');
    assert.equal(readGuestMemory(local, 'member/two').readingsView, undefined);
    clearGuestMemory(local, 'member/one');
    assert.equal(readGuestMemory(local, 'member/one').readings.length, 0);
    assert.equal(readGuestMemory(local, 'member/two').readings.length, 1);
    assert.equal(readGuestMemory(local).readings.length, 1);
});

test('member profile refresh replaces only that community snapshot and excludes unrelated profile data', async () => {
    const { cacheMemberReadings } = await import('../frontend/src/guestMemory.ts');
    const local = storage();
    rememberReading({ ...reading, kind: 'profile' }, local, 'member');
    rememberReading({ ...reading, shulId: 'second', kind: 'profile' }, local, 'member');
    rememberReading({ ...reading, aliyah: 2, kind: 'guest' }, local, 'member');
    cacheMemberReadings('member', 'profile', [], 'first', local);
    assert.equal(readGuestMemory(local, 'member').readings.length, 2);
    cacheMemberReadings('member', 'profile', [{ ...reading, reader: { email: 'private@example.com' }, password: 'never-store' }], 'first', local);
    const values = JSON.parse(local.getItem('gabbai.member.v1.member')).readings;
    assert.equal(values.length, 3);
    assert.equal('reader' in values[0], false);
    assert.equal('password' in values[0], false);
});

test('a recent shul is forgotten alone, for one owner, keeping its confirmations and stars', () => {
    const local = storage();
    for (const owner of [undefined, 'member']) {
        rememberShul({ id: 'first', name: 'First' }, local, owner);
        rememberShul({ id: 'second', name: 'Second' }, local, owner);
    }
    rememberReading(reading, local);
    updateGuestMemory(memory => ({ ...memory, stars: [reading] }), local);
    assert.equal(forgetShul('first', local), true);
    assert.deepEqual(readGuestMemory(local).shuls.map(item => item.id), ['second']);
    assert.equal(readGuestMemory(local).readings.length, 1);
    assert.equal(readGuestMemory(local).stars.length, 1);
    assert.equal(readGuestMemory(local, 'member').shuls.length, 2);
});

test('turning off remembered details erases them, and turning it back on does not restore them', () => {
    const local = storage();
    updateGuestMemory(memory => ({ ...memory, emailConfirmation: false,
        details: { title: '', firstName: 'A', lastName: 'Guest', hebrewName: '', email: 'a@example.com' } }), local);
    setRememberDetails(false, local);
    assert.equal(local.getItem(GUEST_MEMORY_KEY).includes('a@example.com'), false);
    setRememberDetails(true, local);
    assert.equal(readGuestMemory(local).rememberDetails, true);
    assert.equal(readGuestMemory(local).details, undefined);
    assert.equal(readGuestMemory(local).emailConfirmation, false);
});
