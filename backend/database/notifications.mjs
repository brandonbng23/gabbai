import { randomUUID } from 'node:crypto';
import { validateKeys } from './settings.mjs';
import { formatCommunicationDate } from '../communicationDate.mjs';
import { isShabbatDeliveryPaused, localClock, notificationPolicy, reportRanges, reportWeekdays } from '../notificationPolicy.mjs';

export function createNotificationRepository(db, { transaction, getUser, getShul, recordSystemNotification }) {
    function settings(shulId) {
        if (!getShul(shulId)) throw Object.assign(new Error('Shul not found.'), { status: 404 });
        const row = db.prepare('SELECT * FROM shul_notification_settings WHERE shul_id = ?').get(shulId);
        const dailyReports = db.prepare(`SELECT u.id AS userId, COALESCE(p.enabled, 1) AS enabled FROM shul_memberships m JOIN users u ON u.id = m.user_id
            LEFT JOIN admin_daily_report_preferences p ON p.user_id = u.id AND p.shul_id = m.shul_id
            WHERE m.shul_id = ? AND m.role = 'admin' ORDER BY u.id`).all(shulId).map(item => ({ ...item, enabled: Boolean(item.enabled) }));
        // Older multi-day preferences use the first selected weekday.
        return { timezone: row?.timezone ?? 'America/New_York', instantAdminUserId: row?.instant_admin_user_id ?? null, dailyReports,
            reportTime: row?.report_time ?? '16:00', reportDays: reportWeekdays.filter(day => ((row?.report_days ?? 1) & (1 << day)) !== 0).slice(0, 1), reportRange: row?.report_range ?? '12weeks' };
    }
    function admin(actorId, shulId) {
        const actor = getUser(actorId);
        if (!actor) throw Object.assign(new Error('Sign in to manage notifications.'), { status: 401 });
        if (actor.role !== 'admin' || actor.shulId !== shulId) throw Object.assign(new Error('Only this shul’s administrators can manage notifications.'), { status: 403 });
    }
    function queue({ key, shulId, recipientId, messageId, category, subject, body, now }) {
        db.prepare(`INSERT OR IGNORE INTO notification_email_outbox
            (id, dedupe_key, shul_id, recipient_user_id, message_id, category, subject, body, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(randomUUID(), key, shulId, recipientId, messageId, category, subject, body, now.toISOString());
    }
    function system(shulId, recipientId, subject, body, key, kind = 'confirmation') {
        return recordSystemNotification({ shulId, recipientIds: [recipientId], subject, body, kind, idempotencyKey: key });
    }
    function confirmationIdentity(shulId, bookerId, readerEmail, timezone, now) {
        const booker = bookerId ? getUser(bookerId) : null;
        const memberBooker = booker && booker.shulId === shulId && ['member', 'admin'].includes(booker.role);
        const identity = memberBooker ? booker.id : (readerEmail ?? booker?.email)?.trim().toLowerCase();
        if (!identity) throw new TypeError('Provide an email address for the guest.');
        return { identityType: memberBooker ? 'member' : 'guest', identity,
            day: localClock(now, timezone).day,
            limit: memberBooker ? notificationPolicy.memberDailyLimit : notificationPolicy.guestDailyLimit };
    }
    return {
        getNotificationSettings: settings,
        getConfirmationEmailQuota(shulId, { bookerId, readerEmail }, now = new Date()) {
            const { timezone } = settings(shulId);
            const { identityType, identity, day, limit } = confirmationIdentity(shulId, bookerId, readerEmail, timezone, now);
            const used = db.prepare(`SELECT requested FROM confirmation_email_quotas
                WHERE shul_id = ? AND identity_type = ? AND identity = ? AND local_day = ?`)
                .get(shulId, identityType, identity, day)?.requested ?? 0;
            return { limit, used, remaining: Math.max(0, limit - used), timezone, localDay: day };
        },
        updateNotificationSettings(actorId, shulId, input) {
            admin(actorId, shulId);
            validateKeys(input, ['timezone', 'instantAdminUserId', 'dailyReports', 'reportTime', 'reportDays', 'reportRange'], 'notification settings');
            return transaction(() => {
                const next = { ...settings(shulId), ...input };
                if (typeof next.timezone !== 'string') throw new TypeError('Choose a valid IANA timezone.');
                try { new Intl.DateTimeFormat('en', { timeZone: next.timezone }).format(); }
                catch { throw new TypeError('Choose a valid IANA timezone.'); }
                if (typeof next.reportTime !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(next.reportTime)) throw new TypeError('Choose a valid report time.');
                if (!Array.isArray(next.reportDays) || next.reportDays.length !== 1
                    || !Number.isInteger(next.reportDays[0]) || !reportWeekdays.includes(next.reportDays[0]))
                    throw new TypeError('Choose exactly one delivery day, from Sunday through Saturday.');
                const reportDays = next.reportDays.reduce((mask, day) => mask | (1 << day), 0);
                if (!reportRanges.includes(next.reportRange)) throw new TypeError('Choose a summary window from 2 to 12 weeks.');
                if (next.instantAdminUserId !== null) {
                    const selected = typeof next.instantAdminUserId === 'string' ? getUser(next.instantAdminUserId, shulId) : null;
                    if (!selected || selected.role !== 'admin' || selected.shulId !== shulId) throw new TypeError('Choose a current admin of this shul.');
                }
                if ('dailyReports' in input) {
                    if (!Array.isArray(input.dailyReports)) throw new TypeError('Provide daily report preferences as a list.');
                    const seen = new Set();
                    for (const preference of input.dailyReports) {
                        validateKeys(preference, ['userId', 'enabled'], 'daily report preference');
                        const selected = typeof preference.userId === 'string' ? getUser(preference.userId, shulId) : null;
                        if (!selected || selected.role !== 'admin' || selected.shulId !== shulId || typeof preference.enabled !== 'boolean' || seen.has(preference.userId))
                            throw new TypeError('Choose each current shul admin once, with an on/off daily report preference.');
                        seen.add(preference.userId);
                    }
                    for (const preference of input.dailyReports) db.prepare(`INSERT INTO admin_daily_report_preferences (shul_id, user_id, enabled) VALUES (?, ?, ?)
                        ON CONFLICT(shul_id, user_id) DO UPDATE SET enabled = excluded.enabled`).run(shulId, preference.userId, Number(preference.enabled));
                }
                db.prepare(`INSERT INTO shul_notification_settings (shul_id, timezone, instant_admin_user_id, report_time, report_days, report_range) VALUES (?, ?, ?, ?, ?, ?)
                    ON CONFLICT(shul_id) DO UPDATE SET timezone = excluded.timezone, instant_admin_user_id = excluded.instant_admin_user_id,
                    report_time = excluded.report_time, report_days = excluded.report_days, report_range = excluded.report_range`)
                    .run(shulId, next.timezone, next.instantAdminUserId, next.reportTime, reportDays, next.reportRange);
                return settings(shulId);
            });
        },
        // Called inside the request transaction. An administrator gets at most one email a day about the same person,
        // so withdrawing and asking again cannot use up the shared daily email limit.
        queueJoinRequestEmails({ shulId, userId, recipientIds, message, now = new Date() }) {
            const { day } = localClock(now, settings(shulId).timezone);
            for (const recipientId of recipientIds) queue({ key: `join-request:${shulId}:${userId}:${recipientId}:${day}`, shulId, recipientId,
                messageId: message.id, category: 'instant', subject: message.subject, body: message.body, now });
        },
        // Emails can wait through Shabbat; drop the ones whose request was answered or withdrawn in the meantime.
        dropJoinRequestEmails(shulId, userId) {
            const prefix = `join-request:${shulId}:${userId}:`;
            db.prepare("DELETE FROM notification_email_outbox WHERE status = 'queued' AND substr(dedupe_key, 1, ?) = ?").run(prefix.length, prefix);
        },
        // Called inside the booking transaction: inbox records and email reservations commit with the booking.
        recordRegistrationNotifications({ shulId, readerId, bookerId, guest, dateString, desc, aliyah, confirmation, emailConfirmation = false, emailEnabled = false, now = new Date() }) {
            const config = settings(shulId);
            const reader = getUser(readerId, shulId);
            const isGuest = guest || reader.role === 'guest';
            let status = emailConfirmation ? 'unavailable' : 'not_requested';
            if (emailConfirmation && emailEnabled) {
                const { identityType, identity, day, limit } = confirmationIdentity(shulId, bookerId, reader.email, config.timezone, now);
                db.prepare(`INSERT OR IGNORE INTO confirmation_email_quotas (shul_id, identity_type, identity, local_day) VALUES (?, ?, ?, ?)`).run(shulId, identityType, identity, day);
                const result = db.prepare(`UPDATE confirmation_email_quotas SET requested = requested + 1 WHERE shul_id = ? AND identity_type = ? AND identity = ? AND local_day = ? AND requested < ?`)
                    .run(shulId, identityType, identity, day, limit);
                status = result.changes ? 'queued' : 'daily_limit';
                if (result.changes) queue({ key: `confirmation:${confirmation.id}:${reader.id}`, shulId, recipientId: reader.id, messageId: confirmation.id,
                    category: 'confirmation', subject: confirmation.subject, body: confirmation.body, now });
            }
            const selected = config.instantAdminUserId ? getUser(config.instantAdminUserId, shulId) : null;
            if (selected?.role === 'admin' && selected.shulId === shulId) {
                const subject = 'New reading registration';
                const body = `${reader.title} ${reader.firstName} ${reader.lastName}${isGuest ? ' (guest)' : ''} registered at ${getShul(shulId).name}.\n\nDate: ${formatCommunicationDate(dateString)}\nReading: ${desc}\nAliyah: ${aliyah}`;
                const key = `registration-alert:${confirmation.id}:${selected.id}`;
                const message = system(shulId, selected.id, subject, body, key);
                if (emailEnabled) queue({ key, shulId, recipientId: selected.id, messageId: message.id, category: 'instant', subject, body, now });
            }
            return { status, timezone: config.timezone };
        },
        needsDailyRoundup(shulId, localDay) {
            return db.prepare(`SELECT 1 FROM shul_memberships m JOIN users u ON u.id = m.user_id LEFT JOIN admin_daily_report_preferences p ON p.user_id = u.id AND p.shul_id = m.shul_id
                WHERE m.shul_id = ? AND m.role = 'admin' AND COALESCE(p.enabled, 1) = 1 AND NOT EXISTS
                (SELECT 1 FROM notification_roundups r WHERE r.shul_id = ? AND r.user_id = u.id AND r.local_day = ?) LIMIT 1`).get(shulId, shulId, localDay) !== undefined;
        },
        recordDailyRoundup(shulId, localDay, body, { now = new Date(), emailEnabled = false } = {}) {
            if (typeof body !== 'string' || body.length > 2000000 || !body.trim()) throw new TypeError('Invalid roundup content.');
            return transaction(() => {
                let added = 0;
                const admins = db.prepare(`SELECT u.id FROM shul_memberships m JOIN users u ON u.id = m.user_id LEFT JOIN admin_daily_report_preferences p ON p.user_id = u.id AND p.shul_id = m.shul_id
                    WHERE m.shul_id = ? AND m.role = 'admin' AND COALESCE(p.enabled, 1) = 1`).all(shulId);
                // Platform messages have a 10,000-character limit; preserve the entire report in numbered parts.
                const parts = body.match(/[\s\S]{1,9500}/g);
                for (const recipient of admins) {
                    const created = db.prepare('INSERT OR IGNORE INTO notification_roundups (shul_id, user_id, local_day, created_at) VALUES (?, ?, ?, ?)').run(shulId, recipient.id, localDay, now.toISOString());
                    if (!created.changes) continue;
                    const subject = `Registration summary — ${formatCommunicationDate(localDay)}`;
                    let firstMessage;
                    for (const [index, text] of parts.entries()) {
                        const message = system(shulId, recipient.id, parts.length > 1 ? `${subject} (${index + 1}/${parts.length})` : subject, text,
                            `roundup:${shulId}:${localDay}:${recipient.id}:${index}`, 'reading_invitation');
                        firstMessage ??= message;
                    }
                    if (emailEnabled) queue({ key: `roundup:${shulId}:${localDay}:${recipient.id}`, shulId, recipientId: recipient.id,
                        messageId: firstMessage.id, category: 'roundup', subject, body, now });
                    added++;
                }
                return added;
            });
        },
        claimNotificationEmail(now = new Date()) {
            return transaction(() => {
                db.prepare("UPDATE notification_email_outbox SET status = 'unknown', error_code = 'worker-interrupted' WHERE status = 'sending' AND claimed_at < ?")
                    .run(new Date(now.getTime() - 5 * 60000).toISOString());
                // Keep paused emails queued and look past them so other timezones can deliver.
                // Check before reserving global quota; deferral consumes no delivery allowance.
                const pausedTimezones = new Map();
                let job;
                for (const candidate of db.prepare(`SELECT o.*, COALESCE(s.timezone, 'America/New_York') AS timezone
                    FROM notification_email_outbox o LEFT JOIN shul_notification_settings s ON s.shul_id = o.shul_id
                    WHERE o.status = 'queued' ORDER BY o.created_at, o.rowid`).iterate()) {
                    if (!pausedTimezones.has(candidate.timezone)) pausedTimezones.set(candidate.timezone, isShabbatDeliveryPaused(now, candidate.timezone));
                    if (!pausedTimezones.get(candidate.timezone)) {
                        job = candidate;
                        break;
                    }
                }
                if (!job) return null;
                const recipient = job.category === 'confirmation' ? getUser(job.recipient_user_id) : getUser(job.recipient_user_id, job.shul_id);
                const reportDisabled = job.category === 'roundup' && db.prepare('SELECT enabled FROM admin_daily_report_preferences WHERE shul_id = ? AND user_id = ?').get(job.shul_id, job.recipient_user_id)?.enabled === 0;
                if (!recipient || reportDisabled || (job.category !== 'confirmation' && (recipient.role !== 'admin' || recipient.shulId !== job.shul_id))) {
                    db.prepare("UPDATE notification_email_outbox SET status = 'skipped', error_code = 'recipient-no-longer-eligible' WHERE id = ?").run(job.id);
                    return { skipped: true };
                }
                const day = now.toISOString().slice(0, 10);
                db.prepare('INSERT OR IGNORE INTO notification_email_daily_usage (utc_day) VALUES (?)').run(day);
                if (!db.prepare('UPDATE notification_email_daily_usage SET reserved = reserved + 1 WHERE utc_day = ? AND reserved < 100').run(day).changes) {
                    db.prepare("UPDATE notification_email_outbox SET status = 'capped', error_code = 'global-daily-limit' WHERE id = ?").run(job.id);
                    return { skipped: true };
                }
                db.prepare("UPDATE notification_email_outbox SET status = 'sending', claimed_at = ?, quota_day = ? WHERE id = ?").run(now.toISOString(), day, job.id);
                return { id: job.id, to: recipient.email, subject: job.subject, text: job.body };
            });
        },
        finishNotificationEmail(id, { status, providerId = null, releaseQuota = false }) {
            if (!['accepted', 'failed', 'unknown', 'skipped'].includes(status)) throw new TypeError('Invalid email result.');
            return transaction(() => {
                const job = db.prepare("SELECT quota_day FROM notification_email_outbox WHERE id = ? AND status = 'sending'").get(id);
                if (!job) return;
                db.prepare('UPDATE notification_email_outbox SET status = ?, provider_id = ?, error_code = ? WHERE id = ?').run(status, providerId, status === 'accepted' ? null : status, id);
                if (releaseQuota) db.prepare('UPDATE notification_email_daily_usage SET reserved = MAX(0, reserved - 1) WHERE utc_day = ?').run(job.quota_day);
            });
        },
    };
}
