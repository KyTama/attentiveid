import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { Elysia } from 'elysia';
import {
    AD_SECRETS, buildAdReport, changeAdSettings, DEFAULT_AD_SETTINGS, jakartaDay, readTestCompletion, readTestEvent, TRACKED_TESTS, trackedPageKeys,
    type AdTrackerSettings, type AdTrackerView
} from '@attentiveid/shared';
import type { UserDto } from '@attentiveid/shared';
import { createRoleGuardPlugin } from '../security/role-guard';
import { isOwnerUser } from '../security/owner';
import { createSecretBox } from '../security/secret-box';
import { MetaError, readAdAccount, readAdSpend } from '../services/meta-insights';
import type { AuthTokenService, AuthUserRepository } from './auth';
import type { TestTrackingRepository } from '../repositories/test-tracking.repository';

export interface TestTrackingRoutesDependencies {
    tokenService: Pick<AuthTokenService, 'verifyAccessToken'>;
    userRepository: Pick<AuthUserRepository, 'findById'>;
    repository: TestTrackingRepository;
    /** Used to derive the key that encrypts tokens typed into the portal. */
    serverSecret?: string;
    /** A key set on the server; the portal can make one too. */
    key?: string;
    request?: typeof fetch;
    now?: () => Date;
    /** Who may open the connection settings. */
    isOwner?: (user: UserDto) => boolean;
}

const MIN_KEY = 24;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 24 * 60 * 60 * 1000;
const SYNC_DAYS = 90;
const MAX_RANGE_DAYS = 366;
const startOfDay = (day: string) => Date.parse(`${day}T00:00:00+07:00`);
const shift = (day: string, by: number) => jakartaDay(new Date(startOfDay(day) + by * DAY_MS));
const hash = (value: string) => createHash('sha256').update(value).digest('hex');
const same = (a: string, b: string) => timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());

export const createTestTrackingRoutes = (dependencies: TestTrackingRoutesDependencies) => {
    const roleGuard = createRoleGuardPlugin({ tokenService: dependencies.tokenService, userRepository: dependencies.userRepository });
    const repository = dependencies.repository;
    const now = dependencies.now ?? (() => new Date());
    const isOwner = dependencies.isOwner ?? isOwnerUser;
    const serverKey = () => (dependencies.key ?? process.env.TEST_TRACKING_KEY ?? '').trim();
    const box = () => createSecretBox(dependencies.serverSecret ?? process.env.JWT_SECRET ?? '', 'ad-tracker-secrets');
    let syncing: Promise<string> | null = null;

    const fail = (set: { status?: number | string }, status: number, message: string) => {
        set.status = status;
        return { status: 'error', message };
    };

    const settingsFrom = (stored: Record<string, string>): AdTrackerSettings => {
        try {
            return changeAdSettings(DEFAULT_AD_SETTINGS, JSON.parse(stored.settings ?? '{}')).settings;
        } catch {
            return DEFAULT_AD_SETTINGS;
        }
    };
    const tokenFrom = (stored: Record<string, string>) => (stored.metaToken ? box().open(stored.metaToken) : '');
    const keyIsSet = (stored: Record<string, string>) => Boolean(stored.trackingKeyHash) || serverKey().length >= MIN_KEY;

    /** Checks the key a test system sent. null = accepted, otherwise the answer to give. */
    const refuse = async (sent: string, set: { status?: number | string }) => {
        const stored = await repository.readSettings();
        if (!keyIsSet(stored)) return fail(set, 503, 'Test tracking is not set up.');
        const fromServer = serverKey().length >= MIN_KEY && same(sent, serverKey());
        const fromPortal = Boolean(stored.trackingKeyHash) && same(hash(sent), stored.trackingKeyHash!);
        return fromServer || fromPortal ? null : fail(set, 401, 'Wrong key.');
    };

    /** Fetches Meta's last 90 days. Returns '' on success, otherwise what went wrong. */
    const sync = (): Promise<string> => {
        syncing ??= (async () => {
            const stored = await repository.readSettings();
            const settings = settingsFrom(stored);
            const token = tokenFrom(stored);
            if (!settings.adAccountId || !token) return 'Enter the ad account ID and the access token first.';
            const to = jakartaDay(now());
            const from = shift(to, -(SYNC_DAYS - 1));
            try {
                const rows = await readAdSpend({ adAccountId: settings.adAccountId, apiVersion: settings.apiVersion, token }, from, to, dependencies.request);
                await repository.replaceSpend(from, to, rows);
                await repository.writeSettings({ lastSyncAt: now().toISOString(), lastTryAt: now().toISOString(), syncError: null });
                return '';
            } catch (error) {
                const message = error instanceof MetaError ? error.message : 'The numbers could not be saved.';
                await repository.writeSettings({ lastTryAt: now().toISOString(), syncError: message });
                return message;
            }
        })().finally(() => {
            syncing = null;
        });
        return syncing;
    };

    const syncIfDue = async () => {
        const stored = await repository.readSettings();
        const settings = settingsFrom(stored);
        if (!settings.syncHours || !settings.adAccountId || !tokenFrom(stored)) return;
        // After a failure, wait a quarter of an hour before bothering Meta again.
        const wait = stored.syncError ? 15 * 60 * 1000 : settings.syncHours * 60 * 60 * 1000;
        if (stored.lastTryAt && now().getTime() - Date.parse(stored.lastTryAt) < wait) return;
        await sync();
    };

    const shownSettings = (stored: Record<string, string>) => ({
        status: 'success',
        settings: settingsFrom(stored),
        // Secrets are never sent back, only whether they are there.
        secrets: { metaToken: Boolean(tokenFrom(stored)), capiToken: Boolean(stored.capiToken && box().open(stored.capiToken)) },
        keySet: keyIsSet(stored),
        keyMadeAt: stored.trackingKeyAt ?? null
    });

    const OWNER_ONLY = 'Hanya akun pemilik yang dapat membuka pengaturan.';

    return new Elysia()
        .use(roleGuard)
        // The public pages ask which Google tag to load. Both values are visible in any page that uses the tag.
        .get('/api/content/google-tag', async ({ set }: any) => {
            set.headers['cache-control'] = 'public, max-age=60';
            const settings = settingsFrom(await repository.readSettings());
            return { id: settings.googleTagId, label: settings.googleConversionLabel, whatsappLabel: settings.googleWhatsappLabel };
        }, { detail: { tags: ['Ad tracker'], summary: 'Google tag of the public pages' } })
        // Called by the test system's own server, only after it has saved a finished test. Safe to repeat.
        .post('/api/hooks/test-completion', async ({ body, headers, set }: any) => {
            const refused = await refuse(String(headers['x-tracking-key'] ?? ''), set);
            if (refused) return refused;
            const completion = readTestCompletion(body, now(), trackedPageKeys(settingsFrom(await repository.readSettings()).trackedPages));
            if (!completion) return fail(set, 400, 'Unknown test or ID.');
            return { status: 'success', counted: await repository.add(completion) };
        }, { detail: { tags: ['Ad tracker'], summary: 'Record one finished and saved test (shared key)' } })
        .post('/api/hooks/test-event', async ({ body, headers, set }: any) => {
            const refused = await refuse(String(headers['x-tracking-key'] ?? ''), set);
            if (refused) return refused;
            const event = readTestEvent(body, now(), trackedPageKeys(settingsFrom(await repository.readSettings()).trackedPages));
            if (!event) return fail(set, 400, 'Unknown test, type or ID.');
            return { status: 'success', counted: await repository.addEvent(event) };
        }, { detail: { tags: ['Ad tracker'], summary: 'Record a visit or a start (shared key)' } })
        .get('/api/admin/ad-tracker', async ({ query, set, currentUser }: any) => {
            set.headers['cache-control'] = 'no-store';
            const today = jakartaDay(now());
            const to = DAY.test(query.to ?? '') ? query.to : today;
            const from = DAY.test(query.from ?? '') ? query.from : shift(DAY.test(query.to ?? '') ? query.to : today, -29);
            const length = Math.round((startOfDay(to) - startOfDay(from)) / DAY_MS) + 1;
            if (!Number.isFinite(length) || length < 1 || length > MAX_RANGE_DAYS) return fail(set, 400, 'Rentang tanggal tidak benar (paling lama setahun).');
            await syncIfDue();
            const earlierFrom = shift(from, -length);
            const [completions, events, spend, stored, lastRecordAt] = await Promise.all([
                repository.list(new Date(startOfDay(earlierFrom)).toISOString(), new Date(startOfDay(to) + DAY_MS).toISOString()),
                repository.listEvents(earlierFrom, to),
                repository.listSpend(earlierFrom, to),
                repository.readSettings(),
                repository.lastReceivedAt()
            ]);
            const settings = settingsFrom(stored);
            const input = { completions, events, spend, campaign: query.campaign || undefined, adId: query.ad || undefined, page: query.page || undefined };
            const view: AdTrackerView = {
                from,
                to,
                pages: [...TRACKED_TESTS.map((item) => ({ key: item.key, label: item.label })), ...settings.trackedPages.map((page) => ({ key: page.key, label: page.label }))],
                report: buildAdReport({ ...input, from, to }),
                previous: buildAdReport({ ...input, from: earlierFrom, to: shift(from, -1) }).totals,
                targetCost: settings.targetCost,
                minSpendTimes: settings.minSpendTimes,
                health: {
                    keySet: keyIsSet(stored),
                    tokenSet: Boolean(tokenFrom(stored)),
                    accountSet: Boolean(settings.adAccountId),
                    lastRecordAt,
                    lastSyncAt: stored.lastSyncAt ?? null,
                    syncError: stored.syncError ?? ''
                },
                isOwner: isOwner(currentUser)
            };
            return { status: 'success', ...view };
        }, { requireRole: 'admin', detail: { tags: ['Ad tracker'], summary: 'Spend, clicks and finished tests by ad' } })
        .post('/api/admin/ad-tracker/sync', async ({ set }: any) => {
            const problem = await sync();
            return problem ? fail(set, 502, problem) : { status: 'success' };
        }, { requireRole: 'admin', detail: { tags: ['Ad tracker'], summary: 'Fetch Meta numbers now' } })
        .get('/api/admin/ad-tracker/settings', async ({ set, currentUser }: any) => {
            if (!isOwner(currentUser)) return fail(set, 403, OWNER_ONLY);
            set.headers['cache-control'] = 'no-store';
            return shownSettings(await repository.readSettings());
        }, { requireRole: 'admin', detail: { tags: ['Ad tracker'], summary: 'Connection settings (owner)' } })
        .put('/api/admin/ad-tracker/settings', async ({ body, set, currentUser }: any) => {
            if (!isOwner(currentUser)) return fail(set, 403, OWNER_ONLY);
            const stored = await repository.readSettings();
            const before = settingsFrom(stored);
            const { settings, invalid } = changeAdSettings(before, body?.settings);
            const entries: Record<string, string | null> = {};
            for (const name of AD_SECRETS) {
                const value = body?.secrets?.[name];
                if (value === undefined) continue;
                if (value === null) entries[name] = null;
                else if (typeof value === 'string' && /^[\x21-\x7e]{20,600}$/.test(value.trim())) entries[name] = box().seal(value.trim());
                else invalid.push(name);
            }
            if (invalid.length) return { ...fail(set, 400, `Isian tidak benar: ${invalid.join(', ')}`), invalid };
            entries.settings = JSON.stringify(settings);
            // Another account or token: what was fetched before may not belong to it, so fetch again at the next look.
            if (entries.metaToken !== undefined || settings.adAccountId !== before.adAccountId) Object.assign(entries, { lastTryAt: null, lastSyncAt: null, syncError: null });
            await repository.writeSettings(entries);
            if (settings.adAccountId !== before.adAccountId) await repository.replaceSpend('0000-01-01', '9999-12-31', []);
            console.warn('[ad-tracker] settings changed by owner');
            return shownSettings(await repository.readSettings());
        }, { requireRole: 'admin', detail: { tags: ['Ad tracker'], summary: 'Change connection settings (owner)' } })
        .post('/api/admin/ad-tracker/settings/tracking-key', async ({ set, currentUser }: any) => {
            if (!isOwner(currentUser)) return fail(set, 403, OWNER_ONLY);
            const key = randomBytes(24).toString('base64url');
            // Only a fingerprint is kept: the key itself is shown this one time.
            await repository.writeSettings({ trackingKeyHash: hash(key), trackingKeyAt: now().toISOString() });
            set.headers['cache-control'] = 'no-store';
            console.warn('[ad-tracker] tracking key replaced by owner');
            return { status: 'success', key };
        }, { requireRole: 'admin', detail: { tags: ['Ad tracker'], summary: 'Make a new tracking key (owner)' } })
        .post('/api/admin/ad-tracker/settings/test-meta', async ({ set, currentUser }: any) => {
            if (!isOwner(currentUser)) return fail(set, 403, OWNER_ONLY);
            const stored = await repository.readSettings();
            const settings = settingsFrom(stored);
            const token = tokenFrom(stored);
            if (!settings.adAccountId || !token) return fail(set, 400, 'Enter the ad account ID and the access token, then save.');
            try {
                return { status: 'success', account: await readAdAccount({ adAccountId: settings.adAccountId, apiVersion: settings.apiVersion, token }, dependencies.request) };
            } catch (error) {
                return fail(set, 502, error instanceof MetaError ? error.message : 'Meta could not be reached.');
            }
        }, { requireRole: 'admin', detail: { tags: ['Ad tracker'], summary: 'Check the Meta connection (owner)' } });
};
