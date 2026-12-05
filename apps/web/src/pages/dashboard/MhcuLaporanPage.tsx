import { useState, type FormEvent } from 'react'
import { ExternalLink } from 'lucide-react'
import { useLocation } from 'react-router-dom'
import { useTx } from '../../features/i18n/use-tx'
import { readReportLink, reportAddress, type ReportLink } from '../../features/assessments/report-link'

/**
 * The MHCU report generator inside the portal, for every role. Staff paste the "Buat laporan" link from the responses Sheet.
 * The portal keeps no key: it lives only in this screen while it is open.
 */
export function MhcuLaporanPage() {
  const { tx, isEn } = useTx()
  const { search } = useLocation()
  const [text, setText] = useState('')
  const [link, setLink] = useState<ReportLink | null>(() => readReportLink(search))
  const [wrong, setWrong] = useState(false)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const read = readReportLink(text)
    setWrong(!read)
    if (read) {
      setLink(read)
      setText('')
    }
  }
  const address = link ? reportAddress(link, isEn ? 'en' : 'id') : null

  return (
    <div className="mx-auto max-w-6xl space-y-3">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900" data-route-heading tabIndex={-1}>{tx('Laporan MHCU', 'MHCU Report')}</h1>
      <form className="flex flex-col gap-2 sm:flex-row" onSubmit={submit}>
        <input
          aria-label={tx('Tautan "Buat laporan" dari Sheet', '"Buat laporan" link from the Sheet')}
          autoComplete="off"
          className="w-full min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-navy-700 focus:ring-2 focus:ring-navy-700/20 focus:outline-none"
          onChange={(event) => setText(event.target.value)}
          placeholder={tx('Tempel tautan "Buat laporan" dari tab Kode Klien', 'Paste the "Buat laporan" link from the Kode Klien tab')}
          value={text}
        />
        <button className="min-h-10 cursor-pointer rounded-lg bg-navy-700 px-4 py-2 text-sm font-semibold text-white" type="submit">{tx('Buka laporan', 'Open report')}</button>
      </form>
      {wrong ? <p className="text-sm text-rose-700" role="alert">{tx('Tautan itu tidak memuat kode klien dan kunci. Salin tautan lengkap dari Sheet.', 'That link has no client code and key. Copy the whole link from the Sheet.')}</p> : null}
      {address ? (
        <>
          <a className="inline-flex items-center gap-1.5 text-sm font-semibold text-navy-800 underline" href={address} rel="noreferrer" target="_blank">
            <ExternalLink aria-hidden="true" className="size-4" />
            {tx('Buka di tab baru', 'Open in a new tab')}
          </a>
          <iframe allow="" className="h-[calc(100vh-15rem)] min-h-[640px] w-full rounded-xl border border-slate-200 bg-white" key={address} referrerPolicy="no-referrer" src={address} title={tx('Laporan MHCU', 'MHCU Report')} />
        </>
      ) : (
        <p className="rounded-xl border border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-500">
          {tx('Belum ada laporan yang dibuka.', 'No report is open yet.')}{' '}
          <button className="cursor-pointer font-semibold text-navy-800 underline" onClick={() => setLink({ demo: true })} type="button">{tx('Lihat contoh (data fiktif)', 'See a sample (made-up data)')}</button>
        </p>
      )}
    </div>
  )
}
