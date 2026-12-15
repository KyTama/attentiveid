import { Elysia } from 'elysia';
import { buildBookingFunnel, jakartaDay, readBookingFunnelEvent } from '@attentiveid/shared';
import { createRoleGuardPlugin } from '../security/role-guard';
import { createWindowLimit } from '../security/window-limit';
import type { AuthTokenService, AuthUserRepository } from './auth';
import type { BookingFunnelRepository } from '../repositories/booking-funnel.repository';

export interface BookingFunnelRoutesDependencies {
    tokenService: Pick<AuthTokenService, 'verifyAccessToken'>;
    userRepository: Pick<AuthUserRepository, 'findById'>;
    repository: BookingFunnelRepository;
    /** Most events one address may send in a minute. One visit sends at most seven. */
    maxPerMinute?: number;
    now?: () => Date;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_RANGE_DAYS = 366;
const startOfDay = (day: string) => Date.parse(`${day}T00:00:00+07:00`);

// The reverse proxy appends the real client address last; earlier entries may be made up. Used only to slow a flood, never stored.
const addressKey = (headers: Record<string, string | undefined>) => {
    const parts = (headers['x-forwarded-for'] ?? '').split(',').map((part) => part.trim()).filter(Boolean);
    return parts[parts.length - 1] ?? 'unknown';
};

export const createBookingFunnelRoutes = (dependencies: BookingFunnelRoutesDependencies) => {
    const roleGuard = createRoleGuardPlugin({ tokenService: dependencies.tokenService, userRepository: dependencies.userRepository });
    const now = dependencies.now ?? (() => new Date());
    const limit = createWindowLimit(dependencies.maxPerMinute ?? 30, 60_000, () => now().getTime());

    return new Elysia()
        .use(roleGuard)
        // Public on purpose: a visitor's browser reports a step. Nothing but a random visit id, a step number and the site is accepted.
        .post('/api/booking-funnel', async ({ body, headers, set }: any) => {
            set.headers['cache-control'] = 'no-store';
            if (!limit.take(addressKey(headers))) {
                set.status = 429;
                return { status: 'error' };
            }
            const event = readBookingFunnelEvent(body, now());
            if (!event) {
                set.status = 400;
                return { status: 'error' };
            }
            await dependencies.repository.add(event);
            set.status = 204;
            return '';
        }, { detail: { tags: ['Ad tracker'], summary: 'Count one booking step reached (anonymous)' } })
        .get('/api/admin/ad-tracker/booking', async ({ query, set }: any) => {
            set.headers['cache-control'] = 'no-store';
            const today = jakartaDay(now());
            const to = DAY.test(query.to ?? '') ? query.to : today;
            const from = DAY.test(query.from ?? '') ? query.from : jakartaDay(new Date(startOfDay(to) - 29 * DAY_MS));
            const length = Math.round((startOfDay(to) - startOfDay(from)) / DAY_MS) + 1;
            if (!Number.isFinite(length) || length < 1 || length > MAX_RANGE_DAYS) {
                set.status = 400;
                return { status: 'error', message: 'Rentang tanggal tidak benar (paling lama setahun).' };
            }
            return { status: 'success', from, to, sites: buildBookingFunnel(await dependencies.repository.list(from, to), from, to) };
        }, { requireRole: 'admin', detail: { tags: ['Ad tracker'], summary: 'Booking steps reached per site' } });
};
