import { useEffect, useState, type FormEvent } from 'react'
import { ARTICLE_REQUEST_KINDS, ARTICLE_REQUEST_LABELS, EMPTY_PUBLICATION, hasPublication, readPublication, type ArticlePublication, type ArticleRequestKind } from '@attentiveid/shared'
import { ENGLISH_MESSAGE } from '@/features/articles/server-messages'

interface Props {
  slug: string
  title: string
  locale: 'id' | 'en'
  /** What the built-in Scholar list knows, used until the portal has details of its own. */
  fallback?: {
    authors?: string[]
    publicationDate?: string
    journal?: { name?: string; volume?: string; issue?: string; pages?: string }
    doi?: string
    citationsCount?: number
  } | null
}

const input = 'w-full rounded-lg border border-secondary/20 bg-white px-3 py-2 text-sm text-secondary outline-none focus:ring-2 focus:ring-primary'

/** The publication details like a Google Scholar entry, and a form to ask the scientist for a scale or the article. */
export function ArticleExtras({ slug, title, locale, fallback }: Props) {
  const t = (id: string, en: string) => (locale === 'id' ? id : en)
  const [stored, setStored] = useState<ArticlePublication | null>(null)
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ name: '', email: '', kind: 'scale' as ArticleRequestKind, message: '', website: '' })
  const [state, setState] = useState<{ busy: boolean; done: boolean; error: string }>({ busy: false, done: false, error: '' })

  useEffect(() => {
    let active = true
    setStored(null)
    fetch(`/api/content/article-publications/${slug}`)
      .then((response) => response.json())
      .then((json) => active && json?.publication && setStored(readPublication(json.publication)))
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [slug])

  const details: ArticlePublication = stored && hasPublication(stored) ? stored : {
    ...EMPTY_PUBLICATION,
    ...readPublication({ authors: fallback?.authors, publicationDate: fallback?.publicationDate, journal: fallback?.journal?.name, volume: fallback?.journal?.volume, issue: fallback?.journal?.issue, pages: fallback?.journal?.pages, doi: fallback?.doi, citedBy: fallback?.citationsCount }),
  }
  const rows: Array<[string, string]> = [
    [t('Penulis', 'Authors'), details.authors.join(', ')],
    [t('Tanggal terbit', 'Publication date'), details.publicationDate],
    [t('Jurnal', 'Journal'), details.journal],
    ['Volume', details.volume],
    [t('Nomor', 'Issue'), details.issue],
    [t('Halaman', 'Pages'), details.pages],
    ['DOI', details.doi],
    [t('Dikutip', 'Cited by'), details.citedBy ? String(details.citedBy) : ''],
  ]

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setState({ busy: true, done: false, error: '' })
    try {
      const response = await fetch('/api/public/article-requests', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...form, slug, title }) })
      const json = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error((json?.message && t(json.message, ENGLISH_MESSAGE[json.message] ?? json.message)) || t('Gagal mengirim.', 'Could not send.'))
      setState({ busy: false, done: true, error: '' })
    } catch (error) {
      setState({ busy: false, done: false, error: error instanceof Error ? error.message : t('Gagal mengirim.', 'Could not send.') })
    }
  }

  return (
    <div className="my-6 space-y-4">
      {rows.some(([, value]) => value) && (
        <dl aria-label={t('Rincian publikasi', 'Publication details')} className="grid grid-cols-1 gap-x-5 gap-y-1 rounded-2xl border border-secondary/10 bg-white p-5 text-sm sm:grid-cols-[150px_minmax(0,1fr)] sm:gap-y-2">
          {rows.filter(([, value]) => value).map(([label, value]) => (
            <div className="contents" key={label}>
              <dt className="text-secondary/55 sm:text-right">{label}</dt>
              <dd className="mb-2 text-secondary [overflow-wrap:anywhere] sm:mb-0">
                {label === 'DOI' ? <a className="underline" href={`https://doi.org/${value}`} rel="noopener noreferrer" target="_blank">{value}</a> : value}
              </dd>
            </div>
          ))}
        </dl>
      )}

      <div className="rounded-2xl border border-secondary/10 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-semibold text-secondary">{t('Perlu skala, artikel lengkap, atau materi pendukung?', 'Need the scale, the full article or supplementary material?')}</p>
          <button aria-expanded={open} className="cursor-pointer rounded-full bg-secondary px-4 py-2 text-sm font-semibold text-white" onClick={() => setOpen(!open)} type="button">
            {open ? t('Tutup', 'Close') : t('Hubungi peneliti', 'Contact the scientist')}
          </button>
        </div>
        {open && (state.done ? (
          <p className="mt-4 text-sm text-emerald-700" role="status">{t('Permintaanmu terkirim. Balasan akan datang ke e-mailmu.', 'Your request was sent. The answer will come to your e-mail.')}</p>
        ) : (
          <form className="mt-4 grid gap-3 sm:grid-cols-2" onSubmit={submit}>
            <input aria-label={t('Nama kamu', 'Your name')} className={input} maxLength={120} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder={t('Nama kamu', 'Your name')} required value={form.name} />
            <input aria-label={t('E-mail kamu', 'Your e-mail')} className={input} maxLength={200} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder={t('E-mail kamu', 'Your e-mail')} required type="email" value={form.email} />
            <select aria-label={t('Jenis permintaan', 'Type of request')} className={`${input} sm:col-span-2`} onChange={(e) => setForm({ ...form, kind: e.target.value as ArticleRequestKind })} value={form.kind}>
              {ARTICLE_REQUEST_KINDS.map((kind) => <option key={kind} value={kind}>{ARTICLE_REQUEST_LABELS[kind][locale]}</option>)}
            </select>
            <textarea aria-label={t('Untuk apa kamu memakainya?', 'What will you use it for?')} className={`${input} sm:col-span-2`} maxLength={3000} minLength={10} onChange={(e) => setForm({ ...form, message: e.target.value })} placeholder={t('Untuk apa kamu memakainya?', 'What will you use it for?')} required rows={4} value={form.message} />
            {/* People never see this field; form-filling robots do. */}
            <input aria-hidden="true" autoComplete="off" className="hidden" onChange={(e) => setForm({ ...form, website: e.target.value })} tabIndex={-1} value={form.website} />
            {state.error && <p className="text-sm text-rose-700 sm:col-span-2" role="alert">{state.error}</p>}
            <p className="text-xs text-secondary/60 sm:col-span-2">{t('Nama, e-mail, dan pesanmu dikirim ke peneliti lewat e-mail.', 'Your name, e-mail and message are e-mailed to the scientist.')}</p>
            <button className="cursor-pointer justify-self-start rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-secondary disabled:opacity-60" disabled={state.busy} type="submit">{state.busy ? t('Mengirim…', 'Sending…') : t('Kirim permintaan', 'Send request')}</button>
          </form>
        ))}
      </div>
    </div>
  )
}
