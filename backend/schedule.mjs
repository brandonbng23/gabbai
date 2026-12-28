import { ReadingSet } from "../core/readingSet.mts";
import { Schedule } from "../core/schedule.mts";
import { Settings } from "../core/settings.mts";
import { settingsForSchedule } from "./database/settings.mjs";
import { HDate } from '@hebcal/core';
import { countVerses } from '../core/verseCount.mts';
import { publishedAssignments, scheduleRelease, shulScheduleCalendar, schedulePublicationDates } from './scheduleRelease.mjs';

// Keep generation of an individual year separate from audience-specific release rules.
export function getReleasedShulSchedule(database, shulId, { now = new Date(), preview = false, year } = {}) {
    const calendar = shulScheduleCalendar(database, shulId, now);
    const dates = schedulePublicationDates(database, shulId);
    const years = year === undefined ? calendar.years : [scheduleRelease(year, calendar.day, dates[year])];
    if (year !== undefined && years.some(entry => entry.status === 'upcoming' || (!preview && entry.status !== 'published'))) {
        throw Object.assign(new Error('This schedule has not been released yet.'), { status: 404 });
    }
    return years.filter(entry => entry.status === 'published' || (preview && entry.status === 'preview'))
        .flatMap(entry => getShulSchedule(database, shulId, entry.year).map(reading => ({ ...reading,
            hebrewYear: entry.year, congregationReleaseDate: entry.congregationDate,
            privatePreview: entry.status === 'preview',
            readers: reading.readers.map(reader => !reader || preview ? reader : { ...reader,
                assignedReadings: publishedAssignments(reader.assignedReadings, calendar.day, false, dates) }),
        })))
        .sort((a, b) => a.dateString.localeCompare(b.dateString) || a.desc.localeCompare(b.desc))
        .map((reading, index) => ({ ...reading, id: index + 1 }));
}

export function getSchedule(year = new HDate().getFullYear()) {
    if (!Number.isInteger(year) || year < 1 || year > 9999) throw new TypeError('Invalid Hebrew year');
    const settings = new Settings(year);
    const schedule = new Schedule(settings, year);

    return schedule.getScheduleData();
}

export function getShulSchedule(database, shulId, year) {
    const shul = database.getShul(shulId);
    if (!shul) throw new Error('Shul not found');
    const settings = settingsForSchedule(shul.settings);
    if (year !== undefined) {
        if (!Number.isInteger(year) || year < 1 || year > 9999) throw new TypeError('Invalid Hebrew year');
        settings.setHebYear(year);
    }
    const counts = new Map(database.listReadingAliyahCounts(shulId)
        .map(reading => [JSON.stringify([reading.dateString, reading.desc]), reading.aliyahCount]));
    const occasions = new Map(database.listReadingOccasions(shulId)
        .map(reading => [JSON.stringify([reading.dateString, reading.desc]), reading.manualOccasions]));
    const readers = new Map();
    const notes = new Map();
    for (const note of database.listReadingNotes(shulId)) {
        const key = JSON.stringify([note.dateString, note.desc]);
        if (!notes.has(key)) notes.set(key, []);
        notes.get(key).push(note);
    }
    for (const assignment of database.listReadingReaders(shulId)) {
        const key = JSON.stringify([assignment.dateString, assignment.desc]);
        if (!readers.has(key)) readers.set(key, []);
        readers.get(key).push(assignment);
    }
    const locks = new Map();
    for (const lock of database.listReadingLocks(shulId)) {
        const key = JSON.stringify([lock.dateString, lock.desc]);
        if (!locks.has(key)) locks.set(key, []);
        locks.get(key).push(lock);
    }
    return new Schedule(settings, settings.getHebYear()).getScheduleData().map(reading => {
        reading.defaultAliyahCount = reading.psukim.slice(0, 7).filter(value => value && value !== 'null').length;
        reading.aliyahOptions = Array.from({ length: 7 }, (_, index) => {
            const count = index + 1;
            if (count === reading.defaultAliyahCount) return reading.psukim;
            const localSettings = settingsForSchedule(shul.settings);
            localSettings.setHebYear(settings.getHebYear());
            localSettings.setAliyotCount(count);
            return new ReadingSet(reading.desc, count, localSettings, reading.occassions, settings.getHebYear()).getPsukimArr();
        });
        reading.aliyahCountOverride = counts.get(JSON.stringify([reading.dateString, reading.desc])) ?? null;
        reading.aliyahCount = reading.aliyahCountOverride ?? reading.defaultAliyahCount;
        reading.psukim = reading.aliyahOptions[reading.aliyahCount - 1];
        reading.verseCounts = reading.psukim.map(countVerses);
        reading.aliyahNotes = reading.psukim.map(() => '');
        for (const note of notes.get(JSON.stringify([reading.dateString, reading.desc])) ?? []) {
            reading.aliyahNotes[note.aliyah - 1] = note.note;
        }
        for (const lock of locks.get(JSON.stringify([reading.dateString, reading.desc])) ?? []) {
            if (lock.aliyah === 0) reading.locked = lock.locked;
            else reading.lockedArr[lock.aliyah - 1] = lock.locked;
        }
        for (const assignment of readers.get(JSON.stringify([reading.dateString, reading.desc])) ?? []) {
            const index = assignment.aliyah - 1;
            if (reading.psukim[index] && reading.psukim[index] !== 'null') reading.readers[index] = assignment.reader;
        }
        reading.manualOccasions = occasions.get(JSON.stringify([reading.dateString, reading.desc])) ?? [];
        reading.searchTerms = [...reading.searchTerms, ...reading.manualOccasions];
        return reading;
    });
}

export function getAssignedReadingDetails(database, user, { now, preview = false } = {}) {
    const schedules = new Map();
    const assignments = now && user.shulId
        ? publishedAssignments(user.assignedReadings, shulScheduleCalendar(database, user.shulId, now).day, preview, schedulePublicationDates(database, user.shulId))
        : user.assignedReadings;
    return assignments.map(assignment => {
        if (!user.shulId) return { ...assignment, gregDate: null, hDate: null, psukim: null, verseCount: null };
        const date = new Date(`${assignment.dateString}T12:00:00Z`);
        if (!Number.isFinite(date.getTime())) return { ...assignment, gregDate: null, hDate: null, psukim: null, verseCount: null };
        const year = new HDate(date).getFullYear();
        if (!schedules.has(year)) {
            schedules.set(year, new Map(getShulSchedule(database, user.shulId, year)
                .map(reading => [JSON.stringify([reading.dateString, reading.desc]), reading])));
        }
        const reading = schedules.get(year).get(JSON.stringify([assignment.dateString, assignment.desc]));
        const psukim = reading?.psukim[assignment.aliyah - 1];
        return {
            ...assignment,
            gregDate: reading?.gregDate ?? null,
            hDate: reading?.hDate ?? null,
            psukim: psukim && psukim !== 'null' ? psukim : null,
            verseCount: reading?.verseCounts[assignment.aliyah - 1] ?? null,
        };
    });
}

export function getGuestReadingDetails(database, userId, options) {
    const registrations = database.listGuestRegistrations(userId);
    const byShul = new Map();
    for (const registration of registrations) {
        if (!byShul.has(registration.shulId)) byShul.set(registration.shulId, []);
        byShul.get(registration.shulId).push(registration);
    }
    return [...byShul].flatMap(([shulId, entries]) => {
        const assignments = entries.map(({ dateString, desc, aliyah }) => ({ dateString, desc, aliyah }));
        const details = getAssignedReadingDetails(database, { shulId, assignedReadings: assignments }, options);
        return details.map(reading => {
            const { reader, shulName } = entries.find(entry => entry.dateString === reading.dateString && entry.desc === reading.desc && entry.aliyah === reading.aliyah);
            const { id, firstName, lastName, title, pictureUrl, role, assignedReadings } = reader;
            return { ...reading, registrationType: 'guest', shulId, shulName,
                reader: { id, firstName, lastName, title, role, assignedReadings: options?.now
                    ? publishedAssignments(assignedReadings, shulScheduleCalendar(database, shulId, options.now).day, false, schedulePublicationDates(database, shulId)) : assignedReadings,
                    ...(pictureUrl ? { pictureUrl } : {}) } };
        });
    });
}

export function getStarredReadingDetails(database, userId, options) {
    const byShul = new Map();
    for (const reading of database.listStarredReadings(userId)) {
        if (!byShul.has(reading.shulId)) byShul.set(reading.shulId, []);
        byShul.get(reading.shulId).push(reading);
    }
    return [...byShul].flatMap(([shulId, assignedReadings]) =>
        getAssignedReadingDetails(database, { shulId, assignedReadings }, options)
            .map(reading => ({ ...reading, shulName: database.getShul(shulId).name })));
}
