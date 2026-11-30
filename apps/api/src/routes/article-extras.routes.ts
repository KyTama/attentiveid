/** Publication details of articles (portal), DOI lookup, and visitors' requests to the scientist. */
import { Elysia, t } from 'elysia';
import { eq } from 'drizzle-orm';
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import { ARTICLE_REQUEST_KINDS, ARTICLE_REQUEST_LABELS, EMPTY_PUBLICATION, normalizeDoi, readPublication, type ArticlePublication, type ArticleRequestKind } from '@attentiveid/shared';
import * as schema from '../db/schema';
import { createRoleGuardPlugin } from '../security/role-guard';
import { clientAddress } from '../security/login-throttle';
import { createWindowLimit } from '../security/window-limit';
import { escapeHtml } from '../services/email-content';
import type { Mailer } from '../services/mailer';
import type { AuthTokenService, AuthUserRepository } from './auth';

export interface ArticleExtrasStore {
    publicationBySlug(slug: string): Promise<ArticlePublication | null>;
    /** The article's owner, or null when there is no such article. */
    owner(articleId: string): Promise<{ ownerPsychologistId: string } | null>;
    publication(articleId: string): Promise<ArticlePublication | null>;
    save(articleId: string, publication: ArticlePublication): Promise<void>;
}

export const createArticleExtrasStore = (database: PostgresJsDatabase<typeof schema>): ArticleExtrasStore => {
    const { articles, articlePublications } = schema;
    return {
        async publicationBySlug(slug) {
            const [row] = await database.select({ data: articlePublications.data, status: articles.status }).from(articlePublications)
                .innerJoin(articles, eq(articles.id, articlePublications.articleId)).where(eq(articles.slug, slug)).limit(1);
            return row && row.status === 'published' ? readPublication(row.data) : null;
        },
        async owner(articleId) {
            const [row] = await database.select({ ownerPsychologistId: articles.ownerPsychologistId }).from(articles).where(eq(articles.id, articleId)).limit(1);
            return row ?? null;
        },
        async publication(articleId) {
            const [row] = await database.select({ data: articlePublications.data }).from(articlePublications).where(eq(articlePublications.articleId, articleId)).limit(1);
            return row ? readPublication(row.data) : null;
        },
        async save(articleId, publication) {
            await database.insert(articlePublications).values({ articleId, data: publication })
                .onConflictDoUpdate({ target: articlePublications.articleId, set: { data: publication, updatedAt: new Date().toISOString() } });
        }
    };
};

/** Crossref's public record of a DOI. Only the DOI is sent. */
export const lookUpDoi = async (doi: string, request: typeof fetch = fetch): Promise<{ title: string; publication: ArticlePublication } | null> => {
    const response = await request(`https://api.crossref.org/works/${encodeURIComponent(doi)}`, { signal: AbortSignal.timeout(8000), headers: { accept: 'application/json' } });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`crossref ${response.status}`);
    const work = ((await response.json()) as { message?: Record<string, any> }).message ?? {};
    const parts: number[] = work.published?.['date-parts']?.[0] ?? work.issued?.['date-parts']?.[0] ?? [];
    return {
        title: String(work.title?.[0] ?? '').slice(0, 300),
        publication: readPublication({
            ...EMPTY_PUBLICATION,
            authors: (work.author ?? []).map((author: { given?: string; family?: string; name?: string }) => author.name ?? [author.given, author.family].filter(Boolean).join(' ')),
            publicationDate: parts.filter(Boolean).join('/'),
            journal: work['container-title']?.[0] ?? '',
            volume: work.volume ?? '',
            issue: work.issue ?? '',
            pages: work.page ?? '',
            doi,
            citedBy: work['is-referenced-by-count'] ?? null
        })
    };
};

export interface ArticleExtrasDependencies {
    tokenService: Pick<AuthTokenService, 'verifyAccessToken'>;
    userRepository: Pick<AuthUserRepository, 'findById'>;
    store: ArticleExtrasStore;
    mailer?: Mailer;
    /** Who receives requests for scales, articles and material. */
    requestEmail: string;
    request?: typeof fetch;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG = /^[A-Za-z0-9_-]{1,200}$/;
const EMAIL = /^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[^\s@<>(),;:"]{2,}$/;
const DAY = 24 * 60 * 60 * 1000;

export const createArticleExtrasRoutes = (dependencies: ArticleExtrasDependencies) => {
    const roleGuard = createRoleGuardPlugin({ tokenService: dependencies.tokenService, userRepository: dependencies.userRepository });
    const { store } = dependencies;
    // A public form that sends e-mail: a few per visitor, and a ceiling for everybody together.
    const perVisitor = createWindowLimit(3, 60 * 60 * 1000);
    const everyone = createWindowLimit(30, DAY);
    const fail = (set: { status?: number | string }, status: number, message: string) => {
        set.status = status;
        return { status: 'error', message };
    };
    /** Admins, or the psychologist the article belongs to. */
    const allowed = async (articleId: string, user: { role: string; psychologistId?: string | null }) => {
        const article = UUID.test(articleId) ? await store.owner(articleId) : null;
        if (!article) return false;
        return user.role === 'admin' || user.role === 'superadmin' || (Boolean(user.psychologistId) && user.psychologistId === article.ownerPsychologistId);
    };

    return new Elysia({ name: 'article-extras-routes' })
        .use(roleGuard)
        .get('/api/content/article-publications/:slug', async ({ params, set }: any) => {
            set.headers['cache-control'] = 'public, max-age=60';
            return { status: 'success', publication: SLUG.test(params.slug) ? await store.publicationBySlug(params.slug) : null };
        }, { detail: { tags: ['Articles'], summary: 'Publication details of a published article' } })
        .get('/api/admin/article-publications/:id', async ({ params, set, currentUser }: any) => {
            if (!(await allowed(params.id, currentUser))) return fail(set, 404, 'Artikel tidak ditemukan.');
            return { status: 'success', publication: (await store.publication(params.id)) ?? EMPTY_PUBLICATION };
        }, { requireRole: ['admin', 'psychologist'], detail: { tags: ['Articles'], summary: 'Read publication details' } })
        .put('/api/admin/article-publications/:id', async ({ params, body, set, currentUser }: any) => {
            if (!(await allowed(params.id, currentUser))) return fail(set, 404, 'Artikel tidak ditemukan.');
            const publication = readPublication(body);
            if (typeof body?.doi === 'string' && body.doi.trim() && !publication.doi) return fail(set, 400, 'DOI tidak dikenali.');
            await store.save(params.id, publication);
            return { status: 'success', publication };
        }, { requireRole: ['admin', 'psychologist'], body: t.Any(), detail: { tags: ['Articles'], summary: 'Save publication details' } })
        .get('/api/admin/doi', async ({ query, set }: any) => {
            const doi = normalizeDoi(String(query.doi ?? ''));
            if (!doi) return fail(set, 400, 'DOI tidak dikenali.');
            try {
                const found = await lookUpDoi(doi, dependencies.request);
                return found ? { status: 'success', ...found } : fail(set, 404, 'DOI tidak ditemukan di Crossref.');
            } catch {
                return fail(set, 502, 'Crossref sedang tidak bisa dihubungi. Isi manual atau coba lagi.');
            }
        }, { requireRole: ['admin', 'psychologist'], detail: { tags: ['Articles'], summary: 'Fill details from a DOI' } })
        .post('/api/public/article-requests', async ({ body, set, headers }: any) => {
            // Bots fill every field: pretend it worked.
            if (typeof body?.website === 'string' && body.website.trim()) return { status: 'success' };
            const name = typeof body?.name === 'string' ? body.name.replace(/[\r\n]+/g, ' ').trim() : '';
            const email = typeof body?.email === 'string' ? body.email.trim() : '';
            const message = typeof body?.message === 'string' ? body.message.trim() : '';
            const title = typeof body?.title === 'string' ? body.title.replace(/[\r\n]+/g, ' ').trim().slice(0, 300) : '';
            const slug = typeof body?.slug === 'string' && SLUG.test(body.slug) ? body.slug : '';
            const kind = ARTICLE_REQUEST_KINDS.find((item) => item === body?.kind) as ArticleRequestKind | undefined;
            if (name.length < 2 || name.length > 120 || email.length > 200 || !EMAIL.test(email) || !kind || message.length < 10 || message.length > 3000 || !slug || !title) {
                return fail(set, 400, 'Lengkapi nama, e-mail, jenis permintaan, dan tujuanmu (minimal 10 huruf).');
            }
            if (!dependencies.mailer?.isConfigured) return fail(set, 503, 'Permintaan belum bisa dikirim. Silakan e-mail contact@attentiveid.com.');
            const visitor = clientAddress(headers);
            if (!perVisitor.take(visitor) || !everyone.take('all')) return fail(set, 429, 'Terlalu banyak permintaan. Coba lagi nanti.');
            const lines = [
                `Jenis: ${ARTICLE_REQUEST_LABELS[kind].id}`,
                `Artikel: ${title}`,
                `Halaman: /articles/${slug}`,
                `Nama: ${name}`,
                `E-mail: ${email}`,
                '',
                message
            ].join('\n');
            try {
                await dependencies.mailer.send({
                    to: dependencies.requestEmail,
                    replyTo: email,
                    subject: `[Permintaan artikel] ${ARTICLE_REQUEST_LABELS[kind].id}: ${title}`.slice(0, 200),
                    text: lines,
                    html: `<div style="font:14px/1.6 Arial,sans-serif;white-space:pre-wrap">${escapeHtml(lines)}</div>`
                });
            } catch {
                return fail(set, 502, 'Permintaan gagal terkirim. Coba lagi.');
            }
            return { status: 'success' };
        }, { body: t.Any(), detail: { tags: ['Articles'], summary: 'Ask the scientist for a scale, article or material' } });
};
