import { afterAll, describe, expect, test } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import { eq, inArray } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { LANDING_SECTION_ORDER } from '@attentiveid/shared';
import * as schema from '../db/schema';
import { createDrizzleLandingContentSource, createLandingContentRepository } from '../repositories/landing-content.repository';
import { createAdminCapability } from './authorization-capability';
import {
    StaleLandingRevisionError,
    createContentTransitions,
    createDrizzleContentTransitionDatabase,
} from './content-transitions';
import { createLandingHistory, type HeroSection } from './landing-history';
import { sweepAbandonedVersionedMedia } from './media-cleanup';
import { buildVersionedMediaFilename, saveMediaFile } from './media-storage';

/** On real PostgreSQL with the seeded homepage. Runs only against a disposable attentiveid_test_* database. */
const databaseUrl = process.env.DATABASE_URL;
const databaseName = databaseUrl ? new URL(databaseUrl).pathname.slice(1) : '';
const isDisposable = Boolean(databaseUrl && /^attentiveid_test_[a-z0-9_]+$/.test(databaseName));
const describeIntegration = isDisposable ? describe : describe.skip;

const client = isDisposable ? postgres(databaseUrl!, { max: 4 }) : (null as unknown as ReturnType<typeof postgres>);
const database = isDisposable ? drizzle(client, { schema }) : (null as unknown as ReturnType<typeof drizzle>);
const repository = createLandingContentRepository(createDrizzleLandingContentSource(database as never));
const transitions = createContentTransitions(createDrizzleContentTransitionDatabase(database as never));
const history = createLandingHistory(database as never, transitions as never, async (id) => {
    const read = await repository.getRevision(id);
    return read ? { content: read.content, publishedAt: read.revision.publishedAt } : null;
});
const admin = createAdminCapability('history-test');

const live = async () => (await repository.getPublished())!;
const heroOf = (content: { sections: Array<{ key: string }> }) => content.sections.find((s) => s.key === 'hero') as unknown as HeroSection;
const faq = (content: any) => content.sections.find((s: any) => s.key === 'frequentlyAskedQuestions').headline.id as string;
const withHeadline = (content: any, hero: string, other: string) => ({
    ...content,
    sections: content.sections.map((s: any) => s.key === 'hero' ? { ...s, headline: { id: hero, en: hero } }
        : s.key === 'frequentlyAskedQuestions' ? { ...s, headline: { id: other, en: other } } : s)
});

describeIntegration('homepage history and scheduled highlight', () => {
    afterAll(async () => { await client.end(); });

    test('restores only the highlight, keeps the saved draft, and publishes on time once', async () => {
        const start = (await live()).content;
        await transitions.saveAndPublishLandingContent(admin, withHeadline(start, 'Old highlight', 'Old questions') as never);
        const oldId = (await history.versions()).find((v) => v.current)!.id;
        await transitions.saveAndPublishLandingContent(admin, withHeadline(start, 'New highlight', 'New questions') as never);
        const newHero = heroOf((await live()).content);
        await transitions.createLandingDraft(admin, withHeadline(start, 'Draft highlight', 'Draft questions') as never);

        await history.publishHero(admin, (await history.hero(oldId))!);
        let now = (await live()).content;
        expect(heroOf(now).headline.id).toBe('Old highlight');
        expect(faq(now)).toBe('New questions');
        const draft = (await repository.getDraftOrPublished())!;
        expect(heroOf(draft).headline.id).toBe('Draft highlight');

        const at = new Date(Date.now() + 3_600_000);
        expect(await history.fits(admin, newHero)).toBe(true);
        await history.schedule(newHero, at, 'tester@example.test');
        expect(await history.runDue(admin, new Date())).toBe(0);
        expect(await history.runDue(admin, new Date(at.getTime() + 1000))).toBe(1);
        expect(await history.runDue(admin, new Date(at.getTime() + 2000))).toBe(0);
        now = (await live()).content;
        expect(heroOf(now).headline.id).toBe('New highlight');
        expect(faq(now)).toBe('New questions');
        expect((await history.schedules())[0]).toMatchObject({ status: 'published' });
        expect(heroOf((await repository.getDraftOrPublished())!).headline.id).toBe('Draft highlight');
    });

    test('a cancelled schedule never goes live', async () => {
        const hero = { ...heroOf((await live()).content), headline: { id: 'Never', en: 'Never' } } as HeroSection;
        const id = await history.schedule(hero, new Date(Date.now() + 3_600_000), 'tester@example.test');
        expect(await history.cancel(id)).toBe(true);
        expect(await history.cancel(id)).toBe(false);
        expect(await history.runDue(admin, new Date(Date.now() + 7_200_000))).toBe(0);
        expect(heroOf((await live()).content).headline.id).not.toBe('Never');
    });

    test('includes drafts when requested, reads full revision detail, and restores section or full revision', async () => {
        const start = (await live()).content;
        await transitions.saveAndPublishLandingContent(admin, withHeadline(start, 'Base Hero', 'Base FAQ') as never);
        const baseId = (await history.versions()).find((v) => v.current)!.id;

        const draft = await transitions.createLandingDraft(admin, withHeadline(start, 'Draft Hero 2', 'Draft FAQ 2') as never);
        const publishedOnly = await history.versions();
        expect(publishedOnly.some((v) => v.id === draft.id)).toBe(false);

        const withDrafts = await history.versions({ includeDrafts: true });
        expect(withDrafts.find((v) => v.id === draft.id)).toMatchObject({
            status: 'draft',
            publishedAt: null,
            isActiveDraft: true,
        });

        const detail = await history.revision!(draft.id);
        expect(detail?.revision.id).toBe(draft.id);
        expect(detail?.content.sections).toHaveLength(10);

        await history.restore!(admin, baseId, { mode: 'section_draft', sectionKey: 'frequentlyAskedQuestions' });
        const restoredDraft = (await repository.getDraftOrPublished())!;
        expect(heroOf(restoredDraft).headline.id).toBe('Draft Hero 2');
        expect(faq(restoredDraft)).toBe('Base FAQ');

        await history.restore!(admin, baseId, { mode: 'publish' });
        const restoredLive = (await live()).content;
        expect(heroOf(restoredLive).headline.id).toBe('Base Hero');
    });

    test('isolates draft from live, swaps pointers atomically on publish, enforces expectedRevisionId concurrency, and preserves sectionOrder on section_draft restore', async () => {
        const baselineState = (await repository.getDraftOrPublishedState())!;
        const initialLive = (await live()).content;
        const customOrder = [
            'supportExplorer',
            'hero',
            ...LANDING_SECTION_ORDER.filter((k) => k !== 'supportExplorer' && k !== 'hero'),
        ] as typeof LANDING_SECTION_ORDER;

        // Publish a base version with custom sectionOrder
        const pubBase = await transitions.saveAndPublishLandingContent(
            admin,
            {
                ...withHeadline(initialLive, 'Live vBase', 'FAQ vBase'),
                sectionOrder: customOrder,
            } as never,
            baselineState.currentRevisionId,
            { expectedRevisionId: baselineState.currentRevisionId },
        );
        expect(pubBase.hasActiveDraft).toBe(false);
        expect(pubBase.publishedRevisionId).toBe(pubBase.id);

        // Save draft -> isolated from live getPublished()
        const draftPayload = {
            ...withHeadline(pubBase.content, 'Isolated Draft Hero', 'Isolated Draft FAQ'),
            sectionOrder: [...customOrder].reverse(),
        };
        const draft = await transitions.createLandingDraft(
            admin,
            draftPayload as never,
            pubBase.id,
            { expectedRevisionId: pubBase.id },
        );
        expect(draft.hasActiveDraft).toBe(true);
        expect(heroOf((await live()).content).headline.id).toBe('Live vBase');

        // Stale expectedRevisionId throws StaleLandingRevisionError across mutations
        await expect(
            transitions.createLandingDraft(admin, draftPayload as never, pubBase.id, {
                expectedRevisionId: pubBase.id, // Stale: active draft is now draft.id
            }),
        ).rejects.toBeInstanceOf(StaleLandingRevisionError);

        await expect(
            transitions.publishLandingDraft(admin, undefined, { expectedRevisionId: pubBase.id }),
        ).rejects.toBeInstanceOf(StaleLandingRevisionError);

        await expect(
            transitions.saveAndPublishLandingContent(admin, draftPayload as never, pubBase.id, {
                expectedRevisionId: pubBase.id,
            }),
        ).rejects.toBeInstanceOf(StaleLandingRevisionError);

        await expect(
            history.restore!(admin, pubBase.id, {
                mode: 'draft',
                expectedRevisionId: pubBase.id,
            }),
        ).rejects.toBeInstanceOf(StaleLandingRevisionError);

        // Restore single section ('frequentlyAskedQuestions') leaves other 9 sections & draft sectionOrder intact
        const sectionRestored = (await history.restore!(admin, pubBase.id, {
            mode: 'section_draft',
            sectionKey: 'frequentlyAskedQuestions',
            expectedRevisionId: draft.id,
        })) as { id: string; content: any };
        expect(heroOf(sectionRestored.content).headline.id).toBe('Isolated Draft Hero');
        expect(faq(sectionRestored.content)).toBe('FAQ vBase');
        expect(sectionRestored.content.sectionOrder).toEqual([...customOrder].reverse());
        expect(sectionRestored.content.sections).toHaveLength(10);

        // Restore full revision to draft ('draft')
        const fullDraftRestored = (await history.restore!(admin, pubBase.id, {
            mode: 'draft',
            expectedRevisionId: sectionRestored.id,
        })) as { id: string; content: any };
        expect(heroOf(fullDraftRestored.content).headline.id).toBe('Live vBase');
        expect(fullDraftRestored.content.sectionOrder).toEqual(customOrder);

        // Publish active draft -> atomically swaps publishedRevisionId & clears activeDraftRevisionId
        const published = await transitions.publishLandingDraft(admin, undefined, {
            expectedRevisionId: fullDraftRestored.id,
        });
        expect(published.hasActiveDraft).toBe(false);
        const stateAfterPublish = (await repository.getDraftOrPublishedState())!;
        expect(stateAfterPublish.activeDraftRevisionId).toBeNull();
        expect(stateAfterPublish.publishedRevisionId).toBe(published.id);
    });

    test('persists attachRevisionMedia alt-text updates across reload and keeps historical media on sweep while removing abandoned uploads', async () => {
        const originalMediaDir = process.env.MEDIA_DIR;
        const testMediaDir = path.resolve('/tmp/test-landing-history-media-pg');
        process.env.MEDIA_DIR = testMediaDir;

        try {
            const state0 = (await repository.getDraftOrPublishedState())!;
            const base = structuredClone(state0.content);

            const reusableFilename = buildVersionedMediaFilename('reusable-pricing', 'webp');
            const reusableKey = `media/landing/${reusableFilename}`;
            await saveMediaFile({ subDir: 'landing', filename: reusableFilename, buffer: Buffer.from('reusable-img') });

            const historicalHeroVidName = buildVersionedMediaFilename('historical-hero', 'mp4');
            const historicalHeroVidKey = `media/landing/${historicalHeroVidName}`;
            const savedHistHero = await saveMediaFile({ subDir: 'landing', filename: historicalHeroVidName, buffer: Buffer.from('hist-hero-video') });

            const historicalBranchName = buildVersionedMediaFilename('historical-branch', 'webp');
            const historicalBranchKey = `media/landing/${historicalBranchName}`;
            const savedHistBranch = await saveMediaFile({ subDir: 'landing', filename: historicalBranchName, buffer: Buffer.from('hist-branch-img') });

            const abandonedName = buildVersionedMediaFilename('abandoned-upload', 'mp4');
            const abandonedKey = `media/landing/${abandonedName}`;
            const savedAbandoned = await saveMediaFile({ subDir: 'landing', filename: abandonedName, buffer: Buffer.from('abandoned-video') });

            // Rev A: sets reusableKey with initial alt, historical hero video in slideItems[0], historical branch image in ourLocations
            const revAPayload = structuredClone(base) as any;
            revAPayload.sections = revAPayload.sections.map((s: any) => {
                if (s.key === 'consultationReassurance') {
                    return {
                        ...s,
                        media: { reference: reusableKey, width: 800, height: 600, alt: { id: 'Alt Awal ID', en: 'Initial Alt EN' } },
                    };
                }
                if (s.key === 'hero') {
                    const slides = Array.isArray(s.slideItems) && s.slideItems.length > 0
                        ? [...s.slideItems]
                        : [{
                            id: 'hero-slide-1',
                            layout: 'practice',
                            tag: { id: 'Praktik Kami', en: 'Our Practice' },
                            headline: s.headline,
                            description: s.description,
                            primaryCta: s.primaryCta,
                            secondaryCta: s.secondaryCta,
                        }];
                    slides[0] = {
                        ...slides[0],
                        media: { reference: historicalHeroVidKey, width: 1280, height: 720, alt: { id: 'Video Lama', en: 'Old Video' } },
                    };
                    return { ...s, slideItems: slides };
                }
                if (s.key === 'ourLocations') {
                    return {
                        ...s,
                        branches: s.branches.map((b: any, idx: number) => (
                            idx === 0
                                ? { ...b, media: { reference: historicalBranchKey, width: 800, height: 500, alt: { id: 'Cabang Lama', en: 'Old Branch' } } }
                                : b
                        )),
                    };
                }
                return s;
            });

            const revA = await transitions.saveAndPublishLandingContent(
                admin,
                revAPayload,
                state0.currentRevisionId,
                { expectedRevisionId: state0.currentRevisionId },
            );

            // Rev B: replaces hero video & ourLocations branch image with baked-in defaults, AND updates alt text on existing reusableKey
            const revBPayload = structuredClone(base) as any;
            revBPayload.sections = revBPayload.sections.map((s: any) => {
                if (s.key === 'consultationReassurance') {
                    return {
                        ...s,
                        media: { reference: reusableKey, width: 800, height: 600, alt: { id: 'Alt Diperbarui ID', en: 'Updated Alt EN' } },
                    };
                }
                return s;
            });
            await transitions.saveAndPublishLandingContent(
                admin,
                revBPayload,
                revA.id,
                { expectedRevisionId: revA.id },
            );

            // Verify alt text update persisted on reload
            const reloadedLive = (await live()).content;
            const reloadedPricing = reloadedLive.sections.find((s) => s.key === 'consultationReassurance') as any;
            expect(reloadedPricing.media.reference).toBe(reusableKey);
            expect(reloadedPricing.media.alt).toEqual({ id: 'Alt Diperbarui ID', en: 'Updated Alt EN' });

            // Insert media_objects rows for historical hero video (if slideItems wasn't attached directly) and abandoned upload
            const oldTimestamp = new Date(Date.now() - 2 * 3600_000).toISOString();
            await database.insert(schema.mediaObjects).values([
                {
                    objectKey: historicalHeroVidKey,
                    width: 1280,
                    height: 720,
                    altId: 'Video Lama',
                    altEn: 'Old Video',
                    mimeType: 'video/mp4',
                    createdAt: oldTimestamp,
                    updatedAt: oldTimestamp,
                },
                {
                    objectKey: abandonedKey,
                    width: 1280,
                    height: 720,
                    altId: 'Abandoned',
                    altEn: 'Abandoned',
                    mimeType: 'video/mp4',
                    createdAt: oldTimestamp,
                    updatedAt: oldTimestamp,
                },
            ]).onConflictDoNothing();

            // Backdate all test mediaObjects so TTL check allows considering them
            await database.update(schema.mediaObjects)
                .set({ createdAt: oldTimestamp })
                .where(inArray(schema.mediaObjects.objectKey, [reusableKey, historicalHeroVidKey, historicalBranchKey, abandonedKey]));

            const swept = await sweepAbandonedVersionedMedia(database as never, { force: true, ttlMs: 0 });
            expect(swept).toBeGreaterThanOrEqual(1);

            // Historical superseded revision media (contact JSON, extra::text, media_attachments) MUST stay in DB & on disk
            const remainingRows = await database
                .select({ objectKey: schema.mediaObjects.objectKey })
                .from(schema.mediaObjects)
                .where(inArray(schema.mediaObjects.objectKey, [reusableKey, historicalHeroVidKey, historicalBranchKey, abandonedKey]));
            const remainingKeys = remainingRows.map((r) => r.objectKey).sort();
            expect(remainingKeys).toEqual([reusableKey, historicalHeroVidKey, historicalBranchKey].sort());

            expect(fs.existsSync(savedHistHero.filePath)).toBe(true);
            expect(fs.existsSync(savedHistBranch.filePath)).toBe(true);
            expect(fs.existsSync(savedAbandoned.filePath)).toBe(false);
        } finally {
            if (originalMediaDir === undefined) {
                delete process.env.MEDIA_DIR;
            } else {
                process.env.MEDIA_DIR = originalMediaDir;
            }
            fs.rmSync(testMediaDir, { recursive: true, force: true });
        }
    });
});
