import { Link } from 'react-router-dom'
import {
  ArrowDown,
  ArrowUp,
  ExternalLink,
  Eye,
  EyeOff,
} from 'lucide-react'
import {
  resolveLandingSectionOrder,
  type CmsValidationIssue,
  type LandingContentMutation,
  type LandingSectionKey,
} from '@attentiveid/shared'
import { countMissingTranslations } from '@/components/cms'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useTx } from '@/features/i18n/use-tx'
import { cn } from '@/lib/utils'
import { getLandingSectionDefinition } from './section-registry'

export interface LandingSectionNavProps {
  draft: LandingContentMutation
  serverSnapshot: LandingContentMutation
  activeSectionKey: LandingSectionKey
  issuesBySection: Partial<Record<LandingSectionKey, CmsValidationIssue[]>>
  disabled?: boolean
  onSelectSection: (key: LandingSectionKey) => void
  onToggleVisibility: (key: LandingSectionKey) => void
  onMoveSection: (key: LandingSectionKey, direction: 'up' | 'down') => void
}

function isSectionModified(
  draft: LandingContentMutation,
  serverSnapshot: LandingContentMutation,
  key: LandingSectionKey,
): boolean {
  const current = draft.sections.find((s) => s.key === key)
  const baseline = serverSnapshot.sections.find((s) => s.key === key)
  return JSON.stringify(current) !== JSON.stringify(baseline)
}

export function LandingSectionNav({
  draft,
  serverSnapshot,
  activeSectionKey,
  issuesBySection,
  disabled = false,
  onSelectSection,
  onToggleVisibility,
  onMoveSection,
}: LandingSectionNavProps) {
  const { tx, isEn } = useTx()
  const orderedKeys = resolveLandingSectionOrder(draft)

  return (
    <nav
      aria-label={tx('Navigasi section halaman utama', 'Landing page sections navigation')}
      className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-xs dark:border-slate-800 dark:bg-slate-900/70"
    >
      <div className="flex items-center justify-between px-1">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {tx('10 Section Beranda', '10 Homepage Sections')}
        </p>
        <span className="tabular-nums text-[11px] font-medium text-slate-400">
          01–10
        </span>
      </div>

      <ol className="space-y-1.5">
        {orderedKeys.map((key, index) => {
          const section = draft.sections.find((s) => s.key === key)
          const meta = getLandingSectionDefinition(key)
          const label = isEn ? meta.label.en : meta.label.id
          const isActive = key === activeSectionKey
          const isVisible = section?.visible ?? true
          const isDirty = isSectionModified(draft, serverSnapshot, key)
          const missing = section ? countMissingTranslations(section) : { id: 0, en: 0 }
          const issueCount = issuesBySection[key]?.length ?? 0

          return (
            <li
              key={key}
              className={cn(
                'rounded-lg border p-2 transition-colors',
                isActive
                  ? 'border-gold-400 bg-gold-50/60 dark:border-gold-600 dark:bg-gold-950/30'
                  : 'border-transparent bg-slate-50/70 hover:border-slate-200 hover:bg-slate-50 dark:bg-slate-900/40 dark:hover:border-slate-700',
              )}
            >
              <div className="flex items-start justify-between gap-1.5">
                <button
                  type="button"
                  onClick={() => onSelectSection(key)}
                  aria-current={isActive ? 'step' : undefined}
                  className="min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500 rounded-md"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={cn(
                        'tabular-nums text-[11px] font-bold',
                        isActive
                          ? 'text-gold-700 dark:text-gold-400'
                          : 'text-slate-400 dark:text-slate-500',
                      )}
                    >
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    {' '}
                    <span
                      className={cn(
                        'truncate text-xs font-semibold',
                        isVisible
                          ? 'text-slate-900 dark:text-slate-100'
                          : 'text-slate-500 line-through dark:text-slate-400',
                      )}
                    >
                      {label}
                    </span>
                    {isDirty && (
                      <span
                        title={tx('Section memiliki perubahan belum disimpan', 'Section has unsaved changes')}
                        className="shrink-0 font-mono text-xs font-bold leading-none text-amber-600 dark:text-amber-400"
                        aria-label={tx('Diubah', 'Modified')}
                      >
                        *
                      </span>
                    )}
                  </div>
                </button>

                <div className="flex shrink-0 items-center gap-0.5">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-6 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                    disabled={disabled}
                    onClick={() => onToggleVisibility(key)}
                    aria-label={
                      isVisible
                        ? tx(`Sembunyikan ${label}`, `Hide ${label}`)
                        : tx(`Tampilkan ${label}`, `Show ${label}`)
                    }
                    title={
                      isVisible
                        ? tx('Tampil di beranda', 'Visible on homepage')
                        : tx('Disembunyikan', 'Hidden')
                    }
                  >
                    {isVisible ? (
                      <Eye className="size-3.5 text-emerald-600 dark:text-emerald-400" strokeWidth={1.75} aria-hidden="true" />
                    ) : (
                      <EyeOff className="size-3.5 text-slate-400" strokeWidth={1.75} aria-hidden="true" />
                    )}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-6 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                    disabled={disabled || index === 0}
                    onClick={() => onMoveSection(key, 'up')}
                    aria-label={tx(`Naikkan section ${label}`, `Move ${label} up`)}
                  >
                    <ArrowUp className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-6 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                    disabled={disabled || index === orderedKeys.length - 1}
                    onClick={() => onMoveSection(key, 'down')}
                    aria-label={tx(`Turunkan section ${label}`, `Move ${label} down`)}
                  >
                    <ArrowDown className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                  </Button>
                </div>
              </div>

              {(missing.id > 0 || missing.en > 0 || issueCount > 0) && (
                <div className="mt-1.5 flex flex-wrap items-center gap-1 pl-6">
                  {missing.id > 0 && (
                    <Badge
                      variant="outline"
                      className="h-4.5 border-amber-300 bg-amber-50 px-1.5 text-[10px] font-semibold text-amber-800 tabular-nums dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
                    >
                      {tx('ID kosong', 'ID empty')} ({missing.id})
                    </Badge>
                  )}
                  {missing.en > 0 && (
                    <Badge
                      variant="outline"
                      className="h-4.5 border-amber-300 bg-amber-50 px-1.5 text-[10px] font-semibold text-amber-800 tabular-nums dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
                    >
                      {tx('EN kosong', 'EN empty')} ({missing.en})
                    </Badge>
                  )}
                  {issueCount > 0 && (
                    <Badge
                      variant="outline"
                      className="h-4.5 border-rose-300 bg-rose-50 px-1.5 text-[10px] font-semibold text-rose-700 tabular-nums dark:border-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                    >
                      {issueCount} {tx('galat', 'err')}
                    </Badge>
                  )}
                </div>
              )}
            </li>
          )
        })}
      </ol>

      <div className="border-t border-slate-200 pt-2.5 dark:border-slate-800">
        <Link
          to="/dashboard/site-settings"
          className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <span>{tx('Header & Footer', 'Header & Footer')}</span>
          <ExternalLink className="size-3.5 text-slate-400" strokeWidth={1.75} aria-hidden="true" />
        </Link>
      </div>
    </nav>
  )
}
