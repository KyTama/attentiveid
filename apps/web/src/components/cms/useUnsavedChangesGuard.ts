import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

export interface UseUnsavedChangesGuardOptions {
  isDirty: boolean
  enabled?: boolean
}

export interface UseUnsavedChangesGuardResult {
  isPromptOpen: boolean
  pendingHref: string | null
  confirmNavigation: () => void
  cancelNavigation: () => void
  requestNavigation: (href: string) => void
}

export function useUnsavedChangesGuard({
  isDirty,
  enabled = true,
}: UseUnsavedChangesGuardOptions): UseUnsavedChangesGuardResult {
  const navigate = useNavigate()
  const location = useLocation()

  const shouldBlock = Boolean(isDirty && enabled)
  const [promptState, setPromptState] = useState<{
    isPromptOpen: boolean
    pendingHref: string | null
  }>({
    isPromptOpen: false,
    pendingHref: null,
  })

  const bypassRef = useRef(false)
  const lastSafeHrefRef = useRef(
    `${location.pathname}${location.search}${location.hash}`,
  )

  useEffect(() => {
    if (!shouldBlock) {
      lastSafeHrefRef.current = `${location.pathname}${location.search}${location.hash}`
    }
  }, [location.hash, location.pathname, location.search, shouldBlock])

  useEffect(() => {
    if (!shouldBlock || typeof window === 'undefined') return

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (bypassRef.current) return
      event.preventDefault()
      event.returnValue = ''
    }

    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [shouldBlock])

  useEffect(() => {
    if (!shouldBlock || typeof document === 'undefined' || typeof window === 'undefined') return

    const handleClickCapture = (event: MouseEvent) => {
      if (bypassRef.current || event.defaultPrevented) return
      if (event.button !== 0) return
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return

      const target = event.target as Element | null
      const anchor = target?.closest?.('a[href]') as HTMLAnchorElement | null
      if (!anchor) return
      if (anchor.target && anchor.target !== '_self') return
      if (anchor.hasAttribute('download')) return
      if (anchor.dataset.cmsIgnoreUnsaved === 'true') return

      const rawHref = anchor.getAttribute('href')
      if (!rawHref || rawHref.startsWith('#')) return

      let parsed: URL
      try {
        parsed = new URL(anchor.href, window.location.href)
      } catch {
        return
      }

      if (parsed.origin !== window.location.origin) return

      const currentPath = `${window.location.pathname}${window.location.search}`
      const targetPath = `${parsed.pathname}${parsed.search}`
      if (targetPath === currentPath) return

      event.preventDefault()
      event.stopPropagation()

      setPromptState({
        isPromptOpen: true,
        pendingHref: `${parsed.pathname}${parsed.search}${parsed.hash}`,
      })
    }

    const handlePopState = () => {
      if (bypassRef.current) return
      const destinationHref = `${window.location.pathname}${window.location.search}${window.location.hash}`
      if (destinationHref === lastSafeHrefRef.current) return

      window.history.pushState(null, '', lastSafeHrefRef.current)
      setPromptState({
        isPromptOpen: true,
        pendingHref: destinationHref,
      })
    }

    document.addEventListener('click', handleClickCapture, true)
    window.addEventListener('popstate', handlePopState)

    return () => {
      document.removeEventListener('click', handleClickCapture, true)
      window.removeEventListener('popstate', handlePopState)
    }
  }, [shouldBlock])

  const requestNavigation = useCallback(
    (href: string) => {
      if (!shouldBlock) {
        navigate(href)
        return
      }
      setPromptState({
        isPromptOpen: true,
        pendingHref: href,
      })
    },
    [navigate, shouldBlock],
  )

  const confirmNavigation = useCallback(() => {
    const target = promptState.pendingHref
    setPromptState({ isPromptOpen: false, pendingHref: null })

    if (!target) return

    bypassRef.current = true
    navigate(target)
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        bypassRef.current = false
      }, 0)
    } else {
      bypassRef.current = false
    }
  }, [navigate, promptState.pendingHref])

  const cancelNavigation = useCallback(() => {
    setPromptState({ isPromptOpen: false, pendingHref: null })
  }, [])

  return {
    isPromptOpen: promptState.isPromptOpen,
    pendingHref: promptState.pendingHref,
    confirmNavigation,
    cancelNavigation,
    requestNavigation,
  }
}
