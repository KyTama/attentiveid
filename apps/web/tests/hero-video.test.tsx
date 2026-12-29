import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  getDefaultLandingSection,
  validateLandingContentMutation,
  type HeroSlideLayout,
  type LandingContentMutation,
} from '@attentiveid/shared'
import { HeroSlideVisual } from '@/components/landing/HeroSlideVisual'
import { HomepageHero } from '@/components/landing/HomepageHero'
import { getDefaultHeroSlideItems, resolveHeroSlides } from '@/features/content/hero-slides'
import { LandingContentContext } from '@/features/content/landing-content-context'
import {
  getHighlightVideoSoftWarning,
  probeHighlightMediaDimensions,
  toCleanLandingMedia,
  validateHighlightMediaFile,
} from '@/features/content/highlight-media-upload'
import { uploadLandingHighlightMedia } from '@/features/content/service'
import { HeroSlideElementsEditor, withElement } from '@/pages/dashboard/HeroSlideElementsEditor'

const { reducedMotionState } = vi.hoisted(() => ({
  reducedMotionState: { value: false },
}))

vi.mock('framer-motion', async (importOriginal) => {
  const actual = await importOriginal<typeof import('framer-motion')>()
  return {
    ...actual,
    useReducedMotion: () => reducedMotionState.value,
  }
})

afterEach(() => {
  reducedMotionState.value = false
  cleanup()
  vi.restoreAllMocks()
})

const createMedia = (reference: string, width = 1280, height = 720, altText = 'Video highlight') => ({
  reference,
  width,
  height,
  alt: { id: altText, en: altText },
})

const resolveLayoutSlide = (
  layout: HeroSlideLayout,
  reference: string,
  options?: { width?: number; height?: number; hidden?: string[]; locale?: 'id' | 'en' }
) => {
  const slides = getDefaultHeroSlideItems()
  const idx = slides.findIndex((slide) => slide.layout === layout)
  slides[idx] = {
    ...slides[idx]!,
    media: createMedia(reference, options?.width, options?.height),
    elements: (options?.hidden ?? []).map((key) => ({ key, hidden: true })),
  }
  return resolveHeroSlides({ slideItems: slides }, options?.locale ?? 'id')[idx]!
}

describe('hero highlight video support', () => {
  it('sets isVideo based on resolved media reference across locales', () => {
    const slides = getDefaultHeroSlideItems()
    slides[0] = { ...slides[0]!, media: createMedia('media/landing/hero-practice.mp4') }
    slides[1] = {
      ...slides[1]!,
      media: createMedia('media/landing/hero-garden.webp'),
      mediaEn: createMedia('media/landing/hero-garden-en.WEBM?v=1'),
    }
    slides[2] = { ...slides[2]!, media: createMedia('media/landing/hero-big10.png') }

    const resolvedId = resolveHeroSlides({ slideItems: slides }, 'id')
    const resolvedEn = resolveHeroSlides({ slideItems: slides }, 'en')

    expect(resolvedId[0]!.isVideo).toBe(true)
    expect(resolvedId[1]!.isVideo).toBe(false)
    expect(resolvedEn[1]!.isVideo).toBe(true)
    expect(resolvedId[2]!.isVideo).toBe(false)
    expect(resolvedId[3]!.isVideo).toBe(false)
    expect(resolvedId[4]!.isVideo).toBe(false)
  })

  it.each<{ layout: HeroSlideLayout; ref: string; width: number; height: number; hidden?: string[] }>([
    { layout: 'practice', ref: '/media/landing/practice.mp4', width: 1080, height: 1440 },
    { layout: 'pet-garden', ref: '/media/landing/garden.webm', width: 1200, height: 1600 },
    { layout: 'big10', ref: '/media/landing/big10.mp4', width: 1448, height: 1086 },
    { layout: 'scientific-brief', ref: '/media/landing/brief-sheet.mp4', width: 1653, height: 1240 },
    {
      layout: 'scientific-brief',
      ref: '/media/landing/brief-full.webm',
      width: 1600,
      height: 1600,
      hidden: ['leftSheet', 'rightSheet', 'stat', 'badge', 'pill'],
    },
    { layout: 'wisdom-ella', ref: '/media/landing/ella.mp4', width: 600, height: 750 },
  ])('renders accessible zero-CLS <video> for $layout layout ($ref)', ({ layout, ref, width, height, hidden }) => {
    const slide = resolveLayoutSlide(layout, ref, { width, height, hidden })
    const { container } = render(<HeroSlideVisual slide={slide} isId isActive />)

    const video = container.querySelector(`video[src="${ref}"]`) as HTMLVideoElement | null
    expect(video).not.toBeNull()
    expect(container.querySelector(`img[src="${ref}"]`)).toBeNull()
    expect(video!.getAttribute('width')).toBe(String(width))
    expect(video!.getAttribute('height')).toBe(String(height))
    expect(video!.muted).toBe(true)
    expect(video!.hasAttribute('loop')).toBe(true)
    expect(video!.hasAttribute('playsinline')).toBe(true)
    expect(video!.getAttribute('preload')).toBe('metadata')
    expect(video!.getAttribute('aria-label')).toBe('Video highlight')
    expect(video!.getAttribute('loading')).toBeNull()
  })

  it('renders <video> for element overrides while keeping sibling slots as <img>', () => {
    const slides = getDefaultHeroSlideItems()
    let petGarden = slides[1]!
    petGarden = withElement(petGarden, 'kittens', { media: createMedia('media/landing/kittens-clip.webm', 960, 1280) })
    petGarden = withElement(petGarden, 'circlePhoto', { media: createMedia('media/landing/circle-clip.webm', 960, 1280) })
    slides[1] = petGarden

    const resolved = resolveHeroSlides({ slideItems: slides }, 'id')[1]!
    const { container } = render(<HeroSlideVisual slide={resolved} isId isActive />)

    expect(container.querySelector('video[src="/media/landing/kittens-clip.webm"]')).not.toBeNull()
    expect(container.querySelector('video[src="/media/landing/circle-clip.webm"]')).not.toBeNull()
    expect(container.querySelector('img[src="/images/hero-v3/slide-02-cat-main.jpg"]')).not.toBeNull()
    expect(container.querySelector('img[src="/images/hero-v3/slide-02-cat-tabby.jpg"]')).not.toBeNull()
  })

  it('pauses video and disables autoplay when isActive is false or reduced motion is preferred', () => {
    const pauseSpy = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
    const playSpy = vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.resolve())

    const slide = resolveLayoutSlide('practice', '/media/landing/inactive.mp4', { width: 1280, height: 720 })
    const { container, rerender } = render(<HeroSlideVisual slide={slide} isId isActive={false} />)

    const video = container.querySelector('video') as HTMLVideoElement
    expect(video.autoplay).toBe(false)
    expect(pauseSpy).toHaveBeenCalledTimes(1)
    expect(playSpy).not.toHaveBeenCalled()

    // Also verifies native jsdom call without spy throws nothing
    pauseSpy.mockRestore()
    playSpy.mockRestore()
    expect(() => rerender(<HeroSlideVisual slide={slide} isId isActive={false} />)).not.toThrow()

    // Reduced motion preference prevents autoplay even when active
    reducedMotionState.value = true
    cleanup()
    const reducedPauseSpy = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
    const reducedPlaySpy = vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.resolve())
    const reducedView = render(<HeroSlideVisual slide={slide} isId isActive />)
    const reducedVideo = reducedView.container.querySelector('video') as HTMLVideoElement
    expect(reducedVideo.autoplay).toBe(false)
    expect(reducedPauseSpy).toHaveBeenCalledTimes(1)
    expect(reducedPlaySpy).not.toHaveBeenCalled()
  })

  it('uploads highlight media via FormData and surfaces server errors', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        status: 'uploaded',
        message: 'Uploaded',
        media: {
          id: 'media-1',
          reference: '/media/landing/hero-clip.mp4',
          width: 1280,
          height: 720,
          mimeType: 'video/mp4',
          kind: 'video',
          alt: { id: 'Clip ID', en: 'Clip EN' },
        },
      }),
    })
    vi.stubGlobal('fetch', fetchMock)

    const file = new File(['video-bytes'], 'clip.mp4', { type: 'video/mp4' })
    const result = await uploadLandingHighlightMedia(
      file,
      {
        sectionKey: 'hero',
        itemPosition: 0,
        altId: 'Clip ID',
        altEn: 'Clip EN',
        width: 1280,
        height: 720,
        durationSeconds: 12.5,
      },
      { headers: { 'Content-Type': 'application/json', 'x-csrf-token': 'token-123' } }
    )

    expect(result.media.reference).toBe('/media/landing/hero-clip.mp4')
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0]! as [string, RequestInit]
    expect(url).toMatch(/\/api\/admin\/landing\/upload-highlight-media$/)
    expect(init.method).toBe('POST')
    expect(init.credentials).toBe('include')
    expect((init.headers as Record<string, string>)['Content-Type']).toBeUndefined()
    expect((init.headers as Record<string, string>)['x-csrf-token']).toBe('token-123')

    const body = init.body as FormData
    expect(body.get('file')).toBe(file)
    expect(body.get('sectionKey')).toBe('hero')
    expect(body.get('itemPosition')).toBe('0')
    expect(body.get('width')).toBe('1280')
    expect(body.get('height')).toBe('720')
    expect(body.get('durationSeconds')).toBe('12.5')

    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 413,
      json: async () => ({ message: 'Ukuran video maksimal 15 MB.' }),
    })
    await expect(uploadLandingHighlightMedia(file)).rejects.toThrow('Ukuran video maksimal 15 MB.')

    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 400,
      json: async () => {
        throw new Error('bad json')
      },
    })
    await expect(uploadLandingHighlightMedia(file)).rejects.toThrow('Gagal mengunggah media highlight (400)')
  })

  it('validates highlight image & video sizes, mimes, and extension fallbacks', () => {
    const validImg = new File(['img'], 'hero.webp', { type: 'image/webp' })
    expect(validateHighlightMediaFile(validImg)).toEqual({ kind: 'image' })

    const fallbackImg = new File(['img'], 'hero.jpg', { type: '' })
    expect(validateHighlightMediaFile(fallbackImg)).toEqual({ kind: 'image' })

    const oversizedImg = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'huge.png', { type: 'image/png' })
    const imgErr = validateHighlightMediaFile(oversizedImg)
    expect('error' in imgErr && imgErr.error).toContain('melebihi batas maksimal 5 MB')

    const validVideo = new File(['vid'], 'clip.mp4', { type: 'video/mp4' })
    expect(validateHighlightMediaFile(validVideo)).toEqual({ kind: 'video' })

    const fallbackWebm = new File(['vid'], 'clip.webm', { type: '' })
    expect(validateHighlightMediaFile(fallbackWebm)).toEqual({ kind: 'video' })

    const mediumVideo = new File([new Uint8Array(12 * 1024 * 1024)], 'medium.mp4', { type: 'video/mp4' })
    expect(validateHighlightMediaFile(mediumVideo)).toEqual({ kind: 'video' })
    expect(getHighlightVideoSoftWarning(mediumVideo.size)).toContain('di bawah 10 MB')
    expect(getHighlightVideoSoftWarning(4 * 1024 * 1024)).toBeNull()
    expect(getHighlightVideoSoftWarning(10 * 1024 * 1024)).toBeNull()
    expect(getHighlightVideoSoftWarning(17 * 1024 * 1024)).toBeNull()

    const oversizedVideo = new File([new Uint8Array(17 * 1024 * 1024)], 'heavy.mp4', { type: 'video/mp4' })
    const vidErr = validateHighlightMediaFile(oversizedVideo)
    expect('error' in vidErr && vidErr.error).toContain('melebihi batas maksimal 16 MB')

    const movFile = new File(['mov'], 'iphone.mov', { type: 'video/quicktime' })
    const movErr = validateHighlightMediaFile(movFile)
    expect('error' in movErr && movErr.error).toContain('Format file tidak didukung')
    expect('error' in movErr && movErr.error).toContain('maks 16 MB')

    const movFallback = new File(['mov'], 'iphone.mov', { type: '' })
    expect('error' in validateHighlightMediaFile(movFallback)).toBe(true)

    const gifFile = new File(['gif'], 'anim.gif', { type: 'image/gif' })
    expect('error' in validateHighlightMediaFile(gifFile)).toBe(true)
  })

  it('strips extra upload metadata in toCleanLandingMedia so landing schema validation passes', () => {
    const dirtyUploadResponse = {
      id: 'media-123',
      reference: 'media/landing/hero-slide-1.mp4',
      width: 1280,
      height: 720,
      kind: 'video',
      mimeType: 'video/mp4',
      alt: { id: 'Video Slide 1', en: 'Hero Slide 1' },
    } as const

    const cleaned = toCleanLandingMedia(dirtyUploadResponse)
    expect(cleaned).toEqual({
      reference: 'media/landing/hero-slide-1.mp4',
      width: 1280,
      height: 720,
      alt: { id: 'Video Slide 1', en: 'Hero Slide 1' },
    })
    expect('id' in cleaned).toBe(false)
    expect('kind' in cleaned).toBe(false)
    expect('mimeType' in cleaned).toBe(false)

    const loc = (value: string) => ({ id: value, en: value })
    const items = (prefix: string) =>
      Array.from({ length: 3 }, (_, position) => ({
        id: `${prefix}-${position}`,
        position,
        title: loc(`${prefix} ${position}`),
        description: loc(`${prefix} desc ${position}`),
      }))
    const slideItems = getDefaultHeroSlideItems()
    slideItems[0] = { ...slideItems[0]!, media: cleaned }

    const valid = validateLandingContentMutation({
      sections: [
        { key: 'hero', visible: true, headline: loc('H'), description: loc('D'), media: cleaned, slides: [cleaned], slideItems, primaryCta: loc('P'), secondaryCta: loc('S'), items: items('m') },
        { key: 'supportExplorer', visible: true, headline: loc('H'), description: loc('D'), items: items('se') },
        { key: 'carePromise', visible: true, headline: loc('H'), description: loc('D'), items: items('cp') },
        { key: 'featuredPsychologists', visible: true, headline: loc('H'), description: loc('D') },
        { key: 'careJourney', visible: true, headline: loc('H'), description: loc('D'), items: items('cj') },
        { key: 'clientStories', visible: true, headline: loc('H'), description: loc('D'), items: items('cs') },
        { key: 'consultationReassurance', visible: true, headline: loc('H'), description: loc('D'), sessionLabel: loc('SL'), price: loc('PR'), priceUnit: loc('PU'), primaryCta: loc('P') },
        { key: 'frequentlyAskedQuestions', visible: true, headline: loc('H'), description: loc('D'), items: items('fq') },
        { key: 'closingInvitation', visible: true, headline: loc('H'), description: loc('D'), primaryCta: loc('P'), contact: loc('C') },
        getDefaultLandingSection('ourLocations'),
      ],
    })
    expect(valid).toBe(true)
  })

  it('probes video metadata, rejects duration > 30s, and always revokes object URLs', async () => {
    const originalCreateObjectURL = URL.createObjectURL
    const originalRevokeObjectURL = URL.revokeObjectURL
    const createSpy = vi.fn(() => 'blob:mock-video-url')
    const revokeSpy = vi.fn()
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createSpy, writable: true })
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revokeSpy, writable: true })

    try {
      const originalCreateElement = document.createElement.bind(document)
      let createdVideo: HTMLVideoElement | null = null
      vi.spyOn(document, 'createElement').mockImplementation((tagName: string, options?: ElementCreationOptions) => {
        const el = originalCreateElement(tagName, options)
        if (tagName.toLowerCase() === 'video') {
          createdVideo = el as HTMLVideoElement
        }
        return el
      })

      // 1) Reject > 30s video (duration = 45)
      const longFile = new File(['long'], 'long.mp4', { type: 'video/mp4' })
      const longPromise = probeHighlightMediaDimensions(longFile, 'video')
      expect(createdVideo).not.toBeNull()
      Object.defineProperty(createdVideo!, 'duration', { configurable: true, value: 45 })
      Object.defineProperty(createdVideo!, 'videoWidth', { configurable: true, value: 1920 })
      Object.defineProperty(createdVideo!, 'videoHeight', { configurable: true, value: 1080 })
      createdVideo!.onloadedmetadata?.(new Event('loadedmetadata'))

      await expect(longPromise).rejects.toThrow('Durasi video (45 detik) melebihi batas maksimal 30 detik')
      expect(revokeSpy).toHaveBeenCalledWith('blob:mock-video-url')

      // 2) Resolve valid <= 30s video metadata
      const okFile = new File(['ok'], 'short.webm', { type: 'video/webm' })
      const okPromise = probeHighlightMediaDimensions(okFile, 'video')
      Object.defineProperty(createdVideo!, 'duration', { configurable: true, value: 12.345 })
      Object.defineProperty(createdVideo!, 'videoWidth', { configurable: true, value: 1280 })
      Object.defineProperty(createdVideo!, 'videoHeight', { configurable: true, value: 720 })
      createdVideo!.onloadedmetadata?.(new Event('loadedmetadata'))

      await expect(okPromise).resolves.toEqual({ width: 1280, height: 720, durationSeconds: 12.35 })
      expect(revokeSpy).toHaveBeenCalledTimes(2)

      // 3) Fallback timer resolves without hanging in jsdom when events do not fire
      const fallbackFile = new File(['fb'], 'fallback.mp4', { type: 'video/mp4' })
      await expect(probeHighlightMediaDimensions(fallbackFile, 'video', { width: 1600, height: 901 })).resolves.toEqual({
        width: 1600,
        height: 901,
      })
      expect(revokeSpy).toHaveBeenCalledTimes(3)
    } finally {
      Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: originalCreateObjectURL, writable: true })
      Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: originalRevokeObjectURL, writable: true })
    }
  })

  it('HeroSlideElementsEditor uploads a .webm English visual cleanly and renders <video> preview', async () => {
    let currentSlide = getDefaultHeroSlideItems()[0]!
    const uploadMock = vi.fn().mockResolvedValue({
      id: 'extra-id',
      kind: 'video',
      mimeType: 'video/webm',
      reference: 'media/landing/hero-slide-1-en.webm',
      width: 1280,
      height: 720,
      alt: { id: 'Video slide 1', en: 'Hero slide 1 video' },
    })

    const { container, rerender } = render(
      <HeroSlideElementsEditor
        slide={currentSlide}
        upload={uploadMock}
        onChange={(updater) => {
          currentSlide = updater(currentSlide)
        }}
      />
    )

    const input = screen.getByLabelText('Unggah foto / video English') as HTMLInputElement
    const webmFile = new File(['webm-bytes'], 'hero-en.webm', { type: 'video/webm' })
    fireEvent.change(input, { target: { files: [webmFile] } })

    await waitFor(() => {
      expect(uploadMock).toHaveBeenCalledWith(webmFile, 'photo-en')
      expect(currentSlide.mediaEn).toEqual({
        reference: 'media/landing/hero-slide-1-en.webm',
        width: 1280,
        height: 720,
        alt: { id: 'Video slide 1', en: 'Hero slide 1 video' },
      })
    })
    expect('id' in (currentSlide.mediaEn as Record<string, unknown>)).toBe(false)
    expect('kind' in (currentSlide.mediaEn as Record<string, unknown>)).toBe(false)
    expect('mimeType' in (currentSlide.mediaEn as Record<string, unknown>)).toBe(false)

    rerender(
      <HeroSlideElementsEditor
        slide={currentSlide}
        upload={uploadMock}
        onChange={(updater) => {
          currentSlide = updater(currentSlide)
        }}
      />
    )

    const previewVideo = container.querySelector('video[src="/media/landing/hero-slide-1-en.webm"]') as HTMLVideoElement | null
    expect(previewVideo).not.toBeNull()
    expect(previewVideo!.getAttribute('width')).toBe('140')
    expect(previewVideo!.getAttribute('height')).toBe('100')
  })

  it('adapts pet-garden mosaic when right cat photos are hidden', () => {
    const defaultSlide = resolveLayoutSlide('pet-garden', '/media/landing/garden.mp4', { width: 1200, height: 1600 })
    const defaultView = render(<HeroSlideVisual slide={defaultSlide} isId isActive />)
    const defaultVideoWrapper = defaultView.container.querySelector('video[src="/media/landing/garden.mp4"]')?.parentElement
    expect(defaultVideoWrapper?.className).toContain('row-span-2')
    expect(defaultVideoWrapper?.className).not.toContain('col-span-2')
    expect(defaultView.container.querySelector('img[src="/images/hero-v3/slide-02-cat-kittens.jpg"]')).not.toBeNull()
    expect(defaultView.container.querySelector('img[src="/images/hero-v3/slide-02-cat-tabby.jpg"]')).not.toBeNull()
    defaultView.unmount()

    // Hiding both kittensBox & tabbyBox expands main video col-span-2 and docks circle bottom-left
    const fullSlide = resolveLayoutSlide('pet-garden', '/media/landing/garden.mp4', {
      width: 1280,
      height: 720,
      hidden: ['kittensBox', 'tabbyBox'],
    })
    const fullView = render(<HeroSlideVisual slide={fullSlide} isId isActive />)
    const fullVideoWrapper = fullView.container.querySelector('video[src="/media/landing/garden.mp4"]')?.parentElement
    expect(fullVideoWrapper?.className).toContain('col-span-2')
    expect(fullVideoWrapper?.className).toContain('row-span-2')
    const circleImgWrapper = fullView.container.querySelector('img[src="/images/hero-v3/slide-02-cat-nap.jpg"]')?.parentElement
    expect(circleImgWrapper?.className).toContain('left-4')
    fullView.unmount()

    // Hiding only tabbyBox expands kittensBox row-span-2
    const oneRightSlide = resolveLayoutSlide('pet-garden', '/media/landing/garden.mp4', {
      width: 1200,
      height: 1600,
      hidden: ['tabbyBox'],
    })
    const oneRightView = render(<HeroSlideVisual slide={oneRightSlide} isId isActive />)
    const kittensWrapper = oneRightView.container.querySelector('img[src="/images/hero-v3/slide-02-cat-kittens.jpg"]')?.parentElement
    expect(kittensWrapper?.className).toContain('row-span-2')
    expect(oneRightView.container.querySelector('img[src="/images/hero-v3/slide-02-cat-tabby.jpg"]')).toBeNull()
  })

  it('uses uniform default framing on big10 (contain custom image on warm backdrop vs uniform cover video)', () => {
    const imgSlide = resolveLayoutSlide('big10', '/media/landing/big10-custom.png', { width: 1448, height: 1086 })
    const imgView = render(<HeroSlideVisual slide={imgSlide} isId isActive />)
    const imgRoot = imgView.container.firstElementChild as HTMLElement
    expect(imgRoot.className).toContain('bg-[#F6F0E6]')
    const imgEl = imgView.container.querySelector('img[src="/media/landing/big10-custom.png"]')!
    expect(imgEl.className).toContain('object-contain')
    imgView.unmount()

    const vidSlide = resolveLayoutSlide('big10', '/media/landing/big10-demo.mp4', { width: 1280, height: 720 })
    const vidView = render(<HeroSlideVisual slide={vidSlide} isId isActive />)
    const vidEl = vidView.container.querySelector('video[src="/media/landing/big10-demo.mp4"]')!
    expect(vidEl.className).toContain('object-cover')
    expect(vidEl.className).toContain('object-center')
  })

  it('adapts scientific-brief between bounded sheet video and full-bleed video with stat & pill overlays', () => {
    // Portrait video in paper-sheet mode stays bounded
    const sheetSlide = resolveLayoutSlide('scientific-brief', '/media/landing/portrait-brief.mp4', {
      width: 720,
      height: 1280,
    })
    const sheetView = render(<HeroSlideVisual slide={sheetSlide} isId isActive />)
    const sheetVideo = sheetView.container.querySelector('video[src="/media/landing/portrait-brief.mp4"]')!
    expect(sheetVideo.className).toContain('aspect-[4/3]')
    expect(sheetVideo.className).toContain('max-h-[190px]')
    sheetView.unmount()

    // Hiding leftSheet, rightSheet, badge while keeping stat & pill renders full-bleed video + overlays
    const overlayFullSlide = resolveLayoutSlide('scientific-brief', '/media/landing/full-brief.mp4', {
      width: 1280,
      height: 720,
      hidden: ['leftSheet', 'rightSheet', 'badge'],
    })
    const overlayView = render(<HeroSlideVisual slide={overlayFullSlide} isId isActive />)
    const fullVideo = overlayView.container.querySelector('video[src="/media/landing/full-brief.mp4"]')!
    expect(fullVideo.className).toContain('h-full w-full object-cover')
    expect(overlayView.container.querySelector('img[src="/images/hero-v3/slide-04-brief-dec.png"]')).toBeNull()
    expect(overlayView.container.querySelector('img[src="/images/hero-v3/slide-04-brief-catdog.png"]')).toBeNull()
    expect(screen.getByText('1 dari 5')).toBeDefined()
    expect(screen.getByText('Terbit tiap bulan')).toBeDefined()
  })

  it('renders scientific-brief sub-element videos with uploaded dimensions and bounded aspect classes alongside main video', () => {
    const slides = getDefaultHeroSlideItems()
    let briefSlide = {
      ...slides[3]!,
      media: createMedia('/media/landing/brief-main.mp4', 936, 720, 'Main brief video'),
    }
    briefSlide = withElement(briefSlide, 'leftImage', {
      media: createMedia('/media/landing/brief-left.mp4', 480, 470, 'Left sheet video'),
    })
    briefSlide = withElement(briefSlide, 'rightImage', {
      media: createMedia('/media/landing/brief-right.mp4', 480, 480, 'Right sheet video'),
    })
    slides[3] = briefSlide

    const resolved = resolveHeroSlides({ slideItems: slides }, 'id')[3]!
    const { container } = render(<HeroSlideVisual slide={resolved} isId isActive />)

    const mainVideo = container.querySelector('video[src="/media/landing/brief-main.mp4"]') as HTMLVideoElement | null
    const leftVideo = container.querySelector('video[src="/media/landing/brief-left.mp4"]') as HTMLVideoElement | null
    const rightVideo = container.querySelector('video[src="/media/landing/brief-right.mp4"]') as HTMLVideoElement | null

    expect(mainVideo).not.toBeNull()
    expect(leftVideo).not.toBeNull()
    expect(rightVideo).not.toBeNull()

    expect(mainVideo!.getAttribute('width')).toBe('936')
    expect(mainVideo!.getAttribute('height')).toBe('720')
    expect(mainVideo!.className).toContain('aspect-[4/3]')
    expect(mainVideo!.className).toContain('max-h-[190px]')

    expect(leftVideo!.getAttribute('width')).toBe('480')
    expect(leftVideo!.getAttribute('height')).toBe('470')
    expect(leftVideo!.className).toContain('aspect-[4/3]')
    expect(leftVideo!.className).toContain('max-h-[220px]')

    expect(rightVideo!.getAttribute('width')).toBe('480')
    expect(rightVideo!.getAttribute('height')).toBe('480')
    expect(rightVideo!.className).toContain('aspect-[4/3]')
    expect(rightVideo!.className).toContain('max-h-[160px]')
    expect(rightVideo!.className).toContain('sm:max-h-[230px]')
  })

  it('expands wisdom-ella arch to full width when quote and focus cards are hidden', () => {
    const splitSlide = resolveLayoutSlide('wisdom-ella', '/media/landing/ella.mp4', { width: 600, height: 750 })
    const splitView = render(<HeroSlideVisual slide={splitSlide} isId isActive />)
    const splitArch = splitView.container.querySelector('video[src="/media/landing/ella.mp4"]')?.parentElement
    expect(splitArch?.className).toContain('lg:w-[64%]')
    splitView.unmount()

    const fullSlide = resolveLayoutSlide('wisdom-ella', '/media/landing/ella.mp4', {
      width: 1280,
      height: 720,
      hidden: ['quote', 'focus'],
    })
    const fullView = render(<HeroSlideVisual slide={fullSlide} isId isActive />)
    const fullArch = fullView.container.querySelector('video[src="/media/landing/ella.mp4"]')?.parentElement
    expect(fullArch?.className).toContain('lg:w-full')
    expect(fullArch?.className).not.toContain('lg:w-[64%]')
  })

  it('renders practice video with uniform object-cover framing and standard bottom gradient overlay', () => {
    const practiceSlide = resolveLayoutSlide('practice', '/media/landing/practice-screen.mp4', {
      width: 1280,
      height: 720,
    })
    const { container } = render(<HeroSlideVisual slide={practiceSlide} isId isActive />)
    const root = container.firstElementChild as HTMLElement
    expect(root.className).toContain('bg-[#ECE3D4]')
    const video = container.querySelector('video[src="/media/landing/practice-screen.mp4"]')!
    expect(video.className).toContain('object-cover')
    expect(video.className).toContain('object-center')
    expect(container.querySelector('.bg-gradient-to-t')).not.toBeNull()
  })

  it('extends HomepageHero autoplay dwell to match active video duration (up to 30s) on loadedmetadata', async () => {
    vi.useFakeTimers()
    try {
      const slides = getDefaultHeroSlideItems()
      slides[0] = { ...slides[0]!, media: createMedia('media/landing/hero-14s.mp4', 1280, 720) }
      const localized = (v: string) => ({ id: v, en: v })
      const heroContent: LandingContentMutation = {
        sections: [
          {
            key: 'hero',
            visible: true,
            headline: localized('Headline'),
            description: localized('Desc'),
            primaryCta: localized('Book'),
            secondaryCta: localized('Explore'),
            slideItems: slides,
            items: [
              { id: 'm-1', position: 0, title: localized('Sesi'), description: localized('3.000+') },
              { id: 'm-2', position: 1, title: localized('Psikolog'), description: localized('18') },
              { id: 'm-3', position: 2, title: localized('Rating'), description: localized('5,0') },
            ],
          },
        ] as unknown as LandingContentMutation['sections'],
      }

      const { container } = render(
        <MemoryRouter>
          <LandingContentContext.Provider value={{ locale: 'id', content: heroContent }}>
            <HomepageHero />
          </LandingContentContext.Provider>
        </MemoryRouter>
      )

      const video = container.querySelector('video[src="/media/landing/hero-14s.mp4"]') as HTMLVideoElement
      expect(video).not.toBeNull()
      Object.defineProperty(video, 'duration', { configurable: true, value: 14 })
      fireEvent.loadedMetadata(video)

      const tabs = screen.getAllByRole('tab')
      expect(tabs[0]).toHaveAttribute('aria-selected', 'true')

      // Standard 7s would have already switched; with 14s video, slide 1 remains active at 7.5s
      await act(async () => {
        await vi.advanceTimersByTimeAsync(7500)
      })
      expect(screen.getAllByRole('tab')[0]).toHaveAttribute('aria-selected', 'true')

      // After 14s total, carousel advances to slide 2
      await act(async () => {
        await vi.advanceTimersByTimeAsync(7000)
      })
      expect(screen.getAllByRole('tab')[1]).toHaveAttribute('aria-selected', 'true')
    } finally {
      vi.useRealTimers()
    }
  })

  it('shows custom Big 10 callout in HeroSlideElementsEditor when slide.media is set', () => {
    const slides = getDefaultHeroSlideItems()
    const big10Slide = {
      ...slides[2]!,
      media: createMedia('media/landing/big10-video.mp4', 1280, 720),
    }

    render(<HeroSlideElementsEditor slide={big10Slide} upload={vi.fn()} onChange={vi.fn()} />)
    expect(screen.getByText(/Visual utama kustom sedang aktif pada desain Big 10/i)).toBeDefined()
  })

  it('HeroSlideElementsEditor shows soft warning notice for > 10 MB video and omits it for < 10 MB video', async () => {
    let currentSlide = getDefaultHeroSlideItems()[0]!
    const uploadMock = vi.fn().mockResolvedValue({
      reference: 'media/landing/hero-slide-1-en.mp4',
      width: 1280,
      height: 720,
      alt: { id: 'Video slide 1', en: 'Hero slide 1 video' },
    })

    render(
      <HeroSlideElementsEditor
        slide={currentSlide}
        upload={uploadMock}
        onChange={(updater) => {
          currentSlide = updater(currentSlide)
        }}
      />
    )

    const input = screen.getByLabelText('Unggah foto / video English') as HTMLInputElement
    const mediumMp4 = new File([new Uint8Array(12 * 1024 * 1024)], 'medium-en.mp4', { type: 'video/mp4' })
    fireEvent.change(input, { target: { files: [mediumMp4] } })

    await waitFor(() => {
      expect(uploadMock).toHaveBeenCalledTimes(1)
      expect(screen.getByRole('status').textContent).toContain('di bawah 10 MB')
    })

    const smallMp4 = new File([new Uint8Array(4 * 1024 * 1024)], 'small-en.mp4', { type: 'video/mp4' })
    fireEvent.change(input, { target: { files: [smallMp4] } })

    await waitFor(() => {
      expect(uploadMock).toHaveBeenCalledTimes(2)
      expect(screen.queryByRole('status')).toBeNull()
    })
  })
})
