import { HDate } from '@hebcal/core';
import { localClock } from './notificationPolicy.mjs';

export function hebrewYearForDay(day) {
    const [year, month, date] = day.split('-').map(Number);
    return new HDate(new Date(year, month - 1, date, 12)).getFullYear();
}

export function earliestPublicationDate(year) {
    return `${new HDate(1, 7, year).greg().getFullYear()}-07-01`;
}

export function scheduleRelease(year, day, congregationDate) {
    const gregorianYear = new HDate(1, 7, year).greg().getFullYear();
    const previewDate = `${gregorianYear}-04-01`;
    const earliestDate = earliestPublicationDate(year);
    if (!congregationDate || congregationDate < earliestDate) congregationDate = earliestDate;
    return { year, previewDate, congregationDate,
        status: day >= congregationDate ? 'published' : day >= previewDate ? 'preview' : 'upcoming' };
}

export function shulScheduleCalendar(database, shulId, now = new Date()) {
    const timezone = database.getNotificationSettings(shulId).timezone;
    const { day } = localClock(now, timezone);
    const currentYear = hebrewYearForDay(day);
    const dates = schedulePublicationDates(database, shulId);
    return { timezone, day, currentYear,
        years: [currentYear, currentYear + 1].filter(year => year <= 9999).map(year => scheduleRelease(year, day, dates[year])) };
}

export function schedulePublicationDates(database, shulId) {
    return Object.fromEntries(database.listSchedulePublicationDates(shulId).map(entry => [entry.year, entry.congregationDate]));
}

export function publishedAssignments(assignments, day, preview = false, dates = {}) {
    return assignments.filter(reading => {
        const year = hebrewYearForDay(reading.dateString);
        const { status } = scheduleRelease(year, day, dates[year]);
        return status === 'published' || (preview && status === 'preview');
    });
}
