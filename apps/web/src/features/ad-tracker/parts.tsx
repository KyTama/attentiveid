import type { AdVerdict } from '@attentiveid/shared'
import { getActiveAuthHeaders } from '@/features/auth/auth-context'
import { useTx } from '@/features/i18n/use-tx'

export const field = 'mt-1 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 disabled:opacity-60'
export const card = 'min-w-0 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs'
export const quiet = 'cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 disabled:opacity-60'
export const strong = 'cursor-pointer rounded-lg bg-navy-700 px-4 py-2 text-xs font-semibold text-[#fff] disabled:opacity-60'
export const label = 'block min-w-0 text-xs font-semibold text-slate-700'

export const number = (value: number) => Math.round(value).toLocaleString('id-ID')
export const rupiah = (value: number) => (Number.isFinite(value) ? `Rp${number(value)}` : '—')
export const costOf = (row: { spend: number; done: number }) => (row.done && row.spend ? row.spend / row.done : Infinity)

export async function ask<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(path, { ...init, headers: { ...getActiveAuthHeaders(), ...(init.body ? { 'Content-Type': 'application/json' } : {}) } })
  const json = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(json?.message || `${response.status}`)
  return json as T
}

const TONE: Record<AdVerdict, string> = {
  keep: 'border-emerald-600 text-emerald-700',
  watch: 'border-amber-600 text-amber-700',
  stop: 'border-rose-600 text-rose-700',
  early: 'border-slate-300 text-slate-600',
  nospend: 'border-slate-300 text-slate-600',
}

export function Verdict({ value }: { value: AdVerdict }) {
  const { tx } = useTx()
  const text: Record<AdVerdict, string> = {
    keep: tx('Lanjutkan', 'Keep'),
    watch: tx('Pantau', 'Watch'),
    stop: tx('Hentikan', 'Stop'),
    early: tx('Terlalu dini', 'Too early'),
    nospend: tx('Belum ada biaya', 'No spend yet'),
  }
  return <span className={`inline-block whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-bold ${TONE[value]}`}>{text[value]}</span>
}

export function Bar({ share, tone }: { share: number; tone: string }) {
  return (
    <div aria-hidden="true" className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-200">
      <div className={`h-full ${tone}`} style={{ width: `${Math.min(100, Math.max(0, share * 100))}%` }} />
    </div>
  )
}
