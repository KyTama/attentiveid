import { describe, expect, it } from 'bun:test';
import { Elysia } from 'elysia';
import type { UpdateLogEdit, UserDto } from '@attentiveid/shared';
import { createTokenService } from '../security/token-service';
import { feedbackHandlers } from '../security/feedback-handlers';
import { createUpdateLogRoutes } from './update-log.routes';

const tokenService = createTokenService({ jwtSecret: 'update_log_test_secret_long_enough_123456' });
const user = (id: string, email: string) => ({ id, email, name: id, role: 'admin', status: 'active', psychologistId: null }) as UserDto;
const editor = user('editor', feedbackHandlers()[0]!);
const other = user('other', 'someone@example.test');

const make = () => {
    const rows: UpdateLogEdit[] = [];
    let next = 0;
    const app = new Elysia().use(createUpdateLogRoutes({
        tokenService,
        userRepository: { findById: async (id: string) => [editor, other].find((u) => u.id === id) ?? null },
        releases: [{ id: 'abc1234', at: '2026-11-25T00:00:00Z', author: 'A', title: 'Release', detail: 'Own text' }],
        repository: {
            list: async () => rows.map((row) => ({ ...row })),
            save: async ({ id, ...edit }) => {
                const index = rows.findIndex((row) => row.id === id);
                if (index >= 0) rows[index] = { ...edit, id: id! };
                else rows.push({ ...edit, id: `00000000-0000-4000-8000-00000000000${next++}` });
            },
            delete: async (id) => { rows.splice(rows.findIndex((row) => row.id === id), 1); }
        }
    }));
    const call = async (method: string, path: string, who?: UserDto, body?: unknown) => {
        const response = await app.handle(new Request(`http://localhost/api/admin/update-log${path}`, {
            method,
            headers: { ...(who ? { authorization: `Bearer ${tokenService.issueAccessToken(who).accessToken}` } : {}), ...(body ? { 'content-type': 'application/json' } : {}) },
            ...(body ? { body: JSON.stringify(body) } : {})
        }));
        return { status: response.status, body: (await response.json()) as any };
    };
    return { call, rows };
};

describe('update history', () => {
    it('is read by any admin and changed only by the named people', async () => {
        const { call, rows } = make();
        expect((await call('GET', '')).status).toBe(401);
        expect((await call('GET', '', other)).body).toMatchObject({ canEdit: false, data: [{ title: 'Release' }] });
        for (const [method, path] of [['POST', ''], ['PUT', '/abc1234'], ['DELETE', '/abc1234'], ['POST', '/abc1234/restore']] as const) {
            expect((await call(method, path, other, { title: 'No no' })).status).toBe(403);
        }
        expect(rows).toHaveLength(0);
        expect((await call('GET', '', editor)).body.canEdit).toBe(true);
    });

    it('adds, changes, removes and restores entries of both kinds', async () => {
        const { call, rows } = make();
        expect((await call('POST', '', editor, { title: 'x' })).status).toBe(400);
        expect((await call('PUT', '/nothere', editor, { title: 'Valid title' })).status).toBe(404);
        await call('POST', '', editor, { title: 'Typed by hand', detail: 'D', at: '2026-11-26T08:00:00Z' });
        const manual = (await call('GET', '', editor)).body.data[0];
        expect(manual).toMatchObject({ title: 'Typed by hand', source: 'manual', author: 'editor' });

        await call('PUT', '/abc1234', editor, { title: 'Clearer title', detail: 'Clearer text' });
        expect((await call('GET', '', editor)).body.data[1]).toMatchObject({ title: 'Clearer title', editedBy: 'editor', at: '2026-11-25T00:00:00Z' });

        await call('DELETE', `/${manual.id}`, editor);
        await call('DELETE', '/abc1234', editor);
        const emptied = (await call('GET', '', editor)).body;
        expect(emptied.data).toHaveLength(0);
        expect(emptied.removed).toHaveLength(2);
        expect((await call('GET', '', other)).body.removed).toHaveLength(0);

        await call('POST', `/${manual.id}/restore`, editor);
        await call('POST', '/abc1234/restore', editor);
        expect((await call('GET', '', editor)).body.data.map((entry: any) => entry.title)).toEqual(['Typed by hand', 'Clearer title']);
        expect(rows).toHaveLength(2);
    });
});
