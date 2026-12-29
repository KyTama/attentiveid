import {
  HIGHLIGHT_ALLOWED_IMAGE_MIMES,
  HIGHLIGHT_ALLOWED_VIDEO_MIMES,
  getMediaFallback,
  isVideoMediaReference,
  resolveCmsMediaUrl,
} from '@attentiveid/shared'
import {
  getHighlightVideoSoftWarning,
  probeHighlightMediaDimensions,
  validateHighlightMediaFile,
} from './highlight-media-upload'

export { getMediaFallback, isVideoMediaReference, resolveCmsMediaUrl }

export type CmsMediaValidationResult =
  | { valid: true; kind: 'image' | 'video'; warning?: string }
  | { valid: false; error: string }

export interface CmsMediaMetadata {
  kind: 'image' | 'video'
  width?: number
  height?: number
  durationSeconds?: number
}

function detectFileMediaKind(file: File): 'image' | 'video' | null {
  const mime = (file.type ?? '').trim().toLowerCase().split(';')[0] ?? ''
  if (mime !== '') {
    if ((HIGHLIGHT_ALLOWED_IMAGE_MIMES as readonly string[]).includes(mime)) return 'image'
    if ((HIGHLIGHT_ALLOWED_VIDEO_MIMES as readonly string[]).includes(mime)) return 'video'
    return null
  }
  const lower = (file.name ?? '').trim().toLowerCase()
  if (['.webp', '.png', '.jpg', '.jpeg'].some((ext) => lower.endsWith(ext))) return 'image'
  if (['.mp4', '.webm'].some((ext) => lower.endsWith(ext))) return 'video'
  return null
}

/**
 * Validates a CMS media file against size and format rules:
 * - Images: JPG, PNG, WebP up to 5 MB
 * - Videos (when `allowVideo: true`): MP4, WebM up to 16 MB with a soft warning above 10 MB
 */
export function validateCmsMedia(
  file: File,
  options: { allowVideo?: boolean } = {},
): CmsMediaValidationResult {
  const allowVideo = options.allowVideo ?? false
  const result = validateHighlightMediaFile(file)

  if ('error' in result) {
    if (!allowVideo && !detectFileMediaKind(file)) {
      return {
        valid: false,
        error: 'Format gambar harus JPG, PNG, atau WebP (maks. 5 MB).',
      }
    }
    return { valid: false, error: result.error }
  }

  if (result.kind === 'video') {
    if (!allowVideo) {
      return {
        valid: false,
        error: 'Format gambar harus JPG, PNG, atau WebP (maks. 5 MB).',
      }
    }
    const warning = getHighlightVideoSoftWarning(file.size) ?? undefined
    return {
      valid: true,
      kind: 'video',
      ...(warning !== undefined ? { warning } : {}),
    }
  }

  return { valid: true, kind: 'image' }
}

/**
 * Probes image dimensions or video dimensions + duration in the browser,
 * rejecting videos longer than 30 seconds.
 */
export async function extractMediaMetadata(file: File): Promise<CmsMediaMetadata> {
  const kind = detectFileMediaKind(file)
  if (!kind) {
    throw new Error('Format media tidak didukung untuk pembacaan metadata.')
  }

  const canCreateObjectUrl = typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
  const canProbeKind =
    kind === 'image' ? typeof Image !== 'undefined' : typeof document !== 'undefined'
  if (!canCreateObjectUrl || !canProbeKind) {
    return { kind }
  }

  const probed = await probeHighlightMediaDimensions(file, kind)
  return {
    kind,
    width: probed.width,
    height: probed.height,
    ...(probed.durationSeconds !== undefined ? { durationSeconds: probed.durationSeconds } : {}),
  }
}
