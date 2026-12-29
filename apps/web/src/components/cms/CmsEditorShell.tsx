import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { CmsValidationIssue } from '@attentiveid/shared'
import { motion, useReducedMotion } from 'framer-motion'
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  History,
  Info,
  Loader2,
  PanelRightClose,
  PanelRightOpen,
  Redo2,
  Save,
  Send,
  Undo2,
  X,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { useTx } from '@/features/i18n/use-tx'
import { INTERACTIVE_SPRING } from '@/lib/motion'
import { cn } from '@/lib/utils'
import type { CmsLocaleMode } from './BilingualField'

export type CmsEditorStatusTone = 'success' | 'error' | 'info'

export interface CmsEditorStatusBanner {
  tone: CmsEditorStatusTone
  message: string
  onDismiss?: () => void
}

export interface CmsEditorShellProps {
  backTo: string
  backLabel: string
  title: string
  subtitle?: string
  isDirty: boolean
  hasActiveDraft?: boolean
  canUndo: boolean
  canRedo: boolean
  undoCount?: number
  redoCount?: number
  onUndo: () => void
  onRedo: () => void
  onOpenHistory?: () => void
  localeMode: CmsLocaleMode
  onLocaleModeChange: (mode: CmsLocaleMode) => void
  headerActions?: ReactNode
  onSaveDraft: () => void | Promise<void>
  onPublish: () => void | Promise<void>
  isMutating?: boolean
  isLoading?: boolean
  saveDraftLabel?: string
  publishLabel?: string
  validationIssues?: readonly CmsValidationIssue[]
  onJumpToIssue?: (issue: CmsValidationIssue) => void
  statusBanner?: CmsEditorStatusBanner | null
  sidebar?: ReactNode
  preview: ReactNode
  previewTitle?: string
  children: ReactNode
}

export function CmsEditorShell({
  backTo,
  backLabel,
  title,
  subtitle,
  isDirty,
  hasActiveDraft = false,
  canUndo,
  canRedo,
  undoCount,
  redoCount,
  onUndo,
  onRedo,
  onOpenHistory,
  localeMode,
  onLocaleModeChange,
  headerActions,
  onSaveDraft,
  onPublish,
  isMutating = false,
  isLoading = false,
  saveDraftLabel,
  publishLabel,
  validationIssues,
  onJumpToIssue,
  statusBanner,
  sidebar,
  preview,
  previewTitle,
  children,
}: CmsEditorShellProps) {
  const { tx } = useTx()
  const prefersReducedMotion = useReducedMotion()
  const [previewSheetOpen, setPreviewSheetOpen] = useState(false)
  const [desktopPreviewCollapsed, setDesktopPreviewCollapsed] = useState(false)

  const hasValidationErrors = Boolean(validationIssues && validationIssues.length > 0)
  const actionsDisabled = isMutating || isLoading

  const statusBadge = isMutating
    ? {
        label: tx('Menyimpan...', 'Saving...'),
        className:
          'border-sky-300 bg-sky-50 text-sky-800 dark:border-sky-700 dark:bg-sky-950/60 dark:text-sky-300',
      }
    : isLoading
      ? {
          label: tx('Memuat...', 'Loading...'),
          className:
            'border-slate-300 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300',
        }
      : hasValidationErrors
      ? {
          label: tx('Validasi gagal', 'Validation failed'),
          className:
            'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
        }
      : isDirty
        ? {
            label: tx('Perubahan belum disimpan', 'Unsaved changes'),
            className:
              'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
          }
        : hasActiveDraft
          ? {
              label: tx('Draf tersimpan (berbeda dari Tayang)', 'Saved draft (differs from Live)'),
              className:
                'border-sky-300 bg-sky-50 text-sky-800 dark:border-sky-700 dark:bg-sky-950/60 dark:text-sky-300',
            }
          : {
              label: tx('Tayang', 'Published'),
              className:
                'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
            }

  const resolvedPreviewTitle =
    previewTitle ??
    (isDirty
      ? tx('Pratinjau Draf (Belum Disimpan)', 'Unsaved Draft Preview')
      : hasActiveDraft
        ? tx('Pratinjau Draf Tersimpan', 'Saved Draft Preview')
        : tx('Pratinjau Versi Tayang', 'Published Version Preview'))

  const localeOptions: ReadonlyArray<{ id: CmsLocaleMode; label: string }> = [
    { id: 'id', label: 'ID' },
    { id: 'en', label: 'EN' },
    { id: 'dual', label: 'Dual' },
  ]

  return (
    <div className="@container/shell flex min-h-screen w-full flex-col bg-slate-50/70 dark:bg-slate-950">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-950/95">
        <div className="mx-auto flex max-w-[1680px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 flex-[1_1_14rem] items-center gap-3">
            <Link
              to={backTo}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <ArrowLeft className="size-4" strokeWidth={1.75} aria-hidden="true" />
              <span className="hidden sm:inline">{backLabel}</span>
            </Link>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-base font-semibold tracking-tight text-slate-900 sm:text-lg dark:text-slate-100">
                  {title}
                </h1>
                <Badge variant="outline" className={statusBadge.className}>
                  {statusBadge.label}
                </Badge>
              </div>
              {subtitle && (
                <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-8 gap-1 px-2 text-xs tabular-nums"
                disabled={!canUndo || actionsDisabled}
                onClick={onUndo}
                aria-label={tx('Urungkan perubahan (Undo)', 'Undo change')}
                title={tx('Urungkan (Cmd/Ctrl+Z)', 'Undo (Cmd/Ctrl+Z)')}
              >
                <Undo2 className="size-4" strokeWidth={1.75} aria-hidden="true" />
                {undoCount !== undefined && undoCount > 0 && (
                  <span>{undoCount}</span>
                )}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-8 gap-1 px-2 text-xs tabular-nums"
                disabled={!canRedo || actionsDisabled}
                onClick={onRedo}
                aria-label={tx('Ulangi perubahan (Redo)', 'Redo change')}
                title={tx('Ulangi (Cmd/Ctrl+Shift+Z)', 'Redo (Cmd/Ctrl+Shift+Z)')}
              >
                <Redo2 className="size-4" strokeWidth={1.75} aria-hidden="true" />
                {redoCount !== undefined && redoCount > 0 && (
                  <span>{redoCount}</span>
                )}
              </Button>
            </div>

            {onOpenHistory && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9 gap-1.5"
                disabled={actionsDisabled}
                onClick={onOpenHistory}
              >
                <History className="size-4" strokeWidth={1.75} aria-hidden="true" />
                <span className="hidden md:inline">{tx('Riwayat', 'History')}</span>
              </Button>
            )}

            <div
              role="tablist"
              aria-label={tx('Mode bahasa editor', 'Editor language mode')}
              className="inline-flex rounded-lg border border-slate-200 bg-slate-100/80 p-0.5 dark:border-slate-700 dark:bg-slate-900"
            >
              {localeOptions.map((option) => {
                const active = localeMode === option.id
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => onLocaleModeChange(option.id)}
                    className={cn(
                      'relative rounded-md px-2.5 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500',
                      active
                        ? 'text-slate-900 dark:text-slate-100'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100',
                    )}
                  >
                    {active && (
                      <motion.span
                        layoutId="cms-shell-locale-pill"
                        transition={
                          prefersReducedMotion ? { duration: 0 } : INTERACTIVE_SPRING
                        }
                        className="absolute inset-0 rounded-md bg-white shadow-xs dark:bg-slate-800"
                      />
                    )}
                    <span className="relative z-10">{option.label}</span>
                  </button>
                )
              })}
            </div>

            {headerActions}

            <Button
              type="button"
              variant="outline"
              size="sm"
              className={cn(
                'h-9 gap-1.5',
                sidebar ? '@[74rem]/shell:hidden' : '@[58rem]/shell:hidden',
              )}
              onClick={() => setPreviewSheetOpen(true)}
            >
              <Eye className="size-4" strokeWidth={1.75} aria-hidden="true" />
              <span>{resolvedPreviewTitle}</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-pressed={!desktopPreviewCollapsed}
              className={cn(
                'hidden h-9 gap-1.5',
                sidebar ? '@[74rem]/shell:inline-flex' : '@[58rem]/shell:inline-flex',
              )}
              onClick={() => setDesktopPreviewCollapsed((prev) => !prev)}
            >
              {desktopPreviewCollapsed ? (
                <PanelRightOpen className="size-4" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <PanelRightClose className="size-4" strokeWidth={1.75} aria-hidden="true" />
              )}
              <span>
                {desktopPreviewCollapsed
                  ? tx('Tampilkan Pratinjau', 'Show Preview')
                  : tx('Sembunyikan Pratinjau', 'Hide Preview')}
              </span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 gap-1.5"
              disabled={actionsDisabled}
              onClick={onSaveDraft}
            >
              {isMutating ? (
                <Loader2 className="size-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Save className="size-4" strokeWidth={1.75} aria-hidden="true" />
              )}
              <span>{saveDraftLabel ?? tx('Simpan Draf', 'Save Draft')}</span>
            </Button>

            <Button
              type="button"
              size="sm"
              className="h-9 gap-1.5 bg-navy-700 text-white hover:bg-navy-800 dark:bg-gold-500 dark:text-navy-950 dark:hover:bg-gold-400"
              disabled={actionsDisabled}
              onClick={onPublish}
            >
              {isMutating ? (
                <Loader2 className="size-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Send className="size-4" strokeWidth={1.75} aria-hidden="true" />
              )}
              <span>{publishLabel ?? tx('Publikasikan', 'Publish')}</span>
            </Button>
          </div>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-[1680px] flex-1 flex-col gap-4 px-4 py-4 sm:px-6">
        {statusBanner && (
          <div
            role={statusBanner.tone === 'error' ? 'alert' : 'status'}
            className={cn(
              'flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm',
              statusBanner.tone === 'success' &&
                'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200',
              statusBanner.tone === 'error' &&
                'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200',
              statusBanner.tone === 'info' &&
                'border-sky-200 bg-sky-50 text-sky-900 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-200',
            )}
          >
            <div className="flex items-center gap-2.5">
              {statusBanner.tone === 'success' ? (
                <CheckCircle2 className="size-4.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              ) : statusBanner.tone === 'error' ? (
                <AlertCircle className="size-4.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Info className="size-4.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              )}
              <span>{statusBanner.message}</span>
            </div>
            {statusBanner.onDismiss && (
              <button
                type="button"
                onClick={statusBanner.onDismiss}
                aria-label={tx('Tutup notifikasi', 'Dismiss notice')}
                className="rounded-md p-1 opacity-70 transition-opacity hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500"
              >
                <X className="size-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
            )}
          </div>
        )}

        {validationIssues && validationIssues.length > 0 && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-rose-900 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200"
          >
            <div className="flex items-center gap-2 text-sm font-semibold">
              <AlertCircle className="size-4.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span className="tabular-nums">
                {tx(
                  `${validationIssues.length} masalah validasi perlu diperbaiki`,
                  `${validationIssues.length} validation issue(s) need attention`,
                )}
              </span>
            </div>
            <ul className="mt-2 space-y-1 text-xs">
              {validationIssues.slice(0, 8).map((issue, idx) => (
                <li key={`${issue.path}-${idx}`}>
                  {onJumpToIssue ? (
                    <button
                      type="button"
                      onClick={() => onJumpToIssue(issue)}
                      className="text-left underline decoration-rose-400 underline-offset-2 transition-colors hover:text-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 dark:hover:text-rose-100"
                    >
                      {issue.message}
                    </button>
                  ) : (
                    <span>{issue.message}</span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex min-h-0 flex-1 flex-col gap-5 @[48rem]/shell:flex-row @[48rem]/shell:items-start">
          {sidebar && (
            <aside className="w-full shrink-0 @[48rem]/shell:sticky @[48rem]/shell:top-20 @[48rem]/shell:w-60 @[84rem]/shell:w-[272px]">
              {sidebar}
            </aside>
          )}

          <main className="@container/editor w-full min-w-0 flex-1 space-y-5">{children}</main>

          {!desktopPreviewCollapsed && (
            <aside
              className={cn(
                'hidden',
                sidebar
                  ? '@[74rem]/shell:sticky @[74rem]/shell:top-20 @[74rem]/shell:block @[74rem]/shell:w-[380px] @[74rem]/shell:shrink-0 @[86rem]/shell:w-[440px] @[96rem]/shell:w-[520px]'
                  : '@[58rem]/shell:sticky @[58rem]/shell:top-20 @[58rem]/shell:block @[58rem]/shell:w-[380px] @[58rem]/shell:shrink-0 @[74rem]/shell:w-[440px] @[90rem]/shell:w-[520px]',
              )}
            >
              {preview}
            </aside>
          )}
        </div>
      </div>

      <Sheet open={previewSheetOpen} onOpenChange={setPreviewSheetOpen}>
        <SheetContent
          side="right"
          className="flex w-full flex-col gap-4 overflow-y-auto sm:max-w-2xl"
        >
          <SheetHeader className="text-left">
            <SheetTitle>{resolvedPreviewTitle}</SheetTitle>
            <SheetDescription>
              {tx(
                'Tinjau perubahan konten secara langsung pada mode Desktop atau Mobile.',
                'Review live content changes in Desktop or Mobile viewport.',
              )}
            </SheetDescription>
          </SheetHeader>
          <div className="min-h-0 flex-1">{previewSheetOpen ? preview : null}</div>
        </SheetContent>
      </Sheet>
    </div>
  )
}
