import { customMay } from '../security/custom-access'
import { Elysia, t } from 'elysia'
import { eq } from 'drizzle-orm'
import {
  type ArticleDraftMutation,
  type ArticlePublicLookup,
  validateArticleDraftMutation,
} from '@attentiveid/shared'
import { createRoleGuardPlugin } from '../security/role-guard'
import { createPsychologistAuthorCapability, createAdminCapability } from '../services/authorization-capability'
import type { AuthTokenService, AuthUserRepository } from './auth'
import * as schema from '../db/schema'
import { seedArticles } from '../db/seed-articles'

export interface ArticleRoutesDependencies {
  tokenService: Pick<AuthTokenService, 'verifyAccessToken'>
  userRepository: Pick<AuthUserRepository, 'findById'>
  articlesRepository: {
    getPublishedBySlug(slug: string): Promise<ArticlePublicLookup>
    listPublishedArticles?: (options: { limit?: number; offset?: number; locale?: string }) => Promise<any>
    listManageableArticles?: (options: { psychologistId?: string; role?: string }) => Promise<any>
  }
  contentTransitions?: any
  db?: any
}

export const createArticleRoutes = (dependencies: ArticleRoutesDependencies) => {
  const roleGuard = createRoleGuardPlugin({
    tokenService: dependencies.tokenService,
    userRepository: dependencies.userRepository,
  })

  return new Elysia({ name: 'article-routes' })
    .use(roleGuard)
    .get(
      '/api/content/articles/:slug',
      async ({ params: { slug }, set }) => {
        const result = await dependencies.articlesRepository.getPublishedBySlug(slug)
        if (result.status === 'notFound') {
          set.status = 404
          return { status: 'notFound', message: 'Article not found.' }
        }
        return { status: 'success', article: result.article }
      },
      {
        detail: {
          tags: ['Articles'],
          summary: 'Get published article by slug',
          description: 'Returns published article details for public reading.',
        },
      }
    )
    .get(
      '/api/content/articles',
      async ({ query }) => {
        const limit = query.limit ? Math.min(50, Math.max(1, Number(query.limit))) : 10
        const offset = query.offset ? Math.max(0, Number(query.offset)) : 0
        if (dependencies.articlesRepository.listPublishedArticles) {
          const list = await dependencies.articlesRepository.listPublishedArticles({ limit, offset, locale: query.locale })
          return { status: 'success', articles: list.articles || [], total: list.total || 0 }
        }
        return { status: 'success', articles: [], total: 0 }
      },
      {
        query: t.Object({
          limit: t.Optional(t.String()),
          offset: t.Optional(t.String()),
          locale: t.Optional(t.String()),
        }),
        detail: {
          tags: ['Articles'],
          summary: 'List published articles',
          description: 'Returns paginated published articles for public directory.',
        },
      }
    )
    .get(
      '/api/admin/articles',
      async ({ currentUser }: any) => {
        if (!dependencies.articlesRepository.listManageableArticles) {
          return { status: 'success', articles: [] }
        }
        const filter = currentUser.role === 'admin' || currentUser.role === 'superadmin'
          ? { role: 'admin' }
          : { psychologistId: currentUser.psychologistId || '', role: 'psychologist' }
        const articles = await dependencies.articlesRepository.listManageableArticles(filter)
        return { status: 'success', articles }
      },
      {
        requireRole: ['admin', 'psychologist'],
        detail: {
          tags: ['Articles CMS'],
          summary: 'List manageable articles for CMS',
          description: 'Returns all articles for admin or author-specific articles for psychologists.',
        },
      }
    )
    .post(
      '/api/admin/articles/import-publications',
      async ({ set }: any) => {
        if (!dependencies.db) {
          set.status = 500
          return { status: 'error', message: 'Database is not available.' }
        }
        try {
          // Insert-only: articles that already exist (by slug) are left exactly as editors left them.
          const result = await seedArticles(dependencies.db, undefined, { overwriteExisting: false })
          return { status: 'success', ...result }
        } catch (error: any) {
          set.status = 500
          return { status: 'error', message: error?.message || 'Import failed.' }
        }
      },
      {
        requireRole: ['admin'],
        detail: {
          tags: ['Articles CMS'],
          summary: 'Import scholar publications',
          description: 'Adds the built-in scholar publication list to the articles table without touching existing articles.',
        },
      }
    )
    .post(
      '/api/admin/articles',
      async ({ body, currentUser, set }: any) => {
        const input: ArticleDraftMutation = {
          slug: body.slug,
          title: body.title,
          summary: body.summary,
          body: body.body,
        }
        if (!validateArticleDraftMutation(input)) {
          set.status = 400
          return { status: 'badRequest', message: 'Invalid article draft payload.' }
        }

        if (!dependencies.contentTransitions) {
          set.status = 201
          return { status: 'success', articleId: 'mock-article-id', slug: input.slug }
        }

        try {
          // A psychologist can only write as themselves; choosing another author is for admins.
          let authorPsychologistId = currentUser.role === 'psychologist'
            ? currentUser.psychologistId
            : (body.ownerPsychologistId || currentUser.psychologistId)
          if (!authorPsychologistId && currentUser.role === 'admin' && dependencies.db) {
            const [firstPsychologist] = await dependencies.db.select({ id: schema.psychologists.id })
              .from(schema.psychologists)
              .where(eq(schema.psychologists.status, 'active'))
              .limit(1)
            authorPsychologistId = firstPsychologist?.id
          }

          if (!authorPsychologistId) {
            set.status = 400
            return { status: 'error', message: 'Author psychologist is required.' }
          }

          const authorCap = createPsychologistAuthorCapability(authorPsychologistId)
          const result = await dependencies.contentTransitions.createArticleDraft(authorCap, input)

          if (body.publishImmediately && currentUser.role === 'admin' && customMay(currentUser, 'articles', 'U')) {
            const adminCap = createAdminCapability(currentUser.id)
            const now = new Date().toISOString()
            await dependencies.contentTransitions.submitArticleRevision(authorCap, result.revision.id, now)
            await dependencies.contentTransitions.approveArticleRevision(adminCap, result.revision.id, 'Approved upon entry by admin', now)
            await dependencies.contentTransitions.publishArticleRevision(adminCap, result.article.id, result.revision.id)
          }

          set.status = 201
          return { status: 'success', article: result.article, revision: result.revision }
        } catch (err: any) {
          set.status = 400
          return { status: 'error', message: err.message || 'Failed to create article draft.' }
        }
      },
      {
        requireRole: ['admin', 'psychologist'],
        body: t.Object({
          slug: t.String({ minLength: 1, maxLength: 160 }),
          title: t.Object({ id: t.String(), en: t.String() }),
          summary: t.Object({ id: t.String(), en: t.String() }),
          body: t.Object({ id: t.String(), en: t.String() }),
          ownerPsychologistId: t.Optional(t.String()),
          publishImmediately: t.Optional(t.Boolean()),
        }),
        detail: {
          tags: ['Articles CMS'],
          summary: 'Create article draft or publish directly',
          description: 'Creates a new article aggregate and initial draft revision (optionally publishes directly for admin).',
        },
      }
    )
    .put(
      '/api/admin/articles/:id',
      async ({ params: { id }, body, currentUser, set }: any) => {
        const input: ArticleDraftMutation = {
          slug: body.slug,
          title: body.title,
          summary: body.summary,
          body: body.body,
        }
        if (!validateArticleDraftMutation(input)) {
          set.status = 400
          return { status: 'badRequest', message: 'Invalid article draft payload.' }
        }

        if (!dependencies.contentTransitions) {
          return { status: 'success' }
        }

        try {
          let articleId = id
          let revisionId: string | null = id
          let authorId = currentUser.psychologistId || currentUser.id

          if (dependencies.db) {
            const [article] = await dependencies.db.select().from(schema.articles).where(eq(schema.articles.id, id)).limit(1)
            if (article) {
              articleId = article.id
              authorId = article.ownerPsychologistId
              revisionId = article.draftRevisionId
            } else {
              const [rev] = await dependencies.db.select().from(schema.articleRevisions).where(eq(schema.articleRevisions.id, id)).limit(1)
              if (rev) {
                revisionId = rev.id
                articleId = rev.articleId
                const [parentArt] = await dependencies.db.select().from(schema.articles).where(eq(schema.articles.id, rev.articleId)).limit(1)
                if (parentArt) {
                  authorId = parentArt.ownerPsychologistId
                }
              }
            }
          }

          if (currentUser.role === 'psychologist' && currentUser.psychologistId && authorId && currentUser.psychologistId !== authorId) {
            set.status = 403
            return { status: 'error', message: 'You are not authorized to edit this article draft.' }
          }

          const authorCap = createPsychologistAuthorCapability(authorId)
          if (revisionId) {
            await dependencies.contentTransitions.editArticleDraft(authorCap, revisionId, input)
          } else {
            await dependencies.contentTransitions.createArticleDraft(authorCap, input, articleId)
          }

          return { status: 'success' }
        } catch (err: any) {
          set.status = 400
          return { status: 'error', message: err.message || 'Failed to update article draft.' }
        }
      },
      {
        requireRole: ['admin', 'psychologist'],
        body: t.Object({
          slug: t.String({ minLength: 1, maxLength: 160 }),
          title: t.Object({ id: t.String(), en: t.String() }),
          summary: t.Object({ id: t.String(), en: t.String() }),
          body: t.Object({ id: t.String(), en: t.String() }),
        }),
        detail: {
          tags: ['Articles CMS'],
          summary: 'Edit article draft',
          description: 'Updates content of an existing article draft revision or starts a new revision.',
        },
      }
    )
    .post(
      '/api/admin/articles/:id/submit',
      async ({ params: { id }, currentUser, set }: any) => {
        if (!dependencies.contentTransitions) {
          return { status: 'success' }
        }
        try {
          let revisionId = id
          let authorId = currentUser.psychologistId || currentUser.id

          if (dependencies.db) {
            const [article] = await dependencies.db.select().from(schema.articles).where(eq(schema.articles.id, id)).limit(1)
            if (article) {
              revisionId = article.draftRevisionId || id
              authorId = article.ownerPsychologistId
            }
          }

          const authorCap = createPsychologistAuthorCapability(authorId)
          await dependencies.contentTransitions.submitArticleRevision(authorCap, revisionId, new Date().toISOString())
          return { status: 'success' }
        } catch (err: any) {
          set.status = 400
          return { status: 'error', message: err.message || 'Failed to submit article for review.' }
        }
      },
      {
        requireRole: ['admin', 'psychologist'],
        detail: {
          tags: ['Articles CMS'],
          summary: 'Submit article revision for review',
          description: 'Transitions draft revision to inReview state.',
        },
      }
    )
    .post(
      '/api/admin/articles/:id/approve',
      async ({ params: { id }, currentUser, set }: any) => {
        if (!dependencies.contentTransitions) {
          return { status: 'success' }
        }
        try {
          const adminCap = createAdminCapability(currentUser.id)
          let articleId = id
          let revisionId = id

          if (dependencies.db) {
            const [article] = await dependencies.db.select().from(schema.articles).where(eq(schema.articles.id, id)).limit(1)
            if (article) {
              articleId = article.id
              revisionId = article.draftRevisionId || id
            }
          }

          const now = new Date().toISOString()
          await dependencies.contentTransitions.approveArticleRevision(adminCap, revisionId, 'Approved by admin', now)
          await dependencies.contentTransitions.publishArticleRevision(adminCap, articleId, revisionId)
          return { status: 'success' }
        } catch (err: any) {
          set.status = 400
          return { status: 'error', message: err.message || 'Failed to approve article revision.' }
        }
      },
      {
        requireRole: ['admin'],
        detail: {
          tags: ['Articles CMS'],
          summary: 'Approve & publish article revision',
          description: 'Admin approves revision and publishes article.',
        },
      }
    )
    .post(
      '/api/admin/articles/:id/reject',
      async ({ params: { id }, currentUser, set }: any) => {
        if (!dependencies.contentTransitions) {
          return { status: 'success' }
        }
        try {
          const adminCap = createAdminCapability(currentUser.id)
          let revisionId = id

          if (dependencies.db) {
            const [article] = await dependencies.db.select().from(schema.articles).where(eq(schema.articles.id, id)).limit(1)
            if (article) {
              revisionId = article.draftRevisionId || id
            }
          }

          await dependencies.contentTransitions.rejectArticleRevision(adminCap, revisionId, 'Revision requested by admin')
          return { status: 'success' }
        } catch (err: any) {
          set.status = 400
          return { status: 'error', message: err.message || 'Failed to reject article revision.' }
        }
      },
      {
        requireRole: ['admin'],
        detail: {
          tags: ['Articles CMS'],
          summary: 'Reject article revision',
          description: 'Admin rejects article revision back to draft.',
        },
      }
    )
    .post(
      '/api/admin/articles/:id/unpublish',
      async ({ params: { id }, currentUser, set }: any) => {
        try {
          const adminCap = createAdminCapability(currentUser.id)
          let articleId = id

          if (dependencies.db) {
            const [article] = await dependencies.db.select().from(schema.articles).where(eq(schema.articles.id, id)).limit(1)
            if (article) {
              articleId = article.id
            }
          }

          if (dependencies.contentTransitions?.unpublishArticle) {
            await dependencies.contentTransitions.unpublishArticle(adminCap, articleId)
          } else if (dependencies.db) {
            await dependencies.db.update(schema.articles)
              .set({ status: 'unpublished', updatedAt: new Date().toISOString() })
              .where(eq(schema.articles.id, articleId))
          }

          return { status: 'success', message: 'Article unpublished successfully.' }
        } catch (err: any) {
          set.status = 400
          return { status: 'error', message: err.message || 'Failed to unpublish article.' }
        }
      },
      {
        requireRole: ['admin'],
        detail: {
          tags: ['Articles CMS'],
          summary: 'Unpublish live article',
          description: 'Transitions published article to unpublished state.',
        },
      }
    )
    .delete(
      '/api/admin/articles/:id',
      async ({ params: { id }, set }: any) => {
        try {
          const articleId = id

          if (dependencies.db) {
            await dependencies.db.transaction(async (tx: any) => {
              await tx.update(schema.articles)
                .set({ draftRevisionId: null, publishedRevisionId: null })
                .where(eq(schema.articles.id, articleId))

              await tx.delete(schema.articleRevisions)
                .where(eq(schema.articleRevisions.articleId, articleId))

              await tx.delete(schema.articles)
                .where(eq(schema.articles.id, articleId))
            })
          }

          return { status: 'success', message: 'Article deleted successfully.' }
        } catch (err: any) {
          set.status = 400
          return { status: 'error', message: err.message || 'Failed to delete article.' }
        }
      },
      {
        requireRole: ['admin'],
        detail: {
          tags: ['Articles CMS'],
          summary: 'Delete article permanently',
          description: 'Permanently deletes an article and all its revisions.',
        },
      }
    )
}
