import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { ArrowUp } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { LAB_IDEA_MAX, LAB_IDEA_MIN, MEASURES, type LabMessageKind, type LabProject } from '@attentiveid/shared'
import { SiteFooter } from '@/components/landing/SiteFooter'
import { SiteHeader } from '@/components/landing/SiteHeader'

interface Idea { id: string; text: string; votes: number; voted: boolean }

const input = 'w-full rounded-lg border border-secondary/20 bg-white px-3 py-2 text-sm text-secondary outline-none focus:ring-2 focus:ring-primary'

const post = async (path: string, body?: unknown) => {
  const response = await fetch(path, { method: 'POST', ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}) })
  const json = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(json?.message || `(${response.status})`)
  return json
}

/** /laboratory: what the science team is preparing, an anonymous idea board, and ways to join in. */
export function LaboratoryPage() {
  const { i18n } = useTranslation()
  const locale = (i18n.language || 'id').startsWith('en') ? 'en' : 'id'
  const t = (id: string, en: string) => (locale === 'id' ? id : en)
  const [data, setData] = useState<{ projects: LabProject[]; ideas: Idea[] } | null>(null)
  const [failed, setFailed] = useState(false)
  const [idea, setIdea] = useState('')
  const [ideaNote, setIdeaNote] = useState<{ bad: boolean; text: string } | null>(null)
  const [contact, setContact] = useState<{ kind: LabMessageKind; projectId: string } | null>(null)
  const [form, setForm] = useState({ name: '', email: '', message: '', website: '' })
  const [contactNote, setContactNote] = useState<{ bad: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  const [measureOpen, setMeasureOpen] = useState(false)
  const measure = MEASURES[0]

  useEffect(() => {
    // The card appears only once staff have uploaded the file.
    fetch(`/api/content/measures/${measure.slug}`)
      .then((response) => (response.ok ? response.json() : null))
      .then((json) => setMeasureOpen(json?.available === true))
      .catch(() => undefined)
  }, [measure.slug])

  const load = useCallback(() => fetch('/api/content/laboratory')
    .then((response) => (response.ok ? response.json() : Promise.reject(new Error())))
    .then((json) => setData({ projects: json.projects ?? [], ideas: json.ideas ?? [] }))
    .catch(() => setFailed(true)), [])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    const previous = document.title
    document.title = `${t('Laboratorium', 'Laboratory')} — Attentive.id`
    return () => {
      document.title = previous
    }
  })

  const vote = async (id: string) => {
    try {
      const result = await post(`/api/public/laboratory/ideas/${id}/vote`)
      setData((current) => current && { ...current, ideas: current.ideas.map((item) => (item.id === id ? { ...item, votes: result.votes, voted: result.voted } : item)) })
    } catch (error) {
      setIdeaNote({ bad: true, text: error instanceof Error ? error.message : t('Gagal.', 'Failed.') })
    }
  }

  const sendIdea = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const website = (event.currentTarget.elements.namedItem('website') as HTMLInputElement | null)?.value ?? ''
    setBusy(true)
    try {
      await post('/api/public/laboratory/ideas', { text: idea, website })
      setIdea('')
      setIdeaNote({ bad: false, text: t('Terima kasih. Idemu tampil setelah diperiksa admin.', 'Thank you. Your idea appears after an admin checks it.') })
    } catch (error) {
      setIdeaNote({ bad: true, text: error instanceof Error ? error.message : t('Gagal.', 'Failed.') })
    } finally {
      setBusy(false)
    }
  }

  const sendMessage = async (event: FormEvent) => {
    event.preventDefault()
    if (!contact) return
    setBusy(true)
    try {
      await post('/api/public/laboratory/messages', { ...form, ...contact })
      setForm({ name: '', email: '', message: '', website: '' })
      setContactNote({ bad: false, text: t('Terkirim. Admin akan menghubungimu lewat e-mail.', 'Sent. An admin will contact you by e-mail.') })
    } catch (error) {
      setContactNote({ bad: true, text: error instanceof Error ? error.message : t('Gagal.', 'Failed.') })
    } finally {
      setBusy(false)
    }
  }

  const open = (kind: LabMessageKind, projectId: string) => {
    setContact({ kind, projectId })
    setContactNote(null)
  }
  const note = (value: { bad: boolean; text: string } | null) => value && <p className={`text-sm ${value.bad ? 'text-rose-700' : 'text-emerald-700'}`} role={value.bad ? 'alert' : 'status'}>{value.text}</p>

  return (
    <div className="min-h-screen bg-[#fbf8f2] text-secondary">
      <SiteHeader />
      <main className="mx-auto max-w-5xl space-y-12 px-5 py-10 [overflow-wrap:anywhere]">
        <header className="text-center">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#946a22]">{t('Riset kami', 'Our science')}</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight outline-none sm:text-4xl" data-route-heading tabIndex={-1}>{t('Laboratorium', 'Laboratory')}</h1>
          <p className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-secondary/80">{t('Riset yang sedang disiapkan tim sains Attentive. Kamu bisa ikut mendukung, berkolaborasi, atau mengusulkan ide.', 'Research the Attentive science team is preparing. You can support it, collaborate, or suggest ideas.')}</p>
        </header>

        {failed && <p className="text-center text-sm text-rose-700" role="alert">{t('Halaman belum bisa dimuat. Coba lagi nanti.', 'This page could not be loaded. Try again later.')}</p>}
        {!data && !failed && <p className="text-center text-sm text-secondary/60">{t('Memuat...', 'Loading...')}</p>}

        {measureOpen && (
          <section aria-labelledby="lab-measures">
            <h2 className="text-xl font-bold" id="lab-measures">{t('Alat ukur', 'Research scales')}</h2>
            <div className="mt-4 rounded-2xl border border-secondary/10 bg-white p-5">
              <h3 className="font-bold">{locale === 'id' ? measure.titleId : measure.titleEn}</h3>
              <p className="mt-2 text-sm leading-6 text-secondary/80">{measure.citation}</p>
              <Link className="mt-4 inline-block rounded-full bg-primary px-4 py-2 text-sm font-semibold" to={`/alat-ukur/${measure.slug}`}>{t('Minta akses', 'Ask for access')}</Link>
            </div>
          </section>
        )}

        {data && (
          <>
            <section aria-labelledby="lab-projects">
              <h2 className="text-xl font-bold" id="lab-projects">{t('Proyek riset', 'Research projects')}</h2>
              {data.projects.length === 0 && <p className="mt-3 rounded-2xl border border-dashed border-secondary/20 p-6 text-center text-sm text-secondary/70">{t('Segera diumumkan. Sementara itu, kirim idemu di bawah.', 'To be announced. Meanwhile, send your idea below.')}</p>}
              <ul className="mt-4 grid items-start gap-4 sm:grid-cols-2">
                {data.projects.map((project) => (
                  <li className="rounded-2xl border border-secondary/10 bg-white p-5" key={project.id}>
                    <h3 className="font-bold">{locale === 'id' ? project.titleId : project.titleEn}</h3>
                    <p className="mt-2 whitespace-pre-line text-sm leading-6 text-secondary/80">{locale === 'id' ? project.summaryId : project.summaryEn}</p>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <button className="cursor-pointer rounded-full bg-primary px-4 py-2 text-sm font-semibold" onClick={() => open('support', project.id)} type="button">{t('Dukung', 'Support')}</button>
                      <button className="cursor-pointer rounded-full border border-secondary/30 px-4 py-2 text-sm font-semibold" onClick={() => open('collaborate', project.id)} type="button">{t('Kolaborasi', 'Collaborate')}</button>
                    </div>
                  </li>
                ))}
              </ul>
              <p className="mt-4 text-sm text-secondary/80">
                {t('Mau berkolaborasi atau mendukung di luar proyek di atas?', 'Want to collaborate or support something else?')}{' '}
                <button className="cursor-pointer font-semibold underline underline-offset-4" onClick={() => open('collaborate', '')} type="button">{t('Hubungi admin', 'Contact admin')}</button>
              </p>
              {contact && (
                <form className="mt-4 grid gap-3 rounded-2xl border border-secondary/10 bg-white p-5 sm:grid-cols-2" onSubmit={sendMessage}>
                  <p className="text-sm font-semibold sm:col-span-2">
                    {contact.kind === 'support' ? t('Dukungan untuk riset', 'Support for research') : t('Kolaborasi dengan Attentive', 'Collaborate with Attentive')}
                    {contact.kind === 'support' && <span className="block font-normal text-secondary/70">{t('Situs ini tidak menerima pembayaran. Admin akan menjelaskan caranya.', 'This site takes no payments. An admin will explain how.')}</span>}
                  </p>
                  <input aria-label={t('Nama kamu', 'Your name')} className={input} maxLength={120} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder={t('Nama kamu', 'Your name')} required value={form.name} />
                  <input aria-label={t('E-mail kamu', 'Your e-mail')} className={input} maxLength={200} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder={t('E-mail kamu', 'Your e-mail')} required type="email" value={form.email} />
                  <textarea aria-label={t('Pesan', 'Message')} className={`${input} sm:col-span-2`} maxLength={3000} minLength={10} onChange={(e) => setForm({ ...form, message: e.target.value })} placeholder={t('Ceritakan singkat', 'Tell us briefly')} required rows={4} value={form.message} />
                  <input aria-hidden="true" autoComplete="off" className="hidden" onChange={(e) => setForm({ ...form, website: e.target.value })} tabIndex={-1} value={form.website} />
                  <div className="sm:col-span-2">{note(contactNote)}</div>
                  <div className="flex flex-wrap gap-3 sm:col-span-2">
                    <button className="cursor-pointer rounded-full bg-secondary px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60" disabled={busy} type="submit">{t('Kirim ke admin', 'Send to admin')}</button>
                    <button className="cursor-pointer text-sm font-semibold underline underline-offset-4" onClick={() => setContact(null)} type="button">{t('Tutup', 'Close')}</button>
                  </div>
                </form>
              )}
            </section>

            <section aria-labelledby="lab-ideas">
              <h2 className="text-xl font-bold" id="lab-ideas">{t('Papan ide (anonim)', 'Idea board (anonymous)')}</h2>
              <p className="mt-1 text-sm text-secondary/70">{t('Riset apa yang perlu kami kembangkan? Jangan tulis nama atau data pribadi siapa pun.', 'What should we research? Do not write anyone’s name or personal details.')}</p>
              <form className="mt-3 space-y-2" onSubmit={sendIdea}>
                <textarea aria-label={t('Idemu', 'Your idea')} className={input} maxLength={LAB_IDEA_MAX} minLength={LAB_IDEA_MIN} onChange={(e) => setIdea(e.target.value)} placeholder={t('Tulis idemu…', 'Write your idea…')} required rows={2} value={idea} />
                <input aria-hidden="true" autoComplete="off" className="hidden" name="website" tabIndex={-1} />
                <div className="flex flex-wrap items-center gap-3">
                  <button className="cursor-pointer rounded-full bg-secondary px-5 py-2 text-sm font-semibold text-white disabled:opacity-60" disabled={busy} type="submit">{t('Kirim ide', 'Send idea')}</button>
                  {note(ideaNote)}
                </div>
              </form>
              <ul className="mt-5 space-y-2">
                {data.ideas.map((item) => (
                  <li className="flex items-start gap-3 rounded-2xl border border-secondary/10 bg-white p-4" key={item.id}>
                    <button aria-label={t(`Dukung ide ini, ${item.votes} suara`, `Upvote this idea, ${item.votes} votes`)} aria-pressed={item.voted} className={`flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-primary px-3 py-1 text-sm font-semibold ${item.voted ? 'bg-primary' : 'bg-white'}`} onClick={() => void vote(item.id)} type="button">
                      <ArrowUp aria-hidden="true" className="size-4" />{item.votes}
                    </button>
                    <p className="min-w-0 text-sm leading-6">{item.text}</p>
                  </li>
                ))}
              </ul>
            </section>
          </>
        )}
      </main>
      <SiteFooter />
    </div>
  )
}
