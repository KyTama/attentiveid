import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useSiteSettings } from '@/features/site-settings/use-site-settings'

/**
 * Applies the browser tab settings from the portal: the tab title on the home page (other pages keep
 * their own titles) and the tab icon everywhere on the public site.
 */
export function BrowserTabManager() {
  const { pathname } = useLocation()
  const { i18n } = useTranslation()
  const { browserTab } = useSiteSettings()
  const isEn = (i18n.resolvedLanguage || i18n.language || 'id').startsWith('en')
  const title = (isEn ? browserTab.titleEn : browserTab.titleId) || browserTab.titleId

  useEffect(() => {
    if (pathname === '/' && title) document.title = title
  }, [pathname, title])

  useEffect(() => {
    // Nothing set in the portal: keep the icons in index.html (the ones Google reads). Only an icon uploaded in the portal replaces them.
    const custom = browserTab.faviconUrl
    if (!custom) return
    const links = document.querySelectorAll<HTMLLinkElement>('link[rel~="icon"]')
    links.forEach((link, index) => {
      if (index === 0) {
        link.removeAttribute('type')
        link.removeAttribute('sizes')
        link.setAttribute('href', custom)
      } else {
        link.remove()
      }
    })
  }, [browserTab.faviconUrl])

  return null
}
