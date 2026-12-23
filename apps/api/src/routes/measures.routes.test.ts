import { describe, expect, it } from 'bun:test'
import { Elysia } from 'elysia'
import { PDFDocument, degrees } from 'pdf-lib'
import type { MeasureFileInfo, UserDto } from '@attentiveid/shared'
import { createTokenService } from '../security/token-service'
import { createMeasuresRoutes } from './measures.routes'
import type { MeasureRequestRecord, MeasuresRepository } from '../repositories/measures.repository'
import type { MailMessage, Mailer } from '../services/mailer'
import { latinOnly, watermarkMeasure, watermarkText } from '../services/measure-watermark'

const tokenService = createTokenService({ secret: 'test-secret-key-must-be-at-least-32-bytes-long-for-hmac-sha256-security' })
const user = (role: UserDto['role'], id: string): UserDto => ({
  id, email: `${id}@example.test`, name: id, role, status: 'active', psychologistId: null, lastLoginAt: null,
  createdAt: '2026-09-01T00:00:00Z', updatedAt: '2026-09-01T00:00:00Z',
})
const admin = user('admin', 'admin-1')
const psychologist = user('psychologist', 'psych-1')
const users = new Map([admin, psychologist].map((u) => [u.id, u]))

const memoryRepository = () => {
  const files = new Map<string, { info: MeasureFileInfo; data: Buffer }>()
  const rows = new Map<string, MeasureRequestRecord & { tokenHash: string | null }>()
  const repository: MeasuresRepository = {
    fileInfo: async (m) => files.get(m)?.info ?? null,
    fileData: async (m) => files.get(m)?.data ?? null,
    saveFile: async (m, fileName, data) => { files.set(m, { info: { fileName, byteSize: data.byteLength, updatedAt: '2026-10-01T00:00:00.000Z' }, data }) },
    removeFile: async (m) => files.delete(m),
    createRequest: async (measure, code, input) => {
      const row = {
        id: crypto.randomUUID(), measure, code, name: input.name, email: input.email, institution: input.institution, purpose: input.purpose, lang: input.lang,
        status: 'pending' as const, createdAt: '2026-10-15T00:00:00.000Z', decidedAt: null, decidedBy: null, linkExpiresAt: null, downloadedAt: null, tokenHash: null,
      }
      rows.set(row.id, row)
      return row
    },
    listRequests: async () => [...rows.values()].map(({ tokenHash: _, ...row }) => row),
    getRequest: async (id) => rows.get(id) ?? null,
    findByTokenHash: async (hash) => { const row = [...rows.values()].find((r) => r.tokenHash === hash); return row ? { ...row } : null },
    decide: async (id, d) => {
      const row = rows.get(id)!
      Object.assign(row, { status: d.status, tokenHash: d.tokenHash, linkExpiresAt: d.linkExpiresAt?.toISOString() ?? null, decidedAt: d.decidedAt?.toISOString() ?? null, decidedBy: d.decidedBy, downloadedAt: null })
    },
    claimDownload: async (hash, at) => {
      const row = [...rows.values()].find((r) => r.tokenHash === hash)
      if (!row || row.status !== 'approved' || row.downloadedAt || !row.linkExpiresAt || new Date(row.linkExpiresAt) <= at) return false
      row.downloadedAt = at.toISOString()
      return true
    },
    removeRequest: async (id) => rows.delete(id),
  }
  return { repository, rows }
}

const makePdf = async (rotation = 0) => {
  const doc = await PDFDocument.create()
  for (let i = 0; i < 2; i++) doc.addPage([595, 842]).setRotation(degrees(rotation))
  return Buffer.from(await doc.save())
}

const body = (over: Record<string, unknown> = {}) => ({
  name: 'Siti Rahma', email: 'siti@example.test', institution: 'Universitas Contoh',
  purpose: 'Skripsi tentang kontrol diri pada mahasiswa.', agreed: true, ...over,
})

const setup = () => {
  const sent: MailMessage[] = []
  const mail = { fail: false }
  // A fake mailer: nothing leaves the machine.
  const mailer: Mailer = { isConfigured: true, send: async (message) => { if (mail.fail) throw new Error('smtp'); sent.push(message) } }
  const clock = { now: new Date('2026-10-15T00:00:00Z') }
  const { repository, rows } = memoryRepository()
  const app = new Elysia().use(createMeasuresRoutes({
    tokenService, userRepository: { findById: async (id) => users.get(id) ?? null },
    repository, mailer, notifyEmail: 'staff@example.test', siteOrigin: 'https://site.example.test', now: () => clock.now,
  }))
  const auth = (u: UserDto) => ({ Authorization: `Bearer ${tokenService.issueAccessToken(u).accessToken}` })
  const call = (method: string, path: string, data?: unknown, headers: Record<string, string> = {}) =>
    app.handle(new Request(`http://localhost${path}`, { method, headers: { 'Content-Type': 'application/json', ...headers }, ...(data === undefined ? {} : { body: JSON.stringify(data) }) }))
  const upload = (pdf: Buffer, headers = auth(admin)) => {
    const form = new FormData()
    form.append('file', new File([pdf], 'skala.pdf', { type: 'application/pdf' }))
    return app.handle(new Request('http://localhost/api/admin/measures/kontrol-diri/document', { method: 'POST', headers, body: form }))
  }
  const ask = (over: Record<string, unknown> = {}, ip = '10.0.0.1') => call('POST', '/api/public/measures/kontrol-diri/requests', body(over), { 'x-forwarded-for': ip })
  const decide = (id: string, action: string, as = admin) => call('PUT', `/api/admin/measures/requests/${id}`, { action }, auth(as))
  const lastToken = () => /unduh#([A-Za-z0-9_-]+)/.exec(sent.at(-1)!.text)![1]!
  /** Upload, ask and approve; returns the token the visitor got by e-mail. */
  const approved = async () => {
    await upload(await makePdf())
    await ask()
    const id = [...rows.keys()][0]!
    expect((await decide(id, 'approve')).status).toBe(200)
    return { id, token: lastToken() }
  }
  const download = (token: string) => call('POST', '/api/public/measures/download', { token })
  const check = async (token: string) => ((await (await call('POST', '/api/public/measures/download/check', { token })).json()) as { link: string }).link
  return { app, rows, sent, mail, clock, call, auth, upload, ask, decide, approved, download, check }
}

describe('gated scale download', () => {
  it('stays closed until staff upload the file', async () => {
    const { call, ask, upload } = setup()
    expect(((await (await call('GET', '/api/content/measures/kontrol-diri')).json()) as { available: boolean }).available).toBe(false)
    expect((await ask()).status).toBe(404)
    await upload(await makePdf())
    expect(((await (await call('GET', '/api/content/measures/kontrol-diri')).json()) as { available: boolean }).available).toBe(true)
  })

  it('keeps the portal endpoints and the file closed to visitors and psychologists', async () => {
    const { call, auth, upload, decide, ask, rows } = setup()
    expect((await call('GET', '/api/admin/measures')).status).toBe(401)
    expect((await call('GET', '/api/admin/measures', undefined, auth(psychologist))).status).toBe(403)
    expect((await upload(await makePdf(), auth(psychologist))).status).toBe(403)
    await upload(await makePdf())
    await ask()
    expect((await decide([...rows.keys()][0]!, 'approve', psychologist)).status).toBe(403)
    // No address hands out the stored file.
    for (const path of ['/api/content/measures/kontrol-diri/document', '/api/admin/measures/kontrol-diri/document']) {
      expect((await call('GET', path)).status).toBe(404)
    }
  })

  it('lets an admin remove the file, which closes the page and stops unused links', async () => {
    const { call, auth, ask, approved, download } = setup()
    const { token } = await approved()
    expect((await call('DELETE', '/api/admin/measures/kontrol-diri/document')).status).toBe(401)
    expect((await call('DELETE', '/api/admin/measures/kontrol-diri/document', undefined, auth(psychologist))).status).toBe(403)
    expect((await call('DELETE', '/api/admin/measures/kontrol-diri/document', undefined, auth(admin))).status).toBe(200)
    expect(((await (await call('GET', '/api/content/measures/kontrol-diri')).json()) as { available: boolean }).available).toBe(false)
    expect((await ask()).status).toBe(404)
    expect((await download(token)).status).toBe(503)
    expect((await call('DELETE', '/api/admin/measures/kontrol-diri/document', undefined, auth(admin))).status).toBe(404)
  })

  it('refuses a file that is not a PDF', async () => {
    const { upload } = setup()
    expect((await upload(Buffer.from('PK not a pdf'))).status).toBe(400)
  })

  it('tells staff about a request, without an approve link in the e-mail', async () => {
    const { upload, ask, sent, rows } = setup()
    await upload(await makePdf())
    expect((await ask({ name: 'Siti\r\nBcc: x@example.test' })).status).toBe(201)
    expect(sent).toHaveLength(1)
    expect(sent[0]!.to).toBe('staff@example.test')
    expect(sent[0]!.subject).not.toMatch(/[\r\n]/)
    expect(sent[0]!.text).toContain('https://site.example.test/dashboard/measures')
    expect(sent[0]!.text).not.toContain('unduh#')
    expect([...rows.values()][0]!.status).toBe('pending')
  })

  it('validates the form, ignores bots and limits repeats', async () => {
    const { upload, ask, sent, rows } = setup()
    await upload(await makePdf())
    expect((await ask({ agreed: false })).status).toBe(400)
    expect((await ask({ email: 'nope' })).status).toBe(400)
    expect((await ask({ website: 'spam' })).status).toBe(200)
    expect(rows.size).toBe(0)
    for (let i = 0; i < 3; i++) expect((await ask()).status).toBe(201)
    expect((await ask()).status).toBe(429)
    expect(sent).toHaveLength(3)
  })

  it('e-mails a one-time link: looking does not use it, downloading does', async () => {
    const { approved, download, check, sent, rows } = setup()
    const { id, token } = await approved()
    expect(sent.at(-1)!.to).toBe('siti@example.test')
    expect(rows.get(id)!.tokenHash).not.toBe(token)
    expect(await check(token)).toBe('ready')
    expect(await check(token)).toBe('ready')
    const first = await download(token)
    expect(first.status).toBe(200)
    expect(first.headers.get('content-type')).toBe('application/pdf')
    expect(first.headers.get('cache-control')).toBe('no-store')
    expect((await PDFDocument.load(await first.arrayBuffer())).getPageCount()).toBe(2)
    expect(await check(token)).toBe('used')
    expect((await download(token)).status).toBe(410)
  })

  it('gives the file once when two clicks arrive together', async () => {
    const { approved, download } = setup()
    const { token } = await approved()
    const statuses = (await Promise.all([download(token), download(token)])).map((r) => r.status).sort()
    expect(statuses).toEqual([200, 410])
  })

  it('expires after 7 days, and a new link replaces the old one', async () => {
    const { approved, download, check, clock, decide } = setup()
    const { id, token } = await approved()
    clock.now = new Date('2026-10-22T00:00:01Z')
    expect(await check(token)).toBe('expired')
    expect((await download(token)).status).toBe(410)
    expect((await decide(id, 'approve')).status).toBe(200)
    expect(await check(token)).toBe('invalid')
  })

  it('rejects: an e-mail, no link, and no second thoughts', async () => {
    const { upload, ask, decide, sent, rows } = setup()
    await upload(await makePdf())
    await ask()
    const id = [...rows.keys()][0]!
    expect((await decide(id, 'reject')).status).toBe(200)
    expect(sent.at(-1)!.text).not.toContain('unduh#')
    expect((await decide(id, 'approve')).status).toBe(409)
  })

  it('leaves the request waiting when the answer cannot be e-mailed', async () => {
    const { upload, ask, decide, mail, rows } = setup()
    await upload(await makePdf())
    await ask()
    const id = [...rows.keys()][0]!
    mail.fail = true
    expect((await decide(id, 'approve')).status).toBe(502)
    expect(rows.get(id)!.status).toBe('pending')
    expect(rows.get(id)!.tokenHash).toBeNull()
  })

  it('deletes a request and ignores made-up tokens', async () => {
    const { approved, call, auth, check, download } = setup()
    const { id, token } = await approved()
    expect(await check('x'.repeat(43))).toBe('invalid')
    expect((await download('short')).status).toBe(410)
    expect((await call('DELETE', `/api/admin/measures/requests/${id}`, undefined, auth(admin))).status).toBe(200)
    expect(await check(token)).toBe('invalid')
  })
})

describe('watermark', () => {
  const holder = { name: 'Siti Rahma', email: 'siti@example.test', code: 'AU-1234ABCD', date: new Date('2026-10-15T20:00:00Z') }

  it('names the holder and the Jakarta date', () => {
    expect(watermarkText(holder).footer).toBe('Diberikan kepada Siti Rahma (siti@example.test), 16 Oktober 2026, ID AU-1234ABCD. Untuk riset, dilarang disebarluaskan.')
  })

  it('copes with names the PDF font cannot hold', async () => {
    expect(latinOnly('Đặng Šárka 李')).toBe('?ang Sárka ?')
    for (const rotation of [0, 90, 180, 270]) {
      const marked = await watermarkMeasure(await makePdf(rotation), { ...holder, name: '李 Đặng'.repeat(12) })
      expect((await PDFDocument.load(marked)).getPageCount()).toBe(2)
    }
  })

  it('writes the mark into every page', async () => {
    const marked = await watermarkMeasure(await makePdf(), holder)
    const pages = (await PDFDocument.load(marked)).getPages()
    for (const page of pages) expect(page.node.Contents()).toBeDefined()
    expect(marked.byteLength).toBeGreaterThan((await makePdf()).byteLength)
  })
})
