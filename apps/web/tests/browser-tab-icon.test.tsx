import { cleanup, render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

let faviconUrl = ''
vi.mock('@/features/site-settings/use-site-settings', () => ({
  useSiteSettings: () => ({ browserTab: { titleId: 'T', titleEn: 'T', faviconUrl } }),
}))
vi.mock('react-i18next', () => ({ useTranslation: () => ({ i18n: { language: 'id', resolvedLanguage: 'id' } }) }))

import { BrowserTabManager } from '@/components/common/BrowserTabManager'

const icons = () => [...document.querySelectorAll('link[rel~="icon"]')].map((l) => l.getAttribute('href'))

describe('browser tab icon', () => {
  beforeEach(() => {
    document.head.innerHTML = '<link rel="icon" href="/favicon.ico" sizes="any"><link rel="icon" type="image/png" sizes="48x48" href="/favicon-48x48.png"><link rel="apple-touch-icon" href="/apple-touch-icon.png">'
  })
  afterEach(() => cleanup())

  it('keeps the icons from index.html when the portal sets none', () => {
    faviconUrl = ''
    render(<MemoryRouter><BrowserTabManager /></MemoryRouter>)
    expect(icons()).toEqual(['/favicon.ico', '/favicon-48x48.png'])
  })

  it('uses an icon uploaded in the portal instead, and leaves the Apple icon alone', () => {
    faviconUrl = '/media/custom.png'
    render(<MemoryRouter><BrowserTabManager /></MemoryRouter>)
    expect(icons()).toEqual(['/media/custom.png'])
    expect(document.querySelector('link[rel="apple-touch-icon"]')?.getAttribute('href')).toBe('/apple-touch-icon.png')
  })
})
