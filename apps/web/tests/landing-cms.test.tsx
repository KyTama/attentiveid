import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import {
  getDefaultLandingSection,
  testimonialKey,
  type ClientStoriesSection,
  type LandingContentMutation,
  type UserDto,
} from '@attentiveid/shared'
import { AppRoutes } from '../src/App'
import { AuthProvider } from '../src/features/auth/auth-context'
import i18n from '../src/i18n'
import {
  removeClientStoryItem,
  updateClientStoryItemPreservingHidden,
} from '../src/pages/dashboard/landing-cms/client-stories-helpers'

const adminUser: UserDto = {
  id: 'user-admin-001',
  email: 'admin@attentive.id',
  name: 'Admin User',
  role: 'admin',
  status: 'active',
  psychologistId: null,
  lastLoginAt: '2026-09-10T10:00:00Z',
  createdAt: '2026-09-01T00:00:00Z',
  updatedAt: '2026-09-10T10:00:00Z',
}

const localized = (value: string) => ({ id: `${value} ID`, en: `${value} EN` })
const repeater = (prefix: string) => Array.from({ length: 3 }, (_, position) => ({
  id: `${prefix}-${position}`,
  position,
  title: localized(`${prefix} title ${position}`),
  description: localized(`${prefix} description ${position}`),
}))
const validLandingContent = {
  sections: [
    { key: 'hero', visible: true, headline: localized('Hero'), description: localized('Hero desc'), primaryCta: localized('Start'), secondaryCta: localized('Explore'), items: repeater('metric') },
    { key: 'supportExplorer', visible: true, headline: localized('Support'), description: localized('Support desc'), items: repeater('support') },
    { key: 'carePromise', visible: true, headline: localized('Promise'), description: localized('Promise desc'), items: repeater('promise') },
    { key: 'featuredPsychologists', visible: true, headline: localized('Featured'), description: localized('Featured desc') },
    { key: 'careJourney', visible: true, headline: localized('Journey'), description: localized('Journey desc'), items: repeater('journey') },
    { key: 'clientStories', visible: true, headline: localized('Stories'), description: localized('Stories desc'), items: repeater('stories') },
    { key: 'consultationReassurance', visible: true, headline: localized('Reassurance'), description: localized('Reassurance desc'), sessionLabel: localized('Session'), price: localized('Price'), priceUnit: localized('Unit'), primaryCta: localized('Book') },
    { key: 'frequentlyAskedQuestions', visible: true, headline: localized('FAQ'), description: localized('FAQ desc'), items: repeater('faq') },
    { key: 'closingInvitation', visible: true, headline: localized('Closing'), description: localized('Closing desc'), primaryCta: localized('Contact'), contact: localized('WhatsApp') },
  ],
}

const WAIT_OPTS = { timeout: 5000 }
const TEST_TIMEOUT_MS = 15_000

describe('Landing & Testimonials CMS Page Components', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    await i18n.changeLanguage('en')
  })

  it('renders Landing Content Editor for admin user and requests capability token for Preview Draft', async () => {
    const mockOpenWindow = { opener: null as any, location: { href: '' }, close: vi.fn() }
    vi.spyOn(window, 'open').mockReturnValue(mockOpenWindow as any)

    const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url.endsWith('/api/auth/refresh')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ status: 'success', accessToken: 'valid.jwt.token', user: adminUser }),
        })
      }
      if (url.endsWith('/api/admin/landing/preview') && init?.method === 'POST') {
        return Promise.resolve({
          ok: true,
          json: async () => ({ status: 'success', capability: 'signed.preview.cap' }),
        })
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({ status: 'success', content: validLandingContent }),
      })
    })
    vi.stubGlobal('fetch', fetchMock)

    render(
      <MemoryRouter initialEntries={['/dashboard/landing']}>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>
    )

    await waitFor(() => {
      expect(screen.getByText('Landing Content Editor')).toBeDefined()
      expect(screen.getByText('Terbitkan ke Publik')).toBeDefined()
      expect(screen.getByText('Preview Draft ↗')).toBeDefined()
    }, WAIT_OPTS)

    fireEvent.click(screen.getByText('Preview Draft ↗'))
    await waitFor(() => {
      expect(mockOpenWindow.location.href).toBe('/preview/landing#capability=signed.preview.cap')
    }, WAIT_OPTS)
  }, TEST_TIMEOUT_MS)

  it('TestimonialsCmsPage publishes unwrapped LandingContentMutation payload directly (not wrapped in { content })', async () => {
    let publishBody: any = null
    let draftBody: any = null

    const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url.endsWith('/api/auth/refresh')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ status: 'success', accessToken: 'valid.jwt.token', user: adminUser }),
        })
      }
      if (url.endsWith('/api/admin/landing/draft') && init?.method === 'PUT') {
        draftBody = JSON.parse(String(init.body))
        return Promise.resolve({
          ok: true,
          json: async () => ({ status: 'success', revision: { content: draftBody } }),
        })
      }
      if (url.endsWith('/api/admin/landing/publish') && init?.method === 'POST') {
        publishBody = JSON.parse(String(init.body))
        return Promise.resolve({
          ok: true,
          json: async () => ({ status: 'success', revisionId: 'rev-pub-1', content: publishBody }),
        })
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({ status: 'success', content: validLandingContent }),
      })
    })
    vi.stubGlobal('fetch', fetchMock)

    render(
      <MemoryRouter initialEntries={['/dashboard/testimonials']}>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>
    )

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Client Testimonials' })).toBeDefined()
      expect(screen.getAllByText('stories title 0 ID').length).toBeGreaterThan(0)
      expect((screen.getByText('Save draft').closest('button') as HTMLButtonElement).disabled).toBe(false)
    }, WAIT_OPTS)

    fireEvent.click(screen.getByText('Save draft'))
    await waitFor(() => {
      expect(draftBody).not.toBeNull()
      expect(Array.isArray(draftBody.sections)).toBe(true)
      expect(draftBody.content).toBeUndefined()
    }, WAIT_OPTS)

    await waitFor(() => {
      expect((screen.getByText('Publish to homepage').closest('button') as HTMLButtonElement).disabled).toBe(false)
    }, WAIT_OPTS)

    fireEvent.click(screen.getByText('Publish to homepage'))
    const dialog = await screen.findByRole('dialog', undefined, WAIT_OPTS)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Yes, Publish Now' }))
    await waitFor(() => {
      expect(publishBody).not.toBeNull()
      expect(Array.isArray(publishBody.sections)).toBe(true)
      expect(publishBody.content).toBeUndefined()
    }, WAIT_OPTS)
  }, TEST_TIMEOUT_MS)

  it('LandingCmsPage auto-repairs duplicate item IDs and out-of-sequence positions before Save Draft', async () => {
    let savedDraftBody: any = null
    const dirtyContent = structuredClone(validLandingContent) as any
    dirtyContent.sections[5].items[1].id = dirtyContent.sections[5].items[0].id
    dirtyContent.sections[5].items[2].position = 99

    const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url.endsWith('/api/auth/refresh')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ status: 'success', accessToken: 'valid.jwt.token', user: adminUser }),
        })
      }
      if (url.endsWith('/api/admin/landing/draft') && init?.method === 'PUT') {
        savedDraftBody = JSON.parse(String(init.body))
        return Promise.resolve({
          ok: true,
          json: async () => ({ status: 'success', revision: { content: savedDraftBody } }),
        })
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({ status: 'success', content: dirtyContent }),
      })
    })
    vi.stubGlobal('fetch', fetchMock)

    render(
      <MemoryRouter initialEntries={['/dashboard/landing']}>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>
    )

    await waitFor(() => {
      expect(screen.getByText('Landing Content Editor')).toBeDefined()
    }, WAIT_OPTS)

    fireEvent.click(screen.getByText('Simpan Draft'))
    await waitFor(() => {
      expect(savedDraftBody).not.toBeNull()
      const stories = savedDraftBody.sections.find((s: any) => s.key === 'clientStories')
      expect(new Set(stories.items.map((i: any) => i.id)).size).toBe(stories.items.length)
      expect(stories.items.map((i: any) => i.position)).toEqual([0, 1, 2])
    }, WAIT_OPTS)
  }, TEST_TIMEOUT_MS)

  it('LandingCmsPage allows editing, adding, and removing Slide 3 steps and persists them on Save Draft', async () => {
    let savedDraftBody: {
      sections: Array<{
        key: string
        slideItems?: Array<{ steps?: Array<{ id: string; en: string }> }>
      }>
    } | null = null

    const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url.endsWith('/api/auth/refresh')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ status: 'success', accessToken: 'valid.jwt.token', user: adminUser }),
        })
      }
      if (url.endsWith('/api/admin/landing/draft') && init?.method === 'PUT') {
        savedDraftBody = JSON.parse(String(init.body))
        return Promise.resolve({
          ok: true,
          json: async () => ({ status: 'success', revision: { content: savedDraftBody } }),
        })
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({ status: 'success', content: validLandingContent }),
      })
    })
    vi.stubGlobal('fetch', fetchMock)

    render(
      <MemoryRouter initialEntries={['/dashboard/landing']}>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>
    )

    await waitFor(() => {
      expect(screen.getByText('Landing Content Editor')).toBeDefined()
    }, WAIT_OPTS)

    // Navigate to Hero Slides sub-tab, then select Slide 03 in the slide selector tabs
    fireEvent.click(screen.getByRole('tab', { name: /^Slides$/i }))
    fireEvent.click(screen.getAllByRole('button', { name: /03\s+Big 10 \+ sesi gratis/i })[0])

    const step1IdInput = (await screen.findByLabelText('Teks Langkah 01 (ID)', undefined, WAIT_OPTS)) as HTMLInputElement
    const step1EnInput = screen.getByLabelText('Step 01 Label (EN)') as HTMLInputElement
    expect(step1IdInput.value).toBe('Ikuti Tes Big 10')
    expect(step1EnInput.value).toBe('Take the Big 10')

    // Edit step 1 ID & EN
    fireEvent.change(step1IdInput, {
      target: { value: 'Latihan fokus 30 detik' },
    })
    fireEvent.change(step1EnInput, {
      target: { value: 'Try the 30-second focus demo' },
    })

    // Remove step 3 and add a new step
    fireEvent.click(screen.getByRole('button', { name: 'Hapus langkah 3' }))
    expect(screen.queryByLabelText('Teks Langkah 03 (ID)')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: /Tambah Langkah/i }))
    fireEvent.change(screen.getByLabelText('Teks Langkah 03 (ID)'), { target: { value: 'Lihat skor demo' } })
    fireEvent.change(screen.getByLabelText('Step 03 Label (EN)'), { target: { value: 'See demo score' } })

    fireEvent.click(screen.getByText('Simpan Draft'))
    await waitFor(() => {
      expect(savedDraftBody).not.toBeNull()
      const hero = savedDraftBody?.sections.find((s) => s.key === 'hero')
      expect(hero?.slideItems?.[2]?.steps).toEqual([
        { id: 'Latihan fokus 30 detik', en: 'Try the 30-second focus demo' },
        { id: 'Dapatkan Tipe Attentive', en: 'Get your Attentive Type' },
        { id: 'Lihat skor demo', en: 'See demo score' },
      ])
    }, WAIT_OPTS)

    // Also verify deleting all steps down to 0 persists empty steps array
    fireEvent.click(screen.getByRole('button', { name: 'Hapus langkah 3' }))
    fireEvent.click(screen.getByRole('button', { name: 'Hapus langkah 2' }))
    fireEvent.click(screen.getByRole('button', { name: 'Hapus langkah 1' }))
    expect(screen.getByText(/Belum ada kartu langkah/i)).toBeDefined()

    savedDraftBody = null
    fireEvent.click(screen.getByText('Simpan Draft'))
    await waitFor(() => {
      expect(savedDraftBody).not.toBeNull()
      const hero = savedDraftBody?.sections.find((s) => s.key === 'hero')
      expect(hero?.slideItems?.[2]?.steps).toEqual([])
    }, WAIT_OPTS)
  }, TEST_TIMEOUT_MS)

  it('supports Hero 4 sub-tabs, bidirectional LivePreviewFrame slide sync, and OurLocations live preview editing', async () => {
    await i18n.changeLanguage('id')
    const initialContent: LandingContentMutation = {
      sections: [
        ...validLandingContent.sections.slice(0, 9),
        getDefaultLandingSection('ourLocations'),
      ] as unknown as LandingContentMutation['sections'],
    }

    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.endsWith('/api/auth/refresh')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ status: 'success', accessToken: 'valid.jwt.token', user: adminUser }),
        })
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({ status: 'success', content: initialContent }),
      })
    })
    vi.stubGlobal('fetch', fetchMock)

    render(
      <MemoryRouter initialEntries={['/dashboard/landing']}>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>,
    )

    await waitFor(() => {
      expect(screen.getByText('Landing Content Editor')).toBeDefined()
    }, WAIT_OPTS)

    // 1. Verify all 4 Hero sub-tabs switch cleanly
    expect(screen.getByRole('tab', { name: 'Copy & CTA' })).toHaveAttribute('aria-selected', 'true')
    fireEvent.click(screen.getByRole('tab', { name: 'Campaign Cards' }))
    expect(screen.getByText('Kartu Program Unggulan')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: 'Trust Metrics' }))
    expect(screen.getByText('Metrik Kepercayaan (Trust Metrics)')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: 'Slides' }))

    // 2. Bidirectional slide sync: clicking Slide 02 in editor updates LivePreviewFrame, and clicking Slide 04 in preview updates editor
    fireEvent.click(screen.getByRole('button', { name: /02\s+Taman & anabul/i }))
    const previewFrame = screen.getByTestId('live-preview-frame')
    await waitFor(() => {
      expect(within(previewFrame).getByText(/Masuk saja/i)).toBeInTheDocument()
    }, WAIT_OPTS)

    const previewSlide4Tab = within(previewFrame).getByRole('tab', { name: /Ringkasan riset/i })
    fireEvent.click(previewSlide4Tab)
    await waitFor(() => {
      const slide4Btn = screen.getByRole('button', { name: /04\s+Ringkasan riset/i })
      expect(slide4Btn).toHaveAttribute('aria-pressed', 'true')
    }, WAIT_OPTS)

    // 3. Switch to OurLocations section in LandingSectionNav and edit first branch name -> reflects in LivePreviewFrame
    fireEvent.click(screen.getByRole('button', { name: /08\s+Lokasi Praktik & Cabang/i }))
    const branchNameInput = document.querySelector<HTMLInputElement>(
      '[data-cms-field="ourLocations.branches.0.name.id"]',
    )
    expect(branchNameInput).not.toBeNull()
    fireEvent.change(branchNameInput!, { target: { value: 'Attentive Jakarta Flagship' } })

    await waitFor(() => {
      expect(within(previewFrame).getByText('Attentive Jakarta Flagship')).toBeInTheDocument()
    }, WAIT_OPTS)
  }, TEST_TIMEOUT_MS)

  it('persists sectionOrder reordering on Save Draft and shows changed summary in Publish dialog', async () => {
    await i18n.changeLanguage('id')
    let savedDraftBody: LandingContentMutation | null = null
    let publishedBody: LandingContentMutation | null = null

    const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url.endsWith('/api/auth/refresh')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ status: 'success', accessToken: 'valid.jwt.token', user: adminUser }),
        })
      }
      if (url.endsWith('/api/admin/landing/draft') && init?.method === 'PUT') {
        savedDraftBody = JSON.parse(String(init.body))
        return Promise.resolve({
          ok: true,
          json: async () => ({ status: 'success', revision: { content: savedDraftBody } }),
        })
      }
      if (url.endsWith('/api/admin/landing/publish') && init?.method === 'POST') {
        publishedBody = JSON.parse(String(init.body))
        return Promise.resolve({
          ok: true,
          json: async () => ({ status: 'success', content: publishedBody }),
        })
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({ status: 'success', content: validLandingContent }),
      })
    })
    vi.stubGlobal('fetch', fetchMock)

    render(
      <MemoryRouter initialEntries={['/dashboard/landing']}>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>,
    )

    await waitFor(() => {
      expect(screen.getByText('Landing Content Editor')).toBeDefined()
    }, WAIT_OPTS)

    // Move "Area Layanan & Dukungan" up before Hero
    fireEvent.click(
      screen.getByRole('button', { name: 'Naikkan section Area Layanan & Dukungan' }),
    )

    // Save Draft and verify sectionOrder starts with supportExplorer
    fireEvent.click(screen.getByText('Simpan Draft'))
    await waitFor(() => {
      expect(savedDraftBody).not.toBeNull()
      expect(savedDraftBody?.sectionOrder?.[0]).toBe('supportExplorer')
      expect(savedDraftBody?.sectionOrder?.[1]).toBe('hero')
    }, WAIT_OPTS)

    // Edit Hero headline, then click Terbitkan ke Publik -> verify CmsConfirmDialog summary lists Hero
    const heroHeadlineId = document.querySelector<HTMLInputElement>(
      '[data-cms-field="hero.headline.id"]',
    )!
    fireEvent.change(heroHeadlineId, { target: { value: 'Hero Baru Siap Tayang' } })

    fireEvent.click(screen.getByText('Terbitkan ke Publik'))
    const dialog = await screen.findByRole('dialog', undefined, WAIT_OPTS)
    expect(within(dialog).getByText('Terbitkan Perubahan ke Halaman Publik?')).toBeInTheDocument()
    expect(within(dialog).getByText('Hero & Visual Carousel')).toBeInTheDocument()

    fireEvent.click(within(dialog).getByRole('button', { name: 'Ya, Terbitkan Sekarang' }))
    await waitFor(() => {
      expect(publishedBody).not.toBeNull()
      expect(publishedBody?.sections[0]?.headline.id).toBe('Hero Baru Siap Tayang')
    }, WAIT_OPTS)
  }, TEST_TIMEOUT_MS)

  it('supports Layer 1 Undo (Cmd+Z), Layer 2 Per-Section Revert, and Layer 3 Revision History preview & in-place restore', async () => {
    await i18n.changeLanguage('id')
    const rev1Id = '11111111-1111-4111-8111-111111111111'
    const rev1Content: LandingContentMutation = {
      sections: [
        {
          ...(validLandingContent.sections[0] as any),
          headline: { id: 'Hero Revisi 1 ID', en: 'Hero Revision 1 EN' },
        },
        ...(validLandingContent.sections.slice(1) as any),
        getDefaultLandingSection('ourLocations'),
      ] as unknown as LandingContentMutation['sections'],
    }

    const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url.endsWith('/api/auth/refresh')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ status: 'success', accessToken: 'valid.jwt.token', user: adminUser }),
        })
      }
      if (url.endsWith('/api/admin/landing/history')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            status: 'success',
            data: {
              versions: [
                {
                  id: rev1Id,
                  number: 1,
                  publishedAt: '2026-09-01T10:00:00.000Z',
                  current: false,
                },
              ],
              schedules: [],
            },
          }),
        })
      }
      if (url.endsWith(`/api/admin/landing/history/${rev1Id}`)) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            status: 'success',
            data: { content: rev1Content },
          }),
        })
      }
      if (
        url.endsWith(`/api/admin/landing/history/${rev1Id}/restore`) &&
        init?.method === 'POST'
      ) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            status: 'success',
            data: { content: rev1Content },
          }),
        })
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({ status: 'success', content: validLandingContent }),
      })
    })
    vi.stubGlobal('fetch', fetchMock)

    render(
      <MemoryRouter initialEntries={['/dashboard/landing']}>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>,
    )

    await waitFor(() => {
      expect(screen.getByText('Landing Content Editor')).toBeDefined()
    }, WAIT_OPTS)

    // Layer 1: Edit Hero headline, then Cmd+Z undo
    const heroHeadlineId = document.querySelector<HTMLInputElement>(
      '[data-cms-field="hero.headline.id"]',
    )!
    fireEvent.change(heroHeadlineId, { target: { value: 'Temporary Typo' } })
    expect(heroHeadlineId.value).toBe('Temporary Typo')

    fireEvent.keyDown(window, { key: 'z', metaKey: true, cancelable: true })
    expect(
      document.querySelector<HTMLInputElement>('[data-cms-field="hero.headline.id"]')!.value,
    ).toBe('Hero ID')

    // Layer 2: Edit both Hero and FAQ, then Revert ONLY Hero -> FAQ edit remains intact!
    fireEvent.change(
      document.querySelector<HTMLInputElement>('[data-cms-field="hero.headline.id"]')!,
      { target: { value: 'Changed Hero' } },
    )
    fireEvent.click(screen.getByRole('button', { name: /09\s+Tanya Jawab \(FAQ\)/i }))
    fireEvent.change(
      document.querySelector<HTMLInputElement>('[data-cms-field="frequentlyAskedQuestions.headline.id"]')!,
      { target: { value: 'FAQ Diubah' } },
    )

    fireEvent.click(screen.getByRole('button', { name: /01\s+Hero & Visual Carousel/i }))
    fireEvent.click(screen.getByRole('button', { name: 'Kembalikan Section Ini' }))
    expect(
      document.querySelector<HTMLInputElement>('[data-cms-field="hero.headline.id"]')!.value,
    ).toBe('Hero ID')

    fireEvent.click(screen.getByRole('button', { name: /09\s+Tanya Jawab \(FAQ\)/i }))
    expect(
      document.querySelector<HTMLInputElement>('[data-cms-field="frequentlyAskedQuestions.headline.id"]')!.value,
    ).toBe('FAQ Diubah')

    // Layer 3: Open Revision Drawer -> Preview v1 -> Restore as Draft in-place
    fireEvent.click(screen.getByRole('button', { name: /Riwayat/i }))
    expect(await screen.findByText('Revisi v1', undefined, WAIT_OPTS)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Pratinjau' }))
    await waitFor(() => {
      expect(screen.getByText('Pratinjau Revisi v1')).toBeInTheDocument()
    }, WAIT_OPTS)

    fireEvent.click(screen.getByRole('button', { name: 'Muat ke Editor sebagai Draf' }))
    const confirmDialog = await screen.findByRole('dialog', undefined, WAIT_OPTS)
    fireEvent.click(within(confirmDialog).getByRole('button', { name: 'Muat sebagai Draf' }))

    await waitFor(() => {
      expect(
        screen.getByText(/Revisi berhasil dimuat ke editor tanpa reload halaman/i),
      ).toBeInTheDocument()
    }, WAIT_OPTS)
    fireEvent.click(screen.getByRole('button', { name: /01\s+Hero & Visual Carousel/i }))
    expect(
      document.querySelector<HTMLInputElement>('[data-cms-field="hero.headline.id"]')!.value,
    ).toBe('Hero Revisi 1 ID')
  }, TEST_TIMEOUT_MS)

  it('auto-switches to invalid section/sub-tab and maps inline validation error when Save Draft has empty required fields', async () => {
    await i18n.changeLanguage('id')
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.endsWith('/api/auth/refresh')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ status: 'success', accessToken: 'valid.jwt.token', user: adminUser }),
        })
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({ status: 'success', content: validLandingContent }),
      })
    })
    vi.stubGlobal('fetch', fetchMock)

    render(
      <MemoryRouter initialEntries={['/dashboard/landing']}>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>,
    )

    await waitFor(() => {
      expect(screen.getByText('Landing Content Editor')).toBeDefined()
    }, WAIT_OPTS)

    // Clear both ID and EN of Hero Slide 2 headline, then navigate away to FAQ section
    fireEvent.click(screen.getByRole('tab', { name: 'Slides' }))
    fireEvent.click(screen.getByRole('button', { name: /02\s+Taman & anabul/i }))
    fireEvent.change(
      document.querySelector<HTMLInputElement>('[data-cms-field="hero.slideItems.1.headline.id"]')!,
      { target: { value: '' } },
    )
    fireEvent.change(
      document.querySelector<HTMLInputElement>('[data-cms-field="hero.slideItems.1.headline.en"]')!,
      { target: { value: '' } },
    )
    fireEvent.click(screen.getByRole('button', { name: /01\s+Praktik kami/i }))
    fireEvent.click(screen.getByRole('tab', { name: 'Copy & CTA' }))

    fireEvent.click(screen.getByRole('button', { name: /09\s+Tanya Jawab \(FAQ\)/i }))
    expect(screen.getByRole('heading', { name: 'Tanya Jawab (FAQ)' })).toBeInTheDocument()

    // Click Simpan Draft -> should block network PUT, auto-switch back to Hero -> Slides, and show inline validation alert
    fireEvent.click(screen.getByText('Simpan Draft'))
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Hero & Visual Carousel' })).toBeInTheDocument()
      expect(screen.getByRole('tab', { name: /Slides/i })).toHaveAttribute('aria-selected', 'true')
      expect(screen.getByRole('button', { name: /02\s+Taman & anabul/i })).toHaveAttribute('aria-pressed', 'true')
      expect(screen.getByText(/masalah validasi perlu diperbaiki/i)).toBeInTheDocument()
    }, WAIT_OPTS)
    expect(
      fetchMock.mock.calls.some(([url]) => String(url).endsWith('/api/admin/landing/draft')),
    ).toBe(false)
  }, TEST_TIMEOUT_MS)

  it('ClientStoriesEditor preserves hiddenKeys across title & quote edits, enforces 3-visible floor, and prunes removed hidden key', async () => {
    await i18n.changeLanguage('en')
    let savedDraftBody: LandingContentMutation | null = null

    const fourStories = Array.from({ length: 4 }, (_, position) => ({
      id: `stories-${position}`,
      position,
      title: localized(`stories title ${position}`),
      description: localized(`stories description ${position}`),
    }))
    const initialHiddenKey = testimonialKey(fourStories[3]!)
    const seededContent: LandingContentMutation = {
      sections: validLandingContent.sections.map((section) =>
        section.key === 'clientStories'
          ? {
              ...section,
              display: {
                homepageCount: 6,
                hiddenKeys: [initialHiddenKey],
              },
              items: fourStories,
            }
          : section,
      ) as LandingContentMutation['sections'],
    }

    const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url.endsWith('/api/auth/refresh')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ status: 'success', accessToken: 'valid.jwt.token', user: adminUser }),
        })
      }
      if (url.endsWith('/api/admin/landing/draft') && init?.method === 'PUT') {
        savedDraftBody = JSON.parse(String(init.body))
        return Promise.resolve({
          ok: true,
          json: async () => ({ status: 'success', revision: { content: savedDraftBody } }),
        })
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({ status: 'success', content: seededContent }),
      })
    })
    vi.stubGlobal('fetch', fetchMock)

    render(
      <MemoryRouter initialEntries={['/dashboard/landing']}>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>,
    )

    await waitFor(() => {
      expect(screen.getByText('Landing Content Editor')).toBeInTheDocument()
    }, WAIT_OPTS)

    // Navigate to Client Stories section
    fireEvent.click(screen.getByRole('button', { name: /06\s+Client Stories/i }))
    expect(screen.getByRole('heading', { name: 'Client Stories' })).toBeInTheDocument()

    // With 3 visible and 1 hidden, hiding any visible item must be disabled, while un-hiding the hidden item stays enabled
    const visibleSwitch0 = screen.getByRole('switch', { name: 'Show testimonial stories title 0 ID' })
    const visibleSwitch1 = screen.getByRole('switch', { name: 'Show testimonial stories title 1 ID' })
    const visibleSwitch2 = screen.getByRole('switch', { name: 'Show testimonial stories title 2 ID' })
    const hiddenSwitch3 = screen.getByRole('switch', { name: 'Show testimonial stories title 3 ID' })

    expect(visibleSwitch0).toHaveAttribute('aria-checked', 'true')
    expect(visibleSwitch0).toBeDisabled()
    expect(visibleSwitch1).toBeDisabled()
    expect(visibleSwitch2).toBeDisabled()
    expect(hiddenSwitch3).toHaveAttribute('aria-checked', 'false')
    expect(hiddenSwitch3).not.toBeDisabled()

    // Clicking disabled visible switch keeps it visible
    fireEvent.click(visibleSwitch0)
    expect(visibleSwitch0).toHaveAttribute('aria-checked', 'true')

    // Edit the hidden story's Indonesian title and quote
    const editedTitleId = 'Klien Anonim Diubah'
    const editedQuoteId = 'Kutipan ulasan tersembunyi yang sudah disunting.'

    fireEvent.change(
      document.querySelector<HTMLInputElement>('[data-cms-field="clientStories.items.3.title.id"]')!,
      { target: { value: editedTitleId } },
    )
    fireEvent.change(
      document.querySelector<HTMLTextAreaElement>('[data-cms-field="clientStories.items.3.description.id"]')!,
      { target: { value: editedQuoteId } },
    )

    // Hidden story must remain hidden after editing
    const updatedHiddenSwitch3 = screen.getByRole('switch', {
      name: `Show testimonial ${editedTitleId}`,
    })
    expect(updatedHiddenSwitch3).toHaveAttribute('aria-checked', 'false')

    // Save draft and verify sections[5].display.hiddenKeys contains the remapped key
    fireEvent.click(screen.getByText('Simpan Draft'))
    await waitFor(() => {
      expect(savedDraftBody).not.toBeNull()
    }, WAIT_OPTS)

    const expectedRemappedKey = testimonialKey({
      title: { id: editedTitleId },
      description: { id: editedQuoteId },
    })
    const savedStoriesBeforeRemove = savedDraftBody!.sections[5] as ClientStoriesSection
    expect(savedStoriesBeforeRemove.key).toBe('clientStories')
    expect(savedStoriesBeforeRemove.display?.hiddenKeys).toEqual([expectedRemappedKey])
    expect(savedStoriesBeforeRemove.display?.hiddenKeys).not.toContain(initialHiddenKey)

    // Remove the hidden 4th item -> prunes its key from hiddenKeys and locks repeater at min 3 items
    fireEvent.click(screen.getByRole('button', { name: 'Remove item 4' }))
    const removeDialog = await screen.findByRole('dialog', undefined, WAIT_OPTS)
    fireEvent.click(within(removeDialog).getByRole('button', { name: 'Remove Item' }))

    expect(screen.getByRole('button', { name: 'Remove item 1' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Remove item 2' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Remove item 3' })).toBeDisabled()

    savedDraftBody = null
    fireEvent.click(screen.getByText('Simpan Draft'))
    await waitFor(() => {
      expect(savedDraftBody).not.toBeNull()
    }, WAIT_OPTS)
    const savedStoriesAfterRemove = savedDraftBody!.sections[5] as ClientStoriesSection
    expect(savedStoriesAfterRemove.items).toHaveLength(3)
    expect(savedStoriesAfterRemove.display?.hiddenKeys).toEqual([])
  }, TEST_TIMEOUT_MS)

  it('client-stories helpers deduplicate remapped hiddenKeys and preserve duplicate keys on remove', () => {
    const baseItems = Array.from({ length: 4 }, (_, position) => ({
      id: `story-${position}`,
      position,
      title: localized(`Title ${position}`),
      description: localized(`Quote ${position}`),
    }))
    // Make item 3 a duplicate of item 2
    baseItems[3] = {
      ...baseItems[3]!,
      title: { ...baseItems[2]!.title },
      description: { ...baseItems[2]!.description },
    }
    const key0 = testimonialKey(baseItems[0]!)
    const dupKey = testimonialKey(baseItems[2]!)

    const section: ClientStoriesSection = {
      key: 'clientStories',
      visible: true,
      headline: localized('Stories'),
      description: localized('Stories desc'),
      display: {
        homepageCount: 6,
        hiddenKeys: [key0, dupKey],
      },
      items: baseItems,
    }

    // Editing item 0 to match dupKey deduplicates hiddenKeys
    const edited = updateClientStoryItemPreservingHidden(section, 0, () => ({
      ...baseItems[0]!,
      title: { ...baseItems[2]!.title },
      description: { ...baseItems[2]!.description },
    }))
    expect(edited.display?.hiddenKeys).toEqual([dupKey])

    // Removing item 3 (duplicate) preserves dupKey because item 2 still shares it
    const afterRemovingDup = removeClientStoryItem(section, 3)
    expect(afterRemovingDup.items.map((item) => item.position)).toEqual([0, 1, 2])
    expect(afterRemovingDup.display?.hiddenKeys).toEqual([key0, dupKey])

    // Attempting to remove below min (3 items) is a no-op
    const blocked = removeClientStoryItem(afterRemovingDup, 0)
    expect(blocked).toBe(afterRemovingDup)
  })
})
