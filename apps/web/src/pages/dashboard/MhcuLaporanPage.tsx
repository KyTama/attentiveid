import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ExternalLink } from 'lucide-react'
import { useLocation } from 'react-router-dom'
import { getActiveAuthHeaders } from '../../features/auth/auth-context'
import { useTx } from '../../features/i18n/use-tx'
import { readReportLink, reportAddress, type ReportLink } from '../../features/assessments/report-link'
import { reportPsychologists, type ReportPsychologist } from '../../features/assessments/psychologist-options'
import { listPsychologists } from '../../features/psychologists/service'

const CODE = /^AT-MHCU-\d{4}-\d{3,}$/i

interface PortalReport {
  data: unknown
  defaultId: string
}

/**
 * The MHCU report generator inside the portal, for every role. Type the client code and the saved result opens; the examining
 * psychologist is picked from a list. A "Buat laporan" link from the old Sheet still works for clients that are not saved here.
 * The portal keeps no key: a pasted one lives only in this screen while it is open.
 */
export function MhcuLaporanPage() {
  const { tx, isEn } = useTx()
  const { search } = useLocation()
  const [text, setText] = useState('')
  const [link, setLink] = useState<ReportLink | null>(() => readReportLink(search))
  const [portal, setPortal] = useState<PortalReport | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [psychologists, setPsychologists] = useState<ReportPsychologist[]>([])
  const frame = useRef<HTMLIFrameElement>(null)

  useEffect(() => {
    let alive = true
    listPsychologists({ locale: 'id' }).then((result) => {
      if (alive && result.status === 'success') setPsychologists(reportPsychologists(result.psychologists))
    })
    return () => {
      alive = false
    }
  }, [])

  const send = () => frame.current?.contentWindow?.postMessage({ type: 'mhcu-portal', data: portal?.data ?? null, psychologists, defaultId: portal?.defaultId ?? '' }, window.location.origin)
  // The generator page hears the list and the client data whenever either arrives.
  useEffect(send)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const typed = text.trim()
    setProblem(null)
    const read = readReportLink(typed)
    if (read) {
      setPortal(null)
      setLink(read)
      setText('')
      return
    }
    if (!CODE.test(typed)) {
      setProblem(tx('Isi kode klien seperti AT-MHCU-2026-115, atau tempel tautan "Buat laporan".', 'Enter a client code such as AT-MHCU-2026-115, or paste a "Buat laporan" link.'))
      return
    }
    setBusy(true)
    try {
      const response = await fetch(`/api/admin/assessments/by-code/${encodeURIComponent(typed.toUpperCase())}/generator`, { headers: getActiveAuthHeaders() })
      if (response.status === 404 || response.status === 403) {
        setProblem(tx('Kode itu tidak ada di data situs ini (atau bukan milik Anda). Untuk klien lama dari Sheet, tempel tautan "Buat laporan".', 'That code is not in this site\'s data (or is not yours). For an older client from the Sheet, paste the "Buat laporan" link.'))
        return
      }
      const json = (await response.json()) as { data?: unknown; defaultPsychologistId?: string }
      if (!response.ok || !json.data) throw new Error('failed')
      setLink(null)
      setPortal({ data: json.data, defaultId: json.defaultPsychologistId ?? '' })
      setText('')
    } catch {
      setProblem(tx('Data klien belum bisa dimuat. Coba lagi.', 'The client data could not be loaded. Try again.'))
    } finally {
      setBusy(false)
    }
  }

  const lang = isEn ? 'en' : 'id'
  const address = portal ? `/assessments-static/mhcu-laporan.html?portal=1&lang=${lang}` : link ? reportAddress(link, lang) : null

  return (
    <div className="mx-auto max-w-6xl space-y-3">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900" data-route-heading tabIndex={-1}>{tx('Laporan MHCU', 'MHCU Report')}</h1>
      <form className="flex flex-col gap-2 sm:flex-row" onSubmit={(event) => void submit(event)}>
        <input
          aria-label={tx('Kode klien atau tautan "Buat laporan"', 'Client code or "Buat laporan" link')}
          autoComplete="off"
          className="w-full min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-navy-700 focus:ring-2 focus:ring-navy-700/20 focus:outline-none"
          onChange={(event) => setText(event.target.value)}
          placeholder={tx('Kode klien, mis. AT-MHCU-2026-115', 'Client code, e.g. AT-MHCU-2026-115')}
          value={text}
        />
        <button className="min-h-10 cursor-pointer rounded-lg bg-navy-700 px-4 py-2 text-sm font-semibold text-[#fff] disabled:opacity-60" disabled={busy} type="submit">{tx('Buka laporan', 'Open report')}</button>
      </form>
      {problem ? <p className="text-sm text-rose-700" role="alert">{problem}</p> : null}
      {address ? (
        <>
          {!portal && (
            <a className="inline-flex items-center gap-1.5 text-sm font-semibold text-navy-800 underline" href={address} rel="noreferrer" target="_blank">
              <ExternalLink aria-hidden="true" className="size-4" />
              {tx('Buka di tab baru', 'Open in a new tab')}
            </a>
          )}
          <iframe allow="" className="h-[calc(100vh-15rem)] min-h-[640px] w-full rounded-xl border border-slate-200 bg-white" key={address} onLoad={send} ref={frame} referrerPolicy="no-referrer" src={address} title={tx('Laporan MHCU', 'MHCU Report')} />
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
