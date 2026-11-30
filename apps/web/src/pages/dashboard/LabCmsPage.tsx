import { useCallback, useEffect, useState, type FormEvent } from 'react'
import type { LabIdea, LabMessage, LabProject } from '@attentiveid/shared'
import { useAuth } from '@/features/auth/auth-context'
import { useTx } from '@/features/i18n/use-tx'

const field = 'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900'
const link = 'cursor-pointer text-sm font-semibold text-slate-700 underline disabled:opacity-60'
const empty = { titleId: '', titleEn: '', summaryId: '', summaryEn: '', visible: true, sortOrder: '0' }

/** Portal > Laboratory: the projects shown on /laboratory, ideas waiting for approval, and messages. */
export function LabCmsPage() {
  const { getAuthHeaders } = useAuth()
  const { tx, isEn } = useTx()
  const [data, setData] = useState<{ projects: LabProject[]; ideas: LabIdea[]; messages: LabMessage[] } | null>(null)
  const [form, setForm] = useState(empty)
  const [editing, setEditing] = useState<string | null>(null)
  const [message, setMessage] = useState<{ bad: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  const call = useCallback(async (path: string, init: RequestInit = {}) => {
    const response = await fetch(`/api/admin/laboratory${path}`, { ...init, headers: { ...getAuthHeaders(), ...(init.body ? { 'Content-Type': 'application/json' } : {}) } })
    const json = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(json?.message || `(${response.status})`)
    return json
  }, [getAuthHeaders])

  const load = useCallback(() => call('').then(setData).catch((error: Error) => setMessage({ bad: true, text: error.message })), [call])

  useEffect(() => {
    void load()
  }, [load])

  const run = async (work: () => Promise<unknown>, done: string) => {
    setBusy(true)
    setMessage(null)
    try {
      await work()
      setMessage({ bad: false, text: done })
      await load()
    } catch (error) {
      setMessage({ bad: true, text: error instanceof Error ? error.message : tx('Gagal.', 'Failed.') })
    } finally {
      setBusy(false)
    }
  }

  const save = (event: FormEvent) => {
    event.preventDefault()
    void run(async () => {
      await call(editing ? `/projects/${editing}` : '/projects', { method: editing ? 'PUT' : 'POST', body: JSON.stringify({ ...form, sortOrder: Number(form.sortOrder) }) })
      setForm(empty)
      setEditing(null)
    }, tx('Tersimpan.', 'Saved.'))
  }

  const setIdea = (id: string, status: LabIdea['status']) => void run(() => call(`/ideas/${id}`, { method: 'PUT', body: JSON.stringify({ status }) }), tx('Ide diperbarui.', 'Idea updated.'))
  const date = (iso: string) => new Date(iso).toLocaleDateString(isEn ? 'en-GB' : 'id-ID', { dateStyle: 'medium' })
  const statusLabel: Record<LabIdea['status'], string> = { pending: tx('menunggu', 'waiting'), approved: tx('tampil', 'shown'), rejected: tx('ditolak', 'rejected') }
  const ideas = [...(data?.ideas ?? [])].sort((a, b) => Number(b.status === 'pending') - Number(a.status === 'pending'))

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-slate-900" data-route-heading tabIndex={-1}>{tx('Laboratorium', 'Laboratory')}</h1>
        <p className="mt-1 text-sm text-slate-600">{tx('Isi halaman /laboratory. Ide dari pengunjung baru tampil setelah disetujui.', 'The content of /laboratory. Visitors’ ideas appear only once approved.')} <a className="underline" href="/laboratory" rel="noopener noreferrer" target="_blank">{tx('Lihat halaman', 'See the page')}</a></p>
      </header>
      {message && <p className={`rounded-lg border px-4 py-3 text-sm ${message.bad ? 'border-rose-200 bg-rose-50 text-rose-800' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`} role={message.bad ? 'alert' : 'status'}>{message.text}</p>}

      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="font-bold text-slate-900">{tx('Ide pengunjung', 'Visitors’ ideas')} ({ideas.filter((idea) => idea.status === 'pending').length} {tx('menunggu', 'waiting')})</h2>
        <ul className="max-h-96 divide-y divide-slate-100 overflow-y-auto">
          {ideas.map((idea) => (
            <li className="flex flex-wrap items-start justify-between gap-3 py-2" key={idea.id}>
              <span className="min-w-0 flex-1 break-words text-sm text-slate-800">{idea.text}<span className="block text-xs text-slate-500">{statusLabel[idea.status]} · ▲ {idea.votes} · {date(idea.createdAt)}</span></span>
              <span className="flex gap-3">
                {idea.status !== 'approved' && <button className={link} disabled={busy} onClick={() => setIdea(idea.id, 'approved')} type="button">{tx('Setujui', 'Approve')}</button>}
                {idea.status !== 'rejected' && <button className={`${link} !text-rose-700`} disabled={busy} onClick={() => setIdea(idea.id, 'rejected')} type="button">{tx('Tolak', 'Reject')}</button>}
              </span>
            </li>
          ))}
          {data && ideas.length === 0 && <li className="py-2 text-sm text-slate-500">{tx('Belum ada ide.', 'No ideas yet.')}</li>}
        </ul>
      </section>

      <form className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2" onSubmit={save}>
        <h2 className="font-bold text-slate-900 sm:col-span-2">{editing ? tx('Ubah proyek', 'Edit project') : tx('Tambah proyek riset', 'Add a research project')}</h2>
        {(['titleId', 'titleEn'] as const).map((key) => (
          <label className="block text-xs font-semibold text-slate-700" key={key}>
            {key === 'titleId' ? tx('Judul (Indonesia)', 'Title (Indonesian)') : tx('Judul (English)', 'Title (English)')}
            <input className={field} maxLength={160} onChange={(e) => setForm({ ...form, [key]: e.target.value })} required={key === 'titleId'} value={form[key]} />
          </label>
        ))}
        {(['summaryId', 'summaryEn'] as const).map((key) => (
          <label className="block text-xs font-semibold text-slate-700" key={key}>
            {key === 'summaryId' ? tx('Ringkasan (Indonesia)', 'Summary (Indonesian)') : tx('Ringkasan (English)', 'Summary (English)')}
            <textarea className={field} maxLength={1200} onChange={(e) => setForm({ ...form, [key]: e.target.value })} rows={4} value={form[key]} />
          </label>
        ))}
        <label className="block text-xs font-semibold text-slate-700">{tx('Urutan', 'Order')}<input className={field} min={0} onChange={(e) => setForm({ ...form, sortOrder: e.target.value })} type="number" value={form.sortOrder} /></label>
        <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-slate-700"><input checked={form.visible} className="size-4" onChange={(e) => setForm({ ...form, visible: e.target.checked })} type="checkbox" />{tx('Tampilkan di situs', 'Show on the site')}</label>
        <div className="flex gap-3 sm:col-span-2">
          <button className="cursor-pointer rounded-lg bg-navy-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60" disabled={busy} type="submit">{editing ? tx('Simpan perubahan', 'Save changes') : tx('Tambah', 'Add')}</button>
          {editing && <button className={link} onClick={() => { setEditing(null); setForm(empty) }} type="button">{tx('Batal', 'Cancel')}</button>}
        </div>
        <ul className="divide-y divide-slate-100 sm:col-span-2">
          {data?.projects.map((project) => (
            <li className="flex flex-wrap items-center justify-between gap-3 py-2" key={project.id}>
              <span className="min-w-0 flex-1 break-words text-sm font-semibold text-slate-900">{project.titleId}{project.visible ? '' : ` · ${tx('disembunyikan', 'hidden')}`}</span>
              <span className="flex gap-3">
                <button className={link} onClick={() => { setEditing(project.id); setForm({ titleId: project.titleId, titleEn: project.titleEn, summaryId: project.summaryId, summaryEn: project.summaryEn, visible: project.visible, sortOrder: String(project.sortOrder) }) }} type="button">{tx('Ubah', 'Edit')}</button>
                <button className={`${link} !text-rose-700`} disabled={busy} onClick={() => { if (window.confirm(tx(`Hapus proyek "${project.titleId}"?`, `Remove the project "${project.titleId}"?`))) void run(() => call(`/projects/${project.id}`, { method: 'DELETE' }), tx('Dihapus.', 'Removed.')) }} type="button">{tx('Hapus', 'Remove')}</button>
              </span>
            </li>
          ))}
        </ul>
      </form>

      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="font-bold text-slate-900">{tx('Pesan dukungan dan kolaborasi', 'Support and collaboration messages')}</h2>
        <ul className="divide-y divide-slate-100">
          {data?.messages.map((item) => (
            <li className="py-3 text-sm" key={item.id}>
              <p className="font-semibold text-slate-900">{item.kind === 'support' ? tx('Dukungan', 'Support') : tx('Kolaborasi', 'Collaboration')} · {item.name} · <a className="underline" href={`mailto:${item.email}`}>{item.email}</a></p>
              <p className="text-xs text-slate-500">{date(item.createdAt)}{item.projectTitle ? ` · ${item.projectTitle}` : ''}</p>
              <p className="mt-1 whitespace-pre-line break-words text-slate-700">{item.message}</p>
              <button className={`${link} !text-rose-700`} disabled={busy} onClick={() => { if (window.confirm(tx('Hapus pesan ini?', 'Delete this message?'))) void run(() => call(`/messages/${item.id}`, { method: 'DELETE' }), tx('Dihapus.', 'Removed.')) }} type="button">{tx('Hapus', 'Delete')}</button>
            </li>
          ))}
          {data && data.messages.length === 0 && <li className="py-2 text-sm text-slate-500">{tx('Belum ada pesan.', 'No messages yet.')}</li>}
        </ul>
      </section>
    </div>
  )
}
