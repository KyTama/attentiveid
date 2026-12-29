export type CmsMediaFallbackKind =
  | 'hero-practice'
  | 'hero-pet'
  | 'hero-big10'
  | 'hero-brief'
  | 'hero-ella'
  | 'care-journey'
  | 'support'
  | 'pricing'
  | 'faq'
  | 'closing'
  | 'location'

export interface MediaFallbackDescriptor {
  src: string
  width: number
  height: number
}

const CARE_JOURNEY_FALLBACKS: readonly MediaFallbackDescriptor[] = [
  { src: '/images/journey/find-your-fit.webp', width: 800, height: 500 },
  { src: '/images/journey/choose-how-to-meet.webp', width: 800, height: 500 },
  { src: '/images/journey/connect-at-your-pace.webp', width: 800, height: 500 },
]

const SUPPORT_FALLBACKS: readonly MediaFallbackDescriptor[] = [
  { src: '/images/figma/support-1.webp', width: 600, height: 400 },
  { src: '/images/figma/support-2.webp', width: 600, height: 400 },
  { src: '/images/figma/support-3.webp', width: 600, height: 400 },
  { src: '/images/figma/support-4.webp', width: 600, height: 400 },
  { src: '/images/figma/support-5.webp', width: 600, height: 400 },
  { src: '/images/figma/support-6.webp', width: 600, height: 400 },
]

const LOCATION_FALLBACKS: readonly MediaFallbackDescriptor[] = [
  { src: '/images/locations/jakarta.webp', width: 800, height: 500 },
  { src: '/images/locations/bsd.webp', width: 800, height: 500 },
  { src: '/images/locations/malang.webp', width: 800, height: 500 },
]

const STATIC_FALLBACKS: Record<
  Exclude<CmsMediaFallbackKind, 'care-journey' | 'support' | 'location'>,
  MediaFallbackDescriptor
> = {
  'hero-practice': { src: '/images/hero-v3/slide-01-counseling.jpg', width: 1600, height: 1000 },
  'hero-pet': { src: '/images/hero-v3/slide-02-cat-main.jpg', width: 1200, height: 1600 },
  'hero-big10': { src: '/images/hero-v3/slide-03-big10-norm.png', width: 1880, height: 1280 },
  'hero-brief': { src: '/images/hero-v3/slide-04-brief-main.png', width: 1653, height: 1240 },
  'hero-ella': { src: '/images/hero-v3/slide-05-ella-portrait.jpg', width: 600, height: 750 },
  pricing: { src: '/images/figma/remote-counseling-session.webp', width: 919, height: 1431 },
  faq: { src: '/images/figma/faq-room.webp', width: 538, height: 410 },
  closing: { src: '/images/figma/closing-landscape.webp', width: 680, height: 614 },
}

const SCHEME_PREFIX_RE = /^[a-zA-Z][a-zA-Z0-9+.-]*:/
const DATA_IMAGE_RE = /^data:image\/[a-z0-9.+-]+(?:;[a-z0-9=+.-]+)*,/i

function hasAsciiControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i)
    if (code <= 0x1f || code === 0x7f) return true
  }
  return false
}

function hasPathTraversalSegment(value: string): boolean {
  const check = (candidate: string) => /(?:^|[\\/])\.\.(?:[\\/]|$)/.test(candidate)
  if (check(value)) return true
  try {
    const decoded = decodeURIComponent(value)
    if (check(decoded)) return true
  } catch {
    // Ignore malformed percent-encoding and check raw value only
  }
  return false
}

/**
 * Resolves a CMS-supplied media reference (image or video) into a safe URL/path.
 * Rejects unsafe protocols (`javascript:`, `vbscript:`, `data:text/html`, `file:`),
 * protocol-relative URLs (`//...`), and `..` path traversal segments.
 */
export function resolveCmsMediaUrl(reference: string | null | undefined): string | null {
  if (typeof reference !== 'string') return null
  const trimmed = reference.trim()
  if (!trimmed || hasAsciiControlChars(trimmed)) return null

  if (trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
    return null
  }

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed)
      const protocol = parsed.protocol.toLowerCase()
      if ((protocol === 'http:' || protocol === 'https:') && parsed.hostname.length > 0) {
        if (hasPathTraversalSegment(parsed.pathname)) return null
        return trimmed
      }
      return null
    } catch {
      return null
    }
  }

  if (/^data:/i.test(trimmed)) {
    return DATA_IMAGE_RE.test(trimmed) ? trimmed : null
  }

  if (/^blob:/i.test(trimmed)) {
    return trimmed.length > 'blob:'.length && !/\s/.test(trimmed) ? trimmed : null
  }

  if (SCHEME_PREFIX_RE.test(trimmed)) {
    return null
  }

  if (hasPathTraversalSegment(trimmed)) {
    return null
  }

  if (trimmed.startsWith('/')) {
    return trimmed
  }

  return `/${trimmed}`
}

export const isVideoMediaReference = (reference?: string | null): boolean => {
  if (!reference || typeof reference !== 'string') return false
  return /\.(mp4|webm)(?:[?#].*)?$/i.test(reference.trim())
}

export const inferMediaMimeType = (
  reference?: string | null,
): 'video/mp4' | 'video/webm' | 'image/png' | 'image/jpeg' | 'image/webp' => {
  const clean = (reference ?? '').trim().split(/[?#]/)[0]?.toLowerCase() ?? ''
  if (clean.endsWith('.mp4')) return 'video/mp4'
  if (clean.endsWith('.webm')) return 'video/webm'
  if (clean.endsWith('.png')) return 'image/png'
  if (clean.endsWith('.jpg') || clean.endsWith('.jpeg')) return 'image/jpeg'
  return 'image/webp'
}

export function getMediaFallback(
  kind: CmsMediaFallbackKind,
  index = 0,
): MediaFallbackDescriptor {
  const safeIndex = Number.isFinite(index) ? Math.abs(Math.trunc(index)) : 0

  if (kind === 'care-journey') {
    return { ...CARE_JOURNEY_FALLBACKS[safeIndex % CARE_JOURNEY_FALLBACKS.length]! }
  }
  if (kind === 'support') {
    return { ...SUPPORT_FALLBACKS[safeIndex % SUPPORT_FALLBACKS.length]! }
  }
  if (kind === 'location') {
    return { ...LOCATION_FALLBACKS[safeIndex % LOCATION_FALLBACKS.length]! }
  }

  return { ...STATIC_FALLBACKS[kind] }
}
