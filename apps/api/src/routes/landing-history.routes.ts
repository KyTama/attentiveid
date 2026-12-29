import { Elysia, t } from 'elysia';
import { LANDING_SECTION_ORDER, type LandingSectionKey } from '@attentiveid/shared';
import { customMay } from '../security/custom-access';
import { createRoleGuardPlugin } from '../security/role-guard';
import { createAdminCapability } from '../services/authorization-capability';
import { StaleLandingRevisionError } from '../services/content-transitions';
import type { HeroSection, LandingHistory, LandingRestoreMode } from '../services/landing-history';
import type { AuthTokenService, AuthUserRepository } from './auth';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_PENDING = 5;
const RESTORE_MODES = new Set<LandingRestoreMode>(['draft', 'section_draft', 'publish']);
const SECTION_KEYS = new Set<string>(LANDING_SECTION_ORDER);

export interface LandingHistoryRoutesDependencies {
    tokenService: Pick<AuthTokenService, 'verifyAccessToken'>;
    userRepository: Pick<AuthUserRepository, 'findById'>;
    history: LandingHistory;
    now?: () => Date;
}

type Set = { status?: number | string; headers: Record<string, string | number> };

export const createLandingHistoryRoutes = (dependencies: LandingHistoryRoutesDependencies) => {
    const roleGuard = createRoleGuardPlugin({ tokenService: dependencies.tokenService, userRepository: dependencies.userRepository });
    const { history } = dependencies;
    const now = dependencies.now ?? (() => new Date());
    const fail = (set: Set, status: number, message: string) => {
        set.status = status;
        return { status: 'error', message };
    };
    const heroOf = async (id: unknown) => (typeof id === 'string' && UUID.test(id) ? history.hero(id) : null);
    const revisionOf = async (id: unknown) => {
        if (typeof id !== 'string' || !UUID.test(id)) return null;
        if (typeof history.revision === 'function') {
            return history.revision(id);
        }
        return null;
    };

    return new Elysia({ name: 'landing-history-routes' })
        .use(roleGuard)
        .get('/api/admin/landing/history', async ({ query, set }: any) => {
            set.headers['cache-control'] = 'no-store';
            const includeDrafts = query?.includeDrafts === '1' || query?.includeDrafts === 'true';
            const versions = includeDrafts
                ? await history.versions({ includeDrafts: true })
                : await history.versions();
            return { status: 'success', data: { versions, schedules: await history.schedules() } };
        }, { requireRole: 'admin', detail: { tags: ['Landing CMS'], summary: 'Published versions and scheduled highlights' } })
        .get('/api/admin/landing/history/:id', async ({ params, set }: any) => {
            if (typeof history.revision === 'function') {
                const detail = await revisionOf(params.id);
                return detail
                    ? { status: 'success', data: { revision: detail.revision, content: detail.content, hero: detail.hero } }
                    : fail(set, 404, 'Versi ini tidak bisa dibaca.');
            }
            const hero = await heroOf(params.id);
            return hero ? { status: 'success', data: { hero } } : fail(set, 404, 'Versi ini tidak bisa dibaca.');
        }, { requireRole: 'admin', detail: { tags: ['Landing CMS'], summary: 'Full revision snapshot or highlight of one version' } })
        .post('/api/admin/landing/history/:id/restore', async ({ params, body, request, set, currentUser }: any) => {
            if (!customMay(currentUser, 'landing', 'U')) {
                set.status = 403;
                return { status: 'forbidden', message: 'Akses ditolak untuk memulihkan revisi halaman utama.' };
            }
            if (typeof params.id !== 'string' || !UUID.test(params.id)) {
                return fail(set, 404, 'Versi ini tidak bisa dibaca.');
            }
            const mode = body?.mode;
            if (typeof mode !== 'string' || !RESTORE_MODES.has(mode as LandingRestoreMode)) {
                return fail(set, 400, 'Mode pemulihan tidak valid.');
            }
            const sectionKey = body?.sectionKey;
            if (mode === 'section_draft' && (typeof sectionKey !== 'string' || !SECTION_KEYS.has(sectionKey))) {
                return fail(set, 400, 'Section yang dipilih tidak valid.');
            }
            const rawBodyRev = typeof body?.expectedRevisionId === 'string' ? body.expectedRevisionId.trim() : '';
            const rawHeaderRev = typeof request?.headers?.get?.('x-expected-revision-id') === 'string'
                ? request.headers.get('x-expected-revision-id')!.trim()
                : '';
            const expectedRevisionId = rawBodyRev || rawHeaderRev || null;
            if (!expectedRevisionId) {
                set.status = 400;
                return {
                    status: 'badRequest',
                    code: 'MISSING_EXPECTED_REVISION',
                    message: 'expectedRevisionId wajib disertakan untuk mencegah penimpaan revisi.',
                };
            }
            if (typeof history.revision === 'function') {
                const existing = await history.revision(params.id);
                if (!existing) return fail(set, 404, 'Versi ini tidak bisa dibaca.');
            }
            if (typeof history.restore !== 'function') {
                return fail(set, 500, 'Layanan pemulihan versi tidak tersedia.');
            }

            try {
                const restored = await history.restore(createAdminCapability(currentUser.id), params.id, {
                    mode: mode as LandingRestoreMode,
                    expectedRevisionId,
                    ...(mode === 'section_draft' ? { sectionKey: sectionKey as LandingSectionKey } : {}),
                });
                const restoredRecord = (restored && typeof restored === 'object' ? restored : {}) as Record<string, unknown>;
                const currentRevisionId = (restoredRecord.currentRevisionId as string | undefined)
                    ?? (restoredRecord.publishedRevisionId as string | undefined)
                    ?? (restoredRecord.revision as { id?: string } | undefined)?.id
                    ?? (restoredRecord.id as string | undefined)
                    ?? null;
                const hasActiveDraft = typeof restoredRecord.hasActiveDraft === 'boolean'
                    ? restoredRecord.hasActiveDraft
                    : mode !== 'publish';
                const publishedRevisionId = (restoredRecord.publishedRevisionId as string | undefined) ?? null;
                return {
                    status: 'success',
                    currentRevisionId,
                    hasActiveDraft,
                    publishedRevisionId,
                    data: restored,
                };
            } catch (err: any) {
                if (err instanceof StaleLandingRevisionError || err?.code === 'STALE_REVISION') {
                    set.status = 409;
                    return {
                        status: 'conflict',
                        code: 'STALE_REVISION',
                        message: 'Editor Anda sudah tertinggal karena admin lain telah menyimpan perubahan baru. Muat versi terbaru terlebih dahulu.',
                        currentRevisionId: err.currentRevisionId ?? null,
                        activeDraftRevisionId: err.activeDraftRevisionId ?? null,
                        publishedRevisionId: err.publishedRevisionId ?? null,
                        latestRevisionNumber: err.latestRevisionNumber,
                    };
                }
                const msg = String(err?.message || '');
                if (err?.code === '23505' || msg.includes('duplicate key') || msg.includes('unique constraint')) {
                    return fail(set, 409, 'Terjadi konflik pembaruan draft bersamaan. Silakan coba pulihkan kembali.');
                }
                if (msg.includes('not found')) {
                    return fail(set, 404, 'Versi ini tidak bisa dibaca.');
                }
                return fail(set, 400, err?.message || 'Versi ini tidak bisa dipulihkan.');
            }
        }, { requireRole: 'admin', body: t.Any(), detail: { tags: ['Landing CMS'], summary: 'Restore a full revision or a single section to draft or publish live' } })
        .post('/api/admin/landing/history/:id/restore-highlight', async ({ params, set, currentUser }: any) => {
            if (!customMay(currentUser, 'landing', 'U')) {
                set.status = 403;
                return { status: 'forbidden', message: 'Akses ditolak untuk memulihkan revisi halaman utama.' };
            }
            const hero = await heroOf(params.id);
            if (!hero) return fail(set, 404, 'Versi ini tidak bisa dibaca.');
            try {
                await history.publishHero(createAdminCapability(currentUser.id), hero);
            } catch {
                return fail(set, 409, 'Highlight versi ini tidak bisa diterbitkan. Tidak ada yang berubah.');
            }
            return { status: 'success' };
        }, { requireRole: 'admin', detail: { tags: ['Landing CMS'], summary: 'Put an earlier highlight live again' } })
        .post('/api/admin/landing/schedule', async ({ body, set, currentUser }: any) => {
            const publishAt = new Date(typeof body?.publishAt === 'string' ? body.publishAt : '');
            if (Number.isNaN(publishAt.getTime())) return fail(set, 400, 'Pilih tanggal dan jam tayang.');
            const ahead = publishAt.getTime() - now().getTime();
            if (ahead < 60_000) return fail(set, 400, 'Waktu tayang harus di masa depan.');
            if (ahead > 365 * 24 * 60 * 60 * 1000) return fail(set, 400, 'Paling jauh satu tahun ke depan.');
            // Either a published version, or the highlight as it is in the editor now.
            const hero: HeroSection | null = body?.revisionId !== undefined ? await heroOf(body.revisionId) : (body?.hero?.key === 'hero' ? body.hero : null);
            if (!hero || !(await history.fits(createAdminCapability(currentUser.id), hero))) return fail(set, 400, 'Isi highlight belum lengkap atau tidak valid.');
            if ((await history.schedules()).filter((item) => item.status === 'pending').length >= MAX_PENDING) return fail(set, 409, `Maksimal ${MAX_PENDING} jadwal menunggu.`);
            const id = await history.schedule(hero, publishAt, currentUser.email);
            set.status = 201;
            return { status: 'success', data: { id } };
        }, { requireRole: 'admin', body: t.Any(), detail: { tags: ['Landing CMS'], summary: 'Publish a highlight later' } })
        .delete('/api/admin/landing/schedule/:id', async ({ params, set }: any) =>
            UUID.test(params.id) && (await history.cancel(params.id)) ? { status: 'success' } : fail(set, 404, 'Jadwal tidak ditemukan atau sudah tayang.'),
        { requireRole: 'admin', detail: { tags: ['Landing CMS'], summary: 'Cancel a scheduled highlight' } });
};
