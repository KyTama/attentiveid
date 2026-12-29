import { useId, useRef, useState, type ChangeEvent } from 'react'
import type { LandingMedia } from '@attentiveid/shared'
import { AlertCircle, ImageIcon, Loader2, Trash2, Upload } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { getActiveAuthHeaders } from '@/features/auth/auth-context'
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

  const mergedHeaders = new Headers(getActiveAuthHeaders())
  if (options.headers) {
    new Headers(options.headers).forEach((val, key) => {
      mergedHeaders.set(key, val)
    })
  }
  mergedHeaders.delete('Content-Type')
  mergedHeaders.delete('content-type')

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

  return {
    reference: payload.media.reference,
    ...(payload.media.width ? { width: payload.media.width } : {}),
    ...(payload.media.height ? { height: payload.media.height } : {}),
    ...(payload.media.alt ? { alt: payload.media.alt } : {}),
  }
}

export function resolveCmsMediaPreviewUrl(reference: string): string {
  if (
    reference.startsWith('http://') ||
    reference.startsWith('https://') ||
    reference.startsWith('data:') ||
    reference.startsWith('blob:') ||
    reference.startsWith('/')
  ) {
    return reference
  }
  return `/${reference}`
}

export interface MediaPickerFieldProps {
  label: string
  fieldId: string
  value?: LandingMedia
  onChange: (next: LandingMedia | undefined) => void
  onUpload?: (file: File) => Promise<LandingMedia>
  localeMode?: CmsLocaleMode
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

  const displayError = localError ?? error
  const previewUrl = value?.reference
    ? resolveCmsMediaPreviewUrl(value.reference)
    : null

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!file) return

    setLocalError(null)

    if (
      !CMS_MEDIA_ALLOWED_MIME_TYPES.includes(
        file.type as (typeof CMS_MEDIA_ALLOWED_MIME_TYPES)[number],
      )
    ) {
      setLocalError(
        tx(
          'Format gambar harus JPG, PNG, atau WebP.',
          'Image format must be JPG, PNG, or WebP.',
        ),
      )
      return
    }

    if (file.size > CMS_MEDIA_MAX_BYTES) {
      setLocalError(
        tx(
          'Ukuran file maksimal 5 MB.',
          'Maximum file size is 5 MB.',
        ),
      )
      return
    }

    setIsUploading(true)
    try {
      const uploader =
        onUpload ??
        ((candidate: File) =>
          uploadLandingCmsMedia(candidate, {
            altId: value?.alt?.id,
            altEn: value?.alt?.en,
          }))
      const uploaded = await uploader(file)
      onChange(uploaded)
    } catch (err) {
      setLocalError(
        err instanceof Error
          ? err.message
          : tx('Gagal mengunggah gambar.', 'Failed to upload image.'),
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
              <img
                src={previewUrl}
                alt={value?.alt?.id || value?.alt?.en || label}
                width={value?.width ?? 800}
                height={value?.height ?? 500}
                loading="lazy"
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-slate-400 dark:text-slate-500">
                <ImageIcon className="size-6" strokeWidth={1.75} aria-hidden="true" />
                <span className="text-[11px] font-medium">
                  {tx('Belum ada gambar', 'No image selected')}
                </span>
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-2.5">
            {value?.reference ? (
              <p className="truncate rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300">
                {value.reference}
              </p>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {tx(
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
                accept="image/jpeg,image/png,image/webp"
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
                    : value
                      ? tx('Ganti Gambar', 'Replace Image')
                      : tx('Unggah Gambar', 'Upload Image')}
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
