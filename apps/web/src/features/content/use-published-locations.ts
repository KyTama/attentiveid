import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  validateLandingContentMutation,
  type OurLocationsSection,
} from '@attentiveid/shared'
import { clinicBranches } from '@/data/contact'
import { useLandingContent, useLandingSection } from './landing-content-context'

export interface PublishedLocationBranch {
  id: string
  name: string
  status: 'active' | 'opening_soon'
  mapsUrl?: string
}

let cachedOurLocations: OurLocationsSection | null = null
let inFlightLocationsPromise: Promise<OurLocationsSection | null> | null = null

export function resetPublishedLocationsCacheForTests(): void {
  cachedOurLocations = null
  inFlightLocationsPromise = null
}

async function fetchPublishedOurLocationsOnce(): Promise<OurLocationsSection | null> {
  if (cachedOurLocations) return cachedOurLocations
  if (inFlightLocationsPromise) return inFlightLocationsPromise

  inFlightLocationsPromise = (async () => {
    try {
      if (typeof fetch !== 'function') return null
      const response = await fetch('/api/content/landing', {
        cache: 'no-store',
        credentials: 'include',
        referrerPolicy: 'no-referrer',
        method: 'GET',
      })
      if (!response.ok) return null
      const envelope = (await response.json()) as { landing?: { content?: unknown } }
      if (!validateLandingContentMutation(envelope.landing?.content)) return null
      const section = envelope.landing.content.sections.find(
        (candidate): candidate is OurLocationsSection => candidate.key === 'ourLocations',
      )
      if (section) {
        cachedOurLocations = section
      }
      return section ?? null
    } catch {
      return null
    } finally {
      inFlightLocationsPromise = null
    }
  })()

  return inFlightLocationsPromise
}

function mapSectionBranches(section: OurLocationsSection, locale: 'id' | 'en'): PublishedLocationBranch[] {
  return [...section.branches]
    .filter((branch) => branch.visible !== false)
    .sort((left, right) => left.position - right.position)
    .map((branch) => ({
      id: branch.id,
      name: branch.name[locale] || branch.name.id,
      status: branch.status,
      mapsUrl: branch.mapsUrl,
    }))
}

export function usePublishedLocationsBranches(): PublishedLocationBranch[] {
  const { i18n } = useTranslation()
  const locale: 'id' | 'en' = i18n.resolvedLanguage === 'id' || i18n.language === 'id' ? 'id' : 'en'
  const managedContent = useLandingContent()
  const managedLocations = useLandingSection('ourLocations')
  const [remoteSection, setRemoteSection] = useState<OurLocationsSection | null>(cachedOurLocations)

  useEffect(() => {
    if (managedLocations || managedContent !== null || cachedOurLocations !== null) return
    let active = true
    void fetchPublishedOurLocationsOnce().then((section) => {
      if (active && section) {
        setRemoteSection(section)
      }
    })
    return () => {
      active = false
    }
  }, [managedLocations, managedContent])

  if (managedLocations) {
    return mapSectionBranches(managedLocations.section, managedLocations.locale)
  }

  const effectiveRemote = remoteSection ?? cachedOurLocations
  if (effectiveRemote) {
    return mapSectionBranches(effectiveRemote, locale)
  }

  return clinicBranches.map((branch) => ({
    id: branch.id,
    name: branch.name,
    status: branch.status,
    mapsUrl: branch.mapsUrl,
  }))
}
