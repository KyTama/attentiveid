import {
  HIGHLIGHT_ALLOWED_IMAGE_MIMES,
  HIGHLIGHT_ALLOWED_VIDEO_MIMES,
  HIGHLIGHT_VIDEO_MAX_BYTES,
  HIGHLIGHT_VIDEO_MAX_DURATION_SECONDS,
  HIGHLIGHT_VIDEO_SOFT_WARN_BYTES,
  LANDING_IMAGE_MAX_BYTES,
  type LandingMedia,
} from '@attentiveid/shared'

export const HIGHLIGHT_MEDIA_ACCEPT = 'image/webp,image/png,image/jpeg,video/mp4,video/webm'

const MAX_VIDEO_MB = Math.round(HIGHLIGHT_VIDEO_MAX_BYTES / (1024 * 1024))
const SOFT_WARN_VIDEO_MB = Math.round(HIGHLIGHT_VIDEO_SOFT_WARN_BYTES / (1024 * 1024))

const IMAGE_EXTENSIONS = ['.webp', '.png', '.jpg', '.jpeg'] as const
const VIDEO_EXTENSIONS = ['.mp4', '.webm'] as const

const hasExtension = (filename: string, extensions: readonly string[]): boolean => {
  const lower = filename.trim().toLowerCase()
  return extensions.some((ext) => lower.endsWith(ext))
}

const resolveMediaKind = (file: File): 'image' | 'video' | null => {
  const mime = (file.type ?? '').trim().toLowerCase().split(';')[0] ?? ''
  if (mime !== '') {
    if ((HIGHLIGHT_ALLOWED_IMAGE_MIMES as readonly string[]).includes(mime)) return 'image'
    if ((HIGHLIGHT_ALLOWED_VIDEO_MIMES as readonly string[]).includes(mime)) return 'video'
    return null
  }
  if (hasExtension(file.name ?? '', IMAGE_EXTENSIONS)) return 'image'
  if (hasExtension(file.name ?? '', VIDEO_EXTENSIONS)) return 'video'
  return null
}

/**
 * Strip non-schema fields (such as `id`, `kind`, `mimeType`) from an upload response
 * so CMS draft/publish payloads satisfy `LandingMediaSchema` and `SiteMediaSchema`
 * (`additionalProperties: false`).
 */
export function toCleanLandingMedia(media: {
  reference: string
  width?: number
  height?: number
  alt?: { id: string; en: string }
}): LandingMedia {
  const width =
    typeof media.width === 'number' && Number.isFinite(media.width) && media.width > 0
      ? Math.round(media.width)
      : undefined
  const height =
    typeof media.height === 'number' && Number.isFinite(media.height) && media.height > 0
      ? Math.round(media.height)
      : undefined

  return {
    reference: media.reference,
    ...(width !== undefined ? { width } : {}),
    ...(height !== undefined ? { height } : {}),
    ...(media.alt ? { alt: media.alt } : {}),
  }
}

export function validateHighlightMediaFile(file: File): { kind: 'image' | 'video' } | { error: string } {
  const kind = resolveMediaKind(file)

  if (kind === 'image') {
    if (file.size > LANDING_IMAGE_MAX_BYTES) {
      const sizeMB = (file.size / (1024 * 1024)).toFixed(2)
      return {
        error: `Ukuran file gambar (${sizeMB} MB) melebihi batas maksimal 5 MB. Silakan kompres gambar terlebih dahulu.`,
      }
    }
    return { kind: 'image' }
  }

  if (kind === 'video') {
    if (file.size > HIGHLIGHT_VIDEO_MAX_BYTES) {
      const sizeMB = (file.size / (1024 * 1024)).toFixed(2)
      return {
        error: `Ukuran file video (${sizeMB} MB) melebihi batas maksimal ${MAX_VIDEO_MB} MB. Gunakan video pendek yang ringan (MP4/WebM, maks 30 detik).`,
      }
    }
    return { kind: 'video' }
  }

  return {
    error: `Format file tidak didukung. Gunakan gambar (WebP, PNG, JPG maks 5 MB) atau video ringkas (MP4, WebM maks ${MAX_VIDEO_MB} MB).`,
  }
}

export function getHighlightVideoSoftWarning(fileSizeBytes: number): string | null {
  if (fileSizeBytes > HIGHLIGHT_VIDEO_SOFT_WARN_BYTES && fileSizeBytes <= HIGHLIGHT_VIDEO_MAX_BYTES) {
    const sizeMB = (fileSizeBytes / (1024 * 1024)).toFixed(1)
    return `Tip: ukuran video (${sizeMB} MB) di atas ${SOFT_WARN_VIDEO_MB} MB. Ukuran di bawah ${SOFT_WARN_VIDEO_MB} MB akan lebih mulus dimuat di koneksi mobile 4G.`
  }
  return null
}

export async function probeHighlightMediaDimensions(
  file: File,
  kind: 'image' | 'video',
  fallback = { width: 1280, height: 720 }
): Promise<{ width: number; height: number; durationSeconds?: number }> {
  const timeoutMs = import.meta.env.MODE === 'test' ? 35 : 2500
  const objectUrl = URL.createObjectURL(file)

  try {
    if (kind === 'image') {
      return await new Promise<{ width: number; height: number }>((resolve, reject) => {
        const img = new Image()
        let settled = false

        const cleanup = () => {
          clearTimeout(timer)
          img.onload = null
          img.onerror = null
        }

        const timer = setTimeout(() => {
          if (settled) return
          settled = true
          cleanup()
          resolve({ width: fallback.width, height: fallback.height })
        }, timeoutMs)

        img.onload = () => {
          if (settled) return
          settled = true
          cleanup()
          resolve({
            width: Math.round(img.naturalWidth) || fallback.width,
            height: Math.round(img.naturalHeight) || fallback.height,
          })
        }

        img.onerror = () => {
          if (settled) return
          settled = true
          cleanup()
          reject(new Error('Gagal memproses file gambar.'))
        }

        img.src = objectUrl
      })
    }

    return await new Promise<{ width: number; height: number; durationSeconds?: number }>((resolve, reject) => {
      const video = document.createElement('video')
      video.preload = 'metadata'
      video.muted = true
      let settled = false

      const cleanup = () => {
        clearTimeout(timer)
        video.onloadedmetadata = null
        video.onerror = null
        video.removeAttribute('src')
      }

      const timer = setTimeout(() => {
        if (settled) return
        settled = true
        cleanup()
        resolve({ width: fallback.width, height: fallback.height })
      }, timeoutMs)

      video.onloadedmetadata = () => {
        if (settled) return
        settled = true
        const duration = video.duration
        const videoWidth = video.videoWidth
        const videoHeight = video.videoHeight
        cleanup()

        if (Number.isFinite(duration) && duration > HIGHLIGHT_VIDEO_MAX_DURATION_SECONDS) {
          reject(
            new Error(
              `Durasi video (${Math.ceil(duration)} detik) melebihi batas maksimal ${HIGHLIGHT_VIDEO_MAX_DURATION_SECONDS} detik untuk highlight beranda.`
            )
          )
          return
        }

        resolve({
          width: Math.round(videoWidth) || fallback.width,
          height: Math.round(videoHeight) || fallback.height,
          ...(Number.isFinite(duration) && duration > 0
            ? { durationSeconds: Number(duration.toFixed(2)) }
            : {}),
        })
      }

      video.onerror = () => {
        if (settled) return
        settled = true
        cleanup()
        reject(new Error('Gagal memproses file video.'))
      }

      video.src = objectUrl
    })
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}
