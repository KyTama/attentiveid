import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { LandingContentMutation } from '@attentiveid/shared'
import { LandingContentContext } from './landing-content-context'

export interface LandingContentProviderProps {
  children: ReactNode
  content: LandingContentMutation
  localeOverride?: 'id' | 'en'
  activeHeroSlideIndex?: number
  onActiveHeroSlideChange?: (index: number, slideId?: string) => void
}

export function LandingContentProvider({
  children,
  content,
  localeOverride,
  activeHeroSlideIndex,
  onActiveHeroSlideChange,
}: LandingContentProviderProps) {
  const { i18n } = useTranslation()
  const locale = localeOverride ?? (i18n.resolvedLanguage === 'id' || i18n.language === 'id' ? 'id' : 'en')

  return (
    <LandingContentContext.Provider
      value={{
        content,
        locale,
        activeHeroSlideIndex,
        onActiveHeroSlideChange,
      }}
    >
      {children}
    </LandingContentContext.Provider>
  )
}
