import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { Eye, EyeOff, Loader2, RotateCcw } from 'lucide-react'
import {
  createDefaultLandingContent,
  generateSafeCmsId,
  getDefaultLandingSection,
  getLandingContentValidationIssues,
  LANDING_REPEATER_BOUNDS,
  normalizeLandingContentMutation,
  TESTIMONIALS_HOMEPAGE_DEFAULT,
  TESTIMONIALS_HOMEPAGE_MAX,
  testimonialKey,
  type ClientStoriesSection,
  type CmsValidationIssue,
  type ImportedReview,
  type LandingContentMutation,
} from '@attentiveid/shared'
import {
  BilingualField,
  CmsConfirmDialog,
  CmsConflictDialog,
  CmsEditorShell,
  LivePreviewFrame,
  RepeaterList,
  buildValidationIssueLookup,
  scrollToFirstValidationIssue,
  useCmsHistory,
  useUnsavedChangesGuard,
  type CmsEditorStatusBanner,
  type CmsLocaleMode,
  type PreviewLocale,
  type PreviewViewport,
} from '@/components/cms'
import { ClientStories } from '@/components/landing/ClientStories'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuth } from '@/features/auth/auth-context'
import { LandingContentProvider } from '@/features/content/LandingContentProvider'
import { useTx } from '@/features/i18n/use-tx'
import { cn } from '@/lib/utils'
import { ReviewInbox } from './ReviewInbox'
import { CmsUrlField, asFieldError } from './landing-cms/SectionToolbar'
import {
  countVisibleClientStories,
  removeClientStoryItem,
  toggleClientStoryVisibility,
  updateClientStoryItemPreservingHidden,
  type ClientStoryItem,
} from './landing-cms/client-stories-helpers'

const DEMOGRAPHIC_PRESETS = [
  { id: 'Klien - Konseling Online, 28 th', en: 'Client - Online Counseling, 28 y.o.' },
  { id: 'Klien - Tatap Muka Jakarta, 24 th', en: 'Client - In-Person Jakarta, 24 y.o.' },
  { id: 'Klien - Tatap Muka BSD, 31 th', en: 'Client - In-Person BSD, 31 y.o.' },
  { id: 'Klien - Tatap Muka Malang, 26 th', en: 'Client - In-Person Malang, 26 y.o.' },
  { id: 'Klien - Terapi Pasangan, 33 th', en: 'Client - Couples Therapy, 33 y.o.' },
] as const

function extractApiErrorMessage(data: unknown, fallback: string): string {
  const record = (data && typeof data === 'object' ? data : {}) as { errors?: unknown; message?: unknown }
  if (Array.isArray(record.errors) && typeof record.errors[0] === 'string') return record.errors[0]
  if (typeof record.message === 'string' && record.message.trim().length > 0) return record.message
  return fallback
}

export function TestimonialsCmsPage() {
  const { getAuthHeaders } = useAuth()
  const { tx, isEn } = useTx()

  const [initialContent] = useState<LandingContentMutation>(() => createDefaultLandingContent())
  const history = useCmsHistory<LandingContentMutation>(initialContent)
  const unsavedGuard = useUnsavedChangesGuard({ isDirty: history.isDirty })

  const [localeMode, setLocaleMode] = useState<CmsLocaleMode>('id')
  const [previewViewport, setPreviewViewport] = useState<PreviewViewport>('desktop')
  const [previewLocale, setPreviewLocale] = useState<PreviewLocale>('id')

  const [isLoading, setIsLoading] = useState(true)
  const [isMutating, setIsMutating] = useState(false)
  const [isReloadingLatest, setIsReloadingLatest] = useState(false)
  const [hasActiveDraft, setHasActiveDraft] = useState(false)
  const [expectedRevisionId, setExpectedRevisionId] = useState<string | null>(null)
  const [currentRevisionNumber, setCurrentRevisionNumber] = useState<number | null>(null)
  const [conflictState, setConflictState] = useState<{
    open: boolean
    latestRevisionNumber?: number | null
    currentRevisionId?: string | null
  }>({ open: false })
  const [validationIssues, setValidationIssues] = useState<CmsValidationIssue[]>([])
  const [statusBanner, setStatusBanner] = useState<CmsEditorStatusBanner | null>(null)
  const [publishConfirmOpen, setPublishConfirmOpen] = useState(false)

  // Imported reviews put into the list. They leave the inbox only once the list is saved, so none is lost by leaving early.
  const [takenReviews, setTakenReviews] = useState<string[]>([])

  const editorRootRef = useRef<HTMLDivElement>(null)
  const baseUrl = import.meta.env.VITE_API_URL || (typeof window !== 'undefined' ? window.location.origin : '')

  const notify = useCallback((tone: 'success' | 'error' | 'info', message: string) => {
    setStatusBanner({ tone, message, onDismiss: () => setStatusBanner(null) })
  }, [])

  const applyLandingStateResponse = useCallback(
    (data: {
      status?: string
      content?: LandingContentMutation | null
      revision?: { id?: string; revisionNumber?: number; status?: string } | null
      activeDraftRevisionId?: string | null
      publishedRevisionId?: string | null
      currentRevisionId?: string | null
      hasActiveDraft?: boolean
    } | null) => {
      if (data?.status !== 'success' || !data.content) return false
      history.resetBaseline(normalizeLandingContentMutation(data.content))
      setHasActiveDraft(Boolean(data.hasActiveDraft || data.revision?.status === 'draft'))
      const nextRevisionId =
        data.currentRevisionId
        ?? data.activeDraftRevisionId
        ?? data.publishedRevisionId
        ?? data.revision?.id
        ?? null
      setExpectedRevisionId(nextRevisionId)
      const nextRevNum =
        typeof data.revision?.revisionNumber === 'number' && Number.isFinite(data.revision.revisionNumber)
          ? data.revision.revisionNumber
          : null
      setCurrentRevisionNumber(nextRevNum)
      setValidationIssues([])
      return true
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )

  useEffect(() => {
    let active = true
    setIsLoading(true)

    fetch(`${baseUrl}/api/admin/landing`, { headers: getAuthHeaders() })
      .then(async (res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active) return
        if (!applyLandingStateResponse(data)) {
          notify('error', tx('Gagal memuat data testimoni dari server.', 'Could not load the testimonials from the server.'))
        }
      })
      .catch(() => {
        if (active) {
          notify('error', tx('Gagal memuat data testimoni dari server.', 'Could not load the testimonials from the server.'))
        }
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baseUrl, getAuthHeaders])

  const handleReloadLatest = async () => {
    if (isReloadingLatest) return
    setIsReloadingLatest(true)
    try {
      const res = await fetch(`${baseUrl}/api/admin/landing`, {
        headers: getAuthHeaders(),
        cache: 'no-store',
      })
      const data = res.ok ? await res.json().catch(() => null) : null
      if (applyLandingStateResponse(data)) {
        setConflictState({ open: false })
        notify('info', tx('Versi terbaru berhasil dimuat ke editor.', 'Latest version loaded into editor.'))
      } else {
        notify('error', tx('Gagal memuat data testimoni dari server.', 'Could not load the testimonials from the server.'))
      }
    } catch {
      notify('error', tx('Terjadi kesalahan jaringan saat menghubungi server.', 'Network error while contacting server.'))
    } finally {
      setIsReloadingLatest(false)
    }
  }

  const draft = history.value
  const deferredDraft = useDeferredValue(draft)
  const issueLookup = useMemo(() => buildValidationIssueLookup(validationIssues), [validationIssues])

  const clientStoriesSection = useMemo(
    () =>
      draft.sections.find((section): section is ClientStoriesSection => section.key === 'clientStories') ??
      (getDefaultLandingSection('clientStories') as ClientStoriesSection),
    [draft.sections],
  )

  const baselineSection = useMemo(
    () => history.serverSnapshot.sections.find((section): section is ClientStoriesSection => section.key === 'clientStories'),
    [history.serverSnapshot.sections],
  )

  const isClientStoriesDirty = useMemo(
    () => JSON.stringify(clientStoriesSection) !== JSON.stringify(baselineSection),
    [clientStoriesSection, baselineSection],
  )

  const hiddenKeysSet = useMemo(
    () => new Set(clientStoriesSection.display?.hiddenKeys ?? []),
    [clientStoriesSection.display?.hiddenKeys],
  )
  const homepageCount = clientStoriesSection.display?.homepageCount ?? TESTIMONIALS_HOMEPAGE_DEFAULT
  const visibleItemsCount = useMemo(
    () => countVisibleClientStories(clientStoriesSection),
    [clientStoriesSection],
  )
  const activeHomepageDisplayCount = Math.min(visibleItemsCount, homepageCount)

  const updateClientStories = useCallback(
    (mode: 'field' | 'commit', updater: (prev: ClientStoriesSection) => ClientStoriesSection, coalesceKey?: string) => {
      const apply = (prev: LandingContentMutation): LandingContentMutation => ({
        ...prev,
        sections: prev.sections.map((section) =>
          section.key === 'clientStories' ? updater(section as ClientStoriesSection) : section,
        ) as LandingContentMutation['sections'],
      })
      if (mode === 'field') history.setField(apply, coalesceKey)
      else history.commit(apply)
    },
    [history],
  )

  const jumpToIssue = useCallback((issue: CmsValidationIssue) => {
    scrollToFirstValidationIssue(issue, {
      onEnsureLocaleVisible: (loc) => setLocaleMode((prev) => (prev === 'dual' || prev === loc ? prev : 'dual')),
      rootElement: editorRootRef.current,
    })
  }, [])

  const prepareAndValidate = useCallback((): LandingContentMutation | null => {
    const normalized = normalizeLandingContentMutation(structuredClone(history.value))
    const stories = normalized.sections.find((section): section is ClientStoriesSection => section.key === 'clientStories')
    const issues = getLandingContentValidationIssues(normalized)

    if (!stories || stories.items.length < LANDING_REPEATER_BOUNDS.clientStories.min) {
      issues.unshift({
        path: 'sections.clientStories.items',
        sectionKey: 'clientStories',
        fieldPath: 'items',
        message: tx(
          `Minimal dibutuhkan ${LANDING_REPEATER_BOUNDS.clientStories.min} testimoni aktif.`,
          `At least ${LANDING_REPEATER_BOUNDS.clientStories.min} testimonials are needed.`,
        ),
      })
    }

    if (issues.length > 0) {
      setValidationIssues(issues)
      jumpToIssue(issues[0]!)
      notify('error', tx(`Validasi gagal: ${issues[0]!.message}`, `Validation failed: ${issues[0]!.message}`))
      return null
    }

    setValidationIssues([])
    return normalized
  }, [history.value, jumpToIssue, notify, tx])

  const markReviewsShown = useCallback(async () => {
    if (takenReviews.length === 0) return
    const pendingIds = [...takenReviews]
    const apiBase = import.meta.env.VITE_API_URL || ''
    await Promise.all(
      pendingIds.map((id) =>
        fetch(`${apiBase}/api/admin/reviews/${id}`, {
          method: 'PUT',
          headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'shown' }),
        }).catch(() => undefined),
      ),
    )
    setTakenReviews((current) => current.filter((id) => !pendingIds.includes(id)))
  }, [getAuthHeaders, takenReviews])

  const runLandingMutation = async <T extends {
    status?: string
    code?: string
    issues?: CmsValidationIssue[]
    currentRevisionId?: string | null
    latestRevisionNumber?: number
  }>(
    path: string,
    method: 'PUT' | 'POST',
    body: LandingContentMutation,
    fallbackError: string,
  ): Promise<T | null> => {
    setStatusBanner(null)
    setIsMutating(true)
    try {
      const headers: Record<string, string> = {
        ...getAuthHeaders(),
        'Content-Type': 'application/json',
      }
      if (expectedRevisionId) {
        headers['X-Expected-Revision-Id'] = expectedRevisionId
      }
      const res = await fetch(`${baseUrl}/api/admin/landing${path}`, {
        method,
        headers,
        body: JSON.stringify(body),
      })
      const data = (await res.json().catch(() => ({}))) as T
      if (res.ok && (data.status === undefined || data.status === 'success')) {
        return data
      }
      if (res.status === 409 && (data.code === 'STALE_REVISION' || data.status === 'conflict')) {
        setPublishConfirmOpen(false)
        setConflictState({
          open: true,
          latestRevisionNumber: data.latestRevisionNumber ?? null,
          currentRevisionId: data.currentRevisionId ?? null,
        })
        notify(
          'error',
          extractApiErrorMessage(
            data,
            tx(
              'Editor Anda sudah tertinggal karena admin lain telah menyimpan perubahan baru.',
              'Your editor is out of date because another administrator saved newer changes.',
            ),
          ),
        )
        return null
      }
      if (Array.isArray(data.issues) && data.issues.length > 0) {
        setValidationIssues(data.issues)
        jumpToIssue(data.issues[0]!)
      }
      notify('error', extractApiErrorMessage(data, `${fallbackError} (${res.status}).`))
      return null
    } catch {
      notify('error', tx('Terjadi kesalahan jaringan saat menghubungi server.', 'Network error while contacting server.'))
      return null
    } finally {
      setIsMutating(false)
    }
  }

  const handleSaveDraft = async () => {
    if (isMutating || isLoading) return
    const payload = prepareAndValidate()
    if (!payload) return

    const data = await runLandingMutation<{
      status?: string
      currentRevisionId?: string | null
      revision?: { id?: string; revisionNumber?: number; content?: LandingContentMutation }
      issues?: CmsValidationIssue[]
    }>('/draft', 'PUT', payload, tx('Gagal menyimpan draft testimoni', 'Could not save the draft'))

    if (!data) return
    const nextRevisionId = data.currentRevisionId ?? data.revision?.id
    if (nextRevisionId !== undefined) setExpectedRevisionId(nextRevisionId)
    if (typeof data.revision?.revisionNumber === 'number' && Number.isFinite(data.revision.revisionNumber)) {
      setCurrentRevisionNumber(data.revision.revisionNumber)
    }
    await markReviewsShown()
    const saved = normalizeLandingContentMutation(data.revision?.content ?? payload)
    history.markSaved(saved)
    setHasActiveDraft(true)
    const count = saved.sections.find((s): s is ClientStoriesSection => s.key === 'clientStories')?.items.length ?? clientStoriesSection.items.length
    notify('success', tx(`Draft ${count} testimoni berhasil disimpan.`, `Draft with ${count} testimonials saved.`))
  }

  const handleRequestPublish = () => {
    if (isMutating || isLoading) return
    if (prepareAndValidate()) {
      setPublishConfirmOpen(true)
    }
  }

  const handleConfirmPublish = async () => {
    if (isMutating || isLoading) return
    const payload = prepareAndValidate()
    if (!payload) {
      setPublishConfirmOpen(false)
      return
    }

    const data = await runLandingMutation<{
      status?: string
      revisionId?: string
      revisionNumber?: number
      currentRevisionId?: string | null
      publishedRevisionId?: string | null
      content?: LandingContentMutation
      issues?: CmsValidationIssue[]
    }>('/publish', 'POST', payload, tx('Gagal menerbitkan testimoni', 'Could not publish testimonials'))

    setPublishConfirmOpen(false)
    if (!data) return
    const nextRevisionId = data.currentRevisionId ?? data.publishedRevisionId ?? data.revisionId
    if (nextRevisionId !== undefined) setExpectedRevisionId(nextRevisionId)
    if (typeof data.revisionNumber === 'number' && Number.isFinite(data.revisionNumber)) {
      setCurrentRevisionNumber(data.revisionNumber)
    }
    await markReviewsShown()
    const published = normalizeLandingContentMutation(data.content ?? payload)
    history.markSaved(published)
    setHasActiveDraft(false)
    const count = published.sections.find((s): s is ClientStoriesSection => s.key === 'clientStories')?.items.length ?? clientStoriesSection.items.length
    notify('success', tx(`${count} testimoni berhasil diterbitkan ke carousel homepage.`, `Published ${count} testimonials to the homepage carousel.`))
  }

  const handleRevertSection = () => {
    if (!baselineSection || isMutating || isLoading) return
    updateClientStories('commit', () => structuredClone(baselineSection))
    setValidationIssues([])
    notify('info', tx('Section testimoni dikembalikan ke versi tersimpan terakhir.', 'Client testimonials reverted to last saved state.'))
  }

  const handleToggleItemVisibility = (item: ClientStoryItem) => {
    const key = testimonialKey(item)
    const currentlyHidden = hiddenKeysSet.has(key)
    if (!currentlyHidden && visibleItemsCount <= LANDING_REPEATER_BOUNDS.clientStories.min) {
      notify('error', tx('Minimal 3 testimoni harus tampil.', 'At least 3 testimonials must be shown.'))
      return
    }

    updateClientStories('commit', (prev) => toggleClientStoryVisibility(prev, key))
  }

  const handleImportReview = (review: ImportedReview) => {
    if (clientStoriesSection.items.length >= LANDING_REPEATER_BOUNDS.clientStories.max) {
      notify(
        'error',
        tx(
          `Maksimal ${LANDING_REPEATER_BOUNDS.clientStories.max} testimoni diperbolehkan sebagai batas aman.`,
          `At most ${LANDING_REPEATER_BOUNDS.clientStories.max} testimonials are allowed.`,
        ),
      )
      return
    }

    updateClientStories('commit', (prev) => ({
      ...prev,
      items: [
        {
          id: generateSafeCmsId('story'),
          position: 0,
          title: { id: review.name, en: review.name },
          description: { id: review.quoteId, en: review.quoteEn || review.quoteId },
        },
        ...prev.items,
      ].map((item, position) => ({ ...item, position })),
    }))
    setTakenReviews((current) => (current.includes(review.id) ? current : [...current, review.id]))
    notify('success', tx('Ditambahkan ke urutan teratas. Simpan draft, lalu terbitkan.', 'Added at the top. Save the draft, then publish.'))
  }

  const publishSummaryItems = useMemo(() => {
    const summary: string[] = []
    if (currentRevisionNumber !== null) {
      summary.push(tx(`Revisi target: Revisi #${currentRevisionNumber}`, `Target revision: Revision #${currentRevisionNumber}`))
    }
    summary.push(
      tx(
        `Total testimoni tersimpan: ${clientStoriesSection.items.length}`,
        `Total testimonials: ${clientStoriesSection.items.length}`,
      ),
      tx(
        `Tayang di beranda: ${activeHomepageDisplayCount} dari ${visibleItemsCount} testimoni aktif`,
        `Shown on homepage: ${activeHomepageDisplayCount} of ${visibleItemsCount} visible testimonials`,
      ),
    )
    if (isClientStoriesDirty) {
      summary.push(tx('Section Testimoni Klien memiliki perubahan baru', 'Client Testimonials section has new changes'))
    } else if (hasActiveDraft) {
      summary.push(tx('Draf tersimpan siap diterbitkan ke publik', 'Saved draft ready to publish'))
    }
    return summary
  }, [activeHomepageDisplayCount, clientStoriesSection.items.length, currentRevisionNumber, hasActiveDraft, isClientStoriesDirty, tx, visibleItemsCount])

  const previewTargetLabel = history.isDirty
    ? tx('Pratinjau Draf (Belum Disimpan)', 'Unsaved Draft Preview')
    : hasActiveDraft
      ? tx('Pratinjau Draf Tersimpan', 'Saved Draft Preview')
      : tx('Pratinjau Versi Tayang', 'Published Version Preview')

  return (
    <div ref={editorRootRef}>
      <CmsEditorShell
        backTo="/dashboard"
        backLabel={tx('Dashboard', 'Dashboard')}
        title={tx('Manajemen Testimoni Klien', 'Client Testimonials')}
        subtitle={tx(
          'Kelola kutipan ulasan pengalaman klien untuk carousel homepage dengan verifikasi kode etik HIMPSI.',
          'Manage client quotes for the homepage carousel in compliance with the HIMPSI code of ethics.',
        )}
        isDirty={history.isDirty}
        hasActiveDraft={hasActiveDraft}
        canUndo={history.canUndo}
        canRedo={history.canRedo}
        undoCount={history.undoCount}
        redoCount={history.redoCount}
        onUndo={history.undo}
        onRedo={history.redo}
        localeMode={localeMode}
        onLocaleModeChange={setLocaleMode}
        onSaveDraft={() => void handleSaveDraft()}
        onPublish={handleRequestPublish}
        isMutating={isMutating}
        isLoading={isLoading}
        saveDraftLabel={tx('Simpan Draft', 'Save draft')}
        publishLabel={tx('Terbitkan ke Homepage', 'Publish to homepage')}
        previewTitle={previewTargetLabel}
        validationIssues={validationIssues}
        onJumpToIssue={jumpToIssue}
        statusBanner={statusBanner}
        preview={
          <LivePreviewFrame
            mode="section"
            allowModeToggle={false}
            viewport={previewViewport}
            onViewportChange={setPreviewViewport}
            previewLocale={previewLocale}
            onPreviewLocaleChange={setPreviewLocale}
            activeSectionKey="clientStories"
            previewTargetLabel={previewTargetLabel}
          >
            <LandingContentProvider content={deferredDraft} localeOverride={previewLocale}>
              <div data-preview-section="clientStories">
                <ClientStories />
              </div>
            </LandingContentProvider>
          </LivePreviewFrame>
        }
      >
        <div className="@container/toolbar w-full rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/70 sm:p-5">
          <div className="flex flex-col gap-3 @[38rem]/toolbar:flex-row @[38rem]/toolbar:flex-wrap @[38rem]/toolbar:items-center @[38rem]/toolbar:justify-between">
            <div className="min-w-0 w-full space-y-1 break-words @[38rem]/toolbar:w-auto @[38rem]/toolbar:flex-[1_1_18rem]">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                  {tx('Ringkasan & Kontrol Section', 'Section Overview & Controls')}
                </h2>
                <Badge variant="outline" className="tabular-nums border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                  {clientStoriesSection.items.length} {tx('total', 'total')}
                </Badge>
                <Badge variant="outline" className="tabular-nums border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                  {activeHomepageDisplayCount} {tx('tayang di beranda', 'on homepage')}
                </Badge>
                {isClientStoriesDirty && (
                  <Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                    {tx('Diubah', 'Modified')}
                  </Badge>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {tx(
                  'Minimal 3 testimoni aktif. Gunakan Ctrl/Cmd+Z untuk Undo atau kembalikan ke versi tersimpan.',
                  'Minimum 3 active testimonials. Use Ctrl/Cmd+Z to Undo or revert to the last saved state.',
                )}
              </p>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 shrink-0 gap-1.5"
              disabled={isMutating || isLoading || !isClientStoriesDirty}
              onClick={handleRevertSection}
            >
              <RotateCcw className="size-4" strokeWidth={1.75} aria-hidden="true" />
              <span>{tx('Kembalikan Section Ini', 'Revert Changes')}</span>
            </Button>
          </div>
        </div>

        {isLoading ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white p-12 text-slate-500 dark:border-slate-800 dark:bg-slate-900/60">
            <Loader2 className="size-6 animate-spin text-navy-700 dark:text-gold-400" aria-hidden="true" />
            <p className="text-sm">{tx('Memuat data testimoni...', 'Loading testimonials...')}</p>
          </div>
        ) : (
          <>
            <ReviewInbox onShow={handleImportReview} taken={takenReviews} />

            <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/60 sm:p-5">
              <div className="space-y-0.5">
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {tx('Teks Header & Pengaturan Tampilan', 'Section Copy & Display Settings')}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {tx(
                    'Atur judul section, label rating Google, serta jumlah kartu yang tampil di beranda.',
                    'Configure section headings, Google rating label, and how many cards appear on the homepage.',
                  )}
                </p>
              </div>

              <BilingualField
                label={tx('Eyebrow (Label Atas)', 'Eyebrow Label')}
                fieldId="clientStories.eyebrow"
                value={clientStoriesSection.eyebrow ?? { id: '', en: '' }}
                optional
                localeMode={localeMode}
                error={issueLookup.getFieldError('clientStories', 'eyebrow')}
                onChange={(next) =>
                  updateClientStories('field', (prev) => ({ ...prev, eyebrow: next }), 'clientStories.eyebrow')
                }
              />

              <BilingualField
                label={tx('Judul Section', 'Section Headline')}
                fieldId="clientStories.headline"
                value={clientStoriesSection.headline}
                localeMode={localeMode}
                error={issueLookup.getFieldError('clientStories', 'headline')}
                onChange={(next) =>
                  updateClientStories('field', (prev) => ({ ...prev, headline: next }), 'clientStories.headline')
                }
              />

              <BilingualField
                label={tx('Deskripsi Section', 'Section Description')}
                fieldId="clientStories.description"
                value={clientStoriesSection.description}
                multiline
                localeMode={localeMode}
                error={issueLookup.getFieldError('clientStories', 'description')}
                onChange={(next) =>
                  updateClientStories('field', (prev) => ({ ...prev, description: next }), 'clientStories.description')
                }
              />

              <BilingualField
                label={tx('Ajakan Ulasan Klien', 'Review Prompt')}
                fieldId="clientStories.reviewPrompt"
                value={clientStoriesSection.reviewPrompt ?? { id: '', en: '' }}
                optional
                multiline
                localeMode={localeMode}
                error={issueLookup.getFieldError('clientStories', 'reviewPrompt')}
                onChange={(next) =>
                  updateClientStories('field', (prev) => ({ ...prev, reviewPrompt: next }), 'clientStories.reviewPrompt')
                }
              />

              <div className="grid gap-4 @[34rem]/editor:grid-cols-2">
                <BilingualField
                  label={tx('Label Rating Google', 'Google Rating Label')}
                  fieldId="clientStories.googleRatingLabel"
                  value={clientStoriesSection.googleRatingLabel ?? { id: '', en: '' }}
                  optional
                  localeMode={localeMode}
                  error={issueLookup.getFieldError('clientStories', 'googleRatingLabel')}
                  onChange={(next) =>
                    updateClientStories('field', (prev) => ({ ...prev, googleRatingLabel: next }), 'clientStories.googleRatingLabel')
                  }
                />

                <BilingualField
                  label={tx('Label Tombol Google Reviews', 'Google Action Label')}
                  fieldId="clientStories.googleActionLabel"
                  value={clientStoriesSection.googleActionLabel ?? { id: '', en: '' }}
                  optional
                  localeMode={localeMode}
                  error={issueLookup.getFieldError('clientStories', 'googleActionLabel')}
                  onChange={(next) =>
                    updateClientStories('field', (prev) => ({ ...prev, googleActionLabel: next }), 'clientStories.googleActionLabel')
                  }
                />
              </div>

              <CmsUrlField
                label={tx('URL Google Reviews', 'Google Reviews URL')}
                fieldId="clientStories.googleActionUrl"
                value={clientStoriesSection.googleActionUrl ?? ''}
                optional
                error={asFieldError(issueLookup.getFieldError('clientStories', 'googleActionUrl'))}
                onChange={(nextUrl) =>
                  updateClientStories('field', (prev) => ({ ...prev, googleActionUrl: nextUrl }), 'clientStories.googleActionUrl')
                }
              />

              <div className="flex flex-col gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 @[28rem]/editor:flex-row @[28rem]/editor:items-center @[28rem]/editor:justify-between dark:border-slate-800 dark:bg-slate-900/40">
                <div className="min-w-0 break-words">
                  <Label
                    htmlFor="testimonials-homepage-count"
                    className="text-sm font-medium text-slate-900 dark:text-slate-100"
                  >
                    {tx('Jumlah Testimoni Tampil di Beranda', 'Number shown on the homepage')}
                  </Label>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {tx(
                      `Yang tampil: urutan teratas yang aktif, minimal 3 dan maksimal ${TESTIMONIALS_HOMEPAGE_MAX}. Sisanya tetap tersimpan.`,
                      `Shown: the topmost visible ones, between 3 and ${TESTIMONIALS_HOMEPAGE_MAX}. The rest stay saved.`,
                    )}
                  </p>
                </div>
                <Input
                  id="testimonials-homepage-count"
                  data-cms-field="clientStories.display.homepageCount"
                  type="number"
                  min={3}
                  max={TESTIMONIALS_HOMEPAGE_MAX}
                  value={homepageCount}
                  onChange={(event) => {
                    const parsed = Number(event.target.value)
                    if (Number.isNaN(parsed)) return
                    const clamped = Math.min(Math.max(Math.round(parsed), 3), TESTIMONIALS_HOMEPAGE_MAX)
                    updateClientStories('commit', (prev) => ({
                      ...prev,
                      display: {
                        homepageCount: clamped,
                        hiddenKeys: prev.display?.hiddenKeys ?? [],
                      },
                    }))
                  }}
                  className="w-24 tabular-nums"
                />
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/60 sm:p-5">
              <RepeaterList
                title={tx('Semua Testimoni', 'All testimonials')}
                description={tx(
                  'Urutan kartu di bawah menentukan urutan tayang pada carousel homepage.',
                  'The order below is the order on the homepage carousel.',
                )}
                items={clientStoriesSection.items}
                minItems={LANDING_REPEATER_BOUNDS.clientStories.min}
                maxItems={LANDING_REPEATER_BOUNDS.clientStories.max}
                fieldIdPrefix="clientStories.items"
                addLabel={tx('Tambah Testimoni', 'Add testimonial')}
                getItemSummary={(item) => item.title[isEn ? 'en' : 'id'] || item.title.id || item.id}
                onAdd={() => {
                  if (clientStoriesSection.items.length >= LANDING_REPEATER_BOUNDS.clientStories.max) {
                    notify(
                      'error',
                      tx(
                        `Maksimal ${LANDING_REPEATER_BOUNDS.clientStories.max} testimoni diperbolehkan.`,
                        `At most ${LANDING_REPEATER_BOUNDS.clientStories.max} testimonials are allowed.`,
                      ),
                    )
                    return
                  }
                  updateClientStories('commit', (prev) => ({
                    ...prev,
                    items: [
                      ...prev.items,
                      {
                        id: generateSafeCmsId('story'),
                        position: prev.items.length,
                        title: {
                          id: DEMOGRAPHIC_PRESETS[0].id,
                          en: DEMOGRAPHIC_PRESETS[0].en,
                        },
                        description: { id: '', en: '' },
                      },
                    ],
                  }))
                }}
                onReorder={(nextItems) =>
                  updateClientStories('commit', (prev) => ({ ...prev, items: nextItems }))
                }
                onRemove={(_removedItem, idx) => {
                  if (clientStoriesSection.items.length <= LANDING_REPEATER_BOUNDS.clientStories.min) {
                    notify(
                      'error',
                      tx(
                        'Minimal harus ada 3 testimoni aktif untuk carousel homepage.',
                        'The homepage carousel needs at least 3 testimonials.',
                      ),
                    )
                    return
                  }
                  updateClientStories('commit', (prev) => removeClientStoryItem(prev, idx))
                }}
                renderItem={(item, idx) => {
                  const key = testimonialKey(item)
                  const isHidden = hiddenKeysSet.has(key)

                  return (
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={!isHidden}
                          aria-label={tx(
                            `Tampilkan testimoni ${item.title.id}`,
                            `Show testimonial ${item.title.id}`,
                          )}
                          onClick={() => handleToggleItemVisibility(item)}
                          className={cn(
                            'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500',
                            !isHidden
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
                          )}
                        >
                          {!isHidden ? (
                            <Eye className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                          ) : (
                            <EyeOff className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                          )}
                          <span>
                            {!isHidden
                              ? tx('Tampil di Beranda', 'Visible on Homepage')
                              : tx('Disembunyikan', 'Hidden')}
                          </span>
                        </button>

                        <span className="font-mono text-[11px] text-slate-400">
                          key: {key}
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                          {tx('Pilihan Cepat Demografi / Format Klien:', 'Quick client labels:')}
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {DEMOGRAPHIC_PRESETS.map((preset) => (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() =>
                                updateClientStories('commit', (prev) =>
                                  updateClientStoryItemPreservingHidden(prev, idx, (entry) => ({
                                    ...entry,
                                    title: { id: preset.id, en: preset.en },
                                  })),
                                )
                              }
                              className="cursor-pointer rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 transition-colors hover:border-gold-500 hover:bg-gold-50 hover:text-navy-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                            >
                              {isEn ? preset.en : preset.id}
                            </button>
                          ))}
                        </div>
                      </div>

                      <BilingualField
                        label={tx('Label Klien / Format Sesi', 'Client Label / Session Format')}
                        fieldId={`clientStories.items.${idx}.title`}
                        value={item.title}
                        localeMode={localeMode}
                        error={issueLookup.getFieldError('clientStories', `items.${idx}.title`)}
                        onChange={(next) =>
                          updateClientStories(
                            'field',
                            (prev) =>
                              updateClientStoryItemPreservingHidden(prev, idx, (entry) => ({
                                ...entry,
                                title: next,
                              })),
                            `clientStories.items.${idx}.title`,
                          )
                        }
                      />

                      <BilingualField
                        label={tx('Isi Ulasan Testimoni', 'Testimonial Quote')}
                        fieldId={`clientStories.items.${idx}.description`}
                        value={item.description}
                        multiline
                        rows={3}
                        localeMode={localeMode}
                        error={issueLookup.getFieldError('clientStories', `items.${idx}.description`)}
                        onChange={(next) =>
                          updateClientStories(
                            'field',
                            (prev) =>
                              updateClientStoryItemPreservingHidden(prev, idx, (entry) => ({
                                ...entry,
                                description: next,
                              })),
                            `clientStories.items.${idx}.description`,
                          )
                        }
                      />
                    </div>
                  )
                }}
              />
            </div>
          </>
        )}
      </CmsEditorShell>

      <CmsConfirmDialog
        open={publishConfirmOpen}
        onOpenChange={setPublishConfirmOpen}
        title={tx('Terbitkan Testimoni ke Homepage?', 'Publish Testimonials to Homepage?')}
        description={tx(
          'Perubahan testimoni berikut akan langsung tayang di carousel homepage dan menggantikan versi publik saat ini.',
          'These testimonial changes will go live on the homepage carousel immediately and replace the current public version.',
        )}
        summaryItems={publishSummaryItems}
        confirmLabel={tx('Ya, Terbitkan Sekarang', 'Yes, Publish Now')}
        cancelLabel={tx('Batal', 'Cancel')}
        tone="primary"
        loading={isMutating}
        onConfirm={handleConfirmPublish}
      />

      <CmsConfirmDialog
        open={unsavedGuard.isPromptOpen}
        onOpenChange={(open) => {
          if (!open) unsavedGuard.cancelNavigation()
        }}
        title={tx('Keluar tanpa menyimpan perubahan?', 'Leave without saving changes?')}
        description={tx(
          'Anda memiliki perubahan testimoni yang belum disimpan. Jika meninggalkan halaman ini sekarang, perubahan tersebut akan hilang.',
          'You have unsaved testimonial changes. Leaving this page now will discard them.',
        )}
        confirmLabel={tx('Tinggalkan Halaman', 'Leave Page')}
        cancelLabel={tx('Tetap di Editor', 'Stay in Editor')}
        tone="warning"
        onConfirm={unsavedGuard.confirmNavigation}
      />

      <CmsConflictDialog
        open={conflictState.open}
        onOpenChange={(open) => setConflictState((prev) => ({ ...prev, open }))}
        latestRevisionNumber={conflictState.latestRevisionNumber}
        localDraft={draft}
        reloading={isReloadingLatest}
        onReloadLatest={handleReloadLatest}
      />
    </div>
  )
}
