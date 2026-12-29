import type {
  CmsValidationIssue,
  HeroEditorSubTab,
  LandingSectionKey,
} from '@attentiveid/shared'

export interface ValidationIssueLookup {
  bySection: Partial<Record<LandingSectionKey, CmsValidationIssue[]>>
  rootIssues: CmsValidationIssue[]
  getFieldError: (
    sectionKey: LandingSectionKey | null,
    fieldPath: string,
    locale?: 'id' | 'en',
  ) => string | { id?: string; en?: string } | undefined
  totalCount: number
}

export interface ScrollToIssueCallbacks {
  onSelectSection?: (sectionKey: LandingSectionKey) => void
  onSelectHeroSubTab?: (tab: HeroEditorSubTab) => void
  onSelectSlideIndex?: (index: number) => void
  onEnsureLocaleVisible?: (locale: 'id' | 'en') => void
  rootElement?: ParentNode | null
}

export function buildValidationIssueLookup(
  issues: readonly CmsValidationIssue[],
): ValidationIssueLookup {
  const bySection: Partial<Record<LandingSectionKey, CmsValidationIssue[]>> = {}
  const rootIssues: CmsValidationIssue[] = []

  for (const issue of issues) {
    if (issue.sectionKey) {
      const list = bySection[issue.sectionKey] ?? []
      list.push(issue)
      bySection[issue.sectionKey] = list
    } else {
      rootIssues.push(issue)
    }
  }

  const getFieldError: ValidationIssueLookup['getFieldError'] = (
    sectionKey,
    fieldPath,
    locale,
  ) => {
    const pool = sectionKey ? bySection[sectionKey] ?? [] : rootIssues
    const matching = pool.filter((issue) => issue.fieldPath === fieldPath)
    if (matching.length === 0) return undefined

    if (locale) {
      const exact = matching.find(
        (issue) => issue.locale === locale || issue.locale === undefined,
      )
      return exact?.message
    }

    const localized: { id?: string; en?: string } = {}
    let hasLocalized = false
    for (const issue of matching) {
      if (issue.locale === 'id' || issue.locale === 'en') {
        hasLocalized = true
        if (!localized[issue.locale]) {
          localized[issue.locale] = issue.message
        }
      }
    }

    if (hasLocalized) {
      return localized
    }

    return matching[0]?.message
  }

  return {
    bySection,
    rootIssues,
    getFieldError,
    totalCount: issues.length,
  }
}

function escapeAttrValue(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
}

function findValidationTarget(
  issue: CmsValidationIssue,
  root: ParentNode,
): HTMLElement | null {
  const candidates: string[] = []
  const prefix = issue.sectionKey ? `${issue.sectionKey}.` : ''

  if (issue.fieldPath && issue.locale) {
    if (prefix) {
      candidates.push(`${prefix}${issue.fieldPath}.${issue.locale}`)
    }
    candidates.push(`${issue.fieldPath}.${issue.locale}`)
  }

  if (issue.fieldPath) {
    if (prefix) {
      candidates.push(`${prefix}${issue.fieldPath}`)
    }
    candidates.push(issue.fieldPath)
  }

  for (const key of candidates) {
    const selector = `[data-cms-field="${escapeAttrValue(key)}"]`
    const found = root.querySelector<HTMLElement>(selector)
    if (found) return found
  }

  return null
}

function focusElement(target: HTMLElement): void {
  target.scrollIntoView?.({ behavior: 'smooth', block: 'center' })

  const isDirectlyFocusable =
    target.matches('input, textarea, select, button, [tabindex]')
  const focusable = isDirectlyFocusable
    ? target
    : target.querySelector<HTMLElement>(
        'input:not([disabled]), textarea:not([disabled]), select:not([disabled]), button:not([disabled]), [tabindex]:not([tabindex="-1"])',
      )

  focusable?.focus?.({ preventScroll: true })
}

export function scrollToFirstValidationIssue(
  issue: CmsValidationIssue | undefined,
  callbacks: ScrollToIssueCallbacks = {},
): () => void {
  if (!issue) return () => {}

  if (issue.sectionKey) {
    callbacks.onSelectSection?.(issue.sectionKey)
  }
  if (issue.sectionKey === 'hero' && issue.heroSubTab) {
    callbacks.onSelectHeroSubTab?.(issue.heroSubTab)
  }
  if (
    issue.sectionKey === 'hero' &&
    issue.heroSubTab === 'slides' &&
    issue.itemIndex !== undefined
  ) {
    callbacks.onSelectSlideIndex?.(issue.itemIndex)
  }
  if (issue.locale) {
    callbacks.onEnsureLocaleVisible?.(issue.locale)
  }

  if (typeof document === 'undefined') return () => {}

  const root = callbacks.rootElement ?? document
  let cancelled = false

  const locateAndFocus = () => {
    if (cancelled) return
    const target = findValidationTarget(issue, root)
    if (target) {
      focusElement(target)
    }
  }

  const timerId = window.setTimeout(() => {
    if (typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(locateAndFocus)
    } else {
      locateAndFocus()
    }
  }, 20)

  return () => {
    cancelled = true
    window.clearTimeout(timerId)
  }
}
