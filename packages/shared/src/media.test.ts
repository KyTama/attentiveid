import { describe, expect, it } from 'bun:test'
import {
  getMediaFallback,
  inferMediaMimeType,
  isVideoMediaReference,
  resolveCmsMediaUrl,
} from './media'

describe('shared CMS media utilities', () => {
  it('resolves safe media URLs and normalizes managed relative paths', () => {
    expect(resolveCmsMediaUrl(null)).toBeNull()
    expect(resolveCmsMediaUrl(undefined)).toBeNull()
    expect(resolveCmsMediaUrl('   ')).toBeNull()

    expect(resolveCmsMediaUrl('  media/landing/hero.jpg  ')).toBe('/media/landing/hero.jpg')
    expect(resolveCmsMediaUrl('images/hero-v3/slide-01-counseling.jpg')).toBe('/images/hero-v3/slide-01-counseling.jpg')
    expect(resolveCmsMediaUrl('/media/landing/hero.mp4')).toBe('/media/landing/hero.mp4')
    expect(resolveCmsMediaUrl('https://cdn.example.com/a/b.webp?v=1')).toBe('https://cdn.example.com/a/b.webp?v=1')
    expect(resolveCmsMediaUrl('http://localhost:3000/media/landing/clip.webm')).toBe('http://localhost:3000/media/landing/clip.webm')
    expect(resolveCmsMediaUrl('data:image/png;base64,iVBORw0KGgo=')).toBe('data:image/png;base64,iVBORw0KGgo=')
    expect(resolveCmsMediaUrl('blob:https://attentiveid.com/550e8400-e29b-41d4-a716-446655440000')).toBe(
      'blob:https://attentiveid.com/550e8400-e29b-41d4-a716-446655440000',
    )
  })

  it('rejects unsafe protocols, protocol-relative URLs, control chars, and traversal segments', () => {
    expect(resolveCmsMediaUrl('javascript:alert(1)')).toBeNull()
    expect(resolveCmsMediaUrl('  vbscript:msgbox(1)')).toBeNull()
    expect(resolveCmsMediaUrl('data:text/html,<script>alert(1)</script>')).toBeNull()
    expect(resolveCmsMediaUrl('file:///etc/passwd')).toBeNull()
    expect(resolveCmsMediaUrl('java\nscript:alert(1)')).toBeNull()
    expect(resolveCmsMediaUrl('//evil.com/payload.png')).toBeNull()
    expect(resolveCmsMediaUrl('/\\evil.com/payload.png')).toBeNull()
    expect(resolveCmsMediaUrl('../secret.png')).toBeNull()
    expect(resolveCmsMediaUrl('media/../secret.png')).toBeNull()
    expect(resolveCmsMediaUrl('/images/%2e%2e/secret.png')).toBeNull()
  })

  it('detects video references and infers MIME types', () => {
    expect(isVideoMediaReference('media/landing/clip.mp4')).toBe(true)
    expect(isVideoMediaReference('/media/landing/clip.webm?v=2')).toBe(true)
    expect(isVideoMediaReference('/images/hero-v3/slide-01-counseling.jpg')).toBe(false)

    expect(inferMediaMimeType('a.mp4')).toBe('video/mp4')
    expect(inferMediaMimeType('a.webm#t=1')).toBe('video/webm')
    expect(inferMediaMimeType('a.png')).toBe('image/png')
    expect(inferMediaMimeType('a.jpeg')).toBe('image/jpeg')
    expect(inferMediaMimeType('a.webp')).toBe('image/webp')
  })

  it('returns baked-in fallback descriptors and cycles care-journey steps 4 and 5 safely', () => {
    expect(getMediaFallback('hero-practice')).toEqual({
      src: '/images/hero-v3/slide-01-counseling.jpg',
      width: 1600,
      height: 1000,
    })

    expect(getMediaFallback('care-journey', 0).src).toBe('/images/journey/find-your-fit.webp')
    expect(getMediaFallback('care-journey', 1).src).toBe('/images/journey/choose-how-to-meet.webp')
    expect(getMediaFallback('care-journey', 2).src).toBe('/images/journey/connect-at-your-pace.webp')
    expect(getMediaFallback('care-journey', 3).src).toBe('/images/journey/find-your-fit.webp')
    expect(getMediaFallback('care-journey', 4).src).toBe('/images/journey/choose-how-to-meet.webp')

    expect(getMediaFallback('support', 0).src).toBe('/images/figma/support-1.webp')
    expect(getMediaFallback('support', 6).src).toBe('/images/figma/support-1.webp')
    expect(getMediaFallback('pricing').src).toBe('/images/figma/remote-counseling-session.webp')
    expect(getMediaFallback('faq').src).toBe('/images/figma/faq-room.webp')
    expect(getMediaFallback('closing').src).toBe('/images/figma/closing-landscape.webp')
    expect(getMediaFallback('location', 1).src).toBe('/images/locations/bsd.webp')
  })
})
