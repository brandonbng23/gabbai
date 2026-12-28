import { HDate } from '@hebcal/core';
import { localClock } from './notificationPolicy.mjs';

export function hebrewYearForDay(day) {
    const [year, month, date] = day.split('-').map(Number);
    return new HDate(new Date(year, month - 1, date, 12)).getFullYear();
}

export function scheduleRelease(year, day) {
    const gregorianYear = new HDate(1, 7, year).greg().getFullYear();
    const previewDate = `${gregorianYear}-04-01`;
    const congregationDate = `${gregorianYear}-07-01`;
    return { year, previewDate, congregationDate,
        status: day >= congregationDate ? 'published' : day >= previewDate ? 'preview' : 'upcoming' };
}

export function shulScheduleCalendar(database, shulId, now = new Date()) {
    const timezone = database.getNotificationSettings(shulId).timezone;
    const { day } = localClock(now, timezone);
    const currentYear = hebrewYearForDay(day);
    return { timezone, day, currentYear,
        years: [currentYear, currentYear + 1].filter(year => year <= 9999).map(year => scheduleRelease(year, day)) };
}

export function publishedAssignments(assignments, day, preview = false) {
    return assignments.filter(reading => {
        const { status } = scheduleRelease(hebrewYearForDay(reading.dateString), day);
        return status === 'published' || (preview && status === 'preview');
    });
}
