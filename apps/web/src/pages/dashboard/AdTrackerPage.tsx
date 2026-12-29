import { useCallback, useEffect, useState } from 'react'
import { jakartaDay, type AdTrackerView } from '@attentiveid/shared'
import { BookingFunnel } from '@/features/ad-tracker/BookingFunnel'
import { Connections } from '@/features/ad-tracker/Connections'
import { ask, card, field, label, quiet, rupiah } from '@/features/ad-tracker/parts'
import { AdsTable, Funnel, Health, Overview } from '@/features/ad-tracker/views'
import { useTx } from '@/features/i18n/use-tx'

const TABS = [['overview', 'Ringkasan', 'Overview'], ['ads', 'Iklan', 'Ads'], ['funnel', 'Funnel', 'Funnel'], ['booking', 'Langkah booking', 'Booking steps'], ['health', 'Kesehatan data', 'Data health'], ['connections', 'Koneksi', 'Connections']] as const
type Tab = (typeof TABS)[number][0]

const daysAgo = (days: number) => jakartaDay(new Date(Date.now() - days * 86_400_000))

/** What the ads led to: Meta's spend and clicks beside our own count of finished tests. */
export function AdTrackerPage() {
  const { tx } = useTx()
  const [tab, setTab] = useState<Tab>('overview')
  const [period, setPeriod] = useState('30')
  const [filter, setFilter] = useState({ from: daysAgo(29), to: daysAgo(0), campaign: '', ad: '', page: '' })
  const [view, setView] = useState<AdTrackerView | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tried, setTried] = useState<number | null>(null)
  const [round, setRound] = useState(0)
  const reload = useCallback(() => {
    setTried(null)
    setRound((value) => value + 1)
  }, [])

  useEffect(() => {
    let cancelled = false
    const query = new URLSearchParams(Object.entries(filter).filter(([, value]) => value))
    ask<AdTrackerView>(`/api/admin/ad-tracker?${query}`)
      .then((answer) => {
        if (cancelled) return
        setView(answer)
        setError(null)
      })
      .catch((caught) => !cancelled && setError(caught instanceof Error ? caught.message : 'Gagal memuat.'))
    return () => {
      cancelled = true
    }
  }, [filter, round])

  const choosePeriod = (value: string) => {
    setPeriod(value)
    if (value !== 'custom') setFilter((current) => ({ ...current, from: daysAgo(Number(value) - 1), to: daysAgo(0) }))
  }
  const set = (key: keyof typeof filter) => (value: string) => setFilter((current) => ({ ...current, [key]: value }))
  const choices = (values: string[], chosen: string) => (chosen && !values.includes(chosen) ? [chosen, ...values] : values)
  const target = tried ?? view?.targetCost ?? 0
  const tabs = TABS.filter(([key]) => key !== 'connections' || view?.isOwner)
  const filtered = tab === 'overview' || tab === 'ads' || tab === 'funnel'

  return (
    <div className="mx-auto max-w-5xl space-y-4 pb-12">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl" data-route-heading tabIndex={-1}>{tx('Pelacak Iklan', 'Ad Tracker')}</h1>
        <p className="mt-1 text-sm text-slate-600">{tx('Halaman dan tes yang dipasangi iklan. Tanpa jawaban, skor, hasil, atau identitas peserta.', 'The pages and tests that ads send people to. No answers, scores, results or participant identities.')}</p>
      </div>
      <div aria-label={tx('Bagian pelacak', 'Tracker sections')} className="flex flex-wrap gap-x-5 gap-y-1 border-b border-slate-200" role="tablist">
        {tabs.map(([key, id, en]) => (
          <button aria-selected={tab === key} className={`cursor-pointer border-b-2 py-2 text-sm font-semibold ${tab === key ? 'border-slate-900 text-slate-900' : 'border-transparent text-slate-500'}`} key={key} onClick={() => setTab(key)} role="tab" type="button">{tx(id, en)}</button>
        ))}
      </div>

      {error && <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">{error}</p>}
      {view && !view.health.keySet && tab !== 'connections' && (
        <p className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900" role="status">{tx('Belum tersambung: kunci pelacakan belum dibuat (tab Koneksi), jadi belum ada yang bisa dicatat.', 'Not connected yet: no tracking key has been made (Connections tab), so nothing can be recorded.')}</p>
      )}
      {view?.health.syncError && filtered && <p className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900" role="status">Meta: {view.health.syncError}</p>}

      {filtered && (
        <div className={`${card} grid gap-3 sm:grid-cols-2 lg:grid-cols-5`}>
          <label className={label}>
            {tx('Periode', 'Period')}
            <select className={field} onChange={(event) => choosePeriod(event.target.value)} value={period}>
              <option value="7">{tx('7 hari terakhir', 'Last 7 days')}</option>
              <option value="30">{tx('30 hari terakhir', 'Last 30 days')}</option>
              <option value="90">{tx('90 hari terakhir', 'Last 90 days')}</option>
              <option value="custom">{tx('Pilih tanggal', 'Custom dates')}</option>
            </select>
          </label>
          {period === 'custom' && (
            <>
              <label className={label}>{tx('Dari tanggal', 'From')}<input className={field} onChange={(event) => set('from')(event.target.value)} type="date" value={filter.from} /></label>
              <label className={label}>{tx('Sampai tanggal', 'To')}<input className={field} onChange={(event) => set('to')(event.target.value)} type="date" value={filter.to} /></label>
            </>
          )}
          {(view?.pages?.length ?? 0) > 1 && (
            <label className={label}>
              {tx('Halaman', 'Page')}
              <select className={field} onChange={(event) => set('page')(event.target.value)} value={filter.page}>
                <option value="">{tx('Semua', 'All')}</option>
                {choices((view?.pages ?? []).map((item) => item.key), filter.page).map((value) => <option key={value} value={value}>{view?.pages.find((item) => item.key === value)?.label ?? value}</option>)}
              </select>
            </label>
          )}
          <label className={label}>
            Campaign
            <select className={field} onChange={(event) => set('campaign')(event.target.value)} value={filter.campaign}>
              <option value="">{tx('Semua', 'All')}</option>
              {choices(view?.report.campaigns ?? [], filter.campaign).map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
          <label className={label}>
            {tx('ID iklan', 'Ad ID')}
            <select className={field} onChange={(event) => set('ad')(event.target.value)} value={filter.ad}>
              <option value="">{tx('Semua', 'All')}</option>
              {choices(view?.report.adIds ?? [], filter.ad).map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
          {view && (
            <label className={label}>
              {tx('Coba target', 'Try a target')}: {rupiah(target)}
              <input className="mt-3 w-full accent-slate-700" max={Math.max(100_000, view.targetCost * 3)} min={1000} onChange={(event) => setTried(Number(event.target.value))} step={1000} type="range" value={target} />
            </label>
          )}
        </div>
      )}

      {!view && !error && <p className="text-sm text-slate-500">{tx('Memuat...', 'Loading...')}</p>}
      {view && tab === 'overview' && <Overview target={target} view={view} />}
      {view && tab === 'ads' && <AdsTable target={target} view={view} />}
      {view && tab === 'funnel' && <Funnel view={view} />}
      {view && tab === 'health' && (
        <>
          {view.health.tokenSet && view.health.accountSet && (
            <button className={quiet} onClick={() => void ask('/api/admin/ad-tracker/sync', { method: 'POST' }).then(reload, (caught: Error) => setError(caught.message))} type="button">{tx('Ambil angka Meta sekarang', 'Fetch Meta numbers now')}</button>
          )}
          <Health view={view} />
        </>
      )}
      {tab === 'booking' && <BookingFunnel />}
      {view?.isOwner && tab === 'connections' && <Connections onChanged={reload} />}
    </div>
  )
}
