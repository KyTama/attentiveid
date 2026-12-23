import { useEffect, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { MEASURE_LINK_DAYS, findMeasure, validateMeasureRequest } from '@attentiveid/shared'
import { SiteFooter } from '@/components/landing/SiteFooter'
import { SiteHeader } from '@/components/landing/SiteHeader'

const input = 'mt-1 w-full rounded-lg border border-secondary/20 bg-white px-3 py-2 text-sm font-normal text-secondary outline-none focus:ring-2 focus:ring-primary'
const empty = { name: '', email: '', institution: '', purpose: '', agreed: false, website: '' }

/** /alat-ukur/:slug: ask for a research scale. Staff approve, then a one-time download link arrives by e-mail. */
export function MeasureRequestPage() {
  const { slug = '' } = useParams()
  const measure = findMeasure(slug)
  const { i18n } = useTranslation()
  const locale = (i18n.language || 'id').startsWith('en') ? 'en' : 'id'
  const t = (id: string, en: string) => (locale === 'id' ? id : en)
  const [available, setAvailable] = useState<boolean | null>(null)
  const [form, setForm] = useState(empty)
  const [note, setNote] = useState('')
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!measure) return
    fetch(`/api/content/measures/${measure.slug}`)
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error())))
      .then((json) => setAvailable(Boolean(json.available)))
      .catch(() => setAvailable(false))
  }, [measure])

  const title = measure ? (locale === 'id' ? measure.titleId : measure.titleEn) : t('Alat ukur tidak ditemukan', 'Scale not found')

  useEffect(() => {
    const previous = document.title
    document.title = `${title} — Attentive.id`
    return () => {
      document.title = previous
    }
  }, [title])

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!measure) return
    const body = { ...form, lang: locale }
    const parsed = validateMeasureRequest(body)
    if (!parsed.ok) {
      setNote(
        parsed.errors.purpose
          ? t('Jelaskan tujuan penelitian minimal 20 huruf, dan lengkapi isian lain.', 'Describe your research purpose in at least 20 characters, and fill in the rest.')
          : t('Lengkapi semua isian dan centang persetujuan.', 'Fill in every field and tick the agreement.'),
      )
      return
    }
    setBusy(true)
    setNote('')
    try {
      const response = await fetch(`/api/public/measures/${measure.slug}/requests`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!response.ok) {
        const json = await response.json().catch(() => ({}))
        throw new Error(json?.message || `(${response.status})`)
      }
      setSent(true)
    } catch (error) {
      setNote(error instanceof Error ? error.message : t('Gagal mengirim.', 'Could not send.'))
    } finally {
      setBusy(false)
    }
  }

  const textField = (key: 'name' | 'email' | 'institution', label: string, maxLength: number, type = 'text') => (
    <label className="block text-sm font-semibold">
      {label}
      <input className={input} maxLength={maxLength} onChange={(e) => setForm({ ...form, [key]: e.target.value })} required type={type} value={form[key]} />
    </label>
  )

  return (
    <div className="min-h-screen bg-[#fbf8f2] text-secondary">
      <SiteHeader />
      <main className="mx-auto max-w-2xl space-y-6 px-5 py-10 [overflow-wrap:anywhere]">
        <header>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#946a22]">{t('Alat ukur penelitian', 'Research scale')}</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight outline-none" data-route-heading tabIndex={-1}>{title}</h1>
          {measure && <p className="mt-3 text-sm leading-6 text-secondary/80">{measure.citation}</p>}
          <p className="mt-3 text-sm"><Link className="font-semibold underline underline-offset-4" to="/laboratory">{t('Kembali ke Laboratorium', 'Back to the Laboratory')}</Link></p>
        </header>

        {measure && available === null && <p className="text-sm text-secondary/60">{t('Memuat...', 'Loading...')}</p>}
        {measure && available === false && <p className="rounded-2xl border border-dashed border-secondary/20 p-6 text-center text-sm">{t('Alat ukur ini belum tersedia untuk diminta.', 'This scale cannot be requested yet.')}</p>}

        {sent ? (
          <p className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-sm leading-6 text-emerald-900" role="status">
            {t(`Permintaan terkirim. Tim kami akan memeriksanya. Bila disetujui, tautan unduh dikirim ke e-mail Anda: berlaku ${MEASURE_LINK_DAYS} hari, untuk satu kali unduh.`, `Request sent. Our team will check it. If approved, a download link is e-mailed to you: valid for ${MEASURE_LINK_DAYS} days, for one download.`)}
          </p>
        ) : (
          measure && available && (
            <form className="grid gap-4 rounded-2xl border border-secondary/10 bg-white p-5" noValidate onSubmit={submit}>
              <p className="text-sm leading-6 text-secondary/80">{t('Minta akses di sini. Tim Attentive memeriksa setiap permintaan sebelum mengirim tautan unduh.', 'Ask for access here. The Attentive team checks every request before sending a download link.')}</p>
              {textField('name', t('Nama lengkap', 'Full name'), 100)}
              {textField('email', 'E-mail', 150, 'email')}
              {textField('institution', t('Institusi / kampus', 'Institution'), 150)}
              <label className="block text-sm font-semibold">
                {t('Tujuan penelitian', 'Research purpose')}
                <textarea className={input} maxLength={1000} onChange={(e) => setForm({ ...form, purpose: e.target.value })} required rows={4} value={form.purpose} />
              </label>
              <label className="flex items-start gap-3 text-sm leading-6">
                <input checked={form.agreed} className="mt-1 size-4" onChange={(e) => setForm({ ...form, agreed: e.target.checked })} type="checkbox" />
                <span>{t('Saya memakai alat ukur ini untuk riset, mencantumkan sumbernya, tidak menyebarluaskan berkasnya, dan setuju Attentive menyimpan data di atas untuk mengurus permintaan ini. Berkas akan diberi tanda nama dan e-mail saya.', 'I will use this scale for research, cite it, not pass the file on, and agree that Attentive keeps the data above to handle this request. The file will carry my name and e-mail.')}</span>
              </label>
              <input aria-hidden="true" autoComplete="off" className="hidden" onChange={(e) => setForm({ ...form, website: e.target.value })} tabIndex={-1} value={form.website} />
              {note && <p className="text-sm text-rose-700" role="alert">{note}</p>}
              <button className="cursor-pointer rounded-full bg-primary px-5 py-2.5 text-sm font-semibold disabled:opacity-60" disabled={busy} type="submit">{busy ? t('Mengirim...', 'Sending...') : t('Kirim permintaan', 'Send request')}</button>
            </form>
          )
        )}
      </main>
      <SiteFooter />
    </div>
  )
}
