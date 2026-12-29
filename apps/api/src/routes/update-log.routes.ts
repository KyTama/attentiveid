import { Elysia } from 'elysia';
import { feedbackFilesProblem, mergeUpdateLog, UPDATE_DETAIL_MAX, UPDATE_FILES_MAX, UPDATE_TITLE_MAX, UPDATE_TITLE_MIN, type UpdateLogEdit, type UpdateLogEntry } from '@attentiveid/shared';
import { createRoleGuardPlugin } from '../security/role-guard';
// The same three people who handle feedback reports may write the history.
import { canHandleFeedback } from '../security/feedback-handlers';
import type { AuthTokenService, AuthUserRepository } from './auth';
import type { UpdateLogRepository } from '../repositories/update-log.repository';
import type { UpdateLogFilesRepository } from '../repositories/update-log-files.repository';
import type { DriveRequests } from '../services/drive-reports';
import { readUploads } from '../services/feedback-files';
import { copyEntryFilesToDrive } from '../services/update-log-files';
// Written by scripts/ci/write-update-log.ts when the images are built; empty in a local checkout.
import builtUpdateLog from '../data/update-log.json';

export interface UpdateLogRoutesDependencies {
    tokenService: Pick<AuthTokenService, 'verifyAccessToken'>;
    userRepository: Pick<AuthUserRepository, 'findById'>;
    repository: UpdateLogRepository;
    releases?: UpdateLogEntry[];
    /** Images and files attached by hand. Without it the history stays text only. */
    files?: UpdateLogFilesRepository;
    /** Where the attached files are copied to (optional; without it they stay in the database). */
    driveRequests?: DriveRequests;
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

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FILE_PROBLEMS = {
    count: 'Maksimal 3 berkas sekali kirim.',
    type: 'Jenis berkas tidak didukung. Pakai gambar, PDF, video MP4/MOV, Word, Excel, PowerPoint, atau TXT.',
    empty: 'Ada berkas yang kosong.',
    size: 'Satu berkas maksimal 5 MB.',
    total: 'Total semua berkas maksimal 7 MB.',
    content: 'Isi berkas tidak sesuai dengan jenisnya.',
    many: `Satu entri maksimal ${UPDATE_FILES_MAX} berkas.`,
    off: 'Lampiran belum aktif di server.'
};
const INLINE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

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

    const files = dependencies.files;
    const drive = dependencies.driveRequests;
    /** The title and date an entry is filed under in Drive. */
    const filing = (found: NonNullable<Awaited<ReturnType<typeof find>>>) =>
        found.manual
            ? { id: found.manual.id, title: found.manual.title ?? '', at: found.manual.at }
            : { id: found.release!.id, title: found.change?.title ?? found.release!.title, at: found.release!.at };

    return new Elysia()
        .use(roleGuard)
        .get('/api/admin/update-log', async ({ set, currentUser }: any) => {
            set.headers['cache-control'] = 'no-store';
            const merged = mergeUpdateLog(releases, await repository.list());
            const canEdit = canHandleFeedback(currentUser);
            const removed = canEdit ? merged.removed : [];
            if (files) {
                const grouped = await files.listFor([...merged.entries, ...removed].map((entry) => entry.id));
                for (const entry of [...merged.entries, ...removed]) {
                    const attached = grouped.get(entry.id);
                    if (attached) entry.files = attached;
                }
            }
            return { status: 'success', data: merged.entries, removed, canEdit };
        }, { requireRole: 'admin', detail: { tags: ['Update log'], summary: 'History of website updates' } })
        .post('/api/admin/update-log', async ({ body, set, currentUser }: any) => {
            if (!canHandleFeedback(currentUser)) return fail(set, 403, NOT_ALLOWED);
            const input = read(body);
            if (!input) return fail(set, 400, INVALID);
            const id = await repository.save({ commitId: null, at: input.at ?? new Date().toISOString(), title: input.title, detail: input.detail, removed: false, updatedBy: who(currentUser) });
            return { status: 'success', id };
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
        .post('/api/admin/update-log/:id/files', async ({ params, body, set, currentUser }: any) => {
            if (!canHandleFeedback(currentUser)) return fail(set, 403, NOT_ALLOWED);
            if (!files) return fail(set, 503, FILE_PROBLEMS.off);
            const found = await find(params.id);
            if (!found) return fail(set, 404, NOT_FOUND);
            const attached: File[] = [body?.files].flat().filter((file): file is File => file instanceof File);
            if (attached.length === 0) return fail(set, 400, 'Pilih berkas dulu.');
            const problem = feedbackFilesProblem(attached);
            if (problem) return fail(set, 400, FILE_PROBLEMS[problem]);
            const entry = filing(found);
            const taken = await files.namesOf(entry.id);
            if (taken.length + attached.length > UPDATE_FILES_MAX) return fail(set, 400, FILE_PROBLEMS.many);
            // A name already used by this entry would overwrite that file in Drive.
            const uploads = await readUploads(attached, taken);
            if (!uploads) return fail(set, 400, FILE_PROBLEMS.content);
            await files.add(entry.id, uploads, who(currentUser));
            // The person does not wait for a failing Drive: the files stay here, marked as not copied.
            if (drive) await copyEntryFilesToDrive(entry, files, drive);
            set.status = 201;
            return { status: 'success', data: (await files.listFor([entry.id])).get(entry.id) ?? [] };
        }, { requireRole: 'admin', detail: { tags: ['Update log'], summary: 'Attach images or files to an entry' } })
        .get('/api/admin/update-log/files/:fileId', async ({ params, set }: any) => {
            if (!files || !UUID.test(params.fileId)) return fail(set, 404, NOT_FOUND);
            const file = await files.get(params.fileId);
            if (!file) return fail(set, 404, NOT_FOUND);
            const inline = INLINE_TYPES.has(file.mimeType);
            return new Response(new Uint8Array(file.data), {
                headers: {
                    'content-type': file.mimeType,
                    'content-disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(file.name)}`,
                    // Whatever was uploaded may never run or load anything when opened.
                    'x-content-type-options': 'nosniff',
                    'content-security-policy': "default-src 'none'; sandbox",
                    'cache-control': 'private, max-age=300'
                }
            });
        }, { requireRole: 'admin', detail: { tags: ['Update log'], summary: 'Open an attached file' } })
        .delete('/api/admin/update-log/files/:fileId', async ({ params, set, currentUser }: any) => {
            if (!canHandleFeedback(currentUser)) return fail(set, 403, NOT_ALLOWED);
            if (!files || !UUID.test(params.fileId)) return fail(set, 404, NOT_FOUND);
            // The copy in Drive stays: nothing is deleted there from the portal.
            if (!(await files.remove(params.fileId))) return fail(set, 404, NOT_FOUND);
            return { status: 'success' };
        }, { requireRole: 'admin', detail: { tags: ['Update log'], summary: 'Remove an attached file (the Drive copy stays)' } })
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
