import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { Elysia, t } from 'elysia'
import { MEASURE_LINK_DAYS, MEASURE_MAX_PDF_BYTES, findMeasure, validateMeasureRequest, type MeasureLinkState } from '@attentiveid/shared'
import { createRoleGuardPlugin } from '../security/role-guard'
import { clientAddress } from '../security/login-throttle'
import { createWindowLimit } from '../security/window-limit'
import type { MeasureRequestRecord, MeasuresRepository } from '../repositories/measures.repository'
import type { Mailer } from '../services/mailer'
import { MeasurePdfError, watermarkMeasure } from '../services/measure-watermark'
import { buildMeasureApprovedEmail, buildMeasureRejectedEmail, buildMeasureStaffEmail } from '../services/measure-emails'
import type { AuthTokenService, AuthUserRepository } from './auth'

export interface MeasuresRoutesDependencies {
  tokenService: Pick<AuthTokenService, 'verifyAccessToken'>
  userRepository: Pick<AuthUserRepository, 'findById'>
  repository: MeasuresRepository
  mailer?: Mailer
  /** Staff inbox that hears about new requests. */
  notifyEmail: string
  siteOrigin?: string
  now?: () => Date
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const TOKEN = /^[A-Za-z0-9_-]{43}$/
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')
const safeFileName = (name: string) => name.replace(/[^A-Za-z0-9._-]+/g, '-').slice(0, 120) || 'alat-ukur.pdf'

const fail = (set: any, status: number, message: string) => {
  set.status = status
  return { status: 'error', message }
}

const linkState = (request: MeasureRequestRecord | null, now: Date): MeasureLinkState => {
  if (!request || request.status !== 'approved' || !request.linkExpiresAt) return 'invalid'
  if (request.downloadedAt) return 'used'
  return new Date(request.linkExpiresAt) > now ? 'ready' : 'expired'
}

export const createMeasuresRoutes = (dependencies: MeasuresRoutesDependencies) => {
  const roleGuard = createRoleGuardPlugin({ tokenService: dependencies.tokenService, userRepository: dependencies.userRepository })
  const repository = dependencies.repository
  const now = dependencies.now ?? (() => new Date())
  const requestLimit = createWindowLimit(3, 60 * 60 * 1000)
  const requestCeiling = createWindowLimit(40, 60 * 60 * 1000)
  const downloadLimit = createWindowLimit(30, 10 * 60 * 1000)
  // Requests being decided right now, so two admins (or two clicks) cannot send two links.
  const deciding = new Set<string>()

  const lookup = async (body: any) => {
    const token = typeof body?.token === 'string' && TOKEN.test(body.token) ? body.token : ''
    if (!token) return { request: null, tokenHash: '' }
    const tokenHash = hashToken(token)
    return { request: await repository.findByTokenHash(tokenHash), tokenHash }
  }

  return new Elysia({ name: 'measures-routes' })
    .use(roleGuard)
    // ---- Public -----------------------------------------------------------
    .get('/api/content/measures/:slug', async ({ params: { slug }, set }: any) => {
      set.headers['cache-control'] = 'no-store'
      if (!findMeasure(slug)) return fail(set, 404, 'Alat ukur tidak ditemukan.')
      // Closed until staff have uploaded the file, so nobody asks for something that cannot be sent.
      return { status: 'success', available: Boolean(await repository.fileInfo(slug)) }
    }, { detail: { tags: ['Measures'], summary: 'Can this scale be requested?' } })
    .post('/api/public/measures/:slug/requests', async ({ params: { slug }, body, headers, set }: any) => {
      if (typeof body?.website === 'string' && body.website.trim()) return { status: 'success' }
      const measure = findMeasure(slug)
      if (!measure || !(await repository.fileInfo(slug))) return fail(set, 404, 'Alat ukur belum tersedia.')
      const parsed = validateMeasureRequest(body)
      if (!parsed.ok) {
        set.status = 400
        return { status: 'error', message: 'Lengkapi semua isian.', errors: parsed.errors }
      }
      if (!requestLimit.take(clientAddress(headers)) || !requestCeiling.take('all')) return fail(set, 429, 'Terlalu banyak permintaan. Coba lagi nanti.')
      const code = `AU-${randomBytes(4).toString('hex').toUpperCase()}`
      const request = await repository.createRequest(slug, code, parsed.value)
      // The request is stored; the e-mail is only a notice, so its failure is not the visitor's problem.
      if (dependencies.mailer?.isConfigured) {
        const mail = buildMeasureStaffEmail({ ...request, title: measure.titleId, siteOrigin: dependencies.siteOrigin })
        void dependencies.mailer.send({ to: dependencies.notifyEmail, replyTo: request.email, ...mail })
          .catch(() => console.error('[measures] notice e-mail failed'))
      }
      set.status = 201
      return { status: 'success' }
    }, { body: t.Any(), detail: { tags: ['Measures'], summary: 'Ask for a scale' } })
    // The token travels in the request body, never in an address. Looking does not use it up.
    .post('/api/public/measures/download/check', async ({ body, headers, set }: any) => {
      set.headers['cache-control'] = 'no-store'
      if (!downloadLimit.take(clientAddress(headers))) return fail(set, 429, 'Terlalu banyak percobaan. Coba lagi nanti.')
      const { request } = await lookup(body)
      return { status: 'success', link: linkState(request, now()) }
    }, { body: t.Any(), detail: { tags: ['Measures'], summary: 'State of a download link' } })
    .post('/api/public/measures/download', async ({ body, headers, set }: any) => {
      set.headers['cache-control'] = 'no-store'
      if (!downloadLimit.take(clientAddress(headers))) return fail(set, 429, 'Terlalu banyak percobaan. Coba lagi nanti.')
      const at = now()
      const { request, tokenHash } = await lookup(body)
      const state = linkState(request, at)
      if (!request || state !== 'ready') return fail(set, 410, state === 'used' ? 'Tautan sudah dipakai.' : 'Tautan tidak berlaku.')
      const file = await repository.fileData(request.measure)
      if (!file) return fail(set, 503, 'Berkas belum tersedia. Hubungi kami.')
      // Marked first, used up second: if marking fails the link still works.
      const marked = await watermarkMeasure(file, { name: request.name, email: request.email, code: request.code, date: at })
      if (!(await repository.claimDownload(tokenHash, at))) return fail(set, 410, 'Tautan sudah dipakai.')
      set.headers['content-type'] = 'application/pdf'
      set.headers['content-disposition'] = `attachment; filename="${safeFileName(`${request.measure}-${request.code}.pdf`)}"`
      return new Response(new Uint8Array(marked), { headers: set.headers })
    }, { body: t.Any(), detail: { tags: ['Measures'], summary: 'Download once, watermarked' } })
    // ---- Portal -----------------------------------------------------------
    .get('/api/admin/measures', async ({ set }: any) => {
      set.headers['cache-control'] = 'no-store'
      const [file, requests] = await Promise.all([repository.fileInfo('kontrol-diri'), repository.listRequests()])
      return { status: 'success', file, requests }
    }, { requireRole: 'admin', detail: { tags: ['Measures'], summary: 'File and requests' } })
    .post('/api/admin/measures/:slug/document', async ({ params: { slug }, body, set }: any) => {
      if (!findMeasure(slug)) return fail(set, 404, 'Alat ukur tidak ditemukan.')
      const file = body.file
      if (file.size > MEASURE_MAX_PDF_BYTES) return fail(set, 413, 'Ukuran PDF melebihi batas 10 MB.')
      const bytes = Buffer.from(await file.arrayBuffer())
      try {
        // A trial watermark: a file that cannot be marked is refused now, not when somebody downloads it.
        await watermarkMeasure(bytes, { name: 'Uji', email: 'uji@example.com', code: randomUUID().slice(0, 8), date: now() })
      } catch (error) {
        if (error instanceof MeasurePdfError) return fail(set, 400, error.message)
        return fail(set, 400, 'PDF ini tidak bisa diberi tanda air.')
      }
      await repository.saveFile(slug, safeFileName(file.name || 'alat-ukur.pdf'), bytes)
      return { status: 'success' }
    }, { requireRole: 'admin', body: t.Object({ file: t.File() }), detail: { tags: ['Measures'], summary: 'Upload the PDF' } })
    .delete('/api/admin/measures/:slug/document', async ({ params: { slug }, set }: any) =>
      findMeasure(slug) && (await repository.removeFile(slug)) ? { status: 'success' } : fail(set, 404, 'Berkas tidak ditemukan.'),
    { requireRole: 'admin', detail: { tags: ['Measures'], summary: 'Remove the PDF and close the request page' } })
    .put('/api/admin/measures/requests/:id', async ({ params: { id }, body, set, currentUser }: any) => {
      const action = body?.action
      if (action !== 'approve' && action !== 'reject') return fail(set, 400, 'Tindakan tidak dikenal.')
      const request = UUID.test(id) ? await repository.getRequest(id) : null
      const measure = request && findMeasure(request.measure)
      if (!request || !measure) return fail(set, 404, 'Permintaan tidak ditemukan.')
      if (request.status === 'rejected') return fail(set, 409, 'Permintaan ini sudah ditolak.')
      const mailer = dependencies.mailer
      if (!mailer?.isConfigured) return fail(set, 503, 'E-mail situs belum diatur, jadi jawaban tidak bisa dikirim.')
      if (action === 'approve' && !(await repository.fileInfo(request.measure))) return fail(set, 409, 'Unggah berkas PDF dulu.')
      if (deciding.has(id)) return fail(set, 409, 'Permintaan ini sedang diproses.')
      deciding.add(id)
      try {
        const decidedAt = now()
        const decided = { decidedAt, decidedBy: currentUser?.email ?? null }
        const site = { name: request.name, title: request.lang === 'en' ? measure.titleEn : measure.titleId, lang: request.lang, siteOrigin: dependencies.siteOrigin }
        let mail
        if (action === 'approve') {
          const token = randomBytes(32).toString('base64url')
          const linkExpiresAt = new Date(decidedAt.getTime() + MEASURE_LINK_DAYS * 86_400_000)
          await repository.decide(id, { status: 'approved', tokenHash: hashToken(token), linkExpiresAt, ...decided })
          mail = buildMeasureApprovedEmail({ ...site, token })
        } else {
          await repository.decide(id, { status: 'rejected', tokenHash: null, linkExpiresAt: null, ...decided })
          mail = buildMeasureRejectedEmail(site)
        }
        try {
          await mailer.send({ to: request.email, ...mail })
        } catch {
          console.error('[measures] answer e-mail failed')
          // Back to waiting, so the same button tries again.
          await repository.decide(id, { status: 'pending', tokenHash: null, linkExpiresAt: null, decidedAt: null, decidedBy: null })
          return fail(set, 502, 'E-mail gagal dikirim. Coba lagi.')
        }
        return { status: 'success' }
      } finally {
        deciding.delete(id)
      }
    }, { requireRole: 'admin', body: t.Any(), detail: { tags: ['Measures'], summary: 'Approve (or send a new link) or reject' } })
    .delete('/api/admin/measures/requests/:id', async ({ params: { id }, set }: any) =>
      UUID.test(id) && (await repository.removeRequest(id)) ? { status: 'success' } : fail(set, 404, 'Permintaan tidak ditemukan.'),
    { requireRole: 'admin', detail: { tags: ['Measures'], summary: "Delete a request and the person's data" } })
}
