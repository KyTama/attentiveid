import { describe, expect, it } from 'bun:test';
import { Elysia } from 'elysia';
import type { AdSpendDay, TestCompletion, TestEvent, UserDto } from '@attentiveid/shared';
import { createTokenService } from '../security/token-service';
import { createTestTrackingRoutes } from './test-tracking.routes';

const SECRET = 'test_tracking_secret_long_enough_123456';
const tokenService = createTokenService({ jwtSecret: SECRET });
const user = (id: string, role: string, email: string) => ({ id, email, name: id, role, status: 'active', psychologistId: null }) as UserDto;
// Passed in rather than set in the environment, which every other test file shares.
const owner = user('owner', 'superadmin', 'owner@example.test');
const admin = user('admin', 'admin', 'admin@example.test');
const KEY = 'k'.repeat(32);
const NOW = new Date('2026-12-05T03:00:00Z');
const TOKEN = 'EAAB_fake_meta_token_for_tests_0123456789';

const make = (key = '', metaAnswers: Array<{ status?: number; body: unknown }> = []) => {
    const completions: TestCompletion[] = [];
    const events: TestEvent[] = [];
    let spend: AdSpendDay[] = [];
    const settings: Record<string, string> = {};
    const asked: Array<{ url: string; authorization: string }> = [];
    const app = new Elysia().use(createTestTrackingRoutes({
        tokenService,
        userRepository: { findById: async (id: string) => [owner, admin].find((u) => u.id === id) ?? null },
        serverSecret: SECRET,
        isOwner: (who) => who.id === owner.id,
        key,
        now: () => NOW,
        request: (async (url: string, init: RequestInit) => {
            asked.push({ url, authorization: (init.headers as Record<string, string>).authorization! });
            const answer = metaAnswers.shift() ?? { body: { data: [] } };
            return new Response(JSON.stringify(answer.body), { status: answer.status ?? 200 });
        }) as unknown as typeof fetch,
        repository: {
            add: async (item) => !completions.some((other) => other.submissionId === item.submissionId) && Boolean(completions.push(item)),
            addEvent: async (item) => !events.some((other) => other.type === item.type && other.ref === item.ref && other.day === item.day) && Boolean(events.push(item)),
            list: async (from, before) => completions.filter((item) => item.completedAt >= from && item.completedAt < before),
            listEvents: async (from, to) => events.filter((item) => item.day >= from && item.day <= to),
            listSpend: async (from, to) => spend.filter((item) => item.day >= from && item.day <= to),
            replaceSpend: async (from, to, rows) => { spend = [...spend.filter((item) => item.day < from || item.day > to), ...rows]; },
            lastReceivedAt: async () => null,
            readSettings: async () => ({ ...settings }),
            writeSettings: async (entries) => { for (const [k, v] of Object.entries(entries)) if (v === null) delete settings[k]; else settings[k] = v; }
        }
    }));
    const call = async (method: string, path: string, who?: UserDto, body?: unknown, headers: Record<string, string> = {}) => {
        const response = await app.handle(new Request(`http://localhost${path}`, {
            method,
            headers: { ...headers, ...(who ? { authorization: `Bearer ${tokenService.issueAccessToken(who).accessToken}` } : {}), 'content-type': 'application/json' },
            ...(body ? { body: JSON.stringify(body) } : {})
        }));
        return { status: response.status, body: (await response.json()) as any };
    };
    const hook = (body: unknown, sent: string, path = 'test-completion') => call('POST', `/api/hooks/${path}`, undefined, body, { 'x-tracking-key': sent });
    return { call, hook, completions, events, settings, asked };
};

const done = { test: 'acm', submissionId: 'ACM-1', utm_source: 'meta', utm_medium: 'paid', utm_campaign: 'Tes Minat', utm_content: '120001' };

describe('ad tracker', () => {
    it('records nothing without a key, and counts a submission once however often it is sent', async () => {
        const closed = make();
        expect((await closed.hook(done, KEY)).status).toBe(503);
        const { hook, completions } = make(KEY);
        expect((await hook(done, 'wrong')).status).toBe(401);
        expect((await hook({ ...done, test: 'other' }, KEY)).status).toBe(400);
        expect((await hook({ ...done, participantId: 'someone@example.test' }, KEY)).status).toBe(400);
        expect((await hook({ ...done, nama: 'Secret', scores: { r: 1 } }, KEY)).body).toMatchObject({ counted: true });
        expect((await hook({ ...done, utm_campaign: 'Changed on retry' }, KEY)).body).toMatchObject({ counted: false });
        expect(completions).toHaveLength(1);
        expect(JSON.stringify(completions)).not.toContain('Secret');
    });

    it('lets only the owner make the key and change settings, and never gives secrets back', async () => {
        const { call, hook, settings } = make();
        for (const [method, path] of [['GET', ''], ['PUT', ''], ['POST', '/tracking-key'], ['POST', '/test-meta']] as const) {
            expect((await call(method, `/api/admin/ad-tracker/settings${path}`, admin, method === 'PUT' ? {} : undefined)).status).toBe(403);
        }
        const key = (await call('POST', '/api/admin/ad-tracker/settings/tracking-key', owner)).body.key;
        expect(JSON.stringify(settings)).not.toContain(key);
        expect((await hook(done, key)).body.counted).toBe(true);
        expect((await call('PUT', '/api/admin/ad-tracker/settings', owner, { settings: { adAccountId: 'abc', careerMapUrl: 'javascript:alert(1)' } })).body.invalid).toEqual(['careerMapUrl', 'adAccountId']);
        const saved = await call('PUT', '/api/admin/ad-tracker/settings', owner, { settings: { adAccountId: 'act_983000111', targetCost: 20000 }, secrets: { metaToken: TOKEN } });
        expect(saved.body).toMatchObject({ settings: { adAccountId: '983000111', targetCost: 20000 }, secrets: { metaToken: true, capiToken: false }, keySet: true });
        expect(JSON.stringify(saved.body)).not.toContain(TOKEN);
        expect(JSON.stringify(settings)).not.toContain(TOKEN);
        await call('PUT', '/api/admin/ad-tracker/settings', owner, { secrets: { metaToken: null } });
        expect((await call('GET', '/api/admin/ad-tracker/settings', owner)).body.secrets.metaToken).toBe(false);
    });

    it('accepts a page the owner added, refuses an unknown one, and filters the report by page', async () => {
        const { call, hook } = make(KEY);
        const mhcu = { test: 'mhcu', submissionId: 'M-1', utm_content: '120009', utm_campaign: 'Cek Awal' };
        expect((await hook(mhcu, KEY)).status).toBe(400);
        const bad = await call('PUT', '/api/admin/ad-tracker/settings', owner, { settings: { trackedPages: [{ key: 'acm', label: 'Dup', url: 'https://x.example/' }] } });
        expect(bad.body.invalid).toEqual(['trackedPages']);
        const ok = await call('PUT', '/api/admin/ad-tracker/settings', owner, { settings: { trackedPages: [{ key: 'mhcu', label: 'Cek Awal', url: 'https://attentiveid.com/mhcu' }] } });
        expect(ok.status).toBe(200);
        expect((await hook(mhcu, KEY)).body).toMatchObject({ counted: true });
        expect((await hook({ test: 'mhcu', type: 'visit', ref: 'browser-1', utm_content: '120009' }, KEY, 'test-event')).body).toMatchObject({ counted: true });
        await hook({ ...done, utm_content: '120001' }, KEY);
        const view = (await call('GET', '/api/admin/ad-tracker?from=2026-12-01&to=2026-12-05', admin)).body;
        expect(view.pages.map((item: { key: string }) => item.key)).toEqual(['acm', 'mhcu']);
        expect(view.report.totals.done).toBe(2);
        const only = (await call('GET', '/api/admin/ad-tracker?from=2026-12-01&to=2026-12-05&page=mhcu', admin)).body;
        expect(only.report.totals).toMatchObject({ done: 1, visits: 1 });
        expect(only.report.ads.map((row: { adId: string }) => row.adId)).toEqual(['120009']);
    });

    it('puts Meta spend beside our own counts', async () => {
        const row = { date_start: '2026-12-04', ad_id: '120001', ad_name: 'Video', campaign_name: 'Tes Minat (Meta)', spend: '90000', inline_link_clicks: '40' };
        const { call, hook, asked } = make(KEY, [{ body: { data: [row], paging: { next: 'https://evil.example/next' } } }]);
        await call('PUT', '/api/admin/ad-tracker/settings', owner, { settings: { adAccountId: '983000111' }, secrets: { metaToken: TOKEN } });
        await hook(done, KEY);
        await hook({ ...done, submissionId: 'ACM-2', utm_content: '' }, KEY);
        await hook({ test: 'acm', type: 'visit', ref: 'browser1', utm_content: '120001' }, KEY, 'test-event');
        expect((await hook({ test: 'acm', type: 'visit', ref: 'browser1', utm_content: '120001' }, KEY, 'test-event')).body.counted).toBe(false);
        const view = (await call('GET', '/api/admin/ad-tracker', admin)).body;
        expect(view.report.totals).toEqual({ spend: 90000, clicks: 40, visits: 1, starts: 0, done: 1 });
        expect(view.report.ads[0]).toMatchObject({ adId: '120001', campaign: 'Tes Minat (Meta)', adName: 'Video', done: 1 });
        expect(view.report.unlabeled).toBe(1);
        expect(view).toMatchObject({ isOwner: false, health: { tokenSet: true, syncError: '' } });
        // Only Meta was asked, with the token in a header, and a page address on another site was not followed.
        expect(asked).toHaveLength(1);
        expect(asked[0]!.url.startsWith('https://graph.facebook.com/v25.0/act_983000111/insights?')).toBe(true);
        expect(asked[0]!.url).not.toContain(TOKEN);
        expect(asked[0]!.authorization).toBe(`Bearer ${TOKEN}`);
    });

    it('reports a refusal from Meta without leaking the token, and does not hammer it', async () => {
        const { call, asked } = make(KEY, [{ status: 400, body: { error: { message: `Bad token ${TOKEN}` } } }]);
        await call('PUT', '/api/admin/ad-tracker/settings', owner, { settings: { adAccountId: '983000111' }, secrets: { metaToken: TOKEN } });
        const view = (await call('GET', '/api/admin/ad-tracker', admin)).body;
        expect(view.health.syncError).toContain('Meta refused');
        expect(view.health.syncError).not.toContain(TOKEN);
        await call('GET', '/api/admin/ad-tracker', admin);
        expect(asked).toHaveLength(1);
        expect((await call('GET', '/api/admin/ad-tracker?from=2025-01-01&to=2026-12-01', admin)).status).toBe(400);
    });
});
