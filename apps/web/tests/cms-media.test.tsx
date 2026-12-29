import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { createDefaultLandingContent } from '@attentiveid/shared'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MediaPickerField } from '@/components/cms'
import { CareJourney } from '@/components/landing/CareJourney'
import { CarePromise } from '@/components/landing/CarePromise'
import { ClosingInvitation } from '@/components/landing/ClosingInvitation'
import { ConsultationReassurance } from '@/components/landing/ConsultationReassurance'
import { FrequentlyAskedQuestions } from '@/components/landing/FrequentlyAskedQuestions'
import { OurLocations } from '@/components/landing/OurLocations'
import { SupportExplorer } from '@/components/landing/SupportExplorer'
import {
  extractMediaMetadata,
  getMediaFallback,
  resolveCmsMediaUrl,
  validateCmsMedia,
} from '@/features/content/cms-media'
import { LandingContentContext } from '@/features/content/landing-content-context'

describe('centralized CMS media helpers and landing resolution', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('validates image and video constraints in validateCmsMedia', () => {
    const validImg = new File(['ok'], 'photo.webp', { type: 'image/webp' })
    Object.defineProperty(validImg, 'size', { value: 1024 * 1024 })
    expect(validateCmsMedia(validImg)).toEqual({ valid: true, kind: 'image' })

    const bigImg = new File(['big'], 'photo.jpg', { type: 'image/jpeg' })
    Object.defineProperty(bigImg, 'size', { value: 6 * 1024 * 1024 })
    expect(validateCmsMedia(bigImg)).toMatchObject({ valid: false })

    const validVideo = new File(['vid'], 'clip.mp4', { type: 'video/mp4' })
    Object.defineProperty(validVideo, 'size', { value: 12 * 1024 * 1024 })
    expect(validateCmsMedia(validVideo, { allowVideo: false })).toMatchObject({ valid: false })
    expect(validateCmsMedia(validVideo, { allowVideo: true })).toMatchObject({
      valid: true,
      kind: 'video',
      warning: expect.stringMatching(/10 MB/i),
    })

    const tooBigVideo = new File(['vid'], 'huge.webm', { type: 'video/webm' })
    Object.defineProperty(tooBigVideo, 'size', { value: 17 * 1024 * 1024 })
    expect(validateCmsMedia(tooBigVideo, { allowVideo: true })).toMatchObject({ valid: false })
  })

  it('probes metadata and rejects videos exceeding 30 seconds in extractMediaMetadata', async () => {
    const createObjectURL = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-video')
    const revokeObjectURL = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    const originalCreateElement = document.createElement.bind(document)

    vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
      const el = originalCreateElement(tagName)
      if (tagName === 'video') {
        Object.defineProperty(el, 'duration', { value: 34, configurable: true })
        Object.defineProperty(el, 'videoWidth', { value: 1280, configurable: true })
        Object.defineProperty(el, 'videoHeight', { value: 720, configurable: true })
        Object.defineProperty(el, 'src', {
          set() {
            queueMicrotask(() => {
              el.onloadedmetadata?.(new Event('loadedmetadata'))
            })
          },
          configurable: true,
        })
      }
      return el
    })

    const longVideo = new File(['vid'], 'long.mp4', { type: 'video/mp4' })
    await expect(extractMediaMetadata(longVideo)).rejects.toThrow(/30 detik/i)
    expect(createObjectURL).toHaveBeenCalledTimes(1)
    expect(revokeObjectURL).toHaveBeenCalledTimes(1)
  })

  it('cycles CareJourney fallback images for steps 4 and 5 and preserves https:// URLs across landing sections', () => {
    const content = createDefaultLandingContent()

    // CareJourney: add steps 4 and 5 without custom media, and step 1 with https:// media
    const journey = content.sections[4]
    journey.items[0]!.media = { reference: 'https://cdn.example.com/journey-1.webp', width: 800, height: 500 }
    journey.items.push(
      {
        id: 'step-4',
        position: 3,
        title: { id: 'Langkah 4', en: 'Step 4' },
        description: { id: 'Desc 4', en: 'Desc 4' },
      },
      {
        id: 'step-5',
        position: 4,
        title: { id: 'Langkah 5', en: 'Step 5' },
        description: { id: 'Desc 5', en: 'Desc 5' },
      },
    )

    // Other sections with https:// and managed media/... references
    content.sections[1].items[0]!.media = { reference: 'https://cdn.example.com/support-1.webp', width: 600, height: 400 }
    content.sections[2].items[0]!.media = { reference: 'https://cdn.example.com/promise-1.webp', width: 64, height: 64 }
    content.sections[6].media = { reference: 'https://cdn.example.com/pricing.webp', width: 919, height: 1431 }
    content.sections[7].media = { reference: 'https://cdn.example.com/faq.webp', width: 538, height: 410 }
    content.sections[8].media = { reference: 'https://cdn.example.com/closing.webp', width: 680, height: 614 }
    content.sections[9].branches[0]!.media = { reference: 'https://cdn.example.com/loc-1.webp', width: 800, height: 500 }

    render(
      <MemoryRouter>
        <LandingContentContext.Provider value={{ content, locale: 'en', mode: 'published' }}>
          <SupportExplorer />
          <CarePromise />
          <CareJourney />
          <ConsultationReassurance />
          <FrequentlyAskedQuestions />
          <ClosingInvitation />
          <OurLocations />
        </LandingContentContext.Provider>
      </MemoryRouter>,
    )

    const images = Array.from(document.querySelectorAll('img'))
    const srcs = images.map((img) => img.getAttribute('src'))

    // Never double-prefix https:// with /https:// and never leave src undefined
    expect(srcs.some((src) => src?.startsWith('/https://'))).toBe(false)
    expect(srcs.every((src) => typeof src === 'string' && src.length > 0)).toBe(true)

    expect(srcs).toContain('https://cdn.example.com/journey-1.webp')
    expect(srcs).toContain('https://cdn.example.com/support-1.webp')
    expect(srcs).toContain('https://cdn.example.com/promise-1.webp')
    expect(srcs).toContain('https://cdn.example.com/pricing.webp')
    expect(srcs).toContain('https://cdn.example.com/faq.webp')
    expect(srcs).toContain('https://cdn.example.com/closing.webp')
    expect(srcs).toContain('https://cdn.example.com/loc-1.webp')

    // Steps 4 & 5 cycled safely onto baked-in journey images
    expect(screen.getByRole('img', { name: 'Step 4' })).toHaveAttribute(
      'src',
      getMediaFallback('care-journey', 3).src,
    )
    expect(screen.getByRole('img', { name: 'Step 5' })).toHaveAttribute(
      'src',
      getMediaFallback('care-journey', 4).src,
    )
  })

  it('renders <video> preview for video references in MediaPickerField and rejects unsafe URLs', () => {
    expect(resolveCmsMediaUrl('javascript:alert(1)')).toBeNull()

    const { container, rerender } = render(
      <MediaPickerField
        label="Hero Media"
        fieldId="hero.media"
        value={{
          reference: 'media/landing/hero-slide-1.mp4',
          width: 1280,
          height: 720,
          alt: { id: 'Video Hero', en: 'Hero Video' },
        }}
        onChange={vi.fn()}
      />,
    )

    const video = container.querySelector('video[src="/media/landing/hero-slide-1.mp4"]')
    expect(video).toBeInTheDocument()
    expect(video).toHaveAttribute('playsinline')

    rerender(
      <MediaPickerField
        label="Hero Media"
        fieldId="hero.media"
        value={{
          reference: 'javascript:alert(1)',
          width: 800,
          height: 500,
        }}
        onChange={vi.fn()}
      />,
    )

    expect(container.querySelector('img')).not.toBeInTheDocument()
    expect(container.querySelector('video')).not.toBeInTheDocument()
  })
})
