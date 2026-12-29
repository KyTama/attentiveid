import { Type, type Static } from '@sinclair/typebox'
import { Value } from '@sinclair/typebox/value'

export const CONTENT_LOCALES = ['id', 'en'] as const

export const LANDING_SECTION_ORDER = [
  'hero',
  'supportExplorer',
  'carePromise',
  'featuredPsychologists',
  'careJourney',
  'clientStories',
  'consultationReassurance',
  'frequentlyAskedQuestions',
  'closingInvitation',
  'ourLocations',
] as const

export type LandingSectionKey = typeof LANDING_SECTION_ORDER[number]

export const LandingSectionKeySchema = Type.Union([
  Type.Literal('hero'),
  Type.Literal('supportExplorer'),
  Type.Literal('carePromise'),
  Type.Literal('featuredPsychologists'),
  Type.Literal('careJourney'),
  Type.Literal('clientStories'),
  Type.Literal('consultationReassurance'),
  Type.Literal('frequentlyAskedQuestions'),
  Type.Literal('closingInvitation'),
  Type.Literal('ourLocations'),
])

/** Default public homepage render order (places ourLocations right after consultationReassurance). */
export const DEFAULT_LANDING_SECTION_ORDER: readonly LandingSectionKey[] = [
  'hero',
  'supportExplorer',
  'carePromise',
  'featuredPsychologists',
  'careJourney',
  'clientStories',
  'consultationReassurance',
  'ourLocations',
  'frequentlyAskedQuestions',
  'closingInvitation',
] as const

const LANDING_SECTION_KEY_SET = new Set<string>(LANDING_SECTION_ORDER)

export const resolveLandingSectionOrder = (
  content?: { sectionOrder?: readonly string[] } | null,
): LandingSectionKey[] => {
  const seen = new Set<LandingSectionKey>()
  const resolved: LandingSectionKey[] = []

  if (Array.isArray(content?.sectionOrder)) {
    for (const rawKey of content.sectionOrder) {
      if (typeof rawKey === 'string' && LANDING_SECTION_KEY_SET.has(rawKey)) {
        const key = rawKey as LandingSectionKey
        if (!seen.has(key)) {
          seen.add(key)
          resolved.push(key)
        }
      }
    }
  }

  for (const key of DEFAULT_LANDING_SECTION_ORDER) {
    if (!seen.has(key)) {
      seen.add(key)
      resolved.push(key)
    }
  }

  return resolved
}

export const OUR_LOCATIONS_BOUNDS = {
  branches: { min: 1, max: 8 },
  reassurance: { min: 1, max: 4 },
} as const

export const LANDING_REPEATER_BOUNDS = {
  hero: { min: 3, max: 4 },
  supportExplorer: { min: 3, max: 6 },
  carePromise: { min: 3, max: 4 },
  careJourney: { min: 3, max: 5 },
  /** The maximum is a safety bound, not a product limit: the homepage shows `homepageCount` of them. */
  clientStories: { min: 3, max: 500 },
  frequentlyAskedQuestions: { min: 3, max: 10 },
} as const

export const PSYCHOLOGIST_LIFECYCLE_STATES = ['draft', 'active', 'inactive', 'archived'] as const
export const ARTICLE_LIFECYCLE_STATES = ['draft', 'published', 'unpublished', 'archived'] as const
export const ARTICLE_REVISION_STATES = ['draft', 'inReview', 'approved', 'rejected'] as const
export const MEDIA_LIFECYCLE_STATES = ['active', 'orphaned', 'deleted'] as const
export const LANDING_IMAGE_MAX_BYTES = 5 * 1024 * 1024
export const HIGHLIGHT_VIDEO_MAX_BYTES = 16 * 1024 * 1024
export const HIGHLIGHT_VIDEO_SOFT_WARN_BYTES = 10 * 1024 * 1024
export const HIGHLIGHT_VIDEO_MAX_DURATION_SECONDS = 30
export const HIGHLIGHT_ALLOWED_IMAGE_MIMES = ['image/webp', 'image/png', 'image/jpeg'] as const
export const HIGHLIGHT_ALLOWED_VIDEO_MIMES = ['video/mp4', 'video/webm'] as const

export const isVideoMediaReference = (reference?: string | null): boolean => {
  if (!reference || typeof reference !== 'string') return false
  return /\.(mp4|webm)(?:[?#].*)?$/i.test(reference.trim())
}

export const inferMediaMimeType = (
  reference?: string | null,
): 'video/mp4' | 'video/webm' | 'image/png' | 'image/jpeg' | 'image/webp' => {
  const clean = (reference ?? '').trim().split(/[?#]/)[0]?.toLowerCase() ?? ''
  if (clean.endsWith('.mp4')) return 'video/mp4'
  if (clean.endsWith('.webm')) return 'video/webm'
  if (clean.endsWith('.png')) return 'image/png'
  if (clean.endsWith('.jpg') || clean.endsWith('.jpeg')) return 'image/jpeg'
  return 'image/webp'
}
export const PSYCHOLOGIST_SUPPORT_AREAS = ['adultClinical', 'childAdolescent', 'educational', 'psychologyScientist'] as const
export const PSYCHOLOGIST_TIERS = ['principal', 'senior', 'senior_mid', 'mid', 'consultant'] as const
export type PsychologistTier = typeof PSYCHOLOGIST_TIERS[number]
export const PRACTICE_BRANCHES = ['tbi', 'bsd', 'malang', 'online_only', 'multiple'] as const
export type PracticeBranch = typeof PRACTICE_BRANCHES[number]
export const USER_ROLES = ['superadmin', 'admin', 'psychologist', 'custom'] as const
export const USER_STATUSES = ['active', 'inactive', 'suspended'] as const


const IdentifierSchema = Type.String({ minLength: 1, maxLength: 128, pattern: '^[A-Za-z0-9][A-Za-z0-9._-]*$' })
const SlugSchema = Type.String({ minLength: 1, maxLength: 160, pattern: '^[a-z0-9]+(?:-[a-z0-9]+)*$' })
const NonEmptyTextSchema = Type.String({ minLength: 1, maxLength: 20_000 })
const TimestampSchema = Type.String({ minLength: 1, maxLength: 64 })
const NullableIdentifierSchema = Type.Union([IdentifierSchema, Type.Null()])
const NullableTimestampSchema = Type.Union([TimestampSchema, Type.Null()])

export const LocalizedTextSchema = Type.Object({
  id: NonEmptyTextSchema,
  en: NonEmptyTextSchema,
}, { additionalProperties: false })

export const LandingMediaSchema = Type.Object({
  reference: Type.String({ minLength: 1, maxLength: 2_048 }),
  width: Type.Optional(Type.Integer({ minimum: 1 })),
  height: Type.Optional(Type.Integer({ minimum: 1 })),
  alt: Type.Optional(LocalizedTextSchema),
}, { additionalProperties: false })

export const LandingItemSchema = Type.Object({
  id: IdentifierSchema,
  position: Type.Integer({ minimum: 0 }),
  title: LocalizedTextSchema,
  description: LocalizedTextSchema,
  media: Type.Optional(LandingMediaSchema),
}, { additionalProperties: false })

const sectionCopyProperties = {
  visible: Type.Boolean(),
  eyebrow: Type.Optional(LocalizedTextSchema),
  headline: LocalizedTextSchema,
  description: LocalizedTextSchema,
  media: Type.Optional(LandingMediaSchema),
}

export const HeroSlideLayoutSchema = Type.Union([
  Type.Literal('practice'),
  Type.Literal('pet-garden'),
  Type.Literal('big10'),
  Type.Literal('scientific-brief'),
  Type.Literal('wisdom-ella'),
])

/** Pictures a slide part may point to: files of this site only, never another address. */
const SiteMediaSchema = Type.Object({
  reference: Type.String({ minLength: 1, maxLength: 2_048, pattern: '^/?(media|images)/(?!.*\\.\\.)[A-Za-z0-9._/-]+$' }),
  width: Type.Optional(Type.Integer({ minimum: 1 })),
  height: Type.Optional(Type.Integer({ minimum: 1 })),
  alt: Type.Optional(LocalizedTextSchema),
}, { additionalProperties: false })

/** Own wording of a part. A blank language means "the built-in wording" and is kept blank. */
const HeroElementTextSchema = Type.Object({
  id: Type.String({ maxLength: 2_000 }),
  en: Type.String({ maxLength: 2_000 }),
}, { additionalProperties: false })

/** One changed part of a hero slide: hidden, reworded or with another picture. Keys are defined by the website per layout. */
export const HeroElementOverrideSchema = Type.Object({
  key: IdentifierSchema,
  hidden: Type.Optional(Type.Boolean()),
  text: Type.Optional(HeroElementTextSchema),
  media: Type.Optional(SiteMediaSchema),
}, { additionalProperties: false })

/** The five built-in highlight slides, plus any that staff add. */
export const HERO_SLIDES_MAX = 10

export const HERO_SLIDE_ICONS = [
  'none',
  'map-pin',
  'paw-print',
  'clock',
  'timer',
  'clipboard-check',
  'list-checks',
  'file-text',
  'sparkles',
  'calendar',
  'shield-check',
  'lock',
  'heart',
  'heart-handshake',
  'smile',
  'brain',
  'lightbulb',
  'sun',
  'moon',
  'leaf',
  'flower-2',
  'coffee',
  'home',
  'building-2',
  'cat',
  'dog',
  'star',
  'award',
  'graduation-cap',
  'book-open',
  'compass',
  'target',
  'zap',
  'flame',
  'info',
  'help-circle',
  'check-circle',
  'badge-check',
  'thumbs-up',
  'gift',
  'ticket',
  'tag',
  'megaphone',
  'bell',
  'users',
  'user-check',
  'message-circle',
  'phone',
  'mail',
  'video',
  'globe',
  'link-2',
  'trending-up',
  'bar-chart-3',
  'layers',
  'bookmark',
] as const

export const HeroSlideIconSchema = Type.Union([
  Type.Literal('none'),
  Type.Literal('map-pin'),
  Type.Literal('paw-print'),
  Type.Literal('clock'),
  Type.Literal('timer'),
  Type.Literal('clipboard-check'),
  Type.Literal('list-checks'),
  Type.Literal('file-text'),
  Type.Literal('sparkles'),
  Type.Literal('calendar'),
  Type.Literal('shield-check'),
  Type.Literal('lock'),
  Type.Literal('heart'),
  Type.Literal('heart-handshake'),
  Type.Literal('smile'),
  Type.Literal('brain'),
  Type.Literal('lightbulb'),
  Type.Literal('sun'),
  Type.Literal('moon'),
  Type.Literal('leaf'),
  Type.Literal('flower-2'),
  Type.Literal('coffee'),
  Type.Literal('home'),
  Type.Literal('building-2'),
  Type.Literal('cat'),
  Type.Literal('dog'),
  Type.Literal('star'),
  Type.Literal('award'),
  Type.Literal('graduation-cap'),
  Type.Literal('book-open'),
  Type.Literal('compass'),
  Type.Literal('target'),
  Type.Literal('zap'),
  Type.Literal('flame'),
  Type.Literal('info'),
  Type.Literal('help-circle'),
  Type.Literal('check-circle'),
  Type.Literal('badge-check'),
  Type.Literal('thumbs-up'),
  Type.Literal('gift'),
  Type.Literal('ticket'),
  Type.Literal('tag'),
  Type.Literal('megaphone'),
  Type.Literal('bell'),
  Type.Literal('users'),
  Type.Literal('user-check'),
  Type.Literal('message-circle'),
  Type.Literal('phone'),
  Type.Literal('mail'),
  Type.Literal('video'),
  Type.Literal('globe'),
  Type.Literal('link-2'),
  Type.Literal('trending-up'),
  Type.Literal('bar-chart-3'),
  Type.Literal('layers'),
  Type.Literal('bookmark'),
])

export const HeroSlideItemSchema = Type.Object({
  id: IdentifierSchema,
  visible: Type.Optional(Type.Boolean()),
  layout: Type.Optional(HeroSlideLayoutSchema),
  tabLabel: Type.Optional(LocalizedTextSchema),
  tag: LocalizedTextSchema,
  headline: LocalizedTextSchema,
  description: LocalizedTextSchema,
  location: Type.Optional(LocalizedTextSchema),
  note: Type.Optional(LocalizedTextSchema),
  detailIcon: Type.Optional(HeroSlideIconSchema),
  pillIcon: Type.Optional(HeroSlideIconSchema),
  steps: Type.Optional(Type.Array(LocalizedTextSchema, { minItems: 0, maxItems: 5 })),
  chips: Type.Optional(Type.Array(Type.String({ minLength: 1, maxLength: 80 }), { minItems: 0, maxItems: 6 })),
  primaryCta: LocalizedTextSchema,
  primaryCtaUrl: Type.Optional(Type.String({ maxLength: 2_048 })),
  secondaryCta: LocalizedTextSchema,
  secondaryCtaUrl: Type.Optional(Type.String({ maxLength: 2_048 })),
  media: Type.Optional(LandingMediaSchema),
  /** The photo shown on the English site; without it the English site shows `media` too. */
  mediaEn: Type.Optional(SiteMediaSchema),
  elements: Type.Optional(Type.Array(HeroElementOverrideSchema, { maxItems: 60 })),
}, { additionalProperties: false })

export const HeroCampaignThemeSchema = Type.Union([
  Type.Literal('gold'),
  Type.Literal('navy'),
  Type.Literal('blue'),
  Type.Literal('emerald'),
])

export const HeroCampaignIconSchema = Type.Union([
  Type.Literal('gift'),
  Type.Literal('calendar'),
  Type.Literal('clipboard'),
  Type.Literal('sparkles'),
  Type.Literal('shield'),
  Type.Literal('message'),
])

export const HeroCampaignItemSchema = Type.Object({
  id: IdentifierSchema,
  visible: Type.Optional(Type.Boolean()),
  theme: Type.Optional(HeroCampaignThemeSchema),
  icon: Type.Optional(HeroCampaignIconSchema),
  badge: LocalizedTextSchema,
  title: LocalizedTextSchema,
  description: LocalizedTextSchema,
  cta: LocalizedTextSchema,
  url: Type.Optional(Type.String({ maxLength: 2_048 })),
}, { additionalProperties: false })

export const HeroCampaignsSchema = Type.Object({
  visible: Type.Optional(Type.Boolean()),
  showFloatingDock: Type.Optional(Type.Boolean()),
  eyebrow: LocalizedTextSchema,
  description: LocalizedTextSchema,
  cards: Type.Array(HeroCampaignItemSchema, { minItems: 0, maxItems: 6 }),
}, { additionalProperties: false })

export const HeroSectionSchema = Type.Object({
  key: Type.Literal('hero'),
  ...sectionCopyProperties,
  primaryCta: LocalizedTextSchema,
  primaryCtaUrl: Type.Optional(Type.String({ maxLength: 2_048 })),
  secondaryCta: LocalizedTextSchema,
  secondaryCtaUrl: Type.Optional(Type.String({ maxLength: 2_048 })),
  slides: Type.Optional(Type.Array(LandingMediaSchema, { minItems: 1, maxItems: 10 })),
  slideItems: Type.Optional(Type.Array(HeroSlideItemSchema, { minItems: 1, maxItems: HERO_SLIDES_MAX })),
  campaigns: Type.Optional(HeroCampaignsSchema),
  items: Type.Array(LandingItemSchema, {
    minItems: LANDING_REPEATER_BOUNDS.hero.min,
    maxItems: LANDING_REPEATER_BOUNDS.hero.max,
  }),
}, { additionalProperties: false })

export const SupportExplorerItemSchema = Type.Object({
  ...LandingItemSchema.properties,
  actionUrl: Type.Optional(Type.String({ maxLength: 2_048 })),
}, { additionalProperties: false })

export const SupportExplorerSectionSchema = Type.Object({
  key: Type.Literal('supportExplorer'),
  ...sectionCopyProperties,
  actionLabel: Type.Optional(LocalizedTextSchema),
  items: Type.Array(SupportExplorerItemSchema, {
    minItems: LANDING_REPEATER_BOUNDS.supportExplorer.min,
    maxItems: LANDING_REPEATER_BOUNDS.supportExplorer.max,
  }),
}, { additionalProperties: false })

export const CarePromiseSectionSchema = Type.Object({
  key: Type.Literal('carePromise'),
  ...sectionCopyProperties,
  items: Type.Array(LandingItemSchema, {
    minItems: LANDING_REPEATER_BOUNDS.carePromise.min,
    maxItems: LANDING_REPEATER_BOUNDS.carePromise.max,
  }),
}, { additionalProperties: false })

export const FeaturedPsychologistsSectionSchema = Type.Object({
  key: Type.Literal('featuredPsychologists'),
  ...sectionCopyProperties,
  viewAllLabel: Type.Optional(LocalizedTextSchema),
  viewAllUrl: Type.Optional(Type.String({ maxLength: 2_048 })),
}, { additionalProperties: false })

export const CareJourneyItemSchema = Type.Object({
  ...LandingItemSchema.properties,
  points: Type.Optional(Type.Array(LocalizedTextSchema, { minItems: 0, maxItems: 6 })),
}, { additionalProperties: false })

export const CareJourneySectionSchema = Type.Object({
  key: Type.Literal('careJourney'),
  ...sectionCopyProperties,
  stepLabel: Type.Optional(LocalizedTextSchema),
  items: Type.Array(CareJourneyItemSchema, {
    minItems: LANDING_REPEATER_BOUNDS.careJourney.min,
    maxItems: LANDING_REPEATER_BOUNDS.careJourney.max,
  }),
}, { additionalProperties: false })

export const TESTIMONIALS_HOMEPAGE_DEFAULT = 24
export const TESTIMONIALS_HOMEPAGE_MAX = 60

/** A short fingerprint of a testimonial's own words (FNV-1a), which stays the same through saves and reordering. */
export const testimonialKey = (item: { title: { id: string }; description: { id: string } }): string => {
  let hash = 0x811c9dc5
  for (const char of `${item.title.id.trim()}
${item.description.id.trim()}`) {
    hash = Math.imul(hash ^ char.codePointAt(0)!, 0x01000193) >>> 0
  }
  return hash.toString(16).padStart(8, '0')
}

/** Which testimonials the homepage shows: the first `homepageCount` (in list order) that are not hidden. */
const TestimonialDisplaySchema = Type.Object({
  homepageCount: Type.Integer({ minimum: 3, maximum: TESTIMONIALS_HOMEPAGE_MAX }),
  /** `testimonialKey` of each hidden one. Not ids: the database gives items new ids on every save. */
  hiddenKeys: Type.Array(Type.String({ minLength: 1, maxLength: 16 }), { maxItems: 500 }),
}, { additionalProperties: false })

export const ClientStoriesSectionSchema = Type.Object({
  key: Type.Literal('clientStories'),
  ...sectionCopyProperties,
  display: Type.Optional(TestimonialDisplaySchema),
  reviewPrompt: Type.Optional(LocalizedTextSchema),
  googleRatingLabel: Type.Optional(LocalizedTextSchema),
  googleActionLabel: Type.Optional(LocalizedTextSchema),
  googleActionUrl: Type.Optional(Type.String({ maxLength: 2_048 })),
  items: Type.Array(LandingItemSchema, {
    // No minimum here: visitors receive only the shown testimonials, which may be fewer than the editor asks to keep.
    minItems: 0,
    maxItems: LANDING_REPEATER_BOUNDS.clientStories.max,
  }),
}, { additionalProperties: false })

export const ConsultationReassuranceSectionSchema = Type.Object({
  key: Type.Literal('consultationReassurance'),
  ...sectionCopyProperties,
  sessionLabel: LocalizedTextSchema,
  price: LocalizedTextSchema,
  priceUnit: LocalizedTextSchema,
  primaryCta: LocalizedTextSchema,
  primaryCtaUrl: Type.Optional(Type.String({ maxLength: 2_048 })),
  included: Type.Optional(Type.Array(LocalizedTextSchema, { minItems: 1, maxItems: 8 })),
  onlineTitle: Type.Optional(LocalizedTextSchema),
  onlineDescription: Type.Optional(LocalizedTextSchema),
  offlineTitle: Type.Optional(LocalizedTextSchema),
  offlineDescription: Type.Optional(LocalizedTextSchema),
  imageCaption: Type.Optional(LocalizedTextSchema),
}, { additionalProperties: false })

export const FrequentlyAskedQuestionsSectionSchema = Type.Object({
  key: Type.Literal('frequentlyAskedQuestions'),
  ...sectionCopyProperties,
  items: Type.Array(LandingItemSchema, {
    minItems: LANDING_REPEATER_BOUNDS.frequentlyAskedQuestions.min,
    maxItems: LANDING_REPEATER_BOUNDS.frequentlyAskedQuestions.max,
  }),
}, { additionalProperties: false })

export const ClosingInvitationSectionSchema = Type.Object({
  key: Type.Literal('closingInvitation'),
  ...sectionCopyProperties,
  bookingCta: Type.Optional(LocalizedTextSchema),
  bookingCtaUrl: Type.Optional(Type.String({ maxLength: 2_048 })),
  primaryCta: LocalizedTextSchema,
  primaryCtaUrl: Type.Optional(Type.String({ maxLength: 2_048 })),
  contact: LocalizedTextSchema,
  contactUrl: Type.Optional(Type.String({ maxLength: 2_048 })),
}, { additionalProperties: false })

export const LandingLocationBranchSchema = Type.Object({
  id: IdentifierSchema,
  position: Type.Integer({ minimum: 0 }),
  visible: Type.Optional(Type.Boolean()),
  status: Type.Union([Type.Literal('active'), Type.Literal('opening_soon')]),
  badge: LocalizedTextSchema,
  city: LocalizedTextSchema,
  name: LocalizedTextSchema,
  description: LocalizedTextSchema,
  address: LocalizedTextSchema,
  mapsUrl: Type.Optional(Type.String({ maxLength: 2_048 })),
  highlights: Type.Array(LocalizedTextSchema, { minItems: 0, maxItems: 6 }),
  ctaLabel: Type.Optional(LocalizedTextSchema),
  ctaUrl: Type.Optional(Type.String({ maxLength: 2_048 })),
  media: Type.Optional(LandingMediaSchema),
}, { additionalProperties: false })

export const OurLocationsSectionSchema = Type.Object({
  key: Type.Literal('ourLocations'),
  ...sectionCopyProperties,
  addressLabel: Type.Optional(LocalizedTextSchema),
  openMapsLabel: Type.Optional(LocalizedTextSchema),
  branches: Type.Array(LandingLocationBranchSchema, {
    minItems: OUR_LOCATIONS_BOUNDS.branches.min,
    maxItems: OUR_LOCATIONS_BOUNDS.branches.max,
  }),
  reassurance: Type.Array(LandingItemSchema, {
    minItems: OUR_LOCATIONS_BOUNDS.reassurance.min,
    maxItems: OUR_LOCATIONS_BOUNDS.reassurance.max,
  }),
}, { additionalProperties: false })

export const LandingContentMutationSchema = Type.Object({
  sections: Type.Tuple([
    HeroSectionSchema,
    SupportExplorerSectionSchema,
    CarePromiseSectionSchema,
    FeaturedPsychologistsSectionSchema,
    CareJourneySectionSchema,
    ClientStoriesSectionSchema,
    ConsultationReassuranceSectionSchema,
    FrequentlyAskedQuestionsSectionSchema,
    ClosingInvitationSectionSchema,
    OurLocationsSectionSchema,
  ]),
  sectionOrder: Type.Optional(Type.Array(LandingSectionKeySchema, {
    minItems: LANDING_SECTION_ORDER.length,
    maxItems: LANDING_SECTION_ORDER.length,
  })),
}, { additionalProperties: false })

export const LandingAggregateStateSchema = Type.Object({
  id: IdentifierSchema,
  activeDraftRevisionId: NullableIdentifierSchema,
  publishedRevisionId: NullableIdentifierSchema,
}, { additionalProperties: false })

export const LandingRevisionMetadataSchema = Type.Object({
  id: IdentifierSchema,
  sequence: Type.Integer({ minimum: 1 }),
  basedOnRevisionId: NullableIdentifierSchema,
  createdAt: TimestampSchema,
  publishedAt: NullableTimestampSchema,
  immutable: Type.Literal(true),
}, { additionalProperties: false })

export const LandingPreviewMetadataSchema = Type.Object({
  previewId: IdentifierSchema,
  landingRevisionId: IdentifierSchema,
  expiresAt: TimestampSchema,
  revokedAt: NullableTimestampSchema,
}, { additionalProperties: false })

export const PsychologistMutationSchema = Type.Object({
  slug: SlugSchema,
  name: Type.String({ minLength: 1, maxLength: 200 }),
  nickname: Type.String({ minLength: 1, maxLength: 100 }),
  credential: Type.String({ minLength: 1, maxLength: 200 }),
  tier: Type.Optional(Type.Union([
    Type.Literal('principal'),
    Type.Literal('senior'),
    Type.Literal('senior_mid'),
    Type.Literal('mid'),
    Type.Literal('consultant'),
  ])),
  primaryBranch: Type.Optional(Type.Union([
    Type.Literal('tbi'),
    Type.Literal('bsd'),
    Type.Literal('malang'),
    Type.Literal('online_only'),
    Type.Literal('multiple'),
  ])),
  acceptingNewClients: Type.Optional(Type.Boolean()),
  supportArea: Type.Union([
    Type.Literal('adultClinical'),
    Type.Literal('childAdolescent'),
    Type.Literal('educational'),
    Type.Literal('psychologyScientist'),
  ]),
  specializations: Type.Array(Type.String({ minLength: 1, maxLength: 200 }), {
    minItems: 1,
    maxItems: 20,
    uniqueItems: true,
  }),
  experienceYears: Type.Number({ minimum: 0, maximum: 80 }),
  licenseNumber: Type.String({ minLength: 1, maxLength: 100 }),
  bookingUrl: Type.String({ minLength: 1, maxLength: 2_048, pattern: '^https://' }),
  featured: Type.Boolean(),
  featuredOrder: Type.Union([Type.Integer({ minimum: 0 }), Type.Null()]),
}, { additionalProperties: false })

export const PsychologistRecordSchema = Type.Object({
  id: IdentifierSchema,
  status: Type.Union([
    Type.Literal('draft'),
    Type.Literal('active'),
    Type.Literal('inactive'),
    Type.Literal('archived'),
  ]),
  ...PsychologistMutationSchema.properties,
  createdAt: TimestampSchema,
  updatedAt: TimestampSchema,
}, { additionalProperties: false })

export const PsychologistPublicSummarySchema = Type.Object({
  id: IdentifierSchema,
  slug: SlugSchema,
  name: Type.String({ minLength: 1 }),
  nickname: Type.String({ minLength: 1 }),
  credential: Type.String({ minLength: 1 }),
  tier: Type.Optional(Type.Union([
    Type.Literal('principal'),
    Type.Literal('senior'),
    Type.Literal('senior_mid'),
    Type.Literal('mid'),
    Type.Literal('consultant'),
  ])),
  primaryBranch: Type.Optional(Type.Union([
    Type.Literal('tbi'),
    Type.Literal('bsd'),
    Type.Literal('malang'),
    Type.Literal('online_only'),
    Type.Literal('multiple'),
  ])),
  acceptingNewClients: Type.Optional(Type.Boolean()),
  supportArea: PsychologistMutationSchema.properties.supportArea,
  specializations: PsychologistMutationSchema.properties.specializations,
  experienceYears: PsychologistMutationSchema.properties.experienceYears,
  licenseNumber: Type.Optional(Type.String({ minLength: 1 })),
  bookingUrl: PsychologistMutationSchema.properties.bookingUrl,
  featured: Type.Boolean(),
  featuredOrder: PsychologistMutationSchema.properties.featuredOrder,
  shortBio: Type.Optional(Type.String({ minLength: 1 })),
  conversationQuote: Type.Optional(Type.String({ minLength: 1 })),
  media: Type.Optional(Type.Object({
    url: Type.String({ minLength: 1 }),
    width: Type.Integer({ minimum: 1 }),
    height: Type.Integer({ minimum: 1 }),
    alt: LocalizedTextSchema,
  }, { additionalProperties: false })),
}, { additionalProperties: false })

export const PsychologistPublicLookupSchema = Type.Union([
  Type.Object({
    status: Type.Literal('found'),
    psychologist: PsychologistPublicSummarySchema,
  }, { additionalProperties: false }),
  Type.Object({
    status: Type.Literal('unavailable'),
    psychologist: Type.Object({
      slug: SlugSchema,
      name: Type.String({ minLength: 1 }),
      nickname: Type.String({ minLength: 1 }),
    }, { additionalProperties: false }),
  }, { additionalProperties: false }),
  Type.Object({
    status: Type.Literal('notFound'),
  }, { additionalProperties: false }),
])

export const ArticleDraftMutationSchema = Type.Object({
  slug: SlugSchema,
  title: LocalizedTextSchema,
  summary: LocalizedTextSchema,
  body: LocalizedTextSchema,
}, { additionalProperties: false })

export const ArticleStateSchema = Type.Object({
  id: IdentifierSchema,
  slug: SlugSchema,
  ownerPsychologistId: IdentifierSchema,
  status: Type.Union([
    Type.Literal('draft'),
    Type.Literal('published'),
    Type.Literal('unpublished'),
    Type.Literal('archived'),
  ]),
  draftRevisionId: NullableIdentifierSchema,
  publishedRevisionId: NullableIdentifierSchema,
}, { additionalProperties: false })

export const ArticleRevisionStateSchema = Type.Object({
  id: IdentifierSchema,
  articleId: IdentifierSchema,
  revisionNumber: Type.Integer({ minimum: 1 }),
  status: Type.Union([
    Type.Literal('draft'),
    Type.Literal('inReview'),
    Type.Literal('approved'),
    Type.Literal('rejected'),
  ]),
  ...ArticleDraftMutationSchema.properties,
  submittedAt: NullableTimestampSchema,
  approvedAt: NullableTimestampSchema,
}, { additionalProperties: false })

export const ArticlePublicLookupSchema = Type.Union([
  Type.Object({
    status: Type.Literal('found'),
    article: Type.Object({
      id: IdentifierSchema,
      slug: SlugSchema,
      title: LocalizedTextSchema,
      summary: LocalizedTextSchema,
      body: LocalizedTextSchema,
      publishedAt: TimestampSchema,
      author: Type.Optional(Type.Object({
        id: IdentifierSchema,
        name: Type.String({ minLength: 1 }),
        slug: SlugSchema,
      }, { additionalProperties: false })),
    }, { additionalProperties: false }),
  }, { additionalProperties: false }),
  Type.Object({ status: Type.Literal('notFound') }, { additionalProperties: false }),
])

export const MediaMutationSchema = Type.Object({
  reference: Type.String({ minLength: 1, maxLength: 2_048 }),
  width: Type.Integer({ minimum: 1, maximum: 100_000 }),
  height: Type.Integer({ minimum: 1, maximum: 100_000 }),
  alt: LocalizedTextSchema,
}, { additionalProperties: false })

export const MediaAttachmentMutationSchema = Type.Object({
  mediaId: IdentifierSchema,
  role: Type.String({ minLength: 1, maxLength: 64, pattern: '^[a-z][a-zA-Z0-9]*$' }),
  position: Type.Integer({ minimum: 0 }),
}, { additionalProperties: false })

export const MediaRecordSchema = Type.Object({
  id: IdentifierSchema,
  reference: Type.String({ minLength: 1, maxLength: 2_048 }),
  width: Type.Integer({ minimum: 1 }),
  height: Type.Integer({ minimum: 1 }),
  alt: LocalizedTextSchema,
  ownerType: Type.String({ minLength: 1, maxLength: 64 }),
  ownerId: IdentifierSchema,
  lifecycle: Type.Union([
    Type.Literal('active'),
    Type.Literal('orphaned'),
    Type.Literal('deleted'),
  ]),
  orphanedAt: NullableTimestampSchema,
  createdAt: TimestampSchema,
  updatedAt: TimestampSchema,
}, { additionalProperties: false })

export interface MediaReferencePolicy {
  publicHosts: readonly string[]
}

export type LocalizedText = Static<typeof LocalizedTextSchema>
export type LandingMedia = Static<typeof LandingMediaSchema>
export type LandingItem = Static<typeof LandingItemSchema>
export type SupportExplorerItem = Static<typeof SupportExplorerItemSchema>
export type CareJourneyItem = Static<typeof CareJourneyItemSchema>
export type LandingLocationBranch = Static<typeof LandingLocationBranchSchema>
export type HeroSection = Static<typeof HeroSectionSchema>
export type SupportExplorerSection = Static<typeof SupportExplorerSectionSchema>
export type CarePromiseSection = Static<typeof CarePromiseSectionSchema>
export type FeaturedPsychologistsSection = Static<typeof FeaturedPsychologistsSectionSchema>
export type CareJourneySection = Static<typeof CareJourneySectionSchema>
export type ClientStoriesSection = Static<typeof ClientStoriesSectionSchema>
export type ConsultationReassuranceSection = Static<typeof ConsultationReassuranceSectionSchema>
export type FrequentlyAskedQuestionsSection = Static<typeof FrequentlyAskedQuestionsSectionSchema>
export type ClosingInvitationSection = Static<typeof ClosingInvitationSectionSchema>
export type OurLocationsSection = Static<typeof OurLocationsSectionSchema>
export type LandingContentMutation = Static<typeof LandingContentMutationSchema>
export type LandingSection = LandingContentMutation['sections'][number]
export type PsychologistMutation = Static<typeof PsychologistMutationSchema>
export type PsychologistPublicLookup = Static<typeof PsychologistPublicLookupSchema>
export type ArticleDraftMutation = Static<typeof ArticleDraftMutationSchema>
export type ArticlePublicLookup = Static<typeof ArticlePublicLookupSchema>
export type MediaMutation = Static<typeof MediaMutationSchema>

export const DEFAULT_OUR_LOCATIONS_SECTION: OurLocationsSection = {
  key: 'ourLocations',
  visible: true,
  eyebrow: {
    id: 'Ruang Konseling & Lokasi Praktik',
    en: 'Clinic & Practice Locations',
  },
  headline: {
    id: 'Ruang Konseling Nyaman & Privat untukmu',
    en: 'Comfortable & Private Counseling Spaces',
  },
  description: {
    id: 'Temukan ruang aman untuk sesi tatap muka langsung di Jakarta, BSD, dan Malang, atau jadwalkan sesi daring dari mana saja.',
    en: 'Find a safe, welcoming space for in-person sessions in Jakarta, BSD, and Malang, or join online sessions from anywhere.',
  },
  addressLabel: {
    id: 'Alamat Praktik',
    en: 'Practice Address',
  },
  openMapsLabel: {
    id: 'Buka di Google Maps',
    en: 'Open in Google Maps',
  },
  branches: [
    {
      id: 'tbi',
      position: 0,
      visible: true,
      status: 'active',
      badge: {
        id: 'Pusat Layanan Utama',
        en: 'Primary Practice Center',
      },
      city: {
        id: 'Jakarta Selatan',
        en: 'South Jakarta',
      },
      name: {
        id: 'Attentive Jakarta (TBI)',
        en: 'Attentive Jakarta (TBI)',
      },
      description: {
        id: 'Klinik utama berlokasi di kawasan asri Tanjung Barat Indah. Dilengkapi ruang konseling privat kedap suara untuk dewasa, anak, dan ruang asesmen psikologi lengkap.',
        en: 'Our primary center located in the serene Tanjung Barat Indah area. Features soundproof private counseling rooms for adults, children, and developmental assessments.',
      },
      address: {
        id: 'Jl. Teratai IV No.4, RT.3/RW.2, Tj. Barat, Kec. Jagakarsa, Kota Jakarta Selatan, DKI Jakarta 12530',
        en: 'Jl. Teratai IV No.4, RT.3/RW.2, Tj. Barat, Jagakarsa, South Jakarta, DKI Jakarta 12530',
      },
      mapsUrl: 'https://maps.app.goo.gl/RKguhwdeM1w9LwC29',
      highlights: [
        { id: 'Konseling Tatap Muka & Online', en: 'In-Person & Online Counseling' },
        { id: 'Ruang Privat Kedap Suara', en: 'Soundproof Private Rooms' },
        { id: '5 Menit dari Stasiun KRL Tanjung Barat', en: '5 Mins from Tanjung Barat Station' },
      ],
      ctaLabel: {
        id: 'Jadwalkan Sesi Offline',
        en: 'Plan In-Person Session',
      },
      ctaUrl: 'https://booking.attentiveid.com/',
      media: {
        reference: '/images/locations/jakarta.webp',
        width: 800,
        height: 500,
        alt: {
          id: 'Attentive Jakarta (TBI)',
          en: 'Attentive Jakarta (TBI)',
        },
      },
    },
    {
      id: 'bsd',
      position: 1,
      visible: true,
      status: 'active',
      badge: {
        id: 'Cabang BSD',
        en: 'BSD Branch',
      },
      city: {
        id: 'Tangerang Selatan',
        en: 'South Tangerang',
      },
      name: {
        id: 'Attentive BSD',
        en: 'Attentive BSD',
      },
      description: {
        id: 'Terletak di kawasan bisnis modern Delrey BizTown BSD. Akses mudah dari Gading Serpong, ICE BSD, dan Tol Serpong-Balaraja dengan fasilitas parkir luas dan aman.',
        en: 'Located in the modern Delrey BizTown business district in BSD. Easily accessible from Gading Serpong, ICE BSD, and the Serpong-Balaraja Toll with ample parking.',
      },
      address: {
        id: 'Delrey BizTown BSD Unit B8-9 Lt 2, Jl. Lkr. Botanika Utara, Lengkong Kulon, Kec. Pagedangan, Kabupaten Tangerang, Banten 15531',
        en: 'Delrey BizTown BSD Unit B8-9 2nd Floor, Jl. Lkr. Botanika Utara, Pagedangan, Tangerang, Banten 15531',
      },
      mapsUrl: 'https://maps.app.goo.gl/8vfKnYFdj3GEQWYQ7',
      highlights: [
        { id: 'Konseling Tatap Muka & Online', en: 'In-Person & Online Counseling' },
        { id: 'Kawasan Modern & Tenang', en: 'Modern & Peaceful Space' },
        { id: 'Akses Tol & Parkir Luas', en: 'Easy Highway Access & Parking' },
      ],
      ctaLabel: {
        id: 'Jadwalkan Sesi Offline',
        en: 'Plan In-Person Session',
      },
      ctaUrl: 'https://booking.attentiveid.com/',
      media: {
        reference: '/images/locations/bsd.webp',
        width: 800,
        height: 500,
        alt: {
          id: 'Attentive BSD',
          en: 'Attentive BSD',
        },
      },
    },
    {
      id: 'malang',
      position: 2,
      visible: true,
      status: 'active',
      badge: {
        id: 'Cabang Malang',
        en: 'Malang Branch',
      },
      city: {
        id: 'Malang, Jawa Timur',
        en: 'Malang, East Java',
      },
      name: {
        id: 'Attentive Malang',
        en: 'Attentive Malang',
      },
      description: {
        id: 'Hadir di kawasan asri dan tenang Grand Arumba Tunggulwulung. Menyediakan ruang konseling privat yang nyaman untuk sesi tatap muka langsung maupun daring bagi masyarakat Malang Raya & Jawa Timur.',
        en: 'Located in the peaceful and lush area of Grand Arumba Tunggulwulung. Providing a comfortable, confidential sanctuary for in-person and online counseling across Greater Malang & East Java.',
      },
      address: {
        id: 'Grand Arumba B17, Jl. Grand Arumba, Blok B No.17, Tunggulwulung, Kota Malang 65143',
        en: 'Grand Arumba B17, Jl. Grand Arumba, Blok B No.17, Tunggulwulung, Kota Malang 65143',
      },
      mapsUrl: 'https://maps.app.goo.gl/p8NG5KWG2nJipPnn6',
      highlights: [
        { id: 'Konseling Tatap Muka & Online', en: 'In-Person & Online Counseling' },
        { id: 'Ruang Privat & Tenang', en: 'Private & Serene Space' },
        { id: 'Jangkauan Malang Raya & Jatim', en: 'Serving Greater Malang & East Java' },
      ],
      ctaLabel: {
        id: 'Jadwalkan Sesi Offline',
        en: 'Plan In-Person Session',
      },
      ctaUrl: 'https://booking.attentiveid.com/',
      media: {
        reference: '/images/locations/malang.webp',
        width: 800,
        height: 500,
        alt: {
          id: 'Attentive Malang',
          en: 'Attentive Malang',
        },
      },
    },
  ],
  reassurance: [
    {
      id: 'privacy',
      position: 0,
      title: {
        id: '100% Kerahasiaan & Privasi',
        en: '100% Confidentiality & Privacy',
      },
      description: {
        id: 'Ruang konseling berstandar kedap suara demi kenyamanan dan rasa aman penuh selama sesi.',
        en: 'Acoustically insulated counseling suites ensuring absolute discretion and safety.',
      },
    },
    {
      id: 'access',
      position: 1,
      title: {
        id: 'Akses Mudah & Parkir Aman',
        en: 'Easy Access & Ample Parking',
      },
      description: {
        id: 'Lokasi strategis di area yang tenang dengan fasilitas parkir kendaraan yang memadai.',
        en: 'Strategically positioned in quiet environments with convenient, secure parking.',
      },
    },
    {
      id: 'flexibility',
      position: 2,
      title: {
        id: 'Fleksibilitas Tatap Muka & Daring',
        en: 'In-Person & Online Flexibility',
      },
      description: {
        id: 'Bebas memilih atau beralih antara sesi langsung di klinik dan sesi online tanpa ganti psikolog.',
        en: 'Switch seamlessly between offline clinic visits and virtual sessions with your therapist.',
      },
    },
  ],
}

export const DEFAULT_LANDING_CONTENT: LandingContentMutation = {
  sectionOrder: [...DEFAULT_LANDING_SECTION_ORDER],
  sections: [
    {
      key: 'hero',
      visible: true,
      headline: {
        id: 'Biro Psikologi Klinis & Konseling Profesional Berizin Resmi',
        en: 'Licensed Clinical Psychology Bureau & Professional Counseling',
      },
      description: {
        id: 'Konsultasi tatap muka langsung di Jakarta, BSD, dan Malang, atau sesi daring privat bersama psikolog berlisensi SIP resmi.',
        en: 'Private in-person consultations in Jakarta, BSD, and Malang, or online video counseling with licensed psychologists.',
      },
      primaryCta: {
        id: 'Jadwalkan Konsultasi',
        en: 'Book Consultation',
      },
      secondaryCta: {
        id: 'Lihat Layanan',
        en: 'Explore Services',
      },
      items: [
        { id: 'sessions-delivered', position: 0, title: { id: 'Sesi terlaksana', en: 'Sessions delivered' }, description: { id: '3.000+', en: '3,000+' } },
        { id: 'psychologist-count', position: 1, title: { id: 'Psikolog', en: 'Psychologists' }, description: { id: '18', en: '18' } },
        { id: 'google-rating', position: 2, title: { id: 'Rating Google', en: 'Google rating' }, description: { id: '5,0', en: '5.0' } },
        { id: 'google-reviews', position: 3, title: { id: 'Ulasan Google', en: 'Google reviews' }, description: { id: '53', en: '53' } },
      ],
    },
    {
      key: 'supportExplorer',
      visible: true,
      headline: {
        id: 'Area Layanan & Dukungan Psikologi',
        en: 'Psychology Support & Care Areas',
      },
      description: {
        id: 'Pilih fokus dukungan yang paling relevan dengan kondisi emosional atau kebutuhan evaluasi Anda saat ini.',
        en: 'Select the focus area most relevant to your current emotional state or assessment needs.',
      },
      items: [
        {
          id: 'individual-counseling',
          position: 0,
          title: { id: 'Konseling individual', en: 'Individual counseling' },
          description: {
            id: 'Ruang privat untuk kecemasan, suasana hati, trauma, kepercayaan diri, regulasi emosi, dan pengembangan diri.',
            en: 'A private space for anxiety, mood, trauma, self-esteem, emotional regulation, and personal growth.',
          },
        },
        {
          id: 'couples-relationships',
          position: 1,
          title: { id: 'Pasangan dan relasi', en: 'Couples and relationships' },
          description: {
            id: 'Dukungan untuk komunikasi, kepercayaan, konflik, persiapan pernikahan, dan pola relasi yang ingin diubah.',
            en: 'Support for communication, trust, conflict, premarital concerns, and changing relationship patterns.',
          },
        },
        {
          id: 'child-adolescent',
          position: 2,
          title: { id: 'Anak dan remaja', en: 'Child and adolescent support' },
          description: {
            id: 'Dukungan sesuai usia untuk perkembangan, emosi, perilaku, pembelajaran, relasi sosial, dan kebutuhan keluarga.',
            en: 'Age-appropriate support for development, emotions, behavior, learning, social relationships, and family concerns.',
          },
        },
        {
          id: 'family-therapy',
          position: 3,
          title: { id: 'Terapi keluarga', en: 'Family therapy' },
          description: {
            id: 'Ruang terpandu untuk memahami konflik berulang, membangun kembali kedekatan, dan menemukan cara yang lebih sehat.',
            en: 'A guided space for families to understand recurring conflict, rebuild connection, and find healthier ways forward.',
          },
        },
        {
          id: 'psychological-assessment',
          position: 4,
          title: { id: 'Asesmen psikologis', en: 'Psychological assessment' },
          description: {
            id: 'Asesmen terstruktur untuk memahami kekuatan, kebutuhan, pola belajar, atau langkah lanjutan yang sesuai.',
            en: 'Structured assessment to better understand strengths, needs, learning patterns, or the next suitable step.',
          },
        },
        {
          id: 'career-work',
          position: 5,
          title: { id: 'Karier dan pekerjaan', en: 'Career and work' },
          description: {
            id: 'Dukungan untuk burnout, stres kerja, arah karier, kepercayaan diri, pengambilan keputusan, dan perkembangan profesional.',
            en: 'Support for burnout, workplace stress, career direction, confidence, decision-making, and professional growth.',
          },
        },
      ],
    },
    {
      key: 'carePromise',
      visible: true,
      headline: {
        id: 'Komitmen Layanan Attentive.id',
        en: 'Attentive.id Care Promise',
      },
      description: {
        id: 'Protokol klinis terukur demi rasa aman dan kejelasan progres konseling Anda.',
        en: 'Structured clinical protocols ensuring safety, clarity, and measurable progress.',
      },
      items: [
        {
          id: 'no-judgment',
          position: 0,
          title: { id: 'Tanpa menghakimi. Tanpa berasumsi.', en: 'No judgment. No assumptions.' },
          description: {
            id: 'Ruang privat agar ceritamu bisa didengar tanpa tekanan.',
            en: 'A private space where your concerns can be heard without pressure.',
          },
        },
        {
          id: 'shaped-around-you',
          position: 1,
          title: { id: 'Dukungan yang mengikuti dirimu.', en: 'Care shaped around you.' },
          description: {
            id: 'Kebutuhan, kesiapan, preferensi, dan batasanmu memandu proses.',
            en: 'Your needs, readiness, preferences, and boundaries guide the process.',
          },
        },
        {
          id: 'human-connection',
          position: 2,
          title: { id: 'Seseorang yang bisa terhubung denganmu.', en: 'Someone you can connect with.' },
          description: {
            id: 'Temukan profesional dengan pengalaman yang sesuai dengan kebutuhanmu.',
            en: 'Explore professionals whose experience fits what you want to work through.',
          },
        },
        {
          id: 'evidence-empathy',
          position: 3,
          title: { id: 'Berbasis ilmu, tetap penuh empati.', en: 'Evidence with empathy.' },
          description: {
            id: 'Layanan psikologi profesional yang disampaikan dengan hangat dan hormat.',
            en: 'Professional psychological care delivered with warmth and respect.',
          },
        },
      ],
    },
    {
      key: 'featuredPsychologists',
      visible: true,
      headline: {
        id: 'Tim Psikolog Profesional Kami',
        en: 'Our Professional Psychologist Team',
      },
      description: {
        id: 'Kenali latar belakang pendidikan, spesialisasi kasus, dan nomor izin praktik para praktisi kami.',
        en: 'Explore clinical credentials, specialized focus areas, and license details of our therapists.',
      },
    },
    {
      key: 'careJourney',
      visible: true,
      headline: {
        id: 'Tahapan Langkah Konsultasi',
        en: 'Your Care Journey Steps',
      },
      description: {
        id: 'Tiga langkah terstruktur untuk memulai sesi pertama Anda.',
        en: 'Three clear steps to begin your first counseling session.',
      },
      items: [
        {
          id: 'find-your-fit',
          position: 0,
          title: { id: '1. Pilih Psikolog', en: '1. Choose Therapist' },
          description: {
            id: 'Telusuri profil berdasarkan keahlian dan lokasi cabang.',
            en: 'Review profiles matching your concern and preferred branch.',
          },
        },
        {
          id: 'choose-how-to-meet',
          position: 1,
          title: { id: '2. Tentukan Jadwal', en: '2. Schedule Slot' },
          description: {
            id: 'Pilih tanggal, jam, serta format tatap muka atau daring.',
            en: 'Select your preferred time slot and session format.',
          },
        },
        {
          id: 'connect-at-your-pace',
          position: 2,
          title: { id: '3. Jalani Sesi Privat', en: '3. Attend Session' },
          description: {
            id: 'Sesi 60 menit terarah di ruang privat atau tautan video aman.',
            en: 'A focused 60-minute session held in private suites or via encrypted video.',
          },
        },
      ],
    },
    {
      key: 'clientStories',
      visible: true,
      headline: {
        id: 'Refleksi Klien Kami',
        en: 'Client Reflections & Outcomes',
      },
      description: {
        id: 'Cerita nyata dari klien yang telah menyelesaikan rangkaian sesi konseling bersama Attentive.',
        en: 'Direct accounts from individuals who completed structured counseling with our psychologists.',
      },
      items: [
        {
          id: 'online-counseling-28',
          position: 0,
          title: { id: 'Kejelasan Menghadapi Kecemasan', en: 'Clarity Amid Anxiety' },
          description: {
            id: 'Membantu saya memahami akar pola overthinking dan menemukan strategi coping yang realistis.',
            en: 'Helped me pinpoint anxiety triggers and develop practical, grounded coping routines.',
          },
        },
        {
          id: 'offline-psychotherapy-24',
          position: 1,
          title: { id: 'Ruang Aman untuk Berproses', en: 'A Structured Sanctuary' },
          description: {
            id: 'Sesi yang menghargai ritme emosi tanpa dipaksa cepat-cepat pulih sebelum siap.',
            en: 'A thoughtful pace that respected my readiness without rushing the process.',
          },
        },
        {
          id: 'online-psychotherapy-31',
          position: 2,
          title: { id: 'Dukungan Karir & Keputusan Sulit', en: 'Workplace Direction' },
          description: {
            id: 'Sangat membantu dalam mengurai burnout kerja dan menata kembali batas kerja-pribadi.',
            en: 'Crucial support for untangling professional burnout and restoring healthy boundaries.',
          },
        },
      ],
    },
    {
      key: 'consultationReassurance',
      visible: true,
      headline: {
        id: 'Informasi Biaya & Konsultasi',
        en: 'Consultation Pricing & Details',
      },
      description: {
        id: 'Biaya transparan tanpa biaya tersembunyi.',
        en: 'Transparent fees with no hidden costs.',
      },
      sessionLabel: {
        id: 'Sesi Konsultasi Individu (60 Menit)',
        en: 'Individual Counseling Session (60 Mins)',
      },
      price: {
        id: 'Rp 250.000',
        en: 'IDR 250,000',
      },
      priceUnit: {
        id: '/sesi',
        en: '/session',
      },
      primaryCta: {
        id: 'Reservasi Sesi Sekarang',
        en: 'Book Session Now',
      },
    },
    {
      key: 'frequentlyAskedQuestions',
      visible: true,
      headline: {
        id: 'Pertanyaan Umum (FAQ)',
        en: 'Frequently Asked Questions',
      },
      description: {
        id: 'Jawaban atas pertanyaan yang sering diajukan calon klien.',
        en: 'Answers to common questions from prospective clients.',
      },
      items: [
        {
          id: 'choosing-a-psychologist',
          position: 0,
          title: { id: 'Bagaimana cara memilih psikolog yang tepat?', en: 'How do I know which psychologist is right for me?' },
          description: {
            id: 'Mulailah dari hal yang ingin kamu bahas, lalu lihat pengalaman dan pendekatan tiap psikolog. Kalau masih ragu, admin kami dapat membantu mempersempit pilihan melalui WhatsApp.',
            en: 'Begin with the concern you want to work through, then review each psychologist\'s experience and approach. If you are still unsure, our admin can help narrow the options through WhatsApp.',
          },
        },
        {
          id: 'unsure-what-you-need',
          position: 1,
          title: { id: 'Bolehkah berkonsultasi meski belum tahu pasti masalah saya?', en: 'Can I talk to someone even if I am not sure what I need help with?' },
          description: {
            id: 'Tentu. Kamu tidak membutuhkan diagnosis atau masalah yang sudah terdefinisi dengan sempurna. Menceritakan apa yang terasa sulit belakangan ini sudah cukup untuk memulai.',
            en: 'Yes. You do not need a diagnosis or a perfectly defined problem before reaching out. Describing what has been difficult lately is enough to begin.',
          },
        },
        {
          id: 'online-and-in-person',
          position: 2,
          title: { id: 'Apakah sesi tersedia online dan tatap muka?', en: 'Are sessions available online and in person?' },
          description: {
            id: 'Ya. Konsultasi online tersedia, dan sesi tatap muka dapat dijadwalkan di lokasi Jakarta, BSD, atau Malang sesuai ketersediaan psikolog.',
            en: 'Yes. Online consultations are available, and in-person sessions can be arranged at our Jakarta, BSD, and Malang locations depending on psychologist availability.',
          },
        },
      ],
    },
    {
      key: 'closingInvitation',
      visible: true,
      headline: {
        id: 'Siap Memulai Langkah Pertama Anda?',
        en: 'Ready to Take Your First Step?',
      },
      description: {
        id: 'Jangan ragu menghubungi tim kami untuk pertanyaan lebih lanjut.',
        en: 'Do not hesitate to reach out to our team for further inquiries.',
      },
      primaryCta: {
        id: 'Konsultasi Sekarang',
        en: 'Consult Now',
      },
      contact: {
        id: 'WhatsApp: +62 851-5641-0912 | Email: contact@attentiveid.com',
        en: 'WhatsApp: +62 851-5641-0912 | Email: contact@attentiveid.com',
      },
    },
    DEFAULT_OUR_LOCATIONS_SECTION,
  ],
}

type LandingSectionByKey = {
  [S in LandingSection as S['key']]: S
}

export const getDefaultLandingSection = <K extends LandingSectionKey>(key: K): LandingSectionByKey[K] => {
  const section = DEFAULT_LANDING_CONTENT.sections.find((entry) => entry.key === key)
  if (!section) {
    throw new Error(`Unknown landing section key: ${String(key)}`)
  }
  return structuredClone(section) as LandingSectionByKey[K]
}

export const createDefaultLandingContent = (): LandingContentMutation => (
  structuredClone(DEFAULT_LANDING_CONTENT)
)

const hasSafeItemOrdering = (items: readonly { id: string; position: number }[]) => {
  const itemIds = new Set(items.map((item) => item.id))
  const positions = new Set(items.map((item) => item.position))

  return itemIds.size === items.length
    && positions.size === items.length
    && items.every((item, index) => item.position === index)
}

export const validateLandingContentMutation = (value: unknown): value is LandingContentMutation => {
  if (!Value.Check(LandingContentMutationSchema, value)) {
    return false
  }

  if (value.sectionOrder !== undefined && new Set(value.sectionOrder).size !== LANDING_SECTION_ORDER.length) {
    return false
  }

  return value.sections.every((section) => {
    if ('items' in section && !hasSafeItemOrdering(section.items)) {
      return false
    }
    if (section.key === 'ourLocations') {
      return hasSafeItemOrdering(section.branches) && hasSafeItemOrdering(section.reassurance)
    }
    return true
  })
}

export type HeroEditorSubTab = 'copy' | 'slides' | 'campaigns' | 'metrics'

export interface CmsValidationIssue {
  path: string
  sectionKey: LandingSectionKey | null
  heroSubTab?: HeroEditorSubTab
  fieldPath: string
  itemIndex?: number
  locale?: 'id' | 'en'
  message: string
}

const IDENTIFIER_ARRAY_KEYS = new Set(['items', 'slideItems', 'cards', 'branches', 'reassurance'])

const parseLandingErrorPointer = (pointer: string, message: string): CmsValidationIssue => {
  const path = pointer || ''
  const segments = path.replace(/^\//, '').split('/').filter(Boolean)

  if (segments[0] === 'sections' && /^\d+$/.test(segments[1] ?? '')) {
    const sectionIndex = Number(segments[1])
    const sectionKey: LandingSectionKey | null = LANDING_SECTION_ORDER[sectionIndex] ?? null
    const rel = segments.slice(2)

    let locale: 'id' | 'en' | undefined
    if (rel.length >= 2) {
      const last = rel[rel.length - 1]
      const prev = rel[rel.length - 2]
      const parent = rel.length >= 3 ? rel[rel.length - 3] : undefined
      const isIdentifierField = last === 'id'
        && /^\d+$/.test(prev ?? '')
        && parent !== undefined
        && IDENTIFIER_ARRAY_KEYS.has(parent)

      if (last === 'en' || (last === 'id' && !isIdentifierField)) {
        locale = last
        rel.pop()
      }
    }

    let heroSubTab: HeroEditorSubTab | undefined
    if (sectionKey === 'hero') {
      const topField = rel[0]
      if (topField === 'slideItems' || topField === 'slides') {
        heroSubTab = 'slides'
      } else if (topField === 'campaigns') {
        heroSubTab = 'campaigns'
      } else if (topField === 'items') {
        heroSubTab = 'metrics'
      } else {
        heroSubTab = 'copy'
      }
    }

    const firstIndexSegment = rel.find((segment) => /^\d+$/.test(segment))
    const itemIndex = firstIndexSegment !== undefined ? Number(firstIndexSegment) : undefined

    return {
      path,
      sectionKey,
      ...(heroSubTab !== undefined ? { heroSubTab } : {}),
      fieldPath: rel.join('.'),
      ...(itemIndex !== undefined ? { itemIndex } : {}),
      ...(locale !== undefined ? { locale } : {}),
      message,
    }
  }

  const rootIndex = segments[0] === 'sectionOrder' && /^\d+$/.test(segments[1] ?? '')
    ? Number(segments[1])
    : undefined

  return {
    path,
    sectionKey: null,
    fieldPath: segments.join('.'),
    ...(rootIndex !== undefined ? { itemIndex: rootIndex } : {}),
    message,
  }
}

export const getLandingContentValidationIssues = (value: unknown): CmsValidationIssue[] => {
  const issues: CmsValidationIssue[] = []
  const seen = new Set<string>()
  const pushIssue = (issue: CmsValidationIssue) => {
    const key = `${issue.path}::${issue.message}`
    if (!seen.has(key)) {
      seen.add(key)
      issues.push(issue)
    }
  }

  if (!Value.Check(LandingContentMutationSchema, value)) {
    for (const err of Value.Errors(LandingContentMutationSchema, value)) {
      pushIssue(parseLandingErrorPointer(err.path, err.message))
      if (issues.length >= 50) break
    }
  }

  const obj = value as {
    sectionOrder?: unknown
    sections?: Array<{
      key?: string
      items?: { id: string; position: number }[]
      branches?: { id: string; position: number }[]
      reassurance?: { id: string; position: number }[]
    }>
  } | null

  if (obj && Array.isArray(obj.sectionOrder)) {
    const validOrderKeys = obj.sectionOrder.filter(
      (key): key is LandingSectionKey => typeof key === 'string' && LANDING_SECTION_KEY_SET.has(key),
    )
    if (new Set(validOrderKeys).size !== validOrderKeys.length) {
      pushIssue({
        path: '/sectionOrder',
        sectionKey: null,
        fieldPath: 'sectionOrder',
        message: 'Urutan section tidak boleh memiliki duplikasi.',
      })
    }
  }

  if (obj && Array.isArray(obj.sections)) {
    obj.sections.forEach((section, index) => {
      if (!section) return
      const sectionKey = typeof section.key === 'string' && LANDING_SECTION_KEY_SET.has(section.key)
        ? section.key as LandingSectionKey
        : null

      if (Array.isArray(section.items) && !hasSafeItemOrdering(section.items)) {
        pushIssue({
          path: `/sections/${index}/items`,
          sectionKey,
          ...(sectionKey === 'hero' ? { heroSubTab: 'metrics' as const } : {}),
          fieldPath: 'items',
          message: `Section '${section.key || 'unknown'}': urutan item atau ID item tidak valid.`,
        })
      }

      if (section.key === 'ourLocations') {
        if (Array.isArray(section.branches) && !hasSafeItemOrdering(section.branches)) {
          pushIssue({
            path: `/sections/${index}/branches`,
            sectionKey: 'ourLocations',
            fieldPath: 'branches',
            message: "Section 'ourLocations': urutan cabang atau ID cabang tidak valid.",
          })
        }
        if (Array.isArray(section.reassurance) && !hasSafeItemOrdering(section.reassurance)) {
          pushIssue({
            path: `/sections/${index}/reassurance`,
            sectionKey: 'ourLocations',
            fieldPath: 'reassurance',
            message: "Section 'ourLocations': urutan poin kenyamanan atau ID tidak valid.",
          })
        }
      }
    })
  }

  return issues
}

export const getLandingContentMutationErrors = (value: unknown): string[] => {
  const errors: string[] = []
  const seen = new Set<string>()
  const pushError = (msg: string) => {
    if (!seen.has(msg)) {
      seen.add(msg)
      errors.push(msg)
    }
  }

  if (!Value.Check(LandingContentMutationSchema, value)) {
    for (const err of Value.Errors(LandingContentMutationSchema, value)) {
      const field = err.path.replace(/^\//, '').replace(/\//g, '.')
      pushError(`${field ? `Field '${field}': ` : ''}${err.message}`)
      if (errors.length >= 10) break
    }
  }

  const obj = value as {
    sectionOrder?: unknown
    sections?: Array<{
      key?: string
      items?: { id: string; position: number }[]
      branches?: { id: string; position: number }[]
      reassurance?: { id: string; position: number }[]
    }>
  } | null

  if (obj && Array.isArray(obj.sectionOrder)) {
    const validOrderKeys = obj.sectionOrder.filter(
      (key): key is LandingSectionKey => typeof key === 'string' && LANDING_SECTION_KEY_SET.has(key),
    )
    if (new Set(validOrderKeys).size !== validOrderKeys.length) {
      pushError("Field 'sectionOrder': urutan section tidak boleh memiliki duplikasi.")
    }
  }

  if (obj && Array.isArray(obj.sections)) {
    for (const section of obj.sections) {
      if (section && Array.isArray(section.items) && !hasSafeItemOrdering(section.items)) {
        pushError(`Section '${section.key || 'unknown'}': urutan item atau ID item tidak valid.`)
      }
      if (section && section.key === 'ourLocations') {
        if (Array.isArray(section.branches) && !hasSafeItemOrdering(section.branches)) {
          pushError("Section 'ourLocations': urutan cabang atau ID cabang tidak valid.")
        }
        if (Array.isArray(section.reassurance) && !hasSafeItemOrdering(section.reassurance)) {
          pushError("Section 'ourLocations': urutan poin kenyamanan atau ID tidak valid.")
        }
      }
    }
  }

  return errors
}

function normalizeLocalizedPair(value: unknown, required: true): LocalizedText
function normalizeLocalizedPair(value: unknown, required: false): LocalizedText | undefined
function normalizeLocalizedPair(value: unknown, required: boolean): LocalizedText | undefined {
  const obj = (value && typeof value === 'object') ? value as { id?: unknown; en?: unknown } : {}
  const id = typeof obj.id === 'string' ? obj.id.trim() : ''
  const en = typeof obj.en === 'string' ? obj.en.trim() : ''

  if (id === '' && en === '') {
    return required ? { id: '', en: '' } : undefined
  }
  return {
    id: id || en,
    en: en || id,
  }
}

const sanitizeCmsIdentifier = (rawId: unknown, fallbackPrefix: string, index: number, usedIds: Set<string>): string => {
  const safePrefix = fallbackPrefix.replace(/[^A-Za-z0-9._-]/g, '-').replace(/^[^A-Za-z0-9]+/, '') || 'item'
  const candidateBase = typeof rawId === 'string'
    ? rawId.trim().replace(/[^A-Za-z0-9._-]/g, '-').replace(/^[^A-Za-z0-9]+/, '').slice(0, 100)
    : ''
  const base = candidateBase || `${safePrefix}-${index + 1}`

  let candidate = base.slice(0, 128)
  let suffix = 2
  while (usedIds.has(candidate)) {
    const suffixTag = `-${suffix}`
    candidate = `${base.slice(0, 128 - suffixTag.length)}${suffixTag}`
    suffix += 1
  }
  usedIds.add(candidate)
  return candidate
}

const normalizeLandingMediaValue = (rawMedia: unknown): LandingMedia | undefined => {
  if (!rawMedia || typeof rawMedia !== 'object') return undefined
  const media = rawMedia as Record<string, unknown>
  const reference = typeof media.reference === 'string' ? media.reference.trim() : ''
  if (!reference) return undefined

  const width = typeof media.width === 'number' && Number.isInteger(media.width) && media.width >= 1
    ? media.width
    : undefined
  const height = typeof media.height === 'number' && Number.isInteger(media.height) && media.height >= 1
    ? media.height
    : undefined
  const alt = normalizeLocalizedPair(media.alt, false)

  return {
    reference,
    ...(width !== undefined ? { width } : {}),
    ...(height !== undefined ? { height } : {}),
    ...(alt !== undefined ? { alt } : {}),
  }
}

const normalizeOptionalString = (value: unknown): string | undefined => (
  typeof value === 'string' ? value.trim() : undefined
)

const normalizeLocalizedArray = (rawList: unknown): LocalizedText[] | undefined => {
  if (!Array.isArray(rawList)) return undefined
  return rawList
    .map((entry) => normalizeLocalizedPair(entry, false))
    .filter((entry): entry is LocalizedText => entry !== undefined)
}

const normalizeRepeaterItems = (rawItems: unknown, sectionKey: string): Static<typeof LandingItemSchema>[] => {
  if (!Array.isArray(rawItems)) return []
  const usedIds = new Set<string>()
  return rawItems.map((rawItem, index) => {
    const item = (rawItem && typeof rawItem === 'object') ? rawItem as Record<string, unknown> : {}
    const media = normalizeLandingMediaValue(item.media)
    return {
      id: sanitizeCmsIdentifier(item.id, `${sectionKey}-item`, index, usedIds),
      position: index,
      title: normalizeLocalizedPair(item.title, true),
      description: normalizeLocalizedPair(item.description, true),
      ...(media !== undefined ? { media } : {}),
    }
  })
}

const normalizeSupportExplorerItems = (rawItems: unknown): SupportExplorerItem[] => {
  if (!Array.isArray(rawItems)) return []
  const usedIds = new Set<string>()
  return rawItems.map((rawItem, index) => {
    const item = (rawItem && typeof rawItem === 'object') ? rawItem as Record<string, unknown> : {}
    const media = normalizeLandingMediaValue(item.media)
    const actionUrl = normalizeOptionalString(item.actionUrl)
    return {
      id: sanitizeCmsIdentifier(item.id, 'supportExplorer-item', index, usedIds),
      position: index,
      title: normalizeLocalizedPair(item.title, true),
      description: normalizeLocalizedPair(item.description, true),
      ...(media !== undefined ? { media } : {}),
      ...(actionUrl !== undefined ? { actionUrl } : {}),
    }
  })
}

const normalizeCareJourneyItems = (rawItems: unknown): CareJourneyItem[] => {
  if (!Array.isArray(rawItems)) return []
  const usedIds = new Set<string>()
  return rawItems.map((rawItem, index) => {
    const item = (rawItem && typeof rawItem === 'object') ? rawItem as Record<string, unknown> : {}
    const media = normalizeLandingMediaValue(item.media)
    const points = normalizeLocalizedArray(item.points)
    return {
      id: sanitizeCmsIdentifier(item.id, 'careJourney-item', index, usedIds),
      position: index,
      title: normalizeLocalizedPair(item.title, true),
      description: normalizeLocalizedPair(item.description, true),
      ...(media !== undefined ? { media } : {}),
      ...(points !== undefined ? { points } : {}),
    }
  })
}

const normalizeOurLocationsBranches = (rawBranches: unknown): LandingLocationBranch[] => {
  if (!Array.isArray(rawBranches)) return []
  const usedIds = new Set<string>()
  return rawBranches.map((rawBranch, index) => {
    const branch = (rawBranch && typeof rawBranch === 'object') ? rawBranch as Record<string, unknown> : {}
    const media = normalizeLandingMediaValue(branch.media)
    const mapsUrl = normalizeOptionalString(branch.mapsUrl)
    const ctaLabel = normalizeLocalizedPair(branch.ctaLabel, false)
    const ctaUrl = normalizeOptionalString(branch.ctaUrl)
    const highlights = normalizeLocalizedArray(branch.highlights) ?? []

    return {
      id: sanitizeCmsIdentifier(branch.id, 'branch', index, usedIds),
      position: index,
      ...(typeof branch.visible === 'boolean' ? { visible: branch.visible } : {}),
      status: branch.status === 'opening_soon' ? 'opening_soon' : 'active',
      badge: normalizeLocalizedPair(branch.badge, true),
      city: normalizeLocalizedPair(branch.city, true),
      name: normalizeLocalizedPair(branch.name, true),
      description: normalizeLocalizedPair(branch.description, true),
      address: normalizeLocalizedPair(branch.address, true),
      ...(mapsUrl !== undefined ? { mapsUrl } : {}),
      highlights,
      ...(ctaLabel !== undefined ? { ctaLabel } : {}),
      ...(ctaUrl !== undefined ? { ctaUrl } : {}),
      ...(media !== undefined ? { media } : {}),
    }
  })
}

const normalizeHeroSlideItems = (slideList: unknown): HeroSlideItem[] | undefined => {
  if (!Array.isArray(slideList)) return undefined
  const usedIds = new Set<string>()
  return slideList.map((inputSlide, index) => {
    const slide = (inputSlide && typeof inputSlide === 'object') ? inputSlide as Record<string, unknown> : {}
    const tabLabel = normalizeLocalizedPair(slide.tabLabel, false)
    const location = normalizeLocalizedPair(slide.location, false)
    const note = normalizeLocalizedPair(slide.note, false)
    const media = normalizeLandingMediaValue(slide.media)
    const mediaEn = normalizeLandingMediaValue(slide.mediaEn)
    const elements = Array.isArray(slide.elements)
      ? slide.elements.flatMap((raw) => {
        const element = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
        if (typeof element.key !== 'string' || !element.key) return []
        const raw2 = (element.text && typeof element.text === 'object' ? element.text : {}) as Record<string, unknown>
        const words = { id: typeof raw2.id === 'string' ? raw2.id.trim() : '', en: typeof raw2.en === 'string' ? raw2.en.trim() : '' }
        // Not normalizeLocalizedPair: that copies one language into the other.
        const text = words.id || words.en ? words : undefined
        const picture = normalizeLandingMediaValue(element.media)
        const hidden = element.hidden === true
        if (!hidden && text === undefined && picture === undefined) return []
        return [{ key: element.key, ...(hidden ? { hidden } : {}), ...(text !== undefined ? { text } : {}), ...(picture !== undefined ? { media: picture } : {}) }]
      })
      : undefined
    const steps = Array.isArray(slide.steps)
      ? slide.steps
        .map((step) => normalizeLocalizedPair(step, false))
        .filter((step): step is LocalizedText => step !== undefined)
      : undefined
    const chips = Array.isArray(slide.chips)
      ? slide.chips
        .map((chip) => (typeof chip === 'string' ? chip.trim() : ''))
        .filter((chip) => chip.length > 0)
      : undefined

    const detailIcon = typeof slide.detailIcon === 'string' && (HERO_SLIDE_ICONS as readonly string[]).includes(slide.detailIcon)
      ? slide.detailIcon as HeroSlideIcon
      : undefined
    const pillIcon = typeof slide.pillIcon === 'string' && (HERO_SLIDE_ICONS as readonly string[]).includes(slide.pillIcon)
      ? slide.pillIcon as HeroSlideIcon
      : undefined

    return {
      id: sanitizeCmsIdentifier(slide.id, 'hero-slide', index, usedIds),
      ...(typeof slide.visible === 'boolean' ? { visible: slide.visible } : {}),
      ...(typeof slide.layout === 'string' ? { layout: slide.layout as HeroSlideLayout } : {}),
      ...(tabLabel !== undefined ? { tabLabel } : {}),
      tag: normalizeLocalizedPair(slide.tag, true),
      headline: normalizeLocalizedPair(slide.headline, true),
      description: normalizeLocalizedPair(slide.description, true),
      ...(location !== undefined ? { location } : {}),
      ...(note !== undefined ? { note } : {}),
      ...(detailIcon !== undefined ? { detailIcon } : {}),
      ...(pillIcon !== undefined ? { pillIcon } : {}),
      ...(steps !== undefined ? { steps } : {}),
      ...(chips !== undefined ? { chips } : {}),
      primaryCta: normalizeLocalizedPair(slide.primaryCta, true),
      ...(typeof slide.primaryCtaUrl === 'string' ? { primaryCtaUrl: slide.primaryCtaUrl.trim() } : {}),
      secondaryCta: normalizeLocalizedPair(slide.secondaryCta, true),
      ...(typeof slide.secondaryCtaUrl === 'string' ? { secondaryCtaUrl: slide.secondaryCtaUrl.trim() } : {}),
      ...(media !== undefined ? { media } : {}),
      ...(mediaEn !== undefined ? { mediaEn } : {}),
      ...(elements && elements.length > 0 ? { elements } : {}),
    }
  })
}

const normalizeHeroCampaignsValue = (rawCampaigns: unknown): HeroCampaigns | undefined => {
  if (!rawCampaigns || typeof rawCampaigns !== 'object') return undefined
  const campaigns = rawCampaigns as Record<string, unknown>
  const usedIds = new Set<string>()
  const cards: HeroCampaignItem[] = Array.isArray(campaigns.cards)
    ? campaigns.cards.map((rawCard, index) => {
      const card = (rawCard && typeof rawCard === 'object') ? rawCard as Record<string, unknown> : {}
      return {
        id: sanitizeCmsIdentifier(card.id, 'campaign-card', index, usedIds),
        ...(typeof card.visible === 'boolean' ? { visible: card.visible } : {}),
        ...(typeof card.theme === 'string' ? { theme: card.theme as HeroCampaignTheme } : {}),
        ...(typeof card.icon === 'string' ? { icon: card.icon as HeroCampaignIcon } : {}),
        badge: normalizeLocalizedPair(card.badge, true),
        title: normalizeLocalizedPair(card.title, true),
        description: normalizeLocalizedPair(card.description, true),
        cta: normalizeLocalizedPair(card.cta, true),
        ...(typeof card.url === 'string' ? { url: card.url.trim() } : {}),
      }
    })
    : []

  return {
    ...(typeof campaigns.visible === 'boolean' ? { visible: campaigns.visible } : {}),
    ...(typeof campaigns.showFloatingDock === 'boolean' ? { showFloatingDock: campaigns.showFloatingDock } : {}),
    eyebrow: normalizeLocalizedPair(campaigns.eyebrow, true),
    description: normalizeLocalizedPair(campaigns.description, true),
    cards,
  }
}

export const generateSafeCmsId = (prefix = 'item'): string => {
  const safePrefix = prefix.replace(/[^A-Za-z0-9._-]/g, '-').replace(/^[^A-Za-z0-9]+/, '') || 'item'
  const randomSuffix = typeof globalThis.crypto?.randomUUID === 'function'
    ? globalThis.crypto.randomUUID().slice(0, 8)
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
  return `${safePrefix}-${randomSuffix}`.slice(0, 128)
}

const LEGACY_LANDING_SECTION_KEYS = LANDING_SECTION_ORDER.slice(0, 9)

/**
 * Normalizes a landing CMS editor payload before saving or publishing:
 * re-indexes repeater positions, repairs duplicate/invalid identifiers,
 * fills single-language localized fallbacks, and strips extra properties.
 */
export const normalizeLandingContentMutation = <T extends { sections?: unknown }>(raw: T): T => {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.sections)) {
    return raw
  }

  const inputSections = raw.sections.filter((section): section is Record<string, unknown> => (
    Boolean(section && typeof section === 'object')
  ))

  const byKey = new Map<string, Record<string, unknown>>()
  for (const section of inputSections) {
    if (typeof section.key === 'string' && !byKey.has(section.key)) {
      byKey.set(section.key, section)
    }
  }

  if (LEGACY_LANDING_SECTION_KEYS.every((key) => byKey.has(key)) && !byKey.has('ourLocations')) {
    byKey.set('ourLocations', getDefaultLandingSection('ourLocations') as unknown as Record<string, unknown>)
  }

  const orderedSections = LANDING_SECTION_ORDER.every((key) => byKey.has(key))
    ? LANDING_SECTION_ORDER.map((key) => byKey.get(key)!)
    : inputSections

  const normalizedSections = orderedSections.map((section) => {
    const key = typeof section.key === 'string' ? section.key : ''
    const eyebrow = normalizeLocalizedPair(section.eyebrow, false)
    const media = normalizeLandingMediaValue(section.media)
    const baseSection = {
      key,
      visible: typeof section.visible === 'boolean' ? section.visible : true,
      ...(eyebrow !== undefined ? { eyebrow } : {}),
      headline: normalizeLocalizedPair(section.headline, true),
      description: normalizeLocalizedPair(section.description, true),
      ...(media !== undefined ? { media } : {}),
    }

    if (key === 'hero') {
      const slides = Array.isArray(section.slides)
        ? section.slides
          .map((slide) => normalizeLandingMediaValue(slide))
          .filter((slide): slide is LandingMedia => slide !== undefined)
        : undefined
      const slideItems = normalizeHeroSlideItems(section.slideItems)
      const campaigns = normalizeHeroCampaignsValue(section.campaigns)
      return {
        ...baseSection,
        primaryCta: normalizeLocalizedPair(section.primaryCta, true),
        ...(typeof section.primaryCtaUrl === 'string' ? { primaryCtaUrl: section.primaryCtaUrl.trim() } : {}),
        secondaryCta: normalizeLocalizedPair(section.secondaryCta, true),
        ...(typeof section.secondaryCtaUrl === 'string' ? { secondaryCtaUrl: section.secondaryCtaUrl.trim() } : {}),
        ...(slides && slides.length > 0 ? { slides } : {}),
        ...(slideItems && slideItems.length > 0 ? { slideItems } : {}),
        ...(campaigns !== undefined ? { campaigns } : {}),
        items: normalizeRepeaterItems(section.items, key),
      }
    }

    if (key === 'supportExplorer') {
      const actionLabel = normalizeLocalizedPair(section.actionLabel, false)
      return {
        ...baseSection,
        ...(actionLabel !== undefined ? { actionLabel } : {}),
        items: normalizeSupportExplorerItems(section.items),
      }
    }

    if (key === 'featuredPsychologists') {
      const viewAllLabel = normalizeLocalizedPair(section.viewAllLabel, false)
      const viewAllUrl = normalizeOptionalString(section.viewAllUrl)
      return {
        ...baseSection,
        ...(viewAllLabel !== undefined ? { viewAllLabel } : {}),
        ...(viewAllUrl !== undefined ? { viewAllUrl } : {}),
      }
    }

    if (key === 'careJourney') {
      const stepLabel = normalizeLocalizedPair(section.stepLabel, false)
      return {
        ...baseSection,
        ...(stepLabel !== undefined ? { stepLabel } : {}),
        items: normalizeCareJourneyItems(section.items),
      }
    }

    if (key === 'clientStories') {
      const items = normalizeRepeaterItems(section.items, key)
      const rawDisplay = (section.display && typeof section.display === 'object' ? section.display : null) as Record<string, unknown> | null
      const count = Number(rawDisplay?.homepageCount)
      const keys = new Set(items.map(testimonialKey))
      const reviewPrompt = normalizeLocalizedPair(section.reviewPrompt, false)
      const googleRatingLabel = normalizeLocalizedPair(section.googleRatingLabel, false)
      const googleActionLabel = normalizeLocalizedPair(section.googleActionLabel, false)
      const googleActionUrl = normalizeOptionalString(section.googleActionUrl)
      return {
        ...baseSection,
        ...(rawDisplay ? {
          display: {
            homepageCount: Number.isInteger(count) ? Math.min(Math.max(count, 3), TESTIMONIALS_HOMEPAGE_MAX) : TESTIMONIALS_HOMEPAGE_DEFAULT,
            hiddenKeys: Array.isArray(rawDisplay.hiddenKeys) ? rawDisplay.hiddenKeys.filter((k): k is string => typeof k === 'string' && keys.has(k)) : [],
          },
        } : {}),
        ...(reviewPrompt !== undefined ? { reviewPrompt } : {}),
        ...(googleRatingLabel !== undefined ? { googleRatingLabel } : {}),
        ...(googleActionLabel !== undefined ? { googleActionLabel } : {}),
        ...(googleActionUrl !== undefined ? { googleActionUrl } : {}),
        items,
      }
    }

    if (key === 'carePromise' || key === 'frequentlyAskedQuestions') {
      return {
        ...baseSection,
        items: normalizeRepeaterItems(section.items, key),
      }
    }

    if (key === 'consultationReassurance') {
      const primaryCtaUrl = normalizeOptionalString(section.primaryCtaUrl)
      const included = normalizeLocalizedArray(section.included)
      const onlineTitle = normalizeLocalizedPair(section.onlineTitle, false)
      const onlineDescription = normalizeLocalizedPair(section.onlineDescription, false)
      const offlineTitle = normalizeLocalizedPair(section.offlineTitle, false)
      const offlineDescription = normalizeLocalizedPair(section.offlineDescription, false)
      const imageCaption = normalizeLocalizedPair(section.imageCaption, false)
      return {
        ...baseSection,
        sessionLabel: normalizeLocalizedPair(section.sessionLabel, true),
        price: normalizeLocalizedPair(section.price, true),
        priceUnit: normalizeLocalizedPair(section.priceUnit, true),
        primaryCta: normalizeLocalizedPair(section.primaryCta, true),
        ...(primaryCtaUrl !== undefined ? { primaryCtaUrl } : {}),
        ...(included && included.length > 0 ? { included } : {}),
        ...(onlineTitle !== undefined ? { onlineTitle } : {}),
        ...(onlineDescription !== undefined ? { onlineDescription } : {}),
        ...(offlineTitle !== undefined ? { offlineTitle } : {}),
        ...(offlineDescription !== undefined ? { offlineDescription } : {}),
        ...(imageCaption !== undefined ? { imageCaption } : {}),
      }
    }

    if (key === 'closingInvitation') {
      const bookingCta = normalizeLocalizedPair(section.bookingCta, false)
      const bookingCtaUrl = normalizeOptionalString(section.bookingCtaUrl)
      const primaryCtaUrl = normalizeOptionalString(section.primaryCtaUrl)
      const contactUrl = normalizeOptionalString(section.contactUrl)
      return {
        ...baseSection,
        ...(bookingCta !== undefined ? { bookingCta } : {}),
        ...(bookingCtaUrl !== undefined ? { bookingCtaUrl } : {}),
        primaryCta: normalizeLocalizedPair(section.primaryCta, true),
        ...(primaryCtaUrl !== undefined ? { primaryCtaUrl } : {}),
        contact: normalizeLocalizedPair(section.contact, true),
        ...(contactUrl !== undefined ? { contactUrl } : {}),
      }
    }

    if (key === 'ourLocations') {
      const addressLabel = normalizeLocalizedPair(section.addressLabel, false)
      const openMapsLabel = normalizeLocalizedPair(section.openMapsLabel, false)
      return {
        ...baseSection,
        ...(addressLabel !== undefined ? { addressLabel } : {}),
        ...(openMapsLabel !== undefined ? { openMapsLabel } : {}),
        branches: normalizeOurLocationsBranches(section.branches),
        reassurance: normalizeRepeaterItems(section.reassurance, `${key}-reassurance`),
      }
    }

    return baseSection
  })

  const rawRecord = raw as Record<string, unknown>
  const normalizedSectionOrder = Array.isArray(rawRecord.sectionOrder)
    ? resolveLandingSectionOrder({
        sectionOrder: rawRecord.sectionOrder.filter((entry): entry is string => typeof entry === 'string'),
      })
    : undefined

  return {
    sections: normalizedSections,
    ...(normalizedSectionOrder !== undefined ? { sectionOrder: normalizedSectionOrder } : {}),
  } as T
}

export const validatePsychologistMutation = (value: unknown): value is PsychologistMutation => {
  if (!Value.Check(PsychologistMutationSchema, value)) {
    return false
  }

  return value.featured ? value.featuredOrder !== null : value.featuredOrder === null
}

export const FullPsychologistMutationSchema = Type.Object({
  slug: SlugSchema,
  status: Type.Union([
    Type.Literal('draft'),
    Type.Literal('active'),
    Type.Literal('inactive'),
    Type.Literal('archived'),
  ]),
  tier: Type.Optional(Type.Union([
    Type.Literal('principal'),
    Type.Literal('senior'),
    Type.Literal('senior_mid'),
    Type.Literal('mid'),
    Type.Literal('consultant'),
  ])),
  primaryBranch: Type.Optional(Type.Union([
    Type.Literal('tbi'),
    Type.Literal('bsd'),
    Type.Literal('malang'),
    Type.Literal('online_only'),
    Type.Literal('multiple'),
  ])),
  acceptingNewClients: Type.Optional(Type.Boolean()),
  name: Type.String({ minLength: 1, maxLength: 200 }),
  nickname: Type.String({ minLength: 1, maxLength: 100 }),
  credential: Type.String({ minLength: 1, maxLength: 200 }),
  licenseNumber: Type.String({ minLength: 1, maxLength: 100 }),
  experienceYears: Type.Number({ minimum: 0, maximum: 80 }),
  bookingUrl: Type.String({ minLength: 1, maxLength: 2_048, pattern: '^https://' }),
  premiumBookingUrl: Type.Optional(Type.Union([Type.String({ minLength: 1, maxLength: 2_048 }), Type.Null()])),
  consultationDuration: Type.Optional(Type.String({ minLength: 1, maxLength: 100 })),
  onlineRate: Type.Optional(Type.Union([Type.Integer({ minimum: 0 }), Type.Null()])),
  offlineRate: Type.Optional(Type.Union([Type.Integer({ minimum: 0 }), Type.Null()])),
  availableOnline: Type.Optional(Type.Boolean()),
  availableTbi: Type.Optional(Type.Boolean()),
  availableBsd: Type.Optional(Type.Boolean()),
  availableMalang: Type.Optional(Type.Boolean()),
  scheduleMon: Type.Optional(Type.Union([Type.String({ maxLength: 200 }), Type.Null()])),
  scheduleTue: Type.Optional(Type.Union([Type.String({ maxLength: 200 }), Type.Null()])),
  scheduleWed: Type.Optional(Type.Union([Type.String({ maxLength: 200 }), Type.Null()])),
  scheduleThu: Type.Optional(Type.Union([Type.String({ maxLength: 200 }), Type.Null()])),
  scheduleFri: Type.Optional(Type.Union([Type.String({ maxLength: 200 }), Type.Null()])),
  scheduleSat: Type.Optional(Type.Union([Type.String({ maxLength: 200 }), Type.Null()])),
  scheduleSun: Type.Optional(Type.Union([Type.String({ maxLength: 200 }), Type.Null()])),
  featured: Type.Boolean(),
  featuredOrder: Type.Optional(Type.Union([Type.Integer({ minimum: 0 }), Type.Null()])),
  supportAreas: Type.Array(Type.Object({
    supportArea: Type.Union([
      Type.Literal('adultClinical'),
      Type.Literal('childAdolescent'),
      Type.Literal('educational'),
      Type.Literal('psychologyScientist'),
    ]),
    primary: Type.Boolean(),
  })),
  specializations: Type.Array(Type.Object({
    label: LocalizedTextSchema,
  })),
  biography: LocalizedTextSchema,
  shortBio: Type.Optional(LocalizedTextSchema),
  conversationQuote: Type.Optional(LocalizedTextSchema),
  availabilityMessage: LocalizedTextSchema,
  media: Type.Optional(Type.Object({
    reference: Type.String({ minLength: 1, maxLength: 2_048 }),
    width: Type.Integer({ minimum: 1 }),
    height: Type.Integer({ minimum: 1 }),
    alt: LocalizedTextSchema,
  })),
}, { additionalProperties: false })

export type FullPsychologistMutation = Static<typeof FullPsychologistMutationSchema>

export const validateFullPsychologistMutation = (value: unknown): value is FullPsychologistMutation => {
  if (!Value.Check(FullPsychologistMutationSchema, value)) {
    return false
  }
  if (value.featured && (value.featuredOrder === undefined || value.featuredOrder === null)) {
    return false
  }
  if (!value.featured && value.featuredOrder !== null && value.featuredOrder !== undefined) {
    return false
  }
  if (value.availableOnline && (value.onlineRate === null || value.onlineRate === undefined)) {
    return false
  }
  if ((value.availableTbi || value.availableBsd || value.availableMalang) && (value.offlineRate === null || value.offlineRate === undefined)) {
    return false
  }
  return true
}

export const getFullPsychologistMutationErrors = (value: unknown): string[] => {
  const errors: string[] = []
  if (!Value.Check(FullPsychologistMutationSchema, value)) {
    for (const err of Value.Errors(FullPsychologistMutationSchema, value)) {
      const field = err.path.replace(/^\//, '').replace(/\//g, '.')
      errors.push(`${field ? `Field '${field}': ` : ''}${err.message}`)
    }
  }
  const obj = value as any
  if (obj && typeof obj === 'object') {
    if (obj.featured && (obj.featuredOrder === undefined || obj.featuredOrder === null)) {
      errors.push("Field 'featuredOrder' wajib diisi jika featured diaktifkan.")
    }
    if (!obj.featured && obj.featuredOrder !== null && obj.featuredOrder !== undefined) {
      errors.push("Field 'featuredOrder' harus null jika featured tidak diaktifkan.")
    }
    if (obj.availableOnline === true && (obj.onlineRate === null || obj.onlineRate === undefined)) {
      errors.push("Field 'onlineRate' wajib diisi jika mode online diaktifkan.")
    }
    if ((obj.availableTbi === true || obj.availableBsd === true || obj.availableMalang === true) && (obj.offlineRate === null || obj.offlineRate === undefined)) {
      errors.push("Field 'offlineRate' wajib diisi jika cabang offline diaktifkan.")
    }
  }
  return errors
}

export const validateArticleDraftMutation = (value: unknown): value is ArticleDraftMutation => (
  Value.Check(ArticleDraftMutationSchema, value)
)

export const validatePsychologistPublicLookup = (value: unknown): value is PsychologistPublicLookup => (
  Value.Check(PsychologistPublicLookupSchema, value)
)

export const validateArticlePublicLookup = (value: unknown): value is ArticlePublicLookup => (
  Value.Check(ArticlePublicLookupSchema, value)
)

const isPrivateIpv4Address = (hostname: string) => {
  const octets = hostname.split('.').map(Number)
  if (octets.length !== 4 || octets.some((octet) => !Number.isInteger(octet) || octet < 0 || octet > 255)) {
    return false
  }

  const [first, second] = octets
  return first === 0
    || first === 10
    || first === 127
    || (first === 100 && second >= 64 && second <= 127)
    || (first === 169 && second === 254)
    || (first === 172 && second >= 16 && second <= 31)
    || (first === 192 && second === 168)
    || (first === 198 && (second === 18 || second === 19))
    || first >= 224
}

const isPrivateHostname = (hostname: string) => {
  const normalizedHostname = hostname.toLowerCase().replace(/^\[|\]$/g, '')
  if (normalizedHostname === 'localhost'
    || normalizedHostname.endsWith('.localhost')
    || normalizedHostname.endsWith('.local')
    || normalizedHostname.endsWith('.internal')
    || normalizedHostname.endsWith('.home.arpa')) {
    return true
  }

  if (isPrivateIpv4Address(normalizedHostname)) {
    return true
  }

  if (normalizedHostname.includes(':')) {
    const mappedIpv4Address = normalizedHostname.slice(normalizedHostname.lastIndexOf(':') + 1)
    return normalizedHostname === '::'
      || normalizedHostname === '::1'
      || normalizedHostname.startsWith('fc')
      || normalizedHostname.startsWith('fd')
      || /^fe[89ab]/.test(normalizedHostname)
      || (normalizedHostname.includes('ffff:') && isPrivateIpv4Address(mappedIpv4Address))
  }

  return false
}

const isSafeObjectKey = (reference: string) => {
  if (!reference.startsWith('media/') || reference.includes('\\') || reference.includes('%')) {
    return false
  }

  const segments = reference.split('/')
  return segments.length >= 3
    && segments.every((segment) => /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(segment))
    && segments.every((segment) => segment !== '.' && segment !== '..')
}

export const validateMediaReference = (reference: string, policy: MediaReferencePolicy) => {
  if (reference !== reference.trim() || reference.startsWith('//')) {
    return false
  }

  if (isSafeObjectKey(reference)) {
    return true
  }

  let mediaUrl: URL
  try {
    mediaUrl = new URL(reference)
  } catch {
    return false
  }

  const hostname = mediaUrl.hostname.toLowerCase()
  const allowedHosts = new Set(policy.publicHosts.map((host) => host.toLowerCase().replace(/\.$/, '')))
  let decodedPathname: string
  try {
    decodedPathname = decodeURIComponent(mediaUrl.pathname)
  } catch {
    return false
  }

  return mediaUrl.protocol === 'https:'
    && mediaUrl.username === ''
    && mediaUrl.password === ''
    && (mediaUrl.port === '' || mediaUrl.port === '443')
    && mediaUrl.search === ''
    && mediaUrl.hash === ''
    && hostname !== ''
    && !hostname.endsWith('.')
    && !isPrivateHostname(hostname)
    && allowedHosts.has(hostname)
    && decodedPathname !== '/'
    && !decodedPathname.includes('\\')
    && !decodedPathname.split('/').some((segment) => segment === '.' || segment === '..')
}

export const validateMediaMutation = (
  value: unknown,
  policy: MediaReferencePolicy,
): value is MediaMutation => (
  Value.Check(MediaMutationSchema, value)
  && validateMediaReference(value.reference, policy)
)

export const UserRoleSchema = Type.Union([Type.Literal('superadmin'), Type.Literal('admin'), Type.Literal('psychologist'), Type.Literal('custom')])
export const UserStatusSchema = Type.Union([Type.Literal('active'), Type.Literal('inactive'), Type.Literal('suspended')])

export const EmailSchema = Type.String({ minLength: 3, maxLength: 254, pattern: '^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}$' })

export const UserDtoSchema = Type.Object({
  id: IdentifierSchema,
  email: EmailSchema,
  name: Type.String({ minLength: 1, maxLength: 120 }),
  role: UserRoleSchema,
  status: UserStatusSchema,
  psychologistId: NullableIdentifierSchema,
  lastLoginAt: NullableTimestampSchema,
  /** Minutes of inactivity before sign-out (default 15). Optional so older records and fixtures stay valid. */
  idleTimeoutMinutes: Type.Optional(Type.Integer({ minimum: 5, maximum: 120 })),
  /** Only for the "custom" role: module id to granted letters (see access.ts). */
  permissions: Type.Optional(Type.Record(Type.String(), Type.String())),
  createdAt: TimestampSchema,
  updatedAt: TimestampSchema,
}, { additionalProperties: false })

export const IDLE_TIMEOUT_DEFAULT_MINUTES = 15
export const IDLE_TIMEOUT_MIN_MINUTES = 5
export const IDLE_TIMEOUT_MAX_MINUTES = 120

export const CreateUserMutationSchema = Type.Object({
  email: EmailSchema,
  name: Type.String({ minLength: 1, maxLength: 120 }),
  password: Type.String({ minLength: 8, maxLength: 128 }),
  role: UserRoleSchema,
  psychologistId: Type.Optional(NullableIdentifierSchema),
}, { additionalProperties: false })

export const LoginCredentialsSchema = Type.Object({
  email: EmailSchema,
  password: Type.String({ minLength: 1, maxLength: 128 }),
}, { additionalProperties: false })

export type UserRole = typeof USER_ROLES[number]
export type UserStatus = typeof USER_STATUSES[number]
export type UserDto = Static<typeof UserDtoSchema>
export type CreateUserMutation = Static<typeof CreateUserMutationSchema>
export type LoginCredentials = Static<typeof LoginCredentialsSchema>

export type HeroSlideLayout = Static<typeof HeroSlideLayoutSchema>
export type HeroSlideIcon = Static<typeof HeroSlideIconSchema>
export type HeroSlideItem = Static<typeof HeroSlideItemSchema>
export type HeroCampaignTheme = Static<typeof HeroCampaignThemeSchema>
export type HeroCampaignIcon = Static<typeof HeroCampaignIconSchema>
export type HeroCampaignItem = Static<typeof HeroCampaignItemSchema>
export type HeroCampaigns = Static<typeof HeroCampaignsSchema>

export const validateCreateUserMutation = (value: unknown): value is CreateUserMutation => (
  Value.Check(CreateUserMutationSchema, value)
)

export const validateLoginCredentials = (value: unknown): value is LoginCredentials => (
  Value.Check(LoginCredentialsSchema, value)
)

/** Parts that disappear with a hidden block: their words and pictures must not travel to visitors either. */
const HERO_PARTS_OF_BLOCK: Record<string, readonly string[]> = {
  sticker: ['stickerText'],
  caption: ['captionTitle', 'captionText'],
  kittensBox: ['kittens'],
  tabbyBox: ['tabby'],
  circle: ['circlePhoto'],
  normCard: ['normLabel', 'normImage'],
  typeCard: ['typeLabel', 'typeImage'],
  matchCard: ['matchTitle', 'matchText', 'matchHint', 'avatars', 'avatar1', 'avatar2', 'avatar3', 'avatar4'],
  avatars: ['avatar1', 'avatar2', 'avatar3', 'avatar4'],
  pill: ['pillText'],
  leftSheet: ['leftImage'],
  rightSheet: ['rightImage'],
  badge: ['badgeText'],
  stat: ['statNumber', 'statText', 'statSource'],
  quote: ['quoteText', 'quoteAuthor'],
  focus: ['focusTitle', 'focusList'],
  facts: ['fact1Title', 'fact1Text', 'fact2Title', 'fact2Text', 'fact3Title', 'fact3Text'],
}

/** A slide as visitors receive it: what staff hid is left out. (Tag, description and buttons are required fields and stay.) */
export const stripHiddenHeroSlide = (slide: HeroSlideItem): HeroSlideItem => {
  const hidden = new Set((slide.elements ?? []).filter((element) => element.hidden).map((element) => element.key))
  if (hidden.size === 0) return slide
  const gone = new Set([...hidden].flatMap((key) => HERO_PARTS_OF_BLOCK[key] ?? []))
  const result: HeroSlideItem = {
    ...slide,
    elements: slide.elements!
      .filter((element) => !gone.has(element.key))
      .map((element) => (element.hidden ? { key: element.key, hidden: true } : element)),
  }
  for (const field of ['location', 'note', 'steps', 'chips'] as const) if (hidden.has(field)) delete result[field]
  if (hidden.has('photo')) {
    delete result.media
    delete result.mediaEn
  }
  return result
}

export const stripHiddenHeroParts = <T extends { content: LandingContentMutation } | null>(landing: T): T => {
  if (!landing) return landing
  const sections = landing.content.sections.map((section) =>
    section.key === 'hero' && section.slideItems ? { ...section, slideItems: section.slideItems.map(stripHiddenHeroSlide) } : section)
  return { ...landing, content: { ...landing.content, sections } as LandingContentMutation }
}

/** The testimonials the homepage shows, in order. */
export const homepageTestimonials = <T extends { position: number; title: { id: string }; description: { id: string } }>(
  section: { items: readonly T[]; display?: { homepageCount: number; hiddenKeys: readonly string[] } },
): T[] => {
  const hidden = new Set(section.display?.hiddenKeys ?? [])
  return [...section.items]
    .sort((left, right) => left.position - right.position)
    .filter((item) => !hidden.has(testimonialKey(item)))
    .slice(0, section.display?.homepageCount ?? TESTIMONIALS_HOMEPAGE_DEFAULT)
}

/**
 * Visitors receive only the testimonials that are shown, however few that is. A hidden one is never sent: the client may
 * have withdrawn it. The hidden markers are not sent either.
 */
export const trimPublicTestimonials = <T extends { content: LandingContentMutation } | null>(landing: T): T => {
  if (!landing) return landing
  const sections = landing.content.sections.map((section) => {
    if (section.key !== 'clientStories') return section
    const shown = homepageTestimonials(section)
    const { display: _display, ...rest } = section
    return { ...rest, items: shown.map((item, position) => ({ ...item, position })) }
  })
  return { ...landing, content: { ...landing.content, sections } as LandingContentMutation }
}

