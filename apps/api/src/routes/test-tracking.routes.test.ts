import { describe, expect, it } from 'bun:test';
import { Elysia } from 'elysia';
import type { TestCompletion, UserDto } from '@attentiveid/shared';
import { createTokenService } from '../security/token-service';
import { createTestTrackingRoutes } from './test-tracking.routes';

const tokenService = createTokenService({ jwtSecret: 'test_tracking_secret_long_enough_123456' });
const admin = { id: 'admin', email: 'admin@example.test', name: 'A', role: 'admin', status: 'active', psychologistId: null } as UserDto;
const KEY = 'k'.repeat(32);
const NOW = new Date('2026-12-05T03:00:00Z');

const make = (key = KEY) => {
    const stored: TestCompletion[] = [];
    const app = new Elysia().use(createTestTrackingRoutes({
        tokenService,
        userRepository: { findById: async () => admin },
        key,
        now: () => NOW,
        repository: {
            add: async (item) => {
                if (stored.some((other) => other.test === item.test && other.submissionId === item.submissionId)) return false;
                stored.push(item);
                return true;
            },
            list: async (from, before) => stored.filter((item) => item.completedAt >= from && item.completedAt < before),
            lastReceivedAt: async () => null
        }
    }));
    const call = async (method: string, path: string, headers: Record<string, string> = {}, body?: unknown) => {
        const response = await app.handle(new Request(`http://localhost${path}`, { method, headers: { ...headers, 'content-type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) }));
        return { status: response.status, body: (await response.json()) as any };
    };
    const hook = (body: unknown, sent = KEY) => call('POST', '/api/hooks/test-completion', { 'x-tracking-key': sent }, body);
    const recap = (query = '') => call('GET', `/api/admin/test-tracking${query}`, { authorization: `Bearer ${tokenService.issueAccessToken(admin).accessToken}` });
    return { call, hook, recap, stored };
};

const done = { test: 'acm', submissionId: 'ACM-1', utm_source: 'meta', utm_medium: 'paid', utm_campaign: 'Tes Minat', utm_content: '120001' };

describe('counting finished tests', () => {
    it('needs the key, and records nothing without it', async () => {
        const closed = make('short');
        expect((await closed.hook(done, 'short')).status).toBe(503);
        const { hook, stored, call } = make();
        expect((await hook(done, 'wrong')).status).toBe(401);
        expect((await hook({ ...done, test: 'other' })).status).toBe(400);
        expect((await hook({ ...done, participantId: 'someone@example.test' })).status).toBe(400);
        expect(stored).toHaveLength(0);
        expect((await call('GET', '/api/admin/test-tracking')).status).toBe(401);
    });

    it('counts a submission once however often it is sent, and keeps no answers', async () => {
        const { hook, recap, stored } = make();
        expect((await hook({ ...done, nama: 'Secret', scores: { r: 1 } })).body).toMatchObject({ counted: true });
        expect((await hook(done)).body).toMatchObject({ counted: false });
        expect((await hook({ ...done, utm_campaign: 'Changed on retry' })).body).toMatchObject({ counted: false });
        expect(JSON.stringify(stored)).not.toContain('Secret');
        const result = (await recap()).body.recap;
        expect(result).toMatchObject({ completions: 1, people: null, rows: [{ campaign: 'Tes Minat', adId: '120001', completions: 1 }] });
    });

    it('filters by date in Jakarta time, campaign and ad, and counts people only with participant IDs', async () => {
        const { hook, recap } = make();
        // 18:00 UTC on the 3rd is already the 4th in Jakarta.
        await hook({ ...done, submissionId: 'a', participantId: 'p1', completedAt: '2026-12-03T18:00:00Z' });
        await hook({ ...done, submissionId: 'b', participantId: 'p1' });
        await hook({ ...done, submissionId: 'c', participantId: 'p2', utm_campaign: 'Lain', utm_content: '999' });
        expect((await recap('?from=2026-12-04&to=2026-12-04')).body.recap.completions).toBe(1);
        expect((await recap('?from=2026-12-03&to=2026-12-03')).body.recap.completions).toBe(0);
        expect((await recap()).body.recap).toMatchObject({ completions: 3, people: 2, campaigns: ['Lain', 'Tes Minat'], adIds: ['120001', '999'] });
        expect((await recap('?campaign=Tes%20Minat')).body.recap).toMatchObject({ completions: 2, people: 1 });
        expect((await recap('?ad=999')).body.recap.completions).toBe(1);
        expect((await recap('?from=2026-12-05&to=2026-12-01')).status).toBe(400);
    });
});
