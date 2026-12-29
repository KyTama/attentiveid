import type { ReactNode } from 'react'
import { resolveLandingSectionOrder, type LandingSectionKey } from '@attentiveid/shared'
import { CampaignFloatingDock } from './CampaignFloatingDock'
import { CareJourney } from './CareJourney'
import { CarePromise } from './CarePromise'
import { ClientStories } from './ClientStories'
import { ClosingInvitation } from './ClosingInvitation'
import { ConsultationReassurance } from './ConsultationReassurance'
import { FeaturedPsychologists } from './FeaturedPsychologists'
import { FrequentlyAskedQuestions } from './FrequentlyAskedQuestions'
import { HomepageHero } from './HomepageHero'
import { OurLocations } from './OurLocations'
import { SiteFooter } from './SiteFooter'
import { SiteHeader } from './SiteHeader'
import { SupportExplorer } from './SupportExplorer'
import { useLandingContent } from '@/features/content/landing-content-context'

export function renderLandingSectionByKey(key: LandingSectionKey): ReactNode {
  switch (key) {
    case 'hero':
      return <HomepageHero />
    case 'supportExplorer':
      return <SupportExplorer />
    case 'carePromise':
      return <CarePromise />
    case 'featuredPsychologists':
      return <FeaturedPsychologists />
    case 'careJourney':
      return <CareJourney />
    case 'clientStories':
      return <ClientStories />
    case 'consultationReassurance':
      return <ConsultationReassurance />
    case 'ourLocations':
      return <OurLocations />
    case 'frequentlyAskedQuestions':
      return <FrequentlyAskedQuestions />
    case 'closingInvitation':
      return <ClosingInvitation />
  }
}

export function Homepage() {
  const managed = useLandingContent()
  const visible = (key: LandingSectionKey) => (
    managed?.content.sections.find((section) => section.key === key)?.visible ?? true
  )
  const sectionOrder = resolveLandingSectionOrder(managed?.content)

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip bg-[#fbf8f2] text-secondary">
      <SiteHeader />
      <main>
        {sectionOrder.map((key) =>
          visible(key) ? (
            <div data-preview-section={key} key={key}>
              {renderLandingSectionByKey(key)}
            </div>
          ) : null,
        )}
      </main>
      <CampaignFloatingDock />
      <SiteFooter />
    </div>
  )
}
