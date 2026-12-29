import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { MemoryRouter, useInRouterContext } from 'react-router-dom'
import { I18nextProvider } from 'react-i18next'
import { MotionConfig, motion, useReducedMotion } from 'framer-motion'
import {
  ExternalLink,
  Eye,
  History,
  Loader2,
  Monitor,
  Smartphone,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTx } from '@/features/i18n/use-tx'
import i18n from '@/i18n'
import { INTERACTIVE_SPRING } from '@/lib/motion'
import { cn } from '@/lib/utils'

export type PreviewMode = 'section' | 'full'
export type PreviewViewport = 'desktop' | 'mobile'
export type PreviewLocale = 'id' | 'en'

export interface LivePreviewRevisionBanner {
  title: string
  subtitle?: string
  onExit: () => void
  actions?: ReactNode
}

export interface LivePreviewFrameProps {
  mode: PreviewMode
  onModeChange?: (mode: PreviewMode) => void
  allowModeToggle?: boolean
  viewport: PreviewViewport
  onViewportChange: (viewport: PreviewViewport) => void
  previewLocale: PreviewLocale
  onPreviewLocaleChange: (locale: PreviewLocale) => void
  activeSectionKey?: string
  previewTargetLabel?: string
  onOpenExternalPreview?: () => void
  externalPreviewLoading?: boolean
  revisionBanner?: LivePreviewRevisionBanner | null
  forceInline?: boolean
  className?: string
  children: ReactNode
}

const PREVIEW_SRC_DOC =
  '<!doctype html><html lang="id"><head></head><body class="bg-white text-[#142c52] antialiased"><div id="cms-preview-root"></div></body></html>'

const PREVIEW_OVERRIDE_CSS =
  '.deferred-section { content-visibility: visible !important; contain-intrinsic-size: auto !important; }'

function syncHeadStyles(sourceHead: HTMLHeadElement, targetHead: HTMLHeadElement) {
  const existingClones = targetHead.querySelectorAll('[data-cms-cloned-style="true"]')
  existingClones.forEach((node) => node.remove())

  const styleNodes = sourceHead.querySelectorAll('link[rel="stylesheet"], style')
  styleNodes.forEach((node) => {
    const clone = node.cloneNode(true) as HTMLElement
    clone.setAttribute('data-cms-cloned-style', 'true')
    targetHead.appendChild(clone)
  })

  if (!targetHead.querySelector('[data-cms-preview-override="true"]')) {
    const override = targetHead.ownerDocument.createElement('style')
    override.setAttribute('data-cms-preview-override', 'true')
    override.textContent = PREVIEW_OVERRIDE_CSS
    targetHead.appendChild(override)
  }
}

function applyIframeLocale(iframe: HTMLIFrameElement | null, locale: PreviewLocale) {
  const doc = iframe?.contentDocument
  if (!doc) return
  doc.documentElement.lang = locale
  doc.documentElement.classList.remove('admin-dark', 'dark')
}

export function LivePreviewFrame({
  mode,
  onModeChange,
  allowModeToggle = true,
  viewport,
  onViewportChange,
  previewLocale,
  onPreviewLocaleChange,
  activeSectionKey,
  previewTargetLabel,
  onOpenExternalPreview,
  externalPreviewLoading = false,
  revisionBanner,
  forceInline = false,
  className,
  children,
}: LivePreviewFrameProps) {
  const { tx } = useTx()
  const prefersReducedMotion = useReducedMotion()

  const isJsdom =
    typeof navigator !== 'undefined' && navigator.userAgent.includes('jsdom')
  const useInlineFallback = Boolean(forceInline || isJsdom)

  const targetWidth = viewport === 'desktop' ? 1280 : 390

  const [previewI18n] = useState(() =>
    i18n.cloneInstance({
      lng: previewLocale,
      fallbackLng: 'id',
      initImmediate: false,
      detection: { caches: [] },
    }),
  )

  useEffect(() => {
    if (previewI18n.language !== previewLocale) {
      void previewI18n.changeLanguage(previewLocale)
    }
  }, [previewI18n, previewLocale])

  const outerPanelRef = useRef<HTMLDivElement>(null)
  const inlineRootRef = useRef<HTMLDivElement>(null)
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const [panelWidth, setPanelWidth] = useState<number>(targetWidth)
  const [iframeHeight, setIframeHeight] = useState<number>(720)
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null)

  const scale = useMemo(() => {
    if (panelWidth <= 0) return 1
    return Math.min(1, panelWidth / targetWidth)
  }, [panelWidth, targetWidth])

  useLayoutEffect(() => {
    const container = outerPanelRef.current
    if (!container) return

    const updateWidth = () => {
      if (container.clientWidth > 0) {
        setPanelWidth(container.clientWidth)
      }
    }

    updateWidth()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(updateWidth)
    observer.observe(container)
    return () => observer.disconnect()
  }, [])

  const syncIframeDocument = useCallback(() => {
    const iframe = iframeRef.current
    const iframeDoc = iframe?.contentDocument
    if (!iframeDoc) return

    iframeDoc.documentElement.classList.remove('admin-dark', 'dark')
    iframeDoc.documentElement.lang = previewLocale

    if (typeof document !== 'undefined') {
      syncHeadStyles(document.head, iframeDoc.head)
    }

    const rootEl = iframeDoc.getElementById('cms-preview-root')
    if (rootEl) {
      setPortalTarget((prev) => (prev === rootEl ? prev : rootEl))
    }
  }, [previewLocale])

  useEffect(() => {
    if (useInlineFallback) return
    applyIframeLocale(iframeRef.current, previewLocale)
  }, [previewLocale, useInlineFallback])

  useEffect(() => {
    if (useInlineFallback || typeof document === 'undefined') return
    const iframeDoc = iframeRef.current?.contentDocument
    if (!iframeDoc) return

    const headObserver = new MutationObserver(() => {
      syncHeadStyles(document.head, iframeDoc.head)
    })
    headObserver.observe(document.head, {
      childList: true,
      subtree: true,
      characterData: true,
    })

    let bodyObserver: ResizeObserver | null = null
    if (typeof ResizeObserver !== 'undefined' && iframeDoc.body) {
      bodyObserver = new ResizeObserver(() => {
        const nextHeight = Math.max(640, iframeDoc.body.scrollHeight || 640)
        setIframeHeight(nextHeight)
      })
      bodyObserver.observe(iframeDoc.body)
    }

    return () => {
      headObserver.disconnect()
      bodyObserver?.disconnect()
    }
  }, [portalTarget, useInlineFallback])

  useEffect(() => {
    if (mode !== 'full' || !activeSectionKey) return
    const searchRoot = useInlineFallback ? inlineRootRef.current : portalTarget
    if (!searchRoot) return

    const escaped = activeSectionKey.replace(/"/g, '\\"')
    const target = searchRoot.querySelector<HTMLElement>(
      `[data-preview-section="${escaped}"]`,
    )
    target?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
  }, [activeSectionKey, mode, portalTarget, useInlineFallback])

  const handleClickCapture = useCallback((event: MouseEvent<HTMLDivElement>) => {
    const target = event.target as Element | null
    const anchor = target?.closest?.('a')
    if (!anchor) return
    if (anchor.closest('[data-preview-interactive="true"]')) return
    event.preventDefault()
  }, [])

  const handleSubmitCapture = useCallback((event: FormEvent<HTMLDivElement>) => {
    const target = event.target as Element | null
    if (target?.closest?.('[data-preview-interactive="true"]')) return
    event.preventDefault()
  }, [])

  const inRouter = useInRouterContext()
  const previewInner = (
    <MotionConfig reducedMotion="user">
      <I18nextProvider i18n={previewI18n}>
        <div
          className="admin-keep-light bg-white text-[#142c52]"
          onClickCapture={handleClickCapture}
          onSubmitCapture={handleSubmitCapture}
        >
          {children}
        </div>
      </I18nextProvider>
    </MotionConfig>
  )

  const previewTree = inRouter ? previewInner : <MemoryRouter>{previewInner}</MemoryRouter>

  const resolvedTargetLabel =
    previewTargetLabel ?? tx('Pratinjau Draf', 'Draft Preview')

  return (
    <div
      className={cn(
        'flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-950',
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/80 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-900/70">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
            <Eye className="size-4 text-gold-600 dark:text-gold-400" strokeWidth={1.75} aria-hidden="true" />
            <span>{resolvedTargetLabel}</span>
          </span>

          {allowModeToggle && onModeChange && (
            <div
              role="tablist"
              aria-label={tx('Mode pratinjau', 'Preview mode')}
              className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900"
            >
              {(
                [
                  { id: 'section', label: tx('Section Ini', 'Focused') },
                  { id: 'full', label: tx('Full Page', 'Full Page') },
                ] as const
              ).map((option) => {
                const active = mode === option.id
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => onModeChange(option.id)}
                    className={cn(
                      'relative rounded-md px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500',
                      active
                        ? 'text-slate-900 dark:text-slate-100'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100',
                    )}
                  >
                    {active && (
                      <motion.span
                        layoutId="cms-preview-mode-pill"
                        transition={
                          prefersReducedMotion ? { duration: 0 } : INTERACTIVE_SPRING
                        }
                        className="absolute inset-0 rounded-md bg-slate-100 dark:bg-slate-800"
                      />
                    )}
                    <span className="relative z-10">{option.label}</span>
                  </button>
                )
              })}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div
            role="tablist"
            aria-label={tx('Ukuran layar pratinjau', 'Preview viewport')}
            className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewport === 'desktop'}
              onClick={() => onViewportChange('desktop')}
              className={cn(
                'relative inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500',
                viewport === 'desktop'
                  ? 'bg-navy-700 text-white dark:bg-gold-500 dark:text-navy-950'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100',
              )}
            >
              <Monitor className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Desktop 1280</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewport === 'mobile'}
              onClick={() => onViewportChange('mobile')}
              className={cn(
                'relative inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500',
                viewport === 'mobile'
                  ? 'bg-navy-700 text-white dark:bg-gold-500 dark:text-navy-950'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100',
              )}
            >
              <Smartphone className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Mobile 390</span>
            </button>
          </div>

          <div
            role="tablist"
            aria-label={tx('Bahasa pratinjau', 'Preview language')}
            className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900"
          >
            {(['id', 'en'] as const).map((loc) => {
              const active = previewLocale === loc
              return (
                <button
                  key={loc}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onPreviewLocaleChange(loc)}
                  className={cn(
                    'rounded-md px-2 py-1 text-xs font-semibold uppercase transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500',
                    active
                      ? 'bg-slate-200 text-slate-900 dark:bg-slate-700 dark:text-slate-100'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100',
                  )}
                >
                  {loc.toUpperCase()}
                </button>
              )
            })}
          </div>

          {onOpenExternalPreview && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 px-2 text-xs"
              disabled={externalPreviewLoading}
              onClick={onOpenExternalPreview}
            >
              {externalPreviewLoading ? (
                <Loader2 className="size-3.5 animate-spin" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <ExternalLink className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
              )}
              <span>{tx('Tab Baru', 'New Tab')}</span>
            </Button>
          )}
        </div>
      </div>

      {revisionBanner && (
        <div
          role="region"
          aria-label={tx('Banner pratinjau revisi', 'Revision preview banner')}
          className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-3.5 py-2.5 text-amber-950 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-100"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <History className="size-4 shrink-0 text-amber-700 dark:text-amber-300" strokeWidth={1.75} aria-hidden="true" />
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold">{revisionBanner.title}</p>
              {revisionBanner.subtitle && (
                <p className="truncate text-[11px] text-amber-800 dark:text-amber-200">
                  {revisionBanner.subtitle}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {revisionBanner.actions}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 border-amber-300 bg-white px-2.5 text-xs text-amber-900 hover:bg-amber-100 dark:border-amber-700 dark:bg-slate-900 dark:text-amber-100"
              onClick={revisionBanner.onExit}
            >
              <X className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>{tx('Keluar Pratinjau', 'Exit Preview')}</span>
            </Button>
          </div>
        </div>
      )}

      <div
        ref={outerPanelRef}
        className="relative flex-1 overflow-auto bg-slate-100/80 p-3 dark:bg-slate-900/60"
      >
        {useInlineFallback ? (
          <div
            ref={inlineRootRef}
            data-testid="live-preview-frame"
            data-viewport={viewport}
            data-mode={mode}
            data-locale={previewLocale}
            className="mx-auto overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm"
            style={{ width: targetWidth }}
          >
            {previewTree}
          </div>
        ) : (
          <div
            className="mx-auto overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm"
            style={{
              width: Math.round(targetWidth * scale),
              height: Math.round(Math.max(iframeHeight, 640) * scale),
            }}
          >
            <iframe
              ref={iframeRef}
              title={resolvedTargetLabel}
              srcDoc={PREVIEW_SRC_DOC}
              onLoad={syncIframeDocument}
              className="block border-0 bg-white"
              style={{
                width: targetWidth,
                height: Math.max(iframeHeight, 640),
                transform: `scale(${scale})`,
                transformOrigin: 'top left',
              }}
            />
            {portalTarget && createPortal(previewTree, portalTarget)}
          </div>
        )}
      </div>
    </div>
  )
}
