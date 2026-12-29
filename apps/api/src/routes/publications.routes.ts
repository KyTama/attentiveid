/** Research publications: what /laboratory shows, and the portal screens that manage it. */
import { Elysia, t } from 'elysia';
import {
    AUTO_SYNC_CHOICES, DEFAULT_PUBLICATION_TEXT, applyDashboardEdit, effectiveFields, normalizeDoi, relatedScore, scholarSearchUrl,
    type AdminArticle, type AdminResearcher, type ArticleFields, type AutoSync, type PublicResearcher, type PublicationCard,
    type PublicationSettings, type PublicationSource, type ResearcherFields
} from '@attentiveid/shared';
import { createRoleGuardPlugin } from '../security/role-guard';
import type { PublicationsRepository } from '../repositories/publications.repository';
import { freeSlug, type PublicationSync } from '../services/publication-sync';
import type { ResearchRegistry } from '../services/research-registry';
import { extractImageDimensions } from '../services/image-metadata';
import { buildVersionedMediaFilename, saveMediaFile } from '../services/media-storage';
import type { AuthTokenService, AuthUserRepository } from './auth';

export interface PublicationsRoutesDependencies {
    tokenService: Pick<AuthTokenService, 'verifyAccessToken'>;
    userRepository: Pick<AuthUserRepository, 'findById'>;
    repository: PublicationsRepository;
    registry: ResearchRegistry;
    sync: PublicationSync;
    saveImage?: (filename: string, buffer: Buffer) => Promise<string>;
}

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

const fail = (set: any, status: number, message: string) => {
    set.status = status;
    return { status: 'error', message };
};

const text = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : undefined);
const count = (value: unknown, max = 10_000_000) => (value === undefined || value === '' ? undefined : Math.min(max, Math.max(0, Math.trunc(Number(value)) || 0)));
const defined = <F extends object>(input: F) => Object.fromEntries(Object.entries(input).filter(([, value]) => value !== undefined)) as Partial<F>;
/** Links typed in the portal end up as hrefs on the public page: only https. */
const link = (value: unknown) => {
    const raw = text(value, 500);
    return raw === undefined || raw === '' || /^https:\/\/[^\s"'<>]+$/i.test(raw) ? raw : null;
};
const imagePath = (value: unknown) => (typeof value === 'string' && /^\/(images|media)\/[A-Za-z0-9_./-]+$/.test(value) && !value.includes('..') ? value : undefined);

const researcherInput = (body: any): Partial<ResearcherFields> | string => {
    const scholarUrl = link(body?.scholarUrl);
    if (scholarUrl === null) return 'Tautan Google Scholar harus diawali https://';
    const name = text(body?.name, 160);
    if (name === '') return 'Nama wajib diisi.';
    const contactEmail = text(body?.contactEmail, 200);
    if (contactEmail && !/^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(contactEmail)) return 'E-mail tidak valid.';
    return defined({ name, affiliation: text(body?.affiliation, 300), interests: text(body?.interests, 300), citations: count(body?.citations), hIndex: count(body?.hIndex), i10: count(body?.i10), contactEmail, scholarUrl });
};

const articleInput = (body: any): Partial<ArticleFields> | string => {
    const scholarUrl = link(body?.scholarUrl);
    if (scholarUrl === null) return 'Tautan Google Scholar harus diawali https://';
    const title = text(body?.title, 600);
    if (title === '') return 'Judul wajib diisi.';
    const rawDoi = text(body?.doi, 300);
    const doi = rawDoi ? normalizeDoi(rawDoi) : rawDoi;
    if (rawDoi && !doi) return 'DOI tidak sesuai format 10.xxxx/...';
    return defined({ title, authors: text(body?.authors, 2000), year: count(body?.year, 2200), venue: text(body?.venue, 600), abstract: text(body?.abstract, 12000), doi, citations: count(body?.citations), scholarUrl });
};

const publicResearcher = (record: AdminResearcher): PublicResearcher => ({ ...effectiveFields(record), id: record.id, photoUrl: record.photoUrl });
const shown = (article: AdminArticle) => !article.archived && !article.pending;

export const createPublicationsRoutes = (dependencies: PublicationsRoutesDependencies) => {
    const roleGuard = createRoleGuardPlugin({ tokenService: dependencies.tokenService, userRepository: dependencies.userRepository });
    const { repository, registry, sync } = dependencies;
    const saveImage = dependencies.saveImage ?? (async (filename: string, buffer: Buffer) => (await saveMediaFile({ subDir: 'research', filename, buffer })).publicUrl);

    /** Only what may be public: active researchers, and articles that belong to at least one of them. */
    const published = async () => {
        const [researchers, articles] = await Promise.all([repository.researchers(), repository.articles()]);
        const active = researchers.filter((r) => !r.archived);
        const ids = new Set(active.map((r) => r.id));
        const visible = articles.filter((a) => shown(a) && (a.researcherIds.length === 0 || a.researcherIds.some((id) => ids.has(id))));
        return { researchers: active.map(publicResearcher), articles: visible };
    };

    const card = (article: AdminArticle): PublicationCard => {
        const { title, authors, year } = effectiveFields(article);
        return { slug: article.slug, title, authors, year, researcherIds: article.researcherIds };
    };
    const newest = (a: AdminArticle, b: AdminArticle) => effectiveFields(b).year - effectiveFields(a).year || effectiveFields(b).citations - effectiveFields(a).citations;

    const dashboard = async () => {
        const [researchers, articles, settings] = await Promise.all([repository.researchers(), repository.articles(), repository.settings()]);
        return { status: 'success', researchers, articles, settings };
    };

    return new Elysia({ name: 'publications-routes' })
        .use(roleGuard)
        // ---- Public -----------------------------------------------------------
        .get('/api/content/publications', async ({ set }: any) => {
            set.headers['cache-control'] = 'public, max-age=60';
            const [{ researchers, articles }, settings] = await Promise.all([published(), repository.settings()]);
            return { status: 'success', text: settings.text, hero: settings.hero, researchers, items: articles.sort(newest).map(card) };
        }, { detail: { tags: ['Publications'], summary: 'Publications on /laboratory' } })
        .get('/api/content/publications/:slug', async ({ params: { slug }, set }: any) => {
            const [{ researchers, articles }, settings] = await Promise.all([published(), repository.settings()]);
            const article = articles.find((item) => item.slug === slug);
            if (!article) return fail(set, 404, 'Publikasi tidak ditemukan.');
            const fields = effectiveFields(article);
            const own = researchers.map((r) => r.name);
            const from = { title: fields.title, authors: fields.authors, researcherIds: article.researcherIds };
            const picked = article.related.map((id) => articles.find((item) => item.id === id && item.id !== article.id)).filter(Boolean) as AdminArticle[];
            const score = new Map(articles.map((item) => [item.id, relatedScore(from, { ...effectiveFields(item), researcherIds: item.researcherIds }, own)]));
            const related = picked.length ? picked : articles.filter((item) => item.id !== article.id).sort((a, b) => score.get(b.id)! - score.get(a.id)! || newest(a, b));
            set.headers['cache-control'] = 'public, max-age=60';
            return {
                status: 'success',
                text: settings.text,
                article: {
                    ...fields,
                    slug: article.slug,
                    researcherIds: article.researcherIds,
                    scholarUrl: fields.scholarUrl || scholarSearchUrl(fields.title),
                    // A DOI that doi.org does not know would be a dead link: the page offers Scholar instead.
                    doiUrl: fields.doi && article.doiOk ? `https://doi.org/${fields.doi}` : null
                },
                researchers: researchers.filter((r) => article.researcherIds.includes(r.id)),
                related: related.slice(0, 4).map(card)
            };
        }, { detail: { tags: ['Publications'], summary: 'One publication' } })
        // ---- Portal -----------------------------------------------------------
        .get('/api/admin/publications', dashboard, { requireRole: 'admin' })
        .post('/api/admin/publications/candidates', async ({ body, set }: any) => {
            const query = text(body?.query, 200);
            if (!query || query.length < 3) return fail(set, 400, 'Tulis nama atau ORCID.');
            try {
                return { status: 'success', candidates: await registry.findAuthors(query) };
            } catch {
                return fail(set, 502, 'Registry tidak menjawab. Coba lagi.');
            }
        }, { requireRole: 'admin', body: t.Any() })
        .post('/api/admin/publications/researchers', async ({ body, set }: any) => {
            const openalexId = text(body?.openalexId, 40) ?? '';
            const scholarUrl = link(body?.scholarUrl);
            if (scholarUrl === null) return fail(set, 400, 'Tautan Google Scholar harus diawali https://');
            if ((await repository.researchers()).some((r) => r.openalexId === openalexId)) return fail(set, 409, 'Peneliti ini sudah ada.');
            const found = await registry.author(openalexId).catch(() => null);
            if (!found) return fail(set, 404, 'Peneliti tidak ditemukan di registry.');
            const { name, affiliation, interests, citations, hIndex, i10 } = found;
            const record = await repository.addResearcher({ openalexId, photoUrl: '', synced: { name, affiliation, interests, citations, hIndex, i10, contactEmail: 'contact@attentiveid.com', scholarUrl: scholarUrl ?? '' }, edits: {}, source: 'sync', archived: false, syncedAt: null, syncError: '' });
            await sync.run(record.id);
            set.status = 201;
            return dashboard();
        }, { requireRole: 'admin', body: t.Any() })
        .put('/api/admin/publications/researchers/:id', async ({ params: { id }, body, set }: any) => {
            const record = (await repository.researchers()).find((r) => r.id === id);
            if (!record) return fail(set, 404, 'Peneliti tidak ditemukan.');
            const input = researcherInput(body?.fields);
            if (typeof input === 'string') return fail(set, 400, input);
            const source: PublicationSource = body?.source === 'edit' ? 'edit' : body?.source === 'sync' ? 'sync' : record.source;
            await repository.saveResearcher({
                ...record,
                ...applyDashboardEdit<ResearcherFields>(record, source, input),
                archived: typeof body?.archived === 'boolean' ? body.archived : record.archived,
                photoUrl: imagePath(body?.photoUrl) ?? record.photoUrl
            });
            return dashboard();
        }, { requireRole: 'admin', body: t.Any() })
        .post('/api/admin/publications/articles', async ({ body, set }: any) => {
            const input = articleInput(body?.fields);
            if (typeof input === 'string') return fail(set, 400, input);
            if (!input.title) return fail(set, 400, 'Judul wajib diisi.');
            const researcherIds = new Set((await repository.researchers()).map((r) => r.id));
            const slugs = new Set((await repository.articles()).map((a) => a.slug));
            const synced: ArticleFields = { title: '', authors: '', year: 0, venue: '', abstract: '', doi: '', citations: 0, scholarUrl: '', ...input };
            const { id: _, ...record } = await sync.complete({ id: '', slug: freeSlug(synced.title, slugs), openalexId: '', synced, edits: {}, source: 'sync', researcherIds: (Array.isArray(body?.researcherIds) ? body.researcherIds : []).filter((r: string) => researcherIds.has(r)), related: [], archived: false, pending: false, doiOk: true, syncedAt: null });
            await repository.addArticle(record);
            set.status = 201;
            return dashboard();
        }, { requireRole: 'admin', body: t.Any() })
        .put('/api/admin/publications/articles/:id', async ({ params: { id }, body, set }: any) => {
            const articles = await repository.articles();
            const record = articles.find((a) => a.id === id);
            if (!record) return fail(set, 404, 'Publikasi tidak ditemukan.');
            const input = articleInput(body?.fields);
            if (typeof input === 'string') return fail(set, 400, input);
            const source: PublicationSource = body?.source === 'edit' ? 'edit' : body?.source === 'sync' ? 'sync' : record.source;
            let next: AdminArticle = {
                ...record,
                ...applyDashboardEdit<ArticleFields>(record, source, input),
                archived: typeof body?.archived === 'boolean' ? body.archived : record.archived,
                pending: typeof body?.pending === 'boolean' ? body.pending : record.pending,
                related: Array.isArray(body?.related) ? body.related.filter((r: string) => r !== id && articles.some((a) => a.id === r)).slice(0, 4) : record.related
            };
            const doi = effectiveFields(next).doi;
            if (doi !== effectiveFields(record).doi) next = { ...next, doiOk: doi ? await registry.doiExists(doi) : true };
            await repository.saveArticle(next);
            return dashboard();
        }, { requireRole: 'admin', body: t.Any() })
        .put('/api/admin/publications/settings', async ({ body, set }: any) => {
            const current = await repository.settings();
            const next: PublicationSettings = { ...current };
            if (body?.text) {
                next.text = { ...current.text };
                for (const locale of ['id', 'en'] as const) {
                    next.text[locale] = { ...current.text[locale] };
                    for (const key of Object.keys(DEFAULT_PUBLICATION_TEXT.id) as (keyof typeof DEFAULT_PUBLICATION_TEXT.id)[]) {
                        next.text[locale][key] = text(body.text[locale]?.[key], 120) || next.text[locale][key];
                    }
                }
            }
            if (Array.isArray(body?.hero)) next.hero = body.hero.map(imagePath).filter(Boolean).slice(0, 4);
            if (body?.autoSync !== undefined) {
                if (!AUTO_SYNC_CHOICES.includes(body.autoSync as AutoSync)) return fail(set, 400, 'Pilihan sinkron tidak dikenal.');
                next.autoSync = body.autoSync;
            }
            await repository.saveSettings(next);
            return dashboard();
        }, { requireRole: 'admin', body: t.Any() })
        .post('/api/admin/publications/sync', async ({ body, set }: any) => {
            const result = await sync.run(text(body?.target, 40) || 'all');
            if (!result) return fail(set, 404, 'Tidak ditemukan.');
            return { ...(await dashboard()), result };
        }, { requireRole: 'admin', body: t.Any() })
        .post('/api/admin/publications/images', async ({ body, set }: any) => {
            const file = body.file as File;
            if (!file || file.size > MAX_IMAGE_BYTES) return fail(set, 400, 'Gambar maksimal 5 MB.');
            const buffer = Buffer.from(await file.arrayBuffer());
            const found = extractImageDimensions(buffer) as any;
            const ext = buffer.subarray(0, 4).toString('latin1') === 'RIFF' ? 'webp' : buffer[0] === 0x89 ? 'png' : buffer[0] === 0xff ? 'jpg' : '';
            if (!found || !ext) return fail(set, 400, 'Gunakan gambar JPG, PNG, atau WebP.');
            return { status: 'success', url: await saveImage(buildVersionedMediaFilename('research', ext), buffer) };
        }, { requireRole: 'admin', body: t.Object({ file: t.File() }) });
};
