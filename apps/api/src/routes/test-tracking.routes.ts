import { createHash, timingSafeEqual } from 'node:crypto';
import { Elysia } from 'elysia';
import { readTestCompletion, recapTests, TRACKED_TESTS } from '@attentiveid/shared';
import { createRoleGuardPlugin } from '../security/role-guard';
import type { AuthTokenService, AuthUserRepository } from './auth';
import type { TestTrackingRepository } from '../repositories/test-tracking.repository';

export interface TestTrackingRoutesDependencies {
    tokenService: Pick<AuthTokenService, 'verifyAccessToken'>;
    userRepository: Pick<AuthUserRepository, 'findById'>;
    repository: TestTrackingRepository;
    /** The secret the test system sends. Without one (or with a short one) nothing can be recorded. */
    key?: string;
    now?: () => Date;
}

const MIN_KEY = 24;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 24 * 60 * 60 * 1000;
// Days are counted in Jakarta time, which has no daylight saving.
const startOfDay = (day: string) => Date.parse(`${day}T00:00:00+07:00`);
const jakartaDay = (at: number) => new Date(at + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);

const same = (a: string, b: string) => timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());

export const createTestTrackingRoutes = (dependencies: TestTrackingRoutesDependencies) => {
    const roleGuard = createRoleGuardPlugin({ tokenService: dependencies.tokenService, userRepository: dependencies.userRepository });
    const repository = dependencies.repository;
    const now = dependencies.now ?? (() => new Date());
    const key = () => (dependencies.key ?? process.env.TEST_TRACKING_KEY ?? '').trim();

    const fail = (set: { status?: number | string }, status: number, message: string) => {
        set.status = status;
        return { status: 'error', message };
    };

    return new Elysia()
        .use(roleGuard)
        // Called by the test system's own server, only after it has saved a finished test. Safe to repeat.
        .post('/api/hooks/test-completion', async ({ body, headers, set }: any) => {
            const expected = key();
            if (expected.length < MIN_KEY) return fail(set, 503, 'Test tracking is not set up.');
            if (!same(String(headers['x-tracking-key'] ?? ''), expected)) return fail(set, 401, 'Wrong key.');
            const completion = readTestCompletion(body, now());
            if (!completion) return fail(set, 400, 'Unknown test or ID.');
            return { status: 'success', counted: await repository.add(completion) };
        }, { detail: { tags: ['Test tracking'], summary: 'Record one finished and saved test (shared key)' } })
        .get('/api/admin/test-tracking', async ({ query, set }: any) => {
            set.headers['cache-control'] = 'no-store';
            const today = jakartaDay(now().getTime());
            const to = DAY.test(query.to ?? '') ? query.to : today;
            const from = DAY.test(query.from ?? '') ? query.from : jakartaDay(startOfDay(to) - 29 * DAY_MS);
            if (Number.isNaN(startOfDay(from)) || Number.isNaN(startOfDay(to)) || from > to) return fail(set, 400, 'Rentang tanggal tidak benar.');
            const test = TRACKED_TESTS.find((known) => known.key === query.test)?.key ?? TRACKED_TESTS[0].key;
            const items = (await repository.list(new Date(startOfDay(from)).toISOString(), new Date(startOfDay(to) + DAY_MS).toISOString()))
                .filter((item) => item.test === test);
            return {
                status: 'success',
                from,
                to,
                test,
                connected: key().length >= MIN_KEY,
                lastReceivedAt: await repository.lastReceivedAt(),
                recap: recapTests(items, { campaign: query.campaign || undefined, adId: query.ad || undefined })
            };
        }, { requireRole: 'admin', detail: { tags: ['Test tracking'], summary: 'Finished tests by campaign and ad' } });
};
