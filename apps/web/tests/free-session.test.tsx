import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppRoutes } from '../src/App'

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/free-session']}>
      <AppRoutes />
    </MemoryRouter>,
  )
}

async function fillStep1(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('radio', { name: /belum, ini pertama kali/i }))
  await user.type(screen.getByLabelText(/nama lengkap/i), 'Nico Testerson')
  await user.type(screen.getByLabelText(/umur/i), '24')
  await user.type(screen.getByLabelText(/nomor whatsapp aktif/i), '0812-3456-7890')
  await user.type(screen.getByLabelText(/alamat email/i), 'nico@example.com')
  await user.selectOptions(screen.getByLabelText(/keluhan umum/i), 'cemas')
}

async function advanceToStep2(user: ReturnType<typeof userEvent.setup>) {
  await fillStep1(user)
  await user.click(screen.getByRole('button', { name: /lanjut/i }))
}

async function advanceToStep3(
  user: ReturnType<typeof userEvent.setup>,
  goal = 'Bisa menghadapi presentasi tanpa panik.',
  sessions = '8',
) {
  await advanceToStep2(user)
  await user.click(screen.getByRole('radio', { name: /aku akan melanjutkan/i }))
  await user.type(screen.getByLabelText(/apa satu hal yang ingin kamu ubah/i), goal)
  await user.click(screen.getByRole('radio', { name: new RegExp(`^${sessions}\\s*sesi`, 'i') }))
  await user.click(screen.getByRole('button', { name: /lanjut/i }))
}

async function fillStep3AndSubmit(
  user: ReturnType<typeof userEvent.setup>,
  {
    fee = '300000',
    reason = 'Sesuai anggaran bulanan.',
  }: { fee?: string; reason?: string } = {},
) {
  await advanceToStep3(user)
  await user.type(screen.getByRole('textbox', { name: /usulan biaya per sesi lanjutan/i }), fee)
  if (reason) {
    await user.type(screen.getByLabelText(/mengapa kamu memilih nominal ini/i), reason)
  }
  await user.click(screen.getByRole('checkbox', { name: /saya menyanggupi ketiga hal di atas/i }))
  await user.click(screen.getByRole('checkbox', { name: /saya setuju dihubungi/i }))
  await user.click(screen.getByRole('button', { name: /daftar sesi gratis/i }))
}

describe('/free-session page (3-step flow)', () => {
  const fetchMock = vi.fn()
  // The page also counts a visit and loads the Featured menu; only the form submission matters here.
  const submissions = () => fetchMock.mock.calls.filter(([url]) => String(url).includes('/api/public/free-session'))

  beforeEach(() => {
    window.localStorage.clear()
    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('renders at /free-session with eligibility radios, 3-step progress list, and hidden bio fields initially', () => {
    renderPage()

    expect(
      screen.getByRole('heading', { level: 1, name: /ruang yang aman untuk memulai cerita kamu/i }),
    ).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /belum, ini pertama kali/i })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /sudah pernah/i })).toBeInTheDocument()

    const stepLists = screen.getAllByRole('list', { name: /langkah 1 dari 3/i })
    expect(stepLists.length).toBeGreaterThan(0)
    expect(within(stepLists[0]).getAllByRole('listitem')).toHaveLength(3)

    expect(screen.queryByLabelText(/nama lengkap/i)).not.toBeInTheDocument()
  })

  it('supports IND <-> ENG toggle, persists localStorage, and restores document.title and lang on unmount', async () => {
    const user = userEvent.setup()
    document.title = 'Original Title'
    document.documentElement.lang = 'id'

    const { unmount } = renderPage()
    expect(document.title).toMatch(/sesi gratis 60 menit/i)
    expect(document.documentElement.lang).toBe('id')

    const langGroup = screen.getByRole('group', { name: /bahasa \/ language/i })
    const pillBefore = langGroup.querySelector('span[aria-hidden="true"]')
    const stepItemsBefore = within(screen.getAllByRole('list', { name: /langkah 1 dari 3/i })[0]).getAllByRole('listitem')
    expect(pillBefore).not.toBeNull()

    await user.click(screen.getByRole('button', { name: 'ENG' }))

    // Neither the sliding pill nor the 3 step list items should unmount/remount across language or state changes
    expect(langGroup.querySelector('span[aria-hidden="true"]')).toBe(pillBefore)
    const stepItemsAfter = within(screen.getAllByRole('list', { name: /step 1 of 3/i })[0]).getAllByRole('listitem')
    expect(stepItemsAfter[0]).toBe(stepItemsBefore[0])

    expect(
      screen.getByRole('heading', { level: 1, name: /a safe space to start telling your story/i }),
    ).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /no, this is my first time/i })).toBeInTheDocument()
    expect(document.title).toMatch(/60-minute free session/i)
    expect(document.documentElement.lang).toBe('en')
    expect(window.localStorage.getItem('attentive-free-session-lang')).toBe('en')

    await user.click(screen.getByRole('button', { name: 'IND' }))
    expect(
      screen.getByRole('heading', { level: 1, name: /ruang yang aman untuk memulai cerita kamu/i }),
    ).toBeInTheDocument()
    expect(document.documentElement.lang).toBe('id')

    unmount()
    expect(document.title).toBe('Original Title')
    expect(document.documentElement.lang).toBe('id')
  })

  it('sends returning users to regular booking and keeps bio fields hidden', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(screen.getByRole('radio', { name: /sudah pernah/i }))

    expect(screen.getByText(/program ini khusus pengguna baru attentive/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /booking reguler/i })).toHaveAttribute(
      'href',
      'https://attentiveid.com/booking',
    )
    expect(screen.queryByLabelText(/nama lengkap/i)).not.toBeInTheDocument()
  })

  it('validates Step 1 on clicking Lanjut, moves focus to the first invalid field, and stays on Step 1', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(screen.getByRole('radio', { name: /belum, ini pertama kali/i }))
    await user.click(screen.getByRole('button', { name: /lanjut/i }))

    expect(await screen.findByText(/mohon isi nama lengkap/i)).toBeInTheDocument()
    expect(screen.getByText(/nomor whatsapp tidak valid/i)).toBeInTheDocument()
    expect(screen.getByText(/mohon isi alamat email yang valid/i)).toBeInTheDocument()
    expect(screen.getByText(/pilih salah satu keluhan/i)).toBeInTheDocument()
    await waitFor(() => expect(screen.getByLabelText(/nama lengkap/i)).toHaveFocus())
    expect(screen.queryByRole('heading', { level: 2, name: /rencanamu setelah sesi pertama/i })).not.toBeInTheDocument()
    expect(submissions()).toHaveLength(0)
  })

  it('handles Step 2 single-session deflection (intent === satu), reconsideration switch, and trial submission', async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 201, json: async () => ({ status: 'success' }) })
    const user = userEvent.setup()
    renderPage()

    await advanceToStep2(user)
    await user.click(screen.getByRole('radio', { name: /aku hanya ingin satu sesi/i }))

    expect(screen.queryByLabelText(/apa satu hal yang ingin kamu ubah/i)).not.toBeInTheDocument()
    expect(screen.getByText(/terima kasih atas kejujuranmu/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /kirim dan hubungi admin/i })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /aku akan mempertimbangkannya/i }))
    expect(screen.getByRole('radio', { name: /aku akan mempertimbangkannya dengan serius/i })).toBeChecked()
    expect(screen.getByLabelText(/apa satu hal yang ingin kamu ubah/i)).toBeInTheDocument()

    await user.click(screen.getByRole('radio', { name: /aku hanya ingin satu sesi/i }))
    await user.click(screen.getByRole('checkbox', { name: /saya setuju dihubungi/i }))
    await user.click(screen.getByRole('button', { name: /kirim dan hubungi admin/i }))

    const waLink = await screen.findByRole('link', { name: /lanjut ke whatsapp/i })
    expect(decodeURIComponent(waLink.getAttribute('href') ?? '')).toContain('ingin satu sesi konseling saja')

    expect(submissions()).toHaveLength(1)
    const [url, init] = submissions()[0]
    expect(String(url)).toMatch(/\/api\/public\/free-session$/)
    expect(JSON.parse(String(init.body))).toMatchObject({
      eligible: 'baru',
      name: 'Nico Testerson',
      agreed: true,
      plan: { intent: 'satu', lang: 'id' },
    })
  })

  it('enforces Step 2 & Step 3 Pay-What-You-Can, session simulation table, and commitment rules', async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 201, json: async () => ({ status: 'success' }) })
    const user = userEvent.setup()
    renderPage()

    // Step 2 requires goal and estimated sessions before advancing to Step 3
    await advanceToStep2(user)
    await user.click(screen.getByRole('radio', { name: /aku akan melanjutkan/i }))
    await user.click(screen.getByRole('button', { name: /lanjut/i }))

    expect(await screen.findByText(/tuliskan satu tujuan/i)).toBeInTheDocument()
    expect(screen.getByText(/pilih perkiraan jumlah sesi/i)).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 2, name: /biaya sesi lanjutan/i })).not.toBeInTheDocument()

    await user.type(screen.getByLabelText(/apa satu hal yang ingin kamu ubah/i), 'Bisa tidur lebih tenang.')
    await user.click(screen.getByRole('radio', { name: /^8\s*sesi/i }))
    await user.click(screen.getByRole('button', { name: /lanjut/i }))

    expect(await screen.findByRole('heading', { level: 2, name: /biaya sesi lanjutan/i })).toBeInTheDocument()

    // Fee < Rp100.000 requires a written reason; missing commitment & consent also block submission
    const feeInput = screen.getByRole('textbox', { name: /usulan biaya per sesi lanjutan/i })
    await user.type(feeInput, '50000')
    await user.click(screen.getByRole('button', { name: /daftar sesi gratis/i }))

    expect(await screen.findByText(/ceritakan singkat alasanmu/i)).toBeInTheDocument()
    expect(screen.getByText(/centang untuk melanjutkan/i)).toBeInTheDocument()
    expect(screen.getByText(/persetujuan diperlukan/i)).toBeInTheDocument()
    expect(submissions()).toHaveLength(0)

    // Fee >= Rp100.000 allows empty reason and updates the simulation table
    await user.clear(feeInput)
    await user.type(feeInput, '300000')

    await user.click(screen.getByText(/lihat perkiraan sesi-sesimu/i))
    const simTable = screen.getByRole('table')
    expect(within(simTable).getByText('Sesi 1')).toBeInTheDocument()
    expect(within(simTable).getByText('Gratis')).toBeInTheDocument()
    expect(within(simTable).getByText('Sesi 2–9')).toBeInTheDocument()
    expect(within(simTable).getByText('Rp300.000')).toBeInTheDocument()

    await user.click(screen.getByRole('checkbox', { name: /saya menyanggupi ketiga hal di atas/i }))
    await user.click(screen.getByRole('checkbox', { name: /saya setuju dihubungi/i }))
    await user.click(screen.getByRole('button', { name: /daftar sesi gratis/i }))

    await waitFor(() => expect(submissions()).toHaveLength(1))
    expect(screen.queryByText(/ceritakan singkat alasanmu/i)).not.toBeInTheDocument()
  })

  it('completes full 3-step submission and hands off to WhatsApp with plan details', async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 201, json: async () => ({ status: 'success' }) })
    const user = userEvent.setup()
    renderPage()

    await fillStep3AndSubmit(user, { fee: '300000', reason: 'Masih menyesuaikan budget bulanan.' })

    const link = await screen.findByRole('link', { name: /lanjut ke whatsapp/i })
    expect(link).toHaveAttribute('href', expect.stringContaining('https://wa.me/'))
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', expect.stringContaining('noopener'))

    const decoded = decodeURIComponent(link.getAttribute('href') ?? '')
    expect(decoded).toContain('Keluhan: Cemas / panik')
    expect(decoded).toContain('Tujuan: Bisa menghadapi presentasi tanpa panik.')
    expect(decoded).toContain('Perkiraan sesi lanjutan: 8 sesi')
    expect(decoded).toContain('Rp300.000')

    expect(submissions()).toHaveLength(1)
    const [url, init] = submissions()[0]
    expect(String(url)).toMatch(/\/api\/public\/free-session$/)
    expect(init.method).toBe('POST')
    expect(JSON.parse(String(init.body))).toEqual({
      eligible: 'baru',
      name: 'Nico Testerson',
      age: '24',
      gender: '',
      phone: '0812-3456-7890',
      email: 'nico@example.com',
      keluhan: 'cemas',
      keluhanDetail: '',
      agreed: true,
      website: '',
      plan: {
        intent: 'lanjut',
        goal: 'Bisa menghadapi presentasi tanpa panik.',
        sessions: 8,
        fee: 300000,
        reason: 'Masih menyesuaikan budget bulanan.',
        committed: true,
        lang: 'id',
      },
    })
  })

  it('shows a retryable message on Step 3 when the API is unreachable', async () => {
    fetchMock.mockRejectedValue(new Error('network down'))
    const user = userEvent.setup()
    renderPage()

    await fillStep3AndSubmit(user)

    expect(await screen.findByText(/formulir belum terkirim/i)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /lanjut ke whatsapp/i })).not.toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('button', { name: /daftar sesi gratis/i })).toBeEnabled())
  })

  it('announces duplicate registration (409) cleanly on Step 3', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 409,
      json: async () => ({
        status: 'error',
        code: 'already_registered',
        message: 'Nama / nomor telepon sudah terdaftar. Tim kami akan menghubungi kamu lewat WhatsApp.',
      }),
    })
    const user = userEvent.setup()
    renderPage()

    await fillStep3AndSubmit(user)

    expect(await screen.findByText(/nama \/ nomor telepon sudah terdaftar/i)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /lanjut ke whatsapp/i })).not.toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('button', { name: /daftar sesi gratis/i })).toBeEnabled())
  })

  it('surfaces the rate limit message (429) cleanly on Step 3', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 429,
      json: async () => ({
        status: 'error',
        message: 'Terlalu banyak percobaan. Coba lagi beberapa menit lagi.',
      }),
    })
    const user = userEvent.setup()
    renderPage()

    await fillStep3AndSubmit(user)

    const alert = await screen.findByText(/terlalu banyak percobaan/i)
    expect(within(alert.parentElement as HTMLElement).queryByRole('link')).not.toBeInTheDocument()
  })

  it('highlights the commitment checkbox with strong warning, focus, and submit-area reminder when left unchecked', async () => {
    const user = userEvent.setup()
    renderPage()

    await advanceToStep3(user)
    await user.type(screen.getByRole('textbox', { name: /usulan biaya per sesi lanjutan/i }), '300000')
    await user.click(screen.getByRole('checkbox', { name: /saya setuju dihubungi/i }))
    await user.click(screen.getByRole('button', { name: /daftar sesi gratis/i }))

    expect(submissions()).toHaveLength(0)

    const commitCheckbox = screen.getByRole('checkbox', { name: /saya menyanggupi ketiga hal di atas/i })
    expect(commitCheckbox).toHaveAttribute('aria-invalid', 'true')
    expect(commitCheckbox).toHaveAttribute('aria-describedby', 'commit-error')
    await waitFor(() => expect(commitCheckbox).toHaveFocus())

    const commitAlert = document.getElementById('commit-error')
    expect(commitAlert).not.toBeNull()
    expect(commitAlert).toHaveAttribute('role', 'alert')
    expect(commitAlert?.textContent).toMatch(/wajib dicentang/i)

    const submitReminder = screen.getByTestId('step3-submit-warning')
    expect(submitReminder).toHaveAttribute('role', 'alert')
    expect(submitReminder).toHaveTextContent(/saya menyanggupi ketiga hal di atas/i)

    await user.click(commitCheckbox)
    expect(commitCheckbox).toHaveAttribute('aria-invalid', 'false')
    expect(document.getElementById('commit-error')).toBeNull()
    expect(screen.queryByTestId('step3-submit-warning')).not.toBeInTheDocument()
  })

  it('renders the exact 4 gender options in Indonesian and English in order', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(screen.getByRole('radio', { name: /belum, ini pertama kali/i }))

    const genderSelect = document.getElementById('gender') as HTMLSelectElement
    expect(genderSelect).not.toBeNull()
    expect(Array.from(genderSelect.options).map((option) => option.textContent)).toEqual([
      'Tidak ingin menjawab',
      'Perempuan',
      'Laki-laki',
      'Lainnya',
    ])
    expect(Array.from(genderSelect.options).map((option) => option.value)).toEqual([
      '',
      'perempuan',
      'laki-laki',
      'lainnya',
    ])

    await user.click(screen.getByRole('button', { name: 'ENG' }))

    expect(Array.from(genderSelect.options).map((option) => option.textContent)).toEqual([
      'Prefer not to say',
      'Female',
      'Male',
      'Other',
    ])
  })

  it('omits "Apa kata riset?" from Step 3 "Mengapa tidak gratis seterusnya?" while keeping it in "Komitmenmu"', async () => {
    const user = userEvent.setup()
    renderPage()

    await advanceToStep3(user)

    const principleTitle = screen.getByText(/mengapa tidak gratis seterusnya\?/i)
    const principleCard = principleTitle.parentElement as HTMLElement
    expect(within(principleCard).queryByText(/apa kata riset\?/i)).not.toBeInTheDocument()
    expect(within(principleCard).queryByText(/yoken & berman/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/yoken & berman/i)).not.toBeInTheDocument()

    const commitHeading = screen.getByRole('heading', { level: 3, name: /komitmenmu/i })
    const commitCard = commitHeading.parentElement as HTMLElement
    expect(within(commitCard).getByText(/apa kata riset\?/i)).toBeInTheDocument()
  })

  it('hardens the hidden honeypot input against browser and password-manager autofill', () => {
    renderPage()

    const honeypot = document.querySelector<HTMLInputElement>('input[name="website"]')
    expect(honeypot).not.toBeNull()
    expect(honeypot).toHaveAttribute('readonly')
    expect(honeypot).toHaveAttribute('autocomplete', 'new-password')
    expect(honeypot).toHaveAttribute('data-lpignore', 'true')
    expect(honeypot).toHaveAttribute('data-1p-ignore', 'true')
    expect(honeypot).toHaveAttribute('data-form-type', 'other')
    expect(honeypot).toHaveAttribute('tabindex', '-1')
    expect(honeypot?.value).toBe('')
  })
})
