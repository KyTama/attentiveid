/**
 * Step 2 and Step 3 of the Free Session ("Sesi Gratis 60 Menit") form:
 * continuation plan and per-session fee estimate.
 *
 * Shared by the public form (apps/web) and the submission API (apps/api)
 * so the option lists and validation rules cannot drift apart.
 */

export const FREE_SESSION_PLAN_INTENTS = [
  { id: 'lanjut', label: 'Akan melanjutkan' },
  { id: 'ragu', label: 'Akan mempertimbangkan' },
  { id: 'satu', label: 'Hanya satu sesi' },
] as const

export const FREE_SESSION_PLAN_SESSIONS = [3, 4, 6, 8, 12] as const
export const FREE_SESSION_FEE_MIN = 1
export const FREE_SESSION_FEE_MAX = 1_000_000
export const FREE_SESSION_GOAL_MAX = 200
export const FREE_SESSION_REASON_MAX = 300
/** Below this fee (Rp), a written reason is required. */
export const FREE_SESSION_REASON_REQUIRED_BELOW = 100_000

export type FreeSessionPlanIntent = typeof FREE_SESSION_PLAN_INTENTS[number]['id']
export type FreeSessionLang = 'id' | 'en'

/** Payload submitted alongside Step 1 data. For `satu`, only intent and lang are required. */
export interface FreeSessionPlanPayload {
  intent: FreeSessionPlanIntent
  goal?: string
  sessions?: number
  fee?: number
  reason?: string
  committed?: boolean
  lang: FreeSessionLang
}

/** Validated and normalized plan ready to store. For `satu`, plan fields are null/false. */
export interface FreeSessionPlan {
  intent: FreeSessionPlanIntent
  goal: string | null
  plannedSessions: number | null
  feePerSession: number | null
  feeReason: string | null
  committed: boolean
  lang: FreeSessionLang
}

export type FreeSessionPlanField = 'intent' | 'goal' | 'sessions' | 'fee' | 'reason' | 'committed'

export type FreeSessionPlanValidation =
  | { ok: true; value: FreeSessionPlan }
  | { ok: false; errors: Partial<Record<FreeSessionPlanField, string>> }

export const planIntentLabel = (id: string | null | undefined): string =>
  FREE_SESSION_PLAN_INTENTS.find((option) => option.id === id)?.label ?? ''

const asString = (value: unknown): string => (typeof value === 'string' ? value : '')
const asWholeNumber = (value: unknown): number => {
  if (typeof value === 'number') return value
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) return Number(value.trim())
  return Number.NaN
}

/**
 * Validates raw Step 2 & Step 3 plan input.
 * When `intent === 'satu'`, short-circuits and clears all follow-up plan fields.
 */
export const validateFreeSessionPlan = (input: unknown): FreeSessionPlanValidation => {
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>
  const errors: Partial<Record<FreeSessionPlanField, string>> = {}

  const intent = asString(raw.intent)
  if (!FREE_SESSION_PLAN_INTENTS.some((option) => option.id === intent)) {
    errors.intent = 'Pilih salah satu.'
  }
  const lang: FreeSessionLang = raw.lang === 'en' ? 'en' : 'id'

  if (intent === 'satu') {
    return {
      ok: true,
      value: {
        intent: 'satu',
        goal: null,
        plannedSessions: null,
        feePerSession: null,
        feeReason: null,
        committed: false,
        lang,
      },
    }
  }

  const goal = asString(raw.goal).trim()
  if (goal.length < 3 || goal.length > FREE_SESSION_GOAL_MAX) {
    errors.goal = 'Tujuan wajib diisi.'
  }

  const sessions = asWholeNumber(raw.sessions)
  if (!(FREE_SESSION_PLAN_SESSIONS as readonly number[]).includes(sessions)) {
    errors.sessions = 'Pilihan tidak valid.'
  }

  const fee = asWholeNumber(raw.fee)
  if (!Number.isInteger(fee) || fee < FREE_SESSION_FEE_MIN || fee > FREE_SESSION_FEE_MAX) {
    errors.fee = 'Biaya tidak valid.'
  }

  const reason = asString(raw.reason).trim()
  if (reason.length > FREE_SESSION_REASON_MAX) {
    errors.reason = `Maks ${FREE_SESSION_REASON_MAX} karakter.`
  } else if (Number.isInteger(fee) && fee < FREE_SESSION_REASON_REQUIRED_BELOW && reason.length < 3) {
    errors.reason = 'Alasan wajib diisi untuk nominal ini.'
  }

  if (raw.committed !== true) {
    errors.committed = 'Pernyataan komitmen diperlukan.'
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors }
  }

  return {
    ok: true,
    value: {
      intent: intent as FreeSessionPlanIntent,
      goal,
      plannedSessions: sessions,
      feePerSession: fee,
      feeReason: reason === '' ? null : reason,
      committed: true,
      lang,
    },
  }
}
