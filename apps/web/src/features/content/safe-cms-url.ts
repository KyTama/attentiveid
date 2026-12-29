const ALLOWED_SCHEME_RE = /^(https?:\/\/|mailto:|tel:)/i

function hasAsciiControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i)
    if (code <= 0x1f || code === 0x7f) return true
  }
  return false
}

/**
 * Sanitizes CMS-supplied URLs so unsafe schemes (e.g. `javascript:`, `data:`, `vbscript:`, `file:`, `//`)
 * never reach `<a href>` or `<Link to>`.
 */
export function sanitizeCmsHref(rawUrl: string | undefined | null, fallbackUrl: string): string {
  if (typeof rawUrl !== 'string') return fallbackUrl
  const trimmed = rawUrl.trim()
  if (!trimmed || hasAsciiControlChars(trimmed)) return fallbackUrl

  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//') || trimmed.startsWith('/\\')) return fallbackUrl
    return trimmed
  }

  if (trimmed.startsWith('#')) {
    return trimmed
  }

  if (!ALLOWED_SCHEME_RE.test(trimmed)) {
    return fallbackUrl
  }

  try {
    const parsed = new URL(trimmed)
    const protocol = parsed.protocol.toLowerCase()
    if (protocol === 'http:' || protocol === 'https:') {
      return parsed.hostname.length > 0 ? trimmed : fallbackUrl
    }
    if (protocol === 'mailto:' || protocol === 'tel:') {
      const target = trimmed.slice(protocol.length).trim()
      return target.length > 0 ? trimmed : fallbackUrl
    }
    return fallbackUrl
  } catch {
    return fallbackUrl
  }
}

export function isExternalCmsHref(href: string): boolean {
  return !href.startsWith('/') && !href.startsWith('#')
}

export function isHttpExternalCmsHref(href: string): boolean {
  return /^https?:\/\//i.test(href)
}
