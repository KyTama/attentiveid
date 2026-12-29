import { describe, expect, it } from 'bun:test';
import { Elysia } from 'elysia';
import type { BookingFunnelEvent, UserDto } from '@attentiveid/shared';
import { createTokenService } from '../security/token-service';
import { createBookingFunnelRoutes } from './booking-funnel.routes';

const SECRET = 'booking_funnel_secret_long_enough_123456';
const tokenService = createTokenService({ jwtSecret: SECRET });
const admin = { id: 'admin', email: 'admin@example.test', name: 'admin', role: 'admin', status: 'active', psychologistId: null } as UserDto;
const NOW = new Date('2026-12-15T03:00:00Z');

const make = (maxPerMinute = 30) => {
    const events: BookingFunnelEvent[] = [];
    const app = new Elysia().use(createBookingFunnelRoutes({
        tokenService,
        userRepository: { findById: async (id: string) => (id === admin.id ? admin : null) },
        now: () => NOW,
        maxPerMinute,
        repository: {
            add: async (item) => !events.some((o) => o.site === item.site && o.ref === item.ref && o.step === item.step) && Boolean(events.push(item)),
            list: async (from, to) => events.filter((item) => item.day >= from && item.day <= to)
        }
    }));
    const send = (body: string, type = 'application/json', ip = '1.1.1.1') =>
        app.handle(new Request('http://localhost/api/booking-funnel', { method: 'POST', headers: { 'content-type': type, 'x-forwarded-for': ip }, body }));
    const read = (who?: UserDto, query = '') =>
        app.handle(new Request(`http://localhost/api/admin/ad-tracker/booking${query}`, { headers: who ? { authorization: `Bearer ${tokenService.issueAccessToken(who).accessToken}` } : {} }));
    return { send, read, events };
};

describe('booking funnel routes', () => {
    it('counts a step from a signed-out visitor, once, and stores only the visit id, site, step and our own day', async () => {
        const { send, events } = make();
        const body = JSON.stringify({ site: 'attentiveid', ref: 'abcd1234efgh', step: 2 });
        expect((await send(body)).status).toBe(204);
        expect((await send(body)).status).toBe(204);
        expect(events).toEqual([{ site: 'attentiveid', ref: 'abcd1234efgh', step: 2, day: '2026-12-15' }]);
    });

    it('takes the plain-text post the Zite app sends', async () => {
        const { send, events } = make();
        expect((await send(JSON.stringify({ site: 'zite', ref: 'zzzz-1234-aaaa', step: 7, day: '1999-01-01', name: 'x' }), 'text/plain;charset=UTF-8')).status).toBe(204);
        expect(events).toEqual([{ site: 'zite', ref: 'zzzz-1234-aaaa', step: 7, day: '2026-12-15' }]);
    });

    it('refuses anything that is not a site, a visit id and a step 1 to 7', async () => {
        const { send, events } = make();
        for (const bad of [
            { site: 'other', ref: 'abcd1234efgh', step: 2 },
            { site: 'zite', ref: 'short', step: 2 },
            { site: 'zite', ref: 'has spaces and an@example.com', step: 2 },
            { site: 'zite', ref: 'abcd1234efgh', step: 0 },
            { site: 'zite', ref: 'abcd1234efgh', step: 8 },
            { site: 'zite', ref: 'abcd1234efgh', step: 2.5 },
            { site: 'zite', ref: 'abcd1234efgh', step: '2' }
        ]) expect((await send(JSON.stringify(bad))).status).toBe(400);
        expect((await send('not json', 'text/plain')).status).toBe(400);
        expect(events).toHaveLength(0);
    });

    it('slows one address down', async () => {
        const { send } = make(3);
        const body = (n: number) => JSON.stringify({ site: 'zite', ref: `abcd1234efg${n}`, step: 1 });
        const statuses = [];
        for (let n = 0; n < 5; n += 1) statuses.push((await send(body(n))).status);
        expect(statuses).toEqual([204, 204, 204, 429, 429]);
        expect((await send(body(9), 'application/json', '2.2.2.2')).status).toBe(204);
    });

    it('shows the report to a signed-in admin only', async () => {
        const { send, read } = make();
        for (const [ref, step] of [['visit-aaaa-1', 1], ['visit-aaaa-1', 2], ['visit-bbbb-2', 1]] as const) await send(JSON.stringify({ site: 'attentiveid', ref, step }));
        expect((await read()).status).toBe(401);
        const answer = (await (await read(admin)).json()) as any;
        expect(answer.status).toBe('success');
        const site = answer.sites.find((s: any) => s.site === 'attentiveid');
        expect(site.visits).toBe(2);
        expect(site.rows.map((r: any) => r.visits)).toEqual([2, 1, 0, 0, 0, 0, 0]);
        expect((await read(admin, '?from=2020-01-01&to=2026-12-15')).status).toBe(400);
    });
});
