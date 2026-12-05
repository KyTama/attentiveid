import { and, desc, gte, lt } from 'drizzle-orm';
import type { TestCompletion } from '@attentiveid/shared';
import { testCompletions } from '../db/schema';

export interface TestTrackingRepository {
    /** false when this submission was already counted. */
    add(completion: TestCompletion): Promise<boolean>;
    /** Completions in [from, before). */
    list(from: string, before: string): Promise<TestCompletion[]>;
    lastReceivedAt(): Promise<string | null>;
}

export const createTestTrackingRepository = (db: any): TestTrackingRepository => ({
    add: async (completion) => {
        const added = await db.insert(testCompletions).values(completion)
            .onConflictDoNothing({ target: [testCompletions.test, testCompletions.submissionId] })
            .returning({ id: testCompletions.id });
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
    lastReceivedAt: async () => {
        const [row] = await db.select({ at: testCompletions.receivedAt }).from(testCompletions).orderBy(desc(testCompletions.receivedAt)).limit(1);
        return row ? new Date(row.at).toISOString() : null;
    }
});
