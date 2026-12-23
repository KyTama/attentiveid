import { useCallback, useEffect, useState, type ChangeEvent } from 'react'
import { MEASURES, MEASURE_LINK_DAYS, type MeasureFileInfo, type MeasureRequestDto } from '@attentiveid/shared'
import { useAuth } from '@/features/auth/auth-context'
import { useTx } from '@/features/i18n/use-tx'

const link = 'cursor-pointer text-sm font-semibold text-slate-700 underline disabled:opacity-60'
const measure = MEASURES[0]

/** Portal > Scale requests: upload the PDF, then approve or reject who asks for it. */
export function MeasuresCmsPage() {
  const { getAuthHeaders } = useAuth()
  const { tx, isEn } = useTx()
  const [data, setData] = useState<{ file: MeasureFileInfo | null; requests: MeasureRequestDto[] } | null>(null)
  const [message, setMessage] = useState<{ bad: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  const call = useCallback(async (path: string, init: RequestInit = {}) => {
    const json = typeof init.body === 'string'
    const response = await fetch(`/api/admin/measures${path}`, { ...init, headers: { ...getAuthHeaders(), ...(json ? { 'Content-Type': 'application/json' } : {}) } })
    const result = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(result?.message || `(${response.status})`)
    return result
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
    } catch (error) {
      setMessage({ bad: true, text: error instanceof Error ? error.message : tx('Gagal.', 'Failed.') })
    } finally {
      await load()
      setBusy(false)
    }
  }

  const upload = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    const form = new FormData()
    form.append('file', file)
    void run(() => call(`/${measure.slug}/document`, { method: 'POST', body: form }), tx('Berkas tersimpan.', 'File saved.'))
  }

  const removeFile = () => {
    if (!window.confirm(tx('Hapus berkas PDF? Halaman permintaan akan tertutup dan tautan yang belum dipakai tidak bisa diunduh.', 'Remove the PDF? The request page closes and unused links cannot download.'))) return
    void run(() => call(`/${measure.slug}/document`, { method: 'DELETE' }), tx('Berkas dihapus. Halaman permintaan tertutup.', 'File removed. The request page is closed.'))
  }

  const decide = (request: MeasureRequestDto, action: 'approve' | 'reject') => {
    const question =
      action === 'reject'
        ? tx(`Tolak permintaan ${request.name}? E-mail penolakan akan dikirim.`, `Reject ${request.name}'s request? A rejection e-mail is sent.`)
        : tx(`Kirim tautan unduh ke ${request.email}?`, `Send a download link to ${request.email}?`)
    if (!window.confirm(question)) return
    void run(() => call(`/requests/${request.id}`, { method: 'PUT', body: JSON.stringify({ action }) }), tx('Jawaban dikirim lewat e-mail.', 'Answer sent by e-mail.'))
  }

  const remove = (request: MeasureRequestDto) => {
    if (!window.confirm(tx(`Hapus permintaan dan data ${request.name}?`, `Delete ${request.name}'s request and data?`))) return
    void run(() => call(`/requests/${request.id}`, { method: 'DELETE' }), tx('Dihapus.', 'Deleted.'))
  }

  const date = (iso: string) => new Date(iso).toLocaleString(isEn ? 'en-GB' : 'id-ID', { dateStyle: 'medium', timeStyle: 'short' })
  const status = (request: MeasureRequestDto) => {
    if (request.status === 'pending') return tx('menunggu', 'waiting')
    if (request.status === 'rejected') return tx('ditolak', 'rejected')
    if (request.downloadedAt) return tx(`sudah diunduh ${date(request.downloadedAt)}`, `downloaded ${date(request.downloadedAt)}`)
    if (request.linkExpiresAt && new Date(request.linkExpiresAt) < new Date()) return tx('tautan kedaluwarsa', 'link expired')
    return tx('disetujui, belum diunduh', 'approved, not downloaded yet')
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-slate-900" data-route-heading tabIndex={-1}>{tx('Permintaan Alat Ukur', 'Scale requests')}</h1>
        <p className="mt-1 text-sm text-slate-600">{tx(`Yang disetujui menerima tautan lewat e-mail: satu kali unduh, berlaku ${MEASURE_LINK_DAYS} hari, berkas diberi tanda air.`, `Approved people get a link by e-mail: one download, valid ${MEASURE_LINK_DAYS} days, the file is watermarked.`)} <a className="underline" href={`/alat-ukur/${measure.slug}`} rel="noopener noreferrer" target="_blank">{tx('Lihat halaman', 'See the page')}</a></p>
      </header>
      {message && <p className={`rounded-lg border px-4 py-3 text-sm ${message.bad ? 'border-rose-200 bg-rose-50 text-rose-800' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`} role={message.bad ? 'alert' : 'status'}>{message.text}</p>}

      <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="font-bold text-slate-900">{isEn ? measure.titleEn : measure.titleId}</h2>
        <p className="text-sm text-slate-700">{data?.file ? tx(`Berkas: ${data.file.fileName} (${Math.ceil(data.file.byteSize / 1024)} KB), diunggah ${date(data.file.updatedAt)}.`, `File: ${data.file.fileName} (${Math.ceil(data.file.byteSize / 1024)} KB), uploaded ${date(data.file.updatedAt)}.`) : tx('Belum ada berkas. Halaman permintaan masih tertutup.', 'No file yet. The request page is still closed.')}</p>
        <p className="text-xs text-slate-500">{tx('Unggah hanya bila hak membagikan alat ukur ini sudah dipastikan. PDF, maksimal 10 MB.', 'Upload only once the right to share this scale is confirmed. PDF, 10 MB at most.')}</p>
        <label className="block text-xs font-semibold text-slate-700">
          {data?.file ? tx('Ganti berkas PDF', 'Replace the PDF') : tx('Unggah berkas PDF', 'Upload the PDF')}
          <input accept="application/pdf" className="mt-1 block text-sm" disabled={busy} onChange={upload} type="file" />
        </label>
        {data?.file && <button className={`${link} !text-rose-700`} disabled={busy} onClick={removeFile} type="button">{tx('Hapus berkas dan tutup halaman', 'Remove file and close the page')}</button>}
      </section>

      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="font-bold text-slate-900">{tx('Permintaan', 'Requests')} ({data?.requests.filter((item) => item.status === 'pending').length ?? 0} {tx('menunggu', 'waiting')})</h2>
        <ul className="divide-y divide-slate-100">
          {data?.requests.map((request) => (
            <li className="flex flex-wrap items-start justify-between gap-3 py-3" key={request.id}>
              <div className="min-w-0 flex-1 break-words text-sm text-slate-800">
                <p className="font-semibold">{request.name} <span className="font-normal text-slate-500">{request.email}</span></p>
                <p>{request.institution}</p>
                <p className="whitespace-pre-line text-slate-600">{request.purpose}</p>
                <p className="text-xs text-slate-500">{request.code} · {date(request.createdAt)} · {status(request)}{request.decidedBy ? ` · ${request.decidedBy}` : ''}</p>
              </div>
              <div className="flex gap-3">
                {request.status !== 'rejected' && <button className={link} disabled={busy} onClick={() => decide(request, 'approve')} type="button">{request.status === 'pending' ? tx('Setujui', 'Approve') : tx('Kirim tautan baru', 'Send a new link')}</button>}
                {request.status !== 'rejected' && <button className={`${link} !text-rose-700`} disabled={busy} onClick={() => decide(request, 'reject')} type="button">{tx('Tolak', 'Reject')}</button>}
                <button className={`${link} !text-rose-700`} disabled={busy} onClick={() => remove(request)} type="button">{tx('Hapus', 'Delete')}</button>
              </div>
            </li>
          ))}
          {data && data.requests.length === 0 && <li className="py-2 text-sm text-slate-500">{tx('Belum ada permintaan.', 'No requests yet.')}</li>}
        </ul>
      </section>
    </div>
  )
}
