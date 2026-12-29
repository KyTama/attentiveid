import { useId, useRef, useState, type ChangeEvent } from 'react'
import {
  isVideoMediaReference,
  resolveCmsMediaUrl,
  type LandingMedia,
} from '@attentiveid/shared'
import { AlertCircle, ImageIcon, Loader2, Trash2, Upload } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { getActiveAuthHeaders } from '@/features/auth/auth-context'
import { extractMediaMetadata, validateCmsMedia } from '@/features/content/cms-media'
import {
  HIGHLIGHT_MEDIA_ACCEPT,
  toCleanLandingMedia,
} from '@/features/content/highlight-media-upload'
import { uploadLandingHighlightMedia } from '@/features/content/service'
import { useTx } from '@/features/i18n/use-tx'
import { cn } from '@/lib/utils'
import { BilingualField, type CmsLocaleMode } from './BilingualField'

export const CMS_MEDIA_MAX_BYTES = 5 * 1024 * 1024
export const CMS_MEDIA_ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const

export interface UploadLandingCmsMediaOptions {
  sectionKey?: string
  itemPosition?: number
  slug?: string
  altId?: string
  altEn?: string
  allowVideo?: boolean
  headers?: HeadersInit
}

async function readLocalImageDimensions(
  file: File,
): Promise<{ width?: number; height?: number }> {
  if (
    typeof Image === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return {}
  }

  const objectUrl = URL.createObjectURL(file)
  try {
    const dimensions = await new Promise<{ width?: number; height?: number }>(
      (resolve) => {
        const bitmap = new Image()
        bitmap.onload = () => {
          resolve({
            width: bitmap.naturalWidth > 0 ? bitmap.naturalWidth : undefined,
            height: bitmap.naturalHeight > 0 ? bitmap.naturalHeight : undefined,
          })
        }
        bitmap.onerror = () => resolve({})
        bitmap.src = objectUrl
      },
    )
    return dimensions
  } finally {
    URL.revokeObjectURL?.(objectUrl)
  }
}

export async function uploadLandingCmsMedia(
  file: File,
  options: UploadLandingCmsMediaOptions = {},
): Promise<LandingMedia> {
  const mergedHeaders = new Headers(getActiveAuthHeaders())
  if (options.headers) {
    new Headers(options.headers).forEach((val, key) => {
      mergedHeaders.set(key, val)
    })
  }
  mergedHeaders.delete('Content-Type')
  mergedHeaders.delete('content-type')

  if (options.allowVideo) {
    const metadata = await extractMediaMetadata(file)
    const headerRecord: Record<string, string> = {}
    mergedHeaders.forEach((val, key) => {
      headerRecord[key] = val
    })
    const res = await uploadLandingHighlightMedia(
      file,
      {
        sectionKey: options.sectionKey,
        itemPosition: options.itemPosition,
        slug: options.slug,
        altId: options.altId,
        altEn: options.altEn,
        width: metadata.width,
        height: metadata.height,
        durationSeconds: metadata.durationSeconds,
      },
      { headers: headerRecord },
    )
    if (!res.media?.reference) {
      throw new Error('Respons server tidak memuat referensi media.')
    }
    return toCleanLandingMedia(res.media)
  }

  const formData = new FormData()
  formData.append('file', file)
  if (options.sectionKey) formData.append('sectionKey', options.sectionKey)
  if (options.itemPosition !== undefined) {
    formData.append('itemPosition', String(options.itemPosition))
  }
  if (options.slug) formData.append('slug', options.slug)
  if (options.altId) formData.append('altId', options.altId)
  if (options.altEn) formData.append('altEn', options.altEn)

  const measured = await readLocalImageDimensions(file)
  if (measured.width) formData.append('width', String(measured.width))
  if (measured.height) formData.append('height', String(measured.height))

  const response = await fetch('/api/admin/landing/upload-image', {
    method: 'POST',
    headers: mergedHeaders,
    credentials: 'include',
    body: formData,
  })

  if (!response.ok) {
    const errorBody = (await response.json().catch(() => ({}))) as {
      message?: string
    }
    throw new Error(
      errorBody.message || `Gagal mengunggah gambar (${response.status})`,
    )
  }

  const payload = (await response.json()) as {
    media?: {
      reference: string
      width?: number
      height?: number
      alt?: { id: string; en: string }
    }
  }

  if (!payload.media?.reference) {
    throw new Error('Respons server tidak memuat referensi media.')
  }

  return toCleanLandingMedia(payload.media)
}

export function resolveCmsMediaPreviewUrl(reference: string): string {
  return resolveCmsMediaUrl(reference) ?? ''
}

function formatFriendlyMediaName(reference: string): string {
  const trimmed = reference.trim()
  if (!trimmed) return ''
  if (trimmed.startsWith('data:')) return 'media-preview'
  const clean = trimmed.split(/[?#]/)[0] ?? trimmed
  const segments = clean.split('/').filter(Boolean)
  const last = segments[segments.length - 1] ?? clean
  try {
    return decodeURIComponent(last)
  } catch {
    return last
  }
}

export interface MediaPickerFieldProps {
  label: string
  fieldId: string
  value?: LandingMedia
  onChange: (next: LandingMedia | undefined) => void
  onUpload?: (file: File) => Promise<LandingMedia>
  localeMode?: CmsLocaleMode
  allowVideo?: boolean
  allowClear?: boolean
  allowAltEdit?: boolean
  aspectHint?: string
  error?: string
  disabled?: boolean
  className?: string
}

export function MediaPickerField({
  label,
  fieldId,
  value,
  onChange,
  onUpload,
  localeMode = 'dual',
  allowVideo = false,
  allowClear = true,
  allowAltEdit = true,
  aspectHint,
  error,
  disabled = false,
  className,
}: MediaPickerFieldProps) {
  const { tx } = useTx()
  const inputId = useId()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [isUploading, setIsUploading] = useState(false)
  const [localError, setLocalError] = useState<string | null>(null)
  const [softWarning, setSoftWarning] = useState<string | null>(null)
  const [failedUrl, setFailedUrl] = useState<string | null>(null)

  const displayError = localError ?? error
  const previewUrl = value?.reference
    ? (resolveCmsMediaPreviewUrl(value.reference) || null)
    : null
  const isVideoPreview = Boolean(previewUrl && isVideoMediaReference(previewUrl))
  const hasLoadError = Boolean(previewUrl && failedUrl === previewUrl)
  const friendlyName = value?.reference ? formatFriendlyMediaName(value.reference) : ''

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!file) return

    setLocalError(null)
    setSoftWarning(null)
    setFailedUrl(null)

    const validation = validateCmsMedia(file, { allowVideo })
    if (!validation.valid) {
      setLocalError(validation.error)
      return
    }

    setIsUploading(true)
    try {
      if (allowVideo && onUpload) {
        await extractMediaMetadata(file)
      }
      const uploader =
        onUpload ??
        ((candidate: File) =>
          uploadLandingCmsMedia(candidate, {
            allowVideo,
            altId: value?.alt?.id,
            altEn: value?.alt?.en,
          }))
      const uploaded = await uploader(file)
      onChange(toCleanLandingMedia(uploaded))
      if (validation.warning) {
        setSoftWarning(validation.warning)
      }
    } catch (err) {
      setLocalError(
        err instanceof Error
          ? err.message
          : tx('Gagal mengunggah media.', 'Failed to upload media.'),
      )
    } finally {
      setIsUploading(false)
    }
  }

  return (
    <div
      data-cms-field={fieldId}
      className={cn('@container/media w-full min-w-0 space-y-3', className)}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Label
          htmlFor={inputId}
          className="text-sm font-medium text-slate-900 dark:text-slate-100"
        >
          {label}
        </Label>
        <div className="flex flex-wrap items-center gap-1.5">
          {aspectHint && (
            <Badge
              variant="outline"
              className="tabular-nums border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            >
              {aspectHint}
            </Badge>
          )}
          {value?.width && value?.height && (
            <Badge
              variant="secondary"
              className="tabular-nums bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              {value.width} × {value.height}
            </Badge>
          )}
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/50">
        <div className="flex flex-col gap-3 @[26rem]/media:flex-row @[26rem]/media:items-center">
          <div className="relative aspect-[16/10] w-full shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100 @[26rem]/media:w-44 dark:border-slate-700 dark:bg-slate-800">
            {previewUrl ? (
              hasLoadError ? (
                <div
                  role="status"
                  className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-amber-50/90 px-2.5 text-center text-amber-800 dark:bg-amber-950/50 dark:text-amber-300"
                >
                  <AlertCircle className="size-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span className="text-[11px] font-semibold leading-tight">
                    {tx('Media tidak dapat dimuat — Ganti media', 'Media failed to load — Replace media')}
                  </span>
                </div>
              ) : isVideoPreview ? (
                <>
                  <video
                    src={previewUrl}
                    width={value?.width ?? 800}
                    height={value?.height ?? 500}
                    muted
                    loop
                    playsInline
                    preload="metadata"
                    onError={() => setFailedUrl(previewUrl)}
                    aria-label={value?.alt?.id || value?.alt?.en || label}
                    className="h-full w-full object-cover"
                  />
                  <span className="pointer-events-none absolute top-1.5 left-1.5 rounded bg-[#14284B]/90 px-1.5 py-0.5 text-[10px] font-bold tracking-wider uppercase text-white shadow-2xs">
                    VIDEO
                  </span>
                </>
              ) : (
                <img
                  src={previewUrl}
                  alt={value?.alt?.id || value?.alt?.en || label}
                  width={value?.width ?? 800}
                  height={value?.height ?? 500}
                  loading="lazy"
                  onError={() => setFailedUrl(previewUrl)}
                  className="h-full w-full object-cover"
                />
              )
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-slate-400 dark:text-slate-500">
                <ImageIcon className="size-6" strokeWidth={1.75} aria-hidden="true" />
                <span className="text-[11px] font-medium">
                  {allowVideo
                    ? tx('Belum ada media', 'No media selected')
                    : tx('Belum ada gambar', 'No image selected')}
                </span>
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-2.5">
            {value?.reference ? (
              <div className="space-y-0.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950">
                <p className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                  {friendlyName}
                </p>
                {friendlyName !== value.reference && (
                  <p
                    className="truncate font-mono text-[11px] text-slate-400 dark:text-slate-500"
                    title={value.reference}
                  >
                    {value.reference}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {allowVideo
                  ? tx(
                      'Pilih gambar (maks. 5 MB) atau video MP4/WebM (maks. 16 MB, 30 detik).',
                      'Choose an image (max 5 MB) or MP4/WebM video (max 16 MB, 30s).',
                    )
                  : tx(
                      'Pilih gambar JPG, PNG, atau WebP (maks. 5 MB).',
                      'Choose a JPG, PNG, or WebP image (max 5 MB).',
                    )}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                id={inputId}
                type="file"
                accept={allowVideo ? HIGHLIGHT_MEDIA_ACCEPT : 'image/jpeg,image/png,image/webp'}
                disabled={disabled || isUploading}
                onChange={handleFileChange}
                className="sr-only"
                aria-label={label}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={disabled || isUploading}
                onClick={() => fileInputRef.current?.click()}
              >
                {isUploading ? (
                  <Loader2 className="size-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                ) : (
                  <Upload className="size-4" strokeWidth={1.75} aria-hidden="true" />
                )}
                <span>
                  {isUploading
                    ? tx('Mengunggah...', 'Uploading...')
                    : allowVideo
                      ? (value ? tx('Ganti Media', 'Replace Media') : tx('Unggah Foto / Video', 'Upload Photo / Video'))
                      : (value ? tx('Ganti Gambar', 'Replace Image') : tx('Unggah Gambar', 'Upload Image'))}
                </span>
              </Button>

              {allowClear && value && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={disabled || isUploading}
                  onClick={() => {
                    setLocalError(null)
                    setSoftWarning(null)
                    setFailedUrl(null)
                    onChange(undefined)
                  }}
                  className="text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:text-rose-400 dark:hover:bg-rose-950/60"
                >
                  <Trash2 className="size-4" strokeWidth={1.75} aria-hidden="true" />
                  <span>{tx('Hapus', 'Clear')}</span>
                </Button>
              )}
            </div>
          </div>
        </div>

        {value && allowAltEdit && (
          <div className="mt-3 border-t border-slate-200 pt-3 dark:border-slate-800">
            <BilingualField
              label={tx('Teks Alternatif (Alt)', 'Alternative Text (Alt)')}
              fieldId={`${fieldId}.alt`}
              value={value.alt ?? { id: '', en: '' }}
              onChange={(nextAlt) =>
                onChange({
                  ...value,
                  alt: nextAlt,
                })
              }
              localeMode={localeMode}
              optional
              disabled={disabled || isUploading}
              placeholder={{
                id: tx('Deskripsi singkat gambar...', 'Short image description...'),
                en: tx('Deskripsi singkat gambar (EN)...', 'Short image description...'),
              }}
            />
          </div>
        )}
      </div>

      {softWarning && !displayError && (
        <p
          role="status"
          className="flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-300"
        >
          <AlertCircle className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span>{softWarning}</span>
        </p>
      )}

      {displayError && (
        <p
          role="alert"
          className="flex items-center gap-1.5 text-xs font-medium text-rose-600 dark:text-rose-400"
        >
          <AlertCircle className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span>{displayError}</span>
        </p>
      )}
    </div>
  )
}
