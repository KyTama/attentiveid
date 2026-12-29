import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Archive, ArchiveRestore, ArrowLeft, Check, Eye, Pencil, Plus, RefreshCw } from 'lucide-react'
import {
  AUTO_SYNC_CHOICES, effectiveFields, missingDetails,
  type AdminArticle, type AdminResearcher, type AutoSync, type PublicationSettings,
} from '@attentiveid/shared'
import { useAuth } from '@/features/auth/auth-context'
import { useTx } from '@/features/i18n/use-tx'
import { AddResearcherForm, ArticleForm, PageForm, ResearcherForm, primary, secondary, type Send } from '@/features/publications/admin-forms'

interface Data { researchers: AdminResearcher[]; articles: AdminArticle[]; settings: PublicationSettings }
type Screen = { name: 'home' } | { name: 'researcher'; id: string } | { name: 'article'; id: string; researcherId: string }
type Window = 'page' | 'add' | 'researcher' | 'article' | 'new-article' | null

const card = 'rounded-xl border border-slate-200 bg-white'
const input = 'rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900'

/** An icon-only button whose name fades in after half a second. */
function IconButton({ name, onClick, disabled, children }: { name: string; onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button aria-label={name} className="group relative cursor-pointer rounded-lg border border-slate-300 bg-white p-2 text-slate-700 disabled:opacity-50" disabled={disabled} onClick={onClick} type="button">
      {children}
      <span aria-hidden="true" className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 -translate-x-1/2 translate-y-1 scale-95 whitespace-nowrap rounded-md bg-navy-700 px-2 py-1 text-xs font-semibold text-white opacity-0 shadow-lg transition duration-200 group-hover:translate-y-0 group-hover:scale-100 group-hover:opacity-100 group-hover:delay-500 group-focus-visible:translate-y-0 group-focus-visible:scale-100 group-focus-visible:opacity-100 group-focus-visible:delay-500">{name}</span>
    </button>
  )
}

function Tabs({ tabs, value, onChange }: { tabs: [string, string][]; value: string; onChange: (key: string) => void }) {
  return (
    <div className="flex gap-4">
      {tabs.map(([key, name]) => <button aria-pressed={value === key} className={`cursor-pointer border-b-2 pb-2 text-sm font-semibold ${value === key ? 'border-primary text-slate-900' : 'border-transparent text-slate-500'}`} key={key} onClick={() => onChange(key)} type="button">{name}</button>)}
    </div>
  )
}

/** Portal > Publications: researchers, their articles, and what a sync brought in. */
export function PublicationsCmsPage() {
  const { getAuthHeaders } = useAuth()
  const { tx, isEn } = useTx()
  const [data, setData] = useState<Data | null>(null)
  const [screen, setScreen] = useState<Screen>({ name: 'home' })
  const [window_, setWindow] = useState<Window>(null)
  const [tab, setTab] = useState('on')
  const [query, setQuery] = useState('')
  const [onlyMissing, setOnlyMissing] = useState(false)
  const [message, setMessage] = useState<{ bad: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState('')

  const request = useCallback(async (path: string, init: RequestInit) => {
    const response = await fetch(`/api/admin/publications${path}`, init)
    const json = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(json?.message || `(${response.status})`)
    return json
  }, [])
  const send: Send = useCallback((path, method, body) => request(path, { method, headers: { ...getAuthHeaders(), ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }), [request, getAuthHeaders])
  const upload = useCallback(async (file: File) => {
    const body = new FormData()
    body.append('file', file)
    return (await request('/images', { method: 'POST', headers: getAuthHeaders(), body })).url as string
  }, [request, getAuthHeaders])

  useEffect(() => {
    send('', 'GET').then(setData).catch((error: Error) => setMessage({ bad: true, text: error.message }))
  }, [send])

  const run = async (key: string, work: () => Promise<any>, done: string) => {
    setBusy(key)
    setMessage(null)
    try {
      const json = await work()
      setData(json)
      const result = json.result
      setMessage({ bad: Boolean(result?.failed), text: result ? tx(`Sinkron selesai: ${result.updated} diperbarui, ${result.added} baru, ${result.failed} gagal.`, `Sync done: ${result.updated} updated, ${result.added} new, ${result.failed} failed.`) : done })
    } catch (error) {
      setMessage({ bad: true, text: error instanceof Error ? error.message : tx('Gagal.', 'Failed.') })
    } finally {
      setBusy('')
    }
  }
  const sync = (target: string) => void run(`sync:${target}`, () => send('/sync', 'POST', { target }), '')
  const saved = (json: any) => { setData(json); setWindow(null); setMessage({ bad: false, text: tx('Tersimpan.', 'Saved.') }) }
  const go = (next: Screen) => { setScreen(next); setTab('on'); setQuery(''); setOnlyMissing(false); setMessage(null) }
  const date = (iso: string | null) => (iso ? new Date(iso).toLocaleString(isEn ? 'en-GB' : 'id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : tx('Belum pernah', 'Never'))
  const spin = (key: string) => <RefreshCw aria-hidden="true" className={`size-4 ${busy === key ? 'animate-spin' : ''}`} />
  const close = useCallback(() => setWindow(null), [])

  const researcher = screen.name === 'home' ? undefined : data?.researchers.find((r) => r.id === (screen.name === 'researcher' ? screen.id : screen.researcherId))
  const article = screen.name === 'article' ? data?.articles.find((a) => a.id === screen.id) : undefined
  const of = (id: string) => data?.articles.filter((a) => a.researcherIds.includes(id)) ?? []
  const archiveArticle = (item: AdminArticle) => void run(`a:${item.id}`, () => send(`/articles/${item.id}`, 'PUT', { archived: !item.archived }), item.archived ? tx('Artikel tampil lagi.', 'The article is back.') : tx('Artikel diarsipkan.', 'Article archived.'))
  const approve = (item: AdminArticle) => void run(`a:${item.id}`, () => send(`/articles/${item.id}`, 'PUT', { pending: false }), tx('Artikel disetujui dan tampil di situs.', 'Approved: the article is on the site.'))
  const archiveResearcher = (item: AdminResearcher) => void run(`r:${item.id}`, () => send(`/researchers/${item.id}`, 'PUT', { archived: !item.archived }), item.archived ? tx('Peneliti tampil lagi.', 'The researcher is back.') : tx('Peneliti diarsipkan.', 'Researcher archived.'))

  const flags = (item: AdminArticle) => {
    const missing = missingDetails(effectiveFields(item))
    return (
      <span className="text-xs font-semibold">
        {missing.map((key) => <span className="block text-amber-700" key={key}>• {key === 'doi' ? tx('DOI kosong', 'No DOI') : tx('Abstrak kosong', 'No abstract')}</span>)}
        {!item.doiOk && <span className="block text-rose-700">• {tx('DOI tidak ditemukan di doi.org', 'DOI unknown to doi.org')}</span>}
        {missing.length === 0 && item.doiOk && <span className="block text-emerald-700">{tx('Lengkap', 'Complete')}</span>}
        {item.source === 'edit' && Object.keys(item.edits).length > 0 && <span className="block text-sky-700">{tx('Pakai Dashboard', 'Using Dashboard')}</span>}
      </span>
    )
  }

  const home = () => {
    const words = query.toLowerCase()
    const rows = data!.researchers.filter((r) => r.archived === (tab === 'off') && `${effectiveFields(r).name} ${effectiveFields(r).affiliation}`.toLowerCase().includes(words))
    const count = (off: boolean) => data!.researchers.filter((r) => r.archived === off).length
    return (
      <>
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold text-slate-900" data-route-heading tabIndex={-1}>{tx('Publikasi', 'Publications')}</h1>
          <span className="flex flex-wrap gap-2">
            <button className={secondary} onClick={() => setWindow('page')} type="button">{tx('Edit halaman publik', 'Edit the public page')}</button>
            <button className={primary} onClick={() => setWindow('add')} type="button"><Plus aria-hidden="true" className="mr-1 inline size-4" />{tx('Tambah profil', 'Add a researcher')}</button>
          </span>
        </header>
        <input aria-label={tx('Cari peneliti', 'Search researchers')} className={`${input} w-full`} onChange={(e) => setQuery(e.target.value)} placeholder={tx('Cari nama peneliti', 'Search by name')} type="search" value={query} />
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-200">
          <Tabs onChange={setTab} tabs={[['on', `${tx('Aktif', 'Active')} (${count(false)})`], ['off', `${tx('Arsip', 'Archive')} (${count(true)})`]]} value={tab} />
          <span className="flex flex-wrap items-center gap-2 pb-2">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">{tx('Sinkron otomatis', 'Automatic sync')}
              <select className={input} onChange={(e) => void run('settings', () => send('/settings', 'PUT', { autoSync: e.target.value as AutoSync }), tx('Jadwal disimpan.', 'Schedule saved.'))} value={data!.settings.autoSync}>
                {AUTO_SYNC_CHOICES.map((choice) => <option key={choice} value={choice}>{{ daily: tx('Setiap hari', 'Daily'), weekly: tx('Setiap minggu', 'Weekly'), monthly: tx('Setiap bulan', 'Monthly'), off: tx('Mati', 'Off') }[choice]}</option>)}
              </select>
            </label>
            <button className={secondary} disabled={Boolean(busy)} onClick={() => sync('all')} type="button"><span className="inline-flex items-center gap-2">{spin('sync:all')}{tx('Sinkron semua', 'Sync all')}</span></button>
          </span>
        </div>
        <ul className={`${card} divide-y divide-slate-100`}>
          {rows.map((item) => {
            const fields = effectiveFields(item)
            const waiting = of(item.id).filter((a) => a.pending && !a.archived).length
            return (
              <li className="flex flex-wrap items-center gap-x-6 gap-y-2 p-3" key={item.id}>
                <button className="flex min-w-60 flex-1 cursor-pointer items-center gap-3 text-left" onClick={() => go({ name: 'researcher', id: item.id })} type="button">
                  {item.photoUrl ? <img alt="" className="size-10 rounded-full object-cover object-top" src={item.photoUrl} /> : <span className="size-10 rounded-full bg-slate-200" />}
                  <span className="min-w-0 text-sm font-semibold text-slate-900">{fields.name}<span className="block text-xs font-normal text-slate-500">{fields.affiliation}</span></span>
                </button>
                <span className="text-sm text-slate-700">{of(item.id).filter((a) => !a.archived && !a.pending).length} {tx('publikasi', 'publications')}{waiting > 0 && <span className="block text-xs font-semibold text-amber-700">{waiting} {tx('menunggu persetujuan', 'awaiting approval')}</span>}</span>
                <span className="text-sm text-slate-700">{fields.citations} {tx('sitasi', 'citations')}</span>
                <span className="text-xs text-slate-500">{tx('Sinkron terakhir', 'Last sync')}: {date(item.syncedAt)}{item.syncError && <span className="block text-rose-700">{item.syncError}</span>}</span>
                <span className="flex gap-2">
                  <IconButton name={tx('Lihat detail', 'Details')} onClick={() => go({ name: 'researcher', id: item.id })}><Eye aria-hidden="true" className="size-4" /></IconButton>
                  <IconButton disabled={Boolean(busy)} name={tx('Sinkron', 'Sync')} onClick={() => sync(item.id)}>{spin(`sync:${item.id}`)}</IconButton>
                  <IconButton name={item.archived ? tx('Pulihkan', 'Restore') : tx('Arsipkan', 'Archive')} onClick={() => archiveResearcher(item)}>{item.archived ? <ArchiveRestore aria-hidden="true" className="size-4" /> : <Archive aria-hidden="true" className="size-4" />}</IconButton>
                </span>
              </li>
            )
          })}
          {rows.length === 0 && <li className="p-4 text-sm text-slate-500">{tx('Tidak ada peneliti yang cocok.', 'No matching researcher.')}</li>}
        </ul>
      </>
    )
  }

  const researcherScreen = (item: AdminResearcher) => {
    const fields = effectiveFields(item)
    const list = of(item.id)
    const group = (a: AdminArticle) => (a.archived ? 'off' : a.pending ? 'wait' : 'on')
    const rows = list
      .filter((a) => group(a) === tab && effectiveFields(a).title.toLowerCase().includes(query.toLowerCase()) && (!onlyMissing || missingDetails(effectiveFields(a)).length > 0 || !a.doiOk))
      .sort((a, b) => effectiveFields(b).year - effectiveFields(a).year)
    const total = (key: string) => list.filter((a) => group(a) === key).length
    const identity: [string, string | number][] = [
      [tx('Nama lengkap', 'Full name'), fields.name], [tx('Afiliasi', 'Affiliation'), fields.affiliation], [tx('Minat riset', 'Interests'), fields.interests],
      [tx('Sitasi', 'Citations'), fields.citations], ['h-index', fields.hIndex], ['i10-index', fields.i10],
      ['E-mail', fields.contactEmail], ['Google Scholar', fields.scholarUrl], [tx('Sinkron terakhir', 'Last sync'), date(item.syncedAt)],
    ]
    return (
      <>
        <header className="flex flex-wrap items-center justify-between gap-3">
          <button className={secondary} onClick={() => go({ name: 'home' })} type="button"><ArrowLeft aria-hidden="true" className="mr-1 inline size-4" />{tx('Semua peneliti', 'All researchers')}</button>
          <span className="flex flex-wrap gap-2">
            <button className={secondary} disabled={Boolean(busy)} onClick={() => sync(item.id)} type="button"><span className="inline-flex items-center gap-2">{spin(`sync:${item.id}`)}{tx('Sinkron', 'Sync')}</span></button>
            <button className={secondary} onClick={() => archiveResearcher(item)} type="button">{item.archived ? tx('Pulihkan', 'Restore') : tx('Arsipkan', 'Archive')}</button>
            <button className={primary} onClick={() => setWindow('researcher')} type="button">{tx('Edit profil', 'Edit profile')}</button>
          </span>
        </header>
        <h1 className="text-2xl font-bold text-slate-900" data-route-heading tabIndex={-1}>{fields.name}</h1>
        <dl className={`${card} grid gap-x-4 gap-y-2 p-4 text-sm sm:grid-cols-[12rem_1fr]`}>
          {identity.map(([name, value]) => <div className="contents" key={name}><dt className="text-slate-500">{name}</dt><dd className="break-all text-slate-900">{value === '' ? '-' : value}</dd></div>)}
        </dl>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="mr-auto font-bold text-slate-900">{tx('Artikel', 'Articles')} ({list.length})</h2>
          <button className={secondary} onClick={() => setWindow('new-article')} type="button"><Plus aria-hidden="true" className="mr-1 inline size-4" />{tx('Tambah artikel', 'Add an article')}</button>
          <button aria-pressed={onlyMissing} className={onlyMissing ? primary : secondary} onClick={() => setOnlyMissing(!onlyMissing)} type="button">{tx('Hanya yang perlu dilengkapi', 'Only incomplete')}</button>
        </div>
        <input aria-label={tx('Cari judul artikel', 'Search titles')} className={`${input} w-full`} onChange={(e) => setQuery(e.target.value)} placeholder={tx('Cari judul artikel', 'Search by title')} type="search" value={query} />
        <div className="border-b border-slate-200"><Tabs onChange={setTab} tabs={[['on', `${tx('Tampil', 'Shown')} (${total('on')})`], ['wait', `${tx('Menunggu', 'Waiting')} (${total('wait')})`], ['off', `${tx('Arsip', 'Archive')} (${total('off')})`]]} value={tab} /></div>
        <ul className={`${card} divide-y divide-slate-100`}>
          {rows.map((row) => (
            <li className="flex flex-wrap items-center gap-x-5 gap-y-2 p-3" key={row.id}>
              <button className="min-w-60 flex-1 cursor-pointer text-left text-sm font-semibold text-slate-900" onClick={() => go({ name: 'article', id: row.id, researcherId: item.id })} type="button">{effectiveFields(row).title}</button>
              <span className="text-sm text-slate-700">{effectiveFields(row).year || '-'}</span>
              <span className="w-44">{flags(row)}</span>
              <span className="flex gap-2">
                {row.pending && !row.archived && <IconButton name={tx('Setujui', 'Approve')} onClick={() => approve(row)}><Check aria-hidden="true" className="size-4" /></IconButton>}
                <IconButton name="Edit" onClick={() => go({ name: 'article', id: row.id, researcherId: item.id })}><Pencil aria-hidden="true" className="size-4" /></IconButton>
                <IconButton name={row.archived ? tx('Pulihkan', 'Restore') : tx('Arsipkan', 'Archive')} onClick={() => archiveArticle(row)}>{row.archived ? <ArchiveRestore aria-hidden="true" className="size-4" /> : <Archive aria-hidden="true" className="size-4" />}</IconButton>
              </span>
            </li>
          ))}
          {rows.length === 0 && <li className="p-4 text-sm text-slate-500">{tx('Tidak ada artikel.', 'No articles.')}</li>}
        </ul>
      </>
    )
  }

  const articleScreen = (item: AdminArticle, ownerId: string) => {
    const fields = effectiveFields(item)
    const rows: [string, string | number][] = [
      [tx('Penulis', 'Authors'), fields.authors], [tx('Tahun', 'Year'), fields.year || ''], [tx('Jurnal', 'Journal'), fields.venue],
      [tx('Sitasi', 'Citations'), fields.citations], ['DOI', fields.doi], ['Google Scholar', fields.scholarUrl || tx('Otomatis', 'Automatic')],
      [tx('Abstrak', 'Abstract'), fields.abstract], [tx('Sinkron terakhir', 'Last sync'), date(item.syncedAt)],
    ]
    return (
      <>
        <header className="flex flex-wrap items-center justify-between gap-3">
          <button className={secondary} onClick={() => go({ name: 'researcher', id: ownerId })} type="button"><ArrowLeft aria-hidden="true" className="mr-1 inline size-4" />{tx('Daftar artikel', 'Article list')}</button>
          <span className="flex flex-wrap gap-2">
            <button className={secondary} disabled={Boolean(busy)} onClick={() => sync(item.id)} type="button"><span className="inline-flex items-center gap-2">{spin(`sync:${item.id}`)}{tx('Sinkron', 'Sync')}</span></button>
            {!item.pending && !item.archived && <a className={secondary} href={`/laboratory/publications/${item.slug}`} rel="noopener noreferrer" target="_blank">{tx('Lihat halaman publik', 'See the public page')}</a>}
            {item.pending && !item.archived && <button className={secondary} onClick={() => approve(item)} type="button">{tx('Setujui', 'Approve')}</button>}
            <button className={secondary} onClick={() => archiveArticle(item)} type="button">{item.archived ? tx('Pulihkan', 'Restore') : tx('Arsipkan', 'Archive')}</button>
            <button className={primary} onClick={() => setWindow('article')} type="button">{tx('Edit artikel', 'Edit article')}</button>
          </span>
        </header>
        <h1 className="text-xl font-bold text-slate-900" data-route-heading tabIndex={-1}>{fields.title}</h1>
        <div className={`${card} p-4`}>{flags(item)}<p className="mt-1 text-xs text-slate-500">{item.source === 'edit' ? tx('Yang tampil: Dashboard. Sinkron tidak menimpanya.', 'Shown: Dashboard. A sync never overwrites it.') : tx('Yang tampil: data sinkron.', 'Shown: synced data.')}</p></div>
        <dl className={`${card} grid gap-x-4 gap-y-2 p-4 text-sm sm:grid-cols-[10rem_1fr]`}>
          {rows.map(([name, value]) => <div className="contents" key={name}><dt className="text-slate-500">{name}</dt><dd className="break-words text-slate-900">{value === '' ? '-' : value}</dd></div>)}
        </dl>
      </>
    )
  }

  return (
    <div className="space-y-4">
      {message && <p className={`rounded-lg border px-4 py-3 text-sm ${message.bad ? 'border-rose-200 bg-rose-50 text-rose-800' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`} role={message.bad ? 'alert' : 'status'}>{message.text}</p>}
      {!data && !message && <p className="text-sm text-slate-500">{tx('Memuat...', 'Loading...')}</p>}
      {data && (screen.name === 'home' || !researcher ? home() : screen.name === 'article' && article ? articleScreen(article, researcher.id) : researcherScreen(researcher))}
      {data && window_ === 'page' && <PageForm onClose={close} onDone={saved} send={send} settings={data.settings} upload={upload} />}
      {data && window_ === 'add' && <AddResearcherForm onClose={close} onDone={saved} send={send} />}
      {window_ === 'researcher' && researcher && <ResearcherForm onClose={close} onDone={saved} record={researcher} send={send} upload={upload} />}
      {data && window_ === 'article' && article && <ArticleForm onClose={close} onDone={saved} others={data.articles.filter((a) => a.id !== article.id && !a.archived && !a.pending)} record={article} researcherId="" send={send} />}
      {window_ === 'new-article' && researcher && <ArticleForm onClose={close} onDone={saved} others={[]} record={null} researcherId={researcher.id} send={send} />}
    </div>
  )
}
