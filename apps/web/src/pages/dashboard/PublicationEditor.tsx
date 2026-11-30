import { useCallback, useEffect, useState } from 'react'
import { EMPTY_PUBLICATION, parseApaCitation, readPublication, type ArticlePublication } from '@attentiveid/shared'
import { ENGLISH_MESSAGE } from '@/features/articles/server-messages'
import { useAuth } from '@/features/auth/auth-context'
import { useTx } from '@/features/i18n/use-tx'

const field = 'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900'
const button = 'cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 disabled:opacity-60'

/** Publication details of a saved article: typed, filled from a DOI, or read from a pasted APA 7 citation. */
export function PublicationEditor({ articleId }: { articleId: string }) {
  const { getAuthHeaders } = useAuth()
  const { tx } = useTx()
  const [value, setValue] = useState<ArticlePublication>(EMPTY_PUBLICATION)
  const [authors, setAuthors] = useState('')
  const [paste, setPaste] = useState('')
  const [message, setMessage] = useState<{ bad: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  const call = useCallback(async (path: string, init: RequestInit = {}) => {
    const response = await fetch(path, { ...init, headers: { ...getAuthHeaders(), ...(init.body ? { 'Content-Type': 'application/json' } : {}) } })
    const json = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error((json?.message && tx(json.message, ENGLISH_MESSAGE[json.message] ?? json.message)) || `${tx('Permintaan gagal', 'Request failed')} (${response.status})`)
    return json
  }, [getAuthHeaders, tx])

  // Whatever arrives is made into a complete set of fields, so a surprising answer can never break the editor.
  const fill = (input: unknown) => {
    const publication = readPublication(input)
    setValue(publication)
    setAuthors(publication.authors.join('; '))
  }

  useEffect(() => {
    let active = true
    fill(EMPTY_PUBLICATION)
    setMessage(null)
    call(`/api/admin/article-publications/${articleId}`).then((json) => active && fill(json.publication)).catch(() => undefined)
    return () => {
      active = false
    }
    // Loaded once per article: switching language must not drop typed details.
  }, [articleId]) // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (work: () => Promise<string>) => {
    setBusy(true)
    setMessage(null)
    try {
      setMessage({ bad: false, text: await work() })
    } catch (error) {
      setMessage({ bad: true, text: error instanceof Error ? error.message : tx('Gagal.', 'Failed.') })
    } finally {
      setBusy(false)
    }
  }

  const fromDoi = () => run(async () => {
    const json = await call(`/api/admin/doi?doi=${encodeURIComponent(value.doi)}`)
    fill(json.publication)
    return tx('Terisi dari Crossref. Periksa lalu simpan.', 'Filled from Crossref. Check it, then save.')
  })

  const fromCitation = () => {
    const found = parseApaCitation(paste)
    if (!found) return setMessage({ bad: true, text: tx('Bukan sitasi artikel jurnal APA 7. Isi manual saja.', 'Not an APA 7 journal citation. Fill the fields by hand.') })
    fill(found.publication)
    setMessage({ bad: false, text: tx('Terisi dari sitasi. Periksa lalu simpan.', 'Filled from the citation. Check it, then save.') })
  }

  const save = () => run(async () => {
    const json = await call(`/api/admin/article-publications/${articleId}`, { method: 'PUT', body: JSON.stringify({ ...value, authors: authors.split(';').map((author) => author.trim()).filter(Boolean) }) })
    fill(json.publication)
    return tx('Rincian publikasi tersimpan.', 'Publication details saved.')
  })

  const input = (key: 'publicationDate' | 'journal' | 'volume' | 'issue' | 'pages' | 'doi', label: string) => (
    <label className="block text-xs font-semibold text-slate-700">
      {label}
      <input className={field} onChange={(event) => setValue((current) => ({ ...current, [key]: event.target.value }))} value={value[key]} />
    </label>
  )

  return (
    <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
      <h4 className="text-sm font-bold text-slate-900">{tx('Rincian publikasi (seperti Google Scholar)', 'Publication details (like Google Scholar)')}</h4>
      <label className="block text-xs font-semibold text-slate-700">
        {tx('Tempel sitasi APA 7', 'Paste an APA 7 citation')}
        <textarea className={field} onChange={(event) => setPaste(event.target.value)} rows={2} value={paste} />
      </label>
      <button className={button} disabled={!paste.trim()} onClick={fromCitation} type="button">{tx('Isi dari sitasi', 'Fill from citation')}</button>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-xs font-semibold text-slate-700 sm:col-span-2">
          {tx('Penulis (pisahkan dengan titik koma)', 'Authors (separate with semicolons)')}
          <input className={field} onChange={(event) => setAuthors(event.target.value)} value={authors} />
        </label>
        {input('publicationDate', tx('Tanggal terbit', 'Publication date'))}
        {input('journal', tx('Jurnal', 'Journal'))}
        {input('volume', 'Volume')}
        {input('issue', tx('Nomor', 'Issue'))}
        {input('pages', tx('Halaman', 'Pages'))}
        {input('doi', 'DOI')}
        <label className="block text-xs font-semibold text-slate-700">
          {tx('Dikutip (kali)', 'Cited by')}
          <input className={field} min={0} onChange={(event) => setValue((current) => ({ ...current, citedBy: event.target.value === '' ? null : Number(event.target.value) }))} type="number" value={value.citedBy ?? ''} />
        </label>
      </div>
      {message && <p className={`text-xs font-semibold ${message.bad ? 'text-rose-700' : 'text-emerald-700'}`} role={message.bad ? 'alert' : 'status'}>{message.text}</p>}
      <div className="flex flex-wrap gap-2">
        <button className={button} disabled={busy || !value.doi.trim()} onClick={() => void fromDoi()} type="button">{tx('Isi otomatis dari DOI', 'Fill in from the DOI')}</button>
        <button className="cursor-pointer rounded-lg bg-navy-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-60" disabled={busy} onClick={() => void save()} type="button">{tx('Simpan rincian', 'Save details')}</button>
      </div>
    </section>
  )
}
