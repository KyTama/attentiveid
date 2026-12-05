import { afterAll, describe, expect, it } from 'bun:test'
import fs from 'fs'
import path from 'path'
import { Elysia } from 'elysia'
import type { UserDto } from '@attentiveid/shared'
import { createTokenService } from '../security/token-service'
import { createLandingCmsRoutes } from './landing-cms'

const testJwtSecret = 'test-secret-key-must-be-at-least-32-bytes-long-for-hmac-sha256-security'

const adminUser: UserDto = {
  id: 'user-admin-001',
  email: 'admin@attentive.id',
  name: 'Admin User',
  role: 'admin',
  status: 'active',
  psychologistId: null,
  lastLoginAt: '2026-09-10T10:00:00Z',
  createdAt: '2026-09-01T00:00:00Z',
  updatedAt: '2026-09-10T10:00:00Z',
}

const psychologistUser: UserDto = {
  id: 'user-psych-001',
  email: 'psychologist@attentive.id',
  name: 'Dr. Syazka',
  role: 'psychologist',
  status: 'active',
  psychologistId: 'syazka-001',
  lastLoginAt: null,
  createdAt: '2026-09-01T00:00:00Z',
  updatedAt: '2026-09-01T00:00:00Z',
}

const usersDb = new Map<string, UserDto>([
  [adminUser.id, adminUser],
  [psychologistUser.id, psychologistUser],
])

const tokenService = createTokenService({ jwtSecret: testJwtSecret })
const userRepository = {
  findById: async (id: string) => usersDb.get(id) ?? null,
}

// A tiny but real WebP header (VP8X) of the given size: uploads must be real images now.
const makeWebp = (width: number, height: number) => {
  const bytes = new Uint8Array(32)
  bytes.set([0x52, 0x49, 0x46, 0x46], 0) // RIFF
  bytes.set([24, 0, 0, 0], 4)
  bytes.set([0x57, 0x45, 0x42, 0x50], 8) // WEBP
  bytes.set([0x56, 0x50, 0x38, 0x58], 12) // VP8X
  bytes.set([10, 0, 0, 0], 16)
  const w = width - 1
  const h = height - 1
  bytes.set([w & 255, (w >> 8) & 255, (w >> 16) & 255], 24)
  bytes.set([h & 255, (h >> 8) & 255, (h >> 16) & 255], 27)
  return bytes
}

describe('landing CMS API routes (/api/admin/landing)', () => {
  const mockDb: any = {
    select: () => ({
      from: () => ({
        where: () => ({
          limit: async () => []
        })
      })
    }),
    insert: () => ({
      values: () => ({
        returning: async () => [{ id: 'mock-media-id-1' }]
      })
    }),
    update: () => ({
      set: () => ({
        where: async () => []
      })
    })
  }

  const app = new Elysia().use(
    createLandingCmsRoutes({
      tokenService,
      userRepository,
      db: mockDb,
    })
  )

  it('GET /api/admin/landing denies unauthenticated request with 401', async () => {
    const res = await app.handle(new Request('http://localhost/api/admin/landing'))
    expect(res.status).toBe(401)
  })

  it('GET /api/admin/landing denies psychologist role with 403 Forbidden', async () => {
    const { accessToken } = tokenService.issueAccessToken(psychologistUser)
    const res = await app.handle(
      new Request('http://localhost/api/admin/landing', {
        headers: { Authorization: `Bearer ${accessToken}` },
      })
    )
    expect(res.status).toBe(403)
  })

  it('GET /api/admin/landing allows admin user', async () => {
    const { accessToken } = tokenService.issueAccessToken(adminUser)
    const res = await app.handle(
      new Request('http://localhost/api/admin/landing', {
        headers: { Authorization: `Bearer ${accessToken}` },
      })
    )
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.status).toBe('success')
  })

  it('POST /api/admin/landing/publish requires admin role', async () => {
    const { accessToken: psychToken } = tokenService.issueAccessToken(psychologistUser)
    const psychRes = await app.handle(
      new Request('http://localhost/api/admin/landing/publish', {
        method: 'POST',
        headers: { Authorization: `Bearer ${psychToken}` },
      })
    )
    expect(psychRes.status).toBe(403)

    const { accessToken: adminToken } = tokenService.issueAccessToken(adminUser)
    const adminRes = await app.handle(
      new Request('http://localhost/api/admin/landing/publish', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      })
    )
    expect(adminRes.status).toBe(200)
  })

  it('POST /api/admin/landing/publish invokes contentTransitions.publishLandingDraft or publishLandingRevision', async () => {
    let publishCalled = false
    let draftCreated = false

    const appWithTransitions = new Elysia().use(
      createLandingCmsRoutes({
        tokenService,
        userRepository,
        db: mockDb,
        contentTransitions: {
          createLandingDraft: async () => {
            draftCreated = true
            return { id: 'draft-uuid-1' }
          },
          publishLandingDraft: async (_cap: any, revisionId?: string) => {
            publishCalled = true
            expect(revisionId).toBe('draft-uuid-1')
          }
        }
      })
    )

    const localized = (value: string) => ({ id: `${value} ID`, en: `${value} EN` });
    const repeater = (prefix: string) => Array.from({ length: 3 }, (_, position) => ({
      id: `${prefix}-${position}`,
      position,
      title: localized(`${prefix} title ${position}`),
      description: localized(`${prefix} description ${position}`)
    }));
    const validLandingContent = {
      sections: [
        { key: 'hero', visible: true, headline: localized('Hero'), description: localized('Hero description'), primaryCta: localized('Start'), secondaryCta: localized('Explore'), items: repeater('metric') },
        { key: 'supportExplorer', visible: true, headline: localized('Support'), description: localized('Support description'), items: repeater('support') },
        { key: 'carePromise', visible: true, headline: localized('Promise'), description: localized('Promise description'), items: repeater('promise') },
        { key: 'featuredPsychologists', visible: true, headline: localized('Featured'), description: localized('Featured description') },
        { key: 'careJourney', visible: true, headline: localized('Journey'), description: localized('Journey description'), items: repeater('journey') },
        { key: 'clientStories', visible: true, headline: localized('Stories'), description: localized('Stories description'), items: repeater('stories') },
        { key: 'consultationReassurance', visible: true, headline: localized('Reassurance'), description: localized('Reassurance description'), sessionLabel: localized('Session label'), price: localized('Price'), priceUnit: localized('Price unit'), primaryCta: localized('Ask about pricing') },
        { key: 'frequentlyAskedQuestions', visible: true, headline: localized('FAQ'), description: localized('FAQ description'), items: repeater('faq') },
        { key: 'closingInvitation', visible: true, headline: localized('Closing'), description: localized('Closing description'), primaryCta: localized('Contact'), contact: localized('WhatsApp') }
      ]
    };

    const { accessToken } = tokenService.issueAccessToken(adminUser)
    const res = await appWithTransitions.handle(
      new Request('http://localhost/api/admin/landing/publish', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(validLandingContent)
      })
    )
    expect(res.status).toBe(200)
    expect(draftCreated).toBe(true)
    expect(publishCalled).toBe(true)
  })

  it('POST /api/admin/landing/publish rejects invalid wrapped { content } payload with 400 and never publishes stale draft', async () => {
    let publishCalled = false
    let draftCreated = false
    const appWithTransitions = new Elysia().use(
      createLandingCmsRoutes({
        tokenService,
        userRepository,
        db: mockDb,
        contentTransitions: {
          createLandingDraft: async () => {
            draftCreated = true
            return { id: 'should-not-create' }
          },
          publishLandingDraft: async () => {
            publishCalled = true
          },
        },
      })
    )

    const { accessToken } = tokenService.issueAccessToken(adminUser)
    const res = await appWithTransitions.handle(
      new Request('http://localhost/api/admin/landing/publish', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ content: { sections: [] } }),
      })
    )
    expect(res.status).toBe(400)
    const json = await res.json()
    expect(json.status).toBe('badRequest')
    expect(Array.isArray(json.errors)).toBe(true)
    expect(draftCreated).toBe(false)
    expect(publishCalled).toBe(false)
  })

  it('PUT /api/admin/landing/draft returns structured 400 field errors on invalid input', async () => {
    const appWithDraft = new Elysia().use(
      createLandingCmsRoutes({
        tokenService,
        userRepository,
        db: mockDb,
      })
    )
    const { accessToken } = tokenService.issueAccessToken(adminUser)
    const res = await appWithDraft.handle(
      new Request('http://localhost/api/admin/landing/draft', {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ sections: [] }),
      })
    )
    expect(res.status).toBe(400)
    const json = await res.json()
    expect(json.status).toBe('badRequest')
    expect(json.message).toContain('Validasi gagal')
    expect(Array.isArray(json.errors)).toBe(true)
  })

  it('POST /api/admin/landing/preview saves draft and issues capability token for admin', async () => {
    let issuedForRevision = ''
    const appWithPreview = new Elysia().use(
      createLandingCmsRoutes({
        tokenService,
        userRepository,
        db: mockDb,
        contentTransitions: {
          createLandingDraft: async (_cap: any, content: any) => ({
            id: 'draft-preview-1',
            revisionNumber: 9,
            content,
          }),
        },
        previewCapabilities: {
          issue: async (_cap: any, revId: string) => {
            issuedForRevision = revId
            return { token: 'v1.preview.token', expiresAt: '2026-11-13T13:00:00.000Z' }
          },
        },
      })
    )

    const localized = (value: string) => ({ id: `${value} ID`, en: `${value} EN` })
    const repeater = (prefix: string) => Array.from({ length: 3 }, (_, position) => ({
      id: `${prefix}-${position}`,
      position,
      title: localized(`${prefix} title ${position}`),
      description: localized(`${prefix} description ${position}`),
    }))
    const payload = {
      sections: [
        { key: 'hero', visible: true, headline: localized('Hero'), description: localized('Hero desc'), primaryCta: localized('Start'), secondaryCta: localized('Explore'), items: repeater('metric') },
        { key: 'supportExplorer', visible: true, headline: localized('Support'), description: localized('Support desc'), items: repeater('support') },
        { key: 'carePromise', visible: true, headline: localized('Promise'), description: localized('Promise desc'), items: repeater('promise') },
        { key: 'featuredPsychologists', visible: true, headline: localized('Featured'), description: localized('Featured desc') },
        { key: 'careJourney', visible: true, headline: localized('Journey'), description: localized('Journey desc'), items: repeater('journey') },
        { key: 'clientStories', visible: true, headline: localized('Stories'), description: localized('Stories desc'), items: repeater('stories') },
        { key: 'consultationReassurance', visible: true, headline: localized('Reassurance'), description: localized('Reassurance desc'), sessionLabel: localized('Session'), price: localized('Price'), priceUnit: localized('Unit'), primaryCta: localized('Book') },
        { key: 'frequentlyAskedQuestions', visible: true, headline: localized('FAQ'), description: localized('FAQ desc'), items: repeater('faq') },
        { key: 'closingInvitation', visible: true, headline: localized('Closing'), description: localized('Closing desc'), primaryCta: localized('Contact'), contact: localized('WhatsApp') },
      ],
    }

    const { accessToken } = tokenService.issueAccessToken(adminUser)
    const res = await appWithPreview.handle(
      new Request('http://localhost/api/admin/landing/preview', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      })
    )
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.status).toBe('success')
    expect(json.capability).toBe('v1.preview.token')
    expect(issuedForRevision).toBe('draft-preview-1')
  })

  it('PUT /api/admin/landing/draft saves draft revision and handles consecutive saves', async () => {
    let draftCallCount = 0
    const appWithDraft = new Elysia().use(
      createLandingCmsRoutes({
        tokenService,
        userRepository,
        db: mockDb,
        contentTransitions: {
          createLandingDraft: async (_cap: any, content: any) => {
            draftCallCount++
            return { id: `draft-rev-${draftCallCount}`, revisionNumber: draftCallCount + 1 }
          }
        }
      })
    )

    const localized = (value: string) => ({ id: `${value} ID`, en: `${value} EN` });
    const repeater = (prefix: string) => Array.from({ length: 3 }, (_, position) => ({
      id: `${prefix}-${position}`,
      position,
      title: localized(`${prefix} title ${position}`),
      description: localized(`${prefix} description ${position}`)
    }));
    const payload = {
      sections: [
        { key: 'hero', visible: true, headline: localized('Hero'), description: localized('Hero description'), primaryCta: localized('Start'), secondaryCta: localized('Explore'), items: repeater('metric') },
        { key: 'supportExplorer', visible: true, headline: localized('Support'), description: localized('Support description'), items: repeater('support') },
        { key: 'carePromise', visible: true, headline: localized('Promise'), description: localized('Promise description'), items: repeater('promise') },
        { key: 'featuredPsychologists', visible: true, headline: localized('Featured'), description: localized('Featured description') },
        { key: 'careJourney', visible: true, headline: localized('Journey'), description: localized('Journey description'), items: repeater('journey') },
        { key: 'clientStories', visible: true, headline: localized('Stories'), description: localized('Stories description'), items: repeater('stories') },
        { key: 'consultationReassurance', visible: true, headline: localized('Reassurance'), description: localized('Reassurance description'), sessionLabel: localized('Session label'), price: localized('Price'), priceUnit: localized('Price unit'), primaryCta: localized('Ask about pricing') },
        { key: 'frequentlyAskedQuestions', visible: true, headline: localized('FAQ'), description: localized('FAQ description'), items: repeater('faq') },
        { key: 'closingInvitation', visible: true, headline: localized('Closing'), description: localized('Closing description'), primaryCta: localized('Contact'), contact: localized('WhatsApp') }
      ]
    };

    const { accessToken } = tokenService.issueAccessToken(adminUser)

    // First save
    const res1 = await appWithDraft.handle(
      new Request('http://localhost/api/admin/landing/draft', {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      })
    )
    expect(res1.status).toBe(200)
    const json1 = await res1.json()
    expect(json1.status).toBe('success')
    expect(json1.revision.id).toBe('draft-rev-1')

    // Second save (simulates consecutive edit without publishing)
    const res2 = await appWithDraft.handle(
      new Request('http://localhost/api/admin/landing/draft', {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      })
    )
    expect(res2.status).toBe(200)
    const json2 = await res2.json()
    expect(json2.status).toBe('success')
    expect(json2.revision.id).toBe('draft-rev-2')
    expect(draftCallCount).toBe(2)
  })

  it('POST /api/admin/landing/upload-image uploads image and returns media reference', async () => {
    const { accessToken } = tokenService.issueAccessToken(adminUser)
    const formData = new FormData()
    const mockFile = new File([makeWebp(1600, 900)], 'hero.webp', { type: 'image/webp' })
    formData.append('file', mockFile)
    formData.append('sectionKey', 'hero')
    formData.append('slug', 'consultation-hero')
    formData.append('width', '1600')
    formData.append('height', '900')

    const res = await app.handle(
      new Request('http://localhost/api/admin/landing/upload-image', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
        body: formData,
      })
    )
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.status).toBe('success')
    expect(json.media.reference).toMatch(/^media\/landing\/consultation-hero-[a-z0-9-]+\.webp$/)
    expect(json.media.width).toBe(1600)
    expect(json.media.height).toBe(900)

    // Consecutive replacement for the same section/slug must produce a distinct URL so cached media is never stale
    const formData2 = new FormData()
    formData2.append('file', new File([makeWebp(1600, 900)], 'hero-2.webp', { type: 'image/webp' }))
    formData2.append('sectionKey', 'hero')
    formData2.append('slug', 'consultation-hero')
    formData2.append('width', '1600')
    formData2.append('height', '900')

    const res2 = await app.handle(
      new Request('http://localhost/api/admin/landing/upload-image', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
        body: formData2,
      })
    )
    expect(res2.status).toBe(200)
    const json2 = await res2.json()
    expect(json2.media.reference).toMatch(/^media\/landing\/consultation-hero-[a-z0-9-]+\.webp$/)
    expect(json2.media.reference).not.toBe(json.media.reference)
  })

  it('POST /api/admin/landing/upload-image rejects a file that only claims to be an image', async () => {
    const { accessToken } = tokenService.issueAccessToken(adminUser)
    const formData = new FormData()
    formData.append('file', new File(['<script>alert(1)</script>'], 'evil.webp', { type: 'image/webp' }))
    const res = await app.handle(
      new Request('http://localhost/api/admin/landing/upload-image', {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
        body: formData,
      })
    )
    expect(res.status).toBe(400)
  })

  it('POST /api/admin/landing/upload-image rejects file larger than 5 MB with 413', async () => {
    const { accessToken } = tokenService.issueAccessToken(adminUser)
    const formData = new FormData()
    const largeBuffer = new Uint8Array(6 * 1024 * 1024)
    const largeFile = new File([largeBuffer], 'giant-hero.webp', { type: 'image/webp' })
    formData.append('file', largeFile)

    const res = await app.handle(
      new Request('http://localhost/api/admin/landing/upload-image', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
        body: formData,
      })
    )
    expect(res.status).toBe(413)
    const json = await res.json()
    expect(json.message).toContain('5 MB')
  })

  it('POST /api/admin/landing/publish uses atomic saveAndPublishLandingContent and maps Postgres 23505 to 409', async () => {
    let atomicCalled = false
    const localized = (value: string) => ({ id: `${value} ID`, en: `${value} EN` })
    const repeater = (prefix: string) => Array.from({ length: 3 }, (_, position) => ({
      id: `${prefix}-${position}`,
      position,
      title: localized(`${prefix} title ${position}`),
      description: localized(`${prefix} description ${position}`),
    }))
    const validLandingContent = {
      sections: [
        { key: 'hero', visible: true, headline: localized('Hero'), description: localized('Hero desc'), primaryCta: localized('Start'), secondaryCta: localized('Explore'), items: repeater('metric') },
        { key: 'supportExplorer', visible: true, headline: localized('Support'), description: localized('Support desc'), items: repeater('support') },
        { key: 'carePromise', visible: true, headline: localized('Promise'), description: localized('Promise desc'), items: repeater('promise') },
        { key: 'featuredPsychologists', visible: true, headline: localized('Featured'), description: localized('Featured desc') },
        { key: 'careJourney', visible: true, headline: localized('Journey'), description: localized('Journey desc'), items: repeater('journey') },
        { key: 'clientStories', visible: true, headline: localized('Stories'), description: localized('Stories desc'), items: repeater('stories') },
        { key: 'consultationReassurance', visible: true, headline: localized('Reassurance'), description: localized('Reassurance desc'), sessionLabel: localized('Session'), price: localized('Price'), priceUnit: localized('Unit'), primaryCta: localized('Book') },
        { key: 'frequentlyAskedQuestions', visible: true, headline: localized('FAQ'), description: localized('FAQ desc'), items: repeater('faq') },
        { key: 'closingInvitation', visible: true, headline: localized('Closing'), description: localized('Closing desc'), primaryCta: localized('Contact'), contact: localized('WhatsApp') },
      ],
    }

    const appAtomic = new Elysia().use(
      createLandingCmsRoutes({
        tokenService,
        userRepository,
        db: mockDb,
        contentTransitions: {
          saveAndPublishLandingContent: async (_cap: any, content: any) => {
            atomicCalled = true
            return { id: 'atomic-rev-1', content }
          },
        },
      })
    )
    const { accessToken } = tokenService.issueAccessToken(adminUser)
    const okRes = await appAtomic.handle(
      new Request('http://localhost/api/admin/landing/publish', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(validLandingContent),
      })
    )
    expect(okRes.status).toBe(200)
    expect(atomicCalled).toBe(true)
    const okJson = await okRes.json()
    expect(okJson.revisionId).toBe('atomic-rev-1')

    const appConflict = new Elysia().use(
      createLandingCmsRoutes({
        tokenService,
        userRepository,
        db: mockDb,
        contentTransitions: {
          saveAndPublishLandingContent: async () => {
            const err: any = new Error('duplicate key value violates unique constraint "landing_revisions_one_draft_per_aggregate"')
            err.code = '23505'
            throw err
          },
        },
      })
    )
    const conflictRes = await appConflict.handle(
      new Request('http://localhost/api/admin/landing/publish', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(validLandingContent),
      })
    )
    expect(conflictRes.status).toBe(409)
    const conflictJson = await conflictRes.json()
    expect(conflictJson.message).toContain('konflik')
  })

  afterAll(() => {
    for (const rootCandidate of [process.cwd(), path.resolve(import.meta.dir, '../../../..')]) {
      for (const relDir of ['apps/web/public/media/landing', 'apps/web/dist/media/landing']) {
        const dir = path.resolve(rootCandidate, relDir)
        if (!fs.existsSync(dir)) continue
        for (const entry of fs.readdirSync(dir)) {
          if (entry.startsWith('consultation-hero') && entry.endsWith('.webp')) {
            fs.unlinkSync(path.join(dir, entry))
          }
        }
      }
    }
  })
})

describe('a custom account with testimonials only', () => {
  const localized = (value: string) => ({ id: `${value} ID`, en: `${value} EN` })
  const repeater = (prefix: string) => Array.from({ length: 3 }, (_, position) => ({
    id: `${prefix}-${position}`, position, title: localized(`${prefix} title ${position}`), description: localized(`${prefix} description ${position}`),
  }))
  const block = (key: string, extra: Record<string, unknown> = {}) => ({ key, visible: true, headline: localized(key), description: localized(`${key} text`), ...extra })
  const content = {
    sections: [
      block('hero', { primaryCta: localized('Start'), secondaryCta: localized('Explore'), items: repeater('metric') }),
      block('supportExplorer', { items: repeater('support') }),
      block('carePromise', { items: repeater('promise') }),
      block('featuredPsychologists'),
      block('careJourney', { items: repeater('journey') }),
      block('clientStories', { items: repeater('stories') }),
      block('consultationReassurance', { sessionLabel: localized('Session'), price: localized('Price'), priceUnit: localized('Unit'), primaryCta: localized('Ask') }),
      block('frequentlyAskedQuestions', { items: repeater('faq') }),
      block('closingInvitation', { primaryCta: localized('Contact'), contact: localized('WhatsApp') }),
    ],
  }

  it('changes that section and nothing else, on both save and publish', async () => {
    const custom: UserDto = { ...adminUser, id: 'user-custom-001', role: 'custom', permissions: { testimonials: 'RU' } }
    const written: any[] = []
    const app = new Elysia().use(createLandingCmsRoutes({
      tokenService,
      userRepository: { findById: async () => custom },
      db: {} as any,
      landingContentRepository: { getDraftOrPublished: async () => content } as any,
      contentTransitions: {
        createLandingDraft: async (_capability: unknown, saved: unknown) => { written.push(saved); return { id: 'draft-1' } },
        saveAndPublishLandingContent: async (_capability: unknown, saved: unknown) => { written.push(saved); return { id: 'live-1' } },
      } as any,
    }))
    const changed = structuredClone(content) as any
    changed.sections[0].headline = localized('Hijacked')
    changed.sections[5].headline = localized('New stories')
    const { accessToken } = tokenService.issueAccessToken(custom)
    for (const [method, path] of [['PUT', 'draft'], ['POST', 'publish']] as const) {
      const response = await app.handle(new Request(`http://localhost/api/admin/landing/${path}`, {
        method, headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify(changed),
      }))
      expect(response.status).toBe(200)
    }
    expect(written).toHaveLength(2)
    for (const saved of written) {
      expect(saved.sections[0].headline).toEqual(localized('hero'))
      expect(saved.sections[5].headline).toEqual(localized('New stories'))
    }
  })
})
