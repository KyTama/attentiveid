import { describe, expect, it } from 'bun:test';
import { Elysia } from 'elysia';
import type { FreeSessionPlan, FreeSessionRecord, FreeSessionSubmission, UserDto } from '@attentiveid/shared';
import { createTokenService } from '../security/token-service';
import type { FreeSessionRepository } from '../repositories/free-session.repository';
import { createFreeSessionRoutes } from './free-session.routes';
import type { FreeSessionSheetSync } from '../services/free-session-sheet-sync';
import type { MailMessage } from '../services/mailer';
import { readXlsx } from '../services/xlsx';

const testJwtSecret = 'test-secret-key-must-be-at-least-32-bytes-long-for-hmac-sha256-security';

const makeUser = (id: string, role: UserDto['role']): UserDto => ({
    id,
    email: `${id}@attentive.id`,
    name: id,
    role,
    status: 'active',
    psychologistId: null,
    lastLoginAt: null,
    createdAt: '2026-09-01T00:00:00Z',
    updatedAt: '2026-09-01T00:00:00Z'
});

const admin = makeUser('admin-1', 'admin');
const psychologist = makeUser('psych-1', 'psychologist');
const owner: UserDto = { ...makeUser('owner-1', 'superadmin'), email: 'nico.alex.ha@gmail.com' };
const otherSuperadmin = makeUser('super-2', 'superadmin');
const usersById = new Map([[admin.id, admin], [psychologist.id, psychologist], [owner.id, owner], [otherSuperadmin.id, otherSuperadmin]]);

const tokenService = createTokenService({
    secret: testJwtSecret,
    store: {
        saveRefreshToken: async () => {},
        findRefreshToken: async () => null,
        revokeRefreshToken: async () => {},
        revokeAllForUser: async () => {}
    }
});
const adminToken = tokenService.issueAccessToken(admin).accessToken;
const psychologistToken = tokenService.issueAccessToken(psychologist).accessToken;
const ownerToken = tokenService.issueAccessToken(owner).accessToken;
const otherSuperadminToken = tokenService.issueAccessToken(otherSuperadmin).accessToken;

const validBody = {
    eligible: 'baru',
    name: 'Nico Testerson',
    age: 24,
    gender: '',
    phone: '0812-3456-7890',
    email: 'nico@example.com',
    keluhan: 'cemas',
    keluhanDetail: '',
    agreed: true,
    website: ''
};

const createFixture = (options: { max?: number; seed?: FreeSessionRecord[]; sheetSync?: FreeSessionSheetSync; mail?: 'ok' | 'fail' | 'off' } = {}) => {
    const sent: MailMessage[] = [];
    const created: FreeSessionSubmission[] = [];
    const createdPlans: Array<FreeSessionPlan | null | undefined> = [];
    const createdAtMs: number[] = [];
    const deleted: string[] = [];
    const repository: FreeSessionRepository = {
        create: async (submission, plan) => {
            created.push(submission);
            createdPlans.push(plan);
            createdAtMs.push(clock);
            return { id: `id-${created.length}` };
        },
        findByPhone: async (phone) => {
            const key = phone.replace(/\D+/g, '').replace(/^62/, '0');
            const index = created.findIndex((c) => c.phone.replace(/\D+/g, '').replace(/^62/, '0') === key);
            return index < 0 ? null : { id: `id-${index + 1}`, createdAt: new Date(createdAtMs[index]).toISOString() };
        },
        listAll: async () => options.seed ?? [],
        listUnsynced: async () => [],
        markSynced: async () => {},
        markFailed: async () => {},
        sheetStatus: async () => ({ pending: 0, failed: 0 }),
        deleteById: async (id) => {
            deleted.push(id);
            return id !== MISSING_ID;
        }
    };
    let clock = 1_000_000;
    const app = new Elysia().use(
        createFreeSessionRoutes({
            tokenService,
            userRepository: { findById: async (id: string) => usersById.get(id) ?? null },
            freeSessionRepository: repository,
            sheetSync: options.sheetSync,
            mailer: { isConfigured: options.mail !== 'off', send: async (message) => { if (options.mail === 'fail') throw new Error('smtp down'); sent.push(message); } },
            alertEmail: 'staff@attentive.id',
            siteOrigin: 'https://attentiveid.com',
            rateLimit: { max: options.max ?? 5, windowMs: 60_000 },
            now: () => clock
        })
    );
    return { app, created, createdPlans, sent, deleted, advance: (ms: number) => { clock += ms; } };
};

const SOME_ID = '763f973a-dae7-4481-840a-f61501f81640';
const MISSING_ID = '00000000-0000-4000-8000-000000000000';

type TestApp = { handle: (request: Request) => Promise<Response> };

const post = (app: TestApp, body: unknown, headers: Record<string, string> = {}) =>
    app.handle(new Request('http://localhost/api/public/free-session', {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...headers },
        body: JSON.stringify(body)
    }));

describe('POST /api/public/free-session', () => {
    it('stores a valid submission with normalized values', async () => {
        const { app, created } = createFixture();
        const response = await post(app, validBody);
        expect(response.status).toBe(201);
        expect(await response.json()).toEqual({ status: 'success', data: { id: 'id-1' } });
        expect(created).toEqual([{
            name: 'Nico Testerson',
            age: 24,
            gender: null,
            phone: '081234567890',
            email: 'nico@example.com',
            keluhan: 'cemas',
            keluhanDetail: null
        }]);
    });

    it('returns field errors and stores nothing for invalid input', async () => {
        const { app, created } = createFixture();
        const response = await post(app, { ...validBody, eligible: 'lama', phone: '1', agreed: false });
        expect(response.status).toBe(400);
        const json: any = await response.json();
        expect(Object.keys(json.errors).sort()).toEqual(['agreed', 'eligible', 'phone']);
        expect(created).toHaveLength(0);
    });

    it('silently drops honeypot submissions', async () => {
        const { app, created } = createFixture();
        const response = await post(app, { ...validBody, website: 'http://spam.example' });
        expect(response.status).toBe(201);
        expect(created).toHaveLength(0);
    });

    it('rate limits per proxy-vouched client address', async () => {
        const { app, created, advance } = createFixture({ max: 2 });
        const headers = { 'x-forwarded-for': 'spoofed, 203.0.113.9' };
        expect((await post(app, { ...validBody, name: 'Person 1', phone: '081234560001' }, headers)).status).toBe(201);
        expect((await post(app, { ...validBody, name: 'Person 2', phone: '081234560002' }, headers)).status).toBe(201);
        expect((await post(app, { ...validBody, name: 'Person 3', phone: '081234560003' }, headers)).status).toBe(429);
        // a spoofed leading entry must not dodge the limit
        expect((await post(app, { ...validBody, name: 'Person 4', phone: '081234560004' }, { 'x-forwarded-for': 'other, 203.0.113.9' })).status).toBe(429);
        // a different real client is unaffected
        expect((await post(app, { ...validBody, name: 'Person 5', phone: '081234560005' }, { 'x-forwarded-for': '198.51.100.1' })).status).toBe(201);
        advance(61_000);
        expect((await post(app, { ...validBody, name: 'Person 6', phone: '081234560006' }, headers)).status).toBe(201);
        expect(created).toHaveLength(4);
    });

    it('stores a valid 3-step plan and sends English visitor e-mail without leaking private notes', async () => {
        const { app, created, createdPlans, sent } = createFixture();
        const response = await post(app, {
            ...validBody,
            email: 'nico@example.com',
            keluhanDetail: 'private detail note',
            plan: {
                intent: 'lanjut',
                goal: 'Tidur lebih nyenyak dan kurangi overthinking',
                sessions: 8,
                fee: 300_000,
                reason: 'Sesuai anggaran bulanan',
                committed: true,
                lang: 'en'
            }
        });
        expect(response.status).toBe(201);
        expect(created).toHaveLength(1);
        expect(createdPlans[0]).toEqual({
            intent: 'lanjut',
            goal: 'Tidur lebih nyenyak dan kurangi overthinking',
            plannedSessions: 8,
            feePerSession: 300_000,
            feeReason: 'Sesuai anggaran bulanan',
            committed: true,
            lang: 'en'
        });
        await settle();
        const staff = sent.find((mail) => mail.to === 'staff@attentive.id')!;
        expect(staff.subject).toBe('[Sesi Gratis] Pendaftar baru · Nico Testerson');
        expect(staff.text).toContain('Rencana: Akan melanjutkan');
        expect(staff.text).toContain('Tujuan: Tidur lebih nyenyak dan kurangi overthinking');
        expect(staff.text).toContain('Perkiraan sesi: 8 sesi');
        expect(staff.text).toContain('Usulan biaya/sesi: Rp300.000');
        expect(staff.text).toContain('Alasan biaya: Sesuai anggaran bulanan');
        expect(staff.text).toContain('Komitmen: Ya');
        expect(staff.text).toContain('Bahasa: EN');

        const visitor = sent.find((mail) => mail.to === 'nico@example.com')!;
        expect(visitor.subject).toBe('We received your Free Session registration');
        expect(visitor.text).toContain('WhatsApp');
        expect(visitor.text).not.toContain('private detail note');
        expect(visitor.text).not.toContain('Tidur lebih nyenyak');
        expect(visitor.text).not.toContain('anggaran bulanan');
    });

    it('stores a satu single-session submission with cleared plan fields and regular-session staff subject', async () => {
        const { app, createdPlans, sent } = createFixture();
        const response = await post(app, {
            ...validBody,
            email: 'nico@example.com',
            plan: {
                intent: 'satu',
                goal: 'Should be cleared',
                sessions: 8,
                fee: 200_000,
                reason: 'Should be cleared',
                committed: true,
                lang: 'id'
            }
        });
        expect(response.status).toBe(201);
        expect(createdPlans[0]).toEqual({
            intent: 'satu',
            goal: null,
            plannedSessions: null,
            feePerSession: null,
            feeReason: null,
            committed: false,
            lang: 'id'
        });
        await settle();
        const staff = sent.find((mail) => mail.to === 'staff@attentive.id')!;
        expect(staff.subject).toBe('[Sesi Gratis · 1 Sesi Reguler] Pendaftar baru · Nico Testerson');
        expect(staff.text).toContain('SESI GRATIS · 1 SESI REGULER');
        expect(staff.text).toContain('Rencana: Hanya satu sesi');
        expect(staff.text).toContain('Bahasa: ID');
        const visitor = sent.find((mail) => mail.to === 'nico@example.com')!;
        expect(visitor.subject).toBe('Permintaan info sesi reguler Anda sudah kami terima');
        expect(visitor.text).toContain('WhatsApp');
    });

    it('rejects an invalid plan payload with 400 and planErrors without storing anything', async () => {
        const { app, created, createdPlans } = createFixture();
        const response = await post(app, {
            ...validBody,
            plan: {
                intent: 'lanjut',
                goal: 'Bangun kebiasaan baru',
                sessions: 6,
                fee: 50_000,
                reason: '',
                committed: true,
                lang: 'id'
            }
        });
        expect(response.status).toBe(400);
        const json: any = await response.json();
        expect(json.errors).toEqual({});
        expect(json.planErrors.reason).toBeDefined();
        expect(created).toHaveLength(0);
        expect(createdPlans).toHaveLength(0);
    });
});

const record = (id: string, createdAt: string, name = 'Nico', phone = '0811'): FreeSessionRecord => ({
    id,
    createdAt,
    name,
    age: 24,
    gender: null,
    phone,
    email: null,
    keluhan: 'stres',
    keluhanDetail: null
});

describe('admin free session report', () => {
    const seed = [
        record('a', '2026-10-01T00:00:00.000Z'),
        record('b', '2026-10-02T00:00:00.000Z'),
        record('c', '2026-10-03T00:00:00.000Z', 'Sari', '0822')
    ];
    const get = (app: TestApp, path: string, token?: string) =>
        app.handle(new Request(`http://localhost${path}`, {
            headers: token ? { authorization: `Bearer ${token}` } : {}
        }));

    it('requires authentication', async () => {
        const { app } = createFixture({ seed });
        expect((await get(app, '/api/admin/free-session/submissions')).status).toBe(401);
        expect((await get(app, '/api/admin/free-session/export.csv')).status).toBe(401);
        expect((await get(app, '/api/admin/free-session/export.xlsx')).status).toBe(401);
    });

    it('rejects non-admin roles', async () => {
        const { app } = createFixture({ seed });
        expect((await get(app, '/api/admin/free-session/submissions', psychologistToken)).status).toBe(403);
        expect((await get(app, '/api/admin/free-session/export.csv', psychologistToken)).status).toBe(403);
        expect((await get(app, '/api/admin/free-session/export.xlsx', psychologistToken)).status).toBe(403);
    });

    it('lists deduplicated submissions with counts for admins', async () => {
        const { app } = createFixture({ seed });
        const response = await get(app, '/api/admin/free-session/submissions', adminToken);
        expect(response.status).toBe(200);
        const json: any = await response.json();
        expect(json.data.total).toBe(3);
        expect(json.data.unique).toBe(2);
        expect(json.data.duplicates).toBe(1);
        expect(json.data.records.map((r: FreeSessionRecord) => r.id)).toEqual(['c', 'b']);
    });

    it('downloads the CSV report for admins', async () => {
        const { app } = createFixture({ seed });
        const response = await get(app, '/api/admin/free-session/export.csv', adminToken);
        expect(response.status).toBe(200);
        expect(response.headers.get('content-type')).toContain('text/csv');
        expect(response.headers.get('content-disposition')).toMatch(/attachment; filename="sesi-gratis-report-.*\.csv"/);
        const text = await response.text();
        expect(text.startsWith('﻿"ID"')).toBe(true);
        expect(text).toContain('"Sari"');
    });

    it('downloads the Excel (.xlsx) report with 17 columns and neutralized formulas for admins', async () => {
        const xlsxSeed: FreeSessionRecord[] = [
            {
                ...record('x1', '2026-10-03T02:00:00.000Z', 'Sari', '0822'),
                planIntent: 'lanjut',
                planGoal: '=SUM(A1:A2)',
                planSessions: 8,
                planFee: 250_000,
                planFeeReason: '+cmd',
                planCommittedAt: '2026-10-03T02:00:00.000Z',
                formLang: 'en'
            }
        ];
        const { app } = createFixture({ seed: xlsxSeed });
        const response = await get(app, '/api/admin/free-session/export.xlsx', adminToken);
        expect(response.status).toBe(200);
        expect(response.headers.get('content-type')).toContain('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        expect(response.headers.get('content-disposition')).toMatch(/attachment; filename="sesi-gratis-report-.*\.xlsx"/);
        const buffer = Buffer.from(await response.arrayBuffer());
        const sheets = readXlsx(buffer);
        expect(sheets).toHaveLength(1);
        expect(sheets[0]!.name).toBe('Sesi Gratis');
        expect(sheets[0]!.rows[0]).toHaveLength(17);
        expect(sheets[0]!.rows[1]![2]).toBe('Sari');
        expect(sheets[0]!.rows[1]![10]).toBe('Akan melanjutkan');
        expect(sheets[0]!.rows[1]![11]).toBe("'=SUM(A1:A2)");
        expect(sheets[0]!.rows[1]![14]).toBe("'+cmd");
        expect(sheets[0]!.rows[1]![15]).toBe('Ya');
        expect(sheets[0]!.rows[1]![16]).toBe('EN');
    });
});

describe('Google Sheet sync', () => {
    const fakeSync = () => {
        const runs: string[] = [];
        const sync: FreeSessionSheetSync = {
            isConfigured: true,
            syncPending: async () => {
                runs.push('sync');
                return { configured: true, synced: 2, pending: 0, failed: 0, error: null };
            },
            status: async () => ({ configured: true, pending: 3, failed: 1, spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/abc/edit' })
        };
        return { sync, runs };
    };

    it('starts a sheet sync after a stored submission, and not for honeypot or invalid submissions', async () => {
        const { sync, runs } = fakeSync();
        const { app } = createFixture({ sheetSync: sync });
        expect((await post(app, validBody)).status).toBe(201);
        await new Promise((resolve) => setTimeout(resolve, 5));
        expect(runs).toHaveLength(1);
        await post(app, { ...validBody, website: 'http://spam' });
        await post(app, { ...validBody, name: '' });
        await new Promise((resolve) => setTimeout(resolve, 5));
        expect(runs).toHaveLength(1);
    });

    it('still saves the submission when the sheet sync fails', async () => {
        const failing: FreeSessionSheetSync = {
            isConfigured: true,
            syncPending: async () => {
                throw new Error('google down');
            },
            status: async () => ({ configured: true, pending: 1, failed: 1, spreadsheetUrl: null })
        };
        const { app, created } = createFixture({ sheetSync: failing });
        expect((await post(app, validBody)).status).toBe(201);
        expect(created).toHaveLength(1);
    });

    it('shows the sheet status and runs a manual sync for admins only', async () => {
        const { sync, runs } = fakeSync();
        const { app } = createFixture({ sheetSync: sync });
        const call = (path: string, method: string, token?: string) =>
            app.handle(new Request(`http://localhost${path}`, { method, headers: token ? { authorization: `Bearer ${token}` } : {} }));
        expect((await call('/api/admin/free-session/sheet-status', 'GET')).status).toBe(401);
        expect((await call('/api/admin/free-session/sheet-status', 'GET', psychologistToken)).status).toBe(403);
        const status = await (await call('/api/admin/free-session/sheet-status', 'GET', adminToken)).json();
        expect(status.data).toMatchObject({ configured: true, pending: 3, failed: 1 });
        const result = await (await call('/api/admin/free-session/sync-sheet', 'POST', adminToken)).json();
        expect(result.data).toMatchObject({ synced: 2 });
        expect(runs).toHaveLength(1);
    });

    it('reports not configured when there is no sync set up', async () => {
        const { app } = createFixture();
        const response = await app.handle(new Request('http://localhost/api/admin/free-session/sheet-status', { headers: { authorization: `Bearer ${adminToken}` } }));
        expect((await response.json()).data).toMatchObject({ configured: false });
    });
});

describe('double submit guard', () => {
    it('saves one row when the same person clicks twice concurrently', async () => {
        const { app, created } = createFixture();
        const [first, second] = await Promise.all([post(app, validBody), post(app, validBody)]);
        expect(first.status).toBe(201);
        expect(second.status).toBe(201);
        expect(created).toHaveLength(1);
    });

    it('allows sequential submissions with the same phone (+62 or 08), name, and email as separate rows', async () => {
        const { app, created } = createFixture();
        const first = await post(app, validBody);
        expect(first.status).toBe(201);
        const second = await post(app, validBody);
        expect(second.status).toBe(201);
        const third = await post(app, { ...validBody, phone: '+62 812 3456 7890' });
        expect(third.status).toBe(201);
        expect(created).toHaveLength(3);
        expect(await first.json()).toEqual({ status: 'success', data: { id: 'id-1' } });
        expect(await second.json()).toEqual({ status: 'success', data: { id: 'id-2' } });
        expect(await third.json()).toEqual({ status: 'success', data: { id: 'id-3' } });
    });

    it('still saves a different person', async () => {
        const { app, created } = createFixture();
        await post(app, validBody);
        expect((await post(app, { ...validBody, name: 'Someone Else', phone: '0899-1111-2222' })).status).toBe(201);
        expect(created).toHaveLength(2);
    });
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

describe('free session e-mails', () => {
    it('tells staff about a new sign-up, and the visitor too when they gave an e-mail', async () => {
        const { app, sent } = createFixture();
        expect((await post(app, { ...validBody, email: 'nico@example.com', keluhanDetail: 'sulit tidur' })).status).toBe(201);
        await settle();
        expect(sent.map((mail) => mail.to).sort()).toEqual(['nico@example.com', 'staff@attentive.id']);
        const staff = sent.find((mail) => mail.to === 'staff@attentive.id')!;
        expect(staff.subject).toContain('Nico Testerson');
        expect(staff.text).toContain('081234567890');
        expect(staff.text).toContain('/dashboard/free-session');
        const visitor = sent.find((mail) => mail.to === 'nico@example.com')!;
        expect(visitor.text).toContain('WhatsApp');
        expect(visitor.text).not.toContain('sulit tidur');
    });

    it('rejects a submission without an email address and sends no e-mails', async () => {
        const { app, created, sent } = createFixture();
        const response = await post(app, { ...validBody, email: '' });
        expect(response.status).toBe(400);
        const json: any = await response.json();
        expect(json.errors.email).toBeTruthy();
        await settle();
        expect(created).toHaveLength(0);
        expect(sent).toHaveLength(0);
    });

    it('sends one set of e-mails for a concurrent double click, and a new set for a subsequent submission', async () => {
        const { app, sent } = createFixture();
        await Promise.all([post(app, validBody), post(app, validBody)]);
        await settle();
        expect(sent.map((mail) => mail.to).sort()).toEqual(['nico@example.com', 'staff@attentive.id']);
        expect((await post(app, validBody)).status).toBe(201);
        await settle();
        expect(sent).toHaveLength(4);
    });

    it('still saves the sign-up when e-mail is off or failing', async () => {
        for (const mail of ['off', 'fail'] as const) {
            const { app, created, sent } = createFixture({ mail });
            expect((await post(app, { ...validBody, email: 'nico@example.com' })).status).toBe(201);
            await settle();
            expect(created).toHaveLength(1);
            expect(sent).toHaveLength(0);
        }
    });
});

describe('DELETE /api/admin/free-session/submissions/:id (owner only)', () => {
    const del = (app: TestApp, id: string, token?: string) =>
        app.handle(new Request(`http://localhost/api/admin/free-session/submissions/${id}`, {
            method: 'DELETE',
            headers: token ? { authorization: `Bearer ${token}` } : {}
        }));

    it('lets the owner superadmin delete a submission', async () => {
        const { app, deleted } = createFixture();
        const response = await del(app, SOME_ID, ownerToken);
        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({ status: 'success', data: { id: SOME_ID } });
        expect(deleted).toEqual([SOME_ID]);
    });

    it('refuses everyone else and deletes nothing', async () => {
        const { app, deleted } = createFixture();
        expect((await del(app, SOME_ID)).status).toBe(401);
        expect((await del(app, SOME_ID, psychologistToken)).status).toBe(403);
        expect((await del(app, SOME_ID, adminToken)).status).toBe(403);
        expect((await del(app, SOME_ID, otherSuperadminToken)).status).toBe(403);
        expect(deleted).toHaveLength(0);
    });

    it('returns 404 for a bad or unknown id', async () => {
        const { app, deleted } = createFixture();
        expect((await del(app, 'not-an-id', ownerToken)).status).toBe(404);
        expect((await del(app, MISSING_ID, ownerToken)).status).toBe(404);
        expect(deleted).toEqual([MISSING_ID]);
    });
});
