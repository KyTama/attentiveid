import { Elysia } from 'elysia';
import { mergeUpdateLog, UPDATE_DETAIL_MAX, UPDATE_TITLE_MAX, UPDATE_TITLE_MIN, type UpdateLogEdit, type UpdateLogEntry } from '@attentiveid/shared';
import { createRoleGuardPlugin } from '../security/role-guard';
// The same three people who handle feedback reports may write the history.
import { canHandleFeedback } from '../security/feedback-handlers';
import type { AuthTokenService, AuthUserRepository } from './auth';
import type { UpdateLogRepository } from '../repositories/update-log.repository';
// Written by scripts/ci/write-update-log.ts when the images are built; empty in a local checkout.
import builtUpdateLog from '../data/update-log.json';

export interface UpdateLogRoutesDependencies {
    tokenService: Pick<AuthTokenService, 'verifyAccessToken'>;
    userRepository: Pick<AuthUserRepository, 'findById'>;
    repository: UpdateLogRepository;
    releases?: UpdateLogEntry[];
}

const NOT_ALLOWED = 'Akunmu tidak bisa mengubah riwayat update.';
const NOT_FOUND = 'Entri tidak ditemukan.';
const INVALID = `Judul ${UPDATE_TITLE_MIN}-${UPDATE_TITLE_MAX} huruf, rincian maksimal ${UPDATE_DETAIL_MAX} huruf, tanggal harus benar.`;

/** The text a person sent, or null when it is not acceptable. */
const read = (body: any) => {
    const title = typeof body?.title === 'string' ? body.title.trim() : '';
    const detail = typeof body?.detail === 'string' ? body.detail.trim() : '';
    const at = typeof body?.at === 'string' && body.at ? new Date(body.at) : null;
    if (title.length < UPDATE_TITLE_MIN || title.length > UPDATE_TITLE_MAX || detail.length > UPDATE_DETAIL_MAX) return null;
    if (at && Number.isNaN(at.getTime())) return null;
    return { title, detail, at: at?.toISOString() };
};

const who = (user: any): string => user.name || user.email;

export const createUpdateLogRoutes = (dependencies: UpdateLogRoutesDependencies) => {
    const roleGuard = createRoleGuardPlugin({ tokenService: dependencies.tokenService, userRepository: dependencies.userRepository });
    const repository = dependencies.repository;
    const releases = dependencies.releases ?? (builtUpdateLog as UpdateLogEntry[]);

    const fail = (set: { status?: number | string }, status: number, message: string) => {
        set.status = status;
        return { status: 'error', message };
    };

    /** An id is either a typed entry or a release; only ids that really exist are accepted. */
    const find = async (id: string) => {
        const edits = await repository.list();
        const manual = edits.find((edit) => !edit.commitId && edit.id === id);
        if (manual) return { manual, release: undefined, change: undefined };
        const release = releases.find((entry) => entry.id === id);
        if (!release) return null;
        const change = edits.find((edit) => edit.commitId && (id.startsWith(edit.commitId) || edit.commitId.startsWith(id)));
        return { manual: undefined, release, change };
    };

    const forRelease = (release: UpdateLogEntry, change: UpdateLogEdit | undefined, user: any): Omit<UpdateLogEdit, 'id'> & { id?: string } => ({
        id: change?.id,
        commitId: change?.commitId ?? release.id,
        at: new Date(release.at).toISOString(),
        title: change?.title ?? null,
        detail: change?.detail ?? null,
        removed: change?.removed ?? false,
        updatedBy: who(user)
    });

    return new Elysia()
        .use(roleGuard)
        .get('/api/admin/update-log', async ({ set, currentUser }: any) => {
            set.headers['cache-control'] = 'no-store';
            const merged = mergeUpdateLog(releases, await repository.list());
            const canEdit = canHandleFeedback(currentUser);
            return { status: 'success', data: merged.entries, removed: canEdit ? merged.removed : [], canEdit };
        }, { requireRole: 'admin', detail: { tags: ['Update log'], summary: 'History of website updates' } })
        .post('/api/admin/update-log', async ({ body, set, currentUser }: any) => {
            if (!canHandleFeedback(currentUser)) return fail(set, 403, NOT_ALLOWED);
            const input = read(body);
            if (!input) return fail(set, 400, INVALID);
            await repository.save({ commitId: null, at: input.at ?? new Date().toISOString(), title: input.title, detail: input.detail, removed: false, updatedBy: who(currentUser) });
            return { status: 'success' };
        }, { requireRole: 'admin', detail: { tags: ['Update log'], summary: 'Add an entry by hand' } })
        .put('/api/admin/update-log/:id', async ({ params, body, set, currentUser }: any) => {
            if (!canHandleFeedback(currentUser)) return fail(set, 403, NOT_ALLOWED);
            const input = read(body);
            if (!input) return fail(set, 400, INVALID);
            const found = await find(params.id);
            if (!found) return fail(set, 404, NOT_FOUND);
            if (found.manual) await repository.save({ ...found.manual, at: input.at ?? found.manual.at, title: input.title, detail: input.detail, updatedBy: who(currentUser) });
            // A release keeps its own date; only its text changes.
            else await repository.save({ ...forRelease(found.release!, found.change, currentUser), title: input.title, detail: input.detail });
            return { status: 'success' };
        }, { requireRole: 'admin', detail: { tags: ['Update log'], summary: 'Change the text of an entry' } })
        .delete('/api/admin/update-log/:id', async ({ params, set, currentUser }: any) => {
            if (!canHandleFeedback(currentUser)) return fail(set, 403, NOT_ALLOWED);
            const found = await find(params.id);
            if (!found) return fail(set, 404, NOT_FOUND);
            // Nothing is thrown away: a removed entry can be put back.
            if (found.manual) await repository.save({ ...found.manual, removed: true, updatedBy: who(currentUser) });
            else await repository.save({ ...forRelease(found.release!, found.change, currentUser), removed: true });
            return { status: 'success' };
        }, { requireRole: 'admin', detail: { tags: ['Update log'], summary: 'Remove an entry (can be restored)' } })
        .post('/api/admin/update-log/:id/restore', async ({ params, set, currentUser }: any) => {
            if (!canHandleFeedback(currentUser)) return fail(set, 403, NOT_ALLOWED);
            const found = await find(params.id);
            if (!found) return fail(set, 404, NOT_FOUND);
            if (found.manual) await repository.save({ ...found.manual, removed: false, updatedBy: who(currentUser) });
            else if (found.change) {
                // A release nobody rewrote needs no row once it is back.
                if (found.change.title === null && found.change.detail === null) await repository.delete(found.change.id);
                else await repository.save({ ...found.change, removed: false, updatedBy: who(currentUser) });
            }
            return { status: 'success' };
        }, { requireRole: 'admin', detail: { tags: ['Update log'], summary: 'Put a removed entry back' } });
};
