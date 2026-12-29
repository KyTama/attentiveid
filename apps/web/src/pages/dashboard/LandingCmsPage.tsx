import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type ComponentType } from 'react'
import { ExternalLink, Loader2 } from 'lucide-react'
import {
  createDefaultLandingContent,
  getLandingContentValidationIssues,
  normalizeLandingContentMutation,
  resolveLandingSectionOrder,
  type CmsValidationIssue,
  type HeroEditorSubTab,
  type LandingContentMutation,
  type LandingMedia,
  type LandingSection,
  type LandingSectionKey,
} from '@attentiveid/shared'
import {
  CmsConfirmDialog,
  CmsConflictDialog,
  CmsEditorShell,
  LivePreviewFrame,
  buildValidationIssueLookup,
  scrollToFirstValidationIssue,
  uploadLandingCmsMedia,
  useCmsHistory,
  useUnsavedChangesGuard,
  type CmsEditorStatusBanner,
  type CmsLocaleMode,
  type PreviewLocale,
  type PreviewMode,
  type PreviewViewport,
} from '@/components/cms'
import { Homepage } from '@/components/landing/Homepage'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/auth-context'
import { LandingContentProvider } from '@/features/content/LandingContentProvider'
import { useTx } from '@/features/i18n/use-tx'
import {
  LandingRevisionDrawer,
  type PreviewRevisionPayload,
  type RestoreRevisionMode,
} from './landing-cms/LandingRevisionDrawer'
import { LandingSectionNav } from './landing-cms/LandingSectionNav'
import { SectionToolbar } from './landing-cms/SectionToolbar'
import {
  getLandingSectionDefinition,
  type LandingSectionEditorProps,
} from './landing-cms/section-registry'

function extractApiErrorMessage(data: unknown, fallback: string): string {
  const record = (data && typeof data === 'object' ? data : {}) as { errors?: unknown; message?: unknown }
  if (Array.isArray(record.errors) && typeof record.errors[0] === 'string') return record.errors[0]
  if (typeof record.message === 'string' && record.message.trim().length > 0) return record.message
  return fallback
}

export function LandingCmsPage() {
  const { getAuthHeaders } = useAuth()
  const { tx, isEn } = useTx()

  const [initialContent] = useState<LandingContentMutation>(() => createDefaultLandingContent())
  const history = useCmsHistory<LandingContentMutation>(initialContent)
  const unsavedGuard = useUnsavedChangesGuard({ isDirty: history.isDirty })

  const [activeSectionKey, setActiveSectionKey] = useState<LandingSectionKey>('hero')
  const [activeHeroSubTab, setActiveHeroSubTab] = useState<HeroEditorSubTab>('copy')
  const [activeHeroSlideIndex, setActiveHeroSlideIndex] = useState(0)
  const [localeMode, setLocaleMode] = useState<CmsLocaleMode>('id')
  const [previewMode, setPreviewMode] = useState<PreviewMode>('section')
  const [previewViewport, setPreviewViewport] = useState<PreviewViewport>('desktop')
  const [previewLocale, setPreviewLocale] = useState<PreviewLocale>('id')

  const [hasActiveDraft, setHasActiveDraft] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [expectedRevisionId, setExpectedRevisionId] = useState<string | null>(null)
  const [currentRevisionNumber, setCurrentRevisionNumber] = useState<number | null>(null)
  const [isMutating, setIsMutating] = useState(false)
  const [isReloadingLatest, setIsReloadingLatest] = useState(false)
  const [conflictState, setConflictState] = useState<{
    open: boolean
    latestRevisionNumber?: number | null
    currentRevisionId?: string | null
  }>({ open: false })
  const [validationIssues, setValidationIssues] = useState<CmsValidationIssue[]>([])
  const [statusBanner, setStatusBanner] = useState<CmsEditorStatusBanner | null>(null)
  const [publishConfirmOpen, setPublishConfirmOpen] = useState(false)
  const [historyDrawerOpen, setHistoryDrawerOpen] = useState(false)
  const [previewRevision, setPreviewRevision] = useState<PreviewRevisionPayload | null>(null)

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
      setPreviewRevision(null)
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
        applyLandingStateResponse(data)
      })
      .catch(() => {})
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => { active = false }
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
        notify('error', tx('Gagal memuat versi terbaru dari server.', 'Failed to reload latest version from server.'))
      }
    } catch {
      notify('error', tx('Gagal terhubung ke server.', 'Unable to connect to server.'))
    } finally {
      setIsReloadingLatest(false)
    }
  }

  const draft = history.value
  const issueLookup = useMemo(() => buildValidationIssueLookup(validationIssues), [validationIssues])

  const jumpToIssue = useCallback((issue: CmsValidationIssue) => {
    scrollToFirstValidationIssue(issue, {
      onSelectSection: setActiveSectionKey,
      onSelectHeroSubTab: setActiveHeroSubTab,
      onSelectSlideIndex: setActiveHeroSlideIndex,
      onEnsureLocaleVisible: (loc) => setLocaleMode((prev) => (prev === 'dual' || prev === loc ? prev : 'dual')),
      rootElement: editorRootRef.current,
    })
  }, [])

  const prepareAndValidate = useCallback((): LandingContentMutation | null => {
    const normalized = normalizeLandingContentMutation(structuredClone(history.value))
    const issues = getLandingContentValidationIssues(normalized)
    if (issues.length > 0) {
      setValidationIssues(issues)
      jumpToIssue(issues[0]!)
      notify('error', tx(`Validasi gagal: ${issues[0]!.message}`, `Validation failed: ${issues[0]!.message}`))
      return null
    }
    setValidationIssues([])
    return normalized
  }, [history.value, jumpToIssue, notify, tx])

  const runLandingMutation = async <T extends {
    status?: string
    code?: string
    issues?: CmsValidationIssue[]
    currentRevisionId?: string | null
    latestRevisionNumber?: number
  }>(
    path: string,
    method: 'PUT' | 'POST',
    body: unknown,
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
      if (res.ok && (data.status === undefined || data.status === 'success')) return data
      if (res.status === 409 && (data.code === 'STALE_REVISION' || data.status === 'conflict')) {
        setPublishConfirmOpen(false)
        setHistoryDrawerOpen(false)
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
      notify('error', tx('Gagal terhubung ke server.', 'Unable to connect to server.'))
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
    }>(
      '/draft', 'PUT', payload, tx('Gagal menyimpan draft', 'Failed to save draft'),
    )
    if (!data) return
    const nextRevisionId = data.currentRevisionId ?? data.revision?.id
    if (nextRevisionId !== undefined) setExpectedRevisionId(nextRevisionId)
    if (typeof data.revision?.revisionNumber === 'number' && Number.isFinite(data.revision.revisionNumber)) {
      setCurrentRevisionNumber(data.revision.revisionNumber)
    }
    history.markSaved(normalizeLandingContentMutation(data.revision?.content ?? payload))
    setHasActiveDraft(true)
    notify('success', tx('Draft landing page berhasil disimpan!', 'Landing page draft saved successfully!'))
  }

  const handleRequestPublish = () => {
    if (!isMutating && !isLoading && prepareAndValidate()) setPublishConfirmOpen(true)
  }

  const handleConfirmPublish = async () => {
    if (isMutating || isLoading) return
    const payload = prepareAndValidate()
    if (!payload) return setPublishConfirmOpen(false)
    const data = await runLandingMutation<{
      status?: string
      revisionId?: string
      revisionNumber?: number
      currentRevisionId?: string | null
      publishedRevisionId?: string | null
      content?: LandingContentMutation
      issues?: CmsValidationIssue[]
    }>(
      '/publish', 'POST', payload, tx('Gagal menerbitkan konten', 'Failed to publish'),
    )
    setPublishConfirmOpen(false)
    if (!data) return
    const nextRevisionId = data.currentRevisionId ?? data.publishedRevisionId ?? data.revisionId
    if (nextRevisionId !== undefined) setExpectedRevisionId(nextRevisionId)
    if (typeof data.revisionNumber === 'number' && Number.isFinite(data.revisionNumber)) {
      setCurrentRevisionNumber(data.revisionNumber)
    }
    history.markSaved(normalizeLandingContentMutation(data.content ?? payload))
    setHasActiveDraft(false)
    notify('success', tx('Content landing page LIVE berhasil diperbarui!', 'Live landing page content updated!'))
  }

  const handleExternalPreview = async () => {
    if (isMutating || isLoading) return
    const payload = prepareAndValidate()
    if (!payload) return
    const previewWindow = typeof window !== 'undefined' && typeof window.open === 'function' ? window.open('', '_blank') : null
    if (previewWindow) {
      try { previewWindow.opener = null } catch { /* ignore */ }
    }
    const data = await runLandingMutation<{
      status?: string
      capability?: string
      revisionId?: string
      revisionNumber?: number
      currentRevisionId?: string | null
      issues?: CmsValidationIssue[]
    }>(
      '/preview', 'POST', payload, tx('Gagal membuka pratinjau draft', 'Failed to open draft preview'),
    )
    if (data && typeof data.capability === 'string') {
      const nextRevisionId = data.currentRevisionId ?? data.revisionId
      if (nextRevisionId) {
        setExpectedRevisionId(nextRevisionId)
      }
      if (typeof data.revisionNumber === 'number' && Number.isFinite(data.revisionNumber)) {
        setCurrentRevisionNumber(data.revisionNumber)
      }
      setHasActiveDraft(true)
      history.markSaved(payload)
      const previewUrl = `/preview/landing#capability=${encodeURIComponent(data.capability)}`
      if (previewWindow) previewWindow.location.href = previewUrl
      else if (typeof window !== 'undefined') window.location.assign(previewUrl)
    } else {
      previewWindow?.close()
    }
  }

  const handleRestoreRevision = async (revisionId: string, mode: RestoreRevisionMode, sectionKey?: LandingSectionKey) => {
    if (isMutating) return
    const json = await runLandingMutation<{
      status?: string
      currentRevisionId?: string | null
      publishedRevisionId?: string | null
      revisionNumber?: number
      hasActiveDraft?: boolean
      issues?: CmsValidationIssue[]
      data?: {
        id?: string
        currentRevisionId?: string | null
        publishedRevisionId?: string | null
        revisionNumber?: number
        hasActiveDraft?: boolean
        content?: LandingContentMutation
        revision?: { id?: string; revisionNumber?: number; content?: LandingContentMutation }
      }
    }>(
      `/history/${revisionId}/restore`,
      'POST',
      {
        mode,
        ...(sectionKey ? { sectionKey } : {}),
        ...(expectedRevisionId ? { expectedRevisionId } : {}),
      },
      tx('Gagal memulihkan revisi', 'Failed to restore revision'),
    )
    if (!json) return
    const nextRevisionId =
      json.currentRevisionId
      ?? json.publishedRevisionId
      ?? json.data?.currentRevisionId
      ?? json.data?.publishedRevisionId
      ?? json.data?.revision?.id
      ?? json.data?.id
    if (nextRevisionId !== undefined) setExpectedRevisionId(nextRevisionId)
    const nextRevNum =
      json.revisionNumber ?? json.data?.revisionNumber ?? json.data?.revision?.revisionNumber
    if (typeof nextRevNum === 'number' && Number.isFinite(nextRevNum)) {
      setCurrentRevisionNumber(nextRevNum)
    }
    const restoredContent = json.data?.content ?? json.data?.revision?.content
    if (restoredContent) history.resetBaseline(normalizeLandingContentMutation(restoredContent))
    setValidationIssues([])
    setPreviewRevision(null)
    setHasActiveDraft(typeof json.hasActiveDraft === 'boolean' ? json.hasActiveDraft : mode !== 'publish')
    setHistoryDrawerOpen(false)
    notify(
      'success',
      mode === 'publish'
        ? tx('Revisi berhasil dipulihkan dan diterbitkan ke publik!', 'Revision restored and published live!')
        : tx('Revisi berhasil dimuat ke editor tanpa reload halaman.', 'Revision loaded into editor in-place.'),
    )
  }

  const activeSection = draft.sections.find((s) => s.key === activeSectionKey) ?? draft.sections[0]!
  const baselineSection = history.serverSnapshot.sections.find((s) => s.key === activeSectionKey)
  const isActiveSectionDirty = JSON.stringify(activeSection) !== JSON.stringify(baselineSection)

  const updateSection = <S extends LandingSection>(
    key: S['key'],
    mode: 'field' | 'commit',
    updater: (prev: S) => S,
    coalesceKey?: string,
  ) => {
    const apply = (prev: LandingContentMutation): LandingContentMutation => ({
      ...prev,
      sections: prev.sections.map((s) => (s.key === key ? updater(s as S) : s)) as LandingContentMutation['sections'],
    })
    if (mode === 'field') history.setField(apply, coalesceKey)
    else history.commit(apply)
  }

  const handleMoveSection = (key: LandingSectionKey, direction: 'up' | 'down') => {
    history.commit((prev) => {
      const order = resolveLandingSectionOrder(prev)
      const idx = order.indexOf(key)
      const target = direction === 'up' ? idx - 1 : idx + 1
      if (idx < 0 || target < 0 || target >= order.length) return prev
      const next = [...order]
      const [moved] = next.splice(idx, 1)
      next.splice(target, 0, moved!)
      return { ...prev, sectionOrder: next }
    })
  }

  const uploadForSection = (sectionKey: LandingSectionKey) =>
    (file: File, opts?: { itemPosition?: number; slug?: string; altId?: string; altEn?: string; allowVideo?: boolean }): Promise<LandingMedia> =>
      uploadLandingCmsMedia(file, { sectionKey, ...opts, headers: getAuthHeaders() })

  const sectionEditorProps = <S extends LandingSection>(section: S) => ({
    section,
    localeMode,
    issueLookup,
    onFieldChange: (u: (prev: S) => S, k?: string) => updateSection<S>(section.key, 'field', u, k),
    onCommitChange: (u: (prev: S) => S) => updateSection<S>(section.key, 'commit', u),
    onUploadMedia: uploadForSection(section.key),
  })

  const changedSectionsSummary = useMemo(() => {
    const items: string[] = []
    for (const key of resolveLandingSectionOrder(draft)) {
      const cur = draft.sections.find((s) => s.key === key)
      const base = history.serverSnapshot.sections.find((s) => s.key === key)
      if (JSON.stringify(cur) !== JSON.stringify(base)) {
        const meta = getLandingSectionDefinition(key)
        items.push(isEn ? meta.label.en : meta.label.id)
      }
    }
    if (JSON.stringify(resolveLandingSectionOrder(draft)) !== JSON.stringify(resolveLandingSectionOrder(history.serverSnapshot))) {
      items.push(tx('Urutan Section Beranda', 'Homepage Section Order'))
    }
    if (items.length === 0 && hasActiveDraft) items.push(tx('Draf tersimpan siap diterbitkan', 'Saved draft ready to publish'))
    if (currentRevisionNumber !== null) {
      items.unshift(tx(`Revisi target: Revisi #${currentRevisionNumber}`, `Target revision: Revision #${currentRevisionNumber}`))
    }
    return items
  }, [currentRevisionNumber, draft, hasActiveDraft, history.serverSnapshot, isEn, tx])

  const deferredPreviewContent = useDeferredValue(previewRevision ? previewRevision.content : draft)

  const previewTargetLabel = previewRevision
    ? tx(`Pratinjau Revisi #${previewRevision.number}`, `Revision #${previewRevision.number} Preview`)
    : history.isDirty
      ? tx('Pratinjau Draf (Belum Disimpan)', 'Unsaved Draft Preview')
      : hasActiveDraft
        ? tx('Pratinjau Draf Tersimpan', 'Saved Draft Preview')
        : tx('Pratinjau Versi Tayang', 'Published Version Preview')

  const activeSectionDefinition = getLandingSectionDefinition(activeSection.key)
  const ActiveSectionEditor =
    activeSectionDefinition.Editor as ComponentType<LandingSectionEditorProps<LandingSectionKey>>
  const FocusedPreviewRenderer = getLandingSectionDefinition(activeSectionKey).Renderer

  return (
    <div ref={editorRootRef}>
      <CmsEditorShell
        backTo="/dashboard"
        backLabel={tx('Dashboard', 'Dashboard')}
        title="Landing Content Editor"
        subtitle={tx('Kelola 10 section beranda, urutan tampil, pratinjau langsung, dan riwayat revisi.', 'Manage all 10 homepage sections, display order, live preview, and revision history.')}
        isDirty={history.isDirty}
        hasActiveDraft={hasActiveDraft}
        canUndo={history.canUndo}
        canRedo={history.canRedo}
        undoCount={history.undoCount}
        redoCount={history.redoCount}
        onUndo={history.undo}
        onRedo={history.redo}
        onOpenHistory={() => setHistoryDrawerOpen(true)}
        localeMode={localeMode}
        onLocaleModeChange={setLocaleMode}
        onSaveDraft={handleSaveDraft}
        onPublish={handleRequestPublish}
        isMutating={isMutating}
        isLoading={isLoading}
        saveDraftLabel="Simpan Draft"
        publishLabel="Terbitkan ke Publik"
        previewTitle={previewTargetLabel}
        validationIssues={validationIssues}
        onJumpToIssue={jumpToIssue}
        statusBanner={statusBanner}
        headerActions={
          <Button type="button" variant="outline" size="sm" className="h-9 gap-1.5" disabled={isMutating || isLoading} onClick={() => void handleExternalPreview()}>
            {isMutating ? <Loader2 className="size-4 animate-spin" strokeWidth={1.75} aria-hidden="true" /> : <ExternalLink className="size-4" strokeWidth={1.75} aria-hidden="true" />}
            <span>{tx('Buka Pratinjau URL ↗', 'Open Preview URL ↗')}</span>
          </Button>
        }
        sidebar={
          <LandingSectionNav
            draft={draft}
            serverSnapshot={history.serverSnapshot}
            activeSectionKey={activeSectionKey}
            issuesBySection={issueLookup.bySection}
            disabled={isMutating}
            onSelectSection={setActiveSectionKey}
            onToggleVisibility={(key) => updateSection(key, 'commit', (prev) => ({ ...prev, visible: !prev.visible }))}
            onMoveSection={handleMoveSection}
          />
        }
        preview={
          <LivePreviewFrame
            mode={previewMode}
            onModeChange={setPreviewMode}
            viewport={previewViewport}
            onViewportChange={setPreviewViewport}
            previewLocale={previewLocale}
            onPreviewLocaleChange={setPreviewLocale}
            activeSectionKey={activeSectionKey}
            previewTargetLabel={previewTargetLabel}
            onOpenExternalPreview={() => void handleExternalPreview()}
            externalPreviewLoading={isMutating}
            revisionBanner={previewRevision ? {
              title: tx(`Pratinjau Revisi v${previewRevision.number}`, `Previewing Revision v${previewRevision.number}`),
              subtitle: previewRevision.publishedAt
                ? new Date(previewRevision.publishedAt).toLocaleString(isEn ? 'en-GB' : 'id-ID', { dateStyle: 'medium', timeStyle: 'short' })
                : tx('Checkpoint Draf', 'Draft Checkpoint'),
              onExit: () => setPreviewRevision(null),
            } : null}
          >
            <LandingContentProvider
              content={deferredPreviewContent}
              localeOverride={previewLocale}
              activeHeroSlideIndex={activeHeroSlideIndex}
              onActiveHeroSlideChange={setActiveHeroSlideIndex}
            >
              {previewMode === 'section' ? (
                <div data-preview-section={activeSectionKey}>
                  <FocusedPreviewRenderer />
                </div>
              ) : (
                <Homepage />
              )}
            </LandingContentProvider>
          </LivePreviewFrame>
        }
      >
        <SectionToolbar
          sectionKey={activeSectionKey}
          visible={activeSection.visible}
          isSectionDirty={isActiveSectionDirty}
          disabled={isMutating}
          onToggleVisible={(next) => updateSection(activeSectionKey, 'commit', (prev) => ({ ...prev, visible: next }))}
          onRevertSection={() => baselineSection && history.commit((prev) => ({
            ...prev,
            sections: prev.sections.map((s) => (s.key === activeSectionKey ? structuredClone(baselineSection) : s)) as LandingContentMutation['sections'],
          }))}
          onResetDefault={() => history.commit((prev) => ({
            ...prev,
            sections: prev.sections.map((s) => (s.key === activeSectionKey ? getLandingSectionDefinition(activeSectionKey).getDefault() : s)) as LandingContentMutation['sections'],
          }))}
        />
        <ActiveSectionEditor
          {...(sectionEditorProps(activeSection) as LandingSectionEditorProps<LandingSectionKey>)}
          activeSubTab={activeHeroSubTab}
          onSubTabChange={setActiveHeroSubTab}
          activeSlideIndex={activeHeroSlideIndex}
          onSelectSlideIndex={setActiveHeroSlideIndex}
          onNotify={notify}
        />
      </CmsEditorShell>

      <LandingRevisionDrawer
        open={historyDrawerOpen}
        onOpenChange={setHistoryDrawerOpen}
        activeSectionKey={activeSectionKey}
        currentDraft={draft}
        previewingRevisionId={previewRevision?.id ?? null}
        isMutating={isMutating}
        onPreviewRevision={setPreviewRevision}
        onRestoreRevision={handleRestoreRevision}
      />

      <CmsConfirmDialog
        open={publishConfirmOpen}
        onOpenChange={setPublishConfirmOpen}
        title={tx('Terbitkan Perubahan ke Halaman Publik?', 'Publish Changes to Live Homepage?')}
        description={tx('Konten berikut akan langsung tayang dan menggantikan versi publik yang aktif saat ini.', 'The following content will go live immediately and replace the active public version.')}
        summaryItems={changedSectionsSummary.length > 0 ? changedSectionsSummary : [tx('Semua 10 section telah tervalidasi', 'All 10 sections validated')]}
        confirmLabel={tx('Ya, Terbitkan Sekarang', 'Yes, Publish Now')}
        cancelLabel={tx('Batal', 'Cancel')}
        tone="primary"
        loading={isMutating}
        onConfirm={handleConfirmPublish}
      />

      <CmsConfirmDialog
        open={unsavedGuard.isPromptOpen}
        onOpenChange={(open) => { if (!open) unsavedGuard.cancelNavigation() }}
        title={tx('Keluar tanpa menyimpan perubahan?', 'Leave without saving changes?')}
        description={tx('Anda memiliki perubahan yang belum disimpan. Jika meninggalkan halaman ini sekarang, perubahan tersebut akan hilang.', 'You have unsaved changes. Leaving this page now will discard them.')}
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
