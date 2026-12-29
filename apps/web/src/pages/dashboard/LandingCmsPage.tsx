import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { ExternalLink, Loader2 } from 'lucide-react'
import {
  createDefaultLandingContent,
  getDefaultLandingSection,
  getLandingContentValidationIssues,
  normalizeLandingContentMutation,
  resolveLandingSectionOrder,
  type CmsValidationIssue,
  type HeroEditorSubTab,
  type HeroSection,
  type LandingContentMutation,
  type LandingMedia,
  type LandingSection,
  type LandingSectionKey,
} from '@attentiveid/shared'
import {
  CmsConfirmDialog,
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
import { Homepage, renderLandingSectionByKey } from '@/components/landing/Homepage'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/auth-context'
import { LandingContentProvider } from '@/features/content/LandingContentProvider'
import { useTx } from '@/features/i18n/use-tx'
import { CareJourneyEditor } from './landing-cms/CareJourneyEditor'
import { CarePromiseEditor } from './landing-cms/CarePromiseEditor'
import { ClientStoriesEditor } from './landing-cms/ClientStoriesEditor'
import { ClosingInvitationEditor } from './landing-cms/ClosingInvitationEditor'
import { ConsultationReassuranceEditor } from './landing-cms/ConsultationReassuranceEditor'
import { FaqSectionEditor } from './landing-cms/FaqSectionEditor'
import { FeaturedPsychologistsEditor } from './landing-cms/FeaturedPsychologistsEditor'
import { HeroSectionEditor } from './landing-cms/HeroSectionEditor'
import {
  LandingRevisionDrawer,
  type PreviewRevisionPayload,
  type RestoreRevisionMode,
} from './landing-cms/LandingRevisionDrawer'
import { LandingSectionNav } from './landing-cms/LandingSectionNav'
import { OurLocationsEditor } from './landing-cms/OurLocationsEditor'
import { LANDING_SECTION_META, SectionToolbar } from './landing-cms/SectionToolbar'
import { SupportExplorerEditor } from './landing-cms/SupportExplorerEditor'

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
  const [localeMode, setLocaleMode] = useState<CmsLocaleMode>('dual')
  const [previewMode, setPreviewMode] = useState<PreviewMode>('section')
  const [previewViewport, setPreviewViewport] = useState<PreviewViewport>('desktop')
  const [previewLocale, setPreviewLocale] = useState<PreviewLocale>('id')

  const [hasActiveDraft, setHasActiveDraft] = useState(false)
  const [isMutating, setIsMutating] = useState(false)
  const [validationIssues, setValidationIssues] = useState<CmsValidationIssue[]>([])
  const [statusBanner, setStatusBanner] = useState<CmsEditorStatusBanner | null>(null)
  const [publishConfirmOpen, setPublishConfirmOpen] = useState(false)
  const [historyDrawerOpen, setHistoryDrawerOpen] = useState(false)
  const [previewRevision, setPreviewRevision] = useState<PreviewRevisionPayload | null>(null)

  const editorRootRef = useRef<HTMLDivElement>(null)
  const baseUrl = import.meta.env.VITE_API_URL || (typeof window !== 'undefined' ? window.location.origin : '')

  useEffect(() => {
    let active = true
    fetch(`${baseUrl}/api/admin/landing`, { headers: getAuthHeaders() })
      .then(async (res) => (res.ok ? res.json() : null))
      .then((data: { status?: string; content?: LandingContentMutation | null; revision?: { status?: string } | null; hasActiveDraft?: boolean } | null) => {
        if (!active || data?.status !== 'success' || !data.content) return
        history.resetBaseline(normalizeLandingContentMutation(data.content))
        setHasActiveDraft(Boolean(data.hasActiveDraft || data.revision?.status === 'draft'))
      })
      .catch(() => {})
    return () => { active = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baseUrl, getAuthHeaders])

  const draft = history.value
  const issueLookup = useMemo(() => buildValidationIssueLookup(validationIssues), [validationIssues])

  const notify = useCallback((tone: 'success' | 'error' | 'info', message: string) => {
    setStatusBanner({ tone, message, onDismiss: () => setStatusBanner(null) })
  }, [])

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

  const runLandingMutation = async <T extends { status?: string; issues?: CmsValidationIssue[] }>(
    path: string,
    method: 'PUT' | 'POST',
    body: unknown,
    fallbackError: string,
  ): Promise<T | null> => {
    setStatusBanner(null)
    setIsMutating(true)
    try {
      const res = await fetch(`${baseUrl}/api/admin/landing${path}`, {
        method,
        headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = (await res.json().catch(() => ({}))) as T
      if (res.ok && (data.status === undefined || data.status === 'success')) return data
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
    if (isMutating) return
    const payload = prepareAndValidate()
    if (!payload) return
    const data = await runLandingMutation<{ status?: string; revision?: { content?: LandingContentMutation }; issues?: CmsValidationIssue[] }>(
      '/draft', 'PUT', payload, tx('Gagal menyimpan draft', 'Failed to save draft'),
    )
    if (!data) return
    history.markSaved(normalizeLandingContentMutation(data.revision?.content ?? payload))
    setHasActiveDraft(true)
    notify('success', tx('Draft landing page berhasil disimpan!', 'Landing page draft saved successfully!'))
  }

  const handleRequestPublish = () => {
    if (!isMutating && prepareAndValidate()) setPublishConfirmOpen(true)
  }

  const handleConfirmPublish = async () => {
    if (isMutating) return
    const payload = prepareAndValidate()
    if (!payload) return setPublishConfirmOpen(false)
    const data = await runLandingMutation<{ status?: string; content?: LandingContentMutation; issues?: CmsValidationIssue[] }>(
      '/publish', 'POST', payload, tx('Gagal menerbitkan konten', 'Failed to publish'),
    )
    setPublishConfirmOpen(false)
    if (!data) return
    history.markSaved(normalizeLandingContentMutation(data.content ?? payload))
    setHasActiveDraft(false)
    notify('success', tx('Content landing page LIVE berhasil diperbarui!', 'Live landing page content updated!'))
  }

  const handleExternalPreview = async () => {
    if (isMutating) return
    const payload = prepareAndValidate()
    if (!payload) return
    const previewWindow = typeof window !== 'undefined' && typeof window.open === 'function' ? window.open('', '_blank') : null
    if (previewWindow) {
      try { previewWindow.opener = null } catch { /* ignore */ }
    }
    const data = await runLandingMutation<{ status?: string; capability?: string; issues?: CmsValidationIssue[] }>(
      '/preview', 'POST', payload, tx('Gagal membuka pratinjau draft', 'Failed to open draft preview'),
    )
    if (data && typeof data.capability === 'string') {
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
      issues?: CmsValidationIssue[]
      data?: { content?: LandingContentMutation; revision?: { content?: LandingContentMutation } }
    }>(
      `/history/${revisionId}/restore`,
      'POST',
      { mode, ...(sectionKey ? { sectionKey } : {}) },
      tx('Gagal memulihkan revisi', 'Failed to restore revision'),
    )
    if (!json) return
    const restoredContent = json.data?.content ?? json.data?.revision?.content
    if (restoredContent) history.resetBaseline(normalizeLandingContentMutation(restoredContent))
    setValidationIssues([])
    setPreviewRevision(null)
    setHasActiveDraft(mode !== 'publish')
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
    (file: File, opts?: { itemPosition?: number; slug?: string; altId?: string; altEn?: string }): Promise<LandingMedia> =>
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
        const meta = LANDING_SECTION_META[key]
        items.push(isEn ? meta.labelEn : meta.labelId)
      }
    }
    if (JSON.stringify(resolveLandingSectionOrder(draft)) !== JSON.stringify(resolveLandingSectionOrder(history.serverSnapshot))) {
      items.push(tx('Urutan Section Beranda', 'Homepage Section Order'))
    }
    if (items.length === 0 && hasActiveDraft) items.push(tx('Draf tersimpan siap diterbitkan', 'Saved draft ready to publish'))
    return items
  }, [draft, hasActiveDraft, history.serverSnapshot, isEn, tx])

  const deferredPreviewContent = useDeferredValue(previewRevision ? previewRevision.content : draft)

  const renderActiveSectionEditor = () => {
    switch (activeSection.key) {
      case 'hero':
        return (
          <HeroSectionEditor
            {...sectionEditorProps<HeroSection>(activeSection)}
            activeSubTab={activeHeroSubTab}
            onSubTabChange={setActiveHeroSubTab}
            activeSlideIndex={activeHeroSlideIndex}
            onSelectSlideIndex={setActiveHeroSlideIndex}
            onNotify={notify}
          />
        )
      case 'supportExplorer': return <SupportExplorerEditor {...sectionEditorProps(activeSection)} />
      case 'carePromise': return <CarePromiseEditor {...sectionEditorProps(activeSection)} />
      case 'featuredPsychologists': return <FeaturedPsychologistsEditor {...sectionEditorProps(activeSection)} />
      case 'careJourney': return <CareJourneyEditor {...sectionEditorProps(activeSection)} />
      case 'clientStories': return <ClientStoriesEditor {...sectionEditorProps(activeSection)} />
      case 'consultationReassurance': return <ConsultationReassuranceEditor {...sectionEditorProps(activeSection)} />
      case 'ourLocations': return <OurLocationsEditor {...sectionEditorProps(activeSection)} />
      case 'frequentlyAskedQuestions': return <FaqSectionEditor {...sectionEditorProps(activeSection)} />
      case 'closingInvitation': return <ClosingInvitationEditor {...sectionEditorProps(activeSection)} />
    }
  }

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
        saveDraftLabel="Simpan Draft"
        publishLabel="Terbitkan ke Publik"
        validationIssues={validationIssues}
        onJumpToIssue={jumpToIssue}
        statusBanner={statusBanner}
        headerActions={
          <Button type="button" variant="outline" size="sm" className="h-9 gap-1.5" disabled={isMutating} onClick={() => void handleExternalPreview()}>
            {isMutating ? <Loader2 className="size-4 animate-spin" strokeWidth={1.75} aria-hidden="true" /> : <ExternalLink className="size-4" strokeWidth={1.75} aria-hidden="true" />}
            <span>Preview Draft ↗</span>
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
                <div data-preview-section={activeSectionKey}>{renderLandingSectionByKey(activeSectionKey)}</div>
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
            sections: prev.sections.map((s) => (s.key === activeSectionKey ? getDefaultLandingSection(activeSectionKey) : s)) as LandingContentMutation['sections'],
          }))}
        />
        {renderActiveSectionEditor()}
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
    </div>
  )
}
