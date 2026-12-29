import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import {
  createDefaultLandingContent,
  testimonialKey,
  type ClientStoriesSection,
  type ImportedReview,
  type LandingContentMutation,
  type UserDto,
} from '@attentiveid/shared'
import { AppRoutes } from '../src/App'
import { AuthProvider } from '../src/features/auth/auth-context'
import i18n from '../src/i18n'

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

function buildTestLandingContent(): LandingContentMutation {
  const base = createDefaultLandingContent()
  return {
    ...base,
    sections: base.sections.map((section) => {
      if (section.key !== 'clientStories') return section
      return {
        ...section,
        eyebrow: { id: 'Ulasan Klien ID', en: 'Client Reviews EN' },
        headline: { id: 'Cerita Klien ID', en: 'Client Stories EN' },
        description: { id: 'Deskripsi Cerita ID', en: 'Stories Description EN' },
        display: {
          homepageCount: 12,
          hiddenKeys: [],
        },
        items: [
          {
            id: 'story-0',
            position: 0,
            title: { id: 'Klien Pertama ID', en: 'First Client EN' },
            description: { id: 'Kutipan pertama yang membantu.', en: 'First helpful quote.' },
          },
          {
            id: 'story-1',
            position: 1,
            title: { id: 'Klien Kedua ID', en: 'Second Client EN' },
            description: { id: 'Kutipan kedua yang menenangkan.', en: 'Second calming quote.' },
          },
          {
            id: 'story-2',
            position: 2,
            title: { id: 'Klien Ketiga ID', en: 'Third Client EN' },
            description: { id: 'Kutipan ketiga yang suportif.', en: 'Third supportive quote.' },
          },
          {
            id: 'story-3',
            position: 3,
            title: { id: 'Klien Keempat ID', en: 'Fourth Client EN' },
            description: { id: 'Kutipan keempat yang jelas.', en: 'Fourth clear quote.' },
          },
        ],
      } satisfies ClientStoriesSection
    }) as LandingContentMutation['sections'],
  }
}

function renderTestimonialsPage() {
  return render(
    <MemoryRouter initialEntries={['/dashboard/testimonials']}>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>,
  )
}

const WAIT_OPTS = { timeout: 5000 }
const TEST_TIMEOUT_MS = 15_000

describe('TestimonialsCmsPage (Standardized CMS Editor Kit)', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    await i18n.changeLanguage('en')
  })

  it('renders CmsEditorShell with focused ClientStories LivePreviewFrame (1280/390, ID/EN)', async () => {
    const content = buildTestLandingContent()

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) => {
        if (url.endsWith('/api/auth/refresh')) {
          return Promise.resolve({
            ok: true,
            json: async () => ({ status: 'success', accessToken: 'valid.jwt.token', user: adminUser }),
          })
        }
        if (url.includes('/api/admin/reviews')) {
          return Promise.resolve({
            ok: true,
            json: async () => ({ configured: true, sheetUrl: 'https://docs.google.com/spreadsheets/d/test', reviews: [] }),
          })
        }
        return Promise.resolve({
          ok: true,
          json: async () => ({ status: 'success', content, currentRevisionId: 'rev-initial-1', hasActiveDraft: false }),
        })
      }),
    )

    renderTestimonialsPage()

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Client Testimonials' })).toBeInTheDocument()
      expect(screen.getByTestId('live-preview-frame')).toBeInTheDocument()
    }, WAIT_OPTS)

    const previewFrame = screen.getByTestId('live-preview-frame')
    expect(previewFrame).toHaveAttribute('data-mode', 'section')
    expect(previewFrame).toHaveAttribute('data-viewport', 'desktop')
    expect(previewFrame).toHaveAttribute('data-locale', 'id')
    expect(screen.queryByRole('tab', { name: 'Full Page' })).not.toBeInTheDocument()

    await waitFor(() => {
      expect(within(previewFrame).getByRole('heading', { name: 'Cerita Klien ID' })).toBeInTheDocument()
      expect(within(previewFrame).getAllByText('Klien Pertama ID').length).toBeGreaterThan(0)
    }, WAIT_OPTS)

    // Switch preview viewport to Mobile 390
    fireEvent.click(screen.getByRole('tab', { name: /Mobile 390/i }))
    expect(screen.getByTestId('live-preview-frame')).toHaveAttribute('data-viewport', 'mobile')

    // Switch preview language to EN
    const previewLocaleTablist = screen.getByRole('tablist', { name: 'Preview language' })
    fireEvent.click(within(previewLocaleTablist).getByRole('tab', { name: 'EN' }))
    await waitFor(() => {
      expect(screen.getByTestId('live-preview-frame')).toHaveAttribute('data-locale', 'en')
      expect(within(screen.getByTestId('live-preview-frame')).getByRole('heading', { name: 'Client Stories EN' })).toBeInTheDocument()
      expect(within(screen.getByTestId('live-preview-frame')).getAllByText('First Client EN').length).toBeGreaterThan(0)
    }, WAIT_OPTS)
  }, TEST_TIMEOUT_MS)

  it('supports demographic presets, preserves hiddenKeys across quote edits, and supports Undo & Revert', async () => {
    const content = buildTestLandingContent()
    let savedDraftBody: LandingContentMutation | null = null

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string, init?: RequestInit) => {
        if (url.endsWith('/api/auth/refresh')) {
          return Promise.resolve({
            ok: true,
            json: async () => ({ status: 'success', accessToken: 'valid.jwt.token', user: adminUser }),
          })
        }
        if (url.includes('/api/admin/reviews')) {
          return Promise.resolve({
            ok: true,
            json: async () => ({ configured: true, sheetUrl: '', reviews: [] }),
          })
        }
        if (url.endsWith('/api/admin/landing/draft') && init?.method === 'PUT') {
          savedDraftBody = JSON.parse(String(init.body)) as LandingContentMutation
          expect((init.headers as Record<string, string>)['X-Expected-Revision-Id']).toBe('rev-initial-1')
          return Promise.resolve({
            ok: true,
            json: async () => ({ status: 'success', currentRevisionId: 'rev-draft-2', hasActiveDraft: true, revision: { id: 'rev-draft-2', content: savedDraftBody } }),
          })
        }
        return Promise.resolve({
          ok: true,
          json: async () => ({ status: 'success', content, currentRevisionId: 'rev-initial-1', hasActiveDraft: false }),
        })
      }),
    )

    renderTestimonialsPage()

    await waitFor(() => {
      expect(screen.getByRole('switch', { name: 'Show testimonial Klien Keempat ID' })).toBeInTheDocument()
    }, WAIT_OPTS)

    // 1) Toggle visibility of item #4 (Klien Keempat ID) to Hidden
    const fourthToggle = screen.getByRole('switch', { name: 'Show testimonial Klien Keempat ID' })
    expect(fourthToggle).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(fourthToggle)
    expect(fourthToggle).toHaveAttribute('aria-checked', 'false')

    const previewFrame = screen.getByTestId('live-preview-frame')
    expect(within(previewFrame).queryByText('Klien Keempat ID')).not.toBeInTheDocument()

    // 2) Edit the hidden item's quote -> CRITICAL INVARIANT: it MUST remain hidden (key updated in hiddenKeys)
    const fourthQuoteIdInput = document.querySelector<HTMLTextAreaElement>(
      '[data-cms-field="clientStories.items.3.description.id"]',
    )!
    fireEvent.change(fourthQuoteIdInput, { target: { value: 'Kutipan keempat yang sudah disunting.' } })

    expect(screen.getByRole('switch', { name: 'Show testimonial Klien Keempat ID' })).toHaveAttribute('aria-checked', 'false')
    expect(within(previewFrame).queryByText(/Kutipan keempat yang sudah disunting/i)).not.toBeInTheDocument()

    // 3) Default editor locale is ID; switch to Dual to inspect both ID & EN inputs, then apply a DEMOGRAPHIC_PRESET on item #1 (story-0)
    const editorLocaleTablist = screen.getByRole('tablist', { name: /Mode bahasa editor|Editor language mode/i })
    expect(within(editorLocaleTablist).getByRole('tab', { name: 'ID' })).toHaveAttribute('aria-selected', 'true')
    fireEvent.click(within(editorLocaleTablist).getByRole('tab', { name: 'Dual' }))
    const item0Container = document.querySelector<HTMLElement>('[data-cms-field="clientStories.items.0"]')!
    fireEvent.click(within(item0Container).getByRole('button', { name: 'Client - Online Counseling, 28 y.o.' }))
    const item0TitleEn = document.querySelector<HTMLInputElement>('[data-cms-field="clientStories.items.0.title.en"]')!
    expect(item0TitleEn.value).toBe('Client - Online Counseling, 28 y.o.')

    // 4) Layer 1 Undo (Cmd+Z) restores item #1 title back to First Client EN
    fireEvent.keyDown(window, { key: 'z', metaKey: true })
    await waitFor(() => {
      expect(document.querySelector<HTMLInputElement>('[data-cms-field="clientStories.items.0.title.en"]')?.value).toBe('First Client EN')
    }, WAIT_OPTS)

    // 5) Layer 2 Revert Changes restores all edits back to server snapshot
    fireEvent.click(screen.getByRole('button', { name: 'Revert Changes' }))
    await waitFor(() => {
      expect(screen.getByRole('switch', { name: 'Show testimonial Klien Keempat ID' })).toHaveAttribute('aria-checked', 'true')
      expect(document.querySelector<HTMLTextAreaElement>('[data-cms-field="clientStories.items.3.description.id"]')?.value).toBe('Kutipan keempat yang jelas.')
    }, WAIT_OPTS)

    // 6) Hide item #4 again, edit its quote, then Save draft and verify hiddenKeys holds the UPDATED key
    fireEvent.click(screen.getByRole('switch', { name: 'Show testimonial Klien Keempat ID' }))
    fireEvent.change(
      document.querySelector<HTMLTextAreaElement>('[data-cms-field="clientStories.items.3.description.id"]')!,
      { target: { value: 'Kutipan tersembunyi final.' } },
    )

    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }))
    await waitFor(() => {
      expect(savedDraftBody).not.toBeNull()
    }, WAIT_OPTS)

    const savedStories = savedDraftBody!.sections.find((s): s is ClientStoriesSection => s.key === 'clientStories')!
    const expectedNewKey = testimonialKey({
      title: { id: 'Klien Keempat ID' },
      description: { id: 'Kutipan tersembunyi final.' },
    })
    expect(savedStories.display?.hiddenKeys).toContain(expectedNewKey)
  }, TEST_TIMEOUT_MS)

  it('imports a review from ReviewInbox at top, fires PUT /api/admin/reviews/:id on Save draft, and confirms Publish via CmsConfirmDialog', async () => {
    const content = buildTestLandingContent()
    const inboxReview: ImportedReview = {
      id: 'review-inbox-1',
      name: 'Klien - Konseling Online, 29 th',
      quoteId: 'Ulasan baru dari Google Sheet yang sangat membantu.',
      quoteEn: 'New helpful review from Google Sheet.',
      rating: 5,
      status: 'pending',
      importedAt: '2026-09-10T10:00:00Z',
      updatedAt: '2026-09-10T10:00:00Z',
    }

    const reviewPutCalls: Array<{ url: string; body: unknown }> = []
    let savedDraftBody: LandingContentMutation | null = null
    let publishedBody: LandingContentMutation | null = null

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string, init?: RequestInit) => {
        if (url.endsWith('/api/auth/refresh')) {
          return Promise.resolve({
            ok: true,
            json: async () => ({ status: 'success', accessToken: 'valid.jwt.token', user: adminUser }),
          })
        }
        if (url.endsWith('/api/admin/reviews') && (!init?.method || init.method === 'GET')) {
          return Promise.resolve({
            ok: true,
            json: async () => ({ configured: true, sheetUrl: 'https://docs.google.com/spreadsheets/d/test', reviews: [inboxReview] }),
          })
        }
        if (url.endsWith(`/api/admin/reviews/${inboxReview.id}`) && init?.method === 'PUT') {
          reviewPutCalls.push({ url, body: JSON.parse(String(init.body)) })
          return Promise.resolve({
            ok: true,
            json: async () => ({ status: 'success' }),
          })
        }
        if (url.endsWith('/api/admin/landing/draft') && init?.method === 'PUT') {
          savedDraftBody = JSON.parse(String(init.body)) as LandingContentMutation
          expect((init.headers as Record<string, string>)['X-Expected-Revision-Id']).toBe('rev-initial-1')
          return Promise.resolve({
            ok: true,
            json: async () => ({ status: 'success', currentRevisionId: 'rev-draft-2', hasActiveDraft: true, revision: { id: 'rev-draft-2', content: savedDraftBody } }),
          })
        }
        if (url.endsWith('/api/admin/landing/publish') && init?.method === 'POST') {
          publishedBody = JSON.parse(String(init.body)) as LandingContentMutation
          expect((init.headers as Record<string, string>)['X-Expected-Revision-Id']).toBe('rev-draft-2')
          return Promise.resolve({
            ok: true,
            json: async () => ({ status: 'success', revisionId: 'rev-pub-3', currentRevisionId: 'rev-pub-3', publishedRevisionId: 'rev-pub-3', hasActiveDraft: false, content: publishedBody }),
          })
        }
        return Promise.resolve({
          ok: true,
          json: async () => ({ status: 'success', content, currentRevisionId: 'rev-initial-1', hasActiveDraft: false }),
        })
      }),
    )

    renderTestimonialsPage()

    // Wait for ReviewInbox to load
    await waitFor(() => {
      expect(screen.getByRole('button', { name: `Show review from ${inboxReview.name}` })).toBeInTheDocument()
    }, WAIT_OPTS)

    // Import review -> prepended at index 0, and review PUT has NOT fired yet
    fireEvent.click(screen.getByRole('button', { name: `Show review from ${inboxReview.name}` }))
    expect(reviewPutCalls).toHaveLength(0)

    const firstTitleInput = document.querySelector<HTMLInputElement>('[data-cms-field="clientStories.items.0.title.id"]')!
    expect(firstTitleInput.value).toBe(inboxReview.name)

    // Save draft -> persists draft AND marks review as shown
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }))
    await waitFor(() => {
      expect(savedDraftBody).not.toBeNull()
      expect(reviewPutCalls).toHaveLength(1)
    }, WAIT_OPTS)
    expect(reviewPutCalls[0]?.body).toEqual({ status: 'shown' })

    const savedStories = savedDraftBody!.sections.find((s): s is ClientStoriesSection => s.key === 'clientStories')!
    expect(savedStories.items).toHaveLength(5)
    expect(savedStories.items[0]?.title.id).toBe(inboxReview.name)

    // Publish -> opens CmsConfirmDialog -> confirms -> sends unwrapped 10-section LandingContentMutation
    fireEvent.click(screen.getByRole('button', { name: 'Publish to homepage' }))
    const dialog = await screen.findByRole('dialog', undefined, WAIT_OPTS)
    expect(within(dialog).getByText('Publish Testimonials to Homepage?')).toBeInTheDocument()
    expect(within(dialog).getByText('Total testimonials: 5')).toBeInTheDocument()
    expect(within(dialog).getByText('Shown on homepage: 5 of 5 visible testimonials')).toBeInTheDocument()

    fireEvent.click(within(dialog).getByRole('button', { name: 'Yes, Publish Now' }))
    await waitFor(() => {
      expect(publishedBody).not.toBeNull()
    }, WAIT_OPTS)
    expect(Array.isArray(publishedBody!.sections)).toBe(true)
    expect(publishedBody!.sections).toHaveLength(10)
    expect((publishedBody as unknown as Record<string, unknown>).content).toBeUndefined()
  }, TEST_TIMEOUT_MS)

  it('opens CmsConflictDialog on 409 STALE_REVISION, copies JSON backup without discarding local edit, and reloads latest revision & expectedRevisionId', async () => {
    const initialContent = buildTestLandingContent()
    const latestContent = buildTestLandingContent()
    latestContent.sections[5]!.headline = { id: 'Cerita Terbaru Admin Lain', en: 'Latest Stories By Other Admin' }

    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })

    let getCount = 0
    let putCount = 0
    let savedAfterReloadHeaders: Record<string, string> | null = null

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string, init?: RequestInit) => {
        if (url.endsWith('/api/auth/refresh')) {
          return Promise.resolve({
            ok: true,
            json: async () => ({ status: 'success', accessToken: 'valid.jwt.token', user: adminUser }),
          })
        }
        if (url.includes('/api/admin/reviews')) {
          return Promise.resolve({
            ok: true,
            json: async () => ({ configured: true, sheetUrl: '', reviews: [] }),
          })
        }
        if (url.endsWith('/api/admin/landing/draft') && init?.method === 'PUT') {
          putCount += 1
          if (putCount === 1) {
            expect((init.headers as Record<string, string>)['X-Expected-Revision-Id']).toBe('rev-10')
            return Promise.resolve({
              ok: false,
              status: 409,
              json: async () => ({
                status: 'conflict',
                code: 'STALE_REVISION',
                message: 'Editor Anda sudah tertinggal.',
                currentRevisionId: 'rev-11',
                latestRevisionNumber: 11,
              }),
            })
          }
          savedAfterReloadHeaders = init.headers as Record<string, string>
          return Promise.resolve({
            ok: true,
            json: async () => ({
              status: 'success',
              currentRevisionId: 'rev-12',
              hasActiveDraft: true,
              revision: { id: 'rev-12', content: JSON.parse(String(init.body)) },
            }),
          })
        }
        if (url.endsWith('/api/admin/landing')) {
          getCount += 1
          return Promise.resolve({
            ok: true,
            json: async () => ({
              status: 'success',
              content: getCount === 1 ? initialContent : latestContent,
              currentRevisionId: getCount === 1 ? 'rev-10' : 'rev-11',
              publishedRevisionId: 'rev-10',
              activeDraftRevisionId: getCount > 1 ? 'rev-11' : null,
              hasActiveDraft: getCount > 1,
            }),
          })
        }
        return Promise.resolve({
          ok: true,
          json: async () => ({ status: 'success' }),
        })
      }),
    )

    renderTestimonialsPage()

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Client Testimonials' })).toBeInTheDocument()
      expect((screen.getByRole('button', { name: 'Save draft' }) as HTMLButtonElement).disabled).toBe(false)
    }, WAIT_OPTS)

    // Edit testimonial headline locally
    const headlineIdInput = document.querySelector<HTMLInputElement>('[data-cms-field="clientStories.headline.id"]')!
    fireEvent.change(headlineIdInput, { target: { value: 'Draft Testimoni Lokal' } })
    expect(headlineIdInput.value).toBe('Draft Testimoni Lokal')

    // Save draft triggers 409 STALE_REVISION -> opens CmsConflictDialog
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }))
    const conflictDialog = await screen.findByRole('dialog', undefined, WAIT_OPTS)
    expect(within(conflictDialog).getByText(/Revision Conflict Detected|Konflik Revisi Terdeteksi/)).toBeInTheDocument()

    // Copy JSON backup -> local unsaved edit stays intact in editor & clipboard receives Draft Testimoni Lokal
    fireEvent.click(within(conflictDialog).getByRole('button', { name: 'Salin Perubahan Saya (JSON)' }))
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledTimes(1)
    }, WAIT_OPTS)
    expect(writeText.mock.calls[0]![0]).toContain('Draft Testimoni Lokal')
    expect(document.querySelector<HTMLInputElement>('[data-cms-field="clientStories.headline.id"]')?.value).toBe('Draft Testimoni Lokal')

    // Click Muat Versi Terbaru -> reloads rev-11 and updates expectedRevisionId
    fireEvent.click(within(conflictDialog).getByRole('button', { name: /Muat Versi Terbaru/i }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      expect(document.querySelector<HTMLInputElement>('[data-cms-field="clientStories.headline.id"]')?.value).toBe('Cerita Terbaru Admin Lain')
    }, WAIT_OPTS)

    // Subsequent Save draft sends updated X-Expected-Revision-Id: rev-11
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }))
    await waitFor(() => {
      expect(savedAfterReloadHeaders).not.toBeNull()
    }, WAIT_OPTS)
    expect(savedAfterReloadHeaders!['X-Expected-Revision-Id']).toBe('rev-11')
  }, TEST_TIMEOUT_MS)
})
