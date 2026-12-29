import { describe, expect, it } from 'bun:test';
import { Elysia } from 'elysia';
import type { UpdateLogEdit, UpdateLogFile, UserDto } from '@attentiveid/shared';
import { createTokenService } from '../security/token-service';
import { feedbackHandlers } from '../security/feedback-handlers';
import type { UpdateLogFilesRepository, StoredUpdateFile } from '../repositories/update-log-files.repository';
import type { DriveRequests } from '../services/drive-reports';
import { createUpdateLogRoutes } from './update-log.routes';

const tokenService = createTokenService({ jwtSecret: 'update_log_files_test_secret_long_enough_1' });
const user = (id: string, email: string) => ({ id, email, name: id, role: 'admin', status: 'active', psychologistId: null }) as UserDto;
const editor = user('editor', feedbackHandlers()[0]!);
const other = user('other', 'someone@example.test');

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const PDF = new TextEncoder().encode('%PDF-1.4 test');

const memoryFiles = () => {
    const rows: Array<StoredUpdateFile & { folderId: string | null; copied: boolean }> = [];
    let n = 0;
    const repository: UpdateLogFilesRepository = {
        listFor: async (ids) => {
            const grouped = new Map<string, UpdateLogFile[]>();
            for (const row of rows.filter((r) => ids.includes(r.entryId))) {
                grouped.set(row.entryId, [...(grouped.get(row.entryId) ?? []), { id: row.id, name: row.name, mimeType: row.mimeType, size: row.data.length, inDrive: row.copied }]);
            }
            return grouped;
        },
        namesOf: async (entryId) => rows.filter((r) => r.entryId === entryId).map((r) => r.name),
        add: async (entryId, uploads) => uploads.map((upload) => {
            const id = `00000000-0000-4000-8000-0000000000${String(n++).padStart(2, '0')}`;
            rows.push({ ...upload, id, entryId, folderId: null, copied: false });
            return id;
        }),
        get: async (id) => rows.find((r) => r.id === id) ?? null,
        pending: async (entryId) => ({ files: rows.filter((r) => r.entryId === entryId && !r.copied), folderId: rows.find((r) => r.entryId === entryId && r.folderId)?.folderId ?? null }),
        markCopied: async (entryId, folderId, ids) => { for (const row of rows) if (row.entryId === entryId && ids.includes(row.id)) { row.folderId = folderId; row.copied = true; } },
        markCopyFailed: async () => undefined,
        remove: async (id) => { const i = rows.findIndex((r) => r.id === id); if (i >= 0) rows.splice(i, 1); return i >= 0; }
    };
    return { repository, rows };
};

const make = (drive?: DriveRequests) => {
    const edits: UpdateLogEdit[] = [];
    const files = memoryFiles();
    const app = new Elysia().use(createUpdateLogRoutes({
        tokenService,
        userRepository: { findById: async (id: string) => [editor, other].find((u) => u.id === id) ?? null },
        releases: [{ id: 'abc1234', at: '2026-11-25T00:00:00Z', author: 'A', title: 'Release', detail: '' }],
        repository: {
            list: async () => edits.map((e) => ({ ...e })),
            save: async ({ id, ...edit }) => {
                const index = edits.findIndex((e) => e.id === id);
                if (index >= 0) { edits[index] = { ...edit, id: id! }; return id!; }
                const made = `10000000-0000-4000-8000-00000000000${edits.length}`;
                edits.push({ ...edit, id: made });
                return made;
            },
            delete: async () => undefined
        },
        files: files.repository,
        driveRequests: drive
    }));
    const call = async (method: string, path: string, who?: UserDto, body?: BodyInit, json = false) => {
        const response = await app.handle(new Request(`http://localhost/api/admin/update-log${path}`, {
            method,
            headers: { ...(who ? { authorization: `Bearer ${tokenService.issueAccessToken(who).accessToken}` } : {}), ...(json ? { 'content-type': 'application/json' } : {}) },
            ...(body ? { body } : {})
        }));
        return response;
    };
    const form = (...items: Array<[string, Uint8Array, string]>) => {
        const data = new FormData();
        for (const [name, bytes, type] of items) data.append('files', new File([bytes as BlobPart], name, { type }));
        return data;
    };
    return { call, form, files, edits };
};

describe('files attached to the update history', () => {
    it('lets only the named people attach and remove, and shows them to any admin', async () => {
        const { call, form } = make();
        expect((await call('POST', '/abc1234/files', other, form(['a.png', PNG, 'image/png']))).status).toBe(403);
        const added = await call('POST', '/abc1234/files', editor, form(['shot.png', PNG, 'image/png']));
        expect(added.status).toBe(201);
        const [file] = ((await added.json()) as any).data as UpdateLogFile[];
        expect(file).toMatchObject({ name: 'shot.png', mimeType: 'image/png', inDrive: false });

        const list = (await (await call('GET', '', other)).json()) as any;
        expect(list.data[0].files).toHaveLength(1);
        expect((await call('DELETE', `/files/${file.id}`, other)).status).toBe(403);
        expect((await call('DELETE', `/files/${file.id}`, editor)).status).toBe(200);
        expect(((await (await call('GET', '', editor)).json()) as any).data[0].files).toBeUndefined();
    });

    it('attaches to an entry typed by hand, using the id the create call returned', async () => {
        const { call, form } = make();
        const created = (await (await call('POST', '', editor, JSON.stringify({ title: 'Typed entry' }), true)).json()) as any;
        expect(created.id).toBeTruthy();
        expect((await call('POST', `/${created.id}/files`, editor, form(['n.pdf', PDF, 'application/pdf']))).status).toBe(201);
        const list = (await (await call('GET', '', editor)).json()) as any;
        expect(list.data.find((e: any) => e.id === created.id).files[0].name).toBe('n.pdf');
    });

    it('refuses wrong types, content that does not match, empty picks, unknown entries and too many files', async () => {
        const { call, form } = make();
        expect((await call('POST', '/abc1234/files', editor, form(['run.exe', PNG, 'application/octet-stream']))).status).toBe(400);
        expect((await call('POST', '/abc1234/files', editor, form(['fake.png', PDF, 'image/png']))).status).toBe(400);
        expect((await call('POST', '/abc1234/files', editor, new FormData())).status).toBe(400);
        expect((await call('POST', '/nothere/files', editor, form(['a.png', PNG, 'image/png']))).status).toBe(404);
        for (let i = 0; i < 4; i += 1) expect((await call('POST', '/abc1234/files', editor, form([`a${i}.png`, PNG, 'image/png'], [`b${i}.png`, PNG, 'image/png']))).status).toBe(201);
        // nine files are in: one more fits, two more do not
        expect((await call('POST', '/abc1234/files', editor, form(['one-more.png', PNG, 'image/png']))).status).toBe(201);
        expect((await call('POST', '/abc1234/files', editor, form(['x.png', PNG, 'image/png'], ['y.png', PNG, 'image/png']))).status).toBe(400);
    });

    it('serves images inline and other files as downloads, never as something that can run', async () => {
        const { call, form } = make();
        await call('POST', '/abc1234/files', editor, form(['pic.png', PNG, 'image/png'], ['doc.pdf', PDF, 'application/pdf']));
        const list = (await (await call('GET', '', editor)).json()) as any;
        const [pic, doc] = list.data[0].files as UpdateLogFile[];
        const image = await call('GET', `/files/${pic.id}`, other);
        expect(image.status).toBe(200);
        expect(image.headers.get('content-type')).toBe('image/png');
        expect(image.headers.get('content-disposition')).toContain('inline');
        expect(image.headers.get('x-content-type-options')).toBe('nosniff');
        expect(image.headers.get('content-security-policy')).toContain('sandbox');
        const pdf = await call('GET', `/files/${doc.id}`, other);
        expect(pdf.headers.get('content-disposition')).toContain('attachment');
        expect((await call('GET', `/files/${pic.id}`)).status).toBe(401);
        expect((await call('GET', '/files/not-a-uuid', other)).status).toBe(404);
    });

    it('copies the files to Drive under Update History, and keeps them here when Drive fails', async () => {
        const saved: any[] = [];
        let failing = true;
        const drive = {
            saveRequest: async (input: any) => {
                if (failing) throw new Error('drive down');
                saved.push(input);
                return { folderId: 'folder-1' };
            }
        } as unknown as DriveRequests;
        const { call, form } = make(drive);
        expect((await call('POST', '/abc1234/files', editor, form(['one.png', PNG, 'image/png']))).status).toBe(201);
        expect(((await (await call('GET', '', editor)).json()) as any).data[0].files[0].inDrive).toBe(false);

        failing = false;
        expect((await call('POST', '/abc1234/files', editor, form(['two.png', PNG, 'image/png']))).status).toBe(201);
        expect(saved).toHaveLength(1);
        expect(saved[0]).toMatchObject({ section: 'Update History' });
        // the earlier file that never reached Drive goes along with the next upload
        expect(saved[0].files.map((f: any) => f.name).sort()).toEqual(['one.png', 'two.png']);
        expect(((await (await call('GET', '', editor)).json()) as any).data[0].files.every((f: UpdateLogFile) => f.inDrive)).toBe(true);
    });
});
