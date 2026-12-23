import { asc, eq } from 'drizzle-orm';
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import {
    CONTENT_LOCALES,
    LANDING_SECTION_ORDER,
    validateLandingContentMutation,
    type LandingContentMutation,
    type LocalizedText
} from '@attentiveid/shared';
import * as schema from '../db/schema';

type LandingRevisionStatus = typeof schema.landingRevisionStatusEnum.enumValues[number];

export interface LandingRevisionProjection {
    id: string;
    aggregateId: string;
    revisionNumber: number;
    basedOnRevisionId: string | null;
    status: LandingRevisionStatus;
    createdAt: string;
    publishedAt: string | null;
    content: LandingContentMutation;
}

export interface LandingContentSource {
    findPublished(): Promise<LandingRevisionProjection | null>;
    findRevisionById(id: string): Promise<LandingRevisionProjection | null>;
    findDraftOrPublished?(): Promise<LandingRevisionProjection | null>;
}

export interface LandingContentRead {
    revision: Omit<LandingRevisionProjection, 'content'>;
    content: LandingContentMutation;
}

type LandingSectionInput = LandingContentMutation['sections'][number];

const encodeHeroExtraPayload = (section: LandingSectionInput): string | null => {
    if (section.key !== 'hero') return null;
    const extra: Record<string, unknown> = {};
    if (section.primaryCtaUrl !== undefined) extra.primaryCtaUrl = section.primaryCtaUrl;
    if (section.secondaryCtaUrl !== undefined) extra.secondaryCtaUrl = section.secondaryCtaUrl;
    if (section.slideItems) extra.slideItems = section.slideItems;
    if (section.campaigns) extra.campaigns = section.campaigns;
    return Object.keys(extra).length > 0 ? JSON.stringify(extra) : null;
};

const decodeTestimonialDisplay = (raw: string | null | undefined): { homepageCount: number; hiddenKeys: string[] } | null => {
    if (!raw?.startsWith('{')) return null;
    try {
        const parsed = JSON.parse(raw);
        return Number.isInteger(parsed?.homepageCount) && Array.isArray(parsed?.hiddenKeys)
            ? { homepageCount: parsed.homepageCount, hiddenKeys: parsed.hiddenKeys }
            : null;
    } catch {
        return null;
    }
};

export const decodeHeroExtraPayload = (raw: string | null | undefined): Record<string, unknown> => {
    if (!raw || !raw.trim().startsWith('{')) return {};
    try {
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') return {};
        const extra: Record<string, unknown> = {};
        if (typeof parsed.primaryCtaUrl === 'string') {
            extra.primaryCtaUrl = parsed.primaryCtaUrl;
        }
        if (typeof parsed.secondaryCtaUrl === 'string') {
            extra.secondaryCtaUrl = parsed.secondaryCtaUrl;
        }
        if (Array.isArray(parsed.slideItems)) {
            extra.slideItems = parsed.slideItems.map((item: unknown) => {
                if (!item || typeof item !== 'object') return item;
                const { mediaFit: _legacyMediaFit, ...rest } = item as Record<string, unknown>;
                return rest;
            });
        }
        if (parsed.campaigns && typeof parsed.campaigns === 'object') {
            extra.campaigns = parsed.campaigns;
        }
        return extra;
    } catch {
        return {};
    }
};

export const mapLandingSectionMutation = (section: LandingSectionInput, position: number) => {
    const heroExtraJson = encodeHeroExtraPayload(section);
    return {
        section: {
            key: section.key,
            position,
            visible: section.visible
        },
        media: 'media' in section ? section.media : undefined,
        slides: 'slides' in section ? section.slides : undefined,
        translations: CONTENT_LOCALES.map((locale) => ({
            locale,
            headline: section.headline[locale],
            description: section.description[locale],
            primaryCta: 'primaryCta' in section ? section.primaryCta[locale] : null,
            secondaryCta: 'secondaryCta' in section ? section.secondaryCta[locale] : null,
            // The otherwise unused contact column holds the JSON extras of the hero and of the testimonials.
            contact: section.key === 'hero'
                ? heroExtraJson
                : section.key === 'clientStories'
                    ? (section.display ? JSON.stringify(section.display) : null)
                    : ('contact' in section ? section.contact[locale] : null),
            sessionLabel: 'sessionLabel' in section ? section.sessionLabel[locale] : null,
            price: 'price' in section ? section.price[locale] : null,
            priceUnit: 'priceUnit' in section ? section.priceUnit[locale] : null
        })),
        items: 'items' in section
            ? section.items.map((item) => ({
                id: item.id,
                position: item.position,
                media: 'media' in item ? item.media : undefined,
                translations: CONTENT_LOCALES.map((locale) => ({
                    locale,
                    title: item.title[locale],
                    description: item.description[locale]
                }))
            }))
            : []
    };
};

const identifierPattern = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;

const toLandingRead = (projection: LandingRevisionProjection | null): LandingContentRead | null => {
    if (!projection || !validateLandingContentMutation(projection.content)) {
        return null;
    }

    const { content, ...revision } = projection;
    return { revision, content };
};

export const createLandingContentRepository = (source: LandingContentSource) => ({
    async getPublished(): Promise<LandingContentRead | null> {
        const projection = await source.findPublished();
        if (projection?.status !== 'published' || projection.publishedAt === null) {
            return null;
        }
        return toLandingRead(projection);
    },

    async getRevision(id: string): Promise<LandingContentRead | null> {
        if (!identifierPattern.test(id)) {
            return null;
        }
        return toLandingRead(await source.findRevisionById(id));
    },

    async getDraftOrPublished(): Promise<LandingContentMutation | null> {
        if (source.findDraftOrPublished) {
            const projection = await source.findDraftOrPublished();
            if (projection && validateLandingContentMutation(projection.content)) {
                return projection.content;
            }
        }
        const published = await source.findPublished();
        return published?.content ?? null;
    }
});

interface DrizzleLandingTranslationRow {
    locale: typeof CONTENT_LOCALES[number];
    headline: string;
    description: string;
    primaryCta: string | null;
    secondaryCta: string | null;
    contact: string | null;
    sessionLabel: string | null;
    price: string | null;
    priceUnit: string | null;
}

interface DrizzleLandingItemRow {
    id: string;
    position: number;
    translations: {
        locale: typeof CONTENT_LOCALES[number];
        title: string;
        description: string;
    }[];
}

interface DrizzleLandingSectionRow {
    key: typeof LANDING_SECTION_ORDER[number];
    position: number;
    visible: boolean;
    translations: DrizzleLandingTranslationRow[];
    items: DrizzleLandingItemRow[];
}

interface DrizzleMediaAttachmentRow {
    role: string;
    position: number;
    detachedAt: string | null;
    mediaObject?: {
        id: string;
        objectKey: string | null;
        publicUrl: string | null;
        width: number;
        height: number;
        altId: string;
        altEn: string;
    } | null;
}

interface DrizzleLandingRevisionRow {
    id: string;
    aggregateId: string;
    revisionNumber: number;
    basedOnRevisionId: string | null;
    status: LandingRevisionStatus;
    createdAt: string;
    publishedAt: string | null;
    sections: DrizzleLandingSectionRow[];
    mediaAttachments?: DrizzleMediaAttachmentRow[];
}

const localizedFromRows = <Row extends { locale: typeof CONTENT_LOCALES[number] }>(
    rows: readonly Row[],
    pick: (row: Row) => string | null
): LocalizedText | null => {
    const idRow = rows.find(({ locale }) => locale === 'id');
    const enRow = rows.find(({ locale }) => locale === 'en');
    const id = idRow ? pick(idRow) : null;
    const en = enRow ? pick(enRow) : null;
    return id && en ? { id, en } : null;
};

const mapSectionRow = (section: DrizzleLandingSectionRow, mediaAttachments?: DrizzleMediaAttachmentRow[]) => {
    const headline = localizedFromRows(section.translations, (row) => row.headline);
    const description = localizedFromRows(section.translations, (row) => row.description);
    if (!headline || !description) {
        return null;
    }

    const activeMedia = (mediaAttachments || []).filter((att) => !att.detachedAt && att.mediaObject);
    const sectionMediaAtt = activeMedia.find((att) => att.role === section.key && att.position === 0);
    const sectionMedia = sectionMediaAtt?.mediaObject ? {
        reference: sectionMediaAtt.mediaObject.objectKey || sectionMediaAtt.mediaObject.publicUrl || '',
        width: sectionMediaAtt.mediaObject.width,
        height: sectionMediaAtt.mediaObject.height,
        alt: {
            id: sectionMediaAtt.mediaObject.altId,
            en: sectionMediaAtt.mediaObject.altEn,
        }
    } : undefined;

    const base = {
        key: section.key,
        visible: section.visible,
        headline,
        description,
        ...(sectionMedia ? { media: sectionMedia } : {})
    };
    const items = section.items.map((item) => {
        const title = localizedFromRows(item.translations, (row) => row.title);
        const itemDescription = localizedFromRows(item.translations, (row) => row.description);
        if (!title || !itemDescription) return null;

        const itemMediaAtt = activeMedia.find((att) => att.role === `${section.key}_item` && att.position === item.position);
        const itemMedia = itemMediaAtt?.mediaObject ? {
            reference: itemMediaAtt.mediaObject.objectKey || itemMediaAtt.mediaObject.publicUrl || '',
            width: itemMediaAtt.mediaObject.width,
            height: itemMediaAtt.mediaObject.height,
            alt: {
                id: itemMediaAtt.mediaObject.altId,
                en: itemMediaAtt.mediaObject.altEn,
            }
        } : undefined;

        return {
            id: item.id,
            position: item.position,
            title,
            description: itemDescription,
            ...(itemMedia ? { media: itemMedia } : {})
        };
    });
    if (items.some((item) => item === null)) {
        return null;
    }

    if (section.key === 'hero') {
        const primaryCta = localizedFromRows(section.translations, (row) => row.primaryCta);
        const secondaryCta = localizedFromRows(section.translations, (row) => row.secondaryCta);
        const rawHeroExtra = section.translations.find((row) => row.contact)?.contact;
        const heroExtra = decodeHeroExtraPayload(rawHeroExtra);
        const heroSlideAtts = activeMedia
            .filter((att) => att.role === 'hero_slide')
            .sort((a, b) => a.position - b.position);

        const slides = heroSlideAtts.length > 0
            ? heroSlideAtts.map((att) => ({
                reference: att.mediaObject!.objectKey || att.mediaObject!.publicUrl || '',
                width: att.mediaObject!.width,
                height: att.mediaObject!.height,
                alt: {
                    id: att.mediaObject!.altId,
                    en: att.mediaObject!.altEn,
                }
            }))
            : undefined;

        return primaryCta && secondaryCta
            ? {
                ...base,
                key: section.key,
                primaryCta,
                secondaryCta,
                ...heroExtra,
                ...(slides ? { slides } : {}),
                items: items.filter((item) => item !== null)
            }
            : null;
    }
    if (section.key === 'consultationReassurance') {
        const sessionLabel = localizedFromRows(section.translations, (row) => row.sessionLabel);
        const price = localizedFromRows(section.translations, (row) => row.price);
        const priceUnit = localizedFromRows(section.translations, (row) => row.priceUnit);
        const primaryCta = localizedFromRows(section.translations, (row) => row.primaryCta);
        return sessionLabel && price && priceUnit && primaryCta
            ? { ...base, key: section.key, sessionLabel, price, priceUnit, primaryCta }
            : null;
    }
    if (section.key === 'closingInvitation') {
        const primaryCta = localizedFromRows(section.translations, (row) => row.primaryCta);
        const contact = localizedFromRows(section.translations, (row) => row.contact);
        return primaryCta && contact ? { ...base, key: section.key, primaryCta, contact } : null;
    }
    if (section.key === 'clientStories') {
        const display = decodeTestimonialDisplay(section.translations.find((row) => row.contact)?.contact);
        return { ...base, key: section.key, ...(display ? { display } : {}), items: items.filter((item) => item !== null) };
    }
    if (section.key === 'supportExplorer'
        || section.key === 'carePromise'
        || section.key === 'careJourney'
        || section.key === 'frequentlyAskedQuestions') {
        return { ...base, key: section.key, items: items.filter((item) => item !== null) };
    }
    return base;
};

const toProjection = (revision: DrizzleLandingRevisionRow | null | undefined): LandingRevisionProjection | null => {
    if (!revision) {
        return null;
    }

    const orderedSections = [...revision.sections].sort((left, right) => left.position - right.position);
    const mappedSections = orderedSections.map((sec) => mapSectionRow(sec, revision.mediaAttachments));
    if (mappedSections.some((section) => section === null)) {
        return null;
    }

    const content = { sections: mappedSections };
    if (!validateLandingContentMutation(content)) {
        return null;
    }

    return {
        id: revision.id,
        aggregateId: revision.aggregateId,
        revisionNumber: revision.revisionNumber,
        basedOnRevisionId: revision.basedOnRevisionId,
        status: revision.status,
        createdAt: revision.createdAt,
        publishedAt: revision.publishedAt,
        content
    };
};

const revisionWithContent = () => ({
    sections: {
        orderBy: [asc(schema.landingSections.position)],
        with: {
            translations: true as const,
            items: {
                orderBy: [asc(schema.landingItems.position)],
                with: { translations: true as const }
            }
        }
    },
    mediaAttachments: {
        with: {
            mediaObject: true as const
        }
    }
});

export const createDrizzleLandingContentSource = (
    database: PostgresJsDatabase<typeof schema>
): LandingContentSource => ({
    async findPublished() {
        const aggregate = await database.query.landingAggregates.findFirst({
            where: eq(schema.landingAggregates.singletonKey, true),
            with: {
                publishedRevision: { with: revisionWithContent() }
            }
        });
        return toProjection(aggregate?.publishedRevision as DrizzleLandingRevisionRow | null | undefined);
    },

    async findDraftOrPublished() {
        const aggregate = await database.query.landingAggregates.findFirst({
            where: eq(schema.landingAggregates.singletonKey, true),
            with: {
                activeDraftRevision: { with: revisionWithContent() },
                publishedRevision: { with: revisionWithContent() }
            }
        });
        const target = aggregate?.activeDraftRevision ?? aggregate?.publishedRevision;
        return toProjection(target as DrizzleLandingRevisionRow | null | undefined);
    },

    async findRevisionById(id) {
        const revision = await database.query.landingRevisions.findFirst({
            where: eq(schema.landingRevisions.id, id),
            with: revisionWithContent()
        });
        return toProjection(revision as DrizzleLandingRevisionRow | null | undefined);
    }
});
