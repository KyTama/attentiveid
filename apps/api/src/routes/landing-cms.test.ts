import { afterAll, afterEach, beforeAll, describe, expect, it } from 'bun:test'
import fs from 'fs'
import path from 'path'
import { Elysia } from 'elysia'
import {
  DEFAULT_LANDING_CONTENT,
  getDefaultLandingSection,
  type UserDto,
} from '@attentiveid/shared'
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

const buildMp4Box = (type: string, payload: Uint8Array) => {
  const out = new Uint8Array(8 + payload.length)
  const view = new DataView(out.buffer)
  view.setUint32(0, out.length, false)
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i)
  out.set(payload, 8)
  return out
}

const makeMp4 = (opts: { brand?: string; width?: number; height?: number; durationSeconds?: number; totalBytes?: number } = {}) => {
  const brand = opts.brand ?? 'isom'
  const ftypPayload = new Uint8Array(12)
  for (let i = 0; i < 4; i++) {
    ftypPayload[i] = brand.charCodeAt(i)
    ftypPayload[8 + i] = brand.charCodeAt(i)
  }
  new DataView(ftypPayload.buffer).setUint32(4, 512, false)
  const ftyp = buildMp4Box('ftyp', ftypPayload)

  const timescale = 1000
  const duration = Math.round((opts.durationSeconds ?? 10) * timescale)
  const mvhdPayload = new Uint8Array(100)
  new DataView(mvhdPayload.buffer).setUint32(12, timescale, false)
  new DataView(mvhdPayload.buffer).setUint32(16, duration, false)
  const mvhd = buildMp4Box('mvhd', mvhdPayload)

  const tkhdPayload = new Uint8Array(84)
  new DataView(tkhdPayload.buffer).setUint32(76, ((opts.width ?? 1280) << 16) >>> 0, false)
  new DataView(tkhdPayload.buffer).setUint32(80, ((opts.height ?? 720) << 16) >>> 0, false)
  const tkhd = buildMp4Box('tkhd', tkhdPayload)
  const trak = buildMp4Box('trak', tkhd)
  const moov = buildMp4Box('moov', new Uint8Array([...mvhd, ...trak]))

  const base = new Uint8Array([...ftyp, ...moov])
  if (!opts.totalBytes || opts.totalBytes <= base.length) return base
  const padded = new Uint8Array(opts.totalBytes)
  padded.set(base, 0)
  return padded
}

const makeWebm = () => {
  const bytes = new Uint8Array(32)
  bytes.set([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x82, 0x84], 0)
  bytes.set([0x77, 0x65, 0x62, 0x6d], 8) // 'webm'
  return bytes
}

describe('landing CMS API routes (/api/admin/landing)', () => {
  const testMediaDir = '/tmp/test-landing-cms-uploads'
  let previousMediaDir: string | undefined
  let didOverrideMediaDir = false

  beforeAll(() => {
    previousMediaDir = process.env.MEDIA_DIR
    if (!previousMediaDir) {
      process.env.MEDIA_DIR = testMediaDir
      didOverrideMediaDir = true
      fs.mkdirSync(testMediaDir, { recursive: true })
    }
  })

  afterEach(() => {
    if (didOverrideMediaDir && fs.existsSync(testMediaDir)) {
      fs.rmSync(testMediaDir, { recursive: true, force: true })
      fs.mkdirSync(testMediaDir, { recursive: true })
    }
  })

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
        headers: {
          Authorization: `Bearer ${adminToken}`,
          'X-Expected-Revision-Id': 'rev-1',
        },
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
        { key: 'closingInvitation', visible: true, headline: localized('Closing'), description: localized('Closing description'), primaryCta: localized('Contact'), contact: localized('WhatsApp') },
        getDefaultLandingSection('ourLocations')
      ],
      sectionOrder: [
        'hero',
        'supportExplorer',
        'carePromise',
        'featuredPsychologists',
        'careJourney',
        'clientStories',
        'ourLocations',
        'consultationReassurance',
        'frequentlyAskedQuestions',
        'closingInvitation'
      ]
    };

    const { accessToken } = tokenService.issueAccessToken(adminUser)
    const res = await appWithTransitions.handle(
      new Request('http://localhost/api/admin/landing/publish', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
          'X-Expected-Revision-Id': 'rev-1',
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
          'X-Expected-Revision-Id': 'rev-1',
        },
        body: JSON.stringify({ content: { sections: [] } }),
      })
    )
    expect(res.status).toBe(400)
    const json = await res.json()
    expect(json.status).toBe('badRequest')
    expect(Array.isArray(json.errors)).toBe(true)
    expect(Array.isArray(json.issues)).toBe(true)
    expect(draftCreated).toBe(false)
    expect(publishCalled).toBe(false)
  })

  it('PUT /api/admin/landing/draft returns structured 400 field errors and issues on invalid input', async () => {
    const appWithDraft = new Elysia().use(
      createLandingCmsRoutes({
        tokenService,
        userRepository,
        db: mockDb,
      })
    )
    const { accessToken } = tokenService.issueAccessToken(adminUser)
    const invalidPayload = structuredClone(DEFAULT_LANDING_CONTENT)
    invalidPayload.sections[0].headline.id = ''
    const res = await appWithDraft.handle(
      new Request('http://localhost/api/admin/landing/draft', {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
          'X-Expected-Revision-Id': 'rev-1',
        },
        body: JSON.stringify(invalidPayload),
      })
    )
    expect(res.status).toBe(400)
    const json = await res.json()
    expect(json.status).toBe('badRequest')
    expect(json.message).toContain('Validasi gagal')
    expect(Array.isArray(json.errors)).toBe(true)
    expect(Array.isArray(json.issues)).toBe(true)
    expect(json.issues[0]).toMatchObject({
      sectionKey: 'hero',
      heroSubTab: 'copy',
      fieldPath: 'headline',
      locale: 'id',
    })
  })

  it('POST /api/admin/landing/preview returns structured 400 issues on invalid payload', async () => {
    const appWithPreview = new Elysia().use(
      createLandingCmsRoutes({
        tokenService,
        userRepository,
        db: mockDb,
        previewCapabilities: {
          issue: async () => ({ token: 'unused', expiresAt: '2026-11-13T13:00:00.000Z' }),
        },
      })
    )
    const { accessToken } = tokenService.issueAccessToken(adminUser)
    const invalidPayload = structuredClone(DEFAULT_LANDING_CONTENT)
    invalidPayload.sections[9].branches[0]!.name.en = ''
    const res = await appWithPreview.handle(
      new Request('http://localhost/api/admin/landing/preview', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
          'X-Expected-Revision-Id': 'rev-1',
        },
        body: JSON.stringify(invalidPayload),
      })
    )
    expect(res.status).toBe(400)
    const json = await res.json()
    expect(json.status).toBe('badRequest')
    expect(Array.isArray(json.issues)).toBe(true)
    expect(json.issues[0]).toMatchObject({
      sectionKey: 'ourLocations',
      fieldPath: 'branches.0.name',
      itemIndex: 0,
      locale: 'en',
    })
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
        getDefaultLandingSection('ourLocations'),
      ],
    }

    const { accessToken } = tokenService.issueAccessToken(adminUser)
    const res = await appWithPreview.handle(
      new Request('http://localhost/api/admin/landing/preview', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
          'X-Expected-Revision-Id': 'rev-1',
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
        { key: 'closingInvitation', visible: true, headline: localized('Closing'), description: localized('Closing description'), primaryCta: localized('Contact'), contact: localized('WhatsApp') },
        getDefaultLandingSection('ourLocations')
      ],
      sectionOrder: [
        'hero',
        'supportExplorer',
        'carePromise',
        'featuredPsychologists',
        'careJourney',
        'clientStories',
        'ourLocations',
        'consultationReassurance',
        'frequentlyAskedQuestions',
        'closingInvitation'
      ]
    };

    const { accessToken } = tokenService.issueAccessToken(adminUser)

    // First save
    const res1 = await appWithDraft.handle(
      new Request('http://localhost/api/admin/landing/draft', {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
          'X-Expected-Revision-Id': 'rev-1',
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
          'Content-Type': 'application/json',
          'X-Expected-Revision-Id': json1.currentRevisionId,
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
        getDefaultLandingSection('ourLocations'),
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
          'X-Expected-Revision-Id': 'rev-1',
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
          'X-Expected-Revision-Id': 'rev-1',
        },
        body: JSON.stringify(validLandingContent),
      })
    )
    expect(conflictRes.status).toBe(409)
    const conflictJson = await conflictRes.json()
    expect(conflictJson.message).toContain('konflik')
  })

  it('POST /api/admin/landing/upload-highlight-media accepts valid MP4, WebM, and WebP <= 5 MB', async () => {
    const { accessToken } = tokenService.issueAccessToken(adminUser)

    // Valid MP4 with moov/mvhd/tkhd metadata
    const mp4Form = new FormData()
    mp4Form.append('file', new File([makeMp4({ width: 1080, height: 1920, durationSeconds: 12 })], 'clip.mp4', { type: 'video/mp4' }))
    mp4Form.append('sectionKey', 'hero')
    mp4Form.append('slug', 'highlight-test-clip')

    const mp4Res = await app.handle(
      new Request('http://localhost/api/admin/landing/upload-highlight-media', {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
        body: mp4Form,
      })
    )
    expect(mp4Res.status).toBe(200)
    const mp4Json = await mp4Res.json()
    expect(mp4Json.status).toBe('success')
    expect(mp4Json.media.reference).toMatch(/^media\/landing\/highlight-test-clip-[a-z0-9-]+\.mp4$/)
    expect(mp4Json.media.mimeType).toBe('video/mp4')
    expect(mp4Json.media.kind).toBe('video')
    expect(mp4Json.media.width).toBe(1080)
    expect(mp4Json.media.height).toBe(1920)

    // Valid WebM with form width/height fallback
    const webmForm = new FormData()
    webmForm.append('file', new File([makeWebm()], 'clip.webm', { type: 'video/webm' }))
    webmForm.append('sectionKey', 'hero')
    webmForm.append('slug', 'highlight-test-clip')
    webmForm.append('width', '960')
    webmForm.append('height', '540')

    const webmRes = await app.handle(
      new Request('http://localhost/api/admin/landing/upload-highlight-media', {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
        body: webmForm,
      })
    )
    expect(webmRes.status).toBe(200)
    const webmJson = await webmRes.json()
    expect(webmJson.media.reference).toMatch(/^media\/landing\/highlight-test-clip-[a-z0-9-]+\.webm$/)
    expect(webmJson.media.mimeType).toBe('video/webm')
    expect(webmJson.media.kind).toBe('video')
    expect(webmJson.media.width).toBe(960)
    expect(webmJson.media.height).toBe(540)

    // Valid WebP image <= 5 MB
    const webpForm = new FormData()
    webpForm.append('file', new File([makeWebp(1600, 900)], 'photo.webp', { type: 'image/webp' }))
    webpForm.append('sectionKey', 'hero')
    webpForm.append('slug', 'highlight-test-clip')

    const webpRes = await app.handle(
      new Request('http://localhost/api/admin/landing/upload-highlight-media', {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
        body: webpForm,
      })
    )
    expect(webpRes.status).toBe(200)
    const webpJson = await webpRes.json()
    expect(webpJson.media.reference).toMatch(/^media\/landing\/highlight-test-clip-[a-z0-9-]+\.webp$/)
    expect(webpJson.media.mimeType).toBe('image/webp')
    expect(webpJson.media.kind).toBe('image')
    expect(webpJson.media.width).toBe(1600)
    expect(webpJson.media.height).toBe(900)
  })

  it('POST /api/admin/landing/upload-highlight-media enforces 5 MB image cap, 16 MB video cap, 30s duration cap, and binary magic bytes', async () => {
    const { accessToken } = tokenService.issueAccessToken(adminUser)

    // Image > 5 MB -> 413
    const bigWebp = new Uint8Array(6 * 1024 * 1024)
    bigWebp.set(makeWebp(1600, 900), 0)
    const bigImageForm = new FormData()
    bigImageForm.append('file', new File([bigWebp], 'huge.webp', { type: 'image/webp' }))
    const bigImageRes = await app.handle(
      new Request('http://localhost/api/admin/landing/upload-highlight-media', {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
        body: bigImageForm,
      })
    )
    expect(bigImageRes.status).toBe(413)
    expect((await bigImageRes.json()).message).toContain('5 MB')

    // Valid 12 MB MP4 (between 10 MB soft-warn and 16 MB hard cap) -> 200
    const twelveMbForm = new FormData()
    twelveMbForm.append('file', new File([makeMp4({ totalBytes: 12 * 1024 * 1024, durationSeconds: 15 })], 'medium.mp4', { type: 'video/mp4' }))
    twelveMbForm.append('sectionKey', 'hero')
    twelveMbForm.append('slug', 'highlight-test-clip')
    const twelveMbRes = await app.handle(
      new Request('http://localhost/api/admin/landing/upload-highlight-media', {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
        body: twelveMbForm,
      })
    )
    expect(twelveMbRes.status).toBe(200)
    const twelveMbJson = await twelveMbRes.json()
    expect(twelveMbJson.status).toBe('success')
    expect(twelveMbJson.media.kind).toBe('video')

    // Video > 16 MB (17 MB) -> 413
    const bigMp4Form = new FormData()
    bigMp4Form.append('file', new File([makeMp4({ totalBytes: 17 * 1024 * 1024 })], 'huge.mp4', { type: 'video/mp4' }))
    const bigMp4Res = await app.handle(
      new Request('http://localhost/api/admin/landing/upload-highlight-media', {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
        body: bigMp4Form,
      })
    )
    expect(bigMp4Res.status).toBe(413)
    expect((await bigMp4Res.json()).message).toContain('16 MB')

    // Video duration > 30s in mvhd -> 400
    const longMp4Form = new FormData()
    longMp4Form.append('file', new File([makeMp4({ durationSeconds: 31 })], 'long.mp4', { type: 'video/mp4' }))
    const longMp4Res = await app.handle(
      new Request('http://localhost/api/admin/landing/upload-highlight-media', {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
        body: longMp4Form,
      })
    )
    expect(longMp4Res.status).toBe(400)
    expect((await longMp4Res.json()).message).toContain('30 detik')

    // WebM durationSeconds > 30s -> 400
    const longWebmForm = new FormData()
    longWebmForm.append('file', new File([makeWebm()], 'long.webm', { type: 'video/webm' }))
    longWebmForm.append('durationSeconds', '45')
    const longWebmRes = await app.handle(
      new Request('http://localhost/api/admin/landing/upload-highlight-media', {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
        body: longWebmForm,
      })
    )
    expect(longWebmRes.status).toBe(400)
    expect((await longWebmRes.json()).message).toContain('30 detik')

    // Spoofed script claiming video/mp4 -> 400
    const spoofForm = new FormData()
    spoofForm.append('file', new File(['<script>alert(1)</script>'], 'evil.mp4', { type: 'video/mp4' }))
    const spoofRes = await app.handle(
      new Request('http://localhost/api/admin/landing/upload-highlight-media', {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
        body: spoofForm,
      })
    )
    expect(spoofRes.status).toBe(400)

    // QuickTime-only .mov (ftypqt  ) claiming video/mp4 -> 400
    const movForm = new FormData()
    movForm.append('file', new File([makeMp4({ brand: 'qt  ' })], 'movie.mp4', { type: 'video/mp4' }))
    const movRes = await app.handle(
      new Request('http://localhost/api/admin/landing/upload-highlight-media', {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
        body: movForm,
      })
    )
    expect(movRes.status).toBe(400)
  })

  afterAll(() => {
    if (didOverrideMediaDir) {
      if (previousMediaDir === undefined) {
        delete process.env.MEDIA_DIR
      } else {
        process.env.MEDIA_DIR = previousMediaDir
      }
      fs.rmSync(testMediaDir, { recursive: true, force: true })
    }
    for (const rootCandidate of [process.cwd(), path.resolve(import.meta.dir, '../../../..')]) {
      for (const relDir of ['apps/web/public/media/landing', 'apps/web/dist/media/landing']) {
        const dir = path.resolve(rootCandidate, relDir)
        if (!fs.existsSync(dir)) continue
        for (const entry of fs.readdirSync(dir)) {
          if ((entry.startsWith('consultation-hero') && entry.endsWith('.webp'))
            || entry.startsWith('highlight-test-clip')) {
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
      getDefaultLandingSection('ourLocations'),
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
        method,
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
          'X-Expected-Revision-Id': 'rev-1',
        },
        body: JSON.stringify(changed),
      }))
      expect(response.status).toBe(200)
    }
    expect(written).toHaveLength(2)
    for (const saved of written) {
      expect(saved.sections[0].headline).toEqual(localized('hero'))
      expect(saved.sections[5].headline).toEqual(localized('New stories'))
    }
  })

  it('preserves base.sectionOrder on testimonials:U-only writes, enforces withinGrant on /preview, and blocks empty-body /publish with non-testimonial diffs', async () => {
    const custom: UserDto = { ...adminUser, id: 'user-custom-002', role: 'custom', permissions: { testimonials: 'RU' } }
    const baseContent = {
      ...content,
      sectionOrder: [
        'hero',
        'supportExplorer',
        'carePromise',
        'featuredPsychologists',
        'careJourney',
        'clientStories',
        'consultationReassurance',
        'frequentlyAskedQuestions',
        'closingInvitation',
        'ourLocations',
      ],
    }
    const draftedPayloads: any[] = []
    let publishDraftCalled = false

    const app = new Elysia().use(createLandingCmsRoutes({
      tokenService,
      userRepository: { findById: async () => custom },
      db: {} as any,
      landingContentRepository: {
        getDraftOrPublished: async () => baseContent as any,
        getDraftOrPublishedState: async () => ({
          content: {
            ...baseContent,
            sections: baseContent.sections.map((s: any) => (
              s.key === 'hero' ? { ...s, headline: localized('Modified Hero In Draft') } : s
            )),
          } as any,
          revision: {
            id: 'rev-draft-1',
            revisionNumber: 2,
            status: 'draft',
            createdAt: '2026-10-01T00:00:00.000Z',
            publishedAt: null,
          },
          activeDraftRevisionId: 'rev-draft-1',
          publishedRevisionId: 'rev-pub-1',
          currentRevisionId: 'rev-draft-1',
          hasActiveDraft: true,
        }),
        getPublished: async () => ({
          revision: {
            id: 'rev-pub-1',
            aggregateId: 'agg-1',
            revisionNumber: 1,
            basedOnRevisionId: null,
            status: 'published',
            createdAt: '2026-09-01T00:00:00.000Z',
            publishedAt: '2026-09-01T01:00:00.000Z',
          },
          content: baseContent as any,
        }),
      },
      previewCapabilities: {
        issue: async () => ({ token: 'preview-cap-1', expiresAt: '2026-10-01T01:00:00.000Z' }),
      },
      contentTransitions: {
        createLandingDraft: async (_cap: unknown, saved: unknown) => {
          draftedPayloads.push(saved)
          return { id: 'rev-draft-2', publishedRevisionId: 'rev-pub-1' }
        },
        publishLandingDraft: async () => {
          publishDraftCalled = true
        },
      } as any,
    }))

    const { accessToken } = tokenService.issueAccessToken(custom)
    const tampered = structuredClone(baseContent) as any
    tampered.sectionOrder = [...baseContent.sectionOrder].reverse()
    tampered.sections[0].headline = localized('Hijacked Hero')
    tampered.sections[5].headline = localized('Allowed Stories')

    // Preview with body must enforce withinGrant (sectionOrder and hero preserved from base)
    const previewRes = await app.handle(new Request('http://localhost/api/admin/landing/preview', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
        'X-Expected-Revision-Id': 'rev-draft-1',
      },
      body: JSON.stringify(tampered),
    }))
    expect(previewRes.status).toBe(200)
    expect(draftedPayloads).toHaveLength(1)
    expect(draftedPayloads[0].sectionOrder).toEqual(baseContent.sectionOrder)
    expect(draftedPayloads[0].sections[0].headline).toEqual(localized('Modified Hero In Draft'))
    expect(draftedPayloads[0].sections[5].headline).toEqual(localized('Allowed Stories'))

    // Empty-body publish must reject with 403 when active draft has non-testimonial diffs vs published
    const emptyPublishRes = await app.handle(new Request('http://localhost/api/admin/landing/publish', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'X-Expected-Revision-Id': 'rev-draft-1',
      },
    }))
    expect(emptyPublishRes.status).toBe(403)
    expect(publishDraftCalled).toBe(false)
  })

  it('enforces mandatory expectedRevisionId (400 MISSING_EXPECTED_REVISION) and maps StaleLandingRevisionError to 409 STALE_REVISION', async () => {
    const { StaleLandingRevisionError } = await import('../services/content-transitions')
    const app = new Elysia().use(createLandingCmsRoutes({
      tokenService,
      userRepository,
      db: {} as any,
      landingContentRepository: {
        getDraftOrPublishedState: async () => ({
          content: content as any,
          revision: {
            id: 'rev-draft-2',
            revisionNumber: 2,
            status: 'draft',
            createdAt: '2026-10-01T00:00:00.000Z',
            publishedAt: null,
          },
          activeDraftRevisionId: 'rev-draft-2',
          publishedRevisionId: 'rev-pub-1',
          currentRevisionId: 'rev-draft-2',
          hasActiveDraft: true,
        }),
      },
      contentTransitions: {
        createLandingDraft: async () => {
          throw new StaleLandingRevisionError({
            currentRevisionId: 'rev-draft-2',
            activeDraftRevisionId: 'rev-draft-2',
            publishedRevisionId: 'rev-pub-1',
            latestRevisionNumber: 2,
          })
        },
      },
    }))

    const { accessToken } = tokenService.issueAccessToken(adminUser)
    const getRes = await app.handle(new Request('http://localhost/api/admin/landing', {
      headers: { Authorization: `Bearer ${accessToken}` },
    }))
    expect(getRes.status).toBe(200)
    const getJson = await getRes.json()
    expect(getJson).toMatchObject({
      status: 'success',
      activeDraftRevisionId: 'rev-draft-2',
      publishedRevisionId: 'rev-pub-1',
      currentRevisionId: 'rev-draft-2',
      hasActiveDraft: true,
    })

    const missingRes = await app.handle(new Request('http://localhost/api/admin/landing/draft', {
      method: 'PUT',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(content),
    }))
    expect(missingRes.status).toBe(400)
    expect((await missingRes.json()).code).toBe('MISSING_EXPECTED_REVISION')

    const staleRes = await app.handle(new Request('http://localhost/api/admin/landing/draft', {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
        'X-Expected-Revision-Id': 'rev-pub-1',
      },
      body: JSON.stringify(content),
    }))
    expect(staleRes.status).toBe(409)
    expect(await staleRes.json()).toMatchObject({
      status: 'conflict',
      code: 'STALE_REVISION',
      currentRevisionId: 'rev-draft-2',
      activeDraftRevisionId: 'rev-draft-2',
      publishedRevisionId: 'rev-pub-1',
      latestRevisionNumber: 2,
    })
  })

  it('enforces expectedRevisionId across POST /publish (body & empty-body) and mutating POST /preview, supports both header & body envelope, and leaves published untouched on failed publish', async () => {
    const { StaleLandingRevisionError } = await import('../services/content-transitions')
    const validContent = structuredClone(content) as any
    const publishedSnapshot = structuredClone(content) as any
    publishedSnapshot.sections[0].headline = localized('Still Live Hero')
    let publishedRevisionId = 'rev-pub-1'

    // 1. Missing expectedRevisionId on publish (body & empty-body) & mutating preview -> 400 MISSING_EXPECTED_REVISION
    const appEnforce = new Elysia().use(createLandingCmsRoutes({
      tokenService,
      userRepository,
      db: {
        select: () => ({
          from: () => ({
            where: () => ({
              limit: async () => [{ activeDraftRevisionId: 'rev-draft-2', publishedRevisionId }],
            }),
          }),
        }),
      } as any,
      previewCapabilities: {
        issue: async () => ({ token: 'cap-empty-body', expiresAt: '2026-10-01T01:00:00.000Z' }),
      },
      contentTransitions: {
        createLandingDraft: async (_cap: any, saved: any, _basedOn: any, opts: any) => ({
          id: 'rev-draft-3',
          revisionNumber: 3,
          publishedRevisionId,
          content: saved,
          expectedReceived: opts?.expectedRevisionId,
        }),
        saveAndPublishLandingContent: async (_cap: any, saved: any, _basedOn: any, opts: any) => ({
          id: 'rev-pub-3',
          publishedRevisionId: 'rev-pub-3',
          content: saved,
          expectedReceived: opts?.expectedRevisionId,
        }),
        publishLandingDraft: async () => ({
          id: 'rev-pub-2',
          publishedRevisionId: 'rev-pub-2',
          content: publishedSnapshot,
        }),
      },
    }))

    const { accessToken } = tokenService.issueAccessToken(adminUser)

    const missingPublishBodyRes = await appEnforce.handle(new Request('http://localhost/api/admin/landing/publish', {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(validContent),
    }))
    expect(missingPublishBodyRes.status).toBe(400)
    expect((await missingPublishBodyRes.json()).code).toBe('MISSING_EXPECTED_REVISION')

    const missingPublishEmptyRes = await appEnforce.handle(new Request('http://localhost/api/admin/landing/publish', {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
    }))
    expect(missingPublishEmptyRes.status).toBe(400)
    expect((await missingPublishEmptyRes.json()).code).toBe('MISSING_EXPECTED_REVISION')

    const missingPreviewBodyRes = await appEnforce.handle(new Request('http://localhost/api/admin/landing/preview', {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(validContent),
    }))
    expect(missingPreviewBodyRes.status).toBe(400)
    expect((await missingPreviewBodyRes.json()).code).toBe('MISSING_EXPECTED_REVISION')

    // Non-mutating empty-body preview skips expectedRevisionId and previews active draft
    const emptyPreviewRes = await appEnforce.handle(new Request('http://localhost/api/admin/landing/preview', {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
    }))
    expect(emptyPreviewRes.status).toBe(200)
    expect(await emptyPreviewRes.json()).toMatchObject({
      status: 'success',
      capability: 'cap-empty-body',
      revisionId: 'rev-draft-2',
      currentRevisionId: 'rev-draft-2',
      publishedRevisionId: 'rev-pub-1',
    })

    // Envelope { expectedRevisionId, content } works on PUT /draft and POST /publish, and { expectedRevisionId } works on empty-body POST /publish
    const envelopeDraftRes = await appEnforce.handle(new Request('http://localhost/api/admin/landing/draft', {
      method: 'PUT',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ expectedRevisionId: 'rev-draft-2', content: validContent }),
    }))
    expect(envelopeDraftRes.status).toBe(200)
    expect((await envelopeDraftRes.json()).revision.expectedReceived).toBe('rev-draft-2')

    const envelopePublishBodyRes = await appEnforce.handle(new Request('http://localhost/api/admin/landing/publish', {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ expectedRevisionId: 'rev-draft-3', content: validContent }),
    }))
    expect(envelopePublishBodyRes.status).toBe(200)
    expect((await envelopePublishBodyRes.json()).revisionId).toBe('rev-pub-3')

    const envelopePublishEmptyRes = await appEnforce.handle(new Request('http://localhost/api/admin/landing/publish', {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ expectedRevisionId: 'rev-draft-2' }),
    }))
    expect(envelopePublishEmptyRes.status).toBe(200)
    expect((await envelopePublishEmptyRes.json()).revisionId).toBe('rev-pub-2')

    // 2. StaleLandingRevisionError on POST /publish (body & empty-body) and mutating POST /preview -> 409 STALE_REVISION
    const appStale = new Elysia().use(createLandingCmsRoutes({
      tokenService,
      userRepository,
      db: {} as any,
      previewCapabilities: {
        issue: async () => ({ token: 'unused', expiresAt: '2026-10-01T01:00:00.000Z' }),
      },
      contentTransitions: {
        createLandingDraft: async () => {
          throw new StaleLandingRevisionError({
            currentRevisionId: 'rev-draft-9',
            activeDraftRevisionId: 'rev-draft-9',
            publishedRevisionId: 'rev-pub-1',
            latestRevisionNumber: 9,
          })
        },
        saveAndPublishLandingContent: async () => {
          throw new StaleLandingRevisionError({
            currentRevisionId: 'rev-draft-9',
            activeDraftRevisionId: 'rev-draft-9',
            publishedRevisionId: 'rev-pub-1',
            latestRevisionNumber: 9,
          })
        },
        publishLandingDraft: async () => {
          throw new StaleLandingRevisionError({
            currentRevisionId: 'rev-draft-9',
            activeDraftRevisionId: 'rev-draft-9',
            publishedRevisionId: 'rev-pub-1',
            latestRevisionNumber: 9,
          })
        },
      },
    }))

    for (const [path, body] of [
      ['publish', JSON.stringify({ expectedRevisionId: 'rev-pub-1', content: validContent })],
      ['publish', JSON.stringify({ expectedRevisionId: 'rev-pub-1' })],
      ['preview', JSON.stringify({ expectedRevisionId: 'rev-pub-1', content: validContent })],
    ] as const) {
      const res = await appStale.handle(new Request(`http://localhost/api/admin/landing/${path}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body,
      }))
      expect(res.status).toBe(409)
      expect(await res.json()).toMatchObject({
        status: 'conflict',
        code: 'STALE_REVISION',
        currentRevisionId: 'rev-draft-9',
        activeDraftRevisionId: 'rev-draft-9',
        publishedRevisionId: 'rev-pub-1',
        latestRevisionNumber: 9,
      })
    }

    // 3. Failed publish (validation error 400 or transition failure 409) leaves published snapshot untouched
    let liveState = { id: 'rev-pub-1', content: structuredClone(publishedSnapshot) }
    const appFailedPublish = new Elysia().use(createLandingCmsRoutes({
      tokenService,
      userRepository,
      db: {} as any,
      landingContentRepository: {
        getPublished: async () => ({
          revision: {
            id: liveState.id,
            aggregateId: 'agg-1',
            revisionNumber: 1,
            basedOnRevisionId: null,
            status: 'published',
            createdAt: '2026-09-01T00:00:00.000Z',
            publishedAt: '2026-09-01T01:00:00.000Z',
          },
          content: liveState.content,
        }),
      },
      contentTransitions: {
        saveAndPublishLandingContent: async () => {
          throw new Error('Database transaction aborted during publish')
        },
      },
    }))

    const invalidPublish = structuredClone(validContent)
    invalidPublish.sections[0].headline.id = ''
    const invalidPubRes = await appFailedPublish.handle(new Request('http://localhost/api/admin/landing/publish', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
        'X-Expected-Revision-Id': 'rev-pub-1',
      },
      body: JSON.stringify(invalidPublish),
    }))
    expect(invalidPubRes.status).toBe(400)
    expect(liveState.id).toBe('rev-pub-1')
    expect(liveState.content.sections[0].headline.id).toBe('Still Live Hero ID')

    const erroredPubRes = await appFailedPublish.handle(new Request('http://localhost/api/admin/landing/publish', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
        'X-Expected-Revision-Id': 'rev-pub-1',
      },
      body: JSON.stringify(validContent),
    }))
    expect(erroredPubRes.status).toBe(400)
    expect(liveState.id).toBe('rev-pub-1')
    expect(liveState.content.sections[0].headline.id).toBe('Still Live Hero ID')
  })

  it('enforces complete RBAC matrix for testimonials:U-only, landing:R-only, psychologist, and unauthenticated actors', async () => {
    const testimonialsOnly: UserDto = { ...adminUser, id: 'user-custom-testi-u', role: 'custom', permissions: { testimonials: 'RU' } }
    const landingReadOnly: UserDto = { ...adminUser, id: 'user-custom-landing-r', role: 'custom', permissions: { landing: 'R' } }
    const customUsers = new Map<string, UserDto>([
      [adminUser.id, adminUser],
      [psychologistUser.id, psychologistUser],
      [testimonialsOnly.id, testimonialsOnly],
      [landingReadOnly.id, landingReadOnly],
    ])

    const baseContent = {
      ...content,
      sectionOrder: [
        'hero', 'supportExplorer', 'carePromise', 'featuredPsychologists', 'careJourney',
        'clientStories', 'ourLocations', 'consultationReassurance', 'frequentlyAskedQuestions', 'closingInvitation',
      ],
    }
    const storyOnlyDraft = structuredClone(baseContent) as any
    storyOnlyDraft.sections[5].headline = localized('Updated Story Draft Only')

    const capturedWrites: any[] = []
    let emptyPublishSucceeded = false

    const rbacApp = new Elysia().use(createLandingCmsRoutes({
      tokenService,
      userRepository: { findById: async (id: string) => customUsers.get(id) ?? null },
      db: {} as any,
      landingContentRepository: {
        getDraftOrPublished: async () => baseContent as any,
        getDraftOrPublishedState: async () => ({
          content: storyOnlyDraft,
          revision: {
            id: 'rev-draft-stories',
            revisionNumber: 2,
            status: 'draft',
            createdAt: '2026-10-01T00:00:00.000Z',
            publishedAt: null,
          },
          activeDraftRevisionId: 'rev-draft-stories',
          publishedRevisionId: 'rev-pub-1',
          currentRevisionId: 'rev-draft-stories',
          hasActiveDraft: true,
        }),
        getPublished: async () => ({
          revision: {
            id: 'rev-pub-1',
            aggregateId: 'agg-1',
            revisionNumber: 1,
            basedOnRevisionId: null,
            status: 'published',
            createdAt: '2026-09-01T00:00:00.000Z',
            publishedAt: '2026-09-01T01:00:00.000Z',
          },
          content: baseContent as any,
        }),
      },
      previewCapabilities: {
        issue: async () => ({ token: 'preview-cap', expiresAt: '2026-10-01T01:00:00.000Z' }),
      },
      contentTransitions: {
        createLandingDraft: async (_cap: any, saved: any) => {
          capturedWrites.push(saved)
          return { id: 'rev-draft-new', publishedRevisionId: 'rev-pub-1' }
        },
        saveAndPublishLandingContent: async (_cap: any, saved: any) => {
          capturedWrites.push(saved)
          return { id: 'rev-pub-new', publishedRevisionId: 'rev-pub-new' }
        },
        publishLandingDraft: async () => {
          emptyPublishSucceeded = true
          return { id: 'rev-pub-stories', publishedRevisionId: 'rev-pub-stories' }
        },
      } as any,
    }))

    const testiToken = tokenService.issueAccessToken(testimonialsOnly).accessToken
    const landingReadToken = tokenService.issueAccessToken(landingReadOnly).accessToken
    const psychToken = tokenService.issueAccessToken(psychologistUser).accessToken

    // testimonials:U preserves non-clientStories (including ourLocations) & base.sectionOrder on PUT /draft & POST /publish
    const tampered = structuredClone(baseContent) as any
    tampered.sectionOrder = [...baseContent.sectionOrder].reverse()
    tampered.sections[0].headline = localized('Hijacked Hero')
    tampered.sections[9].headline = localized('Hijacked Locations')
    tampered.sections[5].headline = localized('Legit Testimonials Edit')

    for (const [method, path] of [['PUT', 'draft'], ['POST', 'publish']] as const) {
      const res = await rbacApp.handle(new Request(`http://localhost/api/admin/landing/${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${testiToken}`,
          'Content-Type': 'application/json',
          'X-Expected-Revision-Id': 'rev-draft-stories',
        },
        body: JSON.stringify(tampered),
      }))
      expect(res.status).toBe(200)
    }
    expect(capturedWrites).toHaveLength(2)
    for (const saved of capturedWrites) {
      expect(saved.sectionOrder).toEqual(baseContent.sectionOrder)
      expect(saved.sections[0].headline).toEqual(localized('hero'))
      expect(saved.sections[9].headline).toEqual(baseContent.sections[9].headline)
      expect(saved.sections[5].headline).toEqual(localized('Legit Testimonials Edit'))
    }

    // Empty-body POST /publish succeeds for testimonials:U when diff is strictly inside clientStories
    const allowedEmptyPublish = await rbacApp.handle(new Request('http://localhost/api/admin/landing/publish', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${testiToken}`,
        'X-Expected-Revision-Id': 'rev-draft-stories',
      },
    }))
    expect(allowedEmptyPublish.status).toBe(200)
    expect(emptyPublishSucceeded).toBe(true)

    // testimonials:U gets 403 on POST /upload-highlight-media
    const form = new FormData()
    form.append('file', new File([makeMp4()], 'clip.mp4', { type: 'video/mp4' }))
    const uploadHighlightDenied = await rbacApp.handle(new Request('http://localhost/api/admin/landing/upload-highlight-media', {
      method: 'POST',
      headers: { Authorization: `Bearer ${testiToken}` },
      body: form,
    }))
    expect(uploadHighlightDenied.status).toBe(403)

    // landing:R ONLY: GET succeeds (200), all mutations return 403
    expect((await rbacApp.handle(new Request('http://localhost/api/admin/landing', {
      headers: { Authorization: `Bearer ${landingReadToken}` },
    }))).status).toBe(200)

    for (const [method, path, body] of [
      ['PUT', 'draft', JSON.stringify({ expectedRevisionId: 'rev-1', content: baseContent })],
      ['POST', 'publish', JSON.stringify({ expectedRevisionId: 'rev-1', content: baseContent })],
      ['POST', 'preview', JSON.stringify({ expectedRevisionId: 'rev-1', content: baseContent })],
    ] as const) {
      const res = await rbacApp.handle(new Request(`http://localhost/api/admin/landing/${path}`, {
        method,
        headers: { Authorization: `Bearer ${landingReadToken}`, 'Content-Type': 'application/json' },
        body,
      }))
      expect(res.status).toBe(403)
    }

    const uploadImgForm = new FormData()
    uploadImgForm.append('file', new File([makeWebp(400, 400)], 'img.webp', { type: 'image/webp' }))
    expect((await rbacApp.handle(new Request('http://localhost/api/admin/landing/upload-image', {
      method: 'POST',
      headers: { Authorization: `Bearer ${landingReadToken}` },
      body: uploadImgForm,
    }))).status).toBe(403)

    expect((await rbacApp.handle(new Request('http://localhost/api/admin/landing/upload-highlight-media', {
      method: 'POST',
      headers: { Authorization: `Bearer ${landingReadToken}` },
      body: form,
    }))).status).toBe(403)

    // Psychologist (403) & unauthenticated (401) across all landing CMS routes
    for (const [method, path] of [
      ['GET', '/api/admin/landing'],
      ['PUT', '/api/admin/landing/draft'],
      ['POST', '/api/admin/landing/publish'],
      ['POST', '/api/admin/landing/preview'],
      ['POST', '/api/admin/landing/upload-image'],
      ['POST', '/api/admin/landing/upload-highlight-media'],
    ] as const) {
      const isUpload = path.includes('upload-')
      const makeUploadBody = () => {
        const fd = new FormData()
        fd.append('file', new File([makeWebp(100, 100)], 'test.webp', { type: 'image/webp' }))
        return fd
      }
      expect((await rbacApp.handle(new Request(`http://localhost${path}`, {
        method,
        ...(isUpload ? { body: makeUploadBody() } : {}),
      }))).status).toBe(401)
      expect((await rbacApp.handle(new Request(`http://localhost${path}`, {
        method,
        headers: { Authorization: `Bearer ${psychToken}` },
        ...(isUpload ? { body: makeUploadBody() } : {}),
      }))).status).toBe(403)
    }
  })
})
