import { FREE_SESSION_REASON_REQUIRED_BELOW } from '@attentiveid/shared'

/**
 * Teks formulir Sesi Gratis dalam dua bahasa (Indonesia / English).
 * Ubah kalimat di sini; komponen halaman membaca semuanya dari objek ini.
 */
export type Lang = 'id' | 'en'

/** Rentang biaya normal satu sesi, sebagai acuan di skema bayar sesuai kemampuan. */
export const NORMAL_FEE: [number, number] = [500_000, 800_000]
/** Perkiraan ongkos transport psikolog untuk sesi tatap muka. */
export const TRANSPORT_FEE = 150_000
/** Di bawah angka ini, alasan biaya wajib diisi (supaya psikolog punya konteks). Samakan dengan server. */
export const LOW_FEE_REASON_THRESHOLD = FREE_SESSION_REASON_REQUIRED_BELOW
/** Harga normal yang ditampilkan dicoret di tabel perkiraan sesi. */
export const MHCU_PRICE = 150_000
export const FIRST_SESSION_PRICE: [number, number] = NORMAL_FEE

export const rp = (n: number, lang: Lang) => 'Rp' + n.toLocaleString(lang === 'id' ? 'id-ID' : 'en-US')

export const KELUHAN_EN: Record<string, string> = {
  stres: 'Stress / burnout',
  cemas: 'Anxiety / panic',
  sedih: 'Sadness / low mood',
  tidur: 'Trouble sleeping',
  hubungan: 'Relationship / family issues',
  pekerjaan: 'Work',
  akademik: 'Academic',
  trauma: 'Trauma / loss',
  percaya: 'Self-confidence',
  identitas: 'Identity / sense of self',
  kecanduan: 'Habits / addiction',
  lainnya: 'Other',
}

export const GENDER_EN: Record<string, string> = {
  perempuan: 'Female',
  'laki-laki': 'Male',
  lainnya: 'Other',
}

/** Contoh tujuan, menyesuaikan keluhan yang dipilih di halaman 1. */
export const GOAL_EXAMPLES: Record<Lang, Record<string, string>> = {
  id: {
    stres: 'Contoh: bisa mengatur beban kerja tanpa merasa habis setiap akhir minggu.',
    cemas: 'Contoh: bisa menghadapi presentasi tanpa serangan panik.',
    sedih: 'Contoh: kembali punya tenaga untuk hal-hal yang dulu aku nikmati.',
    tidur: 'Contoh: bisa tidur nyenyak tanpa terus memikirkan pekerjaan.',
    hubungan: 'Contoh: bisa membicarakan masalah dengan pasangan tanpa berakhir bertengkar.',
    pekerjaan: 'Contoh: bisa memutuskan langkah karierku dengan lebih tenang.',
    akademik: 'Contoh: bisa menyelesaikan skripsi tanpa terus menunda.',
    trauma: 'Contoh: bisa mengingat kejadian itu tanpa merasa kewalahan.',
    percaya: 'Contoh: berani menyampaikan pendapat di depan orang lain.',
    identitas: 'Contoh: lebih memahami siapa diriku dan apa yang aku inginkan.',
    kecanduan: 'Contoh: mengurangi kebiasaan yang mengganggu keseharianku.',
    lainnya: 'Contoh: hari-hariku terasa lebih ringan dan teratur.',
  },
  en: {
    stres: 'Example: managing my workload without feeling drained every weekend.',
    cemas: 'Example: giving a presentation without a panic attack.',
    sedih: 'Example: having energy again for things I used to enjoy.',
    tidur: 'Example: sleeping well without thinking about work all night.',
    hubungan: 'Example: talking through problems with my partner without it ending in a fight.',
    pekerjaan: 'Example: making career decisions with a calmer mind.',
    akademik: 'Example: finishing my thesis without constant procrastination.',
    trauma: 'Example: remembering what happened without feeling overwhelmed.',
    percaya: 'Example: speaking up in front of others with confidence.',
    identitas: 'Example: understanding who I am and what I want.',
    kecanduan: 'Example: cutting back on a habit that disrupts my day.',
    lainnya: 'Example: my days feeling lighter and more manageable.',
  },
}

/** Referensi dalam format APA 7. Bagian yang dimiringkan ditandai dengan *…*. */
export const REFERENCES = [
  'de Jong, K., Conijn, J. M., Gallagher, R. A. V., Reshetnikova, A. S., Heij, M., & Lutz, M. C. (2021). Using progress feedback to improve outcomes and reduce drop-out, treatment duration, and deterioration: A multilevel meta-analysis. *Clinical Psychology Review, 85*, Article 102002. https://doi.org/10.1016/j.cpr.2021.102002',
  'Gollwitzer, P. M., & Sheeran, P. (2006). Implementation intentions and goal achievement: A meta-analysis of effects and processes. *Advances in Experimental Social Psychology, 38*, 69–119. https://doi.org/10.1016/S0065-2601(06)38002-1',
  'Hansen, N. B., Lambert, M. J., & Forman, E. M. (2002). The psychotherapy dose-response effect and its implications for treatment delivery services. *Clinical Psychology: Science and Practice, 9*(3), 329–343. https://doi.org/10.1093/clipsy.9.3.329',
  'Howard, K. I., Kopta, S. M., Krause, M. S., & Orlinsky, D. E. (1986). The dose–effect relationship in psychotherapy. *American Psychologist, 41*(2), 159–164. https://doi.org/10.1037/0003-066X.41.2.159',
  'National Institute for Health and Care Excellence. (2011). *Common mental health problems: Identification and pathways to care* (Clinical Guideline CG123). https://www.nice.org.uk/guidance/cg123',
  'Robinson, L., Delgadillo, J., & Kellett, S. (2020). The dose-response effect in routinely delivered psychological therapies: A systematic review. *Psychotherapy Research, 30*(1), 79–96. https://doi.org/10.1080/10503307.2019.1566676',
  'Swift, J. K., & Greenberg, R. P. (2012). Premature discontinuation in adult psychotherapy: A meta-analysis. *Journal of Consulting and Clinical Psychology, 80*(4), 547–559. https://doi.org/10.1037/a0028226',
  'Tryon, G. S., Birch, S. E., & Verkuilen, J. (2018). Meta-analyses of the relation of goal consensus and collaboration to psychotherapy outcome. *Psychotherapy, 55*(4), 372–383. https://doi.org/10.1037/pst0000170',
  'Yoken, C., & Berman, J. S. (1987). Third-party payment and the outcome of psychotherapy. *Journal of Consulting and Clinical Psychology, 55*(4), 571–576. https://doi.org/10.1037/0022-006X.55.4.571',
]

const id = {
  pageTitle: 'Sesi Gratis 60 Menit dengan Psikolog — Attentive',

  /* Panel biru */
  asideEyebrow: 'Sesi Gratis 60 Menit',
  asideTitle: 'Ruang yang aman untuk memulai cerita kamu.',
  steps: [
    ['Tentang kamu', 'Data diri dan keluhan'],
    ['Rencanamu', 'Tujuan dan perkiraan sesi'],
    ['Sesi lanjutan', 'Biaya mulai sesi ke-2'],
  ] as [string, string][],
  stepDone: 'selesai',
  stepNow: 'sedang diisi',
  teamTitle: 'Tim psikolog Attentive',
  teamBody: 'Kami mencocokkan kamu dengan psikolog yang paling sesuai dengan kebutuhanmu.',
  teamAlt: 'Tim Attentive',
  asideOrg: 'Biro Psikologi Attentive',
  privacy: 'Informasi yang kamu berikan dijaga kerahasiaannya dan hanya digunakan untuk proses layanan Attentive.',
  tagline: '#WeFocusOnYou',

  /* Halaman 1 (teks asli situs) */
  welcome: 'Selamat datang',
  formTitle: 'Yuk, mulai daftar sesi gratis.',
  formIntro: 'Isi beberapa informasi singkat agar kami bisa mencocokkan kebutuhanmu dengan psikolog yang sesuai.',
  formIntroSmall: 'Khusus pengguna baru Attentive.',
  eligibleLegend: 'Apakah kamu pernah menggunakan layanan Attentive sebelumnya?',
  eligibleNew: ['Belum, ini pertama kali', 'Lanjutkan ke form pendaftaran sesi gratis.'],
  eligibleOld: ['Sudah pernah', 'Kamu bisa melanjutkan lewat booking reguler.'],
  oldTitle: 'Program ini khusus pengguna baru Attentive.',
  oldBody: 'Kamu tetap bisa menggunakan layanan Attentive melalui booking reguler. Terima kasih sudah tertarik untuk bergabung kembali.',
  booking: 'Booking reguler ↗',
  optional: '(opsional)',
  name: 'Nama lengkap',
  namePh: 'Nama lengkap',
  age: 'Umur',
  agePh: 'Contoh: 24',
  phone: 'Nomor WhatsApp aktif',
  phonePh: 'Contoh: 0812xxxxxxxx',
  email: 'Alamat email',
  emailPh: 'contoh: nama@email.com',
  gender: 'Jenis kelamin',
  genderNone: 'Tidak ingin menjawab',
  keluhan: 'Keluhan umum',
  keluhanPick: 'Pilih keluhan…',
  keluhanHint: 'Berdasarkan pilihan ini, kami akan merekomendasikan psikolog yang paling sesuai.',
  detail: 'Ceritakan lebih lanjut',
  detailPh: 'Kalau nyaman, ceritakan singkat apa yang kamu rasakan...',
  next: 'Lanjut',
  back: 'Kembali',
  stepOf: (n: number) => `Langkah ${n} dari 3`,
  why: 'Mengapa kami menanyakan ini?',
  research: 'Apa kata riset?',

  /* Halaman 2 */
  p2Title: 'Rencanamu setelah sesi pertama',
  p2Body: 'Jawabanmu kami teruskan ke psikolog, agar sesi pertamamu langsung berfokus pada kebutuhanmu.',
  noticeTitle: 'Penting sebelum melanjutkan',
  notice: [
    ['MHCU dan sesi pertama gratis.', 'Termasuk 60 menit bersama psikolog.'],
    ['Sesi gratis ini adalah awal sebuah proses.', 'Perubahan yang bertahan umumnya membutuhkan beberapa pertemuan.'],
    ['Keputusan tetap di tanganmu.', 'Jika psikolog menyarankan sesi lanjutan, rencananya disusun bersama dan kamu yang memutuskan.'],
    ['Kerahasiaanmu terjaga.', 'Semua informasi dilindungi kode etik psikologi.'],
  ] as [string, string][],
  intentLegend: 'Jika psikolog menyarankan sesi lanjutan, apa rencanamu?',
  intentYes: ['Aku akan melanjutkan.', 'Sesi gratis ini menjadi langkah pertamaku.'],
  intentMaybe: ['Aku akan mempertimbangkannya dengan serius.', 'Aku memutuskan setelah mendengar saran psikolog.'],
  intentTrial: ['Aku hanya ingin satu sesi.', 'Saat ini aku tidak berencana melanjutkan.'],
  intentWhy:
    'Kebanyakan orang mulai merasakan perubahan setelah beberapa sesi, bukan di sesi pertama (Hansen et al., 2002). Berhenti terlalu cepat sering membuat proses belum sempat bekerja (Swift & Greenberg, 2012).',
  trialTitle: 'Terima kasih atas kejujuranmu.',
  trialBody:
    'Sesi gratis ini kami khususkan bagi yang ingin memulai sebuah proses konseling. Untuk satu sesi, kami sarankan sesi reguler: psikolog akan memfokuskan pertemuan pada hal yang paling penting bagimu saat ini.',
  trialAgreed: 'Saya setuju dihubungi tim Attentive untuk informasi sesi reguler.',
  trialSubmit: 'Kirim dan hubungi admin',
  trialBooking: 'Booking sesi reguler ↗',
  trialOpenText: 'Jika kamu bersedia mempertimbangkan sesi lanjutan, sesi gratis ini tetap terbuka untukmu.',
  trialOpen: 'Aku akan mempertimbangkannya',
  goalBadge: 'Tujuanmu',
  goal: 'Dalam dua sampai tiga bulan, apa satu hal yang ingin kamu ubah?',
  goalPhDefault: 'Contoh: hari-hariku terasa lebih ringan dan teratur.',
  goalProgress: 'Hasil MHCU menjadi titik awalmu. Di sesi ke-3, kamu dan psikolog meninjau seberapa dekat kamu dengan tujuan ini (de Jong et al., 2021).',
  goalWhy: 'Konseling cenderung lebih berhasil ketika klien dan psikolog menyepakati tujuannya sejak awal (Tryon et al., 2018).',
  sessions: 'Jika lanjut, berapa sesi yang kamu rencanakan?',
  sessionsHint: 'Ini perkiraan. Jumlah akhirnya kamu sepakati bersama psikologmu.',
  sessionsUnit: 'sesi',
  sessionOptions: [
    ['3', 'Tahap awal', 'Tahap tersingkat. Sebagian orang sudah merasakan manfaat dalam beberapa sesi (Robinson et al., 2020); setelahnya kalian meninjau bersama.'],
    ['4', 'Mulai terasa', 'Sekitar 4 dari 10 orang membaik setelah 4 sesi (Howard et al., 1986).'],
    ['6', 'Konseling singkat', 'Umum untuk konseling suportif, 6–10 sesi (NICE, 2011).'],
    ['8', 'Tahap inti', 'Sekitar separuh orang membaik hingga sesi ke-8 (Howard et al., 1986).'],
    ['12', 'Lebih mendalam', 'Untuk keluhan yang lebih kompleks, 12–20 sesi (NICE, 2011).'],
  ] as [string, string, string][],

  /* Halaman 3 */
  p3Title: 'Biaya sesi lanjutan',
  firstFree: 'Bagian ini hanya berlaku untuk sesi ke-2 dan seterusnya.',
  firstFreeBody: 'Sesi pertamamu tetap gratis, berapa pun nominal yang kamu isi.',
  feeBody: 'Mulai sesi ke-2, kamu membayar sesuai kemampuan. Nominal yang kamu isi adalah usulan awal; angka finalnya disepakati bersama psikolog dalam kontrak sesi.',
  principleTitle: 'Mengapa tidak gratis seterusnya?',
  principle: [
    'Agar kamu dapat menuntaskan prosesnya. Perubahan umumnya terasa setelah beberapa sesi, sehingga yang terpenting adalah kamu dapat terus hadir.',
    'Agar pendampinganmu tetap berjalan. Kontribusimu menjaga layanan ini tetap tersedia sampai tujuanmu tercapai.',
    'Agar biayanya tidak menjadi beban. Nominalnya kamu sesuaikan dengan kemampuan, dan dapat ditinjau ulang bila keuanganmu berubah.',
  ] as string[],
  principleWhy:
    'Riset tidak menemukan bahwa membayar membuat konseling lebih efektif (Yoken & Berman, 1987). Karena itu kami tidak meminta biaya agar kamu "lebih serius". Yang terbukti penting adalah menjalani cukup sesi hingga perubahan terasa (Hansen et al., 2002), dan biaya yang terjangkau membantumu bertahan sampai di sana.',
  feeLabel: 'Usulan biaya per sesi lanjutan (mulai sesi ke-2)',
  feePh: 'Isi nominal',
  feeHint: 'Geser atau ketik nominal, dari Rp1 sampai Rp1.000.000.',
  feeNormalLabel: 'kisaran biaya normal',
  feeBelow: (transport: string) =>
    `Terima kasih atas kejujuranmu. Untuk nominal di bawah kisaran normal, sesi online umumnya paling memungkinkan, karena sesi tatap muka membutuhkan biaya transport psikolog sekitar ${transport}.`,
  feeNormal: 'Nominal ini berada dalam kisaran biaya normal.',
  feeAbove: 'Terima kasih atas dukunganmu.',
  reason: 'Mengapa kamu memilih nominal ini?',
  reasonRequired: (limit: string) => `Wajib diisi untuk nominal di bawah ${limit}, agar psikolog memahami kondisimu.`,
  reasonHint: 'Membantu psikolog memahami kondisimu.',
  reasonPh: 'Contoh: masih kuliah dan biaya hidup ditanggung sendiri.',

  simSummary: (range: string, fee: string) => `Sesi 1 gratis · ${range}: ${fee}`,
  simOpen: 'Lihat perkiraan sesi-sesimu',
  simNote: 'Ini perkiraan. Jumlah sesi, isi tiap sesi, dan biaya finalnya disepakati bersama psikologmu.',
  simGoal: 'Tujuanmu',
  simGoalEmpty: 'belum diisi',
  simCols: ['Sesi', 'Isi', 'Biaya'] as [string, string, string],
  simFree: 'Gratis',
  simFirst: ['Sesi 1', 'MHCU, lalu membahas hasil asesmen kesehatan mentalmu bersama psikolog'] as [string, string],
  simRange: (a: number, b: number) => `Sesi ${a}–${b}`,
  simTailored: 'Dirancang psikologmu sesuai tujuan dan kondisi kesehatan mentalmu',
  simTailoredNote: 'Disusun khusus untukmu.',
  perSession: '/sesi',
  wasPrice: 'harga normal',

  commitTitle: 'Komitmenmu',
  commitBody: 'Ini bukan kontrak. Kontrak sesi disusun bersama psikolog setelah sesi pertama.',
  commitItems: [
    'Hadir tepat waktu di sesi pertama, atau memberi kabar minimal 24 jam sebelumnya.',
    'Menyediakan 10 menit terakhir sesi pertama untuk menyusun rencana bersama psikolog.',
    'Membicarakan keraguan lebih dulu sebelum memutuskan berhenti.',
  ] as string[],
  commit: 'Saya menyanggupi ketiga hal di atas.',
  commitSubmitWarning:
    'Belum bisa mendaftar: mohon centang pernyataan komitmen ("Saya menyanggupi ketiga hal di atas.") terlebih dahulu.',
  agreedSubmitWarning:
    'Belum bisa mendaftar: mohon centang persetujuan dihubungi oleh tim Attentive terlebih dahulu.',
  commitWhy: 'Niat lebih mudah dijalankan ketika sudah jelas kapan dan bagaimana melakukannya (Gollwitzer & Sheeran, 2006).',
  agreed: 'Saya setuju dihubungi oleh tim Attentive terkait proses sesi gratis ini.',
  submit: 'Daftar sesi gratis',
  submitting: 'Mengirim…',
  submitNote: 'Setelah ini kamu diarahkan ke WhatsApp Attentive untuk konfirmasi jadwal.',
  references: 'Referensi (APA 7)',

  thanks: 'Terima kasih',
  sentTitle: 'Pendaftaranmu sudah kami terima.',
  sentBody: 'Lanjutkan ke WhatsApp Attentive untuk konfirmasi jadwal. Pesannya sudah kami siapkan.',
  trialSentTitle: 'Datamu sudah kami terima.',
  trialSentBody: 'Lanjutkan ke WhatsApp Attentive. Admin akan membantumu memilih jadwal dan biaya sesi reguler.',
  toWhatsapp: 'Lanjut ke WhatsApp',
  sendAgain: 'Kirim lagi',
  networkError: 'Formulir belum terkirim. Periksa koneksimu, lalu coba lagi.',
  emergency: 'Dalam keadaan darurat atau terpikir untuk menyakiti diri? Jangan menunggu jadwal sesi. Hubungi 119 ekstensi 8 atau IGD terdekat.',

  errors: {
    eligible: 'Program ini khusus pengguna baru Attentive.',
    name: 'Mohon isi nama lengkap.',
    age: 'Umur harus antara 15–99.',
    gender: 'Pilihan tidak valid.',
    phone: 'Nomor WhatsApp tidak valid.',
    email: 'Mohon isi alamat email yang valid.',
    keluhan: 'Pilih salah satu keluhan.',
    keluhanDetail: 'Maks 500 karakter.',
    agreed: 'Persetujuan diperlukan agar kami dapat menghubungimu.',
    intent: 'Pilih salah satu.',
    goal: 'Tuliskan satu tujuan.',
    sessions: 'Pilih perkiraan jumlah sesi.',
    amount: 'Isi nominal antara Rp1 dan Rp1.000.000.',
    reason: 'Ceritakan singkat alasanmu.',
    commit: 'Wajib dicentang — centang untuk melanjutkan pendaftaran sesi gratis.',
  },

  wa: {
    hello: (name: string) =>
      `Halo kak, saya ${name}, saya tertarik dengan produk anda terkait Sesi Gratis 60 Menit dengan Psikolog, boleh saya daftar kak?`,
    name: 'Nama',
    keluhan: 'Keluhan',
    yes: 'Saya akan melanjutkan konseling jika disarankan psikolog.',
    maybe: 'Saya akan mempertimbangkan dengan serius untuk melanjutkan konseling jika disarankan psikolog.',
    goal: 'Tujuan',
    plan: (n: string) => `Perkiraan sesi lanjutan: ${n} sesi`,
    fee: (per: string) => `Usulan biaya per sesi lanjutan (mulai sesi ke-2): ${per}`,
    reason: 'Alasan',
    commit: 'Saya menyanggupi hadir tepat waktu, menyediakan 10 menit terakhir sesi pertama untuk menyusun rencana, dan membicarakan keraguan sebelum memutuskan berhenti.',
    trial: (name: string) =>
      `Halo Admin Attentive, saya ${name}. Saat ini saya ingin satu sesi konseling saja. Mohon info jadwal dan biaya sesi reguler.`,
  },
}

export type Copy = typeof id

const en: Copy = {
  pageTitle: '60-Minute Free Session with a Psychologist — Attentive',

  asideEyebrow: '60-Minute Free Session',
  asideTitle: 'A safe space to start telling your story.',
  steps: [
    ['About you', 'Your details and concern'],
    ['Your plan', 'Goal and estimated sessions'],
    ['Follow-up sessions', 'Fees from session 2'],
  ],
  stepDone: 'done',
  stepNow: 'in progress',
  teamTitle: 'The Attentive psychologists',
  teamBody: 'We match you with the psychologist best suited to your needs.',
  teamAlt: 'The Attentive team',
  asideOrg: 'Attentive Psychology Bureau',
  privacy: 'The information you share is kept confidential and used only to provide Attentive services.',
  tagline: '#WeFocusOnYou',

  welcome: 'Welcome',
  formTitle: "Let's sign you up for a free session.",
  formIntro: 'Share a few short details so we can match your needs with the right psychologist.',
  formIntroSmall: 'For new Attentive clients only.',
  eligibleLegend: 'Have you used Attentive services before?',
  eligibleNew: ['No, this is my first time', 'Continue to the free session form.'],
  eligibleOld: ['Yes, I have', 'You can continue through regular booking.'],
  oldTitle: 'This program is for new Attentive clients only.',
  oldBody: 'You can still use Attentive services through regular booking. Thank you for coming back to us.',
  booking: 'Regular booking ↗',
  optional: '(optional)',
  name: 'Full name',
  namePh: 'Full name',
  age: 'Age',
  agePh: 'e.g. 24',
  phone: 'Active WhatsApp number',
  phonePh: 'e.g. 0812xxxxxxxx',
  email: 'Email address',
  emailPh: 'e.g. name@email.com',
  gender: 'Gender',
  genderNone: 'Prefer not to say',
  keluhan: 'Main concern',
  keluhanPick: 'Choose a concern…',
  keluhanHint: 'We will use this to recommend the psychologist who fits you best.',
  detail: 'Tell us more',
  detailPh: 'If you feel comfortable, briefly describe what you are going through...',
  next: 'Next',
  back: 'Back',
  stepOf: (n: number) => `Step ${n} of 3`,
  why: 'Why do we ask?',
  research: 'What does research say?',

  p2Title: 'Your plan after the first session',
  p2Body: 'We share your answers with your psychologist, so your first session focuses on what you need from the start.',
  noticeTitle: 'Important before you continue',
  notice: [
    ['Your MHCU and first session are free.', 'Including 60 minutes with a psychologist.'],
    ['This free session is the start of a process.', 'Lasting change usually takes several sessions.'],
    ['The decision is yours.', 'If your psychologist recommends follow-up sessions, you plan them together and you decide.'],
    ['Your privacy is protected.', 'All information is covered by the psychology code of ethics.'],
  ],
  intentLegend: 'If your psychologist recommends follow-up sessions, what is your plan?',
  intentYes: ['I will continue.', 'This free session is my first step.'],
  intentMaybe: ['I will consider it seriously.', "I'll decide after hearing my psychologist's advice."],
  intentTrial: ['I only want one session.', 'I do not plan to continue for now.'],
  intentWhy:
    'Most people begin to notice change after several sessions rather than the first one (Hansen et al., 2002). Stopping too early often means the process has not had time to work (Swift & Greenberg, 2012).',
  trialTitle: 'Thank you for your honesty.',
  trialBody:
    'This free session is reserved for people who want to begin a counseling process. For a single session, we recommend a regular session: your psychologist will focus on what matters most to you right now.',
  trialAgreed: 'I agree to be contacted by the Attentive team about regular sessions.',
  trialSubmit: 'Send and contact our admin',
  trialBooking: 'Book a regular session ↗',
  trialOpenText: 'If you are willing to consider follow-up sessions, this free session remains open to you.',
  trialOpen: 'I will consider it',
  goalBadge: 'Your goal',
  goal: 'Within two to three months, what is one thing you want to change?',
  goalPhDefault: 'Example: my days feeling lighter and more manageable.',
  goalProgress: 'Your MHCU results are your starting point. In session 3, you and your psychologist review how close you are to this goal (de Jong et al., 2021).',
  goalWhy: 'Counseling tends to work better when client and psychologist agree on the goal from the start (Tryon et al., 2018).',
  sessions: 'If you continue, how many sessions do you plan for?',
  sessionsHint: 'This is an estimate. You agree on the final number with your psychologist.',
  sessionsUnit: 'sessions',
  sessionOptions: [
    ['3', 'First stage', 'The shortest stage. Some people benefit within a few sessions (Robinson et al., 2020); afterwards you review together.'],
    ['4', 'Starting to show', 'About 4 in 10 people improve after 4 sessions (Howard et al., 1986).'],
    ['6', 'Brief counseling', 'Common for supportive counseling, 6–10 sessions (NICE, 2011).'],
    ['8', 'Core stage', 'About half of people improve by session 8 (Howard et al., 1986).'],
    ['12', 'More in-depth', 'For more complex concerns, 12–20 sessions (NICE, 2011).'],
  ],

  p3Title: 'Follow-up session fees',
  firstFree: 'This section applies only to session 2 onwards.',
  firstFreeBody: 'Your first session stays free, whatever amount you enter.',
  feeBody: 'From session 2, you pay what you can. The amount you enter is a first proposal; the final amount is agreed with your psychologist in the session contract.',
  principleTitle: 'Why not free indefinitely?',
  principle: [
    'So you can complete the process. Change usually shows after several sessions, so what matters most is that you can keep attending.',
    'So your support continues. Your contribution keeps this service available until you reach your goal.',
    'So the cost does not become a burden. You set the amount based on what you can afford, and it can be reviewed if your finances change.',
  ],
  principleWhy:
    'Research has not found that paying makes counseling more effective (Yoken & Berman, 1987). So we do not ask you to pay to make you "more serious". What does matter is attending enough sessions for change to show (Hansen et al., 2002), and an affordable fee helps you get there.',
  feeLabel: 'Proposed fee per follow-up session (from session 2)',
  feePh: 'Enter amount',
  feeHint: 'Slide or type an amount, from Rp1 to Rp1,000,000.',
  feeNormalLabel: 'normal fee range',
  feeBelow: (transport: string) =>
    `Thank you for your honesty. Below the normal range, online sessions are usually the most workable option, since in-person sessions involve psychologist transport of about ${transport}.`,
  feeNormal: 'This amount is within the normal fee range.',
  feeAbove: 'Thank you for your support.',
  reason: 'Why did you choose this amount?',
  reasonRequired: (limit: string) => `Required for amounts below ${limit}, so your psychologist understands your situation.`,
  reasonHint: 'Helps your psychologist understand your situation.',
  reasonPh: "Example: I'm a student and cover my own living costs.",

  simSummary: (range: string, fee: string) => `Session 1 free · ${range}: ${fee}`,
  simOpen: 'See your estimated sessions',
  simNote: 'This is an estimate. You agree on the number of sessions, what each covers, and the final fee with your psychologist.',
  simGoal: 'Your goal',
  simGoalEmpty: 'not filled in yet',
  simCols: ['Session', 'What happens', 'Cost'],
  simFree: 'Free',
  simFirst: ['Session 1', 'Your MHCU, then reviewing your mental health assessment results with your psychologist'],
  simRange: (a: number, b: number) => `Sessions ${a}–${b}`,
  simTailored: 'Designed by your psychologist around your goal and mental health',
  simTailoredNote: 'Planned specifically for you.',
  perSession: '/session',
  wasPrice: 'regular price',

  commitTitle: 'Your commitment',
  commitBody: 'This is not a contract. Your session contract is drawn up with your psychologist after the first session.',
  commitItems: [
    'Arrive on time for the first session, or give at least 24 hours’ notice.',
    'Keep the last 10 minutes of the first session for planning with your psychologist.',
    'Discuss any doubts first before deciding to stop.',
  ],
  commit: 'I commit to all three.',
  commitSubmitWarning:
    'Cannot submit yet: please tick the commitment statement ("I commit to all three.") above first.',
  agreedSubmitWarning:
    'Cannot submit yet: please tick the contact consent box above first.',
  commitWhy: 'Intentions are easier to act on once it is clear when and how (Gollwitzer & Sheeran, 2006).',
  agreed: 'I agree to be contacted by the Attentive team about this free session.',
  submit: 'Sign up for the free session',
  submitting: 'Sending…',
  submitNote: "Next, you'll be taken to Attentive's WhatsApp to confirm your schedule.",
  references: 'References (APA 7)',

  thanks: 'Thank you',
  sentTitle: 'We have received your registration.',
  sentBody: "Continue to Attentive's WhatsApp to confirm your schedule. Your message is ready.",
  trialSentTitle: 'We have received your details.',
  trialSentBody: "Continue to Attentive's WhatsApp. Our admin will help you choose a schedule and fee for a regular session.",
  toWhatsapp: 'Continue to WhatsApp',
  sendAgain: 'Send another',
  networkError: 'The form was not sent. Please check your connection and try again.',
  emergency: 'In an emergency, or thinking about hurting yourself? Do not wait for a session. Call 119 ext. 8 or go to the nearest emergency room.',

  errors: {
    eligible: 'This program is for new Attentive clients only.',
    name: 'Please enter your full name.',
    age: 'Age must be between 15 and 99.',
    gender: 'Invalid choice.',
    phone: 'Invalid WhatsApp number.',
    email: 'Please enter a valid email address.',
    keluhan: 'Please choose a concern.',
    keluhanDetail: 'Maximum 500 characters.',
    agreed: 'We need your consent to contact you.',
    intent: 'Please choose one.',
    goal: 'Please write one goal.',
    sessions: 'Please choose an estimated number of sessions.',
    amount: 'Enter an amount between Rp1 and Rp1,000,000.',
    reason: 'Please briefly explain your reason.',
    commit: 'Required — please tick the commitment box above to continue signing up.',
  },

  wa: {
    hello: (name: string) => `Hi, my name is ${name}. I am interested in the 60-Minute Free Session with a Psychologist. May I sign up?`,
    name: 'Name',
    keluhan: 'Concern',
    yes: 'I will continue counseling if my psychologist recommends it.',
    maybe: 'I will seriously consider continuing counseling if my psychologist recommends it.',
    goal: 'Goal',
    plan: (n: string) => `Estimated follow-up sessions: ${n}`,
    fee: (per: string) => `Proposed fee per follow-up session (from session 2): ${per}`,
    reason: 'Reason',
    commit: 'I commit to arriving on time, keeping the last 10 minutes of my first session for planning, and discussing doubts before deciding to stop.',
    trial: (name: string) =>
      `Hi Attentive Admin, my name is ${name}. For now I would like a single counseling session. Please share the schedule and fee for a regular session.`,
  },
}

export const COPY: Record<Lang, Copy> = { id, en }
