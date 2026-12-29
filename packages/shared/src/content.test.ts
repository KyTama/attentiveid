import { describe, expect, it } from 'bun:test'
import { Value } from '@sinclair/typebox/value'
import {
  ARTICLE_LIFECYCLE_STATES,
  ARTICLE_REVISION_STATES,
  createDefaultLandingContent,
  DEFAULT_LANDING_CONTENT,
  DEFAULT_LANDING_SECTION_ORDER,
  DEFAULT_OUR_LOCATIONS_SECTION,
  generateSafeCmsId,
  getDefaultLandingSection,
  getLandingContentMutationErrors,
  getLandingContentValidationIssues,
  HeroSlideItemSchema,
  HIGHLIGHT_ALLOWED_IMAGE_MIMES,
  HIGHLIGHT_ALLOWED_VIDEO_MIMES,
  HIGHLIGHT_VIDEO_MAX_BYTES,
  HIGHLIGHT_VIDEO_MAX_DURATION_SECONDS,
  HIGHLIGHT_VIDEO_SOFT_WARN_BYTES,
  inferMediaMimeType,
  isVideoMediaReference,
  LANDING_IMAGE_MAX_BYTES,
  LANDING_REPEATER_BOUNDS,
  LANDING_SECTION_ORDER,
  type LandingContentMutation,
  MEDIA_LIFECYCLE_STATES,
  normalizeLandingContentMutation,
  OUR_LOCATIONS_BOUNDS,
  PSYCHOLOGIST_LIFECYCLE_STATES,
  resolveLandingSectionOrder,
  stripHiddenHeroParts,
  trimPublicTestimonials,
  validateArticleDraftMutation,
  validateLandingContentMutation,
  validateMediaMutation,
  validateMediaReference,
  validateArticlePublicLookup,
  validatePsychologistMutation,
  validatePsychologistPublicLookup,
} from './content'

const localized = (id: string, en: string) => ({ id, en })

const stableItem = (id: string) => ({
  id,
  position: Number(id.match(/\d+$/)?.[0] ?? 1) - 1,
  title: localized(`Judul ${id}`, `Title ${id}`),
  description: localized(`Deskripsi ${id}`, `Description ${id}`),
})

const validLegacyNineSectionMutation = () => ({
  sections: [
    {
      key: 'hero',
      visible: true,
      headline: localized('Dukungan yang terasa dekat', 'Support that feels close'),
      description: localized('Mulai dari sini.', 'Start here.'),
      primaryCta: localized('Cari psikolog', 'Find a psychologist'),
      secondaryCta: localized('Kenali layanan', 'Explore services'),
      items: [stableItem('metric-1'), stableItem('metric-2'), stableItem('metric-3')],
    },
    {
      key: 'supportExplorer',
      visible: true,
      headline: localized('Temukan dukungan', 'Find support'),
      description: localized('Pilih kebutuhanmu.', 'Choose what you need.'),
      items: [stableItem('support-1'), stableItem('support-2'), stableItem('support-3')],
    },
    {
      key: 'carePromise',
      visible: true,
      headline: localized('Pendampingan tepercaya', 'Care you can trust'),
      description: localized('Bukti yang bermakna.', 'Meaningful proof.'),
      items: [stableItem('metric-1'), stableItem('metric-2'), stableItem('metric-3')],
    },
    {
      key: 'featuredPsychologists',
      visible: true,
      headline: localized('Psikolog kami', 'Our psychologists'),
      description: localized('Satu tim, satu sumber data.', 'One team, one source of truth.'),
    },
    {
      key: 'careJourney',
      visible: true,
      headline: localized('Langkah konsultasi', 'Your care journey'),
      description: localized('Alur yang jelas.', 'A clear path.'),
      items: [stableItem('journey-1'), stableItem('journey-2'), stableItem('journey-3')],
    },
    {
      key: 'clientStories',
      visible: true,
      headline: localized('Cerita klien', 'Client stories'),
      description: localized('Pengalaman nyata.', 'Real experiences.'),
      items: [stableItem('story-1'), stableItem('story-2'), stableItem('story-3')],
    },
    {
      key: 'consultationReassurance',
      visible: true,
      headline: localized('Konsultasi tanpa tekanan', 'Consultation without pressure'),
      description: localized('Kamu tetap memegang kendali.', 'You remain in control.'),
      sessionLabel: localized('Konsultasi online mulai dari', 'Online consultation starts from'),
      price: localized('Rp475.000', 'IDR 475,000'),
      priceUnit: localized('per sesi konsultasi', 'per consultation session'),
      primaryCta: localized('Tanya jadwal dan biaya', 'Ask about schedule and pricing'),
    },
    {
      key: 'frequentlyAskedQuestions',
      visible: true,
      headline: localized('Pertanyaan umum', 'Frequently asked questions'),
      description: localized('Jawaban sebelum memulai.', 'Answers before you begin.'),
      items: [stableItem('faq-1'), stableItem('faq-2'), stableItem('faq-3')],
    },
    {
      key: 'closingInvitation',
      visible: true,
      headline: localized('Siap memulai?', 'Ready to begin?'),
      description: localized('Hubungi tim kami.', 'Contact our team.'),
      primaryCta: localized('Mulai konsultasi', 'Start a consultation'),
      contact: localized('WhatsApp Attentive.id', 'Attentive.id WhatsApp'),
    },
  ],
})

const validLandingMutation = (): LandingContentMutation => ({
  sections: [
    ...validLegacyNineSectionMutation().sections,
    structuredClone(DEFAULT_OUR_LOCATIONS_SECTION),
  ] as unknown as LandingContentMutation['sections'],
})

describe('shared content contracts', () => {
  it('locks the approved landing section order and design-safe repeater bounds', () => {
    expect(LANDING_SECTION_ORDER).toEqual([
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
    ])
    expect(DEFAULT_LANDING_SECTION_ORDER).toEqual([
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
    ])
    expect(LANDING_REPEATER_BOUNDS).toEqual({
      hero: { min: 3, max: 4 },
      supportExplorer: { min: 3, max: 6 },
      carePromise: { min: 3, max: 4 },
      careJourney: { min: 3, max: 5 },
      clientStories: { min: 3, max: 500 },
      frequentlyAskedQuestions: { min: 3, max: 10 },
    })
    expect(OUR_LOCATIONS_BOUNDS).toEqual({
      branches: { min: 1, max: 8 },
      reassurance: { min: 1, max: 4 },
    })
  })

  it('accepts one fixed-order bilingual landing aggregate', () => {
    expect(validateLandingContentMutation(validLandingMutation())).toBe(true)
  })

  it('accepts optional media references on sections and repeater items', () => {
    const withMedia = validLandingMutation()
    withMedia.sections[0]!.media = {
      reference: 'media/landing/hero-consultation.webp',
      width: 1600,
      height: 900,
      alt: localized('Konsultasi Tatap Muka', 'In-Person Consultation'),
    }
    withMedia.sections[1]!.items![0]!.media = {
      reference: 'media/landing/support-topic-1.webp',
      width: 600,
      height: 400,
    }
    expect(validateLandingContentMutation(withMedia)).toBe(true)

    // Supports dynamic hero slides (min 1, max 10)
    const withHeroSlides = validLandingMutation()
    withHeroSlides.sections[0]!.slides = [
      {
        reference: 'media/landing/hero-slide-1.webp',
        width: 1600,
        height: 900,
        alt: { id: 'Slide 1', en: 'Slide 1' },
      },
      {
        reference: 'media/landing/hero-slide-2.webp',
        width: 1600,
        height: 900,
      },
    ]
    expect(validateLandingContentMutation(withHeroSlides)).toBe(true)

    // Rejects empty slides array (min 1 required)
    const withEmptyHeroSlides = validLandingMutation()
    withEmptyHeroSlides.sections[0]!.slides = []
    expect(validateLandingContentMutation(withEmptyHeroSlides)).toBe(false)
  })

  it('rejects reordered sections and incomplete bilingual copy', () => {
    const reordered: any = validLandingMutation()
    ;[reordered.sections[0], reordered.sections[1]] = [reordered.sections[1]!, reordered.sections[0]!]

    const incomplete = validLandingMutation()
    Reflect.deleteProperty(incomplete.sections[0]!.headline, 'en')

    expect(validateLandingContentMutation(reordered)).toBe(false)
    expect(validateLandingContentMutation(incomplete)).toBe(false)
  })

  it('rejects repeater underflow, overflow, duplicate identity, and duplicate positions', () => {
    const underflow = validLandingMutation()
    underflow.sections[1]!.items = underflow.sections[1]!.items!.slice(0, 2)

    const overflow = validLandingMutation()
    overflow.sections[2]!.items = Array.from({ length: 5 }, (_, index) => stableItem(`metric-${index}`))

    const duplicateIdentity = validLandingMutation()
    duplicateIdentity.sections[4]!.items![1]!.id = duplicateIdentity.sections[4]!.items![0]!.id

    const duplicatePosition = validLandingMutation()
    duplicatePosition.sections[5]!.items![1]!.position = duplicatePosition.sections[5]!.items![0]!.position

    expect(validateLandingContentMutation(underflow)).toBe(false)
    expect(validateLandingContentMutation(overflow)).toBe(false)
    expect(validateLandingContentMutation(duplicateIdentity)).toBe(false)
    expect(validateLandingContentMutation(duplicatePosition)).toBe(false)
  })

  it('requires managed hero metrics and core consultation pricing copy', () => {
    const missingMetrics = validLandingMutation()
    Reflect.deleteProperty(missingMetrics.sections[0], 'items')

    const incompletePricing = validLandingMutation()
    Reflect.deleteProperty(incompletePricing.sections[6], 'price')

    expect(validateLandingContentMutation(missingMetrics)).toBe(false)
    expect(validateLandingContentMutation(incompletePricing)).toBe(false)
  })

  it('exposes complete lifecycle vocabulary and public lookup discriminants', () => {
    expect(PSYCHOLOGIST_LIFECYCLE_STATES).toEqual(['draft', 'active', 'inactive', 'archived'])
    expect(ARTICLE_LIFECYCLE_STATES).toEqual(['draft', 'published', 'unpublished', 'archived'])
    expect(ARTICLE_REVISION_STATES).toEqual(['draft', 'inReview', 'approved', 'rejected'])
    expect(MEDIA_LIFECYCLE_STATES).toEqual(['active', 'orphaned', 'deleted'])
    expect(validatePsychologistPublicLookup({
      status: 'unavailable',
      psychologist: { slug: 'syazka', name: 'Syazka Kirani Narindra', nickname: 'Syazka' },
    })).toBe(true)
    expect(validatePsychologistPublicLookup({ status: 'notFound' })).toBe(true)
    expect(validatePsychologistPublicLookup({ status: 'not-found' })).toBe(false)
    expect(validateArticlePublicLookup({ status: 'notFound' })).toBe(true)
  })

  it('allowlists mutation fields and rejects privileged lifecycle or audit over-posting', () => {
    const psychologist = {
      slug: 'syazka',
      name: 'Syazka Kirani Narindra',
      nickname: 'Syazka',
      credential: 'M.Psi., Psikolog',
      supportArea: 'adultClinical',
      specializations: ['Trauma'],
      experienceYears: 6,
      licenseNumber: '20190974-2021-02-1552',
      bookingUrl: 'https://wa.me/6285156410912',
      featured: true,
      featuredOrder: 1,
    }
    const article = {
      slug: 'mengenal-kecemasan',
      title: localized('Mengenal kecemasan', 'Understanding anxiety'),
      summary: localized('Ringkasan.', 'Summary.'),
      body: localized('Isi artikel.', 'Article body.'),
    }
    const landing = validLandingMutation()

    expect(validatePsychologistMutation(psychologist)).toBe(true)
    expect(validatePsychologistMutation({ ...psychologist, status: 'active' })).toBe(false)
    expect(validateArticleDraftMutation(article)).toBe(true)
    expect(validateArticleDraftMutation({ ...article, ownerPsychologistId: crypto.randomUUID() })).toBe(false)
    expect(validateArticleDraftMutation({ ...article, reviewerId: crypto.randomUUID() })).toBe(false)
    expect(validateLandingContentMutation({ ...landing, publishedRevisionId: crypto.randomUUID() })).toBe(false)
    expect(validateLandingContentMutation({ ...landing, tokenDigest: 'secret' })).toBe(false)
  })

  it('accepts approved object keys and allowlisted HTTPS media hosts', () => {
    const policy = { publicHosts: ['cdn.attentive.id', 'media.attentive.id'] }

    expect(validateMediaReference('media/psychologists/syazka/profile.webp', policy)).toBe(true)
    expect(validateMediaReference('https://cdn.attentive.id/psychologists/syazka.webp', policy)).toBe(true)
    expect(validateMediaMutation({
      reference: 'media/psychologists/syazka/profile.webp',
      width: 800,
      height: 1000,
      alt: localized('Potret Syazka', 'Portrait of Syazka'),
    }, policy)).toBe(true)
  })

  it('rejects credentials, unsafe schemes, protocol-relative URLs, private hosts, and traversal keys', () => {
    const policy = { publicHosts: ['cdn.attentive.id', 'localhost', '127.0.0.1'] }
    const unsafeReferences = [
      'http://cdn.attentive.id/image.webp',
      '//cdn.attentive.id/image.webp',
      'https://user:password@cdn.attentive.id/image.webp',
      'https://localhost/image.webp',
      'https://127.0.0.1/image.webp',
      'https://169.254.169.254/latest/meta-data',
      'https://10.0.0.1/image.webp',
      'https://cdn.attentive.id/%E0%A4%A',
      'javascript:alert(1)',
      '/media/image.webp',
      'media/../secret.txt',
      'uploads/image.webp',
    ]

    for (const reference of unsafeReferences) {
      expect(validateMediaReference(reference, policy), reference).toBe(false)
    }
  })

  it('normalizes duplicate or invalid IDs, gaps in positions, 1-sided bilingual text, and extra properties', () => {
    const dirty: any = validLandingMutation()
    dirty.sections.reverse()
    dirty.extraUnknownField = 'should-strip'
    dirty.sections.find((s: any) => s.key === 'hero').slideItems = [
      {
        id: '   ',
        tabLabel: { id: '', en: '' },
        location: { id: 'Jakarta', en: '' },
        tag: { id: 'Tag ID', en: '' },
        headline: { id: 'Headline ID', en: 'Headline EN' },
        description: { id: 'Desc ID', en: 'Desc EN' },
        primaryCta: { id: 'CTA 1', en: '' },
        secondaryCta: { id: '', en: 'CTA 2 EN' },
      },
    ]
    const stories = dirty.sections.find((s: any) => s.key === 'clientStories')
    stories.items = [
      { id: 'dup-id', position: 5, title: { id: 'Klien A', en: '' }, description: { id: 'Bagus', en: '' }, extraKey: 123 },
      { id: 'dup-id', position: 9, title: { id: '', en: 'Client B' }, description: { id: 'Nyaman', en: 'Comfortable' } },
      { id: ' invalid id!! ', position: 0, title: { id: 'Klien C', en: 'Client C' }, description: { id: 'Sangat baik', en: 'Very good' } },
    ]

    const normalized: any = normalizeLandingContentMutation(dirty)
    expect(normalized.extraUnknownField).toBeUndefined()
    expect(normalized.sections.map((s: any) => s.key)).toEqual([...LANDING_SECTION_ORDER])
    const normStories = normalized.sections.find((s: any) => s.key === 'clientStories')
    expect(normStories.items.map((i: any) => i.position)).toEqual([0, 1, 2])
    expect(normStories.items.map((i: any) => i.id)).toEqual(['dup-id', 'dup-id-2', 'invalid-id--'])
    expect(normStories.items[0].title).toEqual({ id: 'Klien A', en: 'Klien A' })
    expect(normStories.items[1].title).toEqual({ id: 'Client B', en: 'Client B' })
    expect(normStories.items[0].extraKey).toBeUndefined()

    const normHero = normalized.sections.find((s: any) => s.key === 'hero')
    expect(normHero.slideItems[0].id).toBe('hero-slide-1')
    expect(normHero.slideItems[0].tabLabel).toBeUndefined()
    expect(normHero.slideItems[0].location).toEqual({ id: 'Jakarta', en: 'Jakarta' })
    expect(validateLandingContentMutation(normalized)).toBe(true)

    // Still catches genuinely empty required copy on both languages
    normStories.items[0].title = { id: '', en: '' }
    const stillInvalid: any = normalizeLandingContentMutation(normalized)
    expect(getLandingContentMutationErrors(stillInvalid).length).toBeGreaterThan(0)
    expect(generateSafeCmsId('story')).toMatch(/^story-[A-Za-z0-9._-]+$/)
  })

  it('normalizes a legacy 9-section payload into a valid 10-section payload with ourLocations backfilled at index 9', () => {
    const legacy: any = validLegacyNineSectionMutation()
    legacy.sections.reverse()

    const normalized: any = normalizeLandingContentMutation(legacy)
    expect(normalized.sections).toHaveLength(10)
    expect(normalized.sections.map((s: any) => s.key)).toEqual([...LANDING_SECTION_ORDER])
    expect(normalized.sections[9]).toEqual(DEFAULT_OUR_LOCATIONS_SECTION)
    expect(normalized.sectionOrder).toBeUndefined()
    expect(validateLandingContentMutation(normalized)).toBe(true)
  })

  it('provides valid and immutable canonical defaults for all sections', () => {
    expect(validateLandingContentMutation(DEFAULT_LANDING_CONTENT)).toBe(true)
    expect(DEFAULT_OUR_LOCATIONS_SECTION.branches.map((b) => b.id)).toEqual(['tbi', 'bsd', 'malang'])
    expect(DEFAULT_OUR_LOCATIONS_SECTION.reassurance.map((r) => r.id)).toEqual(['privacy', 'access', 'flexibility'])

    const clonedSection = getDefaultLandingSection('ourLocations')
    clonedSection.branches[0]!.name.id = 'Mutated'
    expect(DEFAULT_OUR_LOCATIONS_SECTION.branches[0]!.name.id).toBe('Attentive Jakarta (TBI)')

    const clonedLanding = createDefaultLandingContent()
    clonedLanding.sections[0].headline.id = 'Mutated'
    expect(DEFAULT_LANDING_CONTENT.sections[0].headline.id).not.toBe('Mutated')
  })

  it('validates sectionOrder permutations and resolves fallback/incomplete orders', () => {
    const validOrder = [
      'hero',
      'ourLocations',
      'supportExplorer',
      'carePromise',
      'featuredPsychologists',
      'careJourney',
      'clientStories',
      'consultationReassurance',
      'frequentlyAskedQuestions',
      'closingInvitation',
    ] as const
    expect(validateLandingContentMutation({ ...validLandingMutation(), sectionOrder: [...validOrder] })).toBe(true)

    const duplicateOrder = [...validOrder]
    duplicateOrder[9] = 'hero'
    expect(validateLandingContentMutation({ ...validLandingMutation(), sectionOrder: duplicateOrder })).toBe(false)

    const shortOrder = validOrder.slice(0, 9)
    expect(validateLandingContentMutation({ ...validLandingMutation(), sectionOrder: shortOrder })).toBe(false)

    expect(resolveLandingSectionOrder(null)).toEqual([...DEFAULT_LANDING_SECTION_ORDER])
    expect(resolveLandingSectionOrder({ sectionOrder: [] })).toEqual([...DEFAULT_LANDING_SECTION_ORDER])
    expect(resolveLandingSectionOrder({
      sectionOrder: ['ourLocations', 'unknownKey', 'hero', 'ourLocations'],
    })).toEqual([
      'ourLocations',
      'hero',
      'supportExplorer',
      'carePromise',
      'featuredPsychologists',
      'careJourney',
      'clientStories',
      'consultationReassurance',
      'frequentlyAskedQuestions',
      'closingInvitation',
    ])

    const normalizedWithOrder: any = normalizeLandingContentMutation({
      ...validLandingMutation(),
      sectionOrder: ['ourLocations', 'hero'],
    })
    expect(normalizedWithOrder.sectionOrder).toEqual([
      'ourLocations',
      'hero',
      'supportExplorer',
      'carePromise',
      'featuredPsychologists',
      'careJourney',
      'clientStories',
      'consultationReassurance',
      'frequentlyAskedQuestions',
      'closingInvitation',
    ])
    expect(validateLandingContentMutation(normalizedWithOrder)).toBe(true)

    const wrapped = {
      content: {
        ...normalizedWithOrder,
      },
    }
    const stripped = stripHiddenHeroParts(wrapped)
    const trimmed = trimPublicTestimonials(stripped)
    expect(trimmed.content.sectionOrder).toEqual(normalizedWithOrder.sectionOrder)
    expect(trimmed.content.sections).toHaveLength(10)
  })

  it('validates and normalizes newly exposed optional fields and ourLocations bounds', () => {
    const rich: any = validLandingMutation()
    rich.sections[0].eyebrow = { id: 'Biro Psikologi', en: '' }
    rich.sections[1].actionLabel = { id: 'Selengkapnya', en: 'Learn more' }
    rich.sections[1].items[0].actionUrl = '  /our-services#individual  '
    rich.sections[3].viewAllLabel = { id: 'Lihat semua', en: 'View all' }
    rich.sections[3].viewAllUrl = '/psychologists'
    rich.sections[4].stepLabel = { id: 'Langkah', en: 'Step' }
    rich.sections[4].items[0].points = [{ id: 'Poin 1', en: '' }, { id: '', en: '' }]
    rich.sections[5].reviewPrompt = { id: 'Bagikan cerita', en: 'Share your story' }
    rich.sections[5].googleRatingLabel = { id: '5.0 di Google', en: '5.0 on Google' }
    rich.sections[5].googleActionLabel = { id: 'Lihat ulasan', en: 'See reviews' }
    rich.sections[5].googleActionUrl = 'https://maps.google.com/?q=attentive'
    rich.sections[6].primaryCtaUrl = 'https://booking.attentiveid.com/'
    rich.sections[6].included = [{ id: 'Konsultasi privat', en: 'Private consultation' }]
    rich.sections[6].onlineTitle = { id: 'Sesi Daring', en: 'Online Session' }
    rich.sections[6].onlineDescription = { id: 'Dari mana saja', en: 'From anywhere' }
    rich.sections[6].offlineTitle = { id: 'Tatap Muka', en: 'In-Person' }
    rich.sections[6].offlineDescription = { id: 'Di klinik kami', en: 'At our clinics' }
    rich.sections[6].imageCaption = { id: 'Keterangan', en: 'Caption' }
    rich.sections[8].bookingCta = { id: 'Booking Sekarang', en: 'Book Now' }
    rich.sections[8].bookingCtaUrl = 'https://booking.attentiveid.com/'
    rich.sections[8].primaryCtaUrl = '/psychologists'
    rich.sections[8].contactUrl = 'https://wa.me/6285156410912'

    const normalized: any = normalizeLandingContentMutation(rich)
    expect(validateLandingContentMutation(normalized)).toBe(true)
    expect(normalized.sections[0].eyebrow).toEqual({ id: 'Biro Psikologi', en: 'Biro Psikologi' })
    expect(normalized.sections[1].items[0].actionUrl).toBe('/our-services#individual')
    expect(normalized.sections[4].items[0].points).toEqual([{ id: 'Poin 1', en: 'Poin 1' }])
    expect(normalized.sections[6].included).toEqual([{ id: 'Konsultasi privat', en: 'Private consultation' }])
    expect(normalized.sections[8].bookingCta).toEqual({ id: 'Booking Sekarang', en: 'Book Now' })

    // Empty included array is omitted so minItems: 1 is respected
    rich.sections[6].included = [{ id: '', en: '' }]
    const omittedEmptyIncluded: any = normalizeLandingContentMutation(rich)
    expect(omittedEmptyIncluded.sections[6].included).toBeUndefined()
    expect(validateLandingContentMutation(omittedEmptyIncluded)).toBe(true)

    // ourLocations bounds & ordering constraints
    const emptyBranches: any = validLandingMutation()
    emptyBranches.sections[9].branches = []
    expect(validateLandingContentMutation(emptyBranches)).toBe(false)

    const duplicateBranchId: any = validLandingMutation()
    duplicateBranchId.sections[9].branches[1].id = duplicateBranchId.sections[9].branches[0].id
    expect(validateLandingContentMutation(duplicateBranchId)).toBe(false)

    const badBranchPosition: any = validLandingMutation()
    badBranchPosition.sections[9].branches[1].position = 9
    expect(validateLandingContentMutation(badBranchPosition)).toBe(false)

    const emptyReassurance: any = validLandingMutation()
    emptyReassurance.sections[9].reassurance = []
    expect(validateLandingContentMutation(emptyReassurance)).toBe(false)
  })

  it('maps validation failures into structured CmsValidationIssue metadata while preserving legacy string errors', () => {
    const invalid: any = validLandingMutation()
    invalid.sectionOrder = [...DEFAULT_LANDING_SECTION_ORDER]
    invalid.sectionOrder[2] = 'hero'
    invalid.sections[0].headline.en = ''
    invalid.sections[0].slideItems = [
      {
        id: 'slide-1',
        tag: localized('Tag', 'Tag'),
        headline: localized('Judul', 'Title'),
        description: localized('Desk', 'Desc'),
        primaryCta: localized('CTA 1', 'CTA 1'),
        secondaryCta: localized('CTA 2', 'CTA 2'),
      },
      {
        id: 'slide-2',
        tag: localized('Tag 2', 'Tag 2'),
        headline: { id: 'Judul 2', en: '' },
        description: localized('Desk 2', 'Desc 2'),
        primaryCta: localized('CTA 1', 'CTA 1'),
        secondaryCta: localized('CTA 2', 'CTA 2'),
      },
    ]
    invalid.sections[0].campaigns = {
      eyebrow: localized('Promo', 'Promo'),
      description: localized('Desk', 'Desc'),
      cards: [
        {
          id: 'card-1',
          badge: localized('Baru', 'New'),
          title: { id: '', en: 'Card EN' },
          description: localized('Desk', 'Desc'),
          cta: localized('Cek', 'Check'),
        },
      ],
    }
    invalid.sections[0].items[0].title.en = ''
    invalid.sections[4].items[0].points = [localized('Ok', 'Ok'), { id: 'Poin', en: '' }]
    invalid.sections[6].price.en = ''
    invalid.sections[9].branches[1].name.id = ''
    invalid.sections[9].branches[1].id = ''

    const issues = getLandingContentValidationIssues(invalid)
    expect(issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: '/sections/0/headline/en',
          sectionKey: 'hero',
          heroSubTab: 'copy',
          fieldPath: 'headline',
          locale: 'en',
        }),
        expect.objectContaining({
          path: '/sections/0/slideItems/1/headline/en',
          sectionKey: 'hero',
          heroSubTab: 'slides',
          fieldPath: 'slideItems.1.headline',
          itemIndex: 1,
          locale: 'en',
        }),
        expect.objectContaining({
          path: '/sections/0/campaigns/cards/0/title/id',
          sectionKey: 'hero',
          heroSubTab: 'campaigns',
          fieldPath: 'campaigns.cards.0.title',
          itemIndex: 0,
          locale: 'id',
        }),
        expect.objectContaining({
          path: '/sections/0/items/0/title/en',
          sectionKey: 'hero',
          heroSubTab: 'metrics',
          fieldPath: 'items.0.title',
          itemIndex: 0,
          locale: 'en',
        }),
        expect.objectContaining({
          path: '/sections/4/items/0/points/1/en',
          sectionKey: 'careJourney',
          fieldPath: 'items.0.points.1',
          itemIndex: 0,
          locale: 'en',
        }),
        expect.objectContaining({
          path: '/sections/6/price/en',
          sectionKey: 'consultationReassurance',
          fieldPath: 'price',
          locale: 'en',
        }),
        expect.objectContaining({
          path: '/sections/9/branches/1/name/id',
          sectionKey: 'ourLocations',
          fieldPath: 'branches.1.name',
          itemIndex: 1,
          locale: 'id',
        }),
        expect.objectContaining({
          path: '/sections/9/branches/1/id',
          sectionKey: 'ourLocations',
          fieldPath: 'branches.1.id',
          itemIndex: 1,
        }),
        expect.objectContaining({
          path: '/sectionOrder',
          sectionKey: null,
          fieldPath: 'sectionOrder',
        }),
      ]),
    )

    const legacyErrors = getLandingContentMutationErrors(invalid)
    expect(legacyErrors.some((msg) => msg.startsWith("Field 'sections.0.headline.en':"))).toBe(true)
    expect(legacyErrors.some((msg) => msg.startsWith("Field 'sectionOrder':"))).toBe(true)

    const badOrder: any = validLandingMutation()
    badOrder.sections[9].branches[1].position = 5
    const orderIssues = getLandingContentValidationIssues(badOrder)
    expect(orderIssues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: '/sections/9/branches',
          sectionKey: 'ourLocations',
          fieldPath: 'branches',
        }),
      ]),
    )
    expect(getLandingContentMutationErrors(badOrder)).toContain(
      "Section 'ourLocations': urutan cabang atau ID cabang tidak valid.",
    )
  })

  it('keeps the shared contract runtime neutral and provider neutral', async () => {
    const source = await Bun.file(new URL('./content.ts', import.meta.url)).text()

    expect(source).not.toMatch(/from\s+['"][^'"]*(?:apps\/|@\/)/)
    expect(source).not.toMatch(/aws|s3|tencent|cloudflare|azure|gcp/i)
  })
})

it('accepts a public testimonial section with fewer than three shown, so the page still renders', () => {
  for (const count of [0, 2]) {
    const content = validLandingMutation()
    const sections = content.sections.map((section: any) => (section.key === 'clientStories' ? { ...section, items: section.items.slice(0, count) } : section))
    expect(validateLandingContentMutation({ ...content, sections })).toBe(true)
  }
})

describe('highlight video media contracts and helpers', () => {
  it('exports locked size, duration, and MIME limits', () => {
    expect(LANDING_IMAGE_MAX_BYTES).toBe(5 * 1024 * 1024)
    expect(HIGHLIGHT_VIDEO_MAX_BYTES).toBe(16 * 1024 * 1024)
    expect(HIGHLIGHT_VIDEO_SOFT_WARN_BYTES).toBe(10 * 1024 * 1024)
    expect(HIGHLIGHT_VIDEO_MAX_DURATION_SECONDS).toBe(30)
    expect(HIGHLIGHT_ALLOWED_IMAGE_MIMES).toEqual(['image/webp', 'image/png', 'image/jpeg'])
    expect(HIGHLIGHT_ALLOWED_VIDEO_MIMES).toEqual(['video/mp4', 'video/webm'])
  })

  it('detects video references and infers MIME types accurately', () => {
    expect(isVideoMediaReference('media/landing/hero-1-m0abc123.mp4')).toBe(true)
    expect(isVideoMediaReference('/media/landing/hero-1-m0abc123.WEBM?v=1#t=2')).toBe(true)
    expect(isVideoMediaReference('media/landing/hero-1-m0abc123.webp')).toBe(false)
    expect(isVideoMediaReference('media/landing/hero-1-m0abc123.mov')).toBe(false)
    expect(isVideoMediaReference(null)).toBe(false)
    expect(isVideoMediaReference('')).toBe(false)

    expect(inferMediaMimeType('media/landing/clip.mp4')).toBe('video/mp4')
    expect(inferMediaMimeType('/media/landing/clip.webm?cache=1')).toBe('video/webm')
    expect(inferMediaMimeType('media/landing/pic.png')).toBe('image/png')
    expect(inferMediaMimeType('media/landing/pic.jpg')).toBe('image/jpeg')
    expect(inferMediaMimeType('media/landing/pic.jpeg')).toBe('image/jpeg')
    expect(inferMediaMimeType('media/landing/pic.webp')).toBe('image/webp')
    expect(inferMediaMimeType(undefined)).toBe('image/webp')
  })

  it('accepts .mp4 and .webm references across hero.media, slideItems[].media, slideItems[].mediaEn, and slideItems[].elements[].media', () => {
    const raw: any = validLandingMutation()
    raw.sections[0].media = {
      reference: 'media/landing/hero-main-abc123-1a2b3c.mp4',
      width: 1280,
      height: 720,
      alt: localized('Video hero', 'Hero video'),
    }
    raw.sections[0].slideItems = [
      {
        id: 'practice',
        tag: localized('Tag', 'Tag'),
        headline: localized('Judul', 'Headline'),
        description: localized('Deskripsi', 'Description'),
        primaryCta: localized('Mulai', 'Start'),
        secondaryCta: localized('Lihat', 'View'),
        media: {
          reference: 'media/landing/slide-id-abc123-1a2b3c.mp4',
          width: 1280,
          height: 720,
        },
        mediaEn: {
          reference: 'media/landing/slide-en-abc123-1a2b3c.webm',
          width: 1280,
          height: 720,
        },
        elements: [
          {
            key: 'circlePhoto',
            media: {
              reference: 'media/landing/element-abc123-1a2b3c.webm',
              width: 640,
              height: 360,
            },
          },
        ],
      },
    ]

    const normalized = normalizeLandingContentMutation(raw)
    expect(validateLandingContentMutation(normalized)).toBe(true)
    const hero: any = normalized.sections[0]
    expect(hero.media.reference).toBe('media/landing/hero-main-abc123-1a2b3c.mp4')
    expect(hero.slideItems[0].media.reference).toBe('media/landing/slide-id-abc123-1a2b3c.mp4')
    expect(hero.slideItems[0].mediaEn.reference).toBe('media/landing/slide-en-abc123-1a2b3c.webm')
    expect(hero.slideItems[0].elements[0].media.reference).toBe('media/landing/element-abc123-1a2b3c.webm')
  })

  it('omits per-slide mediaFit from schema and strips stray mediaFit fields during normalization', () => {
    const baseSlide = {
      id: 'practice',
      tag: localized('Tag', 'Tag'),
      headline: localized('Judul', 'Headline'),
      description: localized('Deskripsi', 'Description'),
      primaryCta: localized('Mulai', 'Start'),
      secondaryCta: localized('Lihat', 'View'),
    }

    expect(Value.Check(HeroSlideItemSchema, baseSlide)).toBe(true)
    expect(Value.Check(HeroSlideItemSchema, { ...baseSlide, mediaFit: 'contain' })).toBe(false)

    const rawWithLegacyFit: any = validLandingMutation()
    rawWithLegacyFit.sections[0].slideItems = [
      { ...baseSlide, id: 'slide-legacy', mediaFit: 'contain' },
    ]
    expect(validateLandingContentMutation(rawWithLegacyFit)).toBe(false)

    const normalized: any = normalizeLandingContentMutation(rawWithLegacyFit)
    expect(validateLandingContentMutation(normalized)).toBe(true)
    expect('mediaFit' in normalized.sections[0].slideItems[0]).toBe(false)
  })
})
