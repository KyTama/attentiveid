import { useId, useState } from 'react'
import { AlertCircle, Eye, EyeOff, Link as LinkIcon, RotateCcw, Undo2 } from 'lucide-react'
import type {
  LandingMedia,
  LandingSection,
  LandingSectionKey,
} from '@attentiveid/shared'
import {
  CmsConfirmDialog,
  type CmsLocaleMode,
  type ValidationIssueLookup,
} from '@/components/cms'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useTx } from '@/features/i18n/use-tx'
import { cn } from '@/lib/utils'

export interface SectionDisplayInfo {
  labelId: string
  labelEn: string
  descriptionId: string
  descriptionEn: string
}

export const LANDING_SECTION_META: Record<LandingSectionKey, SectionDisplayInfo> = {
  hero: {
    labelId: 'Hero & Visual Carousel',
    labelEn: 'Hero & Visual Carousel',
    descriptionId: 'Banner utama beranda, 5+ slide showcase, kartu program unggulan, dan metrik kepercayaan.',
    descriptionEn: 'Primary homepage hero, 5+ showcase slides, featured campaign cards, and trust metrics.',
  },
  supportExplorer: {
    labelId: 'Area Layanan & Dukungan',
    labelEn: 'Support & Care Areas',
    descriptionId: 'Daftar topik konseling & asesmen lengkap dengan tautan layanan serta ilustrasi.',
    descriptionEn: 'Counseling and assessment topic cards with action links and illustrations.',
  },
  carePromise: {
    labelId: 'Komitmen Layanan',
    labelEn: 'Care Promise',
    descriptionId: 'Nilai etika HIMPSI, empati klinis, dan komitmen kualitas sesi Attentive.id.',
    descriptionEn: 'Clinical ethics, empathy standards, and service quality commitments.',
  },
  featuredPsychologists: {
    labelId: 'Psikolog Pilihan',
    labelEn: 'Featured Psychologists',
    descriptionId: 'Judul dan ajakan lihat seluruh direktori psikolog berizin SIP resmi.',
    descriptionEn: 'Section heading and call-to-action for the licensed psychologist directory.',
  },
  careJourney: {
    labelId: 'Alur Konseling',
    labelEn: 'Care Journey',
    descriptionId: 'Tahapan langkah memulai sesi konseling beserta poin detail per langkah.',
    descriptionEn: 'Step-by-step onboarding journey and bulleted highlights for each stage.',
  },
  clientStories: {
    labelId: 'Ulasan & Sorotan',
    labelEn: 'Client Stories',
    descriptionId: 'Ringkasan rating Google, kontrol jumlah tampil di beranda, dan daftar testimoni klien.',
    descriptionEn: 'Google rating header, homepage visibility cap, and client testimonial cards.',
  },
  consultationReassurance: {
    labelId: 'Konsultasi & Biaya',
    labelEn: 'Consultation & Pricing',
    descriptionId: 'Transparansi biaya sesi, poin fasilitas, info sesi online/offline, dan foto sesi.',
    descriptionEn: 'Session pricing, included benefits, online/in-person details, and clinic photo.',
  },
  ourLocations: {
    labelId: 'Lokasi Praktik & Cabang',
    labelEn: 'Clinic Locations & Branches',
    descriptionId: 'Daftar cabang klinik (Jakarta, BSD, Malang), peta, fasilitas, dan poin kenyamanan ruang.',
    descriptionEn: 'Clinic branches, Google Maps links, highlights, and clinical space reassurances.',
  },
  frequentlyAskedQuestions: {
    labelId: 'Tanya Jawab (FAQ)',
    labelEn: 'Frequently Asked Questions',
    descriptionId: 'Pertanyaan umum calon klien beserta foto ruang klinik pendamping.',
    descriptionEn: 'Frequently asked questions paired with the clinic room photograph.',
  },
  closingInvitation: {
    labelId: 'Ajakan Penutup',
    labelEn: 'Closing Invitation',
    descriptionId: 'Call-to-action reservasi akhir, tautan direktori, kontak WhatsApp, dan banner penutup.',
    descriptionEn: 'Final booking invitation, directory link, WhatsApp contact, and closing visual.',
  },
}

export function asFieldError(
  err: string | { id?: string; en?: string } | undefined,
): string | undefined {
  if (!err) return undefined
  if (typeof err === 'string') return err
  return err.id ?? err.en
}

export interface SectionEditorProps<S extends LandingSection> {
  section: S
  localeMode: CmsLocaleMode
  issueLookup: ValidationIssueLookup
  onFieldChange: (updater: (prev: S) => S, coalesceKey?: string) => void
  onCommitChange: (updater: (prev: S) => S) => void
  onUploadMedia: (
    file: File,
    options?: {
      itemPosition?: number
      slug?: string
      altId?: string
      altEn?: string
    },
  ) => Promise<LandingMedia>
}

export interface CmsUrlFieldProps {
  label: string
  fieldId: string
  value: string
  onChange: (nextValue: string) => void
  placeholder?: string
  helperText?: string
  optional?: boolean
  error?: string
  disabled?: boolean
  className?: string
}

export function CmsUrlField({
  label,
  fieldId,
  value,
  onChange,
  placeholder = 'https://... atau /rute-internal',
  helperText,
  optional = false,
  error,
  disabled = false,
  className,
}: CmsUrlFieldProps) {
  const { tx } = useTx()
  const inputId = useId()
  const errorId = `${inputId}-error`
  const helperId = `${inputId}-helper`
  const describedBy = [helperText ? helperId : null, error ? errorId : null]
    .filter(Boolean)
    .join(' ') || undefined

  return (
    <div className={cn('space-y-1.5', className)}>
      <div className="flex items-center justify-between gap-2">
        <Label
          htmlFor={inputId}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-900 dark:text-slate-100"
        >
          <LinkIcon className="size-3.5 text-slate-400" strokeWidth={1.75} aria-hidden="true" />
          <span>{label}</span>
          {optional && (
            <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
              ({tx('Opsional', 'Optional')})
            </span>
          )}
        </Label>
      </div>
      <Input
        id={inputId}
        data-cms-field={fieldId}
        type="text"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        className={cn(
          'border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus-visible:ring-gold-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100',
          error && 'border-rose-500 focus-visible:ring-rose-500 dark:border-rose-500',
        )}
      />
      {helperText && (
        <p id={helperId} className="text-xs text-slate-500 dark:text-slate-400">
          {helperText}
        </p>
      )}
      {error && (
        <p
          id={errorId}
          role="alert"
          className="flex items-center gap-1 text-xs font-medium text-rose-600 dark:text-rose-400"
        >
          <AlertCircle className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
    </div>
  )
}

export interface SectionToolbarProps {
  sectionKey: LandingSectionKey
  visible: boolean
  isSectionDirty: boolean
  disabled?: boolean
  onToggleVisible: (nextVisible: boolean) => void
  onRevertSection: () => void
  onResetDefault: () => void
}

export function SectionToolbar({
  sectionKey,
  visible,
  isSectionDirty,
  disabled = false,
  onToggleVisible,
  onRevertSection,
  onResetDefault,
}: SectionToolbarProps) {
  const { tx, isEn } = useTx()
  const [confirmResetOpen, setConfirmResetOpen] = useState(false)
  const meta = LANDING_SECTION_META[sectionKey]
  const label = isEn ? meta.labelEn : meta.labelId
  const description = isEn ? meta.descriptionEn : meta.descriptionId

  return (
    <div className="@container/toolbar w-full rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/70 sm:p-5">
      <div className="flex flex-col gap-3.5 @[44rem]/toolbar:flex-row @[44rem]/toolbar:flex-wrap @[44rem]/toolbar:items-start @[44rem]/toolbar:justify-between @[44rem]/toolbar:gap-4">
        <div className="min-w-0 w-full space-y-1 break-words @[44rem]/toolbar:w-auto @[44rem]/toolbar:flex-[1_1_18rem]">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              {label}
            </h2>
            {isSectionDirty && (
              <Badge
                variant="outline"
                className="border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
              >
                {tx('Diubah', 'Modified')}
              </Badge>
            )}
          </div>
          <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            {description}
          </p>
        </div>

        <div className="flex max-w-full flex-wrap items-center gap-2">
          <button
            type="button"
            role="switch"
            aria-checked={visible}
            disabled={disabled}
            onClick={() => onToggleVisible(!visible)}
            className={cn(
              'inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500 disabled:cursor-not-allowed disabled:opacity-50',
              visible
                ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                : 'border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
            )}
          >
            {visible ? (
              <Eye className="size-4" strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <EyeOff className="size-4" strokeWidth={1.75} aria-hidden="true" />
            )}
            <span>{tx('Tampilkan di Beranda', 'Show on Homepage')}</span>
          </button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 gap-1.5"
            disabled={disabled || !isSectionDirty}
            onClick={onRevertSection}
          >
            <Undo2 className="size-4" strokeWidth={1.75} aria-hidden="true" />
            <span>{tx('Kembalikan Section Ini', 'Revert Section')}</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 gap-1.5 text-slate-700 hover:text-rose-700 dark:text-slate-300"
            disabled={disabled}
            onClick={() => setConfirmResetOpen(true)}
          >
            <RotateCcw className="size-4" strokeWidth={1.75} aria-hidden="true" />
            <span>{tx('Reset Default', 'Reset Default')}</span>
          </Button>
        </div>
      </div>

      <CmsConfirmDialog
        open={confirmResetOpen}
        onOpenChange={setConfirmResetOpen}
        title={tx(`Reset "${label}" ke bawaan?`, `Reset "${label}" to defaults?`)}
        description={tx(
          'Hanya section ini yang akan dikembalikan ke teks bawaan sistem. Perubahan di section lain tetap aman, dan Anda masih dapat menekan Undo sebelum menyimpan.',
          'Only this section will be reset to built-in defaults. Changes in other sections remain untouched, and you can still Undo before saving.',
        )}
        confirmLabel={tx('Reset Section Ini', 'Reset Section')}
        cancelLabel={tx('Batal', 'Cancel')}
        tone="warning"
        onConfirm={() => {
          onResetDefault()
          setConfirmResetOpen(false)
        }}
      />
    </div>
  )
}
