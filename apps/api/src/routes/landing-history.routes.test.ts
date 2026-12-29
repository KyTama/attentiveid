import { describe, expect, it } from 'bun:test'
import { Elysia } from 'elysia'
import { DEFAULT_LANDING_CONTENT, type UserDto } from '@attentiveid/shared'
import { createTokenService } from '../security/token-service'
import type { HeroSection, LandingHistory } from '../services/landing-history'
import { createLandingHistoryRoutes } from './landing-history.routes'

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

const tokenService = createTokenService({ secret: testJwtSecret })
const usersDb = new Map<string, UserDto>([
  [adminUser.id, adminUser],
  [psychologistUser.id, psychologistUser],
])
const userRepository = {
  findById: async (id: string) => usersDb.get(id) ?? null,
}

const REV_PUBLISHED_ID = '11111111-1111-4111-8111-111111111111'
const REV_DRAFT_ID = '22222222-2222-4222-8222-222222222222'
const REV_MISSING_ID = '33333333-3333-4333-8333-333333333333'
const SCHEDULE_ID = '44444444-4444-4444-8444-444444444444'

const heroSection = DEFAULT_LANDING_CONTENT.sections[0] as HeroSection

describe('landing history routes (/api/admin/landing/history)', () => {
  const createTestHarness = (overrides: Partial<LandingHistory> = {}) => {
    const calls: {
      versionsOpts?: Array<{ includeDrafts?: boolean } | undefined>
      restoreArgs?: Array<{ revisionId: string; input: unknown }>
      publishHeroCount: number
      canceledIds: string[]
    } = {
      versionsOpts: [],
      restoreArgs: [],
      publishHeroCount: 0,
      canceledIds: [],
    }

    const history: LandingHistory = {
      versions: async (options) => {
        calls.versionsOpts!.push(options)
        const base = [
          {
            id: REV_PUBLISHED_ID,
            number: 2,
            status: 'published' as const,
            createdAt: '2026-10-01T00:00:00.000Z',
            publishedAt: '2026-10-01T01:00:00.000Z',
            current: true,
            isActiveDraft: false,
          },
        ]
        if (options?.includeDrafts) {
          return [
            {
              id: REV_DRAFT_ID,
              number: 3,
              status: 'draft' as const,
              createdAt: '2026-10-02T00:00:00.000Z',
              publishedAt: null,
              current: false,
              isActiveDraft: true,
            },
            ...base,
          ]
        }
        return base
      },
      hero: async (id) => (id === REV_PUBLISHED_ID ? heroSection : null),
      revision: async (id) => {
        if (id === REV_PUBLISHED_ID) {
          return {
            revision: {
              id: REV_PUBLISHED_ID,
              number: 2,
              status: 'published',
              createdAt: '2026-10-01T00:00:00.000Z',
              publishedAt: '2026-10-01T01:00:00.000Z',
              basedOnRevisionId: null,
            },
            content: structuredClone(DEFAULT_LANDING_CONTENT),
            hero: heroSection,
          }
        }
        if (id === REV_DRAFT_ID) {
          return {
            revision: {
              id: REV_DRAFT_ID,
              number: 3,
              status: 'draft',
              createdAt: '2026-10-02T00:00:00.000Z',
              publishedAt: null,
              basedOnRevisionId: REV_PUBLISHED_ID,
            },
            content: structuredClone(DEFAULT_LANDING_CONTENT),
            hero: heroSection,
          }
        }
        return null
      },
      restore: async (_cap, revisionId, input) => {
        calls.restoreArgs!.push({ revisionId, input })
        if (input.mode === 'publish') {
          return {
            id: 'new-pub-id',
            aggregateId: 'agg-1',
            publishedRevisionId: 'new-pub-id',
            status: 'published',
            content: DEFAULT_LANDING_CONTENT,
          }
        }
        return {
          revision: {
            id: 'new-draft-id',
            aggregateId: 'agg-1',
            revisionNumber: 4,
            basedOnRevisionId: revisionId,
            status: 'draft',
            content: DEFAULT_LANDING_CONTENT,
          },
          content: DEFAULT_LANDING_CONTENT,
        }
      },
      publishHero: async () => {
        calls.publishHeroCount += 1
      },
      fits: async () => true,
      schedules: async () => [],
      schedule: async () => SCHEDULE_ID,
      cancel: async (id) => {
        calls.canceledIds.push(id)
        return id === SCHEDULE_ID
      },
      runDue: async () => 0,
      ...overrides,
    }

    const app = new Elysia().use(
      createLandingHistoryRoutes({
        tokenService,
        userRepository,
        history,
        now: () => new Date('2026-10-01T00:00:00.000Z'),
      })
    )

    return { app, calls }
  }

  it('enforces admin RBAC across history and restore endpoints', async () => {
    const { app } = createTestHarness()
    const unauth = await app.handle(new Request('http://localhost/api/admin/landing/history'))
    expect(unauth.status).toBe(401)

    const { accessToken: psychToken } = tokenService.issueAccessToken(psychologistUser)
    const forbiddenList = await app.handle(
      new Request('http://localhost/api/admin/landing/history', {
        headers: { Authorization: `Bearer ${psychToken}` },
      })
    )
    expect(forbiddenList.status).toBe(403)

    const forbiddenRestore = await app.handle(
      new Request(`http://localhost/api/admin/landing/history/${REV_PUBLISHED_ID}/restore`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${psychToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ mode: 'draft' }),
      })
    )
    expect(forbiddenRestore.status).toBe(403)
  })

  it('lists published versions by default and includes drafts when includeDrafts=1', async () => {
    const { app, calls } = createTestHarness()
    const { accessToken } = tokenService.issueAccessToken(adminUser)

    const defaultRes = await app.handle(
      new Request('http://localhost/api/admin/landing/history', {
        headers: { Authorization: `Bearer ${accessToken}` },
      })
    )
    expect(defaultRes.status).toBe(200)
    expect(defaultRes.headers.get('cache-control')).toBe('no-store')
    const defaultJson = (await defaultRes.json()) as any
    expect(defaultJson.data.versions).toHaveLength(1)
    expect(calls.versionsOpts?.[0]).toBeUndefined()

    const withDraftsRes = await app.handle(
      new Request('http://localhost/api/admin/landing/history?includeDrafts=1', {
        headers: { Authorization: `Bearer ${accessToken}` },
      })
    )
    expect(withDraftsRes.status).toBe(200)
    const withDraftsJson = (await withDraftsRes.json()) as any
    expect(withDraftsJson.data.versions).toHaveLength(2)
    expect(withDraftsJson.data.versions[0]).toMatchObject({
      id: REV_DRAFT_ID,
      status: 'draft',
      publishedAt: null,
      isActiveDraft: true,
    })
    expect(calls.versionsOpts?.[1]).toEqual({ includeDrafts: true })
  })

  it('reads full revision snapshot including draft checkpoints and rejects invalid UUID or missing IDs', async () => {
    const { app } = createTestHarness()
    const { accessToken } = tokenService.issueAccessToken(adminUser)

    const badIdRes = await app.handle(
      new Request('http://localhost/api/admin/landing/history/not-a-uuid', {
        headers: { Authorization: `Bearer ${accessToken}` },
      })
    )
    expect(badIdRes.status).toBe(404)

    const missingRes = await app.handle(
      new Request(`http://localhost/api/admin/landing/history/${REV_MISSING_ID}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      })
    )
    expect(missingRes.status).toBe(404)

    const draftRes = await app.handle(
      new Request(`http://localhost/api/admin/landing/history/${REV_DRAFT_ID}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      })
    )
    expect(draftRes.status).toBe(200)
    const draftJson = (await draftRes.json()) as any
    expect(draftJson.data.revision.id).toBe(REV_DRAFT_ID)
    expect(draftJson.data.revision.status).toBe('draft')
    expect(draftJson.data.content.sections).toHaveLength(10)
    expect(draftJson.data.hero.key).toBe('hero')
  })

  it('keeps legacy GET /history/:id compatible when history.revision is omitted', async () => {
    const { app } = createTestHarness({ revision: undefined })
    const { accessToken } = tokenService.issueAccessToken(adminUser)

    const res = await app.handle(
      new Request(`http://localhost/api/admin/landing/history/${REV_PUBLISHED_ID}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      })
    )
    expect(res.status).toBe(200)
    const json = (await res.json()) as any
    expect(json.data.hero.key).toBe('hero')
    expect(json.data.revision).toBeUndefined()
  })

  it('validates restore payload, supports draft / section_draft / publish modes, and maps 23505 to 409', async () => {
    const { app, calls } = createTestHarness()
    const { accessToken } = tokenService.issueAccessToken(adminUser)

    const invalidUuidRes = await app.handle(
      new Request('http://localhost/api/admin/landing/history/bad-id/restore', {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'draft' }),
      })
    )
    expect(invalidUuidRes.status).toBe(404)

    const invalidModeRes = await app.handle(
      new Request(`http://localhost/api/admin/landing/history/${REV_PUBLISHED_ID}/restore`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'overwrite' }),
      })
    )
    expect(invalidModeRes.status).toBe(400)

    const missingSectionRes = await app.handle(
      new Request(`http://localhost/api/admin/landing/history/${REV_PUBLISHED_ID}/restore`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'section_draft', sectionKey: 'invalidSection' }),
      })
    )
    expect(missingSectionRes.status).toBe(400)

    const notFoundRes = await app.handle(
      new Request(`http://localhost/api/admin/landing/history/${REV_MISSING_ID}/restore`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'draft', expectedRevisionId: REV_PUBLISHED_ID }),
      })
    )
    expect(notFoundRes.status).toBe(404)

    const draftRestoreRes = await app.handle(
      new Request(`http://localhost/api/admin/landing/history/${REV_DRAFT_ID}/restore`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'draft', expectedRevisionId: REV_DRAFT_ID }),
      })
    )
    expect(draftRestoreRes.status).toBe(200)

    const sectionRestoreRes = await app.handle(
      new Request(`http://localhost/api/admin/landing/history/${REV_PUBLISHED_ID}/restore`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'section_draft', sectionKey: 'ourLocations', expectedRevisionId: REV_DRAFT_ID }),
      })
    )
    expect(sectionRestoreRes.status).toBe(200)

    const publishRestoreRes = await app.handle(
      new Request(`http://localhost/api/admin/landing/history/${REV_PUBLISHED_ID}/restore`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'publish', expectedRevisionId: REV_PUBLISHED_ID }),
      })
    )
    expect(publishRestoreRes.status).toBe(200)

    expect(calls.restoreArgs).toEqual([
      { revisionId: REV_DRAFT_ID, input: { mode: 'draft', expectedRevisionId: REV_DRAFT_ID } },
      { revisionId: REV_PUBLISHED_ID, input: { mode: 'section_draft', sectionKey: 'ourLocations', expectedRevisionId: REV_DRAFT_ID } },
      { revisionId: REV_PUBLISHED_ID, input: { mode: 'publish', expectedRevisionId: REV_PUBLISHED_ID } },
    ])

    const conflictHarness = createTestHarness({
      restore: async () => {
        const err: any = new Error('duplicate key value violates unique constraint')
        err.code = '23505'
        throw err
      },
    })
    const conflictRes = await conflictHarness.app.handle(
      new Request(`http://localhost/api/admin/landing/history/${REV_PUBLISHED_ID}/restore`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'draft', expectedRevisionId: REV_PUBLISHED_ID }),
      })
    )
    expect(conflictRes.status).toBe(409)
  })

  it('retains legacy restore-highlight and schedule endpoints', async () => {
    const { app, calls } = createTestHarness()
    const { accessToken } = tokenService.issueAccessToken(adminUser)

    const restoreHeroRes = await app.handle(
      new Request(`http://localhost/api/admin/landing/history/${REV_PUBLISHED_ID}/restore-highlight`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
    )
    expect(restoreHeroRes.status).toBe(200)
    expect(calls.publishHeroCount).toBe(1)

    const scheduleRes = await app.handle(
      new Request('http://localhost/api/admin/landing/schedule', {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          publishAt: '2026-10-02T00:00:00.000Z',
          revisionId: REV_PUBLISHED_ID,
        }),
      })
    )
    expect(scheduleRes.status).toBe(201)

    const cancelRes = await app.handle(
      new Request(`http://localhost/api/admin/landing/schedule/${SCHEDULE_ID}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
    )
    expect(cancelRes.status).toBe(200)
    expect(calls.canceledIds).toEqual([SCHEDULE_ID])
  })

  it('rejects testimonials-only custom user, missing expectedRevisionId, and maps StaleLandingRevisionError on restore', async () => {
    const { StaleLandingRevisionError } = await import('../services/content-transitions')
    const customTestimonialsUser: UserDto = {
      ...adminUser,
      id: 'user-custom-testimonials',
      role: 'custom',
      permissions: { testimonials: 'RU' },
    }
    usersDb.set(customTestimonialsUser.id, customTestimonialsUser)
    try {
      const { app } = createTestHarness({
        restore: async () => {
          throw new StaleLandingRevisionError({
            currentRevisionId: REV_DRAFT_ID,
            activeDraftRevisionId: REV_DRAFT_ID,
            publishedRevisionId: REV_PUBLISHED_ID,
            latestRevisionNumber: 3,
          })
        },
      })

      const { accessToken: customToken } = tokenService.issueAccessToken(customTestimonialsUser)
      const customRestoreRes = await app.handle(
        new Request(`http://localhost/api/admin/landing/history/${REV_PUBLISHED_ID}/restore`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${customToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ mode: 'draft', expectedRevisionId: REV_PUBLISHED_ID }),
        })
      )
      expect(customRestoreRes.status).toBe(403)

      const { accessToken: adminToken } = tokenService.issueAccessToken(adminUser)
      const missingRevRes = await app.handle(
        new Request(`http://localhost/api/admin/landing/history/${REV_PUBLISHED_ID}/restore`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ mode: 'draft' }),
        })
      )
      expect(missingRevRes.status).toBe(400)
      expect((await missingRevRes.json()).code).toBe('MISSING_EXPECTED_REVISION')

      const staleRes = await app.handle(
        new Request(`http://localhost/api/admin/landing/history/${REV_PUBLISHED_ID}/restore`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ mode: 'draft', expectedRevisionId: REV_PUBLISHED_ID }),
        })
      )
      expect(staleRes.status).toBe(409)
      expect(await staleRes.json()).toMatchObject({
        status: 'conflict',
        code: 'STALE_REVISION',
        currentRevisionId: REV_DRAFT_ID,
        activeDraftRevisionId: REV_DRAFT_ID,
        publishedRevisionId: REV_PUBLISHED_ID,
        latestRevisionNumber: 3,
      })

      // Also verify X-Expected-Revision-Id header works on POST /restore
      const headerApp = createTestHarness()
      const headerRestoreRes = await headerApp.app.handle(
        new Request(`http://localhost/api/admin/landing/history/${REV_PUBLISHED_ID}/restore`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${adminToken}`,
            'Content-Type': 'application/json',
            'X-Expected-Revision-Id': REV_PUBLISHED_ID,
          },
          body: JSON.stringify({ mode: 'draft' }),
        })
      )
      expect(headerRestoreRes.status).toBe(200)
      expect(headerApp.calls.restoreArgs).toEqual([
        { revisionId: REV_PUBLISHED_ID, input: { mode: 'draft', expectedRevisionId: REV_PUBLISHED_ID } },
      ])
    } finally {
      usersDb.delete(customTestimonialsUser.id)
    }
  })

  it('enforces complete RBAC across history, restore, restore-highlight, and schedule routes for testimonials:U, landing:R, psychologist, and unauthenticated', async () => {
    const customTestimonialsOnly: UserDto = {
      ...adminUser,
      id: 'user-custom-testi-history',
      role: 'custom',
      permissions: { testimonials: 'RU' },
    }
    const customLandingReadOnly: UserDto = {
      ...adminUser,
      id: 'user-custom-landing-read-history',
      role: 'custom',
      permissions: { landing: 'R' },
    }
    usersDb.set(customTestimonialsOnly.id, customTestimonialsOnly)
    usersDb.set(customLandingReadOnly.id, customLandingReadOnly)

    try {
      const { app } = createTestHarness()
      const testiToken = tokenService.issueAccessToken(customTestimonialsOnly).accessToken
      const landingReadToken = tokenService.issueAccessToken(customLandingReadOnly).accessToken
      const psychToken = tokenService.issueAccessToken(psychologistUser).accessToken

      // testimonials:U ONLY gets 403 on ALL history/restore/schedule endpoints
      const testiCases = [
        ['GET', '/api/admin/landing/history', undefined],
        ['GET', `/api/admin/landing/history/${REV_PUBLISHED_ID}`, undefined],
        ['POST', `/api/admin/landing/history/${REV_PUBLISHED_ID}/restore`, JSON.stringify({ mode: 'draft', expectedRevisionId: REV_PUBLISHED_ID })],
        ['POST', `/api/admin/landing/history/${REV_PUBLISHED_ID}/restore-highlight`, undefined],
        ['POST', '/api/admin/landing/schedule', JSON.stringify({ publishAt: '2026-10-02T00:00:00.000Z', revisionId: REV_PUBLISHED_ID })],
        ['DELETE', `/api/admin/landing/schedule/${SCHEDULE_ID}`, undefined],
      ] as const

      for (const [method, path, body] of testiCases) {
        const res = await app.handle(new Request(`http://localhost${path}`, {
          method,
          headers: {
            Authorization: `Bearer ${testiToken}`,
            ...(body ? { 'Content-Type': 'application/json' } : {}),
          },
          body,
        }))
        expect(res.status).toBe(403)
      }

      // landing:R ONLY can GET /history and GET /history/:id (200), gets 403 on all mutations
      expect((await app.handle(new Request('http://localhost/api/admin/landing/history', {
        headers: { Authorization: `Bearer ${landingReadToken}` },
      }))).status).toBe(200)
      expect((await app.handle(new Request(`http://localhost/api/admin/landing/history/${REV_PUBLISHED_ID}`, {
        headers: { Authorization: `Bearer ${landingReadToken}` },
      }))).status).toBe(200)

      for (const [method, path, body] of testiCases.slice(2)) {
        const res = await app.handle(new Request(`http://localhost${path}`, {
          method,
          headers: {
            Authorization: `Bearer ${landingReadToken}`,
            ...(body ? { 'Content-Type': 'application/json' } : {}),
          },
          body,
        }))
        expect(res.status).toBe(403)
      }

      // Psychologist (403) and unauthenticated (401) across all 6 endpoints
      for (const [method, path, body] of testiCases) {
        expect((await app.handle(new Request(`http://localhost${path}`, { method }))).status).toBe(401)
        expect((await app.handle(new Request(`http://localhost${path}`, {
          method,
          headers: {
            Authorization: `Bearer ${psychToken}`,
            ...(body ? { 'Content-Type': 'application/json' } : {}),
          },
          body,
        }))).status).toBe(403)
      }
    } finally {
      usersDb.delete(customTestimonialsOnly.id)
      usersDb.delete(customLandingReadOnly.id)
    }
  })
})
