import { useEffect, useState } from 'react'
import { jakartaDay, type BookingFunnelSiteReport } from '@attentiveid/shared'
import { useTx } from '@/features/i18n/use-tx'
import { ask, Bar, card, field, label, number } from './parts'

interface Answer {
  status: string
  from: string
  to: string
  sites: BookingFunnelSiteReport[]
}

const SITE_NAME: Record<string, string> = { attentiveid: 'attentiveid.com/booking', zite: 'booking.attentiveid.com' }
const daysAgo = (days: number) => jakartaDay(new Date(Date.now() - days * 86_400_000))

/** How many visits reach each booking step (1 to 6) and how many send the booking, for both booking links. All visitors, not only ad clicks. */
export function BookingFunnel() {
  const { tx } = useTx()
  const [days, setDays] = useState('30')
  const [answer, setAnswer] = useState<Answer | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    ask<Answer>(`/api/admin/ad-tracker/booking?from=${daysAgo(Number(days) - 1)}&to=${daysAgo(0)}`)
      .then((value) => {
        if (cancelled) return
        setAnswer(value)
        setError(null)
      })
      .catch((caught) => !cancelled && setError(caught instanceof Error ? caught.message : 'Gagal memuat.'))
    return () => {
      cancelled = true
    }
  }, [days])

  return (
    <div className="space-y-4">
      <div className={card}>
        <p className="text-sm text-slate-700">{tx('Semua pengunjung formulir booking, bukan hanya yang datang dari iklan. Hanya nomor langkah dan ID kunjungan acak yang dicatat, tanpa nama, telepon, e-mail, atau isi formulir.', 'Every visitor to the booking form, not only people who came from an ad. Only the step number and a random visit ID are recorded, never a name, phone, e-mail or form answer.')}</p>
        <label className={`${label} mt-3 max-w-xs`}>
          {tx('Periode', 'Period')}
          <select className={field} onChange={(event) => setDays(event.target.value)} value={days}>
            <option value="7">{tx('7 hari terakhir', 'Last 7 days')}</option>
            <option value="30">{tx('30 hari terakhir', 'Last 30 days')}</option>
            <option value="90">{tx('90 hari terakhir', 'Last 90 days')}</option>
          </select>
        </label>
      </div>
      {error && <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">{error}</p>}
      {!answer && !error && <p className="text-sm text-slate-500">{tx('Memuat...', 'Loading...')}</p>}
      {answer?.sites.map((site) => (
        <section className={card} key={site.site}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900">{SITE_NAME[site.site] ?? site.site}</h2>
            <p className="text-xs text-slate-600">{tx('Kunjungan yang membuka langkah 1', 'Visits that opened step 1')}: <strong>{number(site.visits)}</strong></p>
          </div>
          {site.visits === 0 ? (
            <p className="mt-3 text-sm text-slate-500">{tx('Belum ada data pada periode ini.', 'No data in this period yet.')}</p>
          ) : (
            <ol className="mt-3 space-y-3">
              {site.rows.map((row) => (
                <li key={row.step}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                    <span className="font-semibold text-slate-800">{row.step === 7 ? tx('Booking terkirim', 'Booking sent') : `${tx('Langkah', 'Step')} ${row.step}`}</span>
                    <span className="text-slate-700">
                      {number(row.visits)} <span className="text-xs text-slate-500">({Math.round(row.share * 100)}%)</span>
                      {row.step > 1 && row.dropped > 0 && <span className="ml-2 text-xs text-rose-700">−{Math.round(row.dropped * 100)}% {tx('dari langkah sebelumnya', 'from the step before')}</span>}
                    </span>
                  </div>
                  <Bar share={row.share} tone={row.step === 7 ? 'bg-emerald-600' : 'bg-navy-700'} />
                </li>
              ))}
            </ol>
          )}
        </section>
      ))}
      <p className="text-xs text-slate-500">{tx('Satu kunjungan dihitung sekali per langkah. Kunjungan yang menutup tab di tengah jalan tampak sebagai penurunan.', 'A visit counts once per step. A visit that closes the tab part-way shows as a drop.')}</p>
    </div>
  )
}
