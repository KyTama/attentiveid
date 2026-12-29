import type { FreeSessionField, FreeSessionPlanField, FreeSessionPlanPayload } from '@attentiveid/shared'

export type FreeSessionFormValues = {
  eligible: '' | 'baru' | 'lama'
  name: string
  age: string
  gender: string
  phone: string
  email: string
  keluhan: string
  keluhanDetail: string
  agreed: boolean
  /** Honeypot: real people never see or fill this. */
  website: string
}

export type FreeSessionFieldErrors = Partial<Record<FreeSessionField, string>>
export type FreeSessionPlanErrors = Partial<Record<FreeSessionPlanField, string>>

export type FreeSessionSubmitResult =
  | { status: 'success' }
  | { status: 'invalid'; errors: FreeSessionFieldErrors; planErrors?: FreeSessionPlanErrors }
  | { status: 'rateLimited'; message: string }
  | { status: 'duplicate'; message: string }
  | { status: 'failed' }

const apiBaseUrl = () =>
  import.meta.env.VITE_API_URL || (typeof window !== 'undefined' ? window.location.origin : '')

export const FREE_SESSION_WHATSAPP_NUMBER =
  import.meta.env.VITE_FREE_SESSION_WA_NUMBER || '6285156410912'

/** `plan` berisi jawaban halaman 2 dan 3 (rencana dan biaya sesi lanjutan). */
export async function submitFreeSession(
  values: FreeSessionFormValues,
  plan?: FreeSessionPlanPayload,
): Promise<FreeSessionSubmitResult> {
  try {
    const response = await fetch(`${apiBaseUrl()}/api/public/free-session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(plan ? { ...values, plan } : values),
    })

    if (response.ok) return { status: 'success' }

    const body = (await response.json().catch(() => null)) as
      | { errors?: FreeSessionFieldErrors; planErrors?: FreeSessionPlanErrors; message?: string }
      | null

    if (response.status === 400 && (body?.errors || body?.planErrors)) {
      return { status: 'invalid', errors: body.errors ?? {}, planErrors: body.planErrors }
    }
    if (response.status === 409) {
      return { status: 'duplicate', message: body?.message ?? 'Nama / nomor telepon sudah terdaftar.' }
    }
    if (response.status === 429) {
      return { status: 'rateLimited', message: body?.message ?? 'Terlalu banyak percobaan. Coba lagi nanti.' }
    }
    return { status: 'failed' }
  } catch {
    return { status: 'failed' }
  }
}
