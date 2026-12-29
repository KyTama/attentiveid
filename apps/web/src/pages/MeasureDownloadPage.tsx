import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { MeasureLinkState } from '@attentiveid/shared'
import { SiteFooter } from '@/components/landing/SiteFooter'
import { SiteHeader } from '@/components/landing/SiteHeader'

const post = (path: string, token: string) =>
  fetch(`/api/public/measures/download${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }) })

/** /alat-ukur/unduh#<token>: opening the page changes nothing; only the button uses up the link (mail scanners open links). */
export function MeasureDownloadPage() {
  const { i18n } = useTranslation()
  const locale = (i18n.language || 'id').startsWith('en') ? 'en' : 'id'
  const t = (id: string, en: string) => (locale === 'id' ? id : en)
  const [token] = useState(() => window.location.hash.slice(1))
  const [state, setState] = useState<MeasureLinkState | 'loading' | 'done' | 'error'>('loading')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    // The token leaves the address bar, so it is not copied around or recorded with the page address.
    window.history.replaceState(window.history.state, '', window.location.pathname)
    post('/check', token)
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error())))
      .then((json) => setState(json.link))
      .catch(() => setState('error'))
  }, [token])

  const download = async () => {
    setBusy(true)
    try {
      const response = await post('', token)
      if (response.status === 410) return setState('used')
      if (!response.ok) throw new Error()
      const name = /filename="([^"]+)"/.exec(response.headers.get('content-disposition') ?? '')?.[1] ?? 'alat-ukur.pdf'
      const url = URL.createObjectURL(await response.blob())
      const link = document.createElement('a')
      link.href = url
      link.download = name
      document.body.appendChild(link)
      link.click()
      link.remove()
      // Revoked a little later: some browsers start the save after the click returns.
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
      setState('done')
    } catch {
      setState('error')
    } finally {
      setBusy(false)
    }
  }

  const messages: Partial<Record<typeof state, string>> = {
    loading: t('Memeriksa tautan...', 'Checking the link...'),
    used: t('Tautan ini sudah dipakai. Untuk mengunduh lagi, kirim permintaan baru.', 'This link has been used. To download again, send a new request.'),
    expired: t('Tautan ini sudah kedaluwarsa. Kirim permintaan baru.', 'This link has expired. Send a new request.'),
    invalid: t('Tautan ini tidak berlaku. Buka lagi tautan dari e-mail Anda.', 'This link is not valid. Open the link from your e-mail again.'),
    done: t('Berkas sudah diunduh. Cek folder unduhan Anda.', 'The file has been downloaded. Check your downloads folder.'),
    error: t('Gagal. Buka lagi tautan dari e-mail Anda, atau hubungi contact@attentiveid.com.', 'Something went wrong. Open the link from your e-mail again, or write to contact@attentiveid.com.'),
  }

  return (
    <div className="min-h-screen bg-[#fbf8f2] text-secondary">
      <SiteHeader />
      <main className="mx-auto max-w-xl space-y-5 px-5 py-16 text-center">
        <h1 className="text-2xl font-bold outline-none" data-route-heading tabIndex={-1}>{t('Unduh alat ukur', 'Download the scale')}</h1>
        {state === 'ready' ? (
          <>
            <p className="text-sm leading-6">{t('Berkas hanya bisa diunduh satu kali. Pastikan Anda berada di perangkat tempat berkas ingin disimpan.', 'The file can be downloaded only once. Make sure you are on the device where you want to keep it.')}</p>
            <button className="cursor-pointer rounded-full bg-primary px-6 py-3 text-sm font-semibold disabled:opacity-60" disabled={busy} onClick={download} type="button">{busy ? t('Menyiapkan...', 'Preparing...') : t('Unduh sekarang', 'Download now')}</button>
          </>
        ) : (
          <p className="text-sm leading-6" role="status">{messages[state]}</p>
        )}
        <p className="text-sm"><Link className="font-semibold underline underline-offset-4" to="/laboratory">{t('Ke Laboratorium', 'To the Laboratory')}</Link></p>
      </main>
      <SiteFooter />
    </div>
  )
}
