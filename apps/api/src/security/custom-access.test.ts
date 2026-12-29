import { describe, expect, it } from 'bun:test'
import { Elysia } from 'elysia'
import { ACCESS_MODULES, isGrantable, sanitizePermissions, type Permissions, type UserDto } from '@attentiveid/shared'
import { createApp } from '../app'
import { createTokenService } from './token-service'
import { createRoleGuardPlugin } from './role-guard'
import { authorizeCustom, CUSTOM_ROUTE_RULES, customMayAccessForm } from './custom-access'
import { canHandleFeedback } from './feedback-handlers'
import { isOwnerUser } from './owner'
import { canAssignRole, canChangeAccess } from './user-management-policy'

const ID = '11111111-1111-4111-8111-111111111111'
const tokenService = createTokenService({
  secret: 'attentive_test_secret_key_32bytes_minimum_length_required!',
  store: { insert: async () => {}, findByHash: async () => null, revokeByHash: async () => {}, revokeAllForUser: async () => {} } as never,
})
const account = (role: UserDto['role'], permissions?: Permissions): UserDto => ({
  id: ID, email: 'custom@example.test', name: 'Custom', role, status: 'active', psychologistId: null, lastLoginAt: null,
  createdAt: '2026-09-01T00:00:00Z', updatedAt: '2026-09-01T00:00:00Z', ...(permissions ? { permissions } : {}),
})

const everything: Permissions = Object.fromEntries(
  ACCESS_MODULES.map((module) => [module.id, [...'CRUD'].filter((a) => isGrantable(module, a as never)).join('')]).filter(([, letters]) => letters),
)

const appFor = (user: UserDto) => createApp({
  frontendOrigin: 'http://localhost:5173',
  landingRepository: { getPublished: async () => null, getRevision: async () => null },
  psychologistsRepository: { list: async () => [], featured: async () => [], getBySlug: async () => ({ status: 'notFound' }) },
  tokenService,
  userRepository: { findById: async () => user, findByEmail: async () => null, updateLastLogin: async () => {} },
  verifyPassword: async () => false,
  landingHistory: {},
  db: {},
} as never)

/** Routes only a signed-in staff member reaches, with the values their patterns need. */
const staffRoutes = (app: ReturnType<typeof appFor>) => app.routes
  .map((route) => ({ method: route.method.toUpperCase(), path: route.path }))
  .filter((route) => route.path.startsWith('/api/admin/') || route.path.startsWith('/api/psychologist/') || route.path.startsWith('/api/auth/me/'))
const concrete = (path: string) => path.replace(':instrument', 'mhcu').replace(':kind', 'client').replace(':action', 'pause').replace(/:[a-zA-Z]+/g, ID)
const statusOf = async (app: ReturnType<typeof appFor>, user: UserDto, method: string, path: string) => (await app.handle(new Request(`http://localhost${concrete(path)}`, {
  method,
  headers: { Authorization: `Bearer ${tokenService.issueAccessToken(user).accessToken}`, 'Content-Type': 'application/json' },
  body: method === 'GET' || method === 'DELETE' ? undefined : '{}',
}))).status

describe('custom accounts on the real routes', () => {
  it('names only routes that exist', () => {
    const known = new Set(staffRoutes(appFor(account('custom', {}))).map((route) => `${route.method} ${route.path}`))
    expect(Object.keys(CUSTOM_ROUTE_RULES).filter((key) => !known.has(key))).toEqual([])
  })

  it('refuses every staff route when nothing is ticked, except their own account and the start page', async () => {
    const user = account('custom', {})
    const app = appFor(user)
    const open: string[] = []
    for (const route of staffRoutes(app)) {
      const status = await statusOf(app, user, route.method, route.path)
      // 422: the body was rejected before the guard ran; nothing was executed either.
      if (status !== 403 && status !== 422) open.push(`${route.method} ${route.path}`)
    }
    expect(open.sort()).toEqual(Object.keys(CUSTOM_ROUTE_RULES).filter((key) => CUSTOM_ROUTE_RULES[key] === 'always').sort())
  })

  it('keeps unlisted routes shut even with every box ticked', async () => {
    const user = account('custom', everything)
    const app = appFor(user)
    const open: string[] = []
    for (const route of staffRoutes(app)) {
      if (CUSTOM_ROUTE_RULES[`${route.method} ${route.path}`]) continue
      const status = await statusOf(app, user, route.method, route.path)
      if (status !== 403 && status !== 422) open.push(`${route.method} ${route.path} ${status}`)
    }
    expect(open).toEqual([])
  })

  it('opens exactly what is ticked', async () => {
    const user = account('custom', { bookings: 'R' })
    const app = appFor(user)
    expect(await statusOf(app, user, 'GET', '/api/admin/bookings')).not.toBe(403)
    expect(await statusOf(app, user, 'PATCH', '/api/admin/bookings/:id/status')).not.toBe(200)
    expect(await statusOf(app, user, 'GET', '/api/admin/prayers')).toBe(403)
    expect(await statusOf(app, user, 'GET', '/api/admin/users')).toBe(403)
  })

  it('requires landing:U for POST /api/admin/landing/upload-highlight-media and denies testimonials:U or team:U', () => {
    expect(authorizeCustom('POST', '/api/admin/landing/upload-highlight-media', {}, { testimonials: 'RU' })).toBeNull()
    expect(authorizeCustom('POST', '/api/admin/landing/upload-highlight-media', {}, { team: 'CRU' })).toBeNull()
    expect(authorizeCustom('POST', '/api/admin/landing/upload-highlight-media', {}, { landing: 'R' })).toBeNull()
    expect(authorizeCustom('POST', '/api/admin/landing/upload-highlight-media', {}, { landing: 'RU' })).not.toBeNull()
  })

  it('enforces the full landing/history/media custom-role RBAC matrix on the real createApp', async () => {
    const uploadStatus = async (app: ReturnType<typeof appFor>, user: UserDto, path: string) => {
      const fd = new FormData()
      fd.append('file', new File([new Uint8Array([0x52, 0x49, 0x46, 0x46])], 'file.webp', { type: 'image/webp' }))
      return (await app.handle(new Request(`http://localhost${path}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${tokenService.issueAccessToken(user).accessToken}` },
        body: fd,
      }))).status
    }

    const testiOnly = account('custom', { testimonials: 'RU' })
    const testiApp = appFor(testiOnly)
    // Allowed to read/write landing endpoints (handler enforces withinGrant)
    expect(await statusOf(testiApp, testiOnly, 'GET', '/api/admin/landing')).not.toBe(403)
    expect(await statusOf(testiApp, testiOnly, 'PUT', '/api/admin/landing/draft')).not.toBe(403)
    expect(await statusOf(testiApp, testiOnly, 'POST', '/api/admin/landing/publish')).not.toBe(403)
    expect(await statusOf(testiApp, testiOnly, 'POST', '/api/admin/landing/preview')).not.toBe(403)
    expect(await uploadStatus(testiApp, testiOnly, '/api/admin/landing/upload-image')).not.toBe(403)
    // Denied on history, restore, schedule, and highlight-media upload
    expect(await statusOf(testiApp, testiOnly, 'GET', '/api/admin/landing/history')).toBe(403)
    expect(await statusOf(testiApp, testiOnly, 'GET', '/api/admin/landing/history/:id')).toBe(403)
    expect(await statusOf(testiApp, testiOnly, 'POST', '/api/admin/landing/history/:id/restore')).toBe(403)
    expect(await statusOf(testiApp, testiOnly, 'POST', '/api/admin/landing/history/:id/restore-highlight')).toBe(403)
    expect(await statusOf(testiApp, testiOnly, 'POST', '/api/admin/landing/schedule')).toBe(403)
    expect(await statusOf(testiApp, testiOnly, 'DELETE', '/api/admin/landing/schedule/:id')).toBe(403)
    expect(await uploadStatus(testiApp, testiOnly, '/api/admin/landing/upload-highlight-media')).toBe(403)

    const landingReadOnly = account('custom', { landing: 'R' })
    const readApp = appFor(landingReadOnly)
    expect(await statusOf(readApp, landingReadOnly, 'GET', '/api/admin/landing')).not.toBe(403)
    expect(await statusOf(readApp, landingReadOnly, 'GET', '/api/admin/landing/history')).not.toBe(403)
    expect(await statusOf(readApp, landingReadOnly, 'GET', '/api/admin/landing/history/:id')).not.toBe(403)
    // Denied on all mutations
    expect(await statusOf(readApp, landingReadOnly, 'PUT', '/api/admin/landing/draft')).toBe(403)
    expect(await statusOf(readApp, landingReadOnly, 'POST', '/api/admin/landing/publish')).toBe(403)
    expect(await statusOf(readApp, landingReadOnly, 'POST', '/api/admin/landing/preview')).toBe(403)
    expect(await statusOf(readApp, landingReadOnly, 'POST', '/api/admin/landing/history/:id/restore')).toBe(403)
    expect(await statusOf(readApp, landingReadOnly, 'POST', '/api/admin/landing/history/:id/restore-highlight')).toBe(403)
    expect(await statusOf(readApp, landingReadOnly, 'POST', '/api/admin/landing/schedule')).toBe(403)
    expect(await statusOf(readApp, landingReadOnly, 'DELETE', '/api/admin/landing/schedule/:id')).toBe(403)
    expect(await uploadStatus(readApp, landingReadOnly, '/api/admin/landing/upload-image')).toBe(403)
    expect(await uploadStatus(readApp, landingReadOnly, '/api/admin/landing/upload-highlight-media')).toBe(403)
  })
})

describe('the guard', () => {
  const guarded = (user: UserDto) => new Elysia()
    .use(createRoleGuardPlugin({ tokenService, userRepository: { findById: async () => user } }))
    .get('/api/admin/bookings', ({ currentUser }: any) => ({ role: currentUser.role, owner: isOwnerUser(currentUser), handler: canHandleFeedback(currentUser) }), { requireRole: ['admin'] })
    .delete('/api/admin/bookings/:id', () => 'deleted', { requireRole: ['admin'] })
  const call = (user: UserDto, method: string, path: string) => guarded(user).handle(new Request(`http://localhost${path}`, { method, headers: { Authorization: `Bearer ${tokenService.issueAccessToken(user).accessToken}` } }))

  it('lets a granted request through as an admin, never as owner or report handler', async () => {
    const user = { ...account('custom', { bookings: 'RU' }), email: 'nico.alex.ha@gmail.com' }
    const response = await call(user, 'GET', '/api/admin/bookings')
    expect(await response.json()).toEqual({ role: 'admin', owner: false, handler: false })
    expect((await call(user, 'DELETE', `/api/admin/bookings/${ID}`)).status).toBe(403)
  })

  it('leaves the built-in roles as they were', async () => {
    expect((await call(account('admin'), 'GET', '/api/admin/bookings')).status).toBe(200)
    expect((await call(account('superadmin'), 'DELETE', `/api/admin/bookings/${ID}`)).status).toBe(200)
    expect((await call(account('psychologist'), 'GET', '/api/admin/bookings')).status).toBe(403)
  })
})

describe('boxes', () => {
  it('drops locked, unknown and made-up values, and adds read', () => {
    expect(sanitizePermissions({ bookings: 'UD', roles: 'RU', users: 'CRUD', 'free-session': 'R', reports: 'RU', nothing: 'R', prayers: 'X', qr: 7 }))
      .toEqual({ bookings: 'RU', users: 'R', reports: 'R' })
    expect(sanitizePermissions(null)).toEqual({})
  })

  it('keeps MHCU and GSC apart on the shared result routes', () => {
    const gscOnly = authorizeCustom('GET', '/api/admin/assessments/:id', {}, { gsc: 'R' })
    expect(gscOnly).not.toBeNull()
    expect(customMayAccessForm({ customGrant: gscOnly! }, 'gsc')).toBe(true)
    expect(customMayAccessForm({ customGrant: gscOnly! }, 'mhcu')).toBe(false)
    expect(authorizeCustom('GET', '/api/admin/assessment-lists/:instrument', { instrument: 'mhcu' }, { gsc: 'R' })).toBeNull()
    expect(authorizeCustom('GET', '/api/admin/assessments/:id/proof', {}, { gsc: 'R' })).toBeNull()
  })

  it('needs both add and change for an Excel import', () => {
    expect(authorizeCustom('POST', '/api/admin/email/import', {}, { 'email-contacts': 'RC' })).toBeNull()
    expect(authorizeCustom('POST', '/api/admin/email/import', {}, { 'email-contacts': 'CRU' })).not.toBeNull()
  })
})

describe('who may give a role', () => {
  const boss = { id: 'a', role: 'superadmin' as const }
  const admin = { id: 'b', role: 'admin' as const }
  const other = { id: 'c', role: 'psychologist' as const }

  it('is the superadmin only for changes and for custom', () => {
    expect(canChangeAccess(boss, other, false).ok).toBe(true)
    expect(canChangeAccess(admin, other, false).ok).toBe(false)
    expect(canAssignRole(admin, 'custom').ok).toBe(false)
    expect(canAssignRole(admin, 'admin').ok).toBe(true)
    expect(canAssignRole(boss, 'custom').ok).toBe(true)
  })

  it('never changes yourself or the owner account', () => {
    expect(canChangeAccess(boss, boss, false).ok).toBe(false)
    expect(canChangeAccess(boss, other, true).ok).toBe(false)
  })
})
