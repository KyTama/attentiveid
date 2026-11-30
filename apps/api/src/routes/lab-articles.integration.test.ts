import { afterAll, describe, expect, test } from 'bun:test';
import { drizzle } from 'drizzle-orm/postgres-js';
import { sql } from 'drizzle-orm';
import postgres from 'postgres';
import { parseApaCitation, normalizeDoi, upgradeLegacyMenu, DEFAULT_HEADER_FOOTER, type UserDto } from '@attentiveid/shared';
import * as schema from '../db/schema';
import { createLabRepository } from '../repositories/lab.repository';
import { createTokenService } from '../security/token-service';
import type { MailMessage } from '../services/mailer';
import { createArticleExtrasRoutes, lookUpDoi, type ArticleExtrasStore } from './article-extras.routes';
import { createLabRoutes } from './lab.routes';

const databaseUrl = process.env.DATABASE_URL;
const databaseName = databaseUrl ? new URL(databaseUrl).pathname.slice(1) : '';
const isDisposable = Boolean(databaseUrl && /^attentiveid_test_[a-z0-9_]+$/.test(databaseName));
const describeIntegration = isDisposable ? describe : describe.skip;
const client = isDisposable ? postgres(databaseUrl!, { max: 4 }) : (null as unknown as ReturnType<typeof postgres>);
const database = isDisposable ? drizzle(client, { schema }) : (null as unknown as ReturnType<typeof drizzle>);

const SECRET = 'lab_test_secret_that_is_long_enough_123456';
const tokenService = createTokenService({ jwtSecret: SECRET });
const admin = { id: 'admin', email: 'admin@example.test', name: 'A', role: 'admin', status: 'active', psychologistId: null } as UserDto;
const outbox: MailMessage[] = [];
const mailer = { isConfigured: true, send: async (message: MailMessage) => { outbox.push(message); } };
const users = { findById: async () => admin };

const send = async (app: { handle: (r: Request) => Promise<Response> }, method: string, path: string, body?: unknown, signedIn = false, ip = '10.0.0.1') => {
    const response = await app.handle(new Request(`http://localhost${path}`, {
        method,
        headers: { 'x-forwarded-for': ip, ...(signedIn ? { authorization: `Bearer ${tokenService.issueAccessToken(admin).accessToken}` } : {}), ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) })
    }));
    return { status: response.status, body: (await response.json().catch(() => null)) as any };
};

describe('citations, DOI and menu', () => {
    test('reads an APA 7 journal citation and a DOI in any form', () => {
        const found = parseApaCitation('Arifin, H. H., & Milla, M. N. (2020). Adaptasi skala kontrol diri ringkas. Jurnal Psikologi Sosial, 18(2), 179-195. https://doi.org/10.1234/jps.2020.18')!;
        expect(found.title).toBe('Adaptasi skala kontrol diri ringkas');
        expect(found.publication).toMatchObject({ authors: ['Arifin, H. H.', 'Milla, M. N.'], publicationDate: '2020', journal: 'Jurnal Psikologi Sosial', volume: '18', issue: '2', pages: '179-195', doi: '10.1234/jps.2020.18' });
        expect(parseApaCitation('just some words')).toBeNull();
        expect(normalizeDoi('doi: 10.1000/xyz.')).toBe('10.1000/xyz');
        expect(normalizeDoi('https://evil.example/10')).toBe('');
    });

    test('fills details from a Crossref answer', async () => {
        const answer = { message: { title: ['T'], author: [{ given: 'A', family: 'B' }], 'container-title': ['J'], published: { 'date-parts': [[2021, 3]] }, volume: '2', page: '1-9', 'is-referenced-by-count': 4 } };
        const found = await lookUpDoi('10.1000/x', (async () => new Response(JSON.stringify(answer))) as never);
        expect(found).toMatchObject({ title: 'T', publication: { authors: ['A B'], journal: 'J', publicationDate: '2021/3', citedBy: 4 } });
        expect(await lookUpDoi('10.1000/x', (async () => new Response('', { status: 404 })) as never)).toBeNull();
    });

    test('upgrades only the untouched old menu entries', () => {
        const old = structuredClone(DEFAULT_HEADER_FOOTER);
        old.header.items = old.header.items.map((item) => (item.id === 'psychologists' ? { id: 'psychologists', visible: true, label: { id: 'Praktisi kami', en: 'Our Practitioners' }, url: '/#psychologists', children: [] } : item));
        expect(upgradeLegacyMenu(old).header.items.find((item) => item.id === 'psychologists')!.children).toHaveLength(5);
        old.header.items.find((item) => item.id === 'psychologists')!.url = '/somewhere';
        expect(upgradeLegacyMenu(old).header.items.find((item) => item.id === 'psychologists')!.url).toBe('/somewhere');
    });

    test('a request goes to the scientist with the visitor as reply-to, and is limited', async () => {
        const app = createArticleExtrasRoutes({ tokenService, userRepository: users, store: {} as ArticleExtrasStore, mailer, requestEmail: 'scientist@example.test' });
        const body = { name: 'Rina', email: 'rina@example.test', kind: 'scale', message: 'Untuk skripsi saya.', slug: 'skala', title: 'Skala <b>' };
        expect((await send(app, 'POST', '/api/public/article-requests', { ...body, email: 'nope' })).status).toBe(400);
        expect((await send(app, 'POST', '/api/public/article-requests', { ...body, website: 'bot' })).status).toBe(200);
        expect(outbox).toHaveLength(0);
        for (let i = 0; i < 3; i += 1) expect((await send(app, 'POST', '/api/public/article-requests', body)).status).toBe(200);
        expect((await send(app, 'POST', '/api/public/article-requests', body)).status).toBe(429);
        expect(outbox[0]).toMatchObject({ to: 'scientist@example.test', replyTo: 'rina@example.test' });
        expect(outbox[0]!.html).toContain('Skala &lt;b&gt;');
        outbox.length = 0;
    });
});

describeIntegration('laboratory', () => {
    const app = createLabRoutes({ tokenService, userRepository: users, repository: createLabRepository(database as never), mailer, notifyEmail: 'admin@example.test', secret: SECRET });
    afterAll(async () => {
        await database.execute(sql`truncate lab_idea_votes, lab_ideas, lab_projects, lab_messages cascade`);
        await client.end();
    });

    test('ideas wait for approval, one vote per visitor, projects and messages', async () => {
        expect((await send(app, 'GET', '/api/admin/laboratory')).status).toBe(401);
        expect((await send(app, 'POST', '/api/public/laboratory/ideas', { text: 'pendek' })).status).toBe(400);
        expect((await send(app, 'POST', '/api/public/laboratory/ideas', { text: 'Riset burnout pekerja muda' })).status).toBe(200);
        expect((await send(app, 'GET', '/api/content/laboratory')).body.ideas).toHaveLength(0);
        const idea = (await send(app, 'GET', '/api/admin/laboratory', undefined, true)).body.ideas[0];
        expect((await send(app, 'POST', `/api/public/laboratory/ideas/${idea.id}/vote`)).status).toBe(404);
        await send(app, 'PUT', `/api/admin/laboratory/ideas/${idea.id}`, { status: 'approved' }, true);
        expect((await send(app, 'POST', `/api/public/laboratory/ideas/${idea.id}/vote`)).body).toMatchObject({ votes: 1, voted: true });
        expect((await send(app, 'POST', `/api/public/laboratory/ideas/${idea.id}/vote`, undefined, false, '10.0.0.2')).body.votes).toBe(2);
        expect((await send(app, 'GET', '/api/content/laboratory')).body.ideas[0]).toMatchObject({ votes: 2, voted: true });
        expect((await send(app, 'POST', `/api/public/laboratory/ideas/${idea.id}/vote`)).body).toMatchObject({ votes: 1, voted: false });

        expect((await send(app, 'POST', '/api/admin/laboratory/projects', { titleId: 'Proyek rahasia', visible: false }, true)).status).toBe(200);
        expect((await send(app, 'POST', '/api/admin/laboratory/projects', { titleId: 'Proyek A' }, true)).status).toBe(200);
        expect((await send(app, 'GET', '/api/content/laboratory')).body.projects.map((p: any) => p.titleId)).toEqual(['Proyek A']);
        expect((await send(app, 'POST', '/api/public/laboratory/messages', { kind: 'support', name: 'Budi', email: 'budi@example.test', message: 'Ingin mendukung riset ini.' })).status).toBe(200);
        expect((await send(app, 'GET', '/api/admin/laboratory', undefined, true)).body.messages).toHaveLength(1);
        expect(outbox.at(-1)).toMatchObject({ to: 'admin@example.test', replyTo: 'budi@example.test' });
    });
});
