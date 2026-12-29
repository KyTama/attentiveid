import { createElement, type ComponentType } from 'react'
import {
  getDefaultLandingSection,
  type HeroEditorSubTab,
  type HeroSection,
  type LandingContentMutation,
  type LandingSection,
  type LandingSectionKey,
} from '@attentiveid/shared'
import { CareJourney } from '@/components/landing/CareJourney'
import { CarePromise } from '@/components/landing/CarePromise'
import { ClientStories } from '@/components/landing/ClientStories'
import { ClosingInvitation } from '@/components/landing/ClosingInvitation'
import { ConsultationReassurance } from '@/components/landing/ConsultationReassurance'
import { FeaturedPsychologists } from '@/components/landing/FeaturedPsychologists'
import { FrequentlyAskedQuestions } from '@/components/landing/FrequentlyAskedQuestions'
import { HomepageHero } from '@/components/landing/HomepageHero'
import { OurLocations } from '@/components/landing/OurLocations'
import { SupportExplorer } from '@/components/landing/SupportExplorer'
import { CareJourneyEditor } from './CareJourneyEditor'
import { CarePromiseEditor } from './CarePromiseEditor'
import { ClientStoriesEditor } from './ClientStoriesEditor'
import { ClosingInvitationEditor } from './ClosingInvitationEditor'
import { ConsultationReassuranceEditor } from './ConsultationReassuranceEditor'
import { FaqSectionEditor } from './FaqSectionEditor'
import { FeaturedPsychologistsEditor } from './FeaturedPsychologistsEditor'
import { HeroSectionEditor } from './HeroSectionEditor'
import { OurLocationsEditor } from './OurLocationsEditor'
import type { SectionEditorProps } from './SectionToolbar'
import { SupportExplorerEditor } from './SupportExplorerEditor'

export interface HeroSectionRegistryExtras {
  activeSubTab?: HeroEditorSubTab
  onSubTabChange?: (tab: HeroEditorSubTab) => void
  activeSlideIndex?: number
  onSelectSlideIndex?: (index: number) => void
  onNotify?: (tone: 'success' | 'error' | 'info', message: string) => void
}

export type LandingSectionEditorProps<K extends LandingSectionKey = LandingSectionKey> =
  SectionEditorProps<Extract<LandingSection, { key: K }>> & HeroSectionRegistryExtras

export interface LandingSectionRegistryEntry<K extends LandingSectionKey = LandingSectionKey> {
  key: K
  label: { id: string; en: string }
  description: { id: string; en: string }
  Editor: ComponentType<LandingSectionEditorProps<K>>
  Renderer: ComponentType
  getDefault: () => Extract<LandingContentMutation['sections'][number], { key: K }>
}

export type LandingSectionRegistry = {
  [K in LandingSectionKey]: LandingSectionRegistryEntry<K>
}

function HeroRegistryEditor({
  activeSubTab = 'copy',
  onSubTabChange = () => {},
  activeSlideIndex = 0,
  onSelectSlideIndex = () => {},
  onNotify,
  ...rest
}: LandingSectionEditorProps<'hero'>) {
  return createElement(HeroSectionEditor, {
    ...(rest as SectionEditorProps<HeroSection>),
    activeSubTab,
    onSubTabChange,
    activeSlideIndex,
    onSelectSlideIndex,
    onNotify,
  })
}

export const LANDING_SECTION_REGISTRY: LandingSectionRegistry = {
  hero: {
    key: 'hero',
    label: { id: 'Hero & Visual Carousel', en: 'Hero & Visual Carousel' },
    description: {
      id: 'Banner utama beranda, 5+ slide showcase, kartu program unggulan, dan metrik kepercayaan.',
      en: 'Primary homepage hero, 5+ showcase slides, featured campaign cards, and trust metrics.',
    },
    Editor: HeroRegistryEditor,
    Renderer: HomepageHero,
    getDefault: () => getDefaultLandingSection('hero'),
  },
  supportExplorer: {
    key: 'supportExplorer',
    label: { id: 'Area Layanan & Dukungan', en: 'Support & Care Areas' },
    description: {
      id: 'Daftar topik konseling & asesmen lengkap dengan tautan layanan serta ilustrasi.',
      en: 'Counseling and assessment topic cards with action links and illustrations.',
    },
    Editor: SupportExplorerEditor,
    Renderer: SupportExplorer,
    getDefault: () => getDefaultLandingSection('supportExplorer'),
  },
  carePromise: {
    key: 'carePromise',
    label: { id: 'Komitmen Layanan', en: 'Care Promise' },
    description: {
      id: 'Nilai etika HIMPSI, empati klinis, dan komitmen kualitas sesi Attentive.id.',
      en: 'Clinical ethics, empathy standards, and service quality commitments.',
    },
    Editor: CarePromiseEditor,
    Renderer: CarePromise,
    getDefault: () => getDefaultLandingSection('carePromise'),
  },
  featuredPsychologists: {
    key: 'featuredPsychologists',
    label: { id: 'Psikolog Pilihan', en: 'Featured Psychologists' },
    description: {
      id: 'Judul dan ajakan lihat seluruh direktori psikolog berizin SIP resmi.',
      en: 'Section heading and call-to-action for the licensed psychologist directory.',
    },
    Editor: FeaturedPsychologistsEditor,
    Renderer: FeaturedPsychologists,
    getDefault: () => getDefaultLandingSection('featuredPsychologists'),
  },
  careJourney: {
    key: 'careJourney',
    label: { id: 'Alur Konseling', en: 'Care Journey' },
    description: {
      id: 'Tahapan langkah memulai sesi konseling beserta poin detail per langkah.',
      en: 'Step-by-step onboarding journey and bulleted highlights for each stage.',
    },
    Editor: CareJourneyEditor,
    Renderer: CareJourney,
    getDefault: () => getDefaultLandingSection('careJourney'),
  },
  clientStories: {
    key: 'clientStories',
    label: { id: 'Ulasan & Sorotan', en: 'Client Stories' },
    description: {
      id: 'Ringkasan rating Google, kontrol jumlah tampil di beranda, dan daftar testimoni klien.',
      en: 'Google rating header, homepage visibility cap, and client testimonial cards.',
    },
    Editor: ClientStoriesEditor,
    Renderer: ClientStories,
    getDefault: () => getDefaultLandingSection('clientStories'),
  },
  consultationReassurance: {
    key: 'consultationReassurance',
    label: { id: 'Konsultasi & Biaya', en: 'Consultation & Pricing' },
    description: {
      id: 'Transparansi biaya sesi, poin fasilitas, info sesi online/offline, dan foto sesi.',
      en: 'Session pricing, included benefits, online/in-person details, and clinic photo.',
    },
    Editor: ConsultationReassuranceEditor,
    Renderer: ConsultationReassurance,
    getDefault: () => getDefaultLandingSection('consultationReassurance'),
  },
  ourLocations: {
    key: 'ourLocations',
    label: { id: 'Lokasi Praktik & Cabang', en: 'Clinic Locations & Branches' },
    description: {
      id: 'Daftar cabang klinik (Jakarta, BSD, Malang), peta, fasilitas, dan poin kenyamanan ruang.',
      en: 'Clinic branches, Google Maps links, highlights, and clinical space reassurances.',
    },
    Editor: OurLocationsEditor,
    Renderer: OurLocations,
    getDefault: () => getDefaultLandingSection('ourLocations'),
  },
  frequentlyAskedQuestions: {
    key: 'frequentlyAskedQuestions',
    label: { id: 'Tanya Jawab (FAQ)', en: 'Frequently Asked Questions' },
    description: {
      id: 'Pertanyaan umum calon klien beserta foto ruang klinik pendamping.',
      en: 'Frequently asked questions paired with the clinic room photograph.',
    },
    Editor: FaqSectionEditor,
    Renderer: FrequentlyAskedQuestions,
    getDefault: () => getDefaultLandingSection('frequentlyAskedQuestions'),
  },
  closingInvitation: {
    key: 'closingInvitation',
    label: { id: 'Ajakan Penutup', en: 'Closing Invitation' },
    description: {
      id: 'Call-to-action reservasi akhir, tautan direktori, kontak WhatsApp, dan banner penutup.',
      en: 'Final booking invitation, directory link, WhatsApp contact, and closing visual.',
    },
    Editor: ClosingInvitationEditor,
    Renderer: ClosingInvitation,
    getDefault: () => getDefaultLandingSection('closingInvitation'),
  },
}

export function getLandingSectionDefinition<K extends LandingSectionKey>(
  key: K,
): LandingSectionRegistryEntry<K> {
  return LANDING_SECTION_REGISTRY[key]
}
