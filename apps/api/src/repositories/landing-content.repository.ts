import { asc, eq } from 'drizzle-orm';
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import {
    CONTENT_LOCALES,
    LANDING_SECTION_ORDER,
    normalizeLandingContentMutation,
    validateLandingContentMutation,
    type LandingContentMutation,
    type LandingSectionKey,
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

export interface LandingDraftOrPublishedState {
    content: LandingContentMutation;
    revision: {
        id: string;
        revisionNumber: number;
        status: LandingRevisionStatus;
        createdAt: string;
        publishedAt: string | null;
    };
    activeDraftRevisionId: string | null;
    publishedRevisionId: string | null;
    currentRevisionId: string;
    hasActiveDraft: boolean;
}

export interface LandingContentSource {
    findPublished(): Promise<LandingRevisionProjection | null>;
    findRevisionById(id: string): Promise<LandingRevisionProjection | null>;
    findDraftOrPublished?(): Promise<LandingRevisionProjection | null>;
    findDraftOrPublishedState?(): Promise<{
        projection: LandingRevisionProjection | null;
        activeDraftRevisionId: string | null;
        publishedRevisionId: string | null;
    }>;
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

const buildSectionExtraPayload = (section: LandingSectionInput): Record<string, unknown> | null => {
    const extra: Record<string, unknown> = {};

    if ('eyebrow' in section && section.eyebrow !== undefined) {
        extra.eyebrow = section.eyebrow;
    }

    if (section.key === 'supportExplorer') {
        if (section.actionLabel !== undefined) extra.actionLabel = section.actionLabel;
        if (section.items.some((item) => item.actionUrl !== undefined)) {
            extra.itemExtras = section.items.map((item) => (
                item.actionUrl !== undefined ? { actionUrl: item.actionUrl } : {}
            ));
        }
    } else if (section.key === 'featuredPsychologists') {
        if (section.viewAllLabel !== undefined) extra.viewAllLabel = section.viewAllLabel;
        if (section.viewAllUrl !== undefined) extra.viewAllUrl = section.viewAllUrl;
    } else if (section.key === 'careJourney') {
        if (section.stepLabel !== undefined) extra.stepLabel = section.stepLabel;
        if (section.items.some((item) => item.points !== undefined)) {
            extra.itemExtras = section.items.map((item) => (
                item.points !== undefined ? { points: item.points } : {}
            ));
        }
    } else if (section.key === 'clientStories') {
        if (section.reviewPrompt !== undefined) extra.reviewPrompt = section.reviewPrompt;
        if (section.googleRatingLabel !== undefined) extra.googleRatingLabel = section.googleRatingLabel;
        if (section.googleActionLabel !== undefined) extra.googleActionLabel = section.googleActionLabel;
        if (section.googleActionUrl !== undefined) extra.googleActionUrl = section.googleActionUrl;
    } else if (section.key === 'consultationReassurance') {
        if (section.primaryCtaUrl !== undefined) extra.primaryCtaUrl = section.primaryCtaUrl;
        if (section.included !== undefined) extra.included = section.included;
        if (section.onlineTitle !== undefined) extra.onlineTitle = section.onlineTitle;
        if (section.onlineDescription !== undefined) extra.onlineDescription = section.onlineDescription;
        if (section.offlineTitle !== undefined) extra.offlineTitle = section.offlineTitle;
        if (section.offlineDescription !== undefined) extra.offlineDescription = section.offlineDescription;
        if (section.imageCaption !== undefined) extra.imageCaption = section.imageCaption;
    } else if (section.key === 'closingInvitation') {
        if (section.bookingCta !== undefined) extra.bookingCta = section.bookingCta;
        if (section.bookingCtaUrl !== undefined) extra.bookingCtaUrl = section.bookingCtaUrl;
        if (section.primaryCtaUrl !== undefined) extra.primaryCtaUrl = section.primaryCtaUrl;
        if (section.contactUrl !== undefined) extra.contactUrl = section.contactUrl;
    } else if (section.key === 'ourLocations') {
        if (section.addressLabel !== undefined) extra.addressLabel = section.addressLabel;
        if (section.openMapsLabel !== undefined) extra.openMapsLabel = section.openMapsLabel;
        extra.branches = section.branches;
        extra.reassurance = section.reassurance;
    }

    return Object.keys(extra).length > 0 ? extra : null;
};

export const mapLandingSectionMutation = (section: LandingSectionInput, position: number) => {
    const heroExtraJson = encodeHeroExtraPayload(section);
    const extra = buildSectionExtraPayload(section);
    const branchMedia = section.key === 'ourLocations'
        ? section.branches.flatMap((branch) => (
            branch.media ? [{ position: branch.position, media: branch.media }] : []
        ))
        : undefined;

    return {
        section: {
            key: section.key,
            position,
            visible: section.visible,
            extra
        },
        media: 'media' in section ? section.media : undefined,
        slides: 'slides' in section ? section.slides : undefined,
        branchMedia,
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
    },

    async getDraftOrPublishedState(): Promise<LandingDraftOrPublishedState | null> {
        if (source.findDraftOrPublishedState) {
            const state = await source.findDraftOrPublishedState();
            const projection = state.projection;
            if (!projection || !validateLandingContentMutation(projection.content)) {
                return null;
            }
            const activeDraftRevisionId = state.activeDraftRevisionId;
            const publishedRevisionId = state.publishedRevisionId;
            const currentRevisionId = activeDraftRevisionId ?? publishedRevisionId ?? projection.id;
            return {
                content: projection.content,
                revision: {
                    id: projection.id,
                    revisionNumber: projection.revisionNumber,
                    status: projection.status,
                    createdAt: projection.createdAt,
                    publishedAt: projection.publishedAt,
                },
                activeDraftRevisionId,
                publishedRevisionId,
                currentRevisionId,
                hasActiveDraft: activeDraftRevisionId !== null,
            };
        }

        const draftOrPublished = source.findDraftOrPublished ? await source.findDraftOrPublished() : null;
        const published = await source.findPublished();
        const target = draftOrPublished ?? published;
        if (!target || !validateLandingContentMutation(target.content)) {
            return null;
        }
        const activeDraftRevisionId = target.status === 'draft' ? target.id : null;
        const publishedRevisionId = published?.status === 'published'
            ? published.id
            : (target.status === 'published' ? target.id : null);
        return {
            content: target.content,
            revision: {
                id: target.id,
                revisionNumber: target.revisionNumber,
                status: target.status,
                createdAt: target.createdAt,
                publishedAt: target.publishedAt,
            },
            activeDraftRevisionId,
            publishedRevisionId,
            currentRevisionId: activeDraftRevisionId ?? publishedRevisionId ?? target.id,
            hasActiveDraft: activeDraftRevisionId !== null,
        };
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
    extra?: Record<string, unknown> | null;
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
    sectionOrder?: LandingSectionKey[] | null;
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

const mediaFromAttachment = (att: DrizzleMediaAttachmentRow | undefined) => (
    att?.mediaObject
        ? {
            reference: att.mediaObject.objectKey || att.mediaObject.publicUrl || '',
            width: att.mediaObject.width,
            height: att.mediaObject.height,
            alt: {
                id: att.mediaObject.altId,
                en: att.mediaObject.altEn,
            }
        }
        : undefined
);

const pickExtraRecord = (raw: unknown): Record<string, unknown> => (
    raw && typeof raw === 'object' && !Array.isArray(raw)
        ? raw as Record<string, unknown>
        : {}
);

const pickDefined = (extra: Record<string, unknown>, keys: readonly string[]): Record<string, unknown> => {
    const out: Record<string, unknown> = {};
    for (const key of keys) {
        if (extra[key] !== undefined) {
            out[key] = extra[key];
        }
    }
    return out;
};

const mapSectionRow = (section: DrizzleLandingSectionRow, mediaAttachments?: DrizzleMediaAttachmentRow[]) => {
    const headline = localizedFromRows(section.translations, (row) => row.headline);
    const description = localizedFromRows(section.translations, (row) => row.description);
    if (!headline || !description) {
        return null;
    }

    const sectionExtra = pickExtraRecord(section.extra);
    const itemExtras = Array.isArray(sectionExtra.itemExtras)
        ? sectionExtra.itemExtras.map((entry) => pickExtraRecord(entry))
        : [];

    const activeMedia = (mediaAttachments || []).filter((att) => !att.detachedAt && att.mediaObject);
    const sectionMedia = mediaFromAttachment(activeMedia.find((att) => att.role === section.key && att.position === 0));

    const base = {
        key: section.key,
        visible: section.visible,
        ...(sectionExtra.eyebrow !== undefined ? { eyebrow: sectionExtra.eyebrow } : {}),
        headline,
        description,
        ...(sectionMedia ? { media: sectionMedia } : {})
    };
    const items = section.items.map((item) => {
        const title = localizedFromRows(item.translations, (row) => row.title);
        const itemDescription = localizedFromRows(item.translations, (row) => row.description);
        if (!title || !itemDescription) return null;

        const itemMedia = mediaFromAttachment(activeMedia.find((att) => att.role === `${section.key}_item` && att.position === item.position));
        const itemExtra = itemExtras[item.position] ?? {};

        return {
            id: item.id,
            position: item.position,
            title,
            description: itemDescription,
            ...(itemMedia ? { media: itemMedia } : {}),
            ...(section.key === 'supportExplorer' && typeof itemExtra.actionUrl === 'string'
                ? { actionUrl: itemExtra.actionUrl }
                : {}),
            ...(section.key === 'careJourney' && Array.isArray(itemExtra.points)
                ? { points: itemExtra.points }
                : {})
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
            ? heroSlideAtts.map((att) => mediaFromAttachment(att)!)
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
    if (section.key === 'featuredPsychologists') {
        return {
            ...base,
            ...pickDefined(sectionExtra, ['viewAllLabel', 'viewAllUrl'])
        };
    }
    if (section.key === 'consultationReassurance') {
        const sessionLabel = localizedFromRows(section.translations, (row) => row.sessionLabel);
        const price = localizedFromRows(section.translations, (row) => row.price);
        const priceUnit = localizedFromRows(section.translations, (row) => row.priceUnit);
        const primaryCta = localizedFromRows(section.translations, (row) => row.primaryCta);
        return sessionLabel && price && priceUnit && primaryCta
            ? {
                ...base,
                key: section.key,
                sessionLabel,
                price,
                priceUnit,
                primaryCta,
                ...pickDefined(sectionExtra, [
                    'primaryCtaUrl',
                    'included',
                    'onlineTitle',
                    'onlineDescription',
                    'offlineTitle',
                    'offlineDescription',
                    'imageCaption',
                ])
            }
            : null;
    }
    if (section.key === 'closingInvitation') {
        const primaryCta = localizedFromRows(section.translations, (row) => row.primaryCta);
        const contact = localizedFromRows(section.translations, (row) => row.contact);
        return primaryCta && contact
            ? {
                ...base,
                key: section.key,
                ...pickDefined(sectionExtra, ['bookingCta', 'bookingCtaUrl', 'primaryCtaUrl', 'contactUrl']),
                primaryCta,
                contact
            }
            : null;
    }
    if (section.key === 'clientStories') {
        const display = decodeTestimonialDisplay(section.translations.find((row) => row.contact)?.contact);
        return {
            ...base,
            key: section.key,
            ...(display ? { display } : {}),
            ...pickDefined(sectionExtra, ['reviewPrompt', 'googleRatingLabel', 'googleActionLabel', 'googleActionUrl']),
            items: items.filter((item) => item !== null)
        };
    }
    if (section.key === 'supportExplorer') {
        return {
            ...base,
            key: section.key,
            ...pickDefined(sectionExtra, ['actionLabel']),
            items: items.filter((item) => item !== null)
        };
    }
    if (section.key === 'careJourney') {
        return {
            ...base,
            key: section.key,
            ...pickDefined(sectionExtra, ['stepLabel']),
            items: items.filter((item) => item !== null)
        };
    }
    if (section.key === 'carePromise' || section.key === 'frequentlyAskedQuestions') {
        return { ...base, key: section.key, items: items.filter((item) => item !== null) };
    }
    if (section.key === 'ourLocations') {
        const rawBranches = Array.isArray(sectionExtra.branches) ? sectionExtra.branches : [];
        const hydratedBranches = rawBranches.map((rawBranch) => {
            const branch = pickExtraRecord(rawBranch);
            const position = typeof branch.position === 'number' ? branch.position : -1;
            const branchMedia = mediaFromAttachment(
                activeMedia.find((att) => att.role === 'ourLocations_branch' && att.position === position)
            );
            return branchMedia ? { ...branch, media: branchMedia } : branch;
        });
        return {
            ...base,
            key: section.key,
            ...pickDefined(sectionExtra, ['addressLabel', 'openMapsLabel']),
            branches: hydratedBranches,
            reassurance: Array.isArray(sectionExtra.reassurance) ? sectionExtra.reassurance : []
        };
    }
    return base;
};

export const toProjection = (revision: DrizzleLandingRevisionRow | null | undefined): LandingRevisionProjection | null => {
    if (!revision) {
        return null;
    }

    const orderedSections = [...revision.sections].sort((left, right) => left.position - right.position);
    const mappedSections = orderedSections.map((sec) => mapSectionRow(sec, revision.mediaAttachments));
    if (mappedSections.some((section) => section === null)) {
        return null;
    }

    const sectionOrder = Array.isArray(revision.sectionOrder) ? revision.sectionOrder : undefined;
    const rawContent = {
        sections: mappedSections,
        ...(sectionOrder ? { sectionOrder } : {})
    };
    const content = normalizeLandingContentMutation(rawContent);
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

    async findDraftOrPublishedState() {
        const aggregate = await database.query.landingAggregates.findFirst({
            where: eq(schema.landingAggregates.singletonKey, true),
            with: {
                activeDraftRevision: { with: revisionWithContent() },
                publishedRevision: { with: revisionWithContent() }
            }
        });
        if (!aggregate) {
            return {
                projection: null,
                activeDraftRevisionId: null,
                publishedRevisionId: null,
            };
        }
        const target = aggregate.activeDraftRevision ?? aggregate.publishedRevision;
        return {
            projection: toProjection(target as DrizzleLandingRevisionRow | null | undefined),
            activeDraftRevisionId: aggregate.activeDraftRevisionId ?? null,
            publishedRevisionId: aggregate.publishedRevisionId ?? null,
        };
    },

    async findRevisionById(id) {
        const revision = await database.query.landingRevisions.findFirst({
            where: eq(schema.landingRevisions.id, id),
            with: revisionWithContent()
        });
        return toProjection(revision as DrizzleLandingRevisionRow | null | undefined);
    }
});
