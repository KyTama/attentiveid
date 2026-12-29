import { customMay } from '../security/custom-access'
import { Elysia, t } from 'elysia'
import { eq } from 'drizzle-orm'
import {
  getLandingContentMutationErrors,
  getLandingContentValidationIssues,
  HIGHLIGHT_VIDEO_MAX_BYTES,
  HIGHLIGHT_VIDEO_MAX_DURATION_SECONDS,
  LANDING_IMAGE_MAX_BYTES,
  normalizeLandingContentMutation,
  resolveLandingSectionOrder,
  type LandingContentMutation,
  validateLandingContentMutation,
} from '@attentiveid/shared'
import { createRoleGuardPlugin } from '../security/role-guard'
import { createAdminCapability } from '../services/authorization-capability'
import {
  StaleLandingRevisionError,
  type LandingConcurrencyOptions,
} from '../services/content-transitions'
import type {
  LandingContentRead,
  LandingDraftOrPublishedState,
} from '../repositories/landing-content.repository'
import type { AuthTokenService, AuthUserRepository } from './auth'
import * as schema from '../db/schema'
import { extractImageDimensions, extractVideoMetadata } from '../services/image-metadata'
import { buildVersionedMediaFilename, saveMediaFile } from '../services/media-storage'
import { sweepAbandonedVersionedMedia } from '../services/media-cleanup'

const getDefaultDb = () => {
  const { db } = require('../db')
  return db
}

export interface LandingCmsRoutesDependencies {
  tokenService: Pick<AuthTokenService, 'verifyAccessToken'>
  userRepository: Pick<AuthUserRepository, 'findById'>
  landingContentRepository?: {
    getDraftOrPublished?: () => Promise<LandingContentMutation | null>
    getDraftOrPublishedState?: () => Promise<LandingDraftOrPublishedState | null>
    getPublished?: () => Promise<LandingContentRead | null>
    getRevision?: (id: string) => Promise<LandingContentRead | null>
  }
  previewCapabilities?: {
    issue?: (capability: any, landingRevisionId: string, ttlSeconds?: number) => Promise<{ token: string; expiresAt: string }>
  }
  contentTransitions?: any
  db?: any
}

const hasNonEmptyPayload = (body: unknown): boolean => (
  body !== undefined
  && body !== null
  && !(typeof body === 'object' && !Array.isArray(body) && Object.keys(body).length === 0)
)

export interface ExtractedLandingMutationRequest {
  expectedRevisionId: string | null
  content: unknown
  hasContent: boolean
}

export const extractLandingMutationRequest = (
  body: unknown,
  request?: Request,
): ExtractedLandingMutationRequest => {
  const rawHeader = request?.headers?.get?.('x-expected-revision-id')
  const headerRevisionId = typeof rawHeader === 'string' && rawHeader.trim().length > 0
    ? rawHeader.trim()
    : null

  const isRecord = Boolean(body && typeof body === 'object' && !Array.isArray(body))
  const record = isRecord ? (body as Record<string, unknown>) : null
  const isEnvelope = Boolean(
    record
    && !('sections' in record)
    && ('expectedRevisionId' in record || 'content' in record)
  )

  const bodyRevisionId = isEnvelope && typeof record?.expectedRevisionId === 'string' && record.expectedRevisionId.trim().length > 0
    ? record.expectedRevisionId.trim()
    : null

  const expectedRevisionId = bodyRevisionId ?? headerRevisionId
  const content = isEnvelope ? record?.content : body
  const hasContent = hasNonEmptyPayload(content)

  return { expectedRevisionId, content, hasContent }
}

const MISSING_EXPECTED_REVISION_RESPONSE = {
  status: 'badRequest',
  code: 'MISSING_EXPECTED_REVISION',
  message: 'expectedRevisionId wajib disertakan untuk mencegah penimpaan revisi.',
} as const

const toStaleRevisionResponse = (err: unknown) => {
  const errorRecord = err as Partial<StaleLandingRevisionError> | null | undefined
  return {
    status: 'conflict',
    code: 'STALE_REVISION',
    message: 'Editor Anda sudah tertinggal karena admin lain telah menyimpan perubahan baru. Muat versi terbaru terlebih dahulu.',
    currentRevisionId: errorRecord?.currentRevisionId ?? null,
    activeDraftRevisionId: errorRecord?.activeDraftRevisionId ?? null,
    publishedRevisionId: errorRecord?.publishedRevisionId ?? null,
    latestRevisionNumber: errorRecord?.latestRevisionNumber,
  }
}

const isStaleRevisionError = (err: unknown): boolean => (
  err instanceof StaleLandingRevisionError
  || (typeof err === 'object' && err !== null && (err as { code?: unknown }).code === 'STALE_REVISION')
)

const collectLandingValidationErrors = (body: unknown): string[] => {
  const errors = getLandingContentMutationErrors(body)
  if (errors.length === 0 && !validateLandingContentMutation(body)) {
    return ['Payload konten landing page tidak valid atau urutan item tidak konsisten.']
  }
  return errors
}

const clampHighlightDimension = (value: unknown, fallback: number): number => {
  const num = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(num) || num <= 0) return fallback
  return Math.min(7680, Math.max(1, Math.round(num)))
}

const resolveLandingMediaSlug = (body: {
  sectionKey?: string
  itemPosition?: unknown
  slug?: string
  name?: string
}): string => {
  const rawSectionKey = (body.sectionKey || 'landing').trim().toLowerCase()
  const safeSectionKey = rawSectionKey.replace(/[^a-z0-9_-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '') || 'landing'
  const itemSuffix = body.itemPosition !== undefined && body.itemPosition !== null && String(body.itemPosition).trim() !== ''
    ? `-item-${body.itemPosition}`
    : ''
  const rawSlug = (body.slug || body.name || `${safeSectionKey}${itemSuffix}`).trim().toLowerCase()
  return rawSlug.replace(/[^a-z0-9_-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '') || safeSectionKey
}

const publishRevisionTransition = async (
  contentTransitions: any,
  adminCap: any,
  revisionId?: string,
  options?: LandingConcurrencyOptions,
) => {
  if (typeof contentTransitions.publishLandingDraft === 'function') {
    return contentTransitions.publishLandingDraft(adminCap, revisionId, options)
  }
  if (typeof contentTransitions.publishLandingRevision === 'function') {
    return contentTransitions.publishLandingRevision(adminCap, revisionId, options)
  }
  return undefined
}

export const createLandingCmsRoutes = (dependencies: LandingCmsRoutesDependencies) => {
  const roleGuard = createRoleGuardPlugin({
    tokenService: dependencies.tokenService,
    userRepository: dependencies.userRepository,
  })
  const db = dependencies.db || getDefaultDb()

  const NO_BASE = 'Konten beranda belum bisa dibaca, jadi perubahan testimoni belum disimpan.'
  const readBaseState = async (): Promise<LandingDraftOrPublishedState | null> => {
    if (dependencies.landingContentRepository?.getDraftOrPublishedState) {
      return dependencies.landingContentRepository.getDraftOrPublishedState()
    }
    return null
  }
  const readBaseContent = async (): Promise<LandingContentMutation | null> => {
    const state = await readBaseState()
    if (state?.content) return state.content
    return (await dependencies.landingContentRepository?.getDraftOrPublished?.()) ?? null
  }

  /** A custom account with testimonials but not landing content changes that one section; the rest stays as saved. */
  const withinGrant = async (user: unknown, incoming: LandingContentMutation): Promise<LandingContentMutation | null> => {
    if (customMay(user, 'landing', 'U')) return incoming
    const base = await readBaseContent()
    const section = incoming.sections.find((entry) => entry.key === 'clientStories')
    if (!base || !section) return null
    const sections = base.sections.map((entry) => (entry.key === 'clientStories' ? section : entry)) as LandingContentMutation['sections']
    return {
      ...(base.sectionOrder ? { sectionOrder: base.sectionOrder } : {}),
      sections,
    }
  }

  return new Elysia({ name: 'landing-cms-routes' })
    .use(roleGuard)
    .get(
      '/api/admin/landing',
      async () => {
        if (dependencies.landingContentRepository?.getDraftOrPublishedState) {
          const state = await dependencies.landingContentRepository.getDraftOrPublishedState()
          if (state) {
            return {
              status: 'success',
              content: state.content,
              revision: state.revision,
              activeDraftRevisionId: state.activeDraftRevisionId,
              publishedRevisionId: state.publishedRevisionId,
              currentRevisionId: state.activeDraftRevisionId ?? state.publishedRevisionId ?? state.currentRevisionId,
              hasActiveDraft: state.activeDraftRevisionId !== null,
            }
          }
        }
        if (dependencies.landingContentRepository?.getDraftOrPublished) {
          const content = await dependencies.landingContentRepository.getDraftOrPublished()
          if (content) {
            return {
              status: 'success',
              content,
              revision: null,
              activeDraftRevisionId: null,
              publishedRevisionId: null,
              currentRevisionId: null,
              hasActiveDraft: false,
            }
          }
        }
        return {
          status: 'success',
          content: null,
          revision: null,
          activeDraftRevisionId: null,
          publishedRevisionId: null,
          currentRevisionId: null,
          hasActiveDraft: false,
        }
      },
      {
        requireRole: ['admin'],
        detail: {
          tags: ['Landing CMS'],
          summary: 'Get active landing content draft or published revision',
          description: 'Returns the full 10-section landing content mutation object for admin editor.',
        },
      }
    )
    .put(
      '/api/admin/landing/draft',
      async ({ body, currentUser, request, set }: any) => {
        const { expectedRevisionId, content } = extractLandingMutationRequest(body, request)
        if (!expectedRevisionId) {
          set.status = 400
          return MISSING_EXPECTED_REVISION_RESPONSE
        }

        const validationErrors = collectLandingValidationErrors(content)
        if (validationErrors.length > 0) {
          set.status = 400
          return {
            status: 'badRequest',
            message: `Validasi gagal: ${validationErrors[0]}`,
            errors: validationErrors,
            issues: getLandingContentValidationIssues(content),
          }
        }

        const input = await withinGrant(currentUser, content as LandingContentMutation)
        if (!input) {
          set.status = 409
          return { status: 'error', message: NO_BASE }
        }
        if (!dependencies.contentTransitions) {
          return {
            status: 'success',
            currentRevisionId: expectedRevisionId,
            hasActiveDraft: true,
            publishedRevisionId: null,
          }
        }

        try {
          const adminCap = createAdminCapability(currentUser.id)
          const revision = await dependencies.contentTransitions.createLandingDraft(
            adminCap,
            input,
            expectedRevisionId,
            { expectedRevisionId },
          )
          const currentRevisionId = revision?.currentRevisionId ?? revision?.id ?? expectedRevisionId
          const publishedRevisionId = revision?.publishedRevisionId ?? null
          return {
            status: 'success',
            revision,
            currentRevisionId,
            hasActiveDraft: true,
            publishedRevisionId,
          }
        } catch (err: any) {
          if (isStaleRevisionError(err)) {
            set.status = 409
            return toStaleRevisionResponse(err)
          }
          const msg = String(err?.message || '')
          if (err?.code === '23505' || msg.includes('duplicate key') || msg.includes('unique constraint')) {
            set.status = 409
            return { status: 'error', message: 'Terjadi konflik pembaruan draft bersamaan. Silakan coba simpan draft kembali.' }
          }
          set.status = 400
          return { status: 'error', message: err.message || 'Failed to save landing draft.' }
        }
      },
      {
        requireRole: ['admin'],
        body: t.Optional(t.Any()),
        detail: {
          tags: ['Landing CMS'],
          summary: 'Save active landing draft revision',
          description: 'Saves updated bilingual copy and repeaters as active draft revision.',
        },
      }
    )
    .post(
      '/api/admin/landing/publish',
      async ({ body, currentUser, request, set }: any) => {
        const { expectedRevisionId, content, hasContent } = extractLandingMutationRequest(body, request)
        if (!expectedRevisionId) {
          set.status = 400
          return MISSING_EXPECTED_REVISION_RESPONSE
        }

        if (hasContent) {
          const validationErrors = collectLandingValidationErrors(content)
          if (validationErrors.length > 0) {
            set.status = 400
            return {
              status: 'badRequest',
              message: `Validasi gagal: ${validationErrors[0]}`,
              errors: validationErrors,
              issues: getLandingContentValidationIssues(content),
            }
          }
        } else if (!customMay(currentUser, 'landing', 'U')) {
          const baseState = await readBaseState()
          const activeDraft = baseState?.hasActiveDraft
            ? baseState.content
            : await dependencies.landingContentRepository?.getDraftOrPublished?.()
          const publishedRead = await dependencies.landingContentRepository?.getPublished?.()
          const publishedContent = publishedRead?.content
            ?? (baseState?.publishedRevisionId && dependencies.landingContentRepository?.getRevision
              ? (await dependencies.landingContentRepository.getRevision(baseState.publishedRevisionId))?.content
              : null)
          if (activeDraft && publishedContent) {
            const draftNorm = normalizeLandingContentMutation(activeDraft)
            const pubNorm = normalizeLandingContentMutation(publishedContent)
            const orderChanged = JSON.stringify(resolveLandingSectionOrder(draftNorm))
              !== JSON.stringify(resolveLandingSectionOrder(pubNorm))
            const nonStoriesChanged = JSON.stringify(draftNorm.sections.filter((s) => s.key !== 'clientStories'))
              !== JSON.stringify(pubNorm.sections.filter((s) => s.key !== 'clientStories'))
            if (orderChanged || nonStoriesChanged) {
              set.status = 403
              return {
                status: 'forbidden',
                message: 'Akun Anda hanya diizinkan menerbitkan perubahan Testimoni.',
              }
            }
          }
        }

        let payload: LandingContentMutation | undefined
        if (hasContent) {
          const granted = await withinGrant(currentUser, content as LandingContentMutation)
          if (!granted) {
            set.status = 409
            return { status: 'error', message: NO_BASE }
          }
          payload = granted
        }

        if (!dependencies.contentTransitions) {
          return {
            status: 'success',
            revisionId: expectedRevisionId,
            currentRevisionId: expectedRevisionId,
            publishedRevisionId: expectedRevisionId,
            hasActiveDraft: false,
          }
        }

        try {
          const adminCap = createAdminCapability(currentUser.id)

          if (hasContent && payload) {
            if (typeof dependencies.contentTransitions.saveAndPublishLandingContent === 'function') {
              const published = await dependencies.contentTransitions.saveAndPublishLandingContent(
                adminCap,
                payload,
                expectedRevisionId,
                { expectedRevisionId },
              )
              const revisionId = published?.publishedRevisionId ?? published?.id ?? expectedRevisionId
              return {
                status: 'success',
                revisionId,
                currentRevisionId: revisionId,
                publishedRevisionId: revisionId,
                hasActiveDraft: false,
                content: published?.content,
              }
            }
            const draft = await dependencies.contentTransitions.createLandingDraft(
              adminCap,
              payload,
              expectedRevisionId,
              { expectedRevisionId },
            )
            const draftId = draft?.id
            await publishRevisionTransition(
              dependencies.contentTransitions,
              adminCap,
              draftId,
              draftId ? { expectedRevisionId: draftId } : undefined,
            )
            return {
              status: 'success',
              revisionId: draftId,
              currentRevisionId: draftId ?? expectedRevisionId,
              publishedRevisionId: draftId ?? expectedRevisionId,
              hasActiveDraft: false,
              content: draft?.content,
            }
          }

          const published = await publishRevisionTransition(
            dependencies.contentTransitions,
            adminCap,
            undefined,
            { expectedRevisionId },
          )
          const publishedId = published?.publishedRevisionId ?? published?.id ?? expectedRevisionId
          return {
            status: 'success',
            revisionId: publishedId,
            currentRevisionId: publishedId,
            publishedRevisionId: publishedId,
            hasActiveDraft: false,
            ...(published?.content ? { content: published.content } : {}),
          }
        } catch (err: any) {
          if (isStaleRevisionError(err)) {
            set.status = 409
            return toStaleRevisionResponse(err)
          }
          const msg = String(err?.message || '')
          if (err?.code === '23505' || msg.includes('duplicate key') || msg.includes('unique constraint')) {
            set.status = 409
            return { status: 'error', message: 'Terjadi konflik pembaruan draft bersamaan. Silakan coba terbitkan kembali.' }
          }
          set.status = 400
          return { status: 'error', message: err.message || 'Failed to publish landing content.' }
        }
      },
      {
        requireRole: ['admin'],
        body: t.Optional(t.Any()),
        detail: {
          tags: ['Landing CMS'],
          summary: 'Publish active landing draft revision live',
          description: 'Atomically updates published pointer to active draft revision.',
        },
      }
    )
    .post(
      '/api/admin/landing/preview',
      async ({ body, currentUser, request, set }: any) => {
        if (!dependencies.previewCapabilities?.issue) {
          set.status = 500
          return { status: 'error', message: 'Preview capability service tidak tersedia.' }
        }

        const { expectedRevisionId, content, hasContent } = extractLandingMutationRequest(body, request)
        let grantedPayload: LandingContentMutation | undefined
        if (hasContent) {
          if (!expectedRevisionId) {
            set.status = 400
            return MISSING_EXPECTED_REVISION_RESPONSE
          }
          const validationErrors = collectLandingValidationErrors(content)
          if (validationErrors.length > 0) {
            set.status = 400
            return {
              status: 'badRequest',
              message: `Validasi gagal sebelum pratinjau: ${validationErrors[0]}`,
              errors: validationErrors,
              issues: getLandingContentValidationIssues(content),
            }
          }
          const granted = await withinGrant(currentUser, content as LandingContentMutation)
          if (!granted) {
            set.status = 409
            return { status: 'error', message: NO_BASE }
          }
          grantedPayload = granted
        }

        try {
          const adminCap = createAdminCapability(currentUser.id)
          let targetRevisionId: string | undefined
          let publishedRevisionId: string | null = null

          if (hasContent && grantedPayload && dependencies.contentTransitions?.createLandingDraft) {
            const draft = await dependencies.contentTransitions.createLandingDraft(
              adminCap,
              grantedPayload,
              expectedRevisionId,
              { expectedRevisionId },
            )
            targetRevisionId = draft?.id
            publishedRevisionId = draft?.publishedRevisionId ?? null
          } else {
            const [aggregate] = await db
              .select({
                activeDraftRevisionId: schema.landingAggregates.activeDraftRevisionId,
                publishedRevisionId: schema.landingAggregates.publishedRevisionId,
              })
              .from(schema.landingAggregates)
              .where(eq(schema.landingAggregates.singletonKey, true))
              .limit(1)
            targetRevisionId = aggregate?.activeDraftRevisionId ?? undefined
            publishedRevisionId = aggregate?.publishedRevisionId ?? null
          }

          if (!targetRevisionId) {
            set.status = 400
            return {
              status: 'badRequest',
              message: 'Belum ada revisi draft aktif untuk dipratinjau. Simpan draft terlebih dahulu.',
            }
          }

          const issued = await dependencies.previewCapabilities.issue(adminCap, targetRevisionId, 300)
          return {
            status: 'success',
            capability: issued.token,
            expiresAt: issued.expiresAt,
            revisionId: targetRevisionId,
            currentRevisionId: targetRevisionId,
            hasActiveDraft: true,
            publishedRevisionId,
          }
        } catch (err: any) {
          if (isStaleRevisionError(err)) {
            set.status = 409
            return toStaleRevisionResponse(err)
          }
          const msg = String(err?.message || '')
          if (err?.code === '23505' || msg.includes('duplicate key') || msg.includes('unique constraint')) {
            set.status = 409
            return { status: 'error', message: 'Terjadi konflik pembaruan draft bersamaan. Silakan coba pratinjau kembali.' }
          }
          set.status = 400
          return { status: 'error', message: err?.message || 'Gagal membuat tautan pratinjau draft.' }
        }
      },
      {
        requireRole: ['admin'],
        body: t.Optional(t.Any()),
        detail: {
          tags: ['Landing CMS'],
          summary: 'Issue one-time landing draft preview capability',
          description: 'Optionally saves the current draft payload and issues a short-lived preview capability token.',
        },
      }
    )
    .post(
      '/api/admin/landing/upload-image',
      async ({ body, set }: any) => {
        try {
          const file = body.file
          if (!file) {
            set.status = 400
            return { status: 'badRequest', message: 'File gambar wajib diunggah.' }
          }

          const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024 // 5 MB
          if (file.size > MAX_IMAGE_SIZE_BYTES) {
            set.status = 413
            const sizeMB = (file.size / (1024 * 1024)).toFixed(2)
            return {
              status: 'payloadTooLarge',
              message: `Ukuran file gambar (${sizeMB} MB) melebihi batas maksimal 5 MB.`
            }
          }

          const arrayBuffer = await file.arrayBuffer()
          const buffer = Buffer.from(arrayBuffer)
          if (buffer.length > MAX_IMAGE_SIZE_BYTES) {
            set.status = 413
            return {
              status: 'payloadTooLarge',
              message: 'Ukuran file gambar melebihi batas maksimal 5 MB.'
            }
          }

          const detected = extractImageDimensions(buffer)
          if (!detected) {
            set.status = 400
            return { status: 'badRequest', message: 'File harus berupa gambar JPG, PNG, atau WebP yang valid.' }
          }

          const width = detected?.width || (body.width ? Number(body.width) : 1200)
          const height = detected?.height || (body.height ? Number(body.height) : 800)
          const mimeType = detected?.mimeType || file.type || 'image/webp'

          // Determine file extension
          let ext = 'webp'
          if (mimeType === 'image/png') ext = 'png'
          else if (mimeType === 'image/jpeg') ext = 'jpg'

          const rawSectionKey = (body.sectionKey || 'landing').trim().toLowerCase()
          const safeSectionKey = rawSectionKey.replace(/[^a-z0-9_-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '') || 'landing'
          const itemSuffix = body.itemPosition !== undefined && body.itemPosition !== null && String(body.itemPosition).trim() !== ''
            ? `-item-${body.itemPosition}`
            : ''
          const rawSlug = (body.slug || body.name || `${safeSectionKey}${itemSuffix}`).trim().toLowerCase()
          const safeSlug = rawSlug.replace(/[^a-z0-9_-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '') || safeSectionKey
          const filename = buildVersionedMediaFilename(safeSlug, ext)
          const objectKey = `media/landing/${filename}`

          // Save media safely via centralized storage helper
          await saveMediaFile({
            subDir: 'landing',
            filename,
            buffer
          })

          // Best-effort sweep of abandoned unsaved versioned uploads older than 1h
          void sweepAbandonedVersionedMedia(db)

          const altId = body.altId || `Gambar ${body.sectionKey || 'landing'} Attentive.id`
          const altEn = body.altEn || `Attentive.id ${body.sectionKey || 'landing'} illustration`

          // Upsert in media_objects
          const existing = await db
            .select({ id: schema.mediaObjects.id })
            .from(schema.mediaObjects)
            .where(eq(schema.mediaObjects.objectKey, objectKey))
            .limit(1)

          let mediaId: string
          if (existing.length > 0) {
            await db
              .update(schema.mediaObjects)
              .set({
                width,
                height,
                mimeType,
                byteSize: buffer.length,
                altId,
                altEn,
                lifecycle: 'active',
                updatedAt: new Date().toISOString()
              })
              .where(eq(schema.mediaObjects.id, existing[0].id))
            mediaId = existing[0].id
          } else {
            const [inserted] = await db
              .insert(schema.mediaObjects)
              .values({
                objectKey,
                width,
                height,
                mimeType,
                byteSize: buffer.length,
                altId,
                altEn,
                lifecycle: 'active'
              })
              .returning({ id: schema.mediaObjects.id })
            mediaId = inserted.id
          }

          return {
            status: 'success',
            message: 'Gambar konten landing page berhasil diunggah!',
            media: {
              id: mediaId,
              reference: objectKey,
              width,
              height,
              alt: {
                id: altId,
                en: altEn
              }
            }
          }
        } catch (err: any) {
          set.status = 500
          return {
            status: 'error',
            message: err?.message || 'Gagal mengunggah gambar konten landing page.'
          }
        }
      },
      {
        requireRole: ['admin'],
        body: t.Object({
          file: t.File(),
          sectionKey: t.Optional(t.String()),
          itemPosition: t.Optional(t.Numeric()),
          slug: t.Optional(t.String()),
          name: t.Optional(t.String()),
          altId: t.Optional(t.String()),
          altEn: t.Optional(t.String()),
          width: t.Optional(t.Numeric()),
          height: t.Optional(t.Numeric())
        }),
        detail: {
          tags: ['Landing CMS'],
          summary: 'Upload landing section or item image',
          description: 'Uploads, analyzes dimensions, and registers media object for landing content.'
        }
      }
    )
    .post(
      '/api/admin/landing/upload-highlight-media',
      async ({ body, set }: any) => {
        try {
          const file = body.file
          if (!file) {
            set.status = 400
            return { status: 'badRequest', message: 'File media highlight wajib diunggah.' }
          }

          const maxVideoMB = Math.round(HIGHLIGHT_VIDEO_MAX_BYTES / (1024 * 1024))

          if (file.size > HIGHLIGHT_VIDEO_MAX_BYTES) {
            set.status = 413
            const sizeMB = (file.size / (1024 * 1024)).toFixed(2)
            return {
              status: 'payloadTooLarge',
              message: `Ukuran file (${sizeMB} MB) melebihi batas maksimal ${maxVideoMB} MB untuk media highlight.`,
            }
          }

          const arrayBuffer = await file.arrayBuffer()
          const buffer = Buffer.from(arrayBuffer)
          if (buffer.length > HIGHLIGHT_VIDEO_MAX_BYTES) {
            set.status = 413
            const sizeMB = (buffer.length / (1024 * 1024)).toFixed(2)
            return {
              status: 'payloadTooLarge',
              message: `Ukuran file (${sizeMB} MB) melebihi batas maksimal ${maxVideoMB} MB untuk media highlight.`,
            }
          }

          const detectedImage = extractImageDimensions(buffer)
          const detectedVideo = detectedImage ? null : extractVideoMetadata(buffer)

          let width: number
          let height: number
          let mimeType: string
          let ext: string
          let kind: 'image' | 'video'

          if (detectedImage) {
            if (buffer.length > LANDING_IMAGE_MAX_BYTES) {
              set.status = 413
              const sizeMB = (buffer.length / (1024 * 1024)).toFixed(2)
              return {
                status: 'payloadTooLarge',
                message: `Ukuran file gambar (${sizeMB} MB) melebihi batas maksimal 5 MB.`,
              }
            }
            width = detectedImage.width || clampHighlightDimension(body.width, 1200)
            height = detectedImage.height || clampHighlightDimension(body.height, 800)
            mimeType = detectedImage.mimeType
            ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/jpeg' ? 'jpg' : 'webp'
            kind = 'image'
          } else if (detectedVideo) {
            if (buffer.length > HIGHLIGHT_VIDEO_MAX_BYTES) {
              set.status = 413
              const sizeMB = (buffer.length / (1024 * 1024)).toFixed(2)
              return {
                status: 'payloadTooLarge',
                message: `Ukuran file video (${sizeMB} MB) melebihi batas maksimal ${maxVideoMB} MB. Gunakan video pendek yang ringan.`,
              }
            }
            const duration = detectedVideo.durationSeconds ?? (body.durationSeconds !== undefined ? Number(body.durationSeconds) : undefined)
            if (duration !== undefined && Number.isFinite(duration) && duration > HIGHLIGHT_VIDEO_MAX_DURATION_SECONDS) {
              set.status = 400
              return {
                status: 'badRequest',
                message: 'Durasi video melebihi batas maksimal 30 detik untuk highlight beranda.',
              }
            }
            width = detectedVideo.width && detectedVideo.width > 0
              ? clampHighlightDimension(detectedVideo.width, 1280)
              : clampHighlightDimension(body.width, 1280)
            height = detectedVideo.height && detectedVideo.height > 0
              ? clampHighlightDimension(detectedVideo.height, 720)
              : clampHighlightDimension(body.height, 720)
            mimeType = detectedVideo.mimeType
            ext = detectedVideo.ext
            kind = 'video'
          } else {
            set.status = 400
            return {
              status: 'badRequest',
              message: 'File harus berupa gambar (WebP, PNG, JPG) atau video ringkas (MP4, WebM) yang valid.',
            }
          }

          const safeSlug = resolveLandingMediaSlug(body)
          const filename = buildVersionedMediaFilename(safeSlug, ext)
          const objectKey = `media/landing/${filename}`

          await saveMediaFile({
            subDir: 'landing',
            filename,
            buffer,
          })

          void sweepAbandonedVersionedMedia(db)

          const altId = body.altId || (kind === 'video'
            ? `Video ${body.sectionKey || 'highlight'} Attentive.id`
            : `Gambar ${body.sectionKey || 'landing'} Attentive.id`)
          const altEn = body.altEn || (kind === 'video'
            ? `Attentive.id ${body.sectionKey || 'highlight'} video`
            : `Attentive.id ${body.sectionKey || 'landing'} illustration`)

          const existing = await db
            .select({ id: schema.mediaObjects.id })
            .from(schema.mediaObjects)
            .where(eq(schema.mediaObjects.objectKey, objectKey))
            .limit(1)

          let mediaId: string
          if (existing.length > 0) {
            await db
              .update(schema.mediaObjects)
              .set({
                width,
                height,
                mimeType,
                byteSize: buffer.length,
                altId,
                altEn,
                lifecycle: 'active',
                updatedAt: new Date().toISOString(),
              })
              .where(eq(schema.mediaObjects.id, existing[0].id))
            mediaId = existing[0].id
          } else {
            const [inserted] = await db
              .insert(schema.mediaObjects)
              .values({
                objectKey,
                width,
                height,
                mimeType,
                byteSize: buffer.length,
                altId,
                altEn,
                lifecycle: 'active',
              })
              .returning({ id: schema.mediaObjects.id })
            mediaId = inserted.id
          }

          return {
            status: 'success',
            message: kind === 'video' ? 'Video highlight berhasil diunggah!' : 'Gambar highlight berhasil diunggah!',
            media: {
              id: mediaId,
              reference: objectKey,
              width,
              height,
              mimeType,
              kind,
              alt: {
                id: altId,
                en: altEn,
              },
            },
          }
        } catch (err: any) {
          set.status = 500
          return {
            status: 'error',
            message: err?.message || 'Gagal mengunggah media highlight landing page.',
          }
        }
      },
      {
        requireRole: ['admin'],
        body: t.Object({
          file: t.File(),
          sectionKey: t.Optional(t.String()),
          itemPosition: t.Optional(t.Numeric()),
          slug: t.Optional(t.String()),
          name: t.Optional(t.String()),
          altId: t.Optional(t.String()),
          altEn: t.Optional(t.String()),
          width: t.Optional(t.Numeric()),
          height: t.Optional(t.Numeric()),
          durationSeconds: t.Optional(t.Numeric()),
        }),
        detail: {
          tags: ['Landing CMS'],
          summary: 'Upload highlight image or lightweight video',
          description: 'Uploads, verifies binary headers, checks limits, and registers image or short video media for hero highlights.',
        },
      }
    )
}
