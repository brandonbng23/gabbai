import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createServer } from '../frontend/node_modules/vite/dist/node/index.js';
import { readingAnchor, readingScheduleHref } from '../frontend/src/readingAnchor.ts';

const require = createRequire(new URL('../frontend/package.json', import.meta.url));
const { createElement } = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

const reading = {
    id: 1, dateString: '2099-10-17', desc: 'Noach', gregDate: 'October 17, 2099', hDate: '1 Cheshvan 5860',
    hebrewYear: 5860, book: 'Genesis', searchTerms: ['Noach'], occassions: [], manualOccasions: [],
    psukim: ['Genesis 6:9-6:22'], verseCounts: [14], locked: false, lockedArr: [false], readers: [null],
};

test('launch and full schedule offer separate views with working reading destinations', async t => {
    const server = await createServer({ root: fileURLToPath(new URL('../frontend', import.meta.url)),
        server: { middlewareMode: true, ws: false, watch: null }, appType: 'custom' });
    t.after(() => server.close());
    const { default: LaunchPage } = await server.ssrLoadModule('/src/Pages/launch.tsx');
    const { default: SchedulePage } = await server.ssrLoadModule('/src/Pages/schedule.tsx');
    const { LoadingSkeleton } = await server.ssrLoadModule('/src/Components/loadingSkeleton.tsx');
    const render = (component, props) => renderToStaticMarkup(createElement(component, props));
    const common = { shulId: 'guest-shul', readings: [reading], loading: false, error: null };

    await t.test('home keeps the welcome, search, upcoming readings and highlights without full schedule cards', () => {
        const html = render(LaunchPage, { ...common, firstName: 'Test', currentUserId: 'member',
            significantParshiyot: [{ portion: 'Noach', occasion: 'Anniversary' }],
            events: [], eventsLoading: false, eventsError: '' });
        assert.match(html, /welcome-bar/);
        assert.match(html, /Search by Parsha or Yontif name/);
        assert.match(html, /quick-start-preview/);
        assert.match(html, /schedule-highlights/);
        assert.match(html, /View Full Schedule/);
        assert.doesNotMatch(html, /id="full-schedule"|class="parsha"|schedule-name/);
        const links = [...html.matchAll(/href="([^"]+)"/g)].map(match => match[1]);
        assert.equal(links.filter(href => href === readingScheduleHref(reading, 'guest-shul')).length, 2,
            'Both upcoming and significant reading cards must open the matching guest schedule');
    });

    await t.test('full schedule shows search, filters and aliyot without the launch section', () => {
        const html = render(SchedulePage, { ...common, shulName: 'Test Shul', shulSettings: { a: 7, triennial: { tri: true } } });
        assert.match(html, /<li>Triennial<\/li>/);
        assert.match(html, /<li>7 Aliyot<\/li>/);
        assert.match(html, /class="shul-name-link" href="\/shul\?shul=guest-shul">Test Shul<\/a>/);
        assert.doesNotMatch(html, /Reading Schedule|Back to Launchpad/);
        assert.match(html, /id="schedule-name"/);
        assert.match(html, /id="schedule-date"/);
        assert.match(html, /More filters/);
        assert.match(html, /1 of 1 readings/);
        assert.ok(html.includes(`id="${readingAnchor(reading)}"`));
        assert.match(html, /Genesis 6:9-6:22/);
        assert.doesNotMatch(html, /class="quick-start"|schedule-highlights/);
    });

    await t.test('congregant schedules include today and future dates, excluding past cards, totals and years', t => {
        t.mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 28, 12).getTime() });
        const past = { ...reading, dateString: '2026-12-27', desc: 'Past Reading', hebrewYear: 5786 };
        const today = { ...reading, dateString: '2026-12-28', desc: 'Today Reading', hebrewYear: 5787 };
        const future = { ...reading, dateString: '2027-01-02', desc: 'Future Reading', hebrewYear: 5787 };
        const readings = [past, today, future];
        const html = render(SchedulePage, { ...common, shulName: 'Test Shul', readings });
        assert.doesNotMatch(html, /Past Reading|id="schedule-year"/);
        assert.match(html, /Today Reading/);
        assert.match(html, /Future Reading/);
        assert.match(html, /2 of 2 readings/);
        const launch = render(LaunchPage, { ...common, readings, events: [], eventsLoading: false, eventsError: '' });
        assert.doesNotMatch(launch, /Past Reading/);
        assert.match(launch, /Today Reading/);
        assert.match(launch, /Future Reading/);
        assert.deepEqual(readings.map(item => item.desc), ['Past Reading', 'Today Reading', 'Future Reading']);
        const empty = render(SchedulePage, { ...common, shulName: 'Test Shul', readings: [past] });
        assert.match(empty, /0 of 0 readings/);
        assert.match(empty, /Oy Gevalt!/);
        assert.doesNotMatch(empty, /Past Reading/);
    });

    await t.test('maftir tags describe triennial schedules and only flag disabled maftir for annual schedules', () => {
        for (const [tri, triMaftir, tradMaftir, expected] of [
            [true, true, false, 'Triennial Maftir'],
            [true, false, true, 'Traditional Maftir'],
            [true, false, false, 'No Maftir'],
            [false, false, false, 'No Maftir'],
            [false, false, true, null],
        ]) {
            const html = render(SchedulePage, { ...common, shulName: 'Test Shul',
                shulSettings: { a: 7, triennial: { tri, triMaftir, tradMaftir } } });
            const labels = [...html.matchAll(/<li>([^<]*)<\/li>/g)].map(match => match[1]);
            assert.deepEqual(labels, [tri ? 'Triennial' : 'Annual Maftir', '7 Aliyot', ...(expected ? [expected] : [])]);
        }
    });

    await t.test('each page has a skeleton matching its own content', () => {
        const launch = render(LoadingSkeleton, { page: true, variant: 'launch' });
        const schedule = render(LoadingSkeleton, { page: true, variant: 'schedule' });
        assert.match(launch, /quick-start-search/);
        assert.match(launch, /skeleton-highlights/);
        assert.doesNotMatch(launch, /class="parshiyot"/);
        assert.match(schedule, /full-schedule-header/);
        assert.match(schedule, /class="parshiyot"/);
        assert.doesNotMatch(schedule, /quick-start|skeleton-highlights/);
    });
});

test('reading links preserve shul context and round-trip names containing URL punctuation and Hebrew', () => {
    const selected = { dateString: '2099-10-17', desc: 'Ha’azinu / האזינו & more #1' };
    const url = new URL(readingScheduleHref(selected, 'shul & 1'), 'https://gabbai.example');
    assert.equal(url.pathname, '/schedule');
    assert.equal(url.searchParams.get('shul'), 'shul & 1');
    assert.equal(decodeURIComponent(url.hash.slice(1)), readingAnchor(selected));
    assert.equal(new URL(readingScheduleHref(selected), url).search, '');
});
