import { useState } from 'react'
import { AlertCircle, Languages } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useTx } from '@/features/i18n/use-tx'
import { cn } from '@/lib/utils'

export type CmsLocaleMode = 'id' | 'en' | 'dual'

export type BilingualValue = {
  id: string
  en: string
}

export interface BilingualFieldProps {
  label: string
  fieldId: string
  value: BilingualValue
  onChange: (next: BilingualValue, locale: 'id' | 'en') => void
  localeMode?: CmsLocaleMode
  multiline?: boolean
  rows?: number
  optional?: boolean
  placeholder?: { id?: string; en?: string }
  helperText?: string
  error?: string | { id?: string; en?: string }
  maxLength?: number
  disabled?: boolean
  className?: string
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isLocalizedPair(value: Record<string, unknown>): value is BilingualValue {
  if (typeof value.id !== 'string' || typeof value.en !== 'string') return false
  const keys = Object.keys(value)
  return keys.length === 2
}

export function countMissingTranslations(value: unknown): { id: number; en: number } {
  const counts = { id: 0, en: 0 }
  const visited = new WeakSet<object>()

  const walk = (node: unknown, insideElements: boolean) => {
    if (Array.isArray(node)) {
      if (visited.has(node)) return
      visited.add(node)
      for (const item of node) {
        walk(item, insideElements)
      }
      return
    }

    if (!isPlainRecord(node)) return
    if (visited.has(node)) return
    visited.add(node)

    if (isLocalizedPair(node)) {
      const idBlank = node.id.trim().length === 0
      const enBlank = node.en.trim().length === 0
      if (insideElements && idBlank && enBlank) {
        return
      }
      if (idBlank) counts.id += 1
      if (enBlank) counts.en += 1
      return
    }

    for (const [key, child] of Object.entries(node)) {
      walk(child, insideElements || key === 'elements')
    }
  }

  walk(value, false)
  return counts
}

export function BilingualField({
  label,
  fieldId,
  value,
  onChange,
  localeMode = 'dual',
  multiline = false,
  rows = 3,
  optional = false,
  placeholder,
  helperText,
  error,
  maxLength,
  disabled = false,
  className,
}: BilingualFieldProps) {
  const { tx } = useTx()
  const [revealLocale, setRevealLocale] = useState<'id' | 'en' | null>(null)

  const idBlank = value.id.trim().length === 0
  const enBlank = value.en.trim().length === 0
  const hasAnyText = !idBlank || !enBlank

  const missingId = optional ? hasAnyText && idBlank : idBlank
  const missingEn = optional ? hasAnyText && enBlank : enBlank

  const idError = typeof error === 'string' ? error : error?.id
  const enError = typeof error === 'string' ? error : error?.en
  const sharedError = typeof error === 'string' ? error : undefined

  const showId =
    localeMode === 'dual' ||
    localeMode === 'id' ||
    revealLocale === 'id' ||
    Boolean(typeof error === 'object' && error?.id)

  const showEn =
    localeMode === 'dual' ||
    localeMode === 'en' ||
    revealLocale === 'en' ||
    Boolean(typeof error === 'object' && error?.en)

  const handleLocaleChange = (locale: 'id' | 'en', text: string) => {
    onChange(
      {
        ...value,
        [locale]: text,
      },
      locale,
    )
  }

  const toggleReveal = (locale: 'id' | 'en') => {
    setRevealLocale((prev) => (prev === locale ? null : locale))
  }

  const renderControl = (locale: 'id' | 'en') => {
    const controlId = `${fieldId}-${locale}`
    const fieldError = locale === 'id' ? idError : enError
    const errorId = `${controlId}-error`
    const helperId = `${fieldId}-helper`
    const describedByParts: string[] = []
    if (helperText) describedByParts.push(helperId)
    if (fieldError) describedByParts.push(errorId)
    const describedBy = describedByParts.length > 0 ? describedByParts.join(' ') : undefined

    const currentText = value[locale]
    const placeholderText =
      locale === 'id'
        ? placeholder?.id ?? tx('Masukkan teks Bahasa Indonesia...', 'Enter Indonesian text...')
        : placeholder?.en ?? tx('Masukkan teks Bahasa Inggris...', 'Enter English text...')

    const commonClassName = cn(
      'border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus-visible:ring-gold-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100',
      fieldError && 'border-rose-500 focus-visible:ring-rose-500 dark:border-rose-500',
    )

    return (
      <div key={locale} className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <Label
            htmlFor={controlId}
            className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300"
          >
            <span className="inline-flex h-4.5 min-w-6 items-center justify-center rounded bg-slate-100 px-1.5 text-[11px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
              {locale.toUpperCase()}
            </span>
            <span>{locale === 'id' ? 'Indonesia' : 'English'}</span>
          </Label>
          {maxLength !== undefined && (
            <span className="tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
              {currentText.length} / {maxLength}
            </span>
          )}
        </div>

        {multiline ? (
          <Textarea
            id={controlId}
            data-cms-field={`${fieldId}.${locale}`}
            rows={rows}
            value={currentText}
            onChange={(event) => handleLocaleChange(locale, event.target.value)}
            placeholder={placeholderText}
            maxLength={maxLength}
            disabled={disabled}
            aria-invalid={Boolean(fieldError)}
            aria-describedby={describedBy}
            className={commonClassName}
          />
        ) : (
          <Input
            id={controlId}
            data-cms-field={`${fieldId}.${locale}`}
            value={currentText}
            onChange={(event) => handleLocaleChange(locale, event.target.value)}
            placeholder={placeholderText}
            maxLength={maxLength}
            disabled={disabled}
            aria-invalid={Boolean(fieldError)}
            aria-describedby={describedBy}
            className={commonClassName}
          />
        )}

        {typeof error === 'object' && fieldError && (
          <p
            id={errorId}
            role="alert"
            className="flex items-center gap-1 text-xs font-medium text-rose-600 dark:text-rose-400"
          >
            <AlertCircle className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>{fieldError}</span>
          </p>
        )}
      </div>
    )
  }

  return (
    <div
      data-cms-field={fieldId}
      className={cn('@container/field w-full min-w-0 space-y-2', className)}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
            {label}
          </span>
          {optional && (
            <span className="text-xs text-slate-500 dark:text-slate-400">
              ({tx('Opsional', 'Optional')})
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {missingId &&
            (localeMode === 'en' ? (
              <button
                type="button"
                onClick={() => toggleReveal('id')}
                className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 transition-colors hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500 focus-visible:ring-offset-1 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-300 dark:hover:bg-amber-900/60"
                title={tx('Klik untuk mengisi teks Bahasa Indonesia', 'Click to edit Indonesian text')}
              >
                <Languages className="size-3" strokeWidth={1.75} aria-hidden="true" />
                <span>{tx('ID kosong', 'ID empty')}</span>
              </button>
            ) : (
              <Badge
                variant="outline"
                className="gap-1 border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
              >
                <Languages className="size-3" strokeWidth={1.75} aria-hidden="true" />
                <span>{tx('ID kosong', 'ID empty')}</span>
              </Badge>
            ))}

          {missingEn &&
            (localeMode === 'id' ? (
              <button
                type="button"
                onClick={() => toggleReveal('en')}
                className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 transition-colors hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500 focus-visible:ring-offset-1 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-300 dark:hover:bg-amber-900/60"
                title={tx('Klik untuk mengisi teks Bahasa Inggris', 'Click to edit English text')}
              >
                <Languages className="size-3" strokeWidth={1.75} aria-hidden="true" />
                <span>{tx('EN kosong', 'EN empty')}</span>
              </button>
            ) : (
              <Badge
                variant="outline"
                className="gap-1 border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
              >
                <Languages className="size-3" strokeWidth={1.75} aria-hidden="true" />
                <span>{tx('EN kosong', 'EN empty')}</span>
              </Badge>
            ))}
        </div>
      </div>

      <div
        className={cn(
          'grid gap-3',
          showId && showEn ? 'grid-cols-1 @[30rem]/field:grid-cols-2' : 'grid-cols-1',
        )}
      >
        {showId && renderControl('id')}
        {showEn && renderControl('en')}
      </div>

      {helperText && (
        <p id={`${fieldId}-helper`} className="text-xs text-slate-500 dark:text-slate-400">
          {helperText}
        </p>
      )}

      {sharedError && (
        <p
          role="alert"
          className="flex items-center gap-1 text-xs font-medium text-rose-600 dark:text-rose-400"
        >
          <AlertCircle className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span>{sharedError}</span>
        </p>
      )}
    </div>
  )
}
