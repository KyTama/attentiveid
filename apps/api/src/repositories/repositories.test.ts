import { describe, expect, test } from 'bun:test';
import {
    DEFAULT_LANDING_CONTENT,
    getDefaultLandingSection,
    validateLandingContentMutation,
    type LandingContentMutation
} from '@attentiveid/shared';
import {
    createLandingContentRepository,
    decodeHeroExtraPayload,
    mapLandingSectionMutation,
    toProjection,
    type LandingContentSource,
    type LandingRevisionProjection
} from './landing-content.repository';
import {
    createPsychologistsRepository,
    type CanonicalPsychologistRow,
    type PsychologistQuerySource
} from './psychologists.repository';
import {
    createArticlesRepository,
    type ArticlePublicRow,
    type ArticleQuerySource
} from './articles.repository';

const localized = (value: string) => ({ id: `${value} ID`, en: `${value} EN` });

const landingContent: LandingContentMutation = {
    sections: [
        {
            key: 'hero',
            visible: true,
            headline: localized('Hero'),
            description: localized('Hero description'),
            primaryCta: localized('Start'),
            secondaryCta: localized('Explore'),
            items: Array.from({ length: 3 }, (_, position) => ({
                id: `metric-${position}`,
                position,
                title: localized(`Metric ${position}`),
                description: localized(`Metric value ${position}`)
            }))
        },
        {
            key: 'supportExplorer',
            visible: true,
            headline: localized('Support'),
            description: localized('Support description'),
            items: Array.from({ length: 3 }, (_, position) => ({
                id: `support-${position}`,
                position,
                title: localized(`Support ${position}`),
                description: localized(`Support detail ${position}`)
            }))
        },
        {
            key: 'carePromise',
            visible: true,
            headline: localized('Promise'),
            description: localized('Promise description'),
            items: Array.from({ length: 3 }, (_, position) => ({
                id: `promise-${position}`,
                position,
                title: localized(`Promise ${position}`),
                description: localized(`Promise detail ${position}`)
            }))
        },
        {
            key: 'featuredPsychologists',
            visible: true,
            headline: localized('Featured'),
            description: localized('Featured description')
        },
        {
            key: 'careJourney',
            visible: true,
            headline: localized('Journey'),
            description: localized('Journey description'),
            items: Array.from({ length: 3 }, (_, position) => ({
                id: `journey-${position}`,
                position,
                title: localized(`Journey ${position}`),
                description: localized(`Journey detail ${position}`)
            }))
        },
        {
            key: 'clientStories',
            visible: true,
            headline: localized('Stories'),
            description: localized('Stories description'),
            items: Array.from({ length: 3 }, (_, position) => ({
                id: `story-${position}`,
                position,
                title: localized(`Story ${position}`),
                description: localized(`Story detail ${position}`)
            }))
        },
        {
            key: 'consultationReassurance',
            visible: true,
            headline: localized('Reassurance'),
            description: localized('Reassurance description'),
            sessionLabel: localized('Session label'),
            price: localized('Price'),
            priceUnit: localized('Price unit'),
            primaryCta: localized('Ask about pricing')
        },
        {
            key: 'frequentlyAskedQuestions',
            visible: true,
            headline: localized('FAQ'),
            description: localized('FAQ description'),
            items: Array.from({ length: 3 }, (_, position) => ({
                id: `faq-${position}`,
                position,
                title: localized(`Question ${position}`),
                description: localized(`Answer ${position}`)
            }))
        },
        {
            key: 'closingInvitation',
            visible: true,
            headline: localized('Closing'),
            description: localized('Closing description'),
            primaryCta: localized('Contact'),
            contact: localized('WhatsApp')
        },
        getDefaultLandingSection('ourLocations')
    ]
};

const landingRevision = (overrides: Partial<LandingRevisionProjection> = {}): LandingRevisionProjection => ({
    id: 'landing-revision-1',
    aggregateId: 'landing-aggregate-1',
    revisionNumber: 1,
    basedOnRevisionId: null,
    status: 'published',
    createdAt: '2026-09-09T00:00:00.000Z',
    publishedAt: '2026-09-09T01:00:00.000Z',
    content: landingContent,
    ...overrides
});

const psychologistRow = (overrides: Partial<CanonicalPsychologistRow> = {}): CanonicalPsychologistRow => ({
    id: 'psychologist-1',
    slug: 'syazka',
    status: 'active',
    name: 'Syazka Kirani Narindra',
    nickname: 'Syazka',
    featured: true,
    featuredOrder: 0,
    credential: 'M.Psi., Psikolog',
    experienceYears: 6,
    licenseNumber: 'SIPP-001',
    bookingUrl: 'https://wa.me/6285156410912',
    premiumBookingUrl: null,
    biography: localized('Biography'),
    availabilityMessage: localized('Available'),
    supportAreas: [{ supportArea: 'adultClinical', primary: true, position: 0 }],
    specializations: [
        { id: 'specialization-1', position: 0, label: localized('Trauma') },
        { id: 'specialization-2', position: 1, label: localized('Anxiety') }
    ],
    media: {
        reference: 'media/psychologists/syazka.webp',
        width: 600,
        height: 750,
        alt: localized('Profile photo')
    },
    ...overrides
});

describe('content repositories', () => {
    test('landing public read follows only the published pointer while explicit revision read supports preview', async () => {
        const published = landingRevision();
        const draft = landingRevision({
            id: 'landing-revision-2',
            revisionNumber: 2,
            status: 'draft',
            publishedAt: null
        });
        const source: LandingContentSource = {
            findPublished: async () => published,
            findRevisionById: async (id) => id === draft.id ? draft : null
        };
        const repository = createLandingContentRepository(source);

        expect((await repository.getPublished())?.revision.id).toBe(published.id);
        expect((await repository.getPublished())?.revision.id).not.toBe(draft.id);
        expect((await repository.getRevision(draft.id))?.revision.status).toBe('draft');
        expect(await repository.getRevision("revision' OR 1=1 --")).toBeNull();
    });

    test('hero section campaigns and portal controls round-trip through mutation mapping and validate when hidden or deleted', () => {
        const heroWithCustomCampaigns: LandingContentMutation['sections'][0] = {
            ...landingContent.sections[0],
            primaryCtaUrl: '/psychologists',
            secondaryCtaUrl: '#services',
            campaigns: {
                visible: true,
                showFloatingDock: false,
                eyebrow: localized('Custom Portals'),
                description: localized('Adjustable portal strip'),
                cards: [
                    {
                        id: 'portal-custom-1',
                        visible: true,
                        theme: 'emerald',
                        icon: 'shield',
                        badge: localized('Priority Access'),
                        title: localized('Corporate Wellness Portal'),
                        description: localized('Dedicated portal for enterprise teams'),
                        cta: localized('Open Portal'),
                        url: 'https://booking.attentiveid.com/corporate'
                    },
                    {
                        id: 'portal-hidden-2',
                        visible: false,
                        theme: 'gold',
                        icon: 'gift',
                        badge: localized('Hidden Offer'),
                        title: localized('Archived Promo'),
                        description: localized('Temporarily hidden card'),
                        cta: localized('Claim'),
                        url: 'https://free-session.attentiveid.com'
                    }
                ]
            }
        };

        const mapped = mapLandingSectionMutation(heroWithCustomCampaigns, 0);
        const idTranslation = mapped.translations.find((t) => t.locale === 'id');
        expect(idTranslation?.contact).toBeTruthy();

        const decoded = decodeHeroExtraPayload(idTranslation?.contact);
        expect(decoded.primaryCtaUrl).toBe('/psychologists');
        expect(decoded.campaigns).toEqual(heroWithCustomCampaigns.campaigns);

        const contentWithZeroCards: LandingContentMutation = {
            sections: [
                {
                    ...landingContent.sections[0],
                    campaigns: {
                        visible: false,
                        showFloatingDock: false,
                        eyebrow: localized('Hidden Portals'),
                        description: localized('No cards'),
                        cards: []
                    }
                },
                ...landingContent.sections.slice(1)
            ] as LandingContentMutation['sections']
        };
        expect(validateLandingContentMutation(contentWithZeroCards)).toBe(true);
    });

    test('psychologist directory normalizes adversarial search and bounds pagination before querying', async () => {
        let capturedQuery: Parameters<PsychologistQuerySource['listActive']>[0] | undefined;
        const source: PsychologistQuerySource = {
            listActive: async (query) => {
                capturedQuery = query;
                return [psychologistRow()];
            },
            findBySlug: async () => null
        };
        const repository = createPsychologistsRepository(source, { publicHosts: [] });

        const result = await repository.list({
            locale: 'en',
            search: "  100%_match' OR 1=1 --  ",
            supportArea: 'adultClinical',
            minimumExperienceYears: 3,
            limit: 9_999,
            offset: -20
        });

        expect(result).toHaveLength(1);
        expect(capturedQuery).toEqual({
            locale: 'en',
            search: "100\\%\\_match' OR 1=1 --",
            supportArea: 'adultClinical',
            minimumExperienceYears: 3,
            featuredOnly: false,
            limit: 50,
            offset: 0
        });
    });

    test('psychologist projections preserve active featured order, unavailable history, and safe media', async () => {
        const rows = new Map<string, CanonicalPsychologistRow>([
            ['syazka', psychologistRow()],
            ['inactive', psychologistRow({
                id: 'psychologist-2',
                slug: 'inactive',
                status: 'inactive',
                featured: false,
                featuredOrder: null
            })],
            ['archived', psychologistRow({
                id: 'psychologist-3',
                slug: 'archived',
                status: 'archived',
                featured: false,
                featuredOrder: null
            })],
            ['unsafe-media', psychologistRow({
                id: 'psychologist-4',
                slug: 'unsafe-media',
                featured: false,
                featuredOrder: null,
                media: {
                    reference: 'https://127.0.0.1/private.webp',
                    width: 600,
                    height: 750,
                    alt: localized('Unsafe')
                }
            })]
        ]);
        const source: PsychologistQuerySource = {
            listActive: async ({ featuredOnly }) => [...rows.values()].filter((row) => (
                row.status === 'active' && (!featuredOnly || row.featured)
            )),
            findBySlug: async (slug) => rows.get(slug) ?? null
        };
        const repository = createPsychologistsRepository(source, { publicHosts: [] });

        const featured = await repository.featured('id');
        expect(featured.map(({ id }) => id)).toEqual(['psychologist-1']);
        expect(featured[0]?.specializations).toEqual(['Trauma ID', 'Anxiety ID']);
        expect(featured[0]?.media).toMatchObject({ width: 600, height: 750 });
        expect(await repository.getBySlug('inactive', 'en')).toEqual({
            status: 'unavailable',
            psychologist: {
                slug: 'inactive',
                name: 'Syazka Kirani Narindra',
                nickname: 'Syazka'
            }
        });
        expect((await repository.getBySlug('archived', 'id')).status).toBe('unavailable');
        expect(await repository.getBySlug('missing', 'id')).toEqual({ status: 'notFound' });
        const unsafeLookup = await repository.getBySlug('unsafe-media', 'id');
        expect(unsafeLookup.status).toBe('found');
        if (unsafeLookup.status === 'found') {
            expect(unsafeLookup.psychologist.media).toBeUndefined();
        }
    });

    test('article public read follows only an approved published pointer', async () => {
        const approved: ArticlePublicRow = {
            articleId: 'article-1',
            slug: 'understanding-anxiety',
            articleStatus: 'published',
            revisionId: 'article-revision-1',
            revisionStatus: 'approved',
            title: localized('Understanding anxiety'),
            summary: localized('Article summary'),
            body: localized('Article body'),
            publishedAt: '2026-09-09T01:00:00.000Z'
        };
        const source: ArticleQuerySource = {
            findPublishedBySlug: async (slug) => slug === approved.slug ? approved : null
        };
        const repository = createArticlesRepository(source);

        expect((await repository.getPublishedBySlug(approved.slug)).status).toBe('found');
        expect(await repository.getPublishedBySlug("article' UNION SELECT secret --")).toEqual({ status: 'notFound' });

        const draftSource: ArticleQuerySource = {
            findPublishedBySlug: async () => ({ ...approved, revisionStatus: 'draft' })
        };
        expect(await createArticlesRepository(draftSource).getPublishedBySlug(approved.slug)).toEqual({ status: 'notFound' });
    });

    test('Drizzle adapters use parameterized builders and mutation mappers do not spread public DTOs', async () => {
        const files = [
            './landing-content.repository.ts',
            './psychologists.repository.ts',
            './articles.repository.ts'
        ];

        for (const file of files) {
            const source = await Bun.file(new URL(file, import.meta.url)).text();
            expect(source).not.toContain('sql.raw');
            expect(source).not.toMatch(/\.values\(\s*input\s*\)/);
        }
    });

    test('validates and preserves 5-slide hero v3 metadata including visibility and blank coming-soon CTA URLs', () => {
        const mutation: LandingContentMutation = {
            ...landingContent,
            sections: landingContent.sections.map((section) =>
                section.key === 'hero'
                    ? {
                          ...section,
                          primaryCtaUrl: '',
                          secondaryCtaUrl: '#locations',
                          slideItems: [
                              {
                                  id: 'big10-offer',
                                  visible: false,
                                  layout: 'big10',
                                  tabLabel: localized('Big 10 + sesi gratis'),
                                  tag: localized('Mulai dari mana saja'),
                                  headline: localized('Lihat kepribadian Anda'),
                                  description: localized('Tiga langkah sederhana.'),
                                  steps: [localized('Kenali profil')],
                                  chips: ['Kepribadian'],
                                  primaryCta: localized('Ikuti Big 10'),
                                  primaryCtaUrl: '',
                                  secondaryCta: localized('Klaim sesi pertama'),
                                  secondaryCtaUrl: 'https://free-session.attentiveid.com',
                              },
                          ],
                      }
                    : section
            ) as LandingContentMutation['sections'],
        };

        expect(validateLandingContentMutation(mutation)).toBe(true);
        const mappedHero = mapLandingSectionMutation(mutation.sections[0]!, 0);
        const decodedExtra = decodeHeroExtraPayload(mappedHero.translations[0]?.contact);

        expect(decodedExtra.primaryCtaUrl).toBe('');
        expect(decodedExtra.secondaryCtaUrl).toBe('#locations');
        expect(decodedExtra.slideItems).toHaveLength(1);
        expect((decodedExtra.slideItems as Array<Record<string, unknown>>)[0]?.visible).toBe(false);
        expect((decodedExtra.slideItems as Array<Record<string, unknown>>)[0]?.primaryCtaUrl).toBe('');

        const legacyDecoded = decodeHeroExtraPayload(
            JSON.stringify({
                slideItems: [{ id: 'hero-slide-1', mediaFit: 'contain', visible: true }],
            })
        );
        expect((legacyDecoded.slideItems as Array<Record<string, unknown>>)[0]).toEqual({
            id: 'hero-slide-1',
            visible: true,
        });
    });

    test('round-trips sectionOrder, structured extra fields, and ourLocations branch media through Drizzle projection', () => {
        const richContent: LandingContentMutation = {
            ...structuredClone(DEFAULT_LANDING_CONTENT),
            sectionOrder: [
                'hero',
                'supportExplorer',
                'carePromise',
                'featuredPsychologists',
                'careJourney',
                'clientStories',
                'ourLocations',
                'consultationReassurance',
                'frequentlyAskedQuestions',
                'closingInvitation'
            ]
        };

        richContent.sections[1] = {
            ...richContent.sections[1],
            eyebrow: localized('Layanan'),
            actionLabel: localized('Detail Layanan'),
            items: richContent.sections[1].items.map((item, idx) => ({
                ...item,
                actionUrl: `/layanan/${idx}`
            }))
        };
        richContent.sections[3] = {
            ...richContent.sections[3],
            viewAllLabel: localized('Lihat Semua Psikolog'),
            viewAllUrl: '/psikolog'
        };
        richContent.sections[4] = {
            ...richContent.sections[4],
            stepLabel: localized('Langkah'),
            items: richContent.sections[4].items.map((item, idx) => ({
                ...item,
                points: [localized(`Poin ${idx}.1`), localized(`Poin ${idx}.2`)]
            }))
        };
        richContent.sections[5] = {
            ...richContent.sections[5],
            reviewPrompt: localized('Bagaimana pengalamanmu?'),
            googleRatingLabel: localized('5.0 di Google'),
            googleActionLabel: localized('Beri Ulasan'),
            googleActionUrl: 'https://g.page/r/attentive'
        };
        richContent.sections[6] = {
            ...richContent.sections[6],
            primaryCtaUrl: '/booking',
            included: [localized('Sesi 60 menit')],
            onlineTitle: localized('Online'),
            onlineDescription: localized('Video aman'),
            offlineTitle: localized('Tatap Muka'),
            offlineDescription: localized('Ruang privat'),
            imageCaption: localized('Ruang konsultasi nyaman')
        };
        richContent.sections[8] = {
            ...richContent.sections[8],
            bookingCta: localized('Mulai Booking'),
            bookingCtaUrl: 'https://booking.attentiveid.com',
            primaryCtaUrl: '/booking',
            contactUrl: 'https://wa.me/6285156410912'
        };

        const mappedSections = richContent.sections.map((section, position) => mapLandingSectionMutation(section, position));
        const dbRow = {
            id: 'rev-rich-1',
            aggregateId: 'agg-1',
            revisionNumber: 5,
            basedOnRevisionId: null,
            status: 'published' as const,
            sectionOrder: richContent.sectionOrder,
            createdAt: '2026-10-01T00:00:00.000Z',
            publishedAt: '2026-10-01T01:00:00.000Z',
            sections: mappedSections.map((mapped) => ({
                key: mapped.section.key,
                position: mapped.section.position,
                visible: mapped.section.visible,
                extra: mapped.section.extra,
                translations: mapped.translations,
                items: mapped.items.map((item) => ({
                    id: item.id,
                    position: item.position,
                    translations: item.translations
                }))
            })),
            mediaAttachments: [
                {
                    role: 'ourLocations_branch',
                    position: 0,
                    detachedAt: null,
                    mediaObject: {
                        id: 'media-branch-0',
                        objectKey: 'media/landing/jakarta-v2.webp',
                        publicUrl: null,
                        width: 1200,
                        height: 800,
                        altId: 'Cabang Jakarta Terbaru',
                        altEn: 'Latest Jakarta Branch'
                    }
                }
            ]
        };

        const projected = toProjection(dbRow);
        expect(projected).not.toBeNull();
        expect(projected!.content.sectionOrder).toEqual(richContent.sectionOrder);
        expect(projected!.content.sections[1].eyebrow).toEqual(localized('Layanan'));
        expect(projected!.content.sections[1].actionLabel).toEqual(localized('Detail Layanan'));
        expect(projected!.content.sections[1].items[0]?.actionUrl).toBe('/layanan/0');
        expect(projected!.content.sections[3].viewAllUrl).toBe('/psikolog');
        expect(projected!.content.sections[4].stepLabel).toEqual(localized('Langkah'));
        expect(projected!.content.sections[4].items[0]?.points).toEqual([localized('Poin 0.1'), localized('Poin 0.2')]);
        expect(projected!.content.sections[5].googleActionUrl).toBe('https://g.page/r/attentive');
        expect(projected!.content.sections[6].included).toEqual([localized('Sesi 60 menit')]);
        expect(projected!.content.sections[6].imageCaption).toEqual(localized('Ruang konsultasi nyaman'));
        expect(projected!.content.sections[8].bookingCtaUrl).toBe('https://booking.attentiveid.com');
        expect(projected!.content.sections[9].branches[0]?.media?.reference).toBe('media/landing/jakarta-v2.webp');
    });

    test('hydrates legacy 9-row DB revisions with default ourLocations while still rejecting corrupted rows', () => {
        const legacyNine = landingContent.sections.slice(0, 9);
        const mappedNine = legacyNine.map((section, position) => mapLandingSectionMutation(section, position));

        const legacyProjection = toProjection({
            id: 'rev-legacy-9',
            aggregateId: 'agg-1',
            revisionNumber: 1,
            basedOnRevisionId: null,
            status: 'published',
            sectionOrder: null,
            createdAt: '2026-09-01T00:00:00.000Z',
            publishedAt: '2026-09-01T01:00:00.000Z',
            sections: mappedNine.map((mapped) => ({
                key: mapped.section.key,
                position: mapped.section.position,
                visible: mapped.section.visible,
                extra: mapped.section.extra,
                translations: mapped.translations,
                items: mapped.items.map((item) => ({
                    id: item.id,
                    position: item.position,
                    translations: item.translations
                }))
            })),
            mediaAttachments: []
        });

        expect(legacyProjection).not.toBeNull();
        expect(legacyProjection!.content.sections).toHaveLength(10);
        expect(legacyProjection!.content.sections[9]?.key).toBe('ourLocations');

        // Corrupted row: fewer than 3 items on hero repeater must still return null
        const corruptedSections = mappedNine.map((mapped, index) => ({
            key: mapped.section.key,
            position: mapped.section.position,
            visible: mapped.section.visible,
            extra: mapped.section.extra,
            translations: mapped.translations,
            items: (index === 0 ? mapped.items.slice(0, 2) : mapped.items).map((item) => ({
                id: item.id,
                position: item.position,
                translations: item.translations
            }))
        }));

        expect(toProjection({
            id: 'rev-corrupted',
            aggregateId: 'agg-1',
            revisionNumber: 2,
            basedOnRevisionId: null,
            status: 'published',
            sectionOrder: null,
            createdAt: '2026-09-02T00:00:00.000Z',
            publishedAt: '2026-09-02T01:00:00.000Z',
            sections: corruptedSections,
            mediaAttachments: []
        })).toBeNull();
    });
});
