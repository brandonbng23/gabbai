import { createHash, randomBytes } from 'node:crypto';
import { hashPassword, verifyPassword } from './passwords.mjs';
import { validateKeys } from './database/settings.mjs';
import { userTitles } from '../interfaces/titles.mts';
import { HDate } from '@hebcal/core';
import { publishedAssignments, shulScheduleCalendar, schedulePublicationDates } from './scheduleRelease.mjs';
import { decodePicture } from './pictures.mjs';

const cookieName = 'gabbai_session';
const sessionAge = 7 * 24 * 60 * 60 * 1000;
const digest = value => createHash('sha256').update(value).digest('hex');

export function installAuthentication(app, database, { development, preview, fallbackUserId, clock = () => new Date() }) {
    const emailOptions = req => ({ emailEnabled: req.app.locals.mailer.enabled && !preview });
    const sessionUser = user => !user?.shulId ? user : { ...user,
        assignedReadings: publishedAssignments(user.assignedReadings, shulScheduleCalendar(database, user.shulId, clock()).day, false, schedulePublicationDates(database, user.shulId)) };
    if (process.env.GABBAI_TRUST_PROXY?.trim().toLowerCase() === 'true') app.set('trust proxy', 1);
    if (development) {
        // Loopback binding alone does not prevent a hostile hostname from
        // resolving to localhost and accessing the development identity.
        app.use((req, res, next) => {
            if (!/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/i.test(req.get('host') ?? '')) {
                return res.status(403).json({ error: 'The development server only accepts localhost requests.' });
            }
            next();
        });
    }
    app.use('/api', (req, res, next) => {
        const token = (req.headers.cookie ?? '').split(';').map(part => part.trim()).find(part => part.startsWith(`${cookieName}=`))?.slice(cookieName.length + 1);
        req.sessionToken = token;
        req.sessionUserId = typeof token === 'string' && /^[a-f0-9]{64}$/.test(token)
            ? database.getSessionUserId(digest(token)) : null;
        req.currentUserId = token === undefined ? fallbackUserId : req.sessionUserId;
        // Background sync names the account that made a change. Refuse it if someone else is signed in now.
        const intendedUser = req.get('x-gabbai-user');
        if (intendedUser !== undefined && intendedUser !== encodeURIComponent(req.currentUserId ?? ''))
            return res.status(401).json({ error: 'Sign in to the account that made this change.' });
        if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
            const origin = req.get('origin');
            if ((origin && origin !== `${req.protocol}://${req.host}`) || req.get('sec-fetch-site') === 'cross-site')
                return res.status(403).json({ error: 'This request must come from Gabbai.' });
            // Keep sessions usable for viewing, but enforce the current freeze state on every write.
            if (req.currentUserId && database.getUser(req.currentUserId)?.frozen
                && !['/auth/signin', '/auth/signout', '/auth/demo', '/auth/switch-shul'].includes(req.path.replace(/\/$/, ''))) {
                return res.status(403).json({ error: 'Your account is frozen. You can view the app, but registrations and account changes are disabled. Contact your shul administrator.' });
            }
        }
        next();
    });

    function setCookie(res, value, age = sessionAge) {
        res.cookie(cookieName, value, { httpOnly: true, secure: !development, sameSite: 'lax', path: '/', maxAge: age });
    }
    function limited(req, res, scope, limit) {
        const ip = req.ip ?? '';
        if (!database.recordAuthAttempt(digest(`all:${ip}`), 100)
            || !database.recordAuthAttempt(digest(`${scope}:${ip}`), limit)) {
            res.set('Retry-After', '900');
            res.status(429).json({ error: 'Too many attempts. Please try again in 15 minutes.' });
            return true;
        }
        return false;
    }
    function revokePrevious(req) {
        if (req.sessionToken) database.deleteSession(digest(req.sessionToken));
    }
    function failure(error, res, next) {
        if (error instanceof TypeError) return res.status(400).json({ error: error.message });
        if (error.status) return res.status(error.status).json({ error: error.message });
        if (error.message?.includes('UNIQUE constraint failed: users.email'))
            return res.status(409).json({ error: 'This email already has a profile. Sign in, or contact your shul administrator if you haven’t set up sign-in yet.' });
        return next(error);
    }

    function demoUser() {
        if ((!development && !preview) || !fallbackUserId) return null;
        const user = database.getUser(fallbackUserId);
        const shul = database.getShulByCode('DEMO');
        return user && shul && user.shulId === shul.id ? user : null;
    }

    app.get('/api/auth/options', (_req, res) => {
        res.set('Cache-Control', 'no-store');
        return res.json({ demoAvailable: Boolean(demoUser()) });
    });

    app.post('/api/auth/demo', (req, res, next) => {
        res.set('Cache-Control', 'no-store');
        const user = demoUser();
        if (!user) return res.status(404).json({ error: 'Demo sign-in is not available here.' });
        if (limited(req, res, 'signin', 20)) return;
        try {
            validateKeys(req.body, [], 'demo sign-in');
            const token = randomBytes(32).toString('hex');
            database.createSession(user.id, digest(token), Date.now() + sessionAge);
            revokePrevious(req);
            setCookie(res, token);
            return res.json(sessionUser(user));
        } catch (error) { return failure(error, res, next); }
    });

    app.post(['/api/auth/register', '/api/auth/register-shul'], async (req, res, next) => {
        res.set('Cache-Control', 'no-store');
        if (limited(req, res, 'register', 5)) return;
        try {
            const newShul = req.path.replace(/\/$/, '') === '/api/auth/register-shul';
            validateKeys(req.body, ['title', 'firstName', 'lastName', 'hebrewName', 'phone', 'email', 'password',
                ...(newShul ? ['shulName', 'shulAddress'] : ['shulCode'])], 'registration');
            for (const [key, value] of Object.entries(req.body)) {
                if (typeof value !== 'string' || value.length > (key === 'password' ? 128 : 254))
                    throw new TypeError('Enter valid registration details.');
            }
            if (!userTitles.includes(req.body.title)) throw new TypeError('Choose a title from the list.');
            // Check profile/code validity before performing the password derivation.
            if (newShul) {
                if (typeof req.body.shulName !== 'string' || !req.body.shulName.trim()) throw new TypeError('Enter your shul’s name.');
            } else if (!database.getShulByCode(req.body.shulCode)) throw new TypeError('No shul matches that code.');
            const { password, shulName, shulAddress, ...profile } = req.body;
            const passwordHash = await hashPassword(password);
            const token = randomBytes(32).toString('hex');
            const user = newShul
                ? database.createShulAccount(profile, { name: shulName, address: shulAddress ?? '',
                    settings: { hebYear: new HDate().getFullYear() } }, passwordHash, digest(token), Date.now() + sessionAge)
                : database.createAccount(profile, passwordHash, digest(token), Date.now() + sessionAge, emailOptions(req));
            revokePrevious(req);
            setCookie(res, token);
            res.status(201).json(sessionUser(user));
            req.app.locals.notifications.wake();
            return;
        } catch (error) { return failure(error, res, next); }
    });

    app.post('/api/shuls/:id/users', async (req, res, next) => {
        res.set('Cache-Control', 'no-store');
        const actor = req.currentUserId ? database.getUser(req.currentUserId) : null;
        if (!actor) return res.status(401).json({ error: 'Sign in to create a member account.' });
        if (actor.frozen || actor.role !== 'admin' || actor.shulId !== req.params.id)
            return res.status(403).json({ error: 'Only this shul’s active administrators can create member accounts.' });
        if (limited(req, res, 'create-member', 20)) return;
        try {
            validateKeys(req.body, ['title', 'firstName', 'lastName', 'hebrewName', 'email', 'phone', 'password', 'picture'], 'member account');
            const { password, picture, ...profile } = req.body;
            for (const value of Object.values(profile)) {
                if (typeof value !== 'string' || value.length > 254) throw new TypeError('Enter valid member details.');
            }
            for (const key of ['firstName', 'lastName', 'email']) {
                if (typeof profile[key] !== 'string' || !profile[key].trim()) throw new TypeError('Enter the member’s first name, last name, and email.');
            }
            if (profile.title && !userTitles.includes(profile.title)) throw new TypeError('Choose a title from the list.');
            // Validate the email and picture before performing password derivation.
            const existing = database.getCredentials(profile.email);
            if (existing) return res.status(409).json({ error: 'This email already belongs to a profile. Use another email or edit the existing profile.' });
            const png = picture === undefined ? undefined : decodePicture(picture);
            const passwordHash = await hashPassword(password);
            const user = database.createMemberAccount(req.params.id, actor.id, { ...profile, ...(png !== undefined ? { picture: png } : {}) }, passwordHash);
            const { id, firstName, lastName, email, role, title, pictureUrl, assignedReadings, frozen } = user;
            return res.status(201).json({ id, firstName, lastName, email, role, title, assignedReadings, frozen,
                ...(pictureUrl ? { pictureUrl } : {}) });
        } catch (error) {
            if (error.message?.includes('UNIQUE constraint failed: users.email'))
                return res.status(409).json({ error: 'This email already belongs to a profile. Use another email or edit the existing profile.' });
            return failure(error, res, next);
        }
    });

    app.post('/api/auth/join-shul', (req, res, next) => {
        res.set('Cache-Control', 'no-store');
        if (!req.sessionUserId) return res.status(401).json({ error: 'Sign in to join a shul.' });
        if (limited(req, res, 'join-shul', 10)) return;
        try {
            validateKeys(req.body, ['shulCode'], 'shul membership');
            const result = database.joinShul(req.sessionUserId, req.body.shulCode, emailOptions(req));
            if (!result.pending) return res.json(sessionUser(result));
            res.status(202).json(result);
            req.app.locals.notifications.wake();
        } catch (error) { return failure(error, res, next); }
    });

    app.get('/api/me/shuls', (req, res) => {
        res.set('Cache-Control', 'no-store');
        if (!req.sessionUserId) return res.status(401).json({ error: 'Sign in to view your shuls.' });
        const user = database.getUser(req.sessionUserId);
        return res.json({ activeShulId: user.shulId, memberships: database.listMemberships(user.id),
            requests: database.listUserJoinRequests(user.id) });
    });

    app.delete('/api/me/join-requests/:shulId', (req, res) => {
        res.set('Cache-Control', 'no-store');
        if (!req.sessionUserId) return res.status(401).json({ error: 'Sign in to manage your requests.' });
        database.cancelJoinRequest(req.sessionUserId, req.params.shulId);
        return res.status(204).end();
    });

    app.post('/api/auth/switch-shul', (req, res, next) => {
        res.set('Cache-Control', 'no-store');
        if (!req.sessionUserId) return res.status(401).json({ error: 'Sign in to switch shuls.' });
        try {
            validateKeys(req.body, ['shulId'], 'shul selection');
            return res.json(sessionUser(database.switchShul(req.sessionUserId, req.body.shulId)));
        } catch (error) { return failure(error, res, next); }
    });

    app.post('/api/auth/create-shul', (req, res, next) => {
        res.set('Cache-Control', 'no-store');
        if (!req.sessionUserId) return res.status(401).json({ error: 'Sign in to register your shul.' });
        if (limited(req, res, 'register', 5)) return;
        try {
            validateKeys(req.body, ['shulName', 'shulAddress', 'currentShulId'], 'shul registration');
            const { shulName, shulAddress = '', currentShulId } = req.body;
            if (typeof shulName !== 'string' || !shulName.trim() || shulName.length > 254
                || typeof shulAddress !== 'string' || shulAddress.length > 254
                || !(currentShulId === null || typeof currentShulId === 'string'))
                throw new TypeError('Enter valid shul details.');
            return res.status(201).json(database.createShulForUser(req.sessionUserId,
                { name: shulName, address: shulAddress, settings: { hebYear: new HDate().getFullYear() } }, currentShulId));
        } catch (error) { return failure(error, res, next); }
    });

    app.post('/api/auth/signin', async (req, res, next) => {
        res.set('Cache-Control', 'no-store');
        if (limited(req, res, 'signin', 20)) return;
        try {
            validateKeys(req.body, ['email', 'password'], 'sign-in');
            const { email, password } = req.body;
            if (typeof email !== 'string' || email.length > 254 || typeof password !== 'string' || password.length < 1 || password.length > 128)
                throw new TypeError('Enter your email and password.');
            const credentials = database.getCredentials(email);
            const matches = await verifyPassword(password, credentials?.passwordHash);
            if (!matches) return res.status(401).json({ error: 'Email or password is incorrect.' });
            const token = randomBytes(32).toString('hex');
            database.createSession(credentials.userId, digest(token), Date.now() + sessionAge, credentials.passwordHash);
            revokePrevious(req);
            setCookie(res, token);
            return res.json(sessionUser(database.getUser(credentials.userId)));
        } catch (error) { return failure(error, res, next); }
    });

    app.post('/api/auth/signout', (req, res) => {
        res.set('Cache-Control', 'no-store');
        revokePrevious(req);
        // An explicit sign-out also suppresses the opt-in development/preview identity.
        setCookie(res, 'signed-out');
        return res.status(204).end();
    });

    app.get('/api/auth/password', (req, res) => {
        res.set('Cache-Control', 'no-store');
        const user = req.currentUserId ? database.getUser(req.currentUserId) : null;
        if (!user) return res.status(401).json({ error: 'Sign in to manage your password.' });
        return res.json({ configured: Boolean(database.getCredentials(user.email)?.passwordHash) });
    });

    app.post('/api/auth/password', async (req, res, next) => {
        res.set('Cache-Control', 'no-store');
        const user = req.currentUserId ? database.getUser(req.currentUserId) : null;
        if (!user) return res.status(401).json({ error: 'Sign in to manage your password.' });
        if (limited(req, res, 'password', 10)) return;
        try {
            validateKeys(req.body, ['currentPassword', 'password'], 'password');
            const credentials = database.getCredentials(user.email);
            if (credentials.passwordHash) {
                const current = req.body.currentPassword;
                if (typeof current !== 'string' || current.length < 1 || current.length > 128
                    || !await verifyPassword(current, credentials.passwordHash))
                    return res.status(401).json({ error: 'Your current password is incorrect.' });
            }
            const passwordHash = await hashPassword(req.body.password);
            const token = randomBytes(32).toString('hex');
            database.setPasswordHash(user.id, passwordHash, { expectedHash: credentials.passwordHash,
                tokenHash: digest(token), expiresAt: Date.now() + sessionAge });
            setCookie(res, token);
            return res.json({ saved: true });
        } catch (error) { return failure(error, res, next); }
    });
}
