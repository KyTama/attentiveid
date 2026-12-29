import { useCallback, useEffect, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Eye,
  History,
  Loader2,
  RotateCcw,
  Send,
  Trash2,
} from 'lucide-react'
import {
  normalizeLandingContentMutation,
  type HeroSection,
  type LandingContentMutation,
  type LandingSectionKey,
} from '@attentiveid/shared'
import { CmsConfirmDialog } from '@/components/cms'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { useAuth } from '@/features/auth/auth-context'
import { useTx } from '@/features/i18n/use-tx'
import { INTERACTIVE_SPRING } from '@/lib/motion'
import { cn } from '@/lib/utils'
import { getLandingSectionDefinition } from './section-registry'

export interface LandingHistoryVersion {
  id: string
  number: number
  publishedAt: string | null
  createdAt?: string
  status?: 'draft' | 'published' | 'superseded'
  current: boolean
  isActiveDraft?: boolean
}

export interface LandingScheduleItem {
  id: string
  publishAt: string
  status: 'pending' | 'publishing' | 'published' | 'failed' | 'canceled'
  createdBy: string
  createdAt?: string
  error: string
}

export interface PreviewRevisionPayload {
  id: string
  number: number
  publishedAt: string | null
  content: LandingContentMutation
}

export type RestoreRevisionMode = 'draft' | 'section_draft' | 'publish'

export interface LandingRevisionDrawerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  activeSectionKey: LandingSectionKey
  currentDraft: LandingContentMutation
  previewingRevisionId: string | null
  isMutating: boolean
  onPreviewRevision: (revision: PreviewRevisionPayload) => void
  onRestoreRevision: (
    revisionId: string,
    mode: RestoreRevisionMode,
    sectionKey?: LandingSectionKey,
  ) => Promise<void>
}

type PendingAction =
  | {
      kind: 'restore'
      version: LandingHistoryVersion
      mode: RestoreRevisionMode
    }
  | {
      kind: 'schedule_hero'
      source: { revisionId: string } | { hero: HeroSection }
      label: string
      publishAtIso: string
    }
  | {
      kind: 'cancel_schedule'
      schedule: LandingScheduleItem
    }

export function LandingRevisionDrawer({
  open,
  onOpenChange,
  activeSectionKey,
  currentDraft,
  previewingRevisionId,
  isMutating,
  onPreviewRevision,
  onRestoreRevision,
}: LandingRevisionDrawerProps) {
  const { getAuthHeaders } = useAuth()
  const { tx, isEn } = useTx()
  const prefersReducedMotion = useReducedMotion()

  const [activeTab, setActiveTab] = useState<'history' | 'schedule'>('history')
  const [includeDrafts, setIncludeDrafts] = useState(false)
  const [loadingList, setLoadingList] = useState(false)
  const [loadingRevisionId, setLoadingRevisionId] = useState<string | null>(null)
  const [scheduleBusy, setScheduleBusy] = useState(false)
  const [versions, setVersions] = useState<LandingHistoryVersion[]>([])
  const [schedules, setSchedules] = useState<LandingScheduleItem[]>([])
  const [when, setWhen] = useState('')
  const [scheduleTarget, setScheduleTarget] = useState<
    { kind: 'editor' } | { kind: 'revision'; version: LandingHistoryVersion }
  >({ kind: 'editor' })
  const scheduleInputRef = useRef<HTMLInputElement>(null)
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(
    null,
  )
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null)

  const baseUrl =
    import.meta.env.VITE_API_URL ||
    (typeof window !== 'undefined' ? window.location.origin : '')

  const activeSectionMeta = getLandingSectionDefinition(activeSectionKey)
  const activeSectionLabel = isEn
    ? activeSectionMeta.label.en
    : activeSectionMeta.label.id

  const formatTimestamp = (iso: string | null | undefined) => {
    if (!iso) return tx('Belum diterbitkan', 'Unpublished')
    return new Date(iso).toLocaleString(isEn ? 'en-GB' : 'id-ID', {
      dateStyle: 'medium',
      timeStyle: 'short',
    })
  }

  const fetchHistory = useCallback(async () => {
    setLoadingList(true)
    try {
      const qs = includeDrafts ? '?includeDrafts=1' : ''
      const res = await fetch(`${baseUrl}/api/admin/landing/history${qs}`, {
        headers: getAuthHeaders(),
        cache: 'no-store',
      })
      const json = (await res.json().catch(() => ({}))) as {
        message?: string
        data?: {
          versions?: LandingHistoryVersion[]
          schedules?: LandingScheduleItem[]
        }
      }
      if (!res.ok) {
        throw new Error(
          json?.message || `${isEn ? 'Failed to load history' : 'Gagal memuat riwayat'} (${res.status})`,
        )
      }
      setVersions(json.data?.versions ?? [])
      setSchedules(json.data?.schedules ?? [])
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : (isEn ? 'Failed to load history.' : 'Gagal memuat riwayat.'),
      })
    } finally {
      setLoadingList(false)
    }
  }, [baseUrl, getAuthHeaders, includeDrafts, isEn])

  useEffect(() => {
    if (open) {
      setFeedback(null)
      void fetchHistory()
    }
  }, [open, fetchHistory])

  const handlePreviewVersion = async (version: LandingHistoryVersion) => {
    setFeedback(null)
    setLoadingRevisionId(version.id)
    try {
      const res = await fetch(`${baseUrl}/api/admin/landing/history/${version.id}`, {
        headers: getAuthHeaders(),
        cache: 'no-store',
      })
      const json = (await res.json().catch(() => ({}))) as {
        message?: string
        data?: {
          content?: LandingContentMutation
          hero?: HeroSection | null
        }
      }
      if (!res.ok) {
        throw new Error(
          json?.message || `${tx('Gagal membaca revisi', 'Failed to load revision')} (${res.status})`,
        )
      }

      let previewContent: LandingContentMutation | null = null
      if (json.data?.content) {
        previewContent = normalizeLandingContentMutation(json.data.content)
      } else if (json.data?.hero) {
        previewContent = normalizeLandingContentMutation({
          ...structuredClone(currentDraft),
          sections: currentDraft.sections.map((section) =>
            section.key === 'hero' ? json.data!.hero! : section,
          ) as LandingContentMutation['sections'],
        })
      }

      if (!previewContent) {
        throw new Error(tx('Snapshot revisi tidak tersedia.', 'Revision snapshot is unavailable.'))
      }

      onPreviewRevision({
        id: version.id,
        number: version.number,
        publishedAt: version.publishedAt,
        content: previewContent,
      })
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : tx('Gagal memuat pratinjau revisi.', 'Failed to load revision preview.'),
      })
    } finally {
      setLoadingRevisionId(null)
    }
  }

  const requestSchedule = (
    source: { revisionId: string } | { hero: HeroSection },
    label: string,
  ) => {
    setFeedback(null)
    if (!when) {
      setFeedback({
        tone: 'error',
        text: tx(
          'Isi dulu tanggal dan jam tayang sebelum menjadwalkan.',
          'Select date and time before scheduling.',
        ),
      })
      return
    }
    const publishAt = new Date(when)
    if (Number.isNaN(publishAt.getTime())) {
      setFeedback({
        tone: 'error',
        text: tx('Format tanggal dan jam tidak valid.', 'Invalid date and time format.'),
      })
      return
    }
    setPendingAction({
      kind: 'schedule_hero',
      source,
      label,
      publishAtIso: publishAt.toISOString(),
    })
  }

  const handleScheduleVersionClick = (version: LandingHistoryVersion) => {
    setFeedback(null)
    if (when && !Number.isNaN(new Date(when).getTime())) {
      requestSchedule(
        { revisionId: version.id },
        tx(`Versi #${version.number}`, `Version #${version.number}`),
      )
      return
    }
    setScheduleTarget({ kind: 'revision', version })
    setActiveTab('schedule')
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        scheduleInputRef.current?.focus()
      })
    } else {
      scheduleInputRef.current?.focus()
    }
  }

  const executePendingAction = async () => {
    if (!pendingAction) return
    const action = pendingAction
    setFeedback(null)

    if (action.kind === 'restore') {
      await onRestoreRevision(
        action.version.id,
        action.mode,
        action.mode === 'section_draft' ? activeSectionKey : undefined,
      )
      setPendingAction(null)
      await fetchHistory()
      return
    }

    setScheduleBusy(true)
    try {
      if (action.kind === 'schedule_hero') {
        const res = await fetch(`${baseUrl}/api/admin/landing/schedule`, {
          method: 'POST',
          headers: {
            ...getAuthHeaders(),
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            publishAt: action.publishAtIso,
            ...action.source,
          }),
        })
        const json = (await res.json().catch(() => ({}))) as { message?: string }
        if (!res.ok) {
          throw new Error(
            json?.message || tx('Gagal menjadwalkan highlight.', 'Failed to schedule highlight.'),
          )
        }
        setFeedback({
          tone: 'success',
          text: tx('Jadwal tayang highlight berhasil dibuat.', 'Highlight publish schedule created.'),
        })
        setWhen('')
        setScheduleTarget({ kind: 'editor' })
      } else if (action.kind === 'cancel_schedule') {
        const res = await fetch(`${baseUrl}/api/admin/landing/schedule/${action.schedule.id}`, {
          method: 'DELETE',
          headers: getAuthHeaders(),
        })
        const json = (await res.json().catch(() => ({}))) as { message?: string }
        if (!res.ok) {
          throw new Error(
            json?.message || tx('Gagal membatalkan jadwal.', 'Failed to cancel schedule.'),
          )
        }
        setFeedback({
          tone: 'success',
          text: tx('Jadwal tayang berhasil dibatalkan.', 'Scheduled publish canceled.'),
        })
      }
      setPendingAction(null)
      await fetchHistory()
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : tx('Operasi gagal.', 'Operation failed.'),
      })
      setPendingAction(null)
    } finally {
      setScheduleBusy(false)
    }
  }

  const heroSection = currentDraft.sections.find((s) => s.key === 'hero') as HeroSection | undefined
  const scheduleStatusLabels: Record<LandingScheduleItem['status'], string> = {
    pending: tx('Menunggu', 'Pending'),
    publishing: tx('Sedang tayang', 'Publishing'),
    published: tx('Sudah tayang', 'Published'),
    failed: tx('Gagal', 'Failed'),
    canceled: tx('Dibatalkan', 'Canceled'),
  }

  const confirmDialogConfig = (() => {
    if (!pendingAction) return null
    if (pendingAction.kind === 'restore') {
      const { version, mode } = pendingAction
      if (mode === 'draft') {
        return {
          title: tx(`Muat Revisi v${version.number} ke Editor?`, `Load Revision v${version.number} into Editor?`),
          description: tx(
            'Seluruh 10 section dan urutan section dari revisi ini akan dimuat menjadi draf aktif di editor tanpa langsung tayang ke publik.',
            'All 10 sections and section order from this revision will be loaded as the active draft without publishing live.',
          ),
          confirmLabel: tx('Muat sebagai Draf', 'Load as Draft'),
          tone: 'warning' as const,
        }
      }
      if (mode === 'section_draft') {
        return {
          title: tx(
            `Pulihkan "${activeSectionLabel}" dari v${version.number}?`,
            `Restore "${activeSectionLabel}" from v${version.number}?`,
          ),
          description: tx(
            'Hanya section yang sedang aktif akan diganti dengan isi dari revisi ini ke draf editor. Section lainnya tetap tidak berubah.',
            'Only the currently active section will be replaced in the draft from this revision. Other sections remain untouched.',
          ),
          confirmLabel: tx('Pulihkan Section', 'Restore Section'),
          tone: 'warning' as const,
        }
      }
      return {
        title: tx(
          `Pulihkan & Terbitkan v${version.number} Sekarang?`,
          `Restore & Publish v${version.number} Live?`,
        ),
        description: tx(
          'Revisi ini akan langsung diterbitkan ke halaman publik live sekarang juga.',
          'This revision will be immediately published to the live public homepage.',
        ),
        confirmLabel: tx('Pulihkan & Terbitkan', 'Restore & Publish'),
        tone: 'primary' as const,
      }
    }
    if (pendingAction.kind === 'schedule_hero') {
      return {
        title: tx('Jadwalkan Tayang Otomatis?', 'Schedule Automatic Publish?'),
        description: tx(
          `${pendingAction.label} akan tayang otomatis pada ${formatTimestamp(pendingAction.publishAtIso)}.`,
          `${pendingAction.label} will go live automatically on ${formatTimestamp(pendingAction.publishAtIso)}.`,
        ),
        confirmLabel: tx('Jadwalkan', 'Schedule'),
        tone: 'primary' as const,
      }
    }
    return {
      title: tx('Batalkan Jadwal Tayang?', 'Cancel Scheduled Publish?'),
      description: tx(
        `Jadwal tayang pada ${formatTimestamp(pendingAction.schedule.publishAt)} akan dibatalkan.`,
        `The scheduled publish on ${formatTimestamp(pendingAction.schedule.publishAt)} will be canceled.`,
      ),
      confirmLabel: tx('Batalkan Jadwal', 'Cancel Schedule'),
      tone: 'danger' as const,
    }
  })()

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          side="right"
          className="flex w-full flex-col gap-4 overflow-y-auto sm:max-w-xl"
        >
          <SheetHeader className="text-left">
            <SheetTitle className="flex items-center gap-2">
              <History className="size-4.5 text-gold-600" strokeWidth={1.75} aria-hidden="true" />
              <span>{tx('Riwayat Revisi & Jadwal Tayang', 'Revision History & Schedule')}</span>
            </SheetTitle>
            <SheetDescription>
              {tx(
                'Tinjau snapshot versi terdahulu, pulihkan sebagian/penuh ke draf, atau jadwalkan highlight Hero.',
                'Preview past snapshots, restore full or single-section drafts, or schedule Hero highlights.',
              )}
            </SheetDescription>
          </SheetHeader>

          <div
            role="tablist"
            aria-label={tx('Tab riwayat dan jadwal', 'History and schedule tabs')}
            className="grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-900"
          >
            {(
              [
                { id: 'history', label: tx('Riwayat Revisi', 'Revision History') },
                { id: 'schedule', label: tx('Jadwal Tayang', 'Publish Schedule') },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    'relative rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500',
                    active
                      ? 'text-slate-900 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400',
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="landing-revision-drawer-tab"
                      transition={prefersReducedMotion ? { duration: 0 } : INTERACTIVE_SPRING}
                      className="absolute inset-0 rounded-lg bg-white shadow-xs dark:bg-slate-800"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              )
            })}
          </div>

          {feedback && (
            <div
              role={feedback.tone === 'error' ? 'alert' : 'status'}
              className={cn(
                'flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium',
                feedback.tone === 'error'
                  ? 'border-rose-200 bg-rose-50 text-rose-800'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-800',
              )}
            >
              {feedback.tone === 'error' ? (
                <AlertCircle className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <CheckCircle2 className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          {activeTab === 'history' ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-900/50">
                <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={includeDrafts}
                    onChange={(e) => setIncludeDrafts(e.target.checked)}
                    className="size-4 rounded border-slate-300 text-navy-700 focus:ring-gold-500"
                  />
                  <span>{tx('Tampilkan checkpoint draf', 'Show draft checkpoints')}</span>
                </label>
                <span className="tabular-nums text-[11px] font-medium text-slate-500">
                  {versions.length} {tx('versi', 'versions')}
                </span>
              </div>

              {loadingList ? (
                <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-500">
                  <Loader2 className="size-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                  <span>{tx('Memuat riwayat revisi...', 'Loading revision history...')}</span>
                </div>
              ) : versions.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-300 px-4 py-8 text-center text-xs text-slate-500">
                  {tx('Belum ada riwayat revisi tersedia.', 'No revision history available yet.')}
                </p>
              ) : (
                <ul className="space-y-3">
                  {versions.map((version) => {
                    const isPreviewingThis = previewingRevisionId === version.id
                    const isLoadingThis = loadingRevisionId === version.id
                    return (
                      <li
                        key={version.id}
                        className={cn(
                          'space-y-3 rounded-xl border bg-white p-3.5 shadow-2xs dark:bg-slate-900/60',
                          isPreviewingThis
                            ? 'border-amber-400 bg-amber-50/40 dark:border-amber-700'
                            : 'border-slate-200 dark:border-slate-800',
                        )}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="tabular-nums text-sm font-semibold text-slate-900 dark:text-slate-100">
                                {tx('Revisi', 'Revision')} v{version.number}
                              </span>
                              {version.current && (
                                <Badge
                                  variant="outline"
                                  className="border-emerald-300 bg-emerald-50 text-[10px] font-semibold text-emerald-800"
                                >
                                  {tx('Tayang Sekarang', 'Live Now')}
                                </Badge>
                              )}
                              {version.isActiveDraft && (
                                <Badge
                                  variant="outline"
                                  className="border-sky-300 bg-sky-50 text-[10px] font-semibold text-sky-800"
                                >
                                  {tx('Draf Aktif', 'Active Draft')}
                                </Badge>
                              )}
                            </div>
                            <p className="tabular-nums text-[11px] text-slate-500">
                              {version.publishedAt
                                ? formatTimestamp(version.publishedAt)
                                : formatTimestamp(version.createdAt)}
                            </p>
                          </div>

                          <Button
                            type="button"
                            variant={isPreviewingThis ? 'default' : 'outline'}
                            size="sm"
                            className="h-8 gap-1.5 text-xs"
                            disabled={isMutating || isLoadingThis}
                            onClick={() => void handlePreviewVersion(version)}
                          >
                            {isLoadingThis ? (
                              <Loader2 className="size-3.5 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                            ) : (
                              <Eye className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                            )}
                            <span>{tx('Pratinjau', 'Preview')}</span>
                          </Button>
                        </div>

                        <div className="flex flex-wrap gap-1.5 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-7 gap-1 px-2 text-[11px]"
                            disabled={isMutating}
                            onClick={() =>
                              setPendingAction({
                                kind: 'restore',
                                version,
                                mode: 'draft',
                              })
                            }
                          >
                            <RotateCcw className="size-3" strokeWidth={1.75} aria-hidden="true" />
                            <span>{tx('Muat ke Editor sebagai Draf', 'Load as Draft')}</span>
                          </Button>

                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-7 gap-1 px-2 text-[11px]"
                            disabled={isMutating}
                            onClick={() =>
                              setPendingAction({
                                kind: 'restore',
                                version,
                                mode: 'section_draft',
                              })
                            }
                          >
                            <RotateCcw className="size-3" strokeWidth={1.75} aria-hidden="true" />
                            <span>
                              {tx(
                                `Pulihkan Section Aktif (${activeSectionLabel})`,
                                `Restore Active Section (${activeSectionLabel})`,
                              )}
                            </span>
                          </Button>

                          {!version.current && (
                            <Button
                              type="button"
                              size="sm"
                              className="h-7 gap-1 bg-navy-700 px-2 text-[11px] text-white hover:bg-navy-800"
                              disabled={isMutating}
                              onClick={() =>
                                setPendingAction({
                                  kind: 'restore',
                                  version,
                                  mode: 'publish',
                                })
                              }
                            >
                              <Send className="size-3" strokeWidth={1.75} aria-hidden="true" />
                              <span>{tx('Pulihkan & Terbitkan Sekarang', 'Restore & Publish Now')}</span>
                            </Button>
                          )}

                          {version.publishedAt !== null && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-7 gap-1 px-2 text-[11px]"
                              disabled={isMutating || scheduleBusy}
                              aria-label={tx(
                                `Jadwalkan revisi v${version.number}`,
                                `Schedule revision v${version.number}`,
                              )}
                              onClick={() => handleScheduleVersionClick(version)}
                            >
                              <CalendarClock className="size-3" strokeWidth={1.75} aria-hidden="true" />
                              <span>{tx('Jadwalkan', 'Schedule')}</span>
                            </Button>
                          )}
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/50">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                  <CalendarClock className="size-4 text-gold-600" strokeWidth={1.75} aria-hidden="true" />
                  <span>{tx('Jadwalkan Tayang Highlight Hero', 'Schedule Hero Highlight Publish')}</span>
                </div>
                {scheduleTarget.kind === 'revision' && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/30 dark:text-amber-200">
                    <span>
                      {tx(
                        `Target terpilih: Versi #${scheduleTarget.version.number} (${formatTimestamp(scheduleTarget.version.publishedAt)})`,
                        `Selected target: Version #${scheduleTarget.version.number} (${formatTimestamp(scheduleTarget.version.publishedAt)})`,
                      )}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-6 px-2 text-[11px] text-amber-900 hover:bg-amber-100 dark:text-amber-200"
                      onClick={() => setScheduleTarget({ kind: 'editor' })}
                    >
                      {tx('Batal pilih versi', 'Clear version target')}
                    </Button>
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label htmlFor="schedule-publish-at" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {tx('Tayang pada (waktu perangkat ini)', 'Publish at (local device time)')}
                  </Label>
                  <Input
                    ref={scheduleInputRef}
                    id="schedule-publish-at"
                    type="datetime-local"
                    value={when}
                    onChange={(e) => setWhen(e.target.value)}
                    className="tabular-nums"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {scheduleTarget.kind === 'revision' && (
                    <Button
                      type="button"
                      size="sm"
                      className="bg-navy-700 text-white hover:bg-navy-800"
                      disabled={isMutating || scheduleBusy}
                      onClick={() =>
                        requestSchedule(
                          { revisionId: scheduleTarget.version.id },
                          tx(
                            `Versi #${scheduleTarget.version.number}`,
                            `Version #${scheduleTarget.version.number}`,
                          ),
                        )
                      }
                    >
                      <CalendarClock className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                      <span>
                        {tx(
                          `Jadwalkan Versi #${scheduleTarget.version.number}`,
                          `Schedule Version #${scheduleTarget.version.number}`,
                        )}
                      </span>
                    </Button>
                  )}
                  {heroSection && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isMutating || scheduleBusy}
                      onClick={() =>
                        requestSchedule(
                          { hero: heroSection },
                          tx('Highlight Hero yang ada di editor sekarang', 'Current Hero highlight in editor'),
                        )
                      }
                    >
                      <CalendarClock className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                      <span>{tx('Jadwalkan Highlight Editor', 'Schedule Editor Highlight')}</span>
                    </Button>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  {tx('Daftar Jadwal Tayang', 'Scheduled Publishes')}
                </h3>
                {schedules.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-300 px-4 py-6 text-center text-xs text-slate-500">
                    {tx('Belum ada jadwal tayang highlight.', 'No scheduled highlight publishes.')}
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {schedules.map((item) => (
                      <li
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3 text-xs dark:border-slate-800 dark:bg-slate-900/60"
                      >
                        <div className="space-y-0.5">
                          <p className="tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                            {formatTimestamp(item.publishAt)}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {scheduleStatusLabels[item.status]} · {item.createdBy}
                            {item.error ? ` · ${item.error}` : ''}
                          </p>
                        </div>
                        {item.status === 'pending' && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-7 gap-1 px-2 text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                            disabled={isMutating || scheduleBusy}
                            onClick={() =>
                              setPendingAction({
                                kind: 'cancel_schedule',
                                schedule: item,
                              })
                            }
                          >
                            <Trash2 className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                            <span>{tx('Batalkan', 'Cancel')}</span>
                          </Button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>

      {confirmDialogConfig && (
        <CmsConfirmDialog
          open={pendingAction !== null}
          onOpenChange={(nextOpen) => {
            if (!nextOpen) setPendingAction(null)
          }}
          title={confirmDialogConfig.title}
          description={confirmDialogConfig.description}
          confirmLabel={confirmDialogConfig.confirmLabel}
          cancelLabel={tx('Batal', 'Cancel')}
          tone={confirmDialogConfig.tone}
          loading={isMutating || scheduleBusy}
          onConfirm={executePendingAction}
        />
      )}
    </>
  )
}
