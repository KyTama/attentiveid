import {
  HERO_SLIDES_MAX,
  isVideoMediaReference,
  type HeroSlideIcon,
  type HeroSlideItem,
  type HeroSlideLayout,
  type LandingContentMutation,
} from '@attentiveid/shared'
import { HERO_ELEMENTS } from './hero-elements'
import { getDefaultDetailIcon, getDefaultPillIcon } from './hero-slide-icons'

export type HeroLocale = 'id' | 'en'

export interface ResolvedHeroSlide {
  index: number
  id: string
  visible: boolean
  layout: HeroSlideLayout
  tabLabel: string
  tag: string
  headline: string
  description: string
  location?: string
  note?: string
  detailIcon: HeroSlideIcon
  pillIcon: HeroSlideIcon
  steps?: string[]
  chips?: string[]
  primaryCta: string
  primaryCtaUrl: string
  secondaryCta: string
  secondaryCtaUrl: string
  imageSrc: string
  imageAlt: string
  isVideo: boolean
  hasCustomMedia: boolean
  imageWidth?: number
  imageHeight?: number
  /** Keys of the parts staff switched off. */
  hidden: string[]
  /** Wording in the current language, per text part: staff's own, else the built-in one. */
  texts: Record<string, string>
  /** Picture per image part: staff's own, else the built-in one. */
  images: Record<string, string>
  /** Explicit dimensions for overridden image/video sub-elements to prevent CLS. */
  imageDimensions: Record<string, { width?: number; height?: number }>
}

export const HERO_SLIDE_LAYOUT_LABELS: Record<HeroSlideLayout, string> = {
  practice: 'Slide 1 · Our Practice (SIP Resmi)',
  'pet-garden': 'Slide 2 · Home & Pet Garden',
  big10: 'Slide 3 · Free Big 10 + Session',
  'scientific-brief': 'Slide 4 · Monthly Scientific Brief',
  'wisdom-ella': 'Slide 5 · Wisdom · Principal Psychologist (Ella)',
}

const DEFAULT_SLIDE_IMAGES: Record<HeroSlideLayout, { src: string; alt: { id: string; en: string } }> = {
  practice: {
    src: '/media/landing/hero-slide-1.jpg',
    alt: {
      id: 'Psikolog Attentive sedang mendampingi sesi konseling tatap muka',
      en: 'An Attentive psychologist in an in-person counseling session',
    },
  },
  'pet-garden': {
    src: '/images/hero-v3/slide-02-cat-main.jpg',
    alt: {
      id: 'Kucing penghuni ruang tunggu taman Attentive',
      en: 'White resident cat resting at Attentive pet garden',
    },
  },
  big10: {
    src: '/images/hero-v3/slide-03-big10-norm.png',
    alt: {
      id: 'Cuplikan laporan hasil Tes Kepribadian Big 10 Attentive',
      en: 'Big 10 Personality Test report excerpt against normative reference',
    },
  },
  'scientific-brief': {
    src: '/images/hero-v3/slide-04-brief-main.png',
    alt: {
      id: 'Cuplikan ringkasan riset ilmiah bulanan Attentive',
      en: 'Attentive Monthly Scientific Brief excerpt',
    },
  },
  'wisdom-ella': {
    src: '/images/hero-v3/slide-05-ella-portrait.jpg',
    alt: {
      id: 'Gisella Tani Pratiwi (Ella), M.Psi., Psikolog',
      en: 'Gisella Tani Pratiwi (Ella), M.Psi., Psikolog portrait',
    },
  },
}

export const DEFAULT_HERO_SLIDES: HeroSlideItem[] = [
  {
    id: 'hero-slide-1',
    visible: true,
    layout: 'practice',
    tabLabel: { id: 'Praktik kami', en: 'Our practice' },
    tag: { id: 'BIRO PSIKOLOGI KLINIS · BERIZIN RESMI', en: 'LICENSED CLINICAL PSYCHOLOGY BUREAU' },
    headline: {
      id: 'Biro Psikologi Klinis & Konseling **Profesional Berizin Resmi.**',
      en: 'Licensed Clinical Psychology Bureau & **Professional Counseling.**',
    },
    description: {
      id: 'Konsultasi tatap muka langsung di Jakarta, BSD, dan Malang, atau sesi daring privat bersama psikolog berlisensi SIP resmi.',
      en: 'Private in-person consultations in Jakarta, BSD, and Malang, or online video counseling with licensed psychologists.',
    },
    location: {
      id: 'Jakarta · BSD · Malang · Konseling video online',
      en: 'Jakarta · BSD · Malang · Online video counseling',
    },
    primaryCta: { id: 'Jadwalkan konsultasi', en: 'Book consultation' },
    primaryCtaUrl: 'https://attentiveid.com/booking',
    secondaryCta: { id: 'Lihat layanan', en: 'Explore services' },
    secondaryCtaUrl: '/psychologists',
  },
  {
    id: 'hero-slide-2',
    visible: true,
    layout: 'pet-garden',
    tabLabel: { id: 'Taman & anabul', en: 'Pet garden' },
    tag: { id: 'RUMAH KAMI · TAMAN ANABUL', en: 'HOME · PET GARDEN' },
    headline: {
      id: 'Masuk saja. Anggap seperti **rumah sendiri.**',
      en: 'Come in. Make yourself **at home.**',
    },
    description: {
      id: 'Sudut hijau yang tenang, secangkir teh hangat, dan beberapa kucing penghuni yang suka menemanimu selagi menunggu. Tanpa perlu berpura-pura, tanpa terburu-buru.',
      en: 'Green corners, a cup of tea, and a few resident cats who like to keep you company while you wait. Nothing to perform, nothing to rush.',
    },
    note: {
      id: 'Alergi atau kurang nyaman dengan kucing? Beri tahu admin sebelum berkunjung.',
      en: 'Allergic or not a cat person? Tell our admin before you visit.',
    },
    primaryCta: { id: 'Lihat ruang kami', en: 'See our space' },
    primaryCtaUrl: '#locations',
    secondaryCta: { id: 'Jadwalkan sesi', en: 'Book a session' },
    secondaryCtaUrl: 'https://attentiveid.com/booking',
  },
  {
    id: 'hero-slide-3',
    visible: true,
    layout: 'big10',
    tabLabel: { id: 'Big 10 + sesi gratis', en: 'Free Big 10 + session' },
    tag: { id: 'GRATIS · BIG 10 + SESI PERTAMA', en: 'FREE · BIG 10 + FIRST SESSION' },
    headline: {
      id: 'Kenali kepribadianmu. **Lalu ceritakan bersama.**',
      en: 'See your personality. **Then talk it through.**',
    },
    description: {
      id: 'Ikuti Tes Kepribadian Big 10 secara gratis. Lalu bawa hasilnya ke sesi pertama gratis bersama psikolog yang kami rekomendasikan sesuai kepribadian dan kebutuhanmu.',
      en: 'Take the Big 10 Personality Test for free. Then bring your results to a free first session with a psychologist we recommend for your personality and what you need.',
    },
    steps: [
      { id: 'Ikuti Tes Big 10', en: 'Take the Big 10' },
      { id: 'Dapatkan Tipe Attentive', en: 'Get your Attentive Type' },
      { id: 'Temui psikolog yang cocok', en: 'Meet your matched psychologist' },
    ],
    primaryCta: { id: 'Ikuti Big 10', en: 'Take the Big 10' },
    primaryCtaUrl: 'https://big10.attentiveid.com/',
    secondaryCta: { id: 'Klaim sesi pertamamu', en: 'Claim your first session' },
    secondaryCtaUrl: 'https://free-session.attentiveid.com',
  },
  {
    id: 'hero-slide-4',
    visible: true,
    layout: 'scientific-brief',
    tabLabel: { id: 'Ringkasan riset', en: 'Scientific brief' },
    tag: { id: 'RINGKASAN ILMIAH BULANAN', en: 'MONTHLY SCIENTIFIC BRIEF' },
    headline: {
      id: 'Riset ilmiah, **lebih mudah dicerna.**',
      en: 'Research, **made readable.**',
    },
    description: {
      id: 'Setiap bulan, kami merangkum literatur terkini dan riset akademik internasional yang kami lakukan menjadi satu ringkasan yang mudah dibaca serta praktis untuk keseharianmu.',
      en: 'Every month, we turn the literature we read and the international academic research we conduct into one brief: easy to read, and practical for your everyday life.',
    },
    chips: ['Sep · Being Liked', 'Nov · More Than Mine', 'Dec · How We Hold On'],
    primaryCta: { id: 'Baca brief terbaru', en: 'Read the latest brief' },
    primaryCtaUrl: '/sci-brief',
    secondaryCta: { id: 'Semua brief', en: 'All briefs' },
    secondaryCtaUrl: '/sci-brief',
  },
  {
    id: 'hero-slide-5',
    visible: true,
    layout: 'wisdom-ella',
    tabLabel: { id: 'Kenali Ella', en: 'Meet Ella' },
    tag: { id: 'WISDOM · PSIKOLOG PRINSIPAL', en: 'WISDOM · PRINCIPAL PSYCHOLOGIST' },
    headline: {
      id: 'Pendamping tenang untuk **cerita yang berat.**',
      en: 'Steady hands for **hard stories.**',
    },
    description: {
      id: 'Kenali Gisella Tani Pratiwi (Ella), M.Psi., Psikolog, Psikolog Prinsipal kami. Ia mendampingi remaja, dewasa muda, dan orang tua dalam pemulihan trauma serta regulasi emosi dengan pendekatan hangat dan trauma-informed.',
      en: 'Meet Gisella Tani Pratiwi (Ella), M.Psi., Psikolog, our Principal Psychologist. She supports adolescents, young adults, and parents through trauma recovery and emotional regulation, with a warm, trauma-informed approach.',
    },
    primaryCta: { id: 'Kenali Ella', en: 'Get to know Ella' },
    primaryCtaUrl: '/psychologists/gisella',
    secondaryCta: { id: 'Konsultasi dengan Ella', en: 'Book with Ella' },
    secondaryCtaUrl: 'https://attentiveid.com/booking',
  },
]

export function getDefaultHeroSlideItems(): HeroSlideItem[] {
  return DEFAULT_HERO_SLIDES.map((slide) => structuredClone(slide))
}

export function normalizeMediaReference(ref?: string | null): string | null {
  if (!ref) return null
  return ref.startsWith('/') || ref.startsWith('http') ? ref : `/${ref}`
}

/** A design's name without the "Slide n" of the built-in slide it comes from. */
export const heroDesignName = (layout: HeroSlideLayout) => HERO_SLIDE_LAYOUT_LABELS[layout].replace(/^Slide \d+ · /, '')

/** A new slide in one of the five designs. It starts hidden, so nothing unfinished reaches the homepage. */
export function newHeroSlide(layout: HeroSlideLayout, existing: readonly HeroSlideItem[]): HeroSlideItem {
  const base = DEFAULT_HERO_SLIDES.find((slide) => slide.layout === layout) ?? DEFAULT_HERO_SLIDES[0]!
  const used = new Set(existing.map((slide) => slide.id))
  let number = existing.length + 1
  while (used.has(`hero-slide-extra-${number}`)) number += 1
  return { ...structuredClone(base), id: `hero-slide-extra-${number}`, layout, visible: false }
}

export const DEFAULT_HERO_SLIDE_IDS = new Set(DEFAULT_HERO_SLIDES.map((slide) => slide.id))

export function isBuiltInHeroSlide(slide: { id: string }): boolean {
  return DEFAULT_HERO_SLIDE_IDS.has(slide.id)
}

/** Move a slide from `fromIndex` to `toIndex`, returning a new array without mutating the input. */
export function reorderHeroSlideItems(
  slides: readonly HeroSlideItem[],
  fromIndex: number,
  toIndex: number
): HeroSlideItem[] {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= slides.length ||
    toIndex >= slides.length
  ) {
    return [...slides]
  }
  const next = [...slides]
  const [moved] = next.splice(fromIndex, 1)
  next.splice(toIndex, 0, moved)
  return next
}

/** Merge persisted CMS slideItems onto the canonical 5 v3 slides; preserves staff reordering and added slides. */
export function buildMergedHeroSlideItems(
  heroSection?: Partial<Extract<LandingContentMutation['sections'][number], { key: 'hero' }>> | null
): HeroSlideItem[] {
  const customSlides = heroSection?.slideItems
  const count = Math.max(DEFAULT_HERO_SLIDES.length, Math.min(customSlides?.length ?? 0, HERO_SLIDES_MAX))
  const usedIds = new Set((customSlides ?? []).map((slide) => slide?.id).filter((id): id is string => Boolean(id)))
  const usedLayouts = new Set(
    (customSlides ?? []).map((slide) => slide?.layout).filter((layout): layout is HeroSlideLayout => Boolean(layout))
  )
  const remainingDefaults = DEFAULT_HERO_SLIDES.filter(
    (slide) => !usedIds.has(slide.id) && (!slide.layout || !usedLayouts.has(slide.layout))
  )
  let nextFallbackDefault = 0

  return Array.from({ length: count }, (_, index) => {
    const saved = customSlides?.[index]
    // Match persisted slides by id or layout so reordered slides keep their own defaults instead of positional defaults.
    const base = saved
      ? (DEFAULT_HERO_SLIDES.find((slide) => slide.id === saved.id)
        ?? DEFAULT_HERO_SLIDES.find((slide) => slide.layout === saved.layout)
        ?? DEFAULT_HERO_SLIDES[index]
        ?? DEFAULT_HERO_SLIDES[0]!)
      : (remainingDefaults[nextFallbackDefault++]
        ?? DEFAULT_HERO_SLIDES[index]
        ?? DEFAULT_HERO_SLIDES[0]!)

    const merged: HeroSlideItem = {
      ...structuredClone(base),
      ...(saved ? structuredClone(saved) : {}),
      id: saved?.id || base.id,
      layout: saved?.layout || base.layout,
      visible: saved?.visible !== undefined ? saved.visible : true,
    }

    if (index === 0 && heroSection) {
      merged.headline = saved?.headline || heroSection.headline || merged.headline
      merged.description = saved?.description || heroSection.description || merged.description
      merged.primaryCta = saved?.primaryCta || heroSection.primaryCta || merged.primaryCta
      merged.secondaryCta = saved?.secondaryCta || heroSection.secondaryCta || merged.secondaryCta
      if (saved?.primaryCtaUrl === undefined && heroSection.primaryCtaUrl !== undefined) {
        merged.primaryCtaUrl = heroSection.primaryCtaUrl
      }
      if (saved?.secondaryCtaUrl === undefined && heroSection.secondaryCtaUrl !== undefined) {
        merged.secondaryCtaUrl = heroSection.secondaryCtaUrl
      }
      if (!saved?.media && heroSection.media && (!saved || saved.id === DEFAULT_HERO_SLIDES[0]?.id)) {
        merged.media = heroSection.media
      }
    }

    return merged
  })
}

/** The Scientific Brief slide used to point at /articles; saved content may still say so. */
const legacyBriefUrl = (layout: HeroSlideLayout, url: string | undefined) =>
  layout === 'scientific-brief' && (!url || url === '/articles') ? '/sci-brief' : (url ?? '')

export function resolveHeroSlides(
  heroSection: Partial<Extract<LandingContentMutation['sections'][number], { key: 'hero' }>> | undefined | null,
  locale: HeroLocale
): ResolvedHeroSlide[] {
  const merged = buildMergedHeroSlideItems(heroSection)

  return merged.map((item, index) => {
    const defaultForItem = DEFAULT_HERO_SLIDES.find((slide) => slide.id === item.id)
      ?? DEFAULT_HERO_SLIDES.find((slide) => slide.layout === item.layout)
      ?? DEFAULT_HERO_SLIDES[index]
    const layout = item.layout || defaultForItem?.layout || 'practice'
    const fallbackMedia = DEFAULT_SLIDE_IMAGES[layout]
    const media = (locale === 'en' && item.mediaEn) || item.media
    const customRef = normalizeMediaReference(media?.reference)
    const overrides = new Map((item.elements ?? []).map((element) => [element.key, element]))
    const texts: Record<string, string> = {}
    const images: Record<string, string> = {}
    const imageDimensions: Record<string, { width?: number; height?: number }> = {}
    for (const element of HERO_ELEMENTS[layout]) {
      const override = overrides.get(element.key)
      if (element.kind === 'text') texts[element.key] = override?.text?.[locale] || element.text?.[locale] || ''
      if (element.kind === 'image') {
        images[element.key] = normalizeMediaReference(override?.media?.reference) || element.src || ''
        if (override?.media && (override.media.width !== undefined || override.media.height !== undefined)) {
          imageDimensions[element.key] = { width: override.media.width, height: override.media.height }
        }
      }
    }
    const imageSrc = customRef || fallbackMedia.src

    return {
      index,
      id: item.id,
      visible: item.visible !== false,
      layout,
      tabLabel: item.tabLabel?.[locale] || item.tabLabel?.id || defaultForItem?.tabLabel?.[locale] || '',
      tag: item.tag?.[locale] || item.tag?.id || '',
      headline: item.headline?.[locale] || item.headline?.id || '',
      description: item.description?.[locale] || item.description?.id || '',
      location: item.location?.[locale] || item.location?.id || item.location?.en,
      note: item.note?.[locale] || item.note?.id || item.note?.en,
      detailIcon: item.detailIcon ?? getDefaultDetailIcon(layout),
      pillIcon: item.pillIcon ?? getDefaultPillIcon(),
      steps: item.steps?.map((s) => s[locale] || s.id || s.en),
      chips: item.chips,
      primaryCta: item.primaryCta?.[locale] || item.primaryCta?.id || '',
      primaryCtaUrl: legacyBriefUrl(layout, item.primaryCtaUrl),
      secondaryCta: item.secondaryCta?.[locale] || item.secondaryCta?.id || '',
      secondaryCtaUrl: legacyBriefUrl(layout, item.secondaryCtaUrl),
      imageSrc,
      imageAlt: media?.alt?.[locale] || fallbackMedia.alt[locale],
      isVideo: isVideoMediaReference(imageSrc),
      hasCustomMedia: Boolean(customRef),
      imageWidth: media?.width,
      imageHeight: media?.height,
      hidden: (item.elements ?? []).filter((element) => element.hidden).map((element) => element.key),
      texts,
      images,
      imageDimensions,
    }
  })
}

export function getHeroStepsGridLayout(stepCount: number) {
  const colCount = stepCount === 1 ? 1 : stepCount === 2 || stepCount === 4 ? 2 : 3
  const gridColsClass = colCount === 1 ? 'sm:grid-cols-1' : colCount === 2 ? 'sm:grid-cols-2' : 'sm:grid-cols-3'
  return { colCount, gridColsClass }
}
