import { useEffect, useState, type FormEvent } from 'react'
import { AD_URL_PARAMETERS, type AdSecret, type AdTrackerSettings } from '@attentiveid/shared'
import { useTx } from '@/features/i18n/use-tx'
import { ask, card, field, label, quiet, strong } from './parts'

interface Loaded {
  settings: AdTrackerSettings
  secrets: Record<AdSecret, boolean>
  keySet: boolean
  keyMadeAt: string | null
}

const BASE = '/api/admin/ad-tracker/settings'
type TextKey = 'careerMapUrl' | 'scriptUrl' | 'adAccountId' | 'businessId' | 'apiVersion' | 'reportRecipients' | 'pixelId' | 'testEventCode' | 'googleTagId' | 'googleConversionLabel' | 'googleWhatsappLabel' | 'bookingNotifyEmail'

/** Where each value comes from, in the order to fill them. */
function Guide() {
  const { tx } = useTx()
  const steps: Array<[string, string]> = [
    [
      tx('Kunci pelacakan', 'Tracking key'),
      tx('Di kotak Career Map, tekan "Buat kunci" dan salin kuncinya saat itu juga (hanya tampil sekali). Berikan kepada pengelola Google Script Career Map lewat jalur pribadi, bukan grup ramai. Mereka menaruhnya di Project Settings > Script properties dengan nama ATTENTIVE_TRACKING_KEY.', 'In the Career Map box, press "Create key" and copy it right away (it is shown once). Give it to whoever manages the Career Map Google Script through a private channel. They put it in Project Settings > Script properties under the name ATTENTIVE_TRACKING_KEY.'),
    ],
    [
      tx('Alamat halaman tes', 'Test page address'),
      tx('Sudah terisi https://careermap.attentiveid.com/. Alamat Google Script hanya catatan: tempel alamat web app (berakhir /exec) kalau mau menyimpannya di sini.', 'Already filled with https://careermap.attentiveid.com/. The Google Script address is only a note: paste the web app address (ending in /exec) if you want it kept here.'),
    ],
    [
      tx('ID akun iklan', 'Ad account ID'),
      tx('Buka Ads Manager. Di alamat browser ada "act=" diikuti deretan angka; angka itu ID akun iklan. Atau di Business Settings > Accounts > Ad accounts. Hanya angka (awalan "act_" dibuang otomatis).', 'Open Ads Manager. The browser address has "act=" followed by digits; those digits are the ad account ID. It is also under Business Settings > Accounts > Ad accounts. Digits only (a leading "act_" is removed for you).'),
    ],
    [
      tx('ID bisnis', 'Business ID'),
      tx('Opsional. Business Settings > Business info. Tidak dipakai untuk menarik angka, hanya catatan.', 'Optional. Business Settings > Business info. It is not needed to fetch numbers, only a note.'),
    ],
    [
      tx('Token akses', 'Access token'),
      tx('Buat sendiri, jangan kirim lewat chat. Business Settings > Users > System users > tambahkan pengguna sistem, beri akses ke akun iklan dengan izin lihat saja, lalu "Generate token", pilih aplikasi Meta Anda, centang hanya ads_read, dan salin. Butuh aplikasi di Meta for Developers; kalau belum ada, buat dulu. Tampilan Meta sering berubah, ikuti bantuan Meta bila beda.', 'Create it yourself and never send it in chat. Business Settings > Users > System users > add a system user, give it view-only access to the ad account, then "Generate token", pick your Meta app, tick only ads_read, and copy. It needs an app in Meta for Developers; make one first if there is none. Meta changes its screens often, so follow the Meta help pages if they differ.'),
    ],
    [
      tx('Versi Graph API dan jadwal', 'Graph API version and schedule'),
      tx('Biarkan v25.0 kecuali Meta menghentikannya (galat "Meta refused" menyebut versi). Jadwal "tiap 6 jam" mengambil angka saat halaman ini dibuka.', 'Leave v25.0 unless Meta retires it (a "Meta refused" error names the version). "Every 6 hours" fetches the numbers when this page is opened.'),
    ],
    [
      tx('Simpan lalu uji', 'Save, then test'),
      tx('Tekan Simpan, lalu "Tes sambungan dan ambil angka". Berhasil bila muncul nama akun dan mata uangnya. Gagal? Periksa tab Kesehatan data.', 'Press Save, then "Test connection and fetch". It worked when the account name and currency appear. If not, look at the Data health tab.'),
    ],
    [
      tx('Aturan keputusan', 'Decision rules'),
      tx('Target biaya per tes selesai: batas Rp untuk satu tes selesai. "Biaya minimum" berapa kali target yang harus terpakai sebelum iklan diberi label Lanjutkan, Pantau, atau Hentikan.', 'Target cost per finished test: the Rp limit for one finished test. "Spend needed" is how many times the target must be spent before an ad is labelled Keep, Watch or Stop.'),
    ],
    [
      tx('Di setiap iklan', 'On every ad'),
      tx('Di Ads Manager, buka iklan > Edit > bagian Destination/Tracking > "URL parameters", tempel teks URL parameters di bawah. Tanpa ini, tes selesai tidak bisa dikaitkan ke iklan.', 'In Ads Manager, open the ad > Edit > Destination/Tracking > "URL parameters" and paste the URL parameters text below. Without it a finished test cannot be tied to an ad.'),
    ],
    [
      tx('Kotak "Disimpan untuk nanti"', 'The "Saved for later" box'),
      tx('Boleh dikosongkan. Isiannya hanya disimpan; belum ada e-mail, Pixel, atau Conversions API yang dikirim.', 'May stay empty. Entries are only saved; no e-mail, Pixel or Conversions API is sent yet.'),
    ],
  ]
  return (
    <details className={card} open>
      <summary className="cursor-pointer text-sm font-bold text-slate-900">{tx('Panduan mengisi halaman ini', 'How to fill this page')}</summary>
      <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-slate-700">
        {steps.map(([name, text]) => (
          <li className="break-words" key={name}><span className="font-semibold text-slate-900">{name}.</span> {text}</li>
        ))}
      </ol>
    </details>
  )
}

/** Every value the tracker needs, typed in here. Owner accounts only (the server enforces it). */
export function Connections({ onChanged }: { onChanged: () => void }) {
  const { tx } = useTx()
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [form, setForm] = useState<Record<string, string>>({})
  const [secrets, setSecrets] = useState<Record<AdSecret, string>>({ metaToken: '', capiToken: '' })
  const [message, setMessage] = useState<{ bad: boolean; text: string } | null>(null)
  const [newKey, setNewKey] = useState('')
  const [replacing, setReplacing] = useState(false)
  const [busy, setBusy] = useState(false)

  const take = (answer: Loaded) => {
    setLoaded(answer)
    setForm(Object.fromEntries(Object.entries(answer.settings).map(([key, value]) => [key, String(value)])))
  }

  useEffect(() => {
    ask<Loaded>(BASE).then(take).catch((caught) => setMessage({ bad: true, text: caught instanceof Error ? caught.message : 'Gagal memuat.' }))
  }, [])

  const run = async (work: () => Promise<string>) => {
    setBusy(true)
    setMessage(null)
    try {
      setMessage({ bad: false, text: await work() })
      onChanged()
    } catch (error) {
      setMessage({ bad: true, text: error instanceof Error ? error.message : tx('Gagal.', 'Failed.') })
    } finally {
      setBusy(false)
    }
  }

  const put = (body: unknown) => ask<Loaded>(BASE, { method: 'PUT', body: JSON.stringify(body) })

  const save = (event: FormEvent) => {
    event.preventDefault()
    void run(async () => {
      const typed = Object.fromEntries(Object.entries(secrets).filter(([, value]) => value.trim()))
      take(await put({ settings: form, secrets: typed }))
      setSecrets({ metaToken: '', capiToken: '' })
      return tx('Tersimpan.', 'Saved.')
    })
  }

  const makeKey = () => run(async () => {
    const answer = await ask<{ key: string }>(`${BASE}/tracking-key`, { method: 'POST' })
    setNewKey(answer.key)
    setReplacing(false)
    setLoaded((current) => current && { ...current, keySet: true })
    return tx('Kunci baru dibuat. Salin sekarang.', 'New key made. Copy it now.')
  })

  const testMeta = () => run(async () => {
    const { account } = await ask<{ account: { name: string; currency: string; timezone: string } }>(`${BASE}/test-meta`, { method: 'POST' })
    await ask('/api/admin/ad-tracker/sync', { method: 'POST' })
    return tx(`Tersambung ke ${account.name} (${account.currency}, ${account.timezone}). Angka sudah diambil.`, `Connected to ${account.name} (${account.currency}, ${account.timezone}). Numbers fetched.`)
  })

  if (!loaded) return message ? <p className="text-sm text-rose-700" role="alert">{message.text}</p> : <p className="text-sm text-slate-500">{tx('Memuat...', 'Loading...')}</p>

  const input = (key: TextKey, name: string, hint: string) => (
    <label className={label}>
      {name}
      <input className={field} onChange={(event) => setForm((current) => ({ ...current, [key]: event.target.value }))} placeholder={hint} value={form[key] ?? ''} />
    </label>
  )
  const numeric = (key: 'targetCost' | 'minSpendTimes', name: string) => (
    <label className={label}>
      {name}
      <input className={field} onChange={(event) => setForm((current) => ({ ...current, [key]: event.target.value }))} type="number" value={form[key] ?? ''} />
    </label>
  )
  const secret = (key: AdSecret, name: string) => (
    <div>
      <label className={label}>
        {name}
        <input autoComplete="new-password" className={field} onChange={(event) => setSecrets((current) => ({ ...current, [key]: event.target.value }))} placeholder={loaded.secrets[key] ? tx('Tersimpan. Isi hanya untuk mengganti.', 'Saved. Type only to replace it.') : tx('Belum diisi', 'Not entered')} type="password" value={secrets[key]} />
      </label>
      {loaded.secrets[key] && (
        <button className="mt-1 cursor-pointer text-xs font-semibold text-rose-700 underline" disabled={busy} onClick={() => void run(async () => { take(await put({ secrets: { [key]: null } })); return tx('Token dihapus.', 'Token removed.') })} type="button">
          {tx('Hapus token', 'Remove token')}
        </button>
      )}
    </div>
  )

  return (
    <form className="space-y-4" onSubmit={save}>
      <p className="text-sm text-slate-600">{tx('Token disimpan terenkripsi dan tidak pernah ditampilkan lagi.', 'Tokens are stored encrypted and never shown again.')}</p>
      <Guide />
      <div className="grid gap-3 md:grid-cols-2">
        <fieldset className={`${card} space-y-3`}>
          <legend className="sr-only">Career Map</legend>
          <h2 className="text-sm font-bold text-slate-900">Career Map</h2>
          {input('careerMapUrl', tx('Alamat halaman tes', 'Test page address'), 'https://careermap.attentiveid.com/')}
          {input('scriptUrl', tx('Alamat web app Google Script (catatan)', 'Google script web app address (for reference)'), 'https://script.google.com/macros/s/…/exec')}
          <div>
            <p className="text-xs font-semibold text-slate-700">{tx('Kunci pelacakan', 'Tracking key')}: {loaded.keySet ? tx('terpasang', 'set') : tx('belum ada', 'none yet')}</p>
            {newKey && (
              <div className="mt-2 rounded-lg border border-dashed border-amber-600 p-3">
                <p className="text-xs text-slate-700">{tx('Tempel ke Script properties (ATTENTIVE_TRACKING_KEY). Hanya ditampilkan sekali.', 'Paste into Script properties (ATTENTIVE_TRACKING_KEY). Shown only once.')}</p>
                <code className="mt-1 block select-all break-all text-xs font-bold text-slate-900" data-testid="new-key">{newKey}</code>
              </div>
            )}
            {replacing ? (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className="text-xs text-slate-700">{tx('Kunci lama dari dasbor berhenti berlaku.', 'The old key made here stops working.')}</span>
                <button className={strong} disabled={busy} onClick={() => void makeKey()} type="button">{tx('Ya, ganti', 'Yes, replace')}</button>
                <button className={quiet} onClick={() => setReplacing(false)} type="button">{tx('Batal', 'Cancel')}</button>
              </div>
            ) : (
              <button className={`${quiet} mt-2`} disabled={busy} onClick={() => (loaded.keySet ? setReplacing(true) : void makeKey())} type="button">{loaded.keySet ? tx('Ganti kunci', 'Replace key') : tx('Buat kunci', 'Create key')}</button>
            )}
          </div>
        </fieldset>
        <fieldset className={`${card} space-y-3`}>
          <legend className="sr-only">Meta</legend>
          <h2 className="text-sm font-bold text-slate-900">{tx('Iklan Meta (hanya baca)', 'Meta ads (read only)')}</h2>
          {input('adAccountId', tx('ID akun iklan (angka)', 'Ad account ID (digits)'), '123456789012345')}
          {input('businessId', tx('ID bisnis (angka, opsional)', 'Business ID (digits, optional)'), '123456789012345')}
          {secret('metaToken', tx('Token akses (izin ads_read saja)', 'Access token (ads_read only)'))}
          {input('apiVersion', tx('Versi Graph API', 'Graph API version'), 'v25.0')}
          <label className={label}>
            {tx('Ambil angka dari Meta', 'Fetch Meta numbers')}
            <select className={field} onChange={(event) => setForm((current) => ({ ...current, syncHours: event.target.value }))} value={form.syncHours}>
              <option value="6">{tx('Tiap 6 jam, saat halaman dibuka', 'Every 6 hours, when the page is opened')}</option>
              <option value="24">{tx('Sekali sehari, saat halaman dibuka', 'Once a day, when the page is opened')}</option>
              <option value="0">{tx('Hanya saat ditekan', 'Only when pressed')}</option>
            </select>
          </label>
          <button className={quiet} disabled={busy || !loaded.secrets.metaToken || !loaded.settings.adAccountId} onClick={() => void testMeta()} type="button">{tx('Tes sambungan dan ambil angka', 'Test connection and fetch')}</button>
        </fieldset>
        <fieldset className={`${card} space-y-3`}>
          <legend className="sr-only">Google Ads</legend>
          <h2 className="text-sm font-bold text-slate-900">Google Ads ({tx('booking', 'bookings')})</h2>
          <p className="text-xs text-slate-600">{tx('Setelah booking terkirim, pengunjung masuk ke attentiveid.com/booking/thank-you. Isi ID tag supaya Google bisa menghitungnya.', 'After a booking is sent the visitor lands on attentiveid.com/booking/thank-you. Enter the tag ID so Google can count it.')}</p>
          {input('googleTagId', tx('ID tag Google (AW-…)', 'Google tag ID (AW-…)'), 'AW-123456789')}
          {input('googleConversionLabel', tx('Label konversi (opsional)', 'Conversion label (optional)'), 'AbC-D_efGh12')}
          {input('googleWhatsappLabel', tx('Label konversi klik WhatsApp (opsional)', 'WhatsApp-click conversion label (optional)'), 'AbC-D_efGh12')}
          {input('bookingNotifyEmail', tx('E-mail pemberitahuan booking baru (pisahkan dengan koma; kosong = tidak ada)', 'E-mail told about new bookings (separate with commas; empty = nobody)'), 'contact@attentiveid.com')}
        </fieldset>
        <fieldset className={`${card} space-y-3`}>
          <legend className="sr-only">{tx('Aturan', 'Rules')}</legend>
          <h2 className="text-sm font-bold text-slate-900">{tx('Aturan keputusan', 'Decision rules')}</h2>
          {numeric('targetCost', tx('Target biaya per tes selesai (Rp)', 'Target cost per finished test (Rp)'))}
          {numeric('minSpendTimes', tx('Biaya minimum sebelum diputuskan (kali target)', 'Spend needed before a decision (times target)'))}
          <p className={label}>{tx('URL parameters untuk iklan', 'URL parameters for ads')}</p>
          <code className="block select-all break-all rounded-lg border border-slate-300 p-3 text-xs text-slate-900">{AD_URL_PARAMETERS}</code>
        </fieldset>
        <fieldset className={`${card} space-y-3`}>
          <legend className="sr-only">{tx('Laporan dan Pixel', 'Reports and Pixel')}</legend>
          <h2 className="text-sm font-bold text-slate-900">{tx('Disimpan untuk nanti', 'Saved for later')}</h2>
          <p className="text-xs text-amber-700">{tx('Isian di kotak ini disimpan, tetapi belum ada yang dikirim ke mana pun.', 'These are saved, but nothing is sent anywhere yet.')}</p>
          {input('reportRecipients', tx('Penerima laporan mingguan', 'Weekly report recipients'), 'name@attentiveid.com, …')}
          <label className={label}>
            {tx('Laporan mingguan', 'Weekly e-mail')}
            <select className={field} onChange={(event) => setForm((current) => ({ ...current, weeklyReport: event.target.value }))} value={form.weeklyReport}>
              <option value="off">{tx('Mati', 'Off')}</option>
              <option value="monday">{tx('Senin 08.00 WIB', 'Mondays 08:00 WIB')}</option>
            </select>
          </label>
          {input('pixelId', tx('ID Pixel / dataset (perlu persetujuan)', 'Pixel / dataset ID (needs approval)'), '')}
          {secret('capiToken', tx('Token Conversions API', 'Conversions API token'))}
          {input('testEventCode', tx('Kode Test Event', 'Test event code'), 'TEST12345')}
        </fieldset>
      </div>
      {message && <p className={`text-sm font-semibold ${message.bad ? 'text-rose-700' : 'text-emerald-700'}`} role={message.bad ? 'alert' : 'status'}>{message.text}</p>}
      <button className={strong} disabled={busy} type="submit">{tx('Simpan', 'Save')}</button>
    </form>
  )
}
