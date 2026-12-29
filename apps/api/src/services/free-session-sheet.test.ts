import { describe, expect, it } from 'bun:test'
import { FREE_SESSION_REPORT_HEADERS, type FreeSessionRecord } from '@attentiveid/shared'
import {
  PLAN_SHEET_HEADERS,
  alignFreeSessionRow,
  appendFreeSessionRecords,
  freeSessionRecordsToXlsx,
  sheetColumnLetter,
  sheetRowId,
  toJakartaIso,
} from './free-session-sheet'
import { createFreeSessionSheetSync } from './free-session-sheet-sync'
import { readXlsx } from './xlsx'

const record = (overrides: Partial<FreeSessionRecord> = {}): FreeSessionRecord => ({
  id: '9859e91a-e3c0-4a11-8bbb-000000000001',
  createdAt: '2026-10-01T02:13:09.000Z',
  name: 'Ervina Rahayu',
  age: 29,
  gender: 'perempuan',
  phone: '87880406066',
  email: 'ervina@example.com',
  keluhan: 'hubungan',
  keluhanDetail: '=HYPERLINK("http://evil")',
  ...overrides,
})

// Headers exactly as the live sheet has them (columns K-N come from the old form).
const HEADERS = ['ID', 'Timestamp', 'Nama', 'Umur', 'Jenis Kelamin', 'Nomor WhatsApp', 'Email', 'Keluhan (kode)', 'Keluhan (label)', 'Ceritakan lebih lanjut', 'Setuju dihubungi', 'IP', 'Pekerjaan', 'Kota']

describe('free session sheet rows', () => {
  it('formats the id and the Jakarta timestamp like the existing rows', () => {
    expect(sheetRowId('9859e91a-e3c0-4a11-8bbb-000000000001')).toBe('9859e91ae3c0')
    expect(toJakartaIso('2026-10-01T02:13:09.000Z')).toBe('2026-10-01T09:13:09+07:00')
  })

  it('fills the sheet columns in the sheet order, leaves columns the form does not collect empty, and neutralises formulas', () => {
    const row = alignFreeSessionRow(HEADERS, record())
    expect(row.slice(0, 9)).toEqual(['9859e91ae3c0', '2026-10-01T09:13:09+07:00', 'Ervina Rahayu', 29, 'Perempuan', '87880406066', 'ervina@example.com', 'hubungan', 'Masalah hubungan / keluarga'])
    expect(row[9]).toBe("'=HYPERLINK(\"http://evil\")")
    expect(row.slice(10)).toEqual(['Ya', '', '', ''])
  })

  it('sends age, sessions and fee as numbers, keeps the phone number as text, and leaves unanswered ones empty', () => {
    const headers = ['Umur', 'Nomor WhatsApp', 'Perkiraan sesi lanjutan', 'Biaya per sesi lanjutan (Rp)']
    expect(alignFreeSessionRow(headers, record({ phone: '081234567890', planSessions: 8, planFee: 200_000 }))).toEqual([29, '081234567890', 8, 200000])
    expect(alignFreeSessionRow(headers, record({ phone: '081234567890' }))).toEqual([29, '081234567890', '', ''])
  })

  it('follows a re-ordered or truncated header row', () => {
    const row = alignFreeSessionRow(['Nama', 'Setuju dihub', 'ID'], record())
    expect(row).toEqual(['Ervina Rahayu', 'Ya', '9859e91ae3c0'])
  })

  it('converts zero-based column indices to spreadsheet letters', () => {
    expect(sheetColumnLetter(0)).toBe('A')
    expect(sheetColumnLetter(25)).toBe('Z')
    expect(sheetColumnLetter(26)).toBe('AA')
    expect(sheetColumnLetter(27)).toBe('AB')
  })

  it('round-trips records through freeSessionRecordsToXlsx with neutralized formulas', () => {
    const item = record({
      planIntent: 'lanjut',
      planGoal: '=CMD()',
      planSessions: 8,
      planFee: 200_000,
      planFeeReason: '+reason',
      planCommittedAt: '2026-10-01T02:13:09.000Z',
      formLang: 'en',
    })
    const buffer = freeSessionRecordsToXlsx([item])
    const sheets = readXlsx(buffer)
    expect(sheets).toHaveLength(1)
    expect(sheets[0]!.name).toBe('Sesi Gratis')
    expect(sheets[0]!.rows[0]).toEqual([...FREE_SESSION_REPORT_HEADERS])
    expect(sheets[0]!.rows[1]).toEqual([
      item.id,
      '2026-10-01T09:13:09+07:00',
      'Ervina Rahayu',
      '29',
      'Perempuan',
      '87880406066',
      'ervina@example.com',
      'hubungan',
      'Masalah hubungan / keluarga',
      "'=HYPERLINK(\"http://evil\")",
      'Akan melanjutkan',
      "'=CMD()",
      '8',
      '200000',
      "'+reason",
      'Ya',
      'EN',
    ])
  })
})

const config = { google: { clientId: 'c', clientSecret: 's', refreshToken: 'r-1234567890', spreadsheetId: 'sheet-1' }, spreadsheetId: 'sheet-1', sheetName: 'Sheet1' }

const fakeGoogle = (existingIds: string[] = [], headers: string[] = HEADERS) => {
  const calls: Array<{ url: string; method: string; body?: any }> = []
  const fetchFn = async (url: string, init: RequestInit) => {
    const method = String(init.method ?? 'GET')
    calls.push({ url, method, body: typeof init.body === 'string' && init.body.startsWith('{') ? JSON.parse(init.body) : undefined })
    const json = (value: unknown) => new Response(JSON.stringify(value), { status: 200, headers: { 'content-type': 'application/json' } })
    if (url.includes('oauth2.googleapis.com')) return json({ access_token: 'tok', expires_in: 3600 })
    if (url.includes('A1%3AAZ1') || url.includes('A1:AZ1')) return json({ values: [headers] })
    if (url.includes('A2%3AA') || url.includes('A2:A')) return json({ values: existingIds.map((id) => [id]) })
    if (method === 'PUT') return json({ updatedCells: 7 })
    if (url.includes(':append')) return json({ updates: { updatedRows: 1 } })
    return new Response('nope', { status: 404 })
  }
  return { fetchFn, calls }
}

describe('appendFreeSessionRecords', () => {
  it('appends new rows (oldest first), never touches the header, and skips ids already in the sheet', async () => {
    const { fetchFn, calls } = fakeGoogle(['9859e91ae3c0'])
    const older = record({ id: 'aaaaaaaa-0000-4000-8000-000000000002', createdAt: '2026-10-01T01:00:00.000Z', name: 'Older' })
    const newer = record({ id: 'bbbbbbbb-0000-4000-8000-000000000003', createdAt: '2026-10-01T05:00:00.000Z', name: 'Newer' })
    const done = await appendFreeSessionRecords(config, [newer, record(), older], fetchFn)
    expect(done.sort()).toEqual([record().id, newer.id, older.id].sort())
    const append = calls.find((call) => call.url.includes(':append'))!
    expect(append.method).toBe('POST')
    expect(append.body.values.map((row: string[]) => row[2])).toEqual(['Older', 'Newer'])
    expect(calls.some((call) => call.method === 'PUT')).toBe(false)
  })

  it('refuses a sheet whose header row is not recognised', async () => {
    const fetchFn = async (url: string) =>
      url.includes('oauth2')
        ? new Response(JSON.stringify({ access_token: 't2', expires_in: 3600 }))
        : new Response(JSON.stringify({ values: [['Foo', 'Bar']] }))
    await expect(appendFreeSessionRecords({ ...config, google: { ...config.google, refreshToken: 'other-token-0000' } }, [record()], fetchFn as any)).rejects.toThrow('header row not recognised')
  })

  it('auto-extends missing plan headers on O1:U1 and neutralizes formulas in plan cells', async () => {
    const { fetchFn, calls } = fakeGoogle()
    const planned = record({
      id: 'cccccccc-0000-4000-8000-000000000004',
      planIntent: 'lanjut',
      planGoal: '=CMD()',
      planSessions: 6,
      planFee: 150_000,
      planFeeReason: '=CMD()',
      planCommittedAt: '2026-10-01T02:13:09.000Z',
      formLang: 'id',
    })
    await appendFreeSessionRecords(config, [planned], fetchFn)

    const put = calls.find((call) => call.method === 'PUT')!
    expect(put).toBeDefined()
    expect(decodeURIComponent(put.url)).toContain("'Sheet1'!O1:U1")
    expect(put.body.values).toEqual([PLAN_SHEET_HEADERS.map(([, title]) => title)])

    const append = calls.find((call) => call.url.includes(':append'))!
    expect(append.body.values[0].slice(14)).toEqual([
      'Akan melanjutkan',
      "'=CMD()",
      6,
      150000,
      "'=CMD()",
      'Ya',
      'ID',
    ])
  })

  it('makes zero PUT requests when the sheet header row already includes all 7 plan columns', async () => {
    const fullHeaders = [...HEADERS, ...PLAN_SHEET_HEADERS.map(([, title]) => title)]
    const { fetchFn, calls } = fakeGoogle([], fullHeaders)
    const planned = record({
      id: 'dddddddd-0000-4000-8000-000000000005',
      planIntent: 'ragu',
      planGoal: 'Mulai konseling rutin',
      planSessions: 4,
      planFee: 200_000,
      planFeeReason: null,
      planCommittedAt: '2026-10-01T02:13:09.000Z',
      formLang: 'en',
    })
    await appendFreeSessionRecords(config, [planned], fetchFn)
    expect(calls.some((call) => call.method === 'PUT')).toBe(false)
    const append = calls.find((call) => call.url.includes(':append'))!
    expect(append.body.values[0].slice(14)).toEqual([
      'Akan mempertimbangkan',
      'Mulai konseling rutin',
      4,
      200000,
      '',
      'Ya',
      'EN',
    ])
  })
})

describe('createFreeSessionSheetSync', () => {
  const memoryRepository = (rows: FreeSessionRecord[]) => {
    const synced = new Set<string>()
    const failed = new Map<string, string>()
    return {
      synced,
      failed,
      repository: {
        create: async () => ({ id: 'x' }),
        listAll: async () => rows,
        listUnsynced: async () => rows.filter((row) => !synced.has(row.id)),
        markSynced: async (ids: string[]) => ids.forEach((id) => { synced.add(id); failed.delete(id) }),
        markFailed: async (ids: string[], error: string) => ids.forEach((id) => failed.set(id, error)),
        sheetStatus: async () => ({ pending: rows.filter((row) => !synced.has(row.id)).length, failed: failed.size }),
      },
    }
  }

  it('marks rows synced on success and keeps them pending (with the error) when Google fails, then retries', async () => {
    const memory = memoryRepository([record()])
    let fail = true
    const { fetchFn } = fakeGoogle()
    const flaky = async (url: string, init: RequestInit) => (fail && url.includes(':append') ? new Response('boom', { status: 500 }) : fetchFn(url, init))
    const sync = createFreeSessionSheetSync({ repository: memory.repository as any, config, fetchFn: flaky as any })

    const first = await sync.syncPending()
    expect(first).toMatchObject({ configured: true, synced: 0, pending: 1, failed: 1 })
    expect(first.error).toContain('append failed')

    fail = false
    const second = await sync.syncPending()
    expect(second).toMatchObject({ synced: 1, pending: 0, failed: 0, error: null })
  })

  it('reports not configured without calling Google when credentials are missing', async () => {
    const memory = memoryRepository([record()])
    const sync = createFreeSessionSheetSync({ repository: memory.repository as any })
    const result = await sync.syncPending()
    expect(result).toMatchObject({ configured: false, synced: 0, pending: 1 })
    expect((await sync.status()).spreadsheetUrl).toBeNull()
  })

  it('re-runs automatically when a second submission arrives while appendFreeSessionRecords is in flight', async () => {
    const firstRow = record({ id: '11111111-0000-4000-8000-000000000001', name: 'First' })
    const secondRow = record({ id: '22222222-0000-4000-8000-000000000002', name: 'Second', createdAt: '2026-10-01T02:14:09.000Z' })
    const rows: FreeSessionRecord[] = [firstRow]
    const memory = memoryRepository(rows)
    const { fetchFn } = fakeGoogle()

    let appendCount = 0
    let releaseFirstAppend!: () => void
    let markFirstAppendEntered!: () => void
    const firstAppendEntered = new Promise<void>((resolve) => {
      markFirstAppendEntered = resolve
    })
    const fetchWrapper: typeof fetchFn = async (url: string, init: RequestInit) => {
      if (url.includes(':append') && appendCount++ === 0) {
        markFirstAppendEntered()
        await new Promise<void>((done) => { releaseFirstAppend = done })
      }
      return fetchFn(url, init)
    }

    const sync = createFreeSessionSheetSync({
      repository: memory.repository as any,
      config: { ...config, google: { ...config.google, refreshToken: 'r-concurrency-test' } },
      fetchFn: fetchWrapper as any,
    })

    const firstPromise = sync.syncPending()
    await firstAppendEntered

    rows.push(secondRow)
    const secondPromise = sync.syncPending()
    releaseFirstAppend()

    const [firstResult, secondResult] = await Promise.all([firstPromise, secondPromise])
    expect(firstResult).toMatchObject({ configured: true, synced: 2, pending: 0, failed: 0, error: null })
    expect(secondResult).toEqual(firstResult)
    expect(memory.synced.has(firstRow.id)).toBe(true)
    expect(memory.synced.has(secondRow.id)).toBe(true)
  })
})
