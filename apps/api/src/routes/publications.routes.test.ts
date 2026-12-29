import { describe, expect, test } from 'bun:test';
import { DEFAULT_PUBLICATION_SETTINGS, type AdminArticle, type AdminResearcher, type ArticleFields, type UserDto } from '@attentiveid/shared';
import type { PublicationsRepository } from '../repositories/publications.repository';
import { createPublicationSync } from '../services/publication-sync';
import { toWork, type ResearchRegistry } from '../services/research-registry';
import { createTokenService } from '../security/token-service';
import { createPublicationsRoutes } from './publications.routes';

const tokenService = createTokenService({ jwtSecret: 'publications_test_secret_long_enough_123456' });
const admin = { id: 'admin', email: 'admin@example.test', name: 'A', role: 'admin', status: 'active', psychologistId: null } as UserDto;

const memory = () => {
    const researchers: AdminResearcher[] = [];
    const articles: AdminArticle[] = [];
    let settings = structuredClone(DEFAULT_PUBLICATION_SETTINGS);
    let last: string | null = null;
    let next = 0;
    const copy = <T>(value: T) => structuredClone(value);
    const put = <T extends { id: string }>(list: T[], record: T) => list.splice(list.findIndex((item) => item.id === record.id), 1, copy(record));
    const repository: PublicationsRepository = {
        researchers: async () => copy(researchers),
        articles: async () => copy(articles),
        addResearcher: async (record) => { const row = { ...record, id: `r${next += 1}` }; researchers.push(copy(row)); return row; },
        saveResearcher: async (record) => { put(researchers, record); },
        addArticle: async (record) => { const row = { ...record, id: `a${next += 1}` }; articles.push(copy(row)); return row; },
        saveArticle: async (record) => { put(articles, record); },
        settings: async () => copy(settings),
        saveSettings: async (value) => { settings = copy(value); },
        lastAutoSync: async () => last,
        markAutoSync: async (at) => { last = at; }
    };
    return repository;
};

const work: ArticleFields = { title: 'Skala kontrol diri', authors: 'HH Arifin', year: 2020, venue: 'Jurnal', abstract: '', doi: '10.1000/a', citations: 5, scholarUrl: '' };
let citations = 5;
const found = { openalexId: 'A1000', name: 'Haykal Arifin', affiliation: 'UI', interests: 'Social', works: 1, citations: 10, hIndex: 2, i10: 1 };
const registry: ResearchRegistry = {
    findAuthors: async () => [found],
    author: async (id) => (id === 'A1000' ? found : null),
    works: async () => [{ openalexId: 'W1', fields: { ...work, citations } }],
    abstractFor: async () => 'Abstrak dari Crossref',
    doiExists: async (doi) => !doi.endsWith('gone')
};

const build = () => {
    const repository = memory();
    const sync = createPublicationSync(repository, registry);
    const app = createPublicationsRoutes({ tokenService, userRepository: { findById: async () => admin }, repository, registry, sync });
    const send = async (method: string, path: string, body?: unknown, signedIn = true) => {
        const response = await app.handle(new Request(`http://localhost${path}`, {
            method,
            headers: { ...(signedIn ? { authorization: `Bearer ${tokenService.issueAccessToken(admin).accessToken}` } : {}), ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
            ...(body === undefined ? {} : { body: JSON.stringify(body) })
        }));
        return { status: response.status, body: (await response.json()) as any };
    };
    return { repository, sync, send };
};

describe('publications', () => {
    test('a new researcher is synced, and new works wait for approval', async () => {
        const { send } = build();
        expect((await send('GET', '/api/admin/publications', undefined, false)).status).toBe(401);
        const added = await send('POST', '/api/admin/publications/researchers', { openalexId: 'A1000', scholarUrl: 'https://scholar.google.com/citations?user=x' });
        expect(added.status).toBe(201);
        expect(added.body.articles[0]).toMatchObject({ pending: true, synced: { abstract: 'Abstrak dari Crossref' } });
        expect((await send('GET', '/api/content/publications')).body.items).toEqual([]);
        await send('PUT', `/api/admin/publications/articles/${added.body.articles[0].id}`, { pending: false });
        const list = (await send('GET', '/api/content/publications')).body;
        expect(list.items[0]).toMatchObject({ slug: 'skala-kontrol-diri', title: 'Skala kontrol diri' });
        expect((await send('POST', '/api/admin/publications/researchers', { openalexId: 'A1000' })).status).toBe(409);
    });

    test('a sync never overwrites a dashboard edit, and the switch brings synced data back', async () => {
        const { send } = build();
        const added = await send('POST', '/api/admin/publications/researchers', { openalexId: 'A1000' });
        const id = added.body.articles[0].id;
        await send('PUT', `/api/admin/publications/articles/${id}`, { pending: false, source: 'edit', fields: { title: 'Judul dari admin' } });
        citations = 9;
        expect((await send('POST', '/api/admin/publications/sync', { target: 'all' })).body.result).toMatchObject({ added: 0, updated: 1, failed: 0 });
        const page = () => send('GET', '/api/content/publications/skala-kontrol-diri');
        expect((await page()).body.article).toMatchObject({ title: 'Judul dari admin', citations: 9 });
        await send('PUT', `/api/admin/publications/articles/${id}`, { source: 'sync' });
        expect((await page()).body.article.title).toBe('Skala kontrol diri');
        citations = 5;
    });

    test('a DOI that doi.org does not know is not linked, and bad input is refused', async () => {
        const { send } = build();
        const made = await send('POST', '/api/admin/publications/articles', { fields: { title: 'Manual', doi: '10.1000/gone' } });
        expect(made.status).toBe(201);
        const article = (await send('GET', '/api/content/publications/manual')).body.article;
        expect(article.doiUrl).toBeNull();
        expect(article.scholarUrl).toContain('scholar.google.com/scholar?q=Manual');
        const id = made.body.articles[0].id;
        expect((await send('PUT', `/api/admin/publications/articles/${id}`, { source: 'edit', fields: { doi: 'nope' } })).status).toBe(400);
        expect((await send('PUT', `/api/admin/publications/articles/${id}`, { source: 'edit', fields: { scholarUrl: 'javascript:alert(1)' } })).status).toBe(400);
        await send('PUT', `/api/admin/publications/articles/${id}`, { archived: true });
        expect((await send('GET', '/api/content/publications/manual')).status).toBe(404);
    });

    test('the automatic sync respects the chosen interval', async () => {
        const { sync, send } = build();
        expect(await sync.runDue()).toBe(true);
        expect(await sync.runDue()).toBe(false);
        await send('PUT', '/api/admin/publications/settings', { autoSync: 'off' });
        expect(await sync.runDue()).toBe(false);
    });

    test('reads an OpenAlex work', () => {
        expect(toWork({ id: 'https://openalex.org/W9', display_name: 'T <i>x</i>', publication_year: 2024, doi: 'https://doi.org/10.1000/Z', abstract_inverted_index: { world: [1], Hello: [0] }, authorships: [{ author: { display_name: 'A B' } }], biblio: { volume: '2', issue: '1', first_page: '3', last_page: '9' }, primary_location: { source: { display_name: 'J' } } }).fields)
            .toMatchObject({ title: 'T x', authors: 'A B', venue: 'J 2 (1), 3-9', abstract: 'Hello world' });
    });
});
