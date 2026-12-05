import { useEffect, useState } from 'react'
import { TRACKED_TESTS, type TestRecap } from '@attentiveid/shared'
import { getActiveAuthHeaders } from '@/features/auth/auth-context'
import { useTx } from '@/features/i18n/use-tx'

interface Answer {
  from: string
  to: string
  connected: boolean
  lastReceivedAt: string | null
  recap: TestRecap
}

/** Pasted into the ad's "URL parameters" box in Ads Manager; Meta fills the braces in. */
export const AD_URL_PARAMETERS = 'utm_source=meta&utm_medium=paid&utm_campaign={{campaign.name}}&utm_content={{ad.id}}'

const field = 'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900'
const card = 'rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs'

/** Finished tests by the ad that brought the visitor. */
export function TestTrackingPage() {
  const { tx, isEn } = useTx()
  const [filter, setFilter] = useState({ from: '', to: '', campaign: '', ad: '' })
  const [data, setData] = useState<Answer | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    const query = new URLSearchParams(Object.entries(filter).filter(([, value]) => value))
    fetch(`/api/admin/test-tracking?${query}`, { headers: getActiveAuthHeaders() })
      .then(async (response) => {
        const json = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(json?.message || `${response.status}`)
        if (!cancelled) {
          setData(json)
          setError(null)
        }
      })
      .catch((caught) => !cancelled && setError(caught instanceof Error ? caught.message : 'Gagal memuat.'))
    return () => {
      cancelled = true
    }
  }, [filter])

  const set = (key: keyof typeof filter) => (value: string) => setFilter((current) => ({ ...current, [key]: value }))
  const recap = data?.recap
  const withPeople = recap?.people !== null && recap?.people !== undefined
  const empty = tx('(tanpa UTM)', '(no UTM)')
  const choices = (values: string[], chosen: string) => (chosen && !values.includes(chosen) ? [chosen, ...values] : values)

  return (
    <div className="mx-auto max-w-5xl space-y-5 pb-12">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl" data-route-heading tabIndex={-1}>
          {tx('Tes selesai dari iklan', 'Finished tests from ads')}
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          {tx(
            `${TRACKED_TESTS[0].label}. Dihitung hanya setelah tes berhasil tersimpan; kiriman ulang tidak menambah. Jawaban, skor, hasil, dan identitas tidak disimpan di sini.`,
            `${TRACKED_TESTS[0].label}. Counted only after a test is saved; repeats add nothing. No answers, scores, results or identities are kept here.`,
          )}
        </p>
      </div>

      {error && <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">{error}</p>}
      {data && !data.connected && (
        <p className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900" role="status">
          {tx('Belum tersambung: kunci TEST_TRACKING_KEY belum dipasang di server, jadi belum ada yang bisa dicatat.', 'Not connected yet: the TEST_TRACKING_KEY is not set on the server, so nothing can be recorded.')}
        </p>
      )}

      <div className={`${card} grid gap-3 sm:grid-cols-2 lg:grid-cols-4`}>
        <label className="text-xs font-semibold text-slate-700">
          {tx('Dari tanggal', 'From')}
          <input className={field} onChange={(event) => set('from')(event.target.value)} type="date" value={filter.from || data?.from || ''} />
        </label>
        <label className="text-xs font-semibold text-slate-700">
          {tx('Sampai tanggal', 'To')}
          <input className={field} onChange={(event) => set('to')(event.target.value)} type="date" value={filter.to || data?.to || ''} />
        </label>
        <label className="min-w-0 text-xs font-semibold text-slate-700">
          Campaign
          <select className={field} onChange={(event) => set('campaign')(event.target.value)} value={filter.campaign}>
            <option value="">{tx('Semua', 'All')}</option>
            {choices(recap?.campaigns ?? [], filter.campaign).map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </label>
        <label className="min-w-0 text-xs font-semibold text-slate-700">
          {tx('ID iklan', 'Ad ID')}
          <select className={field} onChange={(event) => set('ad')(event.target.value)} value={filter.ad}>
            <option value="">{tx('Semua', 'All')}</option>
            {choices(recap?.adIds ?? [], filter.ad).map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </label>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className={card}>
          <p className="text-xs font-semibold text-slate-600">{tx('Tes selesai', 'Finished tests')}</p>
          <p className="mt-1 text-3xl font-bold tabular-nums text-slate-900" data-testid="total">{recap ? recap.completions : '…'}</p>
        </div>
        <div className={card}>
          <p className="text-xs font-semibold text-slate-600">{tx('Jumlah orang', 'People')}</p>
          <p className="mt-1 text-3xl font-bold tabular-nums text-slate-900">{withPeople ? recap!.people : '—'}</p>
          {!withPeople && <p className="mt-1 text-xs text-slate-500">{tx('Tes belum mengirim ID peserta, jadi yang bisa dihitung hanya tes selesai.', 'The test sends no participant ID, so only finished tests can be counted.')}</p>}
        </div>
      </div>

      <div className={`${card} overflow-x-auto p-0`}>
        <table className="w-full min-w-[34rem] text-left text-sm">
          <thead className="text-xs text-slate-600">
            <tr>
              <th className="px-4 py-3 font-semibold">Campaign</th>
              <th className="px-4 py-3 font-semibold">{tx('ID iklan', 'Ad ID')}</th>
              <th className="px-4 py-3 font-semibold">{tx('Sumber / medium', 'Source / medium')}</th>
              <th className="px-4 py-3 text-right font-semibold">{tx('Tes selesai', 'Finished')}</th>
              {withPeople && <th className="px-4 py-3 text-right font-semibold">{tx('Orang', 'People')}</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-slate-800">
            {recap?.rows.map((row) => (
              <tr key={JSON.stringify([row.campaign, row.adId, row.source, row.medium])}>
                <td className="max-w-64 break-words px-4 py-3 font-medium text-slate-900">{row.campaign || empty}</td>
                <td className="px-4 py-3 tabular-nums">{row.adId || '—'}</td>
                <td className="px-4 py-3">{row.source || row.medium ? `${row.source || '—'} / ${row.medium || '—'}` : empty}</td>
                <td className="px-4 py-3 text-right tabular-nums">{row.completions}</td>
                {withPeople && <td className="px-4 py-3 text-right tabular-nums">{row.people ?? '—'}</td>}
              </tr>
            ))}
          </tbody>
        </table>
        {recap && recap.rows.length === 0 && <p className="px-4 py-6 text-sm text-slate-500">{tx('Belum ada tes selesai pada pilihan ini.', 'No finished tests for this choice.')}</p>}
      </div>

      {data?.lastReceivedAt && (
        <p className="text-xs text-slate-500">
          {tx('Catatan terakhir diterima', 'Last record received')}: {new Date(data.lastReceivedAt).toLocaleString(isEn ? 'en-GB' : 'id-ID', { dateStyle: 'medium', timeStyle: 'short' })}
        </p>
      )}

      <details className={card}>
        <summary className="cursor-pointer text-sm font-semibold text-slate-800">{tx('Cara memberi label pada iklan', 'How to label an ad')}</summary>
        <p className="mt-2 text-sm text-slate-700">{tx('Di Ads Manager, buka iklannya, tempel teks ini di kotak "URL parameters". Link tujuan iklan: https://careermap.attentiveid.com/', 'In Ads Manager, open the ad and paste this into "URL parameters". The ad should lead to https://careermap.attentiveid.com/')}</p>
        <code className="mt-2 block select-all break-all rounded-lg border border-slate-300 bg-white p-3 text-xs text-slate-900">{AD_URL_PARAMETERS}</code>
      </details>
    </div>
  )
}
