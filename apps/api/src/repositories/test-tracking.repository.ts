import { and, desc, eq, gte, lt, lte } from 'drizzle-orm';
import type { AdSpendDay, TestCompletion, TestEvent } from '@attentiveid/shared';
import { adSpendDaily, adTrackerSettings, testCompletions, testEvents } from '../db/schema';

export interface TestTrackingRepository {
    /** false when this submission was already counted. */
    add(completion: TestCompletion): Promise<boolean>;
    /** false when this browser was already counted that day. */
    addEvent(event: TestEvent): Promise<boolean>;
    /** Completions in [from, before). */
    list(from: string, before: string): Promise<TestCompletion[]>;
    listEvents(fromDay: string, toDay: string): Promise<TestEvent[]>;
    listSpend(fromDay: string, toDay: string): Promise<AdSpendDay[]>;
    /** Meta's numbers for the days asked replace what was there. */
    replaceSpend(fromDay: string, toDay: string, rows: AdSpendDay[]): Promise<void>;
    lastReceivedAt(): Promise<string | null>;
    readSettings(): Promise<Record<string, string>>;
    /** null removes the entry. */
    writeSettings(entries: Record<string, string | null>): Promise<void>;
}

export const createTestTrackingRepository = (db: any): TestTrackingRepository => ({
    add: async (completion) => {
        const added = await db.insert(testCompletions).values(completion)
            .onConflictDoNothing({ target: [testCompletions.test, testCompletions.submissionId] })
            .returning({ id: testCompletions.id });
        return added.length > 0;
    },
    addEvent: async (event) => {
        const added = await db.insert(testEvents).values(event)
            .onConflictDoNothing({ target: [testEvents.test, testEvents.type, testEvents.ref, testEvents.day] })
            .returning({ id: testEvents.id });
        return added.length > 0;
    },
    list: async (from, before) => (await db.select().from(testCompletions)
        .where(and(gte(testCompletions.completedAt, from), lt(testCompletions.completedAt, before))))
        .map((row: typeof testCompletions.$inferSelect) => ({
            test: row.test,
            submissionId: row.submissionId,
            participantId: row.participantId,
            utmSource: row.utmSource,
            utmMedium: row.utmMedium,
            utmCampaign: row.utmCampaign,
            utmContent: row.utmContent,
            completedAt: new Date(row.completedAt).toISOString()
        })),
    listEvents: async (fromDay, toDay) => db.select({
        test: testEvents.test, type: testEvents.type, ref: testEvents.ref, day: testEvents.day,
        utmCampaign: testEvents.utmCampaign, utmContent: testEvents.utmContent
    }).from(testEvents).where(and(gte(testEvents.day, fromDay), lte(testEvents.day, toDay))),
    listSpend: async (fromDay, toDay) => db.select().from(adSpendDaily).where(and(gte(adSpendDaily.day, fromDay), lte(adSpendDaily.day, toDay))),
    replaceSpend: async (fromDay, toDay, rows) => {
        await db.transaction(async (tx: any) => {
            await tx.delete(adSpendDaily).where(and(gte(adSpendDaily.day, fromDay), lte(adSpendDaily.day, toDay)));
            for (let at = 0; at < rows.length; at += 500) await tx.insert(adSpendDaily).values(rows.slice(at, at + 500)).onConflictDoNothing();
        });
    },
    lastReceivedAt: async () => {
        const [row] = await db.select({ at: testCompletions.receivedAt }).from(testCompletions).orderBy(desc(testCompletions.receivedAt)).limit(1);
        return row ? new Date(row.at).toISOString() : null;
    },
    readSettings: async () => Object.fromEntries((await db.select().from(adTrackerSettings)).map((row: typeof adTrackerSettings.$inferSelect) => [row.key, row.value])),
    writeSettings: async (entries) => {
        await db.transaction(async (tx: any) => {
            for (const [key, value] of Object.entries(entries)) {
                if (value === null) await tx.delete(adTrackerSettings).where(eq(adTrackerSettings.key, key));
                else await tx.insert(adTrackerSettings).values({ key, value }).onConflictDoUpdate({ target: adTrackerSettings.key, set: { value, updatedAt: new Date().toISOString() } });
            }
        });
    }
});
