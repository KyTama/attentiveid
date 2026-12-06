import { eq } from 'drizzle-orm';
import type { UpdateLogEdit } from '@attentiveid/shared';
import { updateLogEdits } from '../db/schema';

export interface UpdateLogRepository {
    list(): Promise<UpdateLogEdit[]>;
    /** Inserts, or replaces the row with the same id. */
    save(edit: Omit<UpdateLogEdit, 'id'> & { id?: string }): Promise<string | void>;
    delete(id: string): Promise<void>;
}

export const createUpdateLogRepository = (db: any): UpdateLogRepository => ({
    list: async () => (await db.select().from(updateLogEdits)).map((row: typeof updateLogEdits.$inferSelect) => ({
        id: row.id,
        commitId: row.commitId,
        at: new Date(row.at).toISOString(),
        title: row.title,
        detail: row.detail,
        removed: row.removed,
        updatedBy: row.updatedBy
    })),
    save: async ({ id, ...edit }) => {
        const values = { ...edit, updatedAt: new Date().toISOString() };
        if (id) {
            await db.update(updateLogEdits).set(values).where(eq(updateLogEdits.id, id));
            return id;
        }
        // Two people changing the same release at once must end in one row, not an error.
        const [row] = await db.insert(updateLogEdits).values(values).onConflictDoUpdate({ target: updateLogEdits.commitId, set: values }).returning({ id: updateLogEdits.id });
        return row?.id as string;
    },
    delete: async (id) => {
        await db.delete(updateLogEdits).where(eq(updateLogEdits.id, id));
    }
});
