import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { validateLandingContentMutation, type UserDto } from '@attentiveid/shared'
import { AppRoutes } from '../src/App'
import { AuthProvider } from '../src/features/auth/auth-context'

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

describe('Landing & Testimonials CMS Page Components', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
  })

  afterEach(() => {
    vi.restoreAllMocks()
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
    })

    fireEvent.click(screen.getByText('Preview Draft ↗'))
    await waitFor(() => {
      expect(mockOpenWindow.location.href).toBe('/preview/landing#capability=signed.preview.cap')
    })
  })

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
    })

    fireEvent.click(screen.getByText('Save draft'))
    await waitFor(() => {
      expect(draftBody).not.toBeNull()
      expect(Array.isArray(draftBody.sections)).toBe(true)
      expect(draftBody.content).toBeUndefined()
    })

    await waitFor(() => {
      expect((screen.getByText('Publish to homepage').closest('button') as HTMLButtonElement).disabled).toBe(false)
    })

    fireEvent.click(screen.getByText('Publish to homepage'))
    await waitFor(() => {
      expect(publishBody).not.toBeNull()
      expect(Array.isArray(publishBody.sections)).toBe(true)
      expect(publishBody.content).toBeUndefined()
    })
  })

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
    })

    fireEvent.click(screen.getByText('Simpan Draft'))
    await waitFor(() => {
      expect(savedDraftBody).not.toBeNull()
      const stories = savedDraftBody.sections.find((s: any) => s.key === 'clientStories')
      expect(new Set(stories.items.map((i: any) => i.id)).size).toBe(stories.items.length)
      expect(stories.items.map((i: any) => i.position)).toEqual([0, 1, 2])
    })
  })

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
    })

    // Select Slide 03 in the slide selector tabs
    fireEvent.click(screen.getAllByRole('button', { name: /03\s+Big 10 \+ sesi gratis/i })[0])

    const step1IdInput = (await screen.findByLabelText('Teks Langkah 01 (ID)')) as HTMLInputElement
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
    })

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
    })
  })

  it('LandingCmsPage allows reordering hero slides and changing slide icons and persists them on Save Draft', async () => {
    let savedDraftBody: {
      sections: Array<{
        key: string
        slideItems?: Array<{ id: string; detailIcon?: string; pillIcon?: string }>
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
    })

    // Open the searchable visual icon picker, search "waktu", and choose "Jam / Durasi" (clock)
    const iconTrigger = screen.getByRole('button', { name: 'Ikon baris info slide 1' })
    expect(iconTrigger.textContent).toContain('Pin Lokasi')
    fireEvent.click(iconTrigger)
    const searchInput = screen.getByPlaceholderText(/Cari ikon/i)
    fireEvent.change(searchInput, { target: { value: 'waktu' } })
    fireEvent.click(screen.getByRole('button', { name: 'Jam / Durasi' }))
    expect(iconTrigger.textContent).toContain('Jam / Durasi')
    expect(screen.getByTestId('hero-detail-icon').getAttribute('data-icon')).toBe('clock')

    // Move Slide 1 to the right (now Slide 2)
    fireEvent.click(screen.getByRole('button', { name: 'Geser slide ke kanan' }))

    fireEvent.click(screen.getByText('Simpan Draft'))
    await waitFor(() => {
      expect(savedDraftBody).not.toBeNull()
      const hero = savedDraftBody?.sections.find((s) => s.key === 'hero')
      expect(hero?.slideItems?.map((item) => item.id)).toEqual([
        'hero-slide-2',
        'hero-slide-1',
        'hero-slide-3',
        'hero-slide-4',
        'hero-slide-5',
      ])
      expect(hero?.slideItems?.[1]?.detailIcon).toBe('clock')
    })
  })

  it('LandingCmsPage uploads Slide 1 .mp4 highlight video, renders <video> in manager & simulator, and persists schema-valid draft', async () => {
    const originalCreateObjectURL = URL.createObjectURL
    const originalRevokeObjectURL = URL.revokeObjectURL
    const createSpy = vi.fn(() => 'blob:slide-video-preview')
    const revokeSpy = vi.fn()
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createSpy, writable: true })
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revokeSpy, writable: true })

    try {
      let savedDraftBody: any = null
      let uploadHighlightCalls = 0

      const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
        if (url.endsWith('/api/auth/refresh')) {
          return Promise.resolve({
            ok: true,
            json: async () => ({ status: 'success', accessToken: 'valid.jwt.token', user: adminUser }),
          })
        }
        if (url.endsWith('/api/admin/landing/upload-highlight-media') && init?.method === 'POST') {
          uploadHighlightCalls += 1
          const isSecond = uploadHighlightCalls > 1
          return Promise.resolve({
            ok: true,
            json: async () => ({
              status: 'uploaded',
              message: 'Uploaded',
              media: {
                id: isSecond ? 'media-vid-2' : 'media-vid-1',
                reference: isSecond
                  ? 'media/landing/hero-slide-1-en.webm'
                  : 'media/landing/hero-slide-1-clip.mp4',
                width: 1280,
                height: 720,
                kind: 'video',
                mimeType: isSecond ? 'video/webm' : 'video/mp4',
                alt: { id: 'Video Slide 1', en: 'Hero Slide 1' },
              },
            }),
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

      const { container } = render(
        <MemoryRouter initialEntries={['/dashboard/landing']}>
          <AuthProvider>
            <AppRoutes />
          </AuthProvider>
        </MemoryRouter>
      )

      await waitFor(() => {
        expect(screen.getByText('Landing Content Editor')).toBeDefined()
      })

      const slideInput = container.querySelector('#hero-slide-0-input') as HTMLInputElement
      expect(slideInput).not.toBeNull()
      expect(slideInput.getAttribute('accept')).toContain('video/mp4')
      expect(slideInput.getAttribute('accept')).toContain('video/webm')

      const mp4File = new File(['lightweight-mp4'], 'highlight.mp4', { type: 'video/mp4' })
      fireEvent.change(slideInput, { target: { files: [mp4File] } })

      await waitFor(() => {
        expect(uploadHighlightCalls).toBe(1)
        expect(screen.getByText('Video untuk Slide #1 berhasil diperbarui!')).toBeDefined()
      })

      // Renders <video> in Slide Media Manager card AND HeroSlidePreview Live Simulator
      const managerVideo = screen.getByLabelText('Slide 1 Video Preview') as HTMLVideoElement
      expect(managerVideo.tagName).toBe('VIDEO')
      expect(managerVideo.getAttribute('src')).toBe('/media/landing/hero-slide-1-clip.mp4')
      expect(managerVideo.getAttribute('width')).toBe('1280')
      expect(managerVideo.getAttribute('height')).toBe('720')

      const simulator = screen.getByTestId('hero-slide-preview')
      const simulatorVideo = simulator.querySelector('video[src="/media/landing/hero-slide-1-clip.mp4"]') as HTMLVideoElement | null
      expect(simulatorVideo).not.toBeNull()

      // Upload English .webm via HeroSlideElementsEditor
      const enInput = screen.getByLabelText('Unggah foto / video English') as HTMLInputElement
      const webmFile = new File(['lightweight-webm'], 'highlight-en.webm', { type: 'video/webm' })
      fireEvent.change(enInput, { target: { files: [webmFile] } })

      await waitFor(() => {
        expect(uploadHighlightCalls).toBe(2)
        expect(container.querySelector('video[src="/media/landing/hero-slide-1-en.webm"]')).not.toBeNull()
      })

      fireEvent.click(screen.getByText('Simpan Draft'))
      await waitFor(() => {
        expect(savedDraftBody).not.toBeNull()
      })

      expect(validateLandingContentMutation(savedDraftBody)).toBe(true)
      const hero = savedDraftBody.sections.find((s: any) => s.key === 'hero')
      expect(hero.slideItems[0].media.reference).toBe('media/landing/hero-slide-1-clip.mp4')
      expect(hero.slideItems[0].media.id).toBeUndefined()
      expect(hero.slideItems[0].media.kind).toBeUndefined()
      expect(hero.slideItems[0].media.mimeType).toBeUndefined()
      expect(hero.slideItems[0].mediaEn.reference).toBe('media/landing/hero-slide-1-en.webm')
      expect(hero.slideItems[0].mediaEn.id).toBeUndefined()
      expect(revokeSpy).toHaveBeenCalled()
    } finally {
      Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: originalCreateObjectURL, writable: true })
      Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: originalRevokeObjectURL, writable: true })
    }
  })

  it('LandingCmsPage rejects oversized (> 16 MB) .mp4 video before making any upload request', async () => {
    let uploadHighlightCalls = 0

    const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url.endsWith('/api/auth/refresh')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ status: 'success', accessToken: 'valid.jwt.token', user: adminUser }),
        })
      }
      if (url.endsWith('/api/admin/landing/upload-highlight-media') && init?.method === 'POST') {
        uploadHighlightCalls += 1
        return Promise.resolve({ ok: true, json: async () => ({ status: 'uploaded' }) })
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({ status: 'success', content: validLandingContent }),
      })
    })
    vi.stubGlobal('fetch', fetchMock)

    const { container } = render(
      <MemoryRouter initialEntries={['/dashboard/landing']}>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>
    )

    await waitFor(() => {
      expect(screen.getByText('Landing Content Editor')).toBeDefined()
    })

    const slideInput = container.querySelector('#hero-slide-0-input') as HTMLInputElement
    const oversizedMp4 = new File([new Uint8Array(17 * 1024 * 1024)], 'too-big.mp4', { type: 'video/mp4' })
    fireEvent.change(slideInput, { target: { files: [oversizedMp4] } })

    await waitFor(() => {
      expect(screen.getByText(/melebihi batas maksimal 16 MB/i)).toBeDefined()
    })
    expect(uploadHighlightCalls).toBe(0)
  })

  it('LandingCmsPage uploads 12 MB .mp4 video cleanly and displays soft mobile 4G tip in success banner', async () => {
    const originalCreateObjectURL = URL.createObjectURL
    const originalRevokeObjectURL = URL.revokeObjectURL
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn(() => 'blob:slide-12mb'), writable: true })
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn(), writable: true })

    try {
      let uploadHighlightCalls = 0
      const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
        if (url.endsWith('/api/auth/refresh')) {
          return Promise.resolve({
            ok: true,
            json: async () => ({ status: 'success', accessToken: 'valid.jwt.token', user: adminUser }),
          })
        }
        if (url.endsWith('/api/admin/landing/upload-highlight-media') && init?.method === 'POST') {
          uploadHighlightCalls += 1
          return Promise.resolve({
            ok: true,
            json: async () => ({
              status: 'uploaded',
              message: 'Uploaded',
              media: {
                id: 'media-vid-12mb',
                reference: 'media/landing/hero-slide-1-12mb.mp4',
                width: 1280,
                height: 720,
                kind: 'video',
                mimeType: 'video/mp4',
                alt: { id: 'Video Slide 1', en: 'Hero Slide 1' },
              },
            }),
          })
        }
        return Promise.resolve({
          ok: true,
          json: async () => ({ status: 'success', content: validLandingContent }),
        })
      })
      vi.stubGlobal('fetch', fetchMock)

      const { container } = render(
        <MemoryRouter initialEntries={['/dashboard/landing']}>
          <AuthProvider>
            <AppRoutes />
          </AuthProvider>
        </MemoryRouter>
      )

      await waitFor(() => {
        expect(screen.getByText('Landing Content Editor')).toBeDefined()
      })

      const slideInput = container.querySelector('#hero-slide-0-input') as HTMLInputElement
      const mediumMp4 = new File([new Uint8Array(12 * 1024 * 1024)], 'medium.mp4', { type: 'video/mp4' })
      fireEvent.change(slideInput, { target: { files: [mediumMp4] } })

      await waitFor(() => {
        expect(uploadHighlightCalls).toBe(1)
        expect(screen.getByText(/Video untuk Slide #1 berhasil diperbarui! Tip: ukuran video \(12\.0 MB\) di atas 10 MB\. Ukuran di bawah 10 MB akan lebih mulus dimuat di koneksi mobile 4G\./i)).toBeDefined()
      })
    } finally {
      Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: originalCreateObjectURL, writable: true })
      Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: originalRevokeObjectURL, writable: true })
    }
  })

  it('LandingCmsPage keeps uniform default framing without Mode Bingkai Visual options across slides', async () => {
    const originalCreateObjectURL = URL.createObjectURL
    const originalRevokeObjectURL = URL.revokeObjectURL
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn(() => 'blob:mock-media'), writable: true })
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn(), writable: true })

    try {
      let savedDraftBody: any = null
      let uploadCount = 0

      const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
        if (url.endsWith('/api/auth/refresh')) {
          return Promise.resolve({
            ok: true,
            json: async () => ({ status: 'success', accessToken: 'valid.jwt.token', user: adminUser }),
          })
        }
        if (url.endsWith('/api/admin/landing/upload-highlight-media') && init?.method === 'POST') {
          uploadCount += 1
          return Promise.resolve({
            ok: true,
            json: async () => ({
              status: 'uploaded',
              message: 'Uploaded',
              media: {
                id: `media-${uploadCount}`,
                reference: `media/landing/slide-clip-${uploadCount}.mp4`,
                width: 1280,
                height: 720,
                kind: 'video',
                mimeType: 'video/mp4',
                alt: { id: 'Video', en: 'Video' },
              },
            }),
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

      const { container } = render(
        <MemoryRouter initialEntries={['/dashboard/landing']}>
          <AuthProvider>
            <AppRoutes />
          </AuthProvider>
        </MemoryRouter>
      )

      await waitFor(() => {
        expect(screen.getByText('Landing Content Editor')).toBeDefined()
      })

      // Switch to Slide 2 (pet-garden) and upload video
      fireEvent.click(screen.getAllByRole('button', { name: /02\s+Taman & anabul/i })[0])
      const slide2Input = container.querySelector('#hero-slide-1-input') as HTMLInputElement
      fireEvent.change(slide2Input, {
        target: { files: [new File(['vid'], 'pet-garden.mp4', { type: 'video/mp4' })] },
      })

      await waitFor(() => {
        expect(uploadCount).toBe(1)
      })

      // Ensure no Mode Bingkai Visual / Cover / Contain selector is rendered
      expect(screen.queryByRole('group', { name: /Mode bingkai visual/i })).toBeNull()
      expect(screen.queryByText(/Penuhi Bingkai/i)).toBeNull()
      expect(screen.queryByText(/Tampilkan Utuh/i)).toBeNull()

      const simulator = screen.getByTestId('hero-slide-preview')
      const slide2SimVideo = simulator.querySelector('video[src="/media/landing/slide-clip-1.mp4"]')!
      expect(slide2SimVideo.className).toContain('object-cover')

      fireEvent.click(screen.getByText('Simpan Draft'))
      await waitFor(() => {
        expect(savedDraftBody).not.toBeNull()
      })
      expect(validateLandingContentMutation(savedDraftBody)).toBe(true)
      const hero = savedDraftBody.sections.find((s: any) => s.key === 'hero')
      expect('mediaFit' in hero.slideItems[1]).toBe(false)
    } finally {
      Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: originalCreateObjectURL, writable: true })
      Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: originalRevokeObjectURL, writable: true })
    }
  })
})
