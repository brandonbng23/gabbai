import { defaultDonationSettings, validateDonationDisplaySettings } from '../../interfaces/donation.mts';
import { validatePicture } from '../pictures.mjs';
import { validateAliyahNote } from '../../interfaces/readingNote.mts';
import { validateSignificantPortions } from '../../interfaces/significantPortions.mts';
import { createEventRepository } from './events.mjs';
import { parshaForSignificantDate } from '../../core/significantDate.mts';
import { userTitles } from '../../interfaces/titles.mts';
import { DatabaseSync } from 'node:sqlite';
import { randomInt, randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defaultShulSettings, mergeShulSettings, serializeUserSettings, validateKeys } from './settings.mjs';
import { createMessagingRepository } from './messages.mjs';
import { createNotificationRepository } from './notifications.mjs';
import { earliestPublicationDate } from '../scheduleRelease.mjs';

export const defaultDatabasePath = fileURLToPath(new URL('../../data/gabbai.sqlite', import.meta.url));
const shulFields = ['name', 'websiteUrl', 'donationUrl', 'email', 'phone', 'address', 'torahServiceDay', 'torahServiceTime', 'donationButtonText', 'donationHeadline', 'donationMessage', 'donationHighlightEnabled', 'donationBannerEnabled'];
const userFields = ['shulId', 'firstName', 'lastName', 'hebrewName', 'email', 'phone', 'role', 'title'];

function normalizeShulCode(value) {
    const code = text(value, 'shulCode', true).toUpperCase();
    if (!/^[A-Z]{4}$/.test(code)) throw new TypeError('Enter a four-letter shul code.');
    return code;
}

// Called inside a write transaction so concurrent shul creation cannot reuse a code.
function assignShulCode(db, shulId) {
    const used = new Set(db.prepare('SELECT code FROM shul_codes').all().map(row => row.code));
    const capacity = 26 ** 4;
    const start = randomInt(capacity);
    for (let offset = 0; offset < capacity; offset++) {
        let value = (start + offset) % capacity;
        let code = '';
        for (let i = 0; i < 4; i++) {
            code = String.fromCharCode(65 + value % 26) + code;
            value = Math.floor(value / 26);
        }
        if (code !== 'DEMO' && !used.has(code)) {
            db.prepare('INSERT INTO shul_codes (shul_id, code) VALUES (?, ?)').run(shulId, code);
            return;
        }
    }
    throw new Error('All four-letter shul codes have been assigned.');
}

function text(value, name, required = false) {
    if (typeof value !== 'string' || (required && !value.trim())) {
        throw new TypeError(`${name} must be ${required ? 'a nonempty' : 'a'} string`);
    }
    return value.trim();
}

function email(value) {
    const normalized = text(value, 'email', true).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) throw new TypeError('Invalid email');
    return normalized;
}

function shulValues(input) {
    const day = input.torahServiceDay ?? 'Saturday';
    const time = input.torahServiceTime ?? '';
    if (!['Friday', 'Saturday'].includes(day)) throw new TypeError('Torah service day must be Friday or Saturday.');
    if (typeof time !== 'string' || (time !== '' && !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)))
        throw new TypeError('Choose a valid Torah service time.');
    const donationButtonText = text(input.donationButtonText ?? 'Make a donation', 'Donation button text', true);
    if (donationButtonText.length > 60) throw new TypeError('Donation button text cannot exceed 60 characters.');
    const donation = validateDonationDisplaySettings(Object.fromEntries(Object.keys(defaultDonationSettings).filter(key => Object.hasOwn(input, key)).map(key => [key, input[key]])));
    const normalized = { ...input, ...donation, torahServiceDay: day, torahServiceTime: time, donationButtonText };
    return shulFields.map(key => ['donationHighlightEnabled', 'donationBannerEnabled'].includes(key)
        ? Number(normalized[key]) : text(normalized[key] ?? (key === 'name' ? undefined : ''), key, key === 'name'));
}

function userValues(input) {
    const role = input.role ?? 'member';
    if (!['member', 'admin', 'guest'].includes(role)) throw new TypeError('role must be member, admin, or guest');
    return [input.shulId === null ? null : text(input.shulId, 'shulId', true), text(input.firstName, 'firstName', true),
        text(input.lastName, 'lastName', true), text(input.hebrewName ?? '', 'hebrewName'),
        email(input.email), text(input.phone ?? '', 'phone'), role, text(input.title ?? '', 'title')];
}

function pictureUrl(kind, id, version) {
    return `/api/${kind}/${encodeURIComponent(id)}/picture?v=${encodeURIComponent(version)}`;
}

function decodeShul(row) {
    if (!row) return null;
    return { id: row.id, code: row.join_code, name: row.name, websiteUrl: row.website_url, donationUrl: row.donation_url, donationButtonText: row.donation_button_text,
        donationHeadline: row.donation_headline, donationMessage: row.donation_message,
        donationHighlightEnabled: Boolean(row.donation_highlight_enabled), donationBannerEnabled: Boolean(row.donation_banner_enabled),
        email: row.email, phone: row.phone, address: row.address, isPrivate: Boolean(row.is_private),
        guestAccess: row.guest_access, guestContactVisible: Boolean(row.guest_contact_visible),
        torahServiceDay: row.torah_service_day, torahServiceTime: row.torah_service_time,
        ...(row.picture_version ? { pictureUrl: pictureUrl('shuls', row.id, row.picture_version) } : {}),
        settings: JSON.parse(row.settings_json), createdAt: row.created_at, updatedAt: row.updated_at };
}

function decodeUser(row) {
    if (!row) return null;
    return { id: row.id, shulId: row.shul_id, firstName: row.first_name, lastName: row.last_name,
        hebrewName: row.hebrew_name, email: row.email, phone: row.phone, role: row.role, title: row.title, frozen: Boolean(row.frozen),
        ...(row.picture_version ? { pictureUrl: pictureUrl('users', row.id, row.picture_version) } : {}),
        assignedReadings: JSON.parse(row.assigned_readings_json ?? '[]'),
        settings: JSON.parse(row.settings_json), createdAt: row.created_at, updatedAt: row.updated_at };
}

export function openDatabase(filename = process.env.GABBAI_DATABASE_PATH || defaultDatabasePath) {
    const path = filename === ':memory:' ? filename : resolve(filename);
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
    const db = new DatabaseSync(path);
    function transaction(work) {
        db.exec('BEGIN IMMEDIATE');
        try {
            const result = work();
            db.exec('COMMIT');
            return result;
        } catch (error) {
            db.exec('ROLLBACK');
            throw error;
        }
    }
    try {
        db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL;');
        db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
            version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        ) STRICT`);
        // Rebuilding users must preserve dependent settings and reader assignments.
        const rebuildUsers = (db.prepare('SELECT max(version) AS version FROM schema_migrations').get().version ?? 0) < 13;
        if (rebuildUsers) db.exec('PRAGMA foreign_keys = OFF');
        transaction(() => {
            const version = db.prepare('SELECT max(version) AS version FROM schema_migrations').get().version ?? 0;
            if (version > 39) throw new Error('Database schema is newer than this application');
            if (version < 1) {
                db.exec(readFileSync(new URL('./migrations/001_profiles.sql', import.meta.url), 'utf8'));
                db.prepare('INSERT INTO schema_migrations (version) VALUES (?)').run(1);
            }
            if (version < 2) {
                db.exec(readFileSync(new URL('./migrations/002_initial_shul_versions.sql', import.meta.url), 'utf8'));
                db.prepare('INSERT INTO schema_migrations (version) VALUES (?)').run(2);
            }
            if (version < 3) {
                db.exec(readFileSync(new URL('./migrations/003_reading_locks.sql', import.meta.url), 'utf8'));
                db.prepare('INSERT INTO schema_migrations (version) VALUES (?)').run(3);
            }
            if (version < 4) {
                db.exec(readFileSync(new URL('./migrations/004_reading_occasions.sql', import.meta.url), 'utf8'));
                db.prepare('INSERT INTO schema_migrations (version) VALUES (?)').run(4);
            }
            if (version < 5) {
                db.exec(readFileSync(new URL('./migrations/005_reading_readers.sql', import.meta.url), 'utf8'));
                db.prepare('INSERT INTO schema_migrations (version) VALUES (?)').run(5);
            }
            if (version < 6) {
                db.exec(readFileSync(new URL('./migrations/006_reading_aliyah_counts.sql', import.meta.url), 'utf8'));
                db.prepare('INSERT INTO schema_migrations (version) VALUES (?)').run(6);
            }
            if (version < 7) {
                db.exec(readFileSync(new URL('./migrations/007_guest_role.sql', import.meta.url), 'utf8'));
                db.prepare('INSERT INTO schema_migrations (version) VALUES (?)').run(7);
                if (db.prepare('PRAGMA foreign_key_check').all().length)
                    throw new Error('Guest role migration would violate foreign keys');
            }
            if (version < 8) {
                db.exec(readFileSync(new URL('./migrations/008_profile_pictures.sql', import.meta.url), 'utf8'));
                db.prepare('INSERT INTO schema_migrations (version) VALUES (?)').run(8);
            }
            if (version < 9) {
                db.exec(readFileSync(new URL('./migrations/009_user_readings.sql', import.meta.url), 'utf8'));
                db.prepare('INSERT INTO schema_migrations (version) VALUES (?)').run(9);
            }
            if (version < 10) {
                db.exec(readFileSync(new URL('./migrations/010_shul_codes.sql', import.meta.url), 'utf8'));
                db.prepare('INSERT INTO schema_migrations (version) VALUES (?)').run(10);
            }
            if (version < 11) {
                db.exec(readFileSync(new URL('./migrations/011_letter_shul_codes.sql', import.meta.url), 'utf8'));
                const missing = db.prepare('SELECT id FROM shuls WHERE id NOT IN (SELECT shul_id FROM shul_codes)').all();
                for (const { id } of missing) assignShulCode(db, id);
                db.prepare('INSERT INTO schema_migrations (version) VALUES (?)').run(11);
            }
            if (version < 12) {
                db.exec(readFileSync(new URL('./migrations/012_restore_demo_code.sql', import.meta.url), 'utf8'));
                db.prepare('INSERT INTO schema_migrations (version) VALUES (?)').run(12);
            }
            if (version < 13) {
                db.exec(readFileSync(new URL('./migrations/013_optional_membership.sql', import.meta.url), 'utf8'));
                if (db.prepare('PRAGMA foreign_key_check').all().length)
                    throw new Error('Membership migration would violate foreign keys');
                db.prepare('INSERT INTO schema_migrations (version) VALUES (?)').run(13);
            }
            if (version < 14) {
                db.exec(readFileSync(new URL('./migrations/014_authentication.sql', import.meta.url), 'utf8'));
                db.prepare('INSERT INTO schema_migrations (version) VALUES (?)').run(14);
            }
            if (version < 15) {
                if (!db.prepare('PRAGMA table_info(reading_readers)').all().some(column => column.name === 'registered_by_user_id'))
                    db.exec(readFileSync(new URL('./migrations/015_guest_registration_owners.sql', import.meta.url), 'utf8'));
                db.prepare('INSERT INTO schema_migrations (version) VALUES (?)').run(15);
            }
            if (version < 16) {
                db.exec(readFileSync(new URL('./migrations/016_messages.sql', import.meta.url), 'utf8'));
                db.prepare('INSERT INTO schema_migrations (version) VALUES (?)').run(16);
            }
            if (version < 17) {
                if (!db.prepare('PRAGMA table_info(message_recipients)').all().some(column => column.name === 'deleted_at'))
                    db.exec(readFileSync(new URL('./migrations/017_message_trash.sql', import.meta.url), 'utf8'));
                db.prepare('INSERT INTO schema_migrations (version) VALUES (?)').run(17);
            }
            if (version < 18) {
                if (!db.prepare('PRAGMA table_info(shul_message_receipts)').all().some(column => column.name === 'deleted_at'))
                    db.exec(readFileSync(new URL('./migrations/018_shul_message_trash.sql', import.meta.url), 'utf8'));
                db.prepare('INSERT INTO schema_migrations (version) VALUES (?)').run(18);
            }
            if (version < 19) {
                db.exec(readFileSync(new URL('./migrations/019_message_replies.sql', import.meta.url), 'utf8'));
                db.prepare('INSERT INTO schema_migrations (version) VALUES (?)').run(19);
            }
            if (version < 20) {
                db.exec(readFileSync(new URL('./migrations/020_message_trash_expiration.sql', import.meta.url), 'utf8'));
                db.prepare('INSERT INTO schema_migrations (version) VALUES (?)').run(20);
            }
            if (version < 21) {
                db.exec(readFileSync(new URL('./migrations/021_admin_message_trash.sql', import.meta.url), 'utf8'));
                db.prepare('INSERT INTO schema_migrations (version) VALUES (?)').run(21);
            }
            if (version < 22) {
                db.exec(readFileSync(new URL('./migrations/022_registration_notifications.sql', import.meta.url), 'utf8'));
                db.prepare('INSERT INTO schema_migrations (version) VALUES (?)').run(22);
            }
            if (version < 23) {
                db.exec(readFileSync(new URL('./migrations/023_admin_daily_reports.sql', import.meta.url), 'utf8'));
                db.prepare('INSERT INTO schema_migrations (version) VALUES (?)').run(23);
            }
            if (version < 24) {
                if (!db.prepare('PRAGMA table_info(shul_notification_settings)').all().some(column => column.name === 'report_time'))
                    db.exec(readFileSync(new URL('./migrations/024_report_schedule.sql', import.meta.url), 'utf8'));
                db.prepare('INSERT INTO schema_migrations (version) VALUES (?)').run(24);
            }
            if (version < 25) {
                db.exec(readFileSync(new URL('./migrations/025_summary_windows.sql', import.meta.url), 'utf8'));
                db.prepare('INSERT INTO schema_migrations (version) VALUES (?)').run(25);
            }
            if (version < 26) {
                db.exec(readFileSync(new URL('./migrations/026_starred_readings.sql', import.meta.url), 'utf8'));
                db.prepare('INSERT INTO schema_migrations (version) VALUES (?)').run(26);
            }
            if (version < 27) {
                db.exec(readFileSync(new URL('./migrations/027_aliyah_notes.sql', import.meta.url), 'utf8'));
                db.prepare('INSERT INTO schema_migrations (version) VALUES (?)').run(27);
            }
            if (version < 28) {
                db.exec(readFileSync(new URL('./migrations/028_longer_aliyah_notes.sql', import.meta.url), 'utf8'));
                db.prepare('INSERT INTO schema_migrations (version) VALUES (?)').run(28);
            }
            if (version < 29) {
                if (!db.prepare('PRAGMA table_info(shul_notification_settings)').all().some(column => column.name === 'report_days'))
                    db.exec(readFileSync(new URL('./migrations/029_summary_delivery_days.sql', import.meta.url), 'utf8'));
                db.prepare('INSERT INTO schema_migrations (version) VALUES (?)').run(29);
            }
            if (version < 30) {
                if (!db.prepare('PRAGMA table_info(shuls)').all().some(column => column.name === 'torah_service_day'))
                    db.exec(readFileSync(new URL('./migrations/030_torah_service_time.sql', import.meta.url), 'utf8'));
                db.prepare('INSERT INTO schema_migrations (version) VALUES (?)').run(30);
            }
            if (version < 31) {
                if (!db.prepare('PRAGMA table_info(users)').all().some(column => column.name === 'frozen'))
                    db.exec(readFileSync(new URL('./migrations/031_frozen_accounts.sql', import.meta.url), 'utf8'));
                db.prepare('INSERT INTO schema_migrations (version) VALUES (?)').run(31);
            }
            if (version < 32) {
                db.exec(readFileSync(new URL('./migrations/032_shul_events.sql', import.meta.url), 'utf8'));
                db.prepare('INSERT INTO schema_migrations (version) VALUES (?)').run(32);
            }
            if (version < 33) {
                db.exec(readFileSync(new URL('./migrations/033_shul_link_analytics.sql', import.meta.url), 'utf8'));
                if (!db.prepare('PRAGMA table_info(shul_events)').all().some(column => column.name === 'registration_clicks'))
                    db.exec('ALTER TABLE shul_events ADD COLUMN registration_clicks INTEGER NOT NULL DEFAULT 0 CHECK (registration_clicks >= 0)');
                db.prepare('INSERT INTO schema_migrations (version) VALUES (?)').run(33);
            }
            if (version < 34) {
                if (!db.prepare('PRAGMA table_info(shuls)').all().some(column => column.name === 'donation_button_text'))
                    db.exec(readFileSync(new URL('./migrations/034_donation_button_text.sql', import.meta.url), 'utf8'));
                db.prepare('INSERT INTO schema_migrations (version) VALUES (?)').run(34);
            }
            if (version < 35) {
                if (!db.prepare('PRAGMA table_info(shuls)').all().some(column => column.name === 'donation_headline'))
                    db.exec(readFileSync(new URL('./migrations/035_donation_display.sql', import.meta.url), 'utf8'));
                db.prepare('INSERT INTO schema_migrations (version) VALUES (?)').run(35);
            }
            if (version < 36) {
                db.exec(readFileSync(new URL('./migrations/036_schedule_publication_dates.sql', import.meta.url), 'utf8'));
                db.prepare('INSERT INTO schema_migrations (version) VALUES (?)').run(36);
            }
            if (version < 37) {
                db.exec(readFileSync(new URL('./migrations/037_multiple_shul_memberships.sql', import.meta.url), 'utf8'));
                db.prepare('INSERT INTO schema_migrations (version) VALUES (?)').run(37);
            }
            if (version < 38) {
                if (!db.prepare('PRAGMA table_info(shuls)').all().some(column => column.name === 'is_private'))
                    db.exec('ALTER TABLE shuls ADD COLUMN is_private INTEGER NOT NULL DEFAULT 0 CHECK (is_private IN (0, 1))');
                db.exec(readFileSync(new URL('./migrations/038_private_shuls.sql', import.meta.url), 'utf8'));
                db.prepare('INSERT INTO schema_migrations (version) VALUES (?)').run(38);
            }
            if (version < 39) {
                const columns = db.prepare('PRAGMA table_info(shuls)').all().map(column => column.name);
                if (!columns.includes('guest_access'))
                    db.exec("ALTER TABLE shuls ADD COLUMN guest_access TEXT NOT NULL DEFAULT 'none' CHECK (guest_access IN ('none', 'view', 'register'))");
                if (!columns.includes('guest_contact_visible'))
                    db.exec('ALTER TABLE shuls ADD COLUMN guest_contact_visible INTEGER NOT NULL DEFAULT 1 CHECK (guest_contact_visible IN (0, 1))');
                db.exec(readFileSync(new URL('./migrations/039_guest_access.sql', import.meta.url), 'utf8'));
                db.prepare('INSERT INTO schema_migrations (version) VALUES (?)').run(39);
            }
        });
        if (rebuildUsers) db.exec('PRAGMA foreign_keys = ON');
    } catch (error) {
        db.close();
        throw error;
    }

    const shulQuery = 'SELECT s.*, c.code AS join_code, p.settings_json, pic.version AS picture_version FROM shuls s JOIN shul_codes c ON c.shul_id = s.id JOIN shul_settings p ON p.shul_id = s.id LEFT JOIN shul_pictures pic ON pic.shul_id = s.id';
    const userQuery = `SELECT u.*, p.settings_json, pic.version AS picture_version,
        (SELECT json_group_array(json_object('dateString', reading_date, 'desc', reading_name, 'aliyah', aliyah))
            FROM (SELECT reading_date, reading_name, aliyah FROM reading_readers
                WHERE user_id = u.id AND shul_id = u.shul_id
                ORDER BY reading_date, reading_name, aliyah)) AS assigned_readings_json
        FROM users u JOIN user_settings p ON p.user_id = u.id LEFT JOIN user_pictures pic ON pic.user_id = u.id`;
    const getShul = id => decodeShul(db.prepare(`${shulQuery} WHERE s.id = ?`).get(id));
    const memberQuery = `SELECT u.id, u.first_name, u.last_name, u.hebrew_name, u.email, u.phone, u.title,
        u.created_at, u.updated_at, m.shul_id, m.role, m.frozen, p.settings_json, pic.version AS picture_version,
        (SELECT json_group_array(json_object('dateString', reading_date, 'desc', reading_name, 'aliyah', aliyah))
            FROM (SELECT reading_date, reading_name, aliyah FROM reading_readers
                WHERE user_id = u.id AND shul_id = m.shul_id
                ORDER BY reading_date, reading_name, aliyah)) AS assigned_readings_json
        FROM users u JOIN shul_memberships m ON m.user_id = u.id
        JOIN user_settings p ON p.user_id = u.id LEFT JOIN user_pictures pic ON pic.user_id = u.id`;
    const listMemberships = userId => db.prepare(`SELECT m.shul_id AS shulId, s.name AS shulName, m.role, m.frozen,
        c.code, pic.version AS picture_version FROM shul_memberships m JOIN shuls s ON s.id = m.shul_id
        JOIN shul_codes c ON c.shul_id = s.id LEFT JOIN shul_pictures pic ON pic.shul_id = s.id
        WHERE m.user_id = ? ORDER BY s.name, s.id`).all(userId).map(({ picture_version, ...row }) => ({ ...row,
            frozen: Boolean(row.frozen), ...(picture_version ? { pictureUrl: pictureUrl('shuls', row.shulId, picture_version) } : {}) }));
    function getUser(id, shulId) {
        const user = decodeUser(shulId === undefined
            ? db.prepare(`${userQuery} WHERE u.id = ?`).get(id)
            : db.prepare(`${memberQuery} WHERE u.id = ? AND m.shul_id = ?`).get(id, shulId));
        return user;
    }
    function selectMembership(userId, shulId) {
        const membership = db.prepare('SELECT * FROM shul_memberships WHERE user_id = ? AND shul_id = ?').get(userId, shulId);
        if (!membership) throw Object.assign(new Error('Your account is not connected to that shul.'), { status: 403 });
        db.prepare("UPDATE users SET shul_id = ?, role = ?, frozen = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?")
            .run(shulId, membership.role, membership.frozen, userId);
        return getUser(userId);
    }
    function removeMembership(userId, shulId) {
        const current = getUser(userId);
        db.prepare('DELETE FROM shul_memberships WHERE user_id = ? AND shul_id = ?').run(userId, shulId);
        if (current.shulId !== shulId) return;
        const next = db.prepare('SELECT shul_id FROM shul_memberships WHERE user_id = ? ORDER BY created_at, shul_id LIMIT 1').get(userId);
        if (next) selectMembership(userId, next.shul_id);
        else db.prepare("UPDATE users SET shul_id = NULL, role = CASE WHEN role = 'admin' THEN 'member' ELSE role END, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?").run(userId);
    }
    function insertShul(input) {
        validateKeys(input, [...shulFields, 'settings'], 'shul');
        const values = shulValues(input);
        const settings = mergeShulSettings(defaultShulSettings(input.settings?.hebYear), input.settings ?? {});
        const id = randomUUID();
        db.prepare(`INSERT INTO shuls (id, name, website_url, donation_url, email, phone, address, torah_service_day, torah_service_time, donation_button_text, donation_headline, donation_message, donation_highlight_enabled, donation_banner_enabled)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(id, ...values);
        assignShulCode(db, id);
        db.prepare('INSERT INTO shul_settings (shul_id, settings_json) VALUES (?, ?)').run(id, JSON.stringify(settings));
        const info = Object.fromEntries(shulFields.map((key, index) => [key, ['donationHighlightEnabled', 'donationBannerEnabled'].includes(key) ? Boolean(values[index]) : values[index]]));
        db.prepare(`INSERT INTO shul_initial_versions (shul_id, info_json, settings_json, source)
            VALUES (?, ?, ?, 'creation')`).run(id, JSON.stringify(info), JSON.stringify(settings));
        return getShul(id);
    }

    function insertAccount(input, passwordHash, tokenHash, expiresAt) {
        const values = userValues(input);
        const id = randomUUID();
        db.prepare(`INSERT INTO users (id, shul_id, first_name, last_name, hebrew_name, email, phone, role, title)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(id, ...values);
        db.prepare("INSERT INTO user_settings (user_id, settings_json) VALUES (?, '{}')").run(id);
        db.prepare('INSERT INTO user_credentials (user_id, password_hash) VALUES (?, ?)').run(id, passwordHash);
        if (tokenHash !== undefined)
            db.prepare('INSERT INTO user_sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').run(tokenHash, id, expiresAt);
        return getUser(id);
    }

    function requestToJoin(user, shul, { emailEnabled = false, now = new Date() } = {}) {
        const added = db.prepare('INSERT OR IGNORE INTO shul_join_requests (shul_id, user_id) VALUES (?, ?)').run(shul.id, user.id);
        if (!added.changes) return;
        const admins = db.prepare("SELECT user_id FROM shul_memberships WHERE shul_id = ? AND role = 'admin' AND frozen = 0").all(shul.id);
        const recipientIds = admins.map(row => row.user_id);
        const message = recordAccessNotice(shul.id, { recipientIds, subject: 'New request to join your shul',
            body: `${user.firstName} ${user.lastName} (${user.email}) asked to join ${shul.name}. Approve or decline the request in Shul Management, under Requests to Join.` });
        if (message && emailEnabled) queueJoinRequestEmails({ shulId: shul.id, userId: user.id, recipientIds, message, now });
    }

    function removeJoinRequest(shulId, userId) {
        const removed = db.prepare('DELETE FROM shul_join_requests WHERE shul_id = ? AND user_id = ?').run(shulId, userId).changes > 0;
        if (removed) dropJoinRequestEmails(shulId, userId);
        return removed;
    }

    function requireShulAdmin(actorId, shulId) {
        const actor = getUser(actorId);
        if (!actor || actor.frozen || actor.role !== 'admin' || actor.shulId !== shulId)
            throw Object.assign(new Error('Only this shul’s active administrators can manage who joins.'), { status: 403 });
        return requireRecord(getShul(shulId), 'Shul');
    }

    function requireRecord(record, name) {
        if (!record) throw new Error(`${name} not found`);
        return record;
    }

    function writePicture(kind, id, png) {
        if (!['users', 'shuls'].includes(kind)) throw new TypeError('Invalid picture owner');
        if (png !== null) validatePicture(png);
        const table = kind === 'users' ? 'user_pictures' : 'shul_pictures';
        const column = kind === 'users' ? 'user_id' : 'shul_id';
        requireRecord(kind === 'users' ? getUser(id) : getShul(id), 'Profile');
        if (png === null) db.prepare(`DELETE FROM ${table} WHERE ${column} = ?`).run(id);
        else db.prepare(`INSERT INTO ${table} (${column}, png, version) VALUES (?, ?, ?)
            ON CONFLICT (${column}) DO UPDATE SET png = excluded.png, version = excluded.version`)
            .run(id, png, randomUUID());
    }

    function guestReaderValues(shulId, guest) {
        validateKeys(guest, ['title', 'firstName', 'lastName', 'hebrewName', 'email', 'phone'], 'guest');
        for (const value of Object.values(guest)) {
            if (typeof value !== 'string' || value.length > 254) throw new TypeError('Guest fields must be strings of at most 254 characters.');
        }
        if (!userTitles.includes(guest.title)) throw new TypeError('Choose a title from the list.');
        return userValues({ ...guest, shulId, role: 'guest' });
    }

    function saveGuestReader(shulId, guest) {
        const values = guestReaderValues(shulId, guest);
        const existingId = db.prepare('SELECT id FROM users WHERE email = ? COLLATE NOCASE').get(values[4])?.id;
        if (existingId) {
            const existing = getUser(existingId, shulId) ?? getUser(existingId);
            if (existing.frozen) throw Object.assign(new Error('This guest account is frozen and cannot register readings.'), { status: 403 });
            if (existing.shulId !== shulId || existing.role !== 'guest')
                throw Object.assign(new Error('This email belongs to a member, administrator, or another shul. Choose their profile or use another email.'), { status: 409 });
            db.prepare(`UPDATE users SET first_name = ?, last_name = ?, hebrew_name = ?, email = ?, phone = ?, title = ?,
                updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`)
                .run(values[1], values[2], values[3], values[4], values[5], values[7], existingId);
            return existingId;
        }
        const id = randomUUID();
        db.prepare(`INSERT INTO users (id, shul_id, first_name, last_name, hebrew_name, email, phone, role, title)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(id, ...values);
        db.prepare("INSERT INTO user_settings (user_id, settings_json) VALUES (?, '{}')").run(id);
        return id;
    }

    function setReadingLocks(shulId, patches) {
        if (!Array.isArray(patches) || patches.length === 0 || patches.length > 1000) {
            throw new TypeError('Provide between 1 and 1000 reading lock changes');
        }
        const values = patches.map(patch => {
            validateKeys(patch, 'aliyahCount' in patch ? ['dateString', 'desc', 'aliyahCount'] : 'readerId' in patch ? ['dateString', 'desc', 'aliyah', 'readerId', 'guest'] : 'note' in patch ? ['dateString', 'desc', 'aliyah', 'note'] : 'manualOccasions' in patch ? ['dateString', 'desc', 'manualOccasions'] : ['dateString', 'desc', 'aliyah', 'locked'], 'reading adjustment');
            const { dateString, desc, locked, aliyah = 0 } = patch;
            if (typeof dateString !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateString)
                || !Number.isFinite(Date.parse(dateString))
                || new Date(dateString).toISOString().slice(0, 10) !== dateString) {
                throw new TypeError('Invalid reading date');
            }
            text(desc, 'reading name', true);
            if ('aliyahCount' in patch) {
                if (patch.aliyahCount !== null && (!Number.isInteger(patch.aliyahCount) || patch.aliyahCount < 1 || patch.aliyahCount > 7))
                    throw new TypeError('Choose an aliyah count from 1 to 7');
                return { count: [shulId, dateString, desc, patch.aliyahCount] };
            }
            if ('manualOccasions' in patch) {
                const labels = patch.manualOccasions;
                if (!Array.isArray(labels) || labels.length > 100 || labels.some(label =>
                    typeof label !== 'string' || !label.trim() || label !== label.trim() || label.length > 120)
                    || new Set(labels.map(label => label.toLowerCase())).size !== labels.length) {
                    throw new TypeError('Provide up to 100 unique occasions, each between 1 and 120 characters');
                }
                return { occasions: [shulId, dateString, desc, JSON.stringify(labels)] };
            }
            if (!Number.isInteger(aliyah) || aliyah < 0 || aliyah > 9) throw new TypeError('Invalid aliyah');
            if ('note' in patch) {
                if (aliyah < 1) throw new TypeError('Choose an aliyah for the note.');
                return { note: [shulId, dateString, desc, aliyah, validateAliyahNote(patch.note)] };
            }
            if ('readerId' in patch) {
                if (aliyah < 1) throw new TypeError('A reader must be assigned to an aliyah from 1 to 9');
                if ('guest' in patch) {
                    if (patch.readerId !== null) throw new TypeError('Choose a guest or an existing reader, not both.');
                    guestReaderValues(shulId, patch.guest);
                    return { guestReader: [shulId, dateString, desc, aliyah, patch.guest] };
                }
                if (patch.readerId !== null) {
                    const reader = typeof patch.readerId === 'string' ? getUser(patch.readerId, shulId) : null;
                    if (!reader || reader.shulId !== shulId) throw new TypeError('Choose a user from this shul');
                }
                return { reader: [shulId, dateString, desc, aliyah, patch.readerId] };
            }
            if (typeof locked !== 'boolean') throw new TypeError('locked must be a boolean');
            return [shulId, dateString, desc, aliyah, Number(locked)];
        });
        return transaction(() => {
            requireRecord(getShul(shulId), 'Shul');
            const statement = db.prepare(`INSERT INTO reading_locks (shul_id, reading_date, reading_name, aliyah, locked)
                VALUES (?, ?, ?, ?, ?)
                ON CONFLICT (shul_id, reading_date, reading_name, aliyah)
                DO UPDATE SET locked = excluded.locked`);
            const occasionsStatement = db.prepare(`INSERT INTO reading_occasions (shul_id, reading_date, reading_name, occasions_json)
                VALUES (?, ?, ?, ?) ON CONFLICT (shul_id, reading_date, reading_name)
                DO UPDATE SET occasions_json = excluded.occasions_json`);
            const readerStatement = db.prepare(`INSERT INTO reading_readers (shul_id, reading_date, reading_name, aliyah, user_id)
                VALUES (?, ?, ?, ?, ?) ON CONFLICT (shul_id, reading_date, reading_name, aliyah)
                DO UPDATE SET user_id = excluded.user_id, registered_by_user_id = NULL`);
            const removeReader = db.prepare(`DELETE FROM reading_readers
                WHERE shul_id = ? AND reading_date = ? AND reading_name = ? AND aliyah = ?`);
            const countStatement = db.prepare(`INSERT INTO reading_aliyah_counts (shul_id, reading_date, reading_name, aliyah_count)
                VALUES (?, ?, ?, ?) ON CONFLICT (shul_id, reading_date, reading_name)
                DO UPDATE SET aliyah_count = excluded.aliyah_count`);
            const removeCount = db.prepare('DELETE FROM reading_aliyah_counts WHERE shul_id = ? AND reading_date = ? AND reading_name = ?');
            const noteStatement = db.prepare(`INSERT INTO reading_aliyah_notes (shul_id, reading_date, reading_name, aliyah, note)
                VALUES (?, ?, ?, ?, ?) ON CONFLICT (shul_id, reading_date, reading_name, aliyah)
                DO UPDATE SET note = excluded.note`);
            const removeNote = db.prepare(`DELETE FROM reading_aliyah_notes
                WHERE shul_id = ? AND reading_date = ? AND reading_name = ? AND aliyah = ?`);
            for (const value of values) {
                if (value.guestReader) {
                    const [shulId, dateString, desc, aliyah, guest] = value.guestReader;
                    readerStatement.run(shulId, dateString, desc, aliyah, saveGuestReader(shulId, guest));
                    continue;
                }
                if (value.note) {
                    if (value.note[4] === '') removeNote.run(...value.note.slice(0, 4));
                    else noteStatement.run(...value.note);
                    continue;
                }
                if (value.count) {
                    if (value.count[3] === null) removeCount.run(...value.count.slice(0, 3));
                    else countStatement.run(...value.count);
                    continue;
                }
                if (value.reader) {
                    const readerId = value.reader[4];
                    if (readerId === null) removeReader.run(...value.reader.slice(0, 4));
                    else {
                        if (!getUser(readerId, shulId)) throw new TypeError('Choose a user from this shul');
                        readerStatement.run(...value.reader);
                    }
                } else if (value.occasions) occasionsStatement.run(...value.occasions);
                else statement.run(...value);
            }
        });
    }

    const { recordReadingConfirmation, recordSystemNotification, recordAccessNotice, ...messaging } = createMessagingRepository(db, { transaction, getUser, getShul });
    const { recordRegistrationNotifications, queueJoinRequestEmails, dropJoinRequestEmails, ...notifications } = createNotificationRepository(db, { transaction, getUser, getShul, recordSystemNotification });
    messaging.purgeExpiredMessages();
    return {
        ...messaging,
        ...notifications,
        ...createEventRepository(db, { getShul, getUser, transaction }),
        path,
        close: () => db.close(),
        listStarredReadings(userId) {
            return db.prepare(`SELECT shul_id AS shulId, reading_date AS dateString,
                reading_name AS desc, aliyah FROM starred_readings WHERE user_id = ?
                ORDER BY reading_date, reading_name, aliyah`).all(userId);
        },
        setReadingStar(userId, { shulId, dateString, desc, aliyah }, starred) {
            const values = [userId, shulId, dateString, desc, aliyah];
            if (starred) db.prepare(`INSERT INTO starred_readings
                (user_id, shul_id, reading_date, reading_name, aliyah) VALUES (?, ?, ?, ?, ?)
                ON CONFLICT DO NOTHING`).run(...values);
            else db.prepare(`DELETE FROM starred_readings WHERE user_id = ? AND shul_id = ?
                AND reading_date = ? AND reading_name = ? AND aliyah = ?`).run(...values);
        },
        getShul,
        listSchedulePublicationDates(shulId) {
            return db.prepare('SELECT hebrew_year AS year, congregation_date AS congregationDate FROM schedule_publication_dates WHERE shul_id = ?')
                .all(shulId).map(row => ({ year: row.year, congregationDate: row.congregationDate }));
        },
        setSchedulePublicationDate(shulId, year, congregationDate) {
            requireRecord(getShul(shulId), 'Shul');
            if (!Number.isInteger(year) || year < 1 || year > 9999) throw new TypeError('Choose a valid Hebrew year.');
            if (typeof congregationDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(congregationDate)
                || !Number.isFinite(Date.parse(`${congregationDate}T12:00:00Z`))
                || new Date(`${congregationDate}T12:00:00Z`).toISOString().slice(0, 10) !== congregationDate)
                throw new TypeError('Choose a valid congregation publication date.');
            const earliestDate = earliestPublicationDate(year);
            if (congregationDate < earliestDate)
                throw new TypeError(`Publication cannot be earlier than July 1, ${earliestDate.slice(0, 4)}.`);
            db.prepare(`INSERT INTO schedule_publication_dates (shul_id, hebrew_year, congregation_date) VALUES (?, ?, ?)
                ON CONFLICT (shul_id, hebrew_year) DO UPDATE SET congregation_date = excluded.congregation_date`)
                .run(shulId, year, congregationDate);
        },
        getPicture(kind, id) {
            if (!['users', 'shuls'].includes(kind)) throw new TypeError('Invalid picture owner');
            const table = kind === 'users' ? 'user_pictures' : 'shul_pictures';
            const column = kind === 'users' ? 'user_id' : 'shul_id';
            return db.prepare(`SELECT png, version FROM ${table} WHERE ${column} = ?`).get(id) ?? null;
        },
        setPicture(kind, id, png) {
            return transaction(() => {
                writePicture(kind, id, png);
                return kind === 'users' ? getUser(id) : getShul(id);
            });
        },
        listReadingAliyahCounts(shulId) {
            return db.prepare('SELECT reading_date, reading_name, aliyah_count FROM reading_aliyah_counts WHERE shul_id = ?')
                .all(shulId).map(row => ({ dateString: row.reading_date, desc: row.reading_name, aliyahCount: row.aliyah_count }));
        },
        listGuestRegistrations(userId) {
            return db.prepare(`SELECT r.shul_id, s.name AS shul_name, r.reading_date, r.reading_name, r.aliyah, r.user_id
                FROM reading_readers r JOIN shuls s ON s.id = r.shul_id
                JOIN shul_memberships m ON m.user_id = r.user_id AND m.shul_id = r.shul_id
                WHERE r.registered_by_user_id = ?
                ORDER BY r.reading_date, r.reading_name, r.aliyah`).all(userId)
                .map(row => ({ shulId: row.shul_id, shulName: row.shul_name, dateString: row.reading_date,
                    desc: row.reading_name, aliyah: row.aliyah, reader: getUser(row.user_id, row.shul_id) }));
        },
        listReadingReaders(shulId) {
            const rows = db.prepare(`SELECT r.reading_date, r.reading_name, r.aliyah, u.id, u.first_name, u.last_name, u.email, m.role, u.title, pic.version AS picture_version
                FROM reading_readers r JOIN users u ON u.id = r.user_id
                JOIN shul_memberships m ON m.user_id = u.id AND m.shul_id = r.shul_id
                LEFT JOIN user_pictures pic ON pic.user_id = u.id WHERE r.shul_id = ?
                ORDER BY r.reading_date, r.reading_name, r.aliyah`).all(shulId);
            const assignedByUser = new Map();
            for (const row of rows) {
                if (!assignedByUser.has(row.id)) assignedByUser.set(row.id, []);
                assignedByUser.get(row.id).push({ dateString: row.reading_date, desc: row.reading_name, aliyah: row.aliyah });
            }
            return rows.map(row => ({ dateString: row.reading_date, desc: row.reading_name, aliyah: row.aliyah,
                reader: { id: row.id, firstName: row.first_name, lastName: row.last_name,
                    email: row.email, role: row.role, title: row.title,
                    assignedReadings: assignedByUser.get(row.id) ?? [],
                    ...(row.picture_version ? { pictureUrl: pictureUrl('users', row.id, row.picture_version) } : {}) } }));
        },
        listReadingOccasions(shulId) {
            return db.prepare('SELECT reading_date, reading_name, occasions_json FROM reading_occasions WHERE shul_id = ?')
                .all(shulId).map(row => ({ dateString: row.reading_date, desc: row.reading_name,
                    manualOccasions: JSON.parse(row.occasions_json) }));
        },
        listReadingNotes(shulId) {
            return db.prepare(`SELECT reading_date AS dateString, reading_name AS desc, aliyah, note
                FROM reading_aliyah_notes WHERE shul_id = ?`).all(shulId);
        },
        listReadingLocks(shulId) {
            return db.prepare('SELECT reading_date, reading_name, aliyah, locked FROM reading_locks WHERE shul_id = ?')
                .all(shulId).map(row => ({ dateString: row.reading_date, desc: row.reading_name,
                    aliyah: row.aliyah, locked: Boolean(row.locked) }));
        },
        setReadingLocks,
        setReadingLock(shulId, patch) {
            return setReadingLocks(shulId, [patch]);
        },
        getInitialShulVersion(id) {
            const row = db.prepare('SELECT * FROM shul_initial_versions WHERE shul_id = ?').get(id);
            return row ? { info: { ...defaultDonationSettings, donationButtonText: 'Make a donation', torahServiceDay: 'Saturday', torahServiceTime: '', ...JSON.parse(row.info_json) }, settings: JSON.parse(row.settings_json),
                source: row.source, capturedAt: row.captured_at } : null;
        },
        getUser,
        listMemberships,
        getCredentials(value) {
            const row = db.prepare(`SELECT u.id, c.password_hash FROM users u
                LEFT JOIN user_credentials c ON c.user_id = u.id WHERE u.email = ?`).get(email(value));
            return row ? { userId: row.id, passwordHash: row.password_hash ?? null } : null;
        },
        createAccount(input, passwordHash, tokenHash, expiresAt, emailOptions) {
            validateKeys(input, ['shulCode', 'title', 'firstName', 'lastName', 'hebrewName', 'email', 'phone'], 'registration');
            return transaction(() => {
                const shul = db.prepare('SELECT shul_id FROM shul_codes WHERE code = ?').get(normalizeShulCode(input.shulCode));
                if (!shul) throw new TypeError('No shul matches that code. Check with your shul administrator.');
                const target = getShul(shul.shul_id);
                // A private shul's code only asks to join; the account has no shul until it is approved.
                const user = insertAccount({ ...input, shulId: target.isPrivate ? null : target.id, role: 'member' }, passwordHash, tokenHash, expiresAt);
                if (target.isPrivate) requestToJoin(user, target, emailOptions);
                return user;
            });
        },
        createShulAccount(input, shulInput, passwordHash, tokenHash, expiresAt) {
            validateKeys(input, ['title', 'firstName', 'lastName', 'hebrewName', 'email', 'phone'], 'registration');
            return transaction(() => {
                const shul = insertShul(shulInput);
                return insertAccount({ ...input, shulId: shul.id, role: 'admin' }, passwordHash, tokenHash, expiresAt);
            });
        },
        createMemberAccount(shulId, actorId, input, passwordHash) {
            validateKeys(input, ['title', 'firstName', 'lastName', 'hebrewName', 'email', 'phone', 'picture'], 'member');
            return transaction(() => {
                const actor = getUser(actorId);
                if (!actor || actor.frozen || actor.role !== 'admin' || actor.shulId !== shulId)
                    throw Object.assign(new Error('Only this shul’s active administrators can create member accounts.'), { status: 403 });
                if (input.title && !userTitles.includes(input.title)) throw new TypeError('Choose a title from the list.');
                const user = insertAccount({ ...input, shulId, role: 'member' }, passwordHash);
                if (input.picture !== undefined && input.picture !== null) writePicture('users', user.id, input.picture);
                return getUser(user.id);
            });
        },
        joinShul(userId, code, emailOptions) {
            return transaction(() => {
                const user = requireRecord(getUser(userId), 'User');
                if (user.frozen) throw Object.assign(new Error('Frozen accounts cannot join a shul.'), { status: 403 });
                const shul = db.prepare('SELECT shul_id FROM shul_codes WHERE code = ?').get(normalizeShulCode(code));
                if (!shul) throw new TypeError('No shul matches that code. Check the code or search for your shul.');
                if (getUser(userId, shul.shul_id))
                    throw Object.assign(new Error('You are already connected to this shul. Select it in the shul switcher.'), { status: 409 });
                const target = getShul(shul.shul_id);
                if (target.isPrivate) {
                    requestToJoin(user, target, emailOptions);
                    return { pending: true, shulId: target.id, shulName: target.name };
                }
                db.prepare("INSERT INTO shul_memberships (user_id, shul_id, role) VALUES (?, ?, 'member')").run(user.id, target.id);
                removeJoinRequest(target.id, user.id);
                return selectMembership(user.id, target.id);
            });
        },
        setShulPrivacy(shulId, actorId, isPrivate, { guestAccess, guestContactVisible } = {}) {
            if (typeof isPrivate !== 'boolean') throw new TypeError('Choose private or public.');
            if (guestAccess !== undefined && !['none', 'view', 'register'].includes(guestAccess)) throw new TypeError('Choose what guests can do.');
            if (guestContactVisible !== undefined && typeof guestContactVisible !== 'boolean') throw new TypeError('Choose whether guests can see your contact details.');
            return transaction(() => {
                const current = requireShulAdmin(actorId, shulId);
                // Going private hides contact details unless the administrator chooses otherwise.
                const contactVisible = guestContactVisible ?? (isPrivate && !current.isPrivate ? false : current.guestContactVisible);
                db.prepare("UPDATE shuls SET is_private = ?, guest_access = ?, guest_contact_visible = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?").run(Number(isPrivate), guestAccess ?? current.guestAccess, Number(contactVisible), shulId);
                return getShul(shulId);
            });
        },
        listUserJoinRequests(userId) {
            return db.prepare(`SELECT r.shul_id AS shulId, s.name AS shulName, r.created_at AS createdAt
                FROM shul_join_requests r JOIN shuls s ON s.id = r.shul_id WHERE r.user_id = ? ORDER BY r.created_at, s.id`).all(userId).map(row => ({ ...row }));
        },
        cancelJoinRequest(userId, shulId) {
            return transaction(() => removeJoinRequest(shulId, userId));
        },
        listShulJoinRequests(shulId, actorId) {
            requireShulAdmin(actorId, shulId);
            return db.prepare(`SELECT u.id AS userId, u.title, u.first_name AS firstName, u.last_name AS lastName, u.email, r.created_at AS createdAt
                FROM shul_join_requests r JOIN users u ON u.id = r.user_id WHERE r.shul_id = ? ORDER BY r.created_at, u.id`).all(shulId).map(row => ({ ...row }));
        },
        decideJoinRequest(shulId, actorId, userId, approve) {
            if (typeof approve !== 'boolean') throw new TypeError('Approve or decline the request.');
            return transaction(() => {
                const shul = requireShulAdmin(actorId, shulId);
                if (!removeJoinRequest(shulId, userId))
                    throw Object.assign(new Error('This request was already handled or withdrawn.'), { status: 404 });
                if (!approve) return null;
                if (!getUser(userId, shulId)) {
                    db.prepare("INSERT INTO shul_memberships (user_id, shul_id, role) VALUES (?, ?, 'member')").run(userId, shulId);
                    // Only open the shul for someone who has none; never switch an active shul from here.
                    if (!getUser(userId).shulId) selectMembership(userId, shulId);
                    recordAccessNotice(shulId, { recipientIds: [userId], subject: 'Your request to join was approved',
                        body: `You’re now a member of ${shul.name}. Choose it from Your Shuls to see its schedule and register for readings.` });
                }
                return getUser(userId, shulId);
            });
        },
        switchShul(userId, shulId) {
            if (typeof shulId !== 'string' || !shulId || shulId.length > 254) throw new TypeError('Choose a connected shul.');
            return transaction(() => {
                requireRecord(getUser(userId), 'User');
                return selectMembership(userId, shulId);
            });
        },
        createShulForUser(userId, shulInput, expectedShulId) {
            return transaction(() => {
                const user = requireRecord(getUser(userId), 'User');
                if (user.frozen) throw Object.assign(new Error('Frozen accounts cannot register a shul.'), { status: 403 });
                if (user.shulId !== expectedShulId)
                    throw Object.assign(new Error('Your shul membership changed. Reload before registering your shul.'), { status: 409 });
                const shul = insertShul(shulInput);
                db.prepare("UPDATE users SET shul_id = ?, role = 'admin', frozen = 0, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?")
                    .run(shul.id, user.id);
                return getUser(user.id);
            });
        },
        setPasswordHash(userId, passwordHash, session) {
            return transaction(() => {
                const user = requireRecord(getUser(userId), 'User');
                if (user.frozen) throw Object.assign(new Error('This account is frozen and cannot change its password.'), { status: 403 });
                if (session) {
                    const current = db.prepare('SELECT password_hash FROM user_credentials WHERE user_id = ?').get(userId)?.password_hash ?? null;
                    if (current !== session.expectedHash) {
                        const error = new Error('Your password changed. Sign in again before updating it.');
                        error.status = 409;
                        throw error;
                    }
                }
                db.prepare(`INSERT INTO user_credentials (user_id, password_hash) VALUES (?, ?)
                    ON CONFLICT(user_id) DO UPDATE SET password_hash = excluded.password_hash`).run(userId, passwordHash);
                db.prepare('DELETE FROM user_sessions WHERE user_id = ?').run(userId);
                if (session) db.prepare('INSERT INTO user_sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
                    .run(session.tokenHash, userId, session.expiresAt);
            });
        },
        createSession(userId, tokenHash, expiresAt, expectedPasswordHash) {
            transaction(() => {
                if (expectedPasswordHash !== undefined
                    && db.prepare('SELECT password_hash FROM user_credentials WHERE user_id = ?').get(userId)?.password_hash !== expectedPasswordHash) {
                    const error = new Error('Email or password is incorrect.');
                    error.status = 401;
                    throw error;
                }
                db.prepare('DELETE FROM user_sessions WHERE expires_at <= ?').run(Date.now());
                db.prepare('INSERT INTO user_sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').run(tokenHash, userId, expiresAt);
            });
        },
        getSessionUserId(tokenHash) {
            return db.prepare('SELECT user_id FROM user_sessions WHERE token_hash = ? AND expires_at > ?').get(tokenHash, Date.now())?.user_id ?? null;
        },
        deleteSession(tokenHash) { db.prepare('DELETE FROM user_sessions WHERE token_hash = ?').run(tokenHash); },
        recordAuthAttempt(bucket, limit, windowMs = 15 * 60 * 1000) {
            return transaction(() => {
                const now = Date.now();
                db.prepare('DELETE FROM auth_attempts WHERE started_at < ?').run(now - windowMs);
                db.prepare(`INSERT INTO auth_attempts (bucket, started_at, attempts) VALUES (?, ?, 1)
                    ON CONFLICT(bucket) DO UPDATE SET attempts = attempts + 1`).run(bucket, now);
                return db.prepare('SELECT attempts FROM auth_attempts WHERE bucket = ?').get(bucket).attempts <= limit;
            });
        },
        getShulByCode: code => decodeShul(db.prepare(`${shulQuery} WHERE c.code = ?`).get(normalizeShulCode(code))),
        removeUnusedDemoShuls() {
            return transaction(() => {
                // Failed sample startup once left freshly created, empty shuls.
                // Only remove unchanged creation snapshots with no user data.
                if (!db.prepare("SELECT 1 FROM shul_codes WHERE code = 'DEMO'").get()) return 0;
                return db.prepare(`DELETE FROM shuls WHERE id IN (
                    SELECT s.id FROM shuls s
                    JOIN shul_codes c ON c.shul_id = s.id
                    JOIN shul_initial_versions i ON i.shul_id = s.id
                    JOIN shul_settings settings ON settings.shul_id = s.id
                    WHERE c.code <> 'DEMO' AND i.source = 'creation'
                      AND json_extract(i.info_json, '$.name') = 'Demo Shul'
                      AND json_extract(i.info_json, '$.websiteUrl') = 'https://demoshul.org'
                      AND json_extract(i.info_json, '$.email') = 'shalom@demoshul.org'
                      AND s.name = json_extract(i.info_json, '$.name')
                      AND s.website_url = json_extract(i.info_json, '$.websiteUrl')
                      AND s.donation_url = json_extract(i.info_json, '$.donationUrl')
                      AND s.email = json_extract(i.info_json, '$.email')
                      AND s.phone = json_extract(i.info_json, '$.phone')
                      AND s.address = json_extract(i.info_json, '$.address')
                      AND settings.settings_json = i.settings_json
                      AND NOT EXISTS (SELECT 1 FROM shul_memberships WHERE shul_id = s.id)
                      AND NOT EXISTS (SELECT 1 FROM reading_readers WHERE shul_id = s.id)
                      AND NOT EXISTS (SELECT 1 FROM reading_locks WHERE shul_id = s.id)
                      AND NOT EXISTS (SELECT 1 FROM reading_occasions WHERE shul_id = s.id)
                      AND NOT EXISTS (SELECT 1 FROM reading_aliyah_counts WHERE shul_id = s.id)
                      AND NOT EXISTS (SELECT 1 FROM shul_pictures WHERE shul_id = s.id)
                )`).run().changes;
            });
        },
        ensureDemoShulCode(shulId) {
            return transaction(() => {
                requireRecord(getShul(shulId), 'Shul');
                db.prepare("UPDATE shul_codes SET code = 'DEMO' WHERE shul_id = ?").run(shulId);
                return getShul(shulId);
            });
        },
        getUserByEmail: value => decodeUser(db.prepare(`${userQuery} WHERE u.email = ?`).get(email(value))),
        listShuls: () => db.prepare(`${shulQuery} ORDER BY s.name, s.id`).all().map(decodeShul),
        listShulUsers: shulId => db.prepare(`${memberQuery} WHERE m.shul_id = ? ORDER BY u.last_name, u.first_name, u.id`).all(shulId).map(decodeUser),
        updateShulUsers(shulId, actorId, changes) {
            return transaction(() => {
                const fail = (status, message) => { const error = new Error(message); error.status = status; throw error; };
                const actor = getUser(actorId);
                if (!actor || actor.frozen || actor.role !== 'admin' || actor.shulId !== shulId)
                    fail(403, 'Only this shul’s administrators can change its users.');
                if (!Array.isArray(changes) || changes.length === 0 || changes.length > 1000)
                    throw new TypeError('Provide between 1 and 1000 user changes.');
                const seen = new Set();
                for (const change of changes) {
                    validateKeys(change, ['userId', 'role', 'previousRole', 'profile', 'previousProfile', 'picture', 'previousPictureUrl', 'frozen', 'previousFrozen'], 'user change');
                    if (typeof change.userId !== 'string' || seen.has(change.userId)
                        || !['member', 'admin', 'guest'].includes(change.previousRole)
                        || ('role' in change && ![null, 'member', 'admin'].includes(change.role))
                        || (!('role' in change) && !('profile' in change) && !('picture' in change) && !('frozen' in change)))
                        throw new TypeError('Choose a valid, unique user and action.');
                    seen.add(change.userId);
                    const target = getUser(change.userId, shulId);
                    if (!target || target.shulId !== shulId) fail(404, 'User no longer belongs to this shul.');
                    if (target.id === actorId) fail(400, 'You cannot change your own shul role, association, or frozen status.');
                    if (target.role !== change.previousRole) fail(409, 'A user’s role has changed. Reload the page before publishing.');
                    if ('frozen' in change) {
                        if (typeof change.frozen !== 'boolean' || typeof change.previousFrozen !== 'boolean')
                            throw new TypeError('Provide the new and previous frozen status.');
                        if (target.frozen !== change.previousFrozen) fail(409, 'A user’s frozen status has changed. Reload the page before publishing.');
                        if (change.role === null) throw new TypeError('Freeze an account separately from removing it from the shul.');
                        db.prepare('UPDATE shul_memberships SET frozen = ? WHERE user_id = ? AND shul_id = ?').run(Number(change.frozen), target.id, shulId);
                        db.prepare("UPDATE users SET frozen = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ? AND shul_id = ?")
                            .run(Number(change.frozen), target.id, shulId);
                    } else if ('previousFrozen' in change) throw new TypeError('Provide a frozen status change with its previous value.');
                    if ('profile' in change) {
                        if (target.role === 'admin' || change.role === null)
                            fail(400, 'Only member and guest profiles can be edited.');
                        const fields = ['title', 'firstName', 'lastName', 'hebrewName', 'email', 'phone'];
                        validateKeys(change.profile, fields, 'profile');
                        validateKeys(change.previousProfile, Object.keys(change.profile), 'previous profile');
                        if (!Object.keys(change.profile).length) throw new TypeError('Provide profile changes.');
                        for (const [key, value] of Object.entries(change.profile)) {
                            if (typeof value !== 'string' || value.length > 254
                                || typeof change.previousProfile[key] !== 'string')
                                throw new TypeError('Profile fields must be strings of at most 254 characters.');
                            if (target[key] !== change.previousProfile[key])
                                fail(409, 'A user’s profile has changed. Reload the page before publishing.');
                        }
                        if ('title' in change.profile && change.profile.title !== '' && !userTitles.includes(change.profile.title))
                            throw new TypeError('Choose a title from the list.');
                        const values = userValues({ ...target, ...change.profile });
                        db.prepare(`UPDATE users SET first_name = ?, last_name = ?, hebrew_name = ?, email = ?, phone = ?, title = ?,
                            updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`)
                            .run(values[1], values[2], values[3], values[4], values[5], values[7], target.id);
                    } else if ('previousProfile' in change) throw new TypeError('Provide profile changes with their previous values.');
                    if ('picture' in change) {
                        if (target.role === 'admin' || change.role === null)
                            fail(400, 'Only member and guest pictures can be edited.');
                        if (change.previousPictureUrl !== null && typeof change.previousPictureUrl !== 'string')
                            throw new TypeError('Provide the previous picture URL or null.');
                        if ((target.pictureUrl ?? null) !== change.previousPictureUrl)
                            fail(409, 'A user’s picture has changed. Reload the page before publishing.');
                        writePicture('users', target.id, change.picture);
                    } else if ('previousPictureUrl' in change) throw new TypeError('Provide a picture change with its previous URL.');
                    if (change.role === null) {
                        if (target.role === 'admin') fail(400, 'Demote an administrator before removing them from the shul.');
                        db.prepare('DELETE FROM reading_readers WHERE shul_id = ? AND user_id = ?').run(shulId, target.id);
                        removeMembership(target.id, shulId);
                    } else if ('role' in change) {
                        if (target.role === 'guest' || target.role === change.role)
                            fail(400, 'Only members can be promoted and administrators demoted.');
                        db.prepare('UPDATE shul_memberships SET role = ? WHERE user_id = ? AND shul_id = ?').run(change.role, target.id, shulId);
                        db.prepare("UPDATE users SET role = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ? AND shul_id = ?").run(change.role, target.id, shulId);
                    }
                }
                return db.prepare(`${memberQuery} WHERE m.shul_id = ? ORDER BY u.last_name, u.first_name, u.id`).all(shulId).map(decodeUser);
            });
        },
        getUserShul: userId => {
            const user = getUser(userId);
            return user ? getShul(user.shulId) : null;
        },
        createShul(input) {
            return transaction(() => insertShul(input));
        },
        disbandShul(shulId, actorId, confirmation) {
            validateKeys(confirmation, ['name', 'acknowledgeDeletion'], 'disband confirmation');
            return transaction(() => {
                const actor = getUser(actorId);
                if (!actor || actor.frozen || actor.role !== 'admin' || actor.shulId !== shulId)
                    throw Object.assign(new Error('Only this shul’s active administrators can disband it.'), { status: 403 });
                const shul = getShul(shulId);
                if (!shul) throw Object.assign(new Error('Shul not found.'), { status: 404 });
                if (confirmation.name !== shul.name || confirmation.acknowledgeDeletion !== true)
                    throw new TypeError('Type the current shul name exactly and confirm that its data will be permanently deleted.');

                // These references do not cascade. Remove them before deleting the shul;
                // all other shul-owned records and message children cascade automatically.
                for (const table of ['notification_email_outbox', 'confirmation_email_quotas', 'notification_roundups',
                    'admin_daily_report_preferences', 'shul_notification_settings', 'messages']) {
                    db.prepare(`DELETE FROM ${table} WHERE shul_id = ?`).run(shulId);
                }
                for (const { user_id } of db.prepare('SELECT user_id FROM shul_memberships WHERE shul_id = ?').all(shulId))
                    removeMembership(user_id, shulId);
                db.prepare('DELETE FROM shuls WHERE id = ?').run(shulId);
            });
        },
        cancelReading(shulId, { dateString, desc, aliyah }, userId) {
            // Match ownership in the DELETE itself so a reassigned slot cannot be removed.
            return db.prepare(`DELETE FROM reading_readers
                WHERE shul_id = ? AND reading_date = ? AND reading_name = ? AND aliyah = ? AND user_id = ?`)
                .run(shulId, dateString, desc, aliyah, userId).changes > 0;
        },
        registerReading(shulId, { dateString, desc, aliyah, readerId, guest, emailConfirmation = false, emailEnabled = false, now = new Date() }, validateReading) {
            if (typeof emailConfirmation !== 'boolean') throw new TypeError('Email confirmation must be true or false.');
            return transaction(() => {
                // Validate availability while holding the write lock, before creating a guest.
                if (readerId && getUser(readerId)?.frozen) throw Object.assign(new Error('This account is frozen and cannot register readings.'), { status: 403 });
                validateReading();
                let id = readerId;
                if (guest) {
                    if (!userTitles.includes(guest.title)) throw new TypeError('Choose a title from the list.');
                    const values = userValues({ ...guest, shulId, role: 'guest' });
                    const existingId = db.prepare('SELECT id FROM users WHERE email = ? COLLATE NOCASE').get(values[4])?.id;
                    const existing = existingId ? getUser(existingId, shulId) ?? getUser(existingId) : null;
                    if (existing?.frozen) throw Object.assign(new Error('This guest account is frozen and cannot register readings. Contact the shul administrator.'), { status: 403 });
                    if (existing) {
                        // Email identifies a guest even if later forms use different names or omit Hebrew details.
                        if (existing.role !== 'guest' || existing.shulId !== shulId) {
                            const error = new Error('This email is associated with a member, administrator, or another shul. Register with that profile or use another email.');
                            error.status = 409;
                            throw error;
                        }
                        id = existing.id;
                        const hebrewName = Object.hasOwn(guest, 'hebrewName') ? values[3] : existing.hebrewName;
                        if (existing.firstName !== values[1] || existing.lastName !== values[2]
                            || existing.hebrewName !== hebrewName || existing.title !== values[7]) {
                            db.prepare(`UPDATE users SET first_name = ?, last_name = ?, hebrew_name = ?, title = ?,
                                updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`)
                                .run(values[1], values[2], hebrewName, values[7], id);
                        }
                    } else {
                        id = randomUUID();
                        db.prepare(`INSERT INTO users (id, shul_id, first_name, last_name, hebrew_name, email, phone, role, title)
                            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(id, ...values);
                        db.prepare("INSERT INTO user_settings (user_id, settings_json) VALUES (?, '{}')").run(id);
                    }
                } else if (!id || getUser(id)?.shulId !== shulId) {
                    const error = new Error('Sign in with a profile from this shul.');
                    error.status = 403;
                    throw error;
                }
                db.prepare(`INSERT INTO reading_readers (shul_id, reading_date, reading_name, aliyah, user_id, registered_by_user_id)
                    VALUES (?, ?, ?, ?, ?, ?)`).run(shulId, dateString, desc, aliyah, id, guest ? readerId ?? null : null);
                if (!guest) {
                    db.prepare(`DELETE FROM starred_readings WHERE user_id = ? AND shul_id = ?
                        AND reading_date = ? AND reading_name = ? AND aliyah = ?`)
                        .run(id, shulId, dateString, desc, aliyah);
                }
                const confirmation = recordReadingConfirmation(shulId, { dateString, desc, aliyah,
                    recipientIds: guest && readerId ? [id, readerId] : [id] });
                return { emailConfirmation: recordRegistrationNotifications({ shulId, readerId: id, bookerId: readerId, guest: Boolean(guest), dateString, desc, aliyah,
                    confirmation, emailConfirmation, emailEnabled, now }) };
            });
        },
        createUser(input) {
            validateKeys(input, [...userFields, 'settings', 'shulCode'], 'user');
            let shulId = input.shulId;
            if ('shulCode' in input) {
                if ('shulId' in input) throw new TypeError('Provide a shul code or shul ID, not both.');
                const shul = db.prepare('SELECT shul_id FROM shul_codes WHERE code = ?').get(normalizeShulCode(input.shulCode));
                if (!shul) throw new TypeError('No shul matches that code. Check the code and try again.');
                shulId = shul.shul_id;
            }
            const values = userValues({ ...input, shulId: text(shulId, 'shulId', true) });
            const settings = serializeUserSettings(input.settings ?? {});
            const id = randomUUID();
            return transaction(() => {
                db.prepare(`INSERT INTO users (id, shul_id, first_name, last_name, hebrew_name, email, phone, role, title)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(id, ...values);
                db.prepare('INSERT INTO user_settings (user_id, settings_json) VALUES (?, ?)').run(id, settings);
                return getUser(id);
            });
        },
        updateShul(id, patch) {
            validateKeys(patch, [...shulFields, 'picture'], 'shul');
            return transaction(() => {
                const current = requireRecord(getShul(id), 'Shul');
                const values = shulValues({ ...current, ...patch });
                db.prepare(`UPDATE shuls SET name = ?, website_url = ?, donation_url = ?, email = ?, phone = ?, address = ?, torah_service_day = ?, torah_service_time = ?, donation_button_text = ?, donation_headline = ?, donation_message = ?, donation_highlight_enabled = ?, donation_banner_enabled = ?,
                    updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`).run(...values, id);
                if ('picture' in patch) writePicture('shuls', id, patch.picture);
                return getShul(id);
            });
        },
        updateUser(id, patch) {
            validateKeys(patch, [...userFields, 'picture'], 'user');
            return transaction(() => {
                const current = requireRecord(getUser(id), 'User');
                const values = userValues({ ...current, ...patch });
                // Explicit legacy profile reassociation replaces the selected membership;
                // joining/creating another shul uses the additive membership methods.
                if ('shulId' in patch && patch.shulId !== current.shulId && current.shulId)
                    db.prepare('DELETE FROM shul_memberships WHERE user_id = ? AND shul_id = ?').run(id, current.shulId);
                db.prepare(`UPDATE users SET shul_id = ?, first_name = ?, last_name = ?, hebrew_name = ?, email = ?, phone = ?, role = ?, title = ?,
                    updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`).run(...values, id);
                if ('picture' in patch) writePicture('users', id, patch.picture);
                return getUser(id);
            });
        },
        updateShulSettings(id, patch) {
            return transaction(() => {
                const current = requireRecord(getShul(id), 'Shul');
                const settings = mergeShulSettings(current.settings, patch);
                db.prepare(`UPDATE shul_settings SET settings_json = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
                    WHERE shul_id = ?`).run(JSON.stringify(settings), id);
                return getShul(id);
            });
        },
        setSignificantPortions(id, portions) {
            const validated = validateSignificantPortions(portions);
            return transaction(() => {
                const user = requireRecord(getUser(id), 'User');
                const israel = user.shulId ? getShul(user.shulId)?.settings.il ?? false : false;
                const resolved = validated.map(entry => entry.gregorianDate
                    ? { ...entry, portion: parshaForSignificantDate(entry.gregorianDate, israel).portion } : entry);
                const json = serializeUserSettings({ ...user.settings, significantPortions: resolved });
                db.prepare(`UPDATE user_settings SET settings_json = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
                    WHERE user_id = ?`).run(json, id);
                return getUser(id);
            });
        },
        // Replace the whole preferences object; shul settings use partial updates.
        setUserSettings(id, settings) {
            const json = serializeUserSettings(settings);
            return transaction(() => {
                requireRecord(getUser(id), 'User');
                db.prepare(`UPDATE user_settings SET settings_json = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
                    WHERE user_id = ?`).run(json, id);
                return getUser(id);
            });
        },
    };
}
