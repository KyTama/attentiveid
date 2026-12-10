import { describe, expect, it } from 'bun:test'
import {
  buildFreeSessionWhatsAppUrl,
  dedupeFreeSessionRecords,
  FREE_SESSION_GENDER_OPTIONS,
  FREE_SESSION_REPORT_HEADERS,
  freeSessionRecordsToCsv,
  validateFreeSessionSubmission,
  type FreeSessionRecord,
} from './free-session'
import {
  FREE_SESSION_FEE_MAX,
  FREE_SESSION_FEE_MIN,
  FREE_SESSION_GOAL_MAX,
  FREE_SESSION_PLAN_SESSIONS,
  FREE_SESSION_REASON_MAX,
  planIntentLabel,
  validateFreeSessionPlan,
} from './free-session-plan'

const validInput = {
  eligible: 'baru',
  name: '  Nico   Testerson ',
  age: '24',
  gender: 'laki-laki',
  phone: '0812-3456-7890',
  email: 'nico@example.com',
  keluhan: 'cemas',
  keluhanDetail: ' Sulit tidur ',
  agreed: true,
}

describe('FREE_SESSION_GENDER_OPTIONS', () => {
  it('exposes clean Indonesian gender labels', () => {
    expect(FREE_SESSION_GENDER_OPTIONS.map((o) => o.label)).toEqual(['Perempuan', 'Laki-laki', 'Lainnya'])
  })
})

describe('validateFreeSessionSubmission', () => {
  it('accepts a complete submission and normalizes it', () => {
    const result = validateFreeSessionSubmission(validInput)
    expect(result).toEqual({
      ok: true,
      value: {
        name: 'Nico   Testerson',
        age: 24,
        gender: 'laki-laki',
        phone: '081234567890',
        email: 'nico@example.com',
        keluhan: 'cemas',
        keluhanDetail: 'Sulit tidur',
      },
    })
  })

  it('treats gender and detail as optional, and requires a valid email', () => {
    const result = validateFreeSessionSubmission({
      ...validInput,
      gender: '',
      keluhanDetail: '',
    })
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.value.gender).toBeNull()
      expect(result.value.email).toBe('nico@example.com')
      expect(result.value.keluhanDetail).toBeNull()
    }

    const missingEmail = validateFreeSessionSubmission({
      ...validInput,
      email: '   ',
    })
    expect(missingEmail.ok).toBe(false)
    if (!missingEmail.ok) {
      expect(Object.keys(missingEmail.errors)).toEqual(['email'])
    }
  })

  it('rejects returning users', () => {
    const result = validateFreeSessionSubmission({ ...validInput, eligible: 'lama' })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(Object.keys(result.errors)).toEqual(['eligible'])
  })

  it('reports every invalid field', () => {
    const result = validateFreeSessionSubmission({
      eligible: 'baru',
      name: 'A',
      age: '14',
      gender: 'x',
      phone: '123',
      email: 'not-an-email',
      keluhan: 'unknown',
      keluhanDetail: 'a'.repeat(501),
      agreed: false,
    })
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(Object.keys(result.errors).sort()).toEqual(
        ['age', 'agreed', 'email', 'gender', 'keluhan', 'keluhanDetail', 'name', 'phone'].sort(),
      )
    }
  })

  it('rejects non-object input and non-boolean consent', () => {
    expect(validateFreeSessionSubmission(null).ok).toBe(false)
    expect(validateFreeSessionSubmission({ ...validInput, agreed: 'true' }).ok).toBe(false)
  })

  it('enforces the age bounds', () => {
    expect(validateFreeSessionSubmission({ ...validInput, age: 15 }).ok).toBe(true)
    expect(validateFreeSessionSubmission({ ...validInput, age: 99 }).ok).toBe(true)
    expect(validateFreeSessionSubmission({ ...validInput, age: 100 }).ok).toBe(false)
    expect(validateFreeSessionSubmission({ ...validInput, age: '24.5' }).ok).toBe(false)
  })
})

describe('buildFreeSessionWhatsAppUrl', () => {
  it('encodes name and complaint into the wa.me message', () => {
    const url = buildFreeSessionWhatsAppUrl('+62 851-5641-0912', {
      name: 'Nico',
      keluhan: 'cemas',
      keluhanDetail: 'Sulit tidur',
    })
    expect(url.startsWith('https://wa.me/6285156410912?text=')).toBe(true)
    const message = decodeURIComponent(url.split('?text=')[1])
    expect(message).toContain('saya Nico')
    expect(message).toContain('Keluhan: Cemas / panik — Sulit tidur')
  })

  it('omits the dash when there is no detail', () => {
    const url = buildFreeSessionWhatsAppUrl('6285156410912', { name: 'Nico', keluhan: 'tidur', keluhanDetail: null })
    expect(decodeURIComponent(url.split('?text=')[1])).toContain('Keluhan: Sulit tidur')
  })
})

const record = (overrides: Partial<FreeSessionRecord>): FreeSessionRecord => ({
  id: 'id',
  createdAt: '2026-10-01T00:00:00.000Z',
  name: 'Nico Testerson',
  age: 24,
  gender: null,
  phone: '081234567890',
  email: null,
  keluhan: 'stres',
  keluhanDetail: null,
  ...overrides,
})

describe('dedupeFreeSessionRecords', () => {
  it('keeps the latest of duplicates by normalized name + phone, newest first', () => {
    const list = [
      record({ id: 'old', createdAt: '2026-10-01T00:00:00.000Z' }),
      record({ id: 'new', createdAt: '2026-10-03T00:00:00.000Z', name: ' NICO  testerson ', phone: '0812-3456-7890' }),
      record({ id: 'other', createdAt: '2026-10-02T00:00:00.000Z', name: 'Someone Else', phone: '089999999999' }),
    ]
    expect(dedupeFreeSessionRecords(list).map((r) => r.id)).toEqual(['new', 'other'])
  })

  it('does not mutate the input', () => {
    const list = [record({ id: 'a' }), record({ id: 'b', createdAt: '2026-10-02T00:00:00.000Z' })]
    dedupeFreeSessionRecords(list)
    expect(list.map((r) => r.id)).toEqual(['a', 'b'])
  })
})

describe('freeSessionRecordsToCsv', () => {
  it('writes a BOM, header and escaped rows', () => {
    const csv = freeSessionRecordsToCsv([record({ name: 'Nico "N" Test', keluhanDetail: 'a, b' })])
    expect(csv.startsWith('﻿"ID","Timestamp","Nama"')).toBe(true)
    expect(csv).toContain('"Nico ""N"" Test"')
    expect(csv).toContain('"a, b"')
    expect(csv.endsWith('\r\n')).toBe(true)
  })

  it('neutralizes spreadsheet formula injection', () => {
    const csv = freeSessionRecordsToCsv([record({ name: '=HYPERLINK("http://evil")', keluhanDetail: '+1+1' })])
    expect(csv).toContain(`"'=HYPERLINK(""http://evil"")"`)
    expect(csv).toContain(`"'+1+1"`)
  })

  it('writes 17 columns with empty trailing cells for legacy records', () => {
    const csv = freeSessionRecordsToCsv([record({})])
    const lines = csv.trimEnd().split('\r\n')
    expect(lines).toHaveLength(2)
    const headers = lines[0].replace(/^\uFEFF/, '').split(',')
    expect(headers).toHaveLength(17)
    expect(FREE_SESSION_REPORT_HEADERS).toHaveLength(17)
    expect(lines[1].endsWith(',"","","","","","",""')).toBe(true)
  })

  it('includes full plan cells and satu cells in CSV output', () => {
    const csv = freeSessionRecordsToCsv([
      record({
        id: 'full-1',
        planIntent: 'lanjut',
        planGoal: 'Mengelola cemas kerja',
        planSessions: 6,
        planFee: 150_000,
        planFeeReason: 'Sesuai anggaran',
        planCommittedAt: '2026-12-01T10:00:00.000Z',
        formLang: 'en',
      }),
      record({
        id: 'satu-1',
        planIntent: 'satu',
        planGoal: null,
        planSessions: null,
        planFee: null,
        planFeeReason: null,
        planCommittedAt: null,
        formLang: 'id',
      }),
    ])
    const [, fullLine, satuLine] = csv.trimEnd().split('\r\n')
    expect(fullLine.endsWith('"Akan melanjutkan","Mengelola cemas kerja","6","150000","Sesuai anggaran","Ya","EN"')).toBe(true)
    expect(satuLine.endsWith('"Hanya satu sesi","","","","","","ID"')).toBe(true)
  })

  it('neutralizes formula injection in planGoal and planFeeReason', () => {
    const csv = freeSessionRecordsToCsv([
      record({
        planIntent: 'ragu',
        planGoal: '=CMD()',
        planSessions: 4,
        planFee: 50_000,
        planFeeReason: '+SUM(A1:A2)',
        planCommittedAt: '2026-12-01T10:00:00.000Z',
        formLang: 'id',
      }),
    ])
    expect(csv).toContain(`"'=CMD()"`)
    expect(csv).toContain(`"'+SUM(A1:A2)"`)
  })
})

const validPlanInput = {
  intent: 'lanjut',
  goal: '  Mengelola stres dan tidur lebih teratur  ',
  sessions: 6,
  fee: 150_000,
  reason: '  Sesuai kemampuan bulanan  ',
  committed: true,
  lang: 'id',
}

describe('planIntentLabel', () => {
  it('returns Indonesian labels for known intents and empty string otherwise', () => {
    expect(planIntentLabel('lanjut')).toBe('Akan melanjutkan')
    expect(planIntentLabel('ragu')).toBe('Akan mempertimbangkan')
    expect(planIntentLabel('satu')).toBe('Hanya satu sesi')
    expect(planIntentLabel(null)).toBe('')
    expect(planIntentLabel(undefined)).toBe('')
    expect(planIntentLabel('unknown')).toBe('')
  })
})

describe('validateFreeSessionPlan', () => {
  it('accepts valid lanjut and ragu plans and trims strings', () => {
    const lanjut = validateFreeSessionPlan(validPlanInput)
    expect(lanjut).toEqual({
      ok: true,
      value: {
        intent: 'lanjut',
        goal: 'Mengelola stres dan tidur lebih teratur',
        plannedSessions: 6,
        feePerSession: 150_000,
        feeReason: 'Sesuai kemampuan bulanan',
        committed: true,
        lang: 'id',
      },
    })

    const ragu = validateFreeSessionPlan({ ...validPlanInput, intent: 'ragu', reason: '' })
    expect(ragu).toEqual({
      ok: true,
      value: {
        intent: 'ragu',
        goal: 'Mengelola stres dan tidur lebih teratur',
        plannedSessions: 6,
        feePerSession: 150_000,
        feeReason: null,
        committed: true,
        lang: 'id',
      },
    })
  })

  it('short-circuits for intent satu and ignores missing plan fields', () => {
    const result = validateFreeSessionPlan({
      intent: 'satu',
      goal: '',
      sessions: 99,
      fee: 0,
      reason: 'x',
      committed: false,
      lang: 'en',
    })
    expect(result).toEqual({
      ok: true,
      value: {
        intent: 'satu',
        goal: null,
        plannedSessions: null,
        feePerSession: null,
        feeReason: null,
        committed: false,
        lang: 'en',
      },
    })
  })

  it('enforces fee bounds and low-fee reason threshold', () => {
    expect(validateFreeSessionPlan({ ...validPlanInput, fee: FREE_SESSION_FEE_MIN, reason: '' }).ok).toBe(false)
    expect(validateFreeSessionPlan({ ...validPlanInput, fee: FREE_SESSION_FEE_MIN, reason: 'Pas' }).ok).toBe(true)

    const lowWithoutReason = validateFreeSessionPlan({ ...validPlanInput, fee: 99_999, reason: 'ab' })
    expect(lowWithoutReason.ok).toBe(false)
    if (!lowWithoutReason.ok) {
      expect(lowWithoutReason.errors.reason).toBe('Alasan wajib diisi untuk nominal ini.')
    }

    expect(validateFreeSessionPlan({ ...validPlanInput, fee: 99_999, reason: 'abc' }).ok).toBe(true)
    expect(validateFreeSessionPlan({ ...validPlanInput, fee: 100_000, reason: '' }).ok).toBe(true)
    expect(validateFreeSessionPlan({ ...validPlanInput, fee: FREE_SESSION_FEE_MAX, reason: '' }).ok).toBe(true)

    for (const badFee of [0, FREE_SESSION_FEE_MAX + 1, 25.5, 'abc', true, false, null, '']) {
      const res = validateFreeSessionPlan({ ...validPlanInput, fee: badFee, reason: 'alasan cukup' })
      expect(res.ok).toBe(false)
      if (!res.ok) expect(res.errors.fee).toBe('Biaya tidak valid.')
    }
  })

  it('validates sessions, goal length, reason max length, committed, and intent', () => {
    for (const s of FREE_SESSION_PLAN_SESSIONS) {
      expect(validateFreeSessionPlan({ ...validPlanInput, sessions: s }).ok).toBe(true)
    }

    const badSession = validateFreeSessionPlan({ ...validPlanInput, sessions: 5 })
    expect(badSession.ok).toBe(false)
    if (!badSession.ok) expect(badSession.errors.sessions).toBe('Pilihan tidak valid.')

    const shortGoal = validateFreeSessionPlan({ ...validPlanInput, goal: 'ab' })
    expect(shortGoal.ok).toBe(false)
    if (!shortGoal.ok) expect(shortGoal.errors.goal).toBe('Tujuan wajib diisi.')

    const longGoal = validateFreeSessionPlan({ ...validPlanInput, goal: 'a'.repeat(FREE_SESSION_GOAL_MAX + 1) })
    expect(longGoal.ok).toBe(false)
    if (!longGoal.ok) expect(longGoal.errors.goal).toBe('Tujuan wajib diisi.')

    const longReason = validateFreeSessionPlan({ ...validPlanInput, reason: 'a'.repeat(FREE_SESSION_REASON_MAX + 1) })
    expect(longReason.ok).toBe(false)
    if (!longReason.ok) expect(longReason.errors.reason).toBe(`Maks ${FREE_SESSION_REASON_MAX} karakter.`)

    const uncommitted = validateFreeSessionPlan({ ...validPlanInput, committed: false })
    expect(uncommitted.ok).toBe(false)
    if (!uncommitted.ok) expect(uncommitted.errors.committed).toBe('Pernyataan komitmen diperlukan.')

    const badIntent = validateFreeSessionPlan({ ...validPlanInput, intent: 'other' })
    expect(badIntent.ok).toBe(false)
    if (!badIntent.ok) expect(badIntent.errors.intent).toBe('Pilih salah satu.')

    expect(validateFreeSessionPlan(null).ok).toBe(false)
  })

  it('normalizes lang to en only when explicitly en, otherwise id', () => {
    const enRes = validateFreeSessionPlan({ ...validPlanInput, lang: 'en' })
    expect(enRes.ok && enRes.value.lang).toBe('en')

    const frRes = validateFreeSessionPlan({ ...validPlanInput, lang: 'fr' })
    expect(frRes.ok && frRes.value.lang).toBe('id')

    const missingRes = validateFreeSessionPlan({ ...validPlanInput, lang: undefined })
    expect(missingRes.ok && missingRes.value.lang).toBe('id')
  })
})
