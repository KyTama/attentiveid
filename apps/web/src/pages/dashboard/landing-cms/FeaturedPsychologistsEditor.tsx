import { Link } from 'react-router-dom'
import { ExternalLink, Users } from 'lucide-react'
import type { FeaturedPsychologistsSection } from '@attentiveid/shared'
import { BilingualField } from '@/components/cms'
import { useTx } from '@/features/i18n/use-tx'
import {
  CmsUrlField,
  asFieldError,
  type SectionEditorProps,
} from './SectionToolbar'

export function FeaturedPsychologistsEditor({
  section,
  localeMode,
  issueLookup,
  onFieldChange,
}: SectionEditorProps<FeaturedPsychologistsSection>) {
  const { tx } = useTx()

  return (
    <div className="space-y-5">
      <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/60 sm:p-5">
        <BilingualField
          label={tx('Eyebrow (Label Atas)', 'Eyebrow Label')}
          fieldId="featuredPsychologists.eyebrow"
          value={section.eyebrow ?? { id: '', en: '' }}
          optional
          localeMode={localeMode}
          error={issueLookup.getFieldError('featuredPsychologists', 'eyebrow')}
          onChange={(next) =>
            onFieldChange(
              (prev) => ({ ...prev, eyebrow: next }),
              'featuredPsychologists.eyebrow',
            )
          }
        />
        <BilingualField
          label={tx('Judul Section', 'Section Headline')}
          fieldId="featuredPsychologists.headline"
          value={section.headline}
          localeMode={localeMode}
          error={issueLookup.getFieldError('featuredPsychologists', 'headline')}
          onChange={(next) =>
            onFieldChange(
              (prev) => ({ ...prev, headline: next }),
              'featuredPsychologists.headline',
            )
          }
        />
        <BilingualField
          label={tx('Deskripsi Section', 'Section Description')}
          fieldId="featuredPsychologists.description"
          value={section.description}
          multiline
          localeMode={localeMode}
          error={issueLookup.getFieldError('featuredPsychologists', 'description')}
          onChange={(next) =>
            onFieldChange(
              (prev) => ({ ...prev, description: next }),
              'featuredPsychologists.description',
            )
          }
        />
        <BilingualField
          label={tx('Teks Tautan Lihat Semua (Opsional)', 'View All Link Label')}
          fieldId="featuredPsychologists.viewAllLabel"
          value={section.viewAllLabel ?? { id: '', en: '' }}
          optional
          localeMode={localeMode}
          error={issueLookup.getFieldError('featuredPsychologists', 'viewAllLabel')}
          onChange={(next) =>
            onFieldChange(
              (prev) => ({ ...prev, viewAllLabel: next }),
              'featuredPsychologists.viewAllLabel',
            )
          }
        />
        <CmsUrlField
          label={tx('URL Tautan Lihat Semua', 'View All Target URL')}
          fieldId="featuredPsychologists.viewAllUrl"
          value={section.viewAllUrl ?? ''}
          optional
          placeholder="/psychologists"
          error={asFieldError(
            issueLookup.getFieldError('featuredPsychologists', 'viewAllUrl'),
          )}
          onChange={(nextUrl) =>
            onFieldChange(
              (prev) => ({ ...prev, viewAllUrl: nextUrl }),
              'featuredPsychologists.viewAllUrl',
            )
          }
        />
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-4 @[36rem]/editor:flex-row @[36rem]/editor:flex-wrap @[36rem]/editor:items-center @[36rem]/editor:justify-between dark:border-slate-800 dark:bg-slate-900/40">
        <div className="flex min-w-0 items-start gap-3 @[36rem]/editor:flex-[1_1_16rem]">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-navy-700 dark:border-slate-700 dark:bg-slate-800 dark:text-gold-400">
            <Users className="size-4.5" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <div className="min-w-0 break-words">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {tx('Daftar Psikolog Terhubung ke Direktori', 'Psychologist Cards Sync from Directory')}
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {tx(
                'Urutan dan profil psikolog pilihan dikelola dari menu Manajemen Psikolog.',
                'Featured psychologist profiles and ordering are managed in the Psychologist Directory.',
              )}
            </p>
          </div>
        </div>
        <Link
          to="/dashboard/psychologists"
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        >
          <span>{tx('Kelola Daftar Psikolog', 'Manage Psychologists')}</span>
          <ExternalLink className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
        </Link>
      </div>
    </div>
  )
}
