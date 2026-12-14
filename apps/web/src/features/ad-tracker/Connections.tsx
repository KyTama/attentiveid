import { useEffect, useState, type FormEvent } from 'react'
import { AD_URL_PARAMETERS, PAGE_KEY, type AdPage, type AdSecret, type AdTrackerSettings } from '@attentiveid/shared'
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
  const meta: Array<[string, string]> = [
    [
      tx('Kunci pelacakan', 'Tracking key'),
      tx('Di kotak Career Map, tekan "Buat kunci" dan salin kuncinya saat itu juga (hanya tampil sekali). Berikan kepada pengelola server halaman yang dilacak (untuk Career Map: Google Script-nya) lewat jalur pribadi, bukan grup ramai. Satu kunci dipakai semua halaman. Career Map menaruhnya di Project Settings > Script properties dengan nama ATTENTIVE_TRACKING_KEY.', 'In the Career Map box, press "Create key" and copy it right away (it is shown once). Give it to whoever runs the server of each tracked page (for Career Map: its Google Script) through a private channel. One key serves every page. Career Map keeps it in Project Settings > Script properties as ATTENTIVE_TRACKING_KEY.'),
    ],
    [
      tx('Halaman lain', 'Other pages'),
      tx('Di kotak "Halaman yang dilacak", tekan "Tambah halaman": isi kode pendek (huruf kecil, angka, tanda minus; mis. mhcu), nama, dan alamat https-nya, lalu Simpan. Server halaman itu mengirim kunci di header x-tracking-key dan kode tadi sebagai "test" ke /api/hooks/test-event (visit atau start) dan /api/hooks/test-completion (tes selesai). Setelah itu halaman muncul di pilihan "Halaman" pada tab Ringkasan, Iklan, dan Funnel. Halaman di situs ini sendiri (mis. booking) dihitung lewat tag Google di bawah, bukan lewat kunci.', 'In the "Tracked pages" box press "Add page": enter a short code (lower-case letters, digits, minus; e.g. mhcu), a name and its https address, then Save. That page\'s server sends the key in the x-tracking-key header and the code as "test" to /api/hooks/test-event (visit or start) and /api/hooks/test-completion (finished test). The page then appears in the "Page" filter of the Overview, Ads and Funnel tabs. Pages on this site itself (e.g. booking) are counted through the Google tag below, not through the key.'),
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
  const google: Array<[string, string]> = [
    [
      tx('Buat dua konversi di Google Ads', 'Make two conversions in Google Ads'),
      tx('ads.google.com > Goals > Conversions > Create conversion action > Website > "Install an event snippet". Buat "Booking sent" dan "WhatsApp click" (kategori Submit lead form, hitung "One"). Satu akun Google Ads cukup untuk semua halaman.', 'ads.google.com > Goals > Conversions > Create conversion action > Website > "Install an event snippet". Make "Booking sent" and "WhatsApp click" (category Submit lead form, count "One"). One Google Ads account serves every page.'),
    ],
    [
      tx('Salin ID tag dan label', 'Copy the tag ID and labels'),
      tx('Di ringkasan akhir tekan "See event snippet" pada tiap konversi. Barisnya berbentuk \'send_to\': \'AW-123456789/AbC-D_efGh12\'. Bagian AW-… adalah ID tag (sama untuk keduanya); bagian setelah garis miring adalah label konversi. Salin keduanya dengan teliti.', 'On the final summary press "See event snippet" on each conversion. The line looks like \'send_to\': \'AW-123456789/AbC-D_efGh12\'. The AW-… part is the tag ID (the same for both); the part after the slash is the conversion label. Copy both carefully.'),
    ],
    [
      tx('Isi dan simpan', 'Enter and save'),
      tx('Di kotak Google Ads: ID tag, "Label konversi" (Booking sent), dan "Label konversi klik WhatsApp" (WhatsApp click), lalu Simpan. Selama ID tag kosong, tidak ada tag Google yang dimuat dan tidak ada yang dikirim.', 'In the Google Ads box: tag ID, "Conversion label" (Booking sent) and "WhatsApp-click conversion label" (WhatsApp click), then Save. While the tag ID is empty no Google tag is loaded and nothing is sent.'),
    ],
    [
      tx('Apa yang dihitung', 'What is counted'),
      tx('1) Orang masuk: tag Google dimuat saat halaman booking dibuka. 2) Langkah 1 sampai 6: satu kejadian booking_step per langkah per kunjungan; langkah 2 sampai 6 juga mengirim konversi sekunder "Step N reached" (hanya laporan, tidak memengaruhi bidding). 3) Booking terkirim: konversi "Booking sent" di halaman /booking/thank-you, sekali per kode booking. 4) Tombol konfirmasi: klik tombol WhatsApp di halaman itu mengirim konversi "WhatsApp click". Yang dikirim hanya nomor langkah dan kode booking, tidak pernah nama, telepon, e-mail, atau isi formulir.', '1) People coming in: the Google tag loads when the booking page opens. 2) Steps 1 to 6: one booking_step event per step per visit; steps 2 to 6 also send the secondary "Step N reached" conversion (reporting only, it does not steer bidding). 3) Booking sent: the "Booking sent" conversion on /booking/thank-you, once per booking code. 4) Confirmation button: a click on the WhatsApp button there sends the "WhatsApp click" conversion. Only step numbers and the booking code are sent, never a name, phone, e-mail or form answer.'),
    ],
    [
      tx('Uji sampai terkonfirmasi', 'Test until confirmed'),
      tx('a) Buka attentiveid.com/booking, tekan F12 > Console, ketik dataLayer: harus ada "config AW-…" dan "booking_step". b) Isi satu booking uji dengan nama "TEST … abaikan", nomor 081200000000, e-mail test@example.com; lalu hapus barisnya di Reservasi & Booking. Di halaman terima kasih harus muncul "conversion" di dataLayer, dan tombol WhatsApp menambah "booking_whatsapp_click". c) Di Google Ads > Goals > Conversions, status berubah dari "Tag inactive" menjadi "Recording conversions" atau "No recent conversions" dalam beberapa jam sampai 24 jam. Konversi dari iklan sungguhan hanya dihitung bila pengunjung datang dari klik iklan Google. d) Tambahkan domain attentiveid.com ke sumber data di Google Ads (Conversions > Settings).', 'a) Open attentiveid.com/booking, press F12 > Console and type dataLayer: it must list "config AW-…" and "booking_step". b) Send one test booking named "TEST … abaikan", phone 081200000000, e-mail test@example.com; then delete its row under Reservations & Booking. The thank-you page must add "conversion" to dataLayer, and the WhatsApp button adds "booking_whatsapp_click". c) In Google Ads > Goals > Conversions the status changes from "Tag inactive" to "Recording conversions" or "No recent conversions" within hours up to 24 hours. Conversions from real ads only count when the visitor came from a Google ad click. d) Add the domain attentiveid.com to the data source in Google Ads (Conversions > Settings).'),
    ],
    [
      tx('Situs booking lain', 'The other booking site'),
      tx('booking.attentiveid.com adalah aplikasi Zite terpisah dengan kodenya sendiri (src/googleAds.ts). Ia memakai ID tag dan label yang sama, tetapi nilainya ditulis di kode Zite, bukan di halaman ini. Kalau label berubah, ubah di kedua tempat.', 'booking.attentiveid.com is a separate Zite app with its own code (src/googleAds.ts). It uses the same tag ID and labels, but those values are written in the Zite code, not on this page. If a label changes, change it in both places.'),
    ],
  ]
  const list = (steps: Array<[string, string]>) => (
    <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-slate-700">
      {steps.map(([name, text]) => (
        <li className="break-words" key={name}><span className="font-semibold text-slate-900">{name}.</span> {text}</li>
      ))}
    </ol>
  )
  return (
    <details className={card} open>
      <summary className="cursor-pointer text-sm font-bold text-slate-900">{tx('Panduan mengisi halaman ini', 'How to fill this page')}</summary>
      <h3 className="mt-3 text-sm font-bold text-slate-900">{tx('A. Iklan Meta dan halaman tes', 'A. Meta ads and test pages')}</h3>
      {list(meta)}
      <h3 className="mt-5 text-sm font-bold text-slate-900">{tx('B. Google Ads untuk booking (langkah dan konfirmasi)', 'B. Google Ads for booking (steps and confirmation)')}</h3>
      {list(google)}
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
  const [pages, setPages] = useState<AdPage[]>([])

  const take = (answer: Loaded) => {
    setLoaded(answer)
    setForm(Object.fromEntries(Object.entries(answer.settings).filter(([key]) => key !== 'trackedPages').map(([key, value]) => [key, String(value)])))
    setPages(answer.settings.trackedPages ?? [])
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
      take(await put({ settings: { ...form, trackedPages: pages }, secrets: typed }))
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
        <fieldset className={`${card} space-y-3 md:col-span-2`}>
          <legend className="sr-only">{tx('Halaman yang dilacak', 'Tracked pages')}</legend>
          <h2 className="text-sm font-bold text-slate-900">{tx('Halaman yang dilacak', 'Tracked pages')}</h2>
          <p className="text-xs text-slate-600">{tx('Career Map sudah ada. Tambahkan halaman atau tes lain yang dikirimi iklan; servernya melapor memakai kunci pelacakan yang sama dan kode halaman di bawah.', 'Career Map is built in. Add other pages or tests that ads send people to; their server reports with the same tracking key and the page code below.')}</p>
          {pages.map((page, index) => (
            <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_minmax(0,2fr)_auto]" key={index}>
              <input aria-label={tx('Kode halaman', 'Page code')} className={field} onChange={(event) => setPages((current) => current.map((item, at) => (at === index ? { ...item, key: event.target.value.toLowerCase() } : item)))} placeholder="mhcu" value={page.key} />
              <input aria-label={tx('Nama halaman', 'Page name')} className={field} onChange={(event) => setPages((current) => current.map((item, at) => (at === index ? { ...item, label: event.target.value } : item)))} placeholder="Cek Awal (MHCU)" value={page.label} />
              <input aria-label={tx('Alamat halaman', 'Page address')} className={field} onChange={(event) => setPages((current) => current.map((item, at) => (at === index ? { ...item, url: event.target.value } : item)))} placeholder="https://attentiveid.com/mhcu" value={page.url} />
              <button className={quiet} onClick={() => setPages((current) => current.filter((_, at) => at !== index))} type="button">{tx('Hapus', 'Remove')}</button>
              {page.key && !PAGE_KEY.test(page.key) && <p className="text-xs text-rose-700 sm:col-span-4" role="alert">{tx('Kode: huruf kecil, angka, tanda minus; 2 sampai 30 karakter.', 'Code: lower-case letters, digits, minus; 2 to 30 characters.')}</p>}
            </div>
          ))}
          <button className={quiet} disabled={pages.length >= 20} onClick={() => setPages((current) => [...current, { key: '', label: '', url: '' }])} type="button">{tx('Tambah halaman', 'Add page')}</button>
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
