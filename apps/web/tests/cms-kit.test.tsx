import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import type { CmsValidationIssue, LandingMedia } from '@attentiveid/shared'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  BilingualField,
  CmsConflictDialog,
  CmsEditorShell,
  LivePreviewFrame,
  MediaPickerField,
  RepeaterList,
  buildValidationIssueLookup,
  countMissingTranslations,
  scrollToFirstValidationIssue,
  useCmsHistory,
  useUnsavedChangesGuard,
  type CmsLocaleMode,
  type PreviewLocale,
  type PreviewMode,
  type PreviewViewport,
} from '@/components/cms'
import * as cmsMedia from '@/features/content/cms-media'
import { HIGHLIGHT_MEDIA_ACCEPT } from '@/features/content/highlight-media-upload'
import { SectionToolbar } from '@/pages/dashboard/landing-cms/SectionToolbar'
import i18n from '@/i18n'

describe('useCmsHistory', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('coalesces rapid typing within 400ms and records distinct steps after 400ms or commit()', () => {
    // Arrange
    const { result } = renderHook(() =>
      useCmsHistory({ title: 'Initial', items: ['a'] }),
    )

    expect(result.current.isDirty).toBe(false)
    expect(result.current.canUndo).toBe(false)

    // Act: rapid typing on same coalesce key (< 400ms)
    act(() => {
      result.current.setField(
        (prev) => ({ ...prev, title: 'Initial 1' }),
        'hero.headline.id',
      )
    })
    act(() => {
      vi.advanceTimersByTime(150)
      result.current.setField(
        (prev) => ({ ...prev, title: 'Initial 12' }),
        'hero.headline.id',
      )
    })

    // Assert: single undo step for coalesced typing
    expect(result.current.isDirty).toBe(true)
    expect(result.current.undoCount).toBe(1)
    expect(result.current.value.title).toBe('Initial 12')

    // Act: advance past 400ms -> new typing step
    act(() => {
      vi.advanceTimersByTime(450)
      result.current.setField(
        (prev) => ({ ...prev, title: 'Initial 123' }),
        'hero.headline.id',
      )
    })

    expect(result.current.undoCount).toBe(2)

    // Act: immediate structural commit()
    act(() => {
      result.current.commit((prev) => ({ ...prev, items: ['a', 'b'] }))
    })

    expect(result.current.undoCount).toBe(3)
    expect(result.current.value.items).toEqual(['a', 'b'])

    // Act: Undo & Redo
    act(() => {
      result.current.undo()
    })
    expect(result.current.value.items).toEqual(['a'])
    expect(result.current.value.title).toBe('Initial 123')
    expect(result.current.canRedo).toBe(true)

    act(() => {
      result.current.redo()
    })
    expect(result.current.value.items).toEqual(['a', 'b'])
  })

  it('handles Cmd+Z / Cmd+Shift+Z shortcuts, 50-step ring buffer cap, and markSaved()', () => {
    // Arrange
    const { result } = renderHook(() => useCmsHistory({ count: 0 }))

    // Act: commit 60 steps
    for (let i = 1; i <= 60; i += 1) {
      act(() => {
        result.current.commit({ count: i })
      })
    }

    // Assert: ring buffer capped at 50
    expect(result.current.undoCount).toBe(50)
    expect(result.current.value.count).toBe(60)

    // Act: Cmd+Z
    act(() => {
      window.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'z', metaKey: true, cancelable: true }),
      )
    })
    expect(result.current.value.count).toBe(59)
    expect(result.current.redoCount).toBe(1)

    // Act: Cmd+Shift+Z
    act(() => {
      window.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'z',
          metaKey: true,
          shiftKey: true,
          cancelable: true,
        }),
      )
    })
    expect(result.current.value.count).toBe(60)
    expect(result.current.isDirty).toBe(true)

    // Act: markSaved keeps undo history intact while clearing isDirty
    act(() => {
      result.current.markSaved()
    })
    expect(result.current.isDirty).toBe(false)
    expect(result.current.undoCount).toBe(50)
  })
})

describe('useUnsavedChangesGuard', () => {
  function GuardHarness({ initialDirty }: { initialDirty: boolean }) {
    const [isDirty, setIsDirty] = useState(initialDirty)
    const location = useLocation()
    const guard = useUnsavedChangesGuard({ isDirty })

    return (
      <div>
        <div data-testid="current-path">{location.pathname}</div>
        <button type="button" onClick={() => setIsDirty(false)}>
          Make Clean
        </button>
        <Link to="/dashboard/articles">Go Articles</Link>
        {guard.isPromptOpen && (
          <div data-testid="unsaved-prompt">
            <span data-testid="pending-href">{guard.pendingHref}</span>
            <button type="button" onClick={guard.confirmNavigation}>
              Confirm Leave
            </button>
            <button type="button" onClick={guard.cancelNavigation}>
              Stay
            </button>
          </div>
        )}
      </div>
    )
  }

  it('blocks beforeunload and internal link clicks when dirty, and passes through when clean', () => {
    // Arrange
    render(
      <MemoryRouter initialEntries={['/dashboard/landing']}>
        <Routes>
          <Route path="/dashboard/landing" element={<GuardHarness initialDirty />} />
          <Route
            path="/dashboard/articles"
            element={<div data-testid="articles-page">Articles</div>}
          />
        </Routes>
      </MemoryRouter>,
    )

    // Act: beforeunload while dirty
    const unloadEvent = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(unloadEvent)
    expect(unloadEvent.defaultPrevented).toBe(true)

    // Act: click internal link while dirty
    fireEvent.click(screen.getByRole('link', { name: 'Go Articles' }))

    // Assert: intercepted and prompt opened
    expect(screen.getByTestId('unsaved-prompt')).toBeInTheDocument()
    expect(screen.getByTestId('pending-href')).toHaveTextContent('/dashboard/articles')
    expect(screen.getByTestId('current-path')).toHaveTextContent('/dashboard/landing')

    // Act: cancel stays on page
    fireEvent.click(screen.getByRole('button', { name: 'Stay' }))
    expect(screen.queryByTestId('unsaved-prompt')).not.toBeInTheDocument()

    // Act: click again and confirm navigation
    fireEvent.click(screen.getByRole('link', { name: 'Go Articles' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Leave' }))
    expect(screen.getByTestId('articles-page')).toBeInTheDocument()
  })

  it('navigates immediately when not dirty', () => {
    // Arrange
    render(
      <MemoryRouter initialEntries={['/dashboard/landing']}>
        <Routes>
          <Route path="/dashboard/landing" element={<GuardHarness initialDirty={false} />} />
          <Route
            path="/dashboard/articles"
            element={<div data-testid="articles-page">Articles</div>}
          />
        </Routes>
      </MemoryRouter>,
    )

    const unloadEvent = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(unloadEvent)
    expect(unloadEvent.defaultPrevented).toBe(false)

    // Act
    fireEvent.click(screen.getByRole('link', { name: 'Go Articles' }))

    // Assert
    expect(screen.queryByTestId('unsaved-prompt')).not.toBeInTheDocument()
    expect(screen.getByTestId('articles-page')).toBeInTheDocument()
  })
})

describe('BilingualField & countMissingTranslations', () => {
  afterEach(async () => {
    await i18n.changeLanguage('en')
  })

  it('renders ID, EN, Dual modes, shows missing translation badges with 1-click reveal, and stamps data-cms-field', async () => {
    await i18n.changeLanguage('id')
    const onChange = vi.fn()

    // Arrange: ID mode with missing EN copy
    const { rerender } = render(
      <BilingualField
        label="Headline"
        fieldId="hero.headline"
        value={{ id: 'Ruang Aman', en: '' }}
        onChange={onChange}
        localeMode="id"
      />,
    )

    // Assert: container & ID input stamped, EN hidden initially, "EN kosong" badge visible
    const container = document.querySelector('[data-cms-field="hero.headline"]')
    expect(container).toBeInTheDocument()
    expect(document.querySelector('[data-cms-field="hero.headline.id"]')).toBeInTheDocument()
    expect(document.querySelector('[data-cms-field="hero.headline.en"]')).not.toBeInTheDocument()
    const missingEnBadge = screen.getByRole('button', { name: /EN kosong/i })
    expect(missingEnBadge).toBeInTheDocument()

    // Act: click "EN kosong" pill to reveal EN input immediately
    fireEvent.click(missingEnBadge)
    const enInput = document.querySelector('[data-cms-field="hero.headline.en"]') as HTMLInputElement
    expect(enInput).toBeInTheDocument()

    fireEvent.change(enInput, { target: { value: 'Safe Space' } })
    expect(onChange).toHaveBeenCalledWith(
      { id: 'Ruang Aman', en: 'Safe Space' },
      'en',
    )

    // Act: switch to Dual mode with missing ID
    rerender(
      <BilingualField
        label="Headline"
        fieldId="hero.headline"
        value={{ id: '', en: 'Safe Space' }}
        onChange={onChange}
        localeMode="dual"
      />,
    )
    expect(document.querySelector('[data-cms-field="hero.headline.id"]')).toBeInTheDocument()
    expect(document.querySelector('[data-cms-field="hero.headline.en"]')).toBeInTheDocument()
    expect(screen.getByText('ID kosong')).toBeInTheDocument()
  })

  it('counts missing translations recursively while ignoring blank hero element overrides', () => {
    const sample = {
      headline: { id: 'Judul', en: '' },
      description: { id: '', en: 'Description' },
      items: [
        {
          id: 'item-1',
          title: { id: 'Satu', en: 'One' },
          description: { id: 'Desc ID', en: '' },
        },
      ],
      elements: [
        { key: 'captionTitle', text: { id: '', en: '' } },
        { key: 'badgeText', text: { id: 'Baru', en: '' } },
      ],
    }

    expect(countMissingTranslations(sample)).toEqual({ id: 1, en: 3 })
  })
})

describe('MediaPickerField', () => {
  it('renders Zero-CLS width/height attributes, resets file input value after selection, and rejects >5MB files', async () => {
    // Arrange
    const onChange = vi.fn()
    const onUpload = vi.fn().mockResolvedValue({
      reference: '/media/landing/hero-1.webp',
      width: 1200,
      height: 800,
      alt: { id: 'Foto Ruang', en: 'Room Photo' },
    } satisfies LandingMedia)

    render(
      <MediaPickerField
        label="Banner Image"
        fieldId="hero.media"
        value={{
          reference: 'images/hero/default.webp',
          width: 800,
          height: 500,
          alt: { id: 'Foto Awal', en: 'Initial Photo' },
        }}
        onChange={onChange}
        onUpload={onUpload}
      />,
    )

    // Assert Zero-CLS explicit dimensions and tabular-nums dimension badge
    const img = screen.getByRole('img', { name: 'Foto Awal' })
    expect(img).toHaveAttribute('width', '800')
    expect(img).toHaveAttribute('height', '500')
    expect(img).toHaveAttribute('src', '/images/hero/default.webp')
    expect(screen.getByText('800 × 500')).toBeInTheDocument()

    // Act: select >5MB file -> inline error, no upload
    const fileInput = screen.getByLabelText('Banner Image') as HTMLInputElement
    const oversizedFile = new File(['x'], 'large.png', { type: 'image/png' })
    Object.defineProperty(oversizedFile, 'size', { value: 6 * 1024 * 1024 })
    fireEvent.change(fileInput, { target: { files: [oversizedFile] } })

    expect(screen.getByRole('alert')).toHaveTextContent(/5 MB/i)
    expect(onUpload).not.toHaveBeenCalled()
    expect(fileInput.value).toBe('')

    // Act: select valid file and verify input.value resets so re-selection works
    const validFile = new File(['ok'], 'room.webp', { type: 'image/webp' })
    fireEvent.change(fileInput, { target: { files: [validFile] } })

    expect(fileInput.value).toBe('')
    await waitFor(() => {
      expect(onUpload).toHaveBeenCalledTimes(1)
    })
    expect(onChange).toHaveBeenCalledWith({
      reference: '/media/landing/hero-1.webp',
      width: 1200,
      height: 800,
      alt: { id: 'Foto Ruang', en: 'Room Photo' },
    })

    // Act: re-select same file again -> onUpload triggers second time
    fireEvent.change(fileInput, { target: { files: [validFile] } })
    await waitFor(() => {
      expect(onUpload).toHaveBeenCalledTimes(2)
    })
  })

  it('displays human-friendly filename as primary label and shows recovery UI when img/video fails to load', async () => {
    await i18n.changeLanguage('id')
    const { rerender } = render(
      <MediaPickerField
        label="Media Hero"
        fieldId="hero.media"
        allowVideo
        value={{
          reference: 'media/landing/hero-slide-1-my5kcxs2.mp4',
          width: 1280,
          height: 720,
          alt: { id: 'Video Hero', en: 'Hero Video' },
        }}
        onChange={vi.fn()}
      />,
    )

    expect(screen.getByText('hero-slide-1-my5kcxs2.mp4')).toBeInTheDocument()
    expect(screen.getByText('media/landing/hero-slide-1-my5kcxs2.mp4')).toBeInTheDocument()

    const video = document.querySelector('video') as HTMLVideoElement
    expect(video).not.toBeNull()
    fireEvent.error(video)

    expect(screen.getByText('Media tidak dapat dimuat — Ganti media')).toBeInTheDocument()

    // Switching to a new URL clears the previous load error automatically
    rerender(
      <MediaPickerField
        label="Media Hero"
        fieldId="hero.media"
        allowVideo
        value={{
          reference: 'media/landing/hero-slide-1-recovered.webp',
          width: 1280,
          height: 720,
          alt: { id: 'Foto Baru', en: 'New Photo' },
        }}
        onChange={vi.fn()}
      />,
    )
    expect(screen.queryByText('Media tidak dapat dimuat — Ganti media')).not.toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Foto Baru' })).toBeInTheDocument()
    await i18n.changeLanguage('en')
  })

  it('supports allowVideo (MP4/WebM accept, >10 MB soft warning, >30s rejection, VIDEO badge, and toCleanLandingMedia)', async () => {
    await i18n.changeLanguage('id')
    const onChange = vi.fn()
    const onUpload = vi.fn().mockResolvedValue({
      id: 'server-media-99',
      kind: 'video',
      mimeType: 'video/mp4',
      reference: 'media/landing/hero-clip-1.mp4',
      width: 1280,
      height: 720,
      alt: { id: 'Klip Hero', en: 'Hero Clip' },
    })

    const extractSpy = vi.spyOn(cmsMedia, 'extractMediaMetadata')

    const { rerender } = render(
      <MediaPickerField
        label="Media Highlight"
        fieldId="hero.slideItems.0.media"
        allowVideo
        value={undefined}
        onChange={onChange}
        onUpload={onUpload}
      />,
    )

    const fileInput = screen.getByLabelText('Media Highlight') as HTMLInputElement
    expect(fileInput.accept).toBe(HIGHLIGHT_MEDIA_ACCEPT)
    expect(fileInput.accept).toContain('video/mp4')
    expect(fileInput.accept).toContain('video/webm')

    // 1) >30s video rejected before onUpload runs
    extractSpy.mockRejectedValueOnce(new Error('Durasi video (36 detik) melebihi batas maksimal 30 detik.'))
    const longVideo = new File(['vid'], 'too-long.mp4', { type: 'video/mp4' })
    Object.defineProperty(longVideo, 'size', { value: 4 * 1024 * 1024 })
    fireEvent.change(fileInput, { target: { files: [longVideo] } })

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/30 detik/i)
    })
    expect(onUpload).not.toHaveBeenCalled()

    // 2) >10 MB (12 MB) valid MP4 -> calls onUpload, strips extra server fields via toCleanLandingMedia, shows soft warning
    extractSpy.mockResolvedValueOnce({ kind: 'video', width: 1280, height: 720, durationSeconds: 14 })
    const mediumVideo = new File(['vid'], 'medium-clip.mp4', { type: 'video/mp4' })
    Object.defineProperty(mediumVideo, 'size', { value: 12 * 1024 * 1024 })
    fireEvent.change(fileInput, { target: { files: [mediumVideo] } })

    await waitFor(() => {
      expect(onUpload).toHaveBeenCalledTimes(1)
      expect(onChange).toHaveBeenCalledWith({
        reference: 'media/landing/hero-clip-1.mp4',
        width: 1280,
        height: 720,
        alt: { id: 'Klip Hero', en: 'Hero Clip' },
      })
    })
    const emitted = onChange.mock.calls[0]![0] as Record<string, unknown>
    expect('id' in emitted).toBe(false)
    expect('kind' in emitted).toBe(false)
    expect('mimeType' in emitted).toBe(false)
    expect(screen.getByRole('status')).toHaveTextContent(/10 MB/i)

    // 3) Renders VIDEO badge when controlled value is a video reference
    rerender(
      <MediaPickerField
        label="Media Highlight"
        fieldId="hero.slideItems.0.media"
        allowVideo
        value={emitted as LandingMedia}
        onChange={onChange}
        onUpload={onUpload}
      />,
    )
    expect(screen.getByText('VIDEO')).toBeInTheDocument()
    extractSpy.mockRestore()
    await i18n.changeLanguage('en')
  })
})

describe('CmsConflictDialog', () => {
  it('copies local JSON backup to clipboard and invokes onReloadLatest without discarding draft before reload', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })
    const onReloadLatest = vi.fn()
    const localDraft = { sections: [{ key: 'hero', headline: { id: 'Edit Lokal', en: 'Local Edit' } }] }

    render(
      <CmsConflictDialog
        open
        onOpenChange={vi.fn()}
        latestRevisionNumber={42}
        localDraft={localDraft}
        onReloadLatest={onReloadLatest}
      />,
    )

    expect(screen.getByText(/#42/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Salin Perubahan Saya (JSON)' }))
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(JSON.stringify(localDraft, null, 2))
    })

    fireEvent.click(screen.getByRole('button', { name: /Muat Versi Terbaru/i }))
    expect(onReloadLatest).toHaveBeenCalledTimes(1)
  })
})

describe('RepeaterList', () => {
  interface TestItem {
    id: string
    position: number
    label: string
  }

  it('enforces minItems/maxItems, reorders with stable IDs and re-indexed positions, and confirms removal', () => {
    // Arrange
    const onReorder = vi.fn()
    const onRemove = vi.fn()
    const onAdd = vi.fn()

    const items: TestItem[] = [
      { id: 'item-alpha', position: 0, label: 'Alpha' },
      { id: 'item-beta', position: 1, label: 'Beta' },
    ]

    const { rerender } = render(
      <RepeaterList
        title="Branches"
        items={items}
        minItems={2}
        maxItems={3}
        onAdd={onAdd}
        onReorder={onReorder}
        onRemove={onRemove}
        getItemSummary={(item) => item.label}
        renderItem={(item) => <span>{item.label}</span>}
      />,
    )

    // Assert: counter & minItems floor disables remove buttons
    expect(screen.getByText('2 / 3')).toBeInTheDocument()
    const removeButtons = screen.getAllByRole('button', { name: /Remove item/i })
    expect(removeButtons[0]).toBeDisabled()
    expect(removeButtons[1]).toBeDisabled()

    // Act: Move Down on first item
    fireEvent.click(screen.getByRole('button', { name: 'Move item 1 down' }))

    // Assert: IDs preserved and position re-indexed
    expect(onReorder).toHaveBeenCalledWith([
      { id: 'item-beta', position: 0, label: 'Beta' },
      { id: 'item-alpha', position: 1, label: 'Alpha' },
    ])

    // Arrange: 3 items hits maxItems ceiling
    const threeItems: TestItem[] = [
      ...items,
      { id: 'item-gamma', position: 2, label: 'Gamma' },
    ]
    rerender(
      <RepeaterList
        title="Branches"
        items={threeItems}
        minItems={2}
        maxItems={3}
        onAdd={onAdd}
        onReorder={onReorder}
        onRemove={onRemove}
        getItemSummary={(item) => item.label}
        renderItem={(item) => <span>{item.label}</span>}
      />,
    )

    expect(screen.getByText('3 / 3')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Add Item/i })).toBeDisabled()

    // Act: Remove opens CmsConfirmDialog
    fireEvent.click(screen.getByRole('button', { name: 'Remove item 2' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.getAllByText('Beta').length).toBeGreaterThanOrEqual(1)

    fireEvent.click(screen.getByRole('button', { name: 'Remove Item' }))
    expect(onRemove).toHaveBeenCalledWith(threeItems[1], 1)
  })

  it('supports Duplicate item action and disables it when maxItems is reached', () => {
    const onDuplicate = vi.fn()
    const items: TestItem[] = [
      { id: 'item-alpha', position: 0, label: 'Alpha' },
      { id: 'item-beta', position: 1, label: 'Beta' },
    ]

    const { rerender } = render(
      <RepeaterList
        title="Items"
        items={items}
        minItems={1}
        maxItems={3}
        onDuplicate={onDuplicate}
        onReorder={vi.fn()}
        getItemSummary={(item) => item.label}
        renderItem={(item) => <span>{item.label}</span>}
      />,
    )

    const dupBtn = screen.getByRole('button', { name: 'Duplicate item 1' })
    expect(dupBtn).not.toBeDisabled()
    fireEvent.click(dupBtn)
    expect(onDuplicate).toHaveBeenCalledWith(0)

    rerender(
      <RepeaterList
        title="Items"
        items={[...items, { id: 'item-gamma', position: 2, label: 'Gamma' }]}
        minItems={1}
        maxItems={3}
        onDuplicate={onDuplicate}
        onReorder={vi.fn()}
        getItemSummary={(item) => item.label}
        renderItem={(item) => <span>{item.label}</span>}
      />,
    )
    expect(screen.getByRole('button', { name: 'Duplicate item 1' })).toBeDisabled()
  })
})

describe('LivePreviewFrame', () => {
  function PreviewLocaleProbe() {
    const { t, i18n: innerI18n } = useTranslation()
    return (
      <div>
        <span data-testid="preview-lang">{innerI18n.language}</span>
        <span data-testid="preview-brand">{t('common.brand', 'Attentive')}</span>
      </div>
    )
  }

  it('switches viewport, mode, and isolated preview locale without mutating outer i18n, and renders revision banner', async () => {
    await i18n.changeLanguage('en')
    const onExitRevision = vi.fn()

    function Harness() {
      const [mode, setMode] = useState<PreviewMode>('section')
      const [viewport, setViewport] = useState<PreviewViewport>('desktop')
      const [previewLocale, setPreviewLocale] = useState<PreviewLocale>('id')

      return (
        <LivePreviewFrame
          mode={mode}
          onModeChange={setMode}
          viewport={viewport}
          onViewportChange={setViewport}
          previewLocale={previewLocale}
          onPreviewLocaleChange={setPreviewLocale}
          revisionBanner={{
            title: 'Previewing Revision #12',
            subtitle: 'Published 1 Dec 2026',
            onExit: onExitRevision,
          }}
        >
          <PreviewLocaleProbe />
        </LivePreviewFrame>
      )
    }

    render(<Harness />)

    const frame = screen.getByTestId('live-preview-frame')
    expect(frame).toHaveAttribute('data-viewport', 'desktop')
    expect(frame).toHaveAttribute('data-mode', 'section')
    expect(frame).toHaveAttribute('data-locale', 'id')
    expect(frame).toHaveStyle({ width: '1280px' })
    expect(screen.getByTestId('preview-lang')).toHaveTextContent('id')
    expect(i18n.language).toBe('en')

    // Act: switch to Mobile 390, Full Page, and EN
    fireEvent.click(screen.getByRole('tab', { name: /Mobile 390/i }))
    fireEvent.click(screen.getByRole('tab', { name: /Full Page/i }))
    fireEvent.click(screen.getByRole('tab', { name: 'EN' }))

    await waitFor(() => {
      expect(screen.getByTestId('preview-lang')).toHaveTextContent('en')
    })
    expect(frame).toHaveAttribute('data-viewport', 'mobile')
    expect(frame).toHaveAttribute('data-mode', 'full')
    expect(frame).toHaveStyle({ width: '390px' })
    expect(i18n.language).toBe('en')

    // Assert: revision banner renders and exits cleanly
    expect(screen.getByText('Previewing Revision #12')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Exit Preview/i }))
    expect(onExitRevision).toHaveBeenCalledTimes(1)
  })
})

describe('validation-scroll & CmsEditorShell', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('maps validation issues, switches section/subtab/locale, and focuses the offending field', () => {
    // Arrange
    const issues: CmsValidationIssue[] = [
      {
        path: '/sections/0/slideItems/2/headline/en',
        sectionKey: 'hero',
        heroSubTab: 'slides',
        fieldPath: 'slideItems.2.headline',
        itemIndex: 2,
        locale: 'en',
        message: 'Slide headline (EN) is required.',
      },
    ]

    const lookup = buildValidationIssueLookup(issues)
    expect(lookup.totalCount).toBe(1)
    expect(lookup.getFieldError('hero', 'slideItems.2.headline')).toEqual({
      en: 'Slide headline (EN) is required.',
    })

    const onSelectSection = vi.fn()
    const onSelectHeroSubTab = vi.fn()
    const onSelectSlideIndex = vi.fn()
    const onEnsureLocaleVisible = vi.fn()

    render(
      <MemoryRouter>
        <CmsEditorShell
          backTo="/dashboard"
          backLabel="Dashboard"
          title="Landing CMS"
          isDirty
          canUndo
          canRedo={false}
          onUndo={vi.fn()}
          onRedo={vi.fn()}
          localeMode={'dual' as CmsLocaleMode}
          onLocaleModeChange={vi.fn()}
          onSaveDraft={vi.fn()}
          onPublish={vi.fn()}
          validationIssues={issues}
          onJumpToIssue={(issue) =>
            scrollToFirstValidationIssue(issue, {
              onSelectSection,
              onSelectHeroSubTab,
              onSelectSlideIndex,
              onEnsureLocaleVisible,
            })
          }
          preview={<div>Preview</div>}
        >
          <BilingualField
            label="Slide Headline"
            fieldId="hero.slideItems.2.headline"
            value={{ id: 'Judul', en: '' }}
            onChange={vi.fn()}
            error={lookup.getFieldError('hero', 'slideItems.2.headline')}
          />
        </CmsEditorShell>
      </MemoryRouter>,
    )

    // Act: click issue button in shell banner
    fireEvent.click(
      screen.getByRole('button', { name: 'Slide headline (EN) is required.' }),
    )
    act(() => {
      vi.runAllTimers()
    })

    // Assert: callbacks invoked and EN input focused
    expect(onSelectSection).toHaveBeenCalledWith('hero')
    expect(onSelectHeroSubTab).toHaveBeenCalledWith('slides')
    expect(onSelectSlideIndex).toHaveBeenCalledWith(2)
    expect(onEnsureLocaleVisible).toHaveBeenCalledWith('en')

    const targetInput = document.querySelector(
      '[data-cms-field="hero.slideItems.2.headline.en"]',
    )
    expect(document.activeElement).toBe(targetInput)
  })
})

describe('SectionToolbar & CmsEditorShell container-responsive layout', () => {
  afterEach(async () => {
    await i18n.changeLanguage('en')
  })

  it('uses @container queries and bounded flex-basis so Area Layanan & Dukungan never collides with action buttons', async () => {
    await i18n.changeLanguage('id')
    const onToggleVisible = vi.fn()
    const onRevertSection = vi.fn()
    const onResetDefault = vi.fn()

    // Arrange
    const { container } = render(
      <MemoryRouter>
        <CmsEditorShell
          backTo="/dashboard"
          backLabel="Dasbor"
          title="Landing Content Editor"
          isDirty
          canUndo
          canRedo={false}
          onUndo={vi.fn()}
          onRedo={vi.fn()}
          localeMode="id"
          onLocaleModeChange={vi.fn()}
          onSaveDraft={vi.fn()}
          onPublish={vi.fn()}
          sidebar={<nav aria-label="Section Nav">Nav</nav>}
          preview={<div>Live Preview</div>}
        >
          <SectionToolbar
            sectionKey="supportExplorer"
            visible
            isSectionDirty
            onToggleVisible={onToggleVisible}
            onRevertSection={onRevertSection}
            onResetDefault={onResetDefault}
          />
        </CmsEditorShell>
      </MemoryRouter>,
    )

    // Assert: CmsEditorShell establishes @container/shell and @container/editor instead of viewport-only squeeze
    const shellRoot = container.firstElementChild as HTMLElement
    expect(shellRoot.className).toContain('@container/shell')
    const mainPane = container.querySelector('main') as HTMLElement
    expect(mainPane.className).toContain('@container/editor')

    // Assert: SectionToolbar renders Indonesian heading, description, and all 3 action controls cleanly
    const heading = screen.getByRole('heading', { name: 'Area Layanan & Dukungan' })
    const description = screen.getByText(/Daftar topik konseling & asesmen/i)
    const visibilitySwitch = screen.getByRole('switch', { name: 'Tampilkan di Beranda' })
    const revertBtn = screen.getByRole('button', { name: 'Kembalikan Section Ini' })
    const resetBtn = screen.getByRole('button', { name: 'Reset Default' })

    expect(heading).toBeInTheDocument()
    expect(description).toBeInTheDocument()
    expect(visibilitySwitch).toHaveAttribute('aria-checked', 'true')
    expect(revertBtn).not.toBeDisabled()
    expect(resetBtn).not.toBeDisabled()

    // Guard against regression back to viewport sm:flex-row + zero-basis flex-1 squeeze
    const toolbarCard = heading.closest('[class*="@container/toolbar"]') as HTMLElement | null
    expect(toolbarCard).not.toBeNull()
    const textColumn = description.parentElement as HTMLElement
    expect(textColumn.className).toContain('break-words')
    expect(textColumn.className).toContain('@[44rem]/toolbar:flex-[1_1_18rem]')
    expect(textColumn.className).not.toMatch(/(?:^|\s)flex-1(?:\s|$)/)
    const toolbarRow = textColumn.parentElement as HTMLElement
    expect(toolbarRow.className).toContain('@[44rem]/toolbar:flex-row')
    expect(toolbarRow.className).toContain('@[44rem]/toolbar:flex-wrap')
    expect(toolbarRow.className).not.toContain('sm:flex-row')

    // Act: verify all 3 toolbar actions remain interactive
    fireEvent.click(visibilitySwitch)
    expect(onToggleVisible).toHaveBeenCalledWith(false)

    fireEvent.click(revertBtn)
    expect(onRevertSection).toHaveBeenCalledTimes(1)

    fireEvent.click(resetBtn)
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Reset Section Ini' }))
    expect(onResetDefault).toHaveBeenCalledTimes(1)
  })

  it('toggles desktop preview pane visibility and displays unambiguous status & preview target labels', () => {
    const { rerender } = render(
      <MemoryRouter>
        <CmsEditorShell
          backTo="/dashboard"
          backLabel="Dashboard"
          title="Landing CMS"
          isDirty={false}
          hasActiveDraft={false}
          canUndo={false}
          canRedo={false}
          onUndo={vi.fn()}
          onRedo={vi.fn()}
          localeMode="id"
          onLocaleModeChange={vi.fn()}
          onSaveDraft={vi.fn()}
          onPublish={vi.fn()}
          preview={<div data-testid="desktop-preview-body">Preview Content</div>}
        >
          <div>Editor Body</div>
        </CmsEditorShell>
      </MemoryRouter>,
    )

    expect(screen.getByText('Published')).toBeInTheDocument()
    expect(screen.getByTestId('desktop-preview-body')).toBeInTheDocument()

    const collapseBtn = screen.getByRole('button', { name: 'Hide Preview' })
    fireEvent.click(collapseBtn)
    expect(screen.queryByTestId('desktop-preview-body')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Show Preview' })).toBeInTheDocument()

    rerender(
      <MemoryRouter>
        <CmsEditorShell
          backTo="/dashboard"
          backLabel="Dashboard"
          title="Landing CMS"
          isDirty={false}
          hasActiveDraft
          isMutating
          canUndo={false}
          canRedo={false}
          onUndo={vi.fn()}
          onRedo={vi.fn()}
          localeMode="id"
          onLocaleModeChange={vi.fn()}
          onSaveDraft={vi.fn()}
          onPublish={vi.fn()}
          preview={<div data-testid="desktop-preview-body">Preview Content</div>}
        >
          <div>Editor Body</div>
        </CmsEditorShell>
      </MemoryRouter>,
    )
    expect(screen.getByText('Saving...')).toBeInTheDocument()
  })
})
