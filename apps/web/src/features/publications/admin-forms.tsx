/** The edit windows of Portal > Publications. */
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { X } from 'lucide-react'
import {
  DEFAULT_PUBLICATION_TEXT, effectiveFields,
  type AdminArticle, type AdminResearcher, type PublicationPageText, type PublicationSettings, type PublicationSource,
} from '@attentiveid/shared'
import { useTx } from '@/features/i18n/use-tx'

export type Send = (path: string, method: string, body?: unknown) => Promise<any>

const field = 'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900'
const label = 'block text-xs font-semibold text-slate-700'
export const primary = 'cursor-pointer rounded-lg bg-navy-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60'
export const secondary = 'cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 disabled:opacity-60'

interface Field { key: string; name: [string, string]; type?: 'number' | 'area'; wide?: boolean; max?: number }

const RESEARCHER_FIELDS: Field[] = [
  { key: 'name', name: ['Nama lengkap', 'Full name'], wide: true },
  { key: 'affiliation', name: ['Afiliasi', 'Affiliation'], wide: true },
  { key: 'interests', name: ['Minat riset', 'Research interests'], wide: true },
  { key: 'citations', name: ['Sitasi', 'Citations'], type: 'number' },
  { key: 'hIndex', name: ['h-index', 'h-index'], type: 'number' },
  { key: 'i10', name: ['i10-index', 'i10-index'], type: 'number' },
  { key: 'contactEmail', name: ['E-mail untuk tombol kontak', 'E-mail for the contact button'] },
  { key: 'scholarUrl', name: ['Tautan Google Scholar', 'Google Scholar link'], wide: true },
]

const ARTICLE_FIELDS: Field[] = [
  { key: 'title', name: ['Judul', 'Title'], type: 'area', wide: true, max: 600 },
  { key: 'authors', name: ['Penulis (pisahkan dengan koma)', 'Authors (comma separated)'], wide: true },
  { key: 'year', name: ['Tahun', 'Year'], type: 'number' },
  { key: 'citations', name: ['Jumlah sitasi', 'Citations'], type: 'number' },
  { key: 'venue', name: ['Jurnal, volume (nomor), halaman', 'Journal, volume (issue), pages'], wide: true },
  { key: 'abstract', name: ['Abstrak', 'Abstract'], type: 'area', wide: true },
  { key: 'doi', name: ['DOI (mis. 10.7454/jps.2020.18)', 'DOI (e.g. 10.7454/jps.2020.18)'], wide: true },
  { key: 'scholarUrl', name: ['Tautan Google Scholar (kosong = otomatis)', 'Google Scholar link (empty = automatic)'], wide: true },
]

export function Modal({ title, onClose, onSubmit, submit, busy, error, children }: { title: string; onClose: () => void; onSubmit: () => void; submit?: string; busy: boolean; error: string; children: ReactNode }) {
  const { tx } = useTx()
  useEffect(() => {
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    document.addEventListener('keydown', close)
    return () => document.removeEventListener('keydown', close)
  }, [onClose])
  return (
    <div aria-label={title} aria-modal="true" className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[rgb(0_0_0/0.6)] p-0 sm:p-8" role="dialog">
      <form className="min-h-full w-full max-w-2xl border border-slate-200 bg-white sm:min-h-0 sm:rounded-2xl" noValidate onSubmit={(event: FormEvent) => { event.preventDefault(); onSubmit() }}>
        <header className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <h2 className="font-bold text-slate-900">{title}</h2>
          <button aria-label={tx('Tutup', 'Close')} className="cursor-pointer rounded-lg border border-slate-300 p-2 text-slate-700" onClick={onClose} type="button"><X aria-hidden="true" className="size-4" /></button>
        </header>
        <div className="grid gap-3 p-5 sm:grid-cols-2">
          {children}
          {error && <p className="text-sm text-rose-700 sm:col-span-2" role="alert">{error}</p>}
        </div>
        <footer className="flex justify-end gap-3 border-t border-slate-200 px-5 py-4">
          <button className={secondary} onClick={onClose} type="button">{tx('Batal', 'Cancel')}</button>
          {submit !== '' && <button className={primary} disabled={busy} type="submit">{submit ?? tx('Simpan', 'Save')}</button>}
        </footer>
      </form>
    </div>
  )
}

type Values = Record<string, string>
const asValues = (fields: Field[], source: object): Values => Object.fromEntries(fields.map(({ key }) => [key, String((source as Record<string, unknown>)[key] ?? '')]))

/** The two layers in one form: the radio says which one the site shows; typing selects "Dashboard". */
function useLayers(fields: Field[], record: AdminResearcher | AdminArticle | null) {
  const synced = record ? asValues(fields, record.synced) : asValues(fields, {})
  const edited = record ? asValues(fields, { ...record.synced, ...record.edits }) : synced
  const [source, setSource] = useState<PublicationSource>(record?.source ?? 'sync')
  const [draft, setDraft] = useState<Values>(record ? edited : synced)
  const values = source === 'sync' && record ? synced : draft
  const change = (key: string, value: string) => {
    setDraft({ ...values, [key]: value })
    setSource('edit')
  }
  return { source, setSource, values, change }
}

function SourcePick({ value, onChange }: { value: PublicationSource; onChange: (value: PublicationSource) => void }) {
  const { tx } = useTx()
  const options: [PublicationSource, string, string][] = [
    ['sync', tx('Data sinkron', 'Synced data'), tx('Bawaan. Ikut berubah setiap sinkron.', 'Default. Changes with every sync.')],
    ['edit', 'Dashboard', tx('Isian yang Anda ubah. Tidak ditimpa sinkron.', 'What you typed. A sync never overwrites it.')],
  ]
  return (
    <fieldset className="grid gap-2 sm:col-span-2 sm:grid-cols-2">
      <legend className={`${label} mb-1`}>{tx('Yang tampil di situs', 'What the site shows')}</legend>
      {options.map(([key, name, help]) => (
        <label className={`flex cursor-pointer gap-3 rounded-xl border p-3 ${value === key ? 'border-primary' : 'border-slate-300'}`} key={key}>
          <input checked={value === key} className="mt-0.5 size-4 accent-[#d6a74d]" name="source" onChange={() => onChange(key)} type="radio" value={key} />
          <span className="text-sm font-semibold text-slate-900">{name}<span className="block text-xs font-normal text-slate-500">{help}</span></span>
        </label>
      ))}
    </fieldset>
  )
}

function Inputs({ fields, values, onChange }: { fields: Field[]; values: Values; onChange: (key: string, value: string) => void }) {
  const { tx } = useTx()
  return fields.map((item) => (
    <label className={`${label} ${item.wide ? 'sm:col-span-2' : ''}`} key={item.key}>
      {tx(item.name[0], item.name[1])}
      {item.type === 'area'
        ? <textarea className={field} onChange={(e) => onChange(item.key, e.target.value)} rows={item.key === 'abstract' ? 9 : 2} value={values[item.key]} />
        : <input className={field} min={item.type === 'number' ? 0 : undefined} onChange={(e) => onChange(item.key, e.target.value)} type={item.type === 'number' ? 'number' : 'text'} value={values[item.key]} />}
    </label>
  ))
}

function useSubmit(onDone: (json: any) => void) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const run = async (work: () => Promise<any>) => {
    setBusy(true)
    setError('')
    try {
      onDone(await work())
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Gagal.')
    } finally {
      setBusy(false)
    }
  }
  return { busy, error, run }
}

export type Upload = (file: File) => Promise<string>

export function ResearcherForm({ record, send, upload, onClose, onDone }: { record: AdminResearcher; send: Send; upload: Upload; onClose: () => void; onDone: (json: any) => void }) {
  const { tx } = useTx()
  const { source, setSource, values, change } = useLayers(RESEARCHER_FIELDS, record)
  const [photo, setPhoto] = useState<File | null>(null)
  const { busy, error, run } = useSubmit(onDone)
  const save = () => run(async () => send(`/researchers/${record.id}`, 'PUT', { source, fields: values, ...(photo ? { photoUrl: await upload(photo) } : {}) }))
  return (
    <Modal busy={busy} error={error} onClose={onClose} onSubmit={save} title={tx('Edit profil peneliti', 'Edit researcher')}>
      <SourcePick onChange={setSource} value={source} />
      <Inputs fields={RESEARCHER_FIELDS} onChange={change} values={values} />
      <label className={`${label} sm:col-span-2`}>{tx('Foto', 'Photo')}<input accept="image/jpeg,image/png,image/webp" className={field} onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} type="file" /></label>
    </Modal>
  )
}

/** Editing an article, or adding one by hand when `record` is null. */
export function ArticleForm({ record, others, researcherId, send, onClose, onDone }: { record: AdminArticle | null; others: AdminArticle[]; researcherId: string; send: Send; onClose: () => void; onDone: (json: any) => void }) {
  const { tx } = useTx()
  const { source, setSource, values, change } = useLayers(ARTICLE_FIELDS, record)
  const [related, setRelated] = useState<string[]>(record?.related ?? [])
  const { busy, error, run } = useSubmit(onDone)
  const save = () => run(() => (record
    ? send(`/articles/${record.id}`, 'PUT', { source, fields: values, related })
    : send('/articles', 'POST', { fields: values, researcherIds: [researcherId] })))
  return (
    <Modal busy={busy} error={error} onClose={onClose} onSubmit={save} title={record ? tx('Edit artikel', 'Edit article') : tx('Tambah artikel', 'Add an article')}>
      {record && <SourcePick onChange={setSource} value={source} />}
      <Inputs fields={ARTICLE_FIELDS} onChange={change} values={values} />
      {record && (
        <fieldset className="sm:col-span-2">
          <legend className={label}>{tx('Artikel terkait', 'Related articles')}<span className="block font-normal text-slate-500">{tx('Kosong = dipilih otomatis. Maksimal 4.', 'None = chosen automatically. At most 4.')}</span></legend>
          <div className="mt-1 max-h-40 space-y-1 overflow-y-auto rounded-lg border border-slate-300 p-2">
            {others.map((other) => (
              <label className="flex cursor-pointer gap-2 text-sm text-slate-800" key={other.id}>
                <input checked={related.includes(other.id)} disabled={!related.includes(other.id) && related.length >= 4} onChange={(e) => setRelated(e.target.checked ? [...related, other.id] : related.filter((id) => id !== other.id))} type="checkbox" />
                {effectiveFields(other).title}
              </label>
            ))}
          </div>
        </fieldset>
      )}
    </Modal>
  )
}

const TEXT_NAMES: Record<keyof PublicationPageText, [string, string]> = {
  eyebrow: ['Teks kecil di atas judul', 'Small text above the title'], title: ['Judul halaman', 'Page title'], search: ['Teks di kotak pencarian', 'Search box text'],
  unit: ['Kata setelah jumlah artikel', 'Word after the article count'], researchers: ['Judul kartu peneliti', 'Researcher cards title'], related: ['Judul artikel terkait', 'Related title'],
  read: ['Tombol baca', 'Read button'], scholar: ['Tombol Scholar', 'Scholar button'], cite: ['Tombol sitasi', 'Citation button'], contact: ['Tombol kontak', 'Contact button'],
}

export function PageForm({ settings, send, upload, onClose, onDone }: { settings: PublicationSettings; send: Send; upload: Upload; onClose: () => void; onDone: (json: any) => void }) {
  const { tx } = useTx()
  const [text, setText] = useState(settings.text)
  const [locale, setLocale] = useState<'id' | 'en'>('id')
  const [photos, setPhotos] = useState<(File | null)[]>([null, null, null, null])
  const { busy, error, run } = useSubmit(onDone)
  const save = () => run(async () => {
    const hero = await Promise.all([0, 1, 2, 3].map(async (n) => (photos[n] ? upload(photos[n]!) : settings.hero[n])))
    return send('/settings', 'PUT', { text, hero: hero.filter(Boolean) })
  })
  return (
    <Modal busy={busy} error={error} onClose={onClose} onSubmit={save} title={tx('Edit halaman publik', 'Edit the public page')}>
      <div className="flex gap-2 sm:col-span-2">
        {(['id', 'en'] as const).map((code) => <button aria-pressed={locale === code} className={locale === code ? primary : secondary} key={code} onClick={() => setLocale(code)} type="button">{code === 'id' ? 'Indonesia' : 'English'}</button>)}
      </div>
      {(Object.keys(DEFAULT_PUBLICATION_TEXT.id) as (keyof PublicationPageText)[]).map((key) => (
        <label className={label} key={key}>{tx(...TEXT_NAMES[key])}<input className={field} maxLength={120} onChange={(e) => setText({ ...text, [locale]: { ...text[locale], [key]: e.target.value } })} value={text[locale][key]} /></label>
      ))}
      {[0, 1, 2, 3].map((n) => (
        <label className={label} key={n}>{tx(`Foto latar ${n + 1}`, `Header photo ${n + 1}`)}<input accept="image/jpeg,image/png,image/webp" className={field} onChange={(e) => setPhotos(photos.map((old, i) => (i === n ? e.target.files?.[0] ?? null : old)))} type="file" /></label>
      ))}
    </Modal>
  )
}

export function AddResearcherForm({ send, onClose, onDone }: { send: Send; onClose: () => void; onDone: (json: any) => void }) {
  const { tx } = useTx()
  const [query, setQuery] = useState('')
  const [scholarUrl, setScholarUrl] = useState('')
  const [candidates, setCandidates] = useState<any[] | null>(null)
  const search = useSubmit((json) => setCandidates(json.candidates))
  const add = useSubmit(onDone)
  const busy = search.busy || add.busy
  return (
    <Modal busy={busy} error={search.error || add.error} onClose={onClose} onSubmit={() => search.run(() => send('/candidates', 'POST', { query }))} submit={busy ? tx('Memproses...', 'Working...') : tx('Cari', 'Search')} title={tx('Tambah profil peneliti', 'Add a researcher')}>
      <label className={`${label} sm:col-span-2`}>{tx('Nama atau ORCID', 'Name or ORCID')}<input className={field} onChange={(e) => setQuery(e.target.value)} value={query} /></label>
      <label className={`${label} sm:col-span-2`}>{tx('Tautan profil Google Scholar (opsional, untuk tombol profil)', 'Google Scholar profile link (optional, for the profile button)')}<input className={field} onChange={(e) => setScholarUrl(e.target.value)} placeholder="https://scholar.google.com/citations?user=..." value={scholarUrl} /></label>
      {candidates && (
        <ul className="divide-y divide-slate-100 sm:col-span-2">
          {candidates.length === 0 && <li className="py-2 text-sm text-slate-500">{tx('Tidak ditemukan.', 'Nothing found.')}</li>}
          {candidates.map((person) => (
            <li className="flex items-center justify-between gap-3 py-2" key={person.openalexId}>
              <span className="min-w-0 text-sm font-semibold text-slate-900">{person.name}<span className="block text-xs font-normal text-slate-500">{[person.affiliation, `${person.works} ${tx('karya', 'works')}`, person.interests].filter(Boolean).join(' · ')}</span></span>
              <button className={secondary} disabled={busy} onClick={() => add.run(() => send('/researchers', 'POST', { openalexId: person.openalexId, scholarUrl }))} type="button">{tx('Pilih', 'Choose')}</button>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-slate-500 sm:col-span-2">{tx('Artikel yang ditemukan menunggu persetujuan Anda sebelum tampil di situs.', 'Articles found wait for your approval before they appear on the site.')}</p>
    </Modal>
  )
}
