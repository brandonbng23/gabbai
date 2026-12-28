import { HDate } from '@hebcal/core';
import { getReleasedShulSchedule } from './schedule.mjs';
import { monthBounds, monthlyEngagement } from '../core/monthlyEngagement.mts';
import { localClock } from './notificationPolicy.mjs';

function hebrewYear(dateString) {
    const [year, month, day] = dateString.split('-').map(Number);
    const date = new Date(2000, 0, 1, 12);
    date.setFullYear(year, month - 1, day);
    return new HDate(date).getFullYear();
}

export function compareEngagementMonths(first, second, loadYear) {
    const ranges = [monthBounds(first), monthBounds(second)];
    const years = new Set();
    for (const range of ranges) for (let year = hebrewYear(range.start); year <= hebrewYear(range.last); year++) {
        if (year < 1 || year > 9999) throw new TypeError('This month is outside the supported calendar range.');
        years.add(year);
    }
    const schedule = [...years].flatMap(year => loadYear(year));
    return { first: monthlyEngagement(schedule, first), second: monthlyEngagement(schedule, second) };
}

export function installAnalyticsRoutes(app, database) {
    app.get('/api/shuls/:id/analytics/links', (req, res, next) => {
        res.set('Cache-Control', 'no-store');
        if (!req.currentUserId) return res.status(401).json({ error: 'Sign in to view link analytics.' });
        const actor = database.getUser(req.currentUserId);
        if (!actor || actor.role !== 'admin' || actor.shulId !== req.params.id)
            return res.status(403).json({ error: 'Only this shul’s administrators can view link analytics.' });
        try {
            const config = database.getNotificationSettings(req.params.id);
            return res.json(database.getShulLinkAnalytics(req.params.id, req.currentUserId, localClock(new Date(), config.timezone).day));
        } catch (error) {
            if (error.status) return res.status(error.status).json({ error: error.message });
            next(error);
        }
    });
    app.get('/api/shuls/:id/analytics/monthly', (req, res, next) => {
        res.set('Cache-Control', 'no-store');
        const actor = req.currentUserId ? database.getUser(req.currentUserId) : null;
        if (!actor) return res.status(401).json({ error: 'Sign in to view shul analytics.' });
        if (actor.role !== 'admin' || actor.shulId !== req.params.id)
            return res.status(403).json({ error: 'Only this shul’s administrators can view analytics.' });
        try {
            return res.json(compareEngagementMonths(req.query.first, req.query.second, year =>
                getReleasedShulSchedule(database, req.params.id, { year, preview: true, now: app.locals.scheduleClock() })));
        } catch (error) {
            if (error instanceof TypeError) return res.status(400).json({ error: error.message });
            if (error.status) return res.status(error.status).json({ error: error.message });
            next(error);
        }
    });
}
