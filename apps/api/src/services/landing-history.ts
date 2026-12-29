/**
 * Earlier published homepage versions, and highlight cards that are to go live later.
 * Restoring or publishing on a schedule changes ONLY the highlight (hero) section of whatever is live at that moment, and
 * a draft somebody saved is kept.
 */
import { and, asc, desc, eq, isNotNull, isNull, lte, sql } from 'drizzle-orm';
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import {
    normalizeLandingContentMutation,
    type LandingContentMutation,
    type LandingSectionKey
} from '@attentiveid/shared';
import * as schema from '../db/schema';
import type { AdminCapability } from './authorization-capability';

export type HeroSection = Extract<LandingContentMutation['sections'][number], { key: 'hero' }>;

export interface LandingVersion {
    id: string;
    number: number;
    publishedAt: string | null;
    createdAt?: string;
    status?: 'draft' | 'published' | 'superseded';
    current: boolean;
    isActiveDraft?: boolean;
}

export interface LandingRevisionMetadata {
    id: string;
    number: number;
    status: 'draft' | 'published' | 'superseded';
    createdAt: string;
    publishedAt: string | null;
    basedOnRevisionId: string | null;
}

export interface LandingHistoryRevisionDetail {
    revision: LandingRevisionMetadata;
    content: LandingContentMutation;
    hero: HeroSection | null;
}

export type LandingRestoreMode = 'draft' | 'section_draft' | 'publish';

export interface LandingRestoreInput {
    mode: LandingRestoreMode;
    sectionKey?: LandingSectionKey;
    expectedRevisionId?: string | null;
}

export interface LandingRevisionReadResult {
    content: LandingContentMutation;
    publishedAt: string | null;
    revision?: LandingRevisionMetadata;
}

export type ScheduleStatus = 'pending' | 'publishing' | 'published' | 'failed' | 'canceled';

export interface LandingSchedule {
    id: string;
    publishAt: string;
    status: ScheduleStatus;
    createdBy: string;
    createdAt: string;
    error: string;
}

export interface LandingHistory {
    versions(options?: { includeDrafts?: boolean }): Promise<LandingVersion[]>;
    /** The highlight of one published version, or null when it is unknown or can no longer be read. */
    hero(revisionId: string): Promise<HeroSection | null>;
    revision?(revisionId: string): Promise<LandingHistoryRevisionDetail | null>;
    restore?(capability: AdminCapability, revisionId: string, input: LandingRestoreInput): Promise<unknown>;
    publishHero(capability: AdminCapability, hero: HeroSection): Promise<void>;
    /** True when the live homepage would still be valid with this highlight. */
    fits(capability: AdminCapability, hero: HeroSection): Promise<boolean>;
    schedules(): Promise<LandingSchedule[]>;
    schedule(hero: HeroSection, publishAt: Date, createdBy: string): Promise<string>;
    cancel(scheduleId: string): Promise<boolean>;
    /** Publishes what is due. Returns how many went live. */
    runDue(capability: AdminCapability, now: Date): Promise<number>;
}

interface Transitions {
    publishHeroSection(capability: AdminCapability, hero: HeroSection): Promise<unknown>;
    heroFitsPublished(capability: AdminCapability, hero: HeroSection): Promise<boolean>;
    restoreLandingRevisionToDraft?(
        capability: AdminCapability,
        historicalRevisionId: string,
        sectionKey?: LandingSectionKey,
        options?: { expectedRevisionId?: string | null }
    ): Promise<unknown>;
    restoreAndPublishLandingRevision?(
        capability: AdminCapability,
        historicalRevisionId: string,
        options?: { expectedRevisionId?: string | null }
    ): Promise<unknown>;
}

const iso = (value: string) => new Date(value).toISOString();

export const createLandingHistory = (
    database: PostgresJsDatabase<typeof schema>,
    transitions: Transitions,
    readRevision: (id: string) => Promise<LandingRevisionReadResult | null>
): LandingHistory => {
    const { landingRevisions, landingAggregates, landingSchedules } = schema;

    return {
        async versions(options) {
            const includeDrafts = Boolean(options?.includeDrafts);
            const [aggregate] = await database.select({
                current: landingAggregates.publishedRevisionId,
                activeDraft: landingAggregates.activeDraftRevisionId,
            }).from(landingAggregates)
                .where(eq(landingAggregates.singletonKey, true)).limit(1);

            if (!includeDrafts) {
                const rows = await database.select({
                    id: landingRevisions.id,
                    number: landingRevisions.revisionNumber,
                    createdAt: landingRevisions.createdAt,
                    publishedAt: landingRevisions.publishedAt,
                })
                    .from(landingRevisions).where(isNotNull(landingRevisions.publishedAt))
                    .orderBy(desc(landingRevisions.publishedAt)).limit(200);
                return rows.map((row) => ({
                    id: row.id,
                    number: row.number,
                    status: 'published' as const,
                    createdAt: iso(row.createdAt),
                    publishedAt: iso(row.publishedAt!),
                    current: row.id === aggregate?.current,
                    isActiveDraft: false,
                }));
            }

            const publishedRows = await database.select({
                id: landingRevisions.id,
                number: landingRevisions.revisionNumber,
                status: landingRevisions.status,
                createdAt: landingRevisions.createdAt,
                publishedAt: landingRevisions.publishedAt,
            })
                .from(landingRevisions)
                .where(isNotNull(landingRevisions.publishedAt))
                .orderBy(desc(landingRevisions.publishedAt))
                .limit(200);

            const unpublishedRows = await database.select({
                id: landingRevisions.id,
                number: landingRevisions.revisionNumber,
                status: landingRevisions.status,
                createdAt: landingRevisions.createdAt,
                publishedAt: landingRevisions.publishedAt,
            })
                .from(landingRevisions)
                .where(isNull(landingRevisions.publishedAt))
                .orderBy(desc(landingRevisions.revisionNumber))
                .limit(30);

            const byId = new Map<string, typeof publishedRows[number]>();
            for (const row of [...publishedRows, ...unpublishedRows]) {
                byId.set(row.id, row);
            }

            if (aggregate?.activeDraft && !byId.has(aggregate.activeDraft)) {
                const [activeDraftRow] = await database.select({
                    id: landingRevisions.id,
                    number: landingRevisions.revisionNumber,
                    status: landingRevisions.status,
                    createdAt: landingRevisions.createdAt,
                    publishedAt: landingRevisions.publishedAt,
                })
                    .from(landingRevisions)
                    .where(eq(landingRevisions.id, aggregate.activeDraft))
                    .limit(1);
                if (activeDraftRow) {
                    byId.set(activeDraftRow.id, activeDraftRow);
                }
            }

            return [...byId.values()]
                .sort((left, right) => right.number - left.number)
                .map((row) => ({
                    id: row.id,
                    number: row.number,
                    status: row.status,
                    createdAt: iso(row.createdAt),
                    publishedAt: row.publishedAt ? iso(row.publishedAt) : null,
                    current: row.id === aggregate?.current,
                    isActiveDraft: row.id === aggregate?.activeDraft,
                }));
        },

        async hero(revisionId) {
            const revision = await readRevision(revisionId);
            // Drafts that were never live are not history.
            if (!revision || revision.publishedAt === null) return null;
            return (revision.content.sections.find((section) => section.key === 'hero') as HeroSection | undefined) ?? null;
        },

        async revision(revisionId) {
            const read = await readRevision(revisionId);
            if (!read) return null;

            let metadata = read.revision;
            if (!metadata) {
                const [row] = await database.select({
                    id: landingRevisions.id,
                    number: landingRevisions.revisionNumber,
                    status: landingRevisions.status,
                    createdAt: landingRevisions.createdAt,
                    publishedAt: landingRevisions.publishedAt,
                    basedOnRevisionId: landingRevisions.basedOnRevisionId,
                })
                    .from(landingRevisions)
                    .where(eq(landingRevisions.id, revisionId))
                    .limit(1);
                if (!row) return null;
                metadata = {
                    id: row.id,
                    number: row.number,
                    status: row.status,
                    createdAt: iso(row.createdAt),
                    publishedAt: row.publishedAt ? iso(row.publishedAt) : null,
                    basedOnRevisionId: row.basedOnRevisionId,
                };
            }

            const content = normalizeLandingContentMutation(read.content);
            const hero = (content.sections.find((section) => section.key === 'hero') as HeroSection | undefined) ?? null;
            return { revision: metadata, content, hero };
        },

        async restore(capability, revisionId, input) {
            const options = input.expectedRevisionId !== undefined
                ? { expectedRevisionId: input.expectedRevisionId }
                : undefined;
            if (input.mode === 'publish') {
                if (typeof transitions.restoreAndPublishLandingRevision !== 'function') {
                    throw new Error('Restore and publish transition is not available.');
                }
                return transitions.restoreAndPublishLandingRevision(capability, revisionId, options);
            }
            if (typeof transitions.restoreLandingRevisionToDraft !== 'function') {
                throw new Error('Restore to draft transition is not available.');
            }
            if (input.mode === 'section_draft') {
                if (!input.sectionKey) {
                    throw new Error('Section key is required for section_draft restore.');
                }
                return transitions.restoreLandingRevisionToDraft(capability, revisionId, input.sectionKey, options);
            }
            return transitions.restoreLandingRevisionToDraft(capability, revisionId, undefined, options);
        },

        async publishHero(capability, hero) {
            await transitions.publishHeroSection(capability, hero);
        },

        fits: (capability, hero) => transitions.heroFitsPublished(capability, hero).catch(() => false),

        async schedules() {
            const rows = await database.select().from(landingSchedules).orderBy(desc(landingSchedules.publishAt)).limit(20);
            return rows.map((row) => ({
                id: row.id,
                publishAt: iso(row.publishAt),
                status: row.status as ScheduleStatus,
                createdBy: row.createdBy,
                createdAt: iso(row.createdAt),
                error: row.error
            }));
        },

        async schedule(hero, publishAt, createdBy) {
            const [row] = await database.insert(landingSchedules)
                .values({ hero, publishAt: publishAt.toISOString(), createdBy })
                .returning({ id: landingSchedules.id });
            return row!.id;
        },

        async cancel(scheduleId) {
            const rows = await database.update(landingSchedules).set({ status: 'canceled', finishedAt: sql`now()` })
                .where(and(eq(landingSchedules.id, scheduleId), eq(landingSchedules.status, 'pending')))
                .returning({ id: landingSchedules.id });
            return rows.length > 0;
        },

        async runDue(capability, now) {
            const due = await database.select({ id: landingSchedules.id }).from(landingSchedules)
                .where(and(eq(landingSchedules.status, 'pending'), lte(landingSchedules.publishAt, now.toISOString())))
                .orderBy(asc(landingSchedules.publishAt));
            let published = 0;
            for (const { id } of due) {
                // Claimed in one step: a second server or a late cancel cannot publish it twice.
                const [claimed] = await database.update(landingSchedules).set({ status: 'publishing' })
                    .where(and(eq(landingSchedules.id, id), eq(landingSchedules.status, 'pending')))
                    .returning({ hero: landingSchedules.hero });
                if (!claimed) continue;
                try {
                    await transitions.publishHeroSection(capability, claimed.hero as HeroSection);
                    await database.update(landingSchedules).set({ status: 'published', finishedAt: sql`now()` }).where(eq(landingSchedules.id, id));
                    published += 1;
                } catch (error) {
                    await database.update(landingSchedules)
                        .set({ status: 'failed', finishedAt: sql`now()`, error: (error instanceof Error ? error.message : 'error').slice(0, 300) })
                        .where(eq(landingSchedules.id, id));
                }
            }
            return published;
        }
    };
};
