import { useState } from 'react'
import { AD_URL_PARAMETERS, adVerdict, type AdRow, type AdTrackerView } from '@attentiveid/shared'
import { useTx } from '@/features/i18n/use-tx'
import { Bar, card, costOf, label, number, quiet, rupiah, Verdict } from './parts'

interface ViewProps {
  view: AdTrackerView
  /** The target being tried on screen; the saved one lives in Connections. */
  target: number
}

const adTitle = (row: AdRow, fallback: string) => row.adName || `${fallback} ${row.adId}`

function Change({ now, before }: { now: number; before: number }) {
  const { tx } = useTx()
  if (!before) return <p className="mt-1 text-xs text-slate-500">{tx('belum ada data sebelumnya', 'no earlier data')}</p>
  const percent = ((now - before) / before) * 100
  return (
    <p className={`mt-1 text-xs ${percent >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
      {percent >= 0 ? '▲' : '▼'} {Math.abs(percent).toFixed(0)}% {tx('dari periode sebelumnya', 'vs previous period')}
    </p>
  )
}

const METRICS = [['done', 'Tes selesai', 'Finished tests'], ['spend', 'Biaya', 'Spend'], ['clicks', 'Klik', 'Clicks']] as const

function Daily({ view }: { view: AdTrackerView }) {
  const { tx } = useTx()
  const [metric, setMetric] = useState<(typeof METRICS)[number][0]>('done')
  const days = view.report.daily
  const top = Math.max(1, ...days.map((day) => day[metric]))
  const show = metric === 'spend' ? rupiah : number
  return (
    <div className={card}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-slate-900">{tx('Hari demi hari', 'Day by day')}</h2>
        <div className="flex flex-wrap gap-2">
          {METRICS.map(([key, id, en]) => (
            <button aria-pressed={metric === key} className={metric === key ? 'cursor-pointer rounded-lg bg-navy-700 px-3 py-2 text-xs font-semibold text-[#fff]' : quiet} key={key} onClick={() => setMetric(key)} type="button">{tx(id, en)}</button>
          ))}
        </div>
      </div>
      <p className="mt-2 text-xs text-slate-500">{tx('Tertinggi', 'Highest')}: {show(top === 1 && days.every((day) => !day[metric]) ? 0 : top)}</p>
      <div className="mt-1 flex h-40 items-end gap-px border-b border-slate-200">
        {days.map((day) => (
          <div className="flex h-full min-w-0 flex-1 items-end" key={day.day} title={`${day.day}: ${show(day[metric])}`}>
            <div className="w-full rounded-t-sm bg-emerald-600" style={{ height: `${(day[metric] / top) * 100}%` }} />
          </div>
        ))}
      </div>
      <p className="mt-1 flex justify-between text-xs text-slate-500"><span>{view.from}</span><span>{view.to}</span></p>
    </div>
  )
}

/** The platform's numbers beside our own count, with a decision per ad. */
export function Overview({ view, target }: ViewProps) {
  const { tx } = useTx()
  const { totals, ads, unlabeled, people } = view.report
  const verdicts = ads.map((row) => adVerdict(row, target, view.minSpendTimes))
  const count = (value: string) => verdicts.filter((item) => item === value).length
  const maxClicks = Math.max(1, ...ads.map((row) => row.clicks))
  const maxDone = Math.max(1, ...ads.map((row) => row.done))
  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-serif text-2xl leading-snug text-slate-900 sm:text-3xl" data-testid="headline">
          {totals.spend > 0
            ? tx(`${rupiah(totals.spend)} menghasilkan ${number(totals.done)} tes selesai.`, `${rupiah(totals.spend)} brought ${number(totals.done)} finished test${totals.done === 1 ? '' : 's'}.`)
            : tx(`${number(totals.done)} tes selesai dari iklan.`, `${number(totals.done)} finished test${totals.done === 1 ? '' : 's'} from ads.`)}
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          {totals.spend > 0
            ? tx(
              `${rupiah(costOf(totals))} per tes, target ${rupiah(target)}. ${count('keep')} iklan dilanjutkan, ${count('watch')} dipantau, ${count('stop')} dihentikan.`,
              `${rupiah(costOf(totals))} each, against a target of ${rupiah(target)}. ${count('keep')} ad(s) to keep, ${count('watch')} to watch, ${count('stop')} to stop.`,
            )
            : tx('Biaya dan klik muncul setelah Meta tersambung di tab Koneksi.', 'Spend and clicks appear once Meta is connected on the Connections tab.')}
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className={`${card} border-t-4 border-t-amber-600`}>
          <p className="text-xs font-semibold text-slate-600">{tx('Yang dilihat Meta', 'What Meta sees')}</p>
          <p className="mt-1 font-serif text-3xl tabular-nums text-slate-900">{number(totals.clicks)}</p>
          <p className="text-sm text-slate-700">{tx('klik tautan', 'link clicks')}</p>
          <Change before={view.previous.clicks} now={totals.clicks} />
        </div>
        <div className={`${card} border-t-4 border-t-emerald-600`}>
          <p className="text-xs font-semibold text-slate-600">{tx('Yang kita hitung', 'What we counted')}</p>
          <p className="mt-1 font-serif text-3xl tabular-nums text-slate-900" data-testid="total">{number(totals.done)}</p>
          <p className="text-sm text-slate-700">{tx('tes selesai dan tersimpan', 'tests finished and saved')}</p>
          <Change before={view.previous.done} now={totals.done} />
        </div>
      </div>
      <p className="text-xs text-slate-500">
        {people === null ? tx('Yang dihitung tes selesai, bukan orang: tes belum mengirim ID peserta.', 'These are finished tests, not people: the test sends no participant ID.') : tx(`Jumlah orang: ${number(people)}.`, `People: ${number(people)}.`)}
        {unlabeled > 0 && ` ${tx(`${number(unlabeled)} tes selesai tanpa ID iklan tidak dihitung di sini.`, `${number(unlabeled)} finished test(s) without an ad ID are not counted here.`)}`}
      </p>
      <div className={card}>
        <h2 className="text-sm font-bold text-slate-900">{tx('Per iklan', 'Ad by ad')}</h2>
        {ads.length === 0 && <p className="py-4 text-sm text-slate-500">{tx('Belum ada data iklan pada pilihan ini.', 'No ad data for this choice yet.')}</p>}
        <ul className="divide-y divide-slate-200">
          {ads.map((row, index) => (
            <li className="grid items-center gap-3 py-3 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_auto]" key={row.adId}>
              <div className="min-w-0">
                <p className="break-words text-sm font-semibold text-slate-900">{adTitle(row, tx('Iklan', 'Ad'))}</p>
                <p className="break-words text-xs text-slate-500">{row.campaign || '—'} · {rupiah(row.spend)}</p>
              </div>
              <div className="text-sm tabular-nums text-slate-800">{number(row.clicks)} {tx('klik', 'clicks')}<Bar share={row.clicks / maxClicks} tone="bg-amber-600" /></div>
              <div className="text-sm tabular-nums text-slate-800">{number(row.done)} {tx('selesai', 'finished')} · {rupiah(costOf(row))}<Bar share={row.done / maxDone} tone="bg-emerald-600" /></div>
              <div><Verdict value={verdicts[index]!} /></div>
            </li>
          ))}
        </ul>
      </div>
      <Daily view={view} />
    </div>
  )
}

type Column = 'name' | 'spend' | 'clicks' | 'done' | 'rate' | 'cost'
const COLUMNS: Array<[Column, string, string]> = [['name', 'Iklan', 'Ad'], ['spend', 'Biaya', 'Spend'], ['clicks', 'Klik (Meta)', 'Clicks (Meta)'], ['done', 'Selesai (kita)', 'Finished (ours)'], ['rate', 'Selesai per klik', 'Finish per click'], ['cost', 'Biaya per selesai', 'Cost per finished']]
const valueOf = (row: AdRow, column: Column) => (column === 'name' ? adTitle(row, 'Ad') : column === 'rate' ? (row.clicks ? row.done / row.clicks : 0) : column === 'cost' ? costOf(row) : row[column])

/** A spreadsheet program must not read a label from a link as a formula. */
const cell = (value: string | number) => {
  const text = String(value)
  return `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replaceAll('"', '""')}"`
}

export const adsCsv = (view: AdTrackerView, target: number) =>
  [
    ['from', 'to', 'campaign', 'ad_id', 'ad_name', 'spend', 'clicks', 'visits', 'starts', 'finished', 'cost_per_finished', 'decision'],
    ...view.report.ads.map((row) => [view.from, view.to, row.campaign, row.adId, row.adName, Math.round(row.spend), row.clicks, row.visits, row.starts, row.done, Number.isFinite(costOf(row)) ? Math.round(costOf(row)) : '', adVerdict(row, target, view.minSpendTimes)]),
  ].map((line) => line.map(cell).join(',')).join('\r\n')

export function AdsTable({ view, target }: ViewProps) {
  const { tx } = useTx()
  const [sort, setSort] = useState<{ column: Column; down: boolean }>({ column: 'spend', down: true })
  const rows = [...view.report.ads].sort((a, b) => {
    const [x, y] = [valueOf(a, sort.column), valueOf(b, sort.column)]
    const order = typeof x === 'string' ? x.localeCompare(String(y)) : x === y ? 0 : x > (y as number) ? 1 : -1
    return sort.down ? -order : order
  })
  const download = () => {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([adsCsv(view, target)], { type: 'text/csv;charset=utf-8' }))
    link.download = `ads-${view.from}-${view.to}.csv`
    link.click()
    URL.revokeObjectURL(link.href)
  }
  return (
    <div className={card}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-slate-900">{tx('Semua iklan', 'All ads')}</h2>
        <button className={quiet} disabled={rows.length === 0} onClick={download} type="button">{tx('Unduh CSV', 'Export CSV')}</button>
      </div>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full min-w-[46rem] text-sm">
          <thead className="text-xs text-slate-600">
            <tr>
              {COLUMNS.map(([column, id, en]) => (
                <th aria-sort={sort.column === column ? (sort.down ? 'descending' : 'ascending') : 'none'} className={`px-2 py-2 ${column === 'name' ? 'text-left' : 'text-right'}`} key={column}>
                  <button className="cursor-pointer font-semibold" onClick={() => setSort({ column, down: sort.column === column ? !sort.down : column !== 'name' })} type="button">
                    {tx(id, en)}{sort.column === column ? (sort.down ? ' ↓' : ' ↑') : ''}
                  </button>
                </th>
              ))}
              <th className="px-2 py-2 text-right font-semibold">{tx('Keputusan', 'Decision')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-slate-800">
            {rows.map((row) => (
              <tr key={row.adId}>
                <td className="max-w-64 break-words px-2 py-3"><span className="font-semibold text-slate-900">{adTitle(row, tx('Iklan', 'Ad'))}</span><br /><span className="text-xs text-slate-500">{row.campaign || '—'} · {row.adId}</span></td>
                <td className="px-2 py-3 text-right tabular-nums">{rupiah(row.spend)}</td>
                <td className="px-2 py-3 text-right tabular-nums">{number(row.clicks)}</td>
                <td className="px-2 py-3 text-right tabular-nums">{number(row.done)}</td>
                <td className="px-2 py-3 text-right tabular-nums">{row.clicks ? `${((row.done / row.clicks) * 100).toFixed(1)}%` : '—'}</td>
                <td className="px-2 py-3 text-right tabular-nums">{rupiah(costOf(row))}</td>
                <td className="px-2 py-3 text-right"><Verdict value={adVerdict(row, target, view.minSpendTimes)} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length === 0 && <p className="py-4 text-sm text-slate-500">{tx('Belum ada data iklan pada pilihan ini.', 'No ad data for this choice yet.')}</p>}
    </div>
  )
}

export function Funnel({ view }: { view: AdTrackerView }) {
  const { tx } = useTx()
  const { totals } = view.report
  const steps = [[tx('Klik iklan', 'Ad clicks'), totals.clicks], [tx('Kunjungan halaman', 'Page visits'), totals.visits], [tx('Tes dimulai', 'Tests started'), totals.starts], [tx('Tes selesai', 'Tests finished'), totals.done]] as const
  const top = Math.max(1, ...steps.map(([, value]) => value))
  return (
    <div className={`${card} space-y-4`}>
      {steps.map(([name, value], index) => (
        <div key={name}>
          <p className="flex justify-between gap-2 text-sm text-slate-800">
            <span className="font-semibold">{name}</span>
            <span className="tabular-nums">{number(value)}{index > 0 && steps[index - 1]![1] > 0 ? ` · ${Math.round((value / steps[index - 1]![1]) * 100)}%` : ''}</span>
          </p>
          <div className="mt-1 h-6 overflow-hidden rounded-md bg-slate-200"><div className="h-full bg-navy-700" style={{ width: `${(value / top) * 100}%` }} /></div>
        </div>
      ))}
      <p className="text-xs text-slate-500">{tx('Kunjungan dan mulai dihitung sekali per browser per hari. Hanya yang membawa ID iklan. Angka dari Meta dan dari kita diukur berbeda, jadi tidak harus sama.', 'Visits and starts count once per browser per day, and only with an ad ID. Meta measures differently from us, so the numbers need not match.')}</p>
    </div>
  )
}

export function Health({ view }: { view: AdTrackerView }) {
  const { tx, isEn } = useTx()
  const when = (value: string | null) => (value ? new Date(value).toLocaleString(isEn ? 'en-GB' : 'id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : '')
  const { health, report } = view
  const allDone = report.totals.done + report.unlabeled
  const items: Array<[string, string, boolean, string]> = [
    [tx('Kunci pelacakan', 'Tracking key'), health.keySet ? tx('Terpasang', 'Set') : tx('Belum dibuat', 'Not created'), health.keySet, tx('Tanpa kunci, tidak ada yang bisa dicatat.', 'Without a key nothing can be recorded.')],
    [tx('Catatan dari Career Map', 'Records from Career Map'), when(health.lastRecordAt) || tx('Belum pernah', 'None yet'), Boolean(health.lastRecordAt), tx('Satu catatan dikirim setiap tes tersimpan.', 'One record is sent for each saved test.')],
    [tx('Akun dan token Meta', 'Meta account and token'), health.tokenSet && health.accountSet ? tx('Terisi', 'Entered') : tx('Belum diisi', 'Not entered'), health.tokenSet && health.accountSet, tx('Diperlukan untuk biaya dan klik.', 'Needed for spend and clicks.')],
    [tx('Pengambilan dari Meta', 'Fetch from Meta'), health.syncError || when(health.lastSyncAt) || tx('Belum pernah', 'Never'), Boolean(health.lastSyncAt) && !health.syncError, tx('Mencakup 90 hari terakhir.', 'Covers the last 90 days.')],
    [tx('Tes selesai tanpa ID iklan', 'Finished tests without an ad ID'), `${number(report.unlabeled)} / ${number(allDone)}`, report.unlabeled === 0, tx('Wajar untuk kunjungan langsung; untuk iklan, periksa "URL parameters".', 'Normal for direct visits; for ads, check the "URL parameters".')],
  ]
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        {items.map(([name, state, good, note]) => (
          <div className={card} key={name}>
            <p className="text-xs font-semibold text-slate-600">{name}</p>
            <p className={`mt-1 break-words text-sm font-bold ${good ? 'text-emerald-700' : 'text-amber-700'}`}>{good ? '✓' : '!'} {state}</p>
            <p className="mt-1 text-xs text-slate-500">{note}</p>
          </div>
        ))}
      </div>
      <div className={card}>
        <p className={label}>{tx('Tempel di setiap iklan, kolom "URL parameters"', 'Paste into each ad, "URL parameters" box')}</p>
        <code className="mt-2 block select-all break-all rounded-lg border border-slate-300 p-3 text-xs text-slate-900">{AD_URL_PARAMETERS}</code>
      </div>
    </div>
  )
}
