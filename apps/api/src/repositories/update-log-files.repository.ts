import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { UpdateLogFile } from '@attentiveid/shared';
import { updateLogFiles } from '../db/schema';

export interface UpdateLogUpload {
    name: string;
    mimeType: string;
    data: Buffer;
}

export interface StoredUpdateFile extends UpdateLogUpload {
    id: string;
    entryId: string;
}

export interface UpdateLogFilesRepository {
    /** The files (without their bytes) of these entries, grouped by entry id. */
    listFor(entryIds: string[]): Promise<Map<string, UpdateLogFile[]>>;
    /** File names already used by an entry (two with one name would overwrite each other in Drive). */
    namesOf(entryId: string): Promise<string[]>;
    add(entryId: string, uploads: UpdateLogUpload[], uploadedBy: string): Promise<string[]>;
    get(id: string): Promise<StoredUpdateFile | null>;
    /** Files of the entry that have no copy in Drive yet, with the folder already made for the entry, if any. */
    pending(entryId: string): Promise<{ files: StoredUpdateFile[]; folderId: string | null }>;
    markCopied(entryId: string, folderId: string, ids: string[]): Promise<void>;
    markCopyFailed(ids: string[], reason: string): Promise<void>;
    remove(id: string): Promise<boolean>;
}

export const createUpdateLogFilesRepository = (db: any): UpdateLogFilesRepository => ({
    async listFor(entryIds) {
        const grouped = new Map<string, UpdateLogFile[]>();
        if (entryIds.length === 0) return grouped;
        const rows = await db
            .select({ id: updateLogFiles.id, entryId: updateLogFiles.entryId, name: updateLogFiles.name, mimeType: updateLogFiles.mimeType, size: updateLogFiles.byteSize, copied: updateLogFiles.driveCopiedAt })
            .from(updateLogFiles)
            .where(inArray(updateLogFiles.entryId, entryIds))
            .orderBy(updateLogFiles.createdAt);
        for (const row of rows) {
            grouped.set(row.entryId, [...(grouped.get(row.entryId) ?? []), { id: row.id, name: row.name, mimeType: row.mimeType, size: row.size, inDrive: row.copied !== null }]);
        }
        return grouped;
    },
    async namesOf(entryId) {
        const rows = await db.select({ name: updateLogFiles.name }).from(updateLogFiles).where(eq(updateLogFiles.entryId, entryId));
        return rows.map((row: { name: string }) => row.name);
    },
    async add(entryId, uploads, uploadedBy) {
        if (uploads.length === 0) return [];
        const rows = await db
            .insert(updateLogFiles)
            .values(uploads.map((file) => ({ entryId, name: file.name, mimeType: file.mimeType, byteSize: file.data.length, data: file.data, uploadedBy })))
            .returning({ id: updateLogFiles.id });
        return rows.map((row: { id: string }) => row.id);
    },
    async get(id) {
        const [row] = await db.select().from(updateLogFiles).where(eq(updateLogFiles.id, id)).limit(1);
        return row ? { id: row.id, entryId: row.entryId, name: row.name, mimeType: row.mimeType, data: row.data } : null;
    },
    async pending(entryId) {
        const rows = await db.select().from(updateLogFiles).where(eq(updateLogFiles.entryId, entryId));
        const folderId = rows.find((row: typeof updateLogFiles.$inferSelect) => row.driveFolderId)?.driveFolderId ?? null;
        const files = rows
            .filter((row: typeof updateLogFiles.$inferSelect) => row.driveCopiedAt === null)
            .map((row: typeof updateLogFiles.$inferSelect) => ({ id: row.id, entryId: row.entryId, name: row.name, mimeType: row.mimeType, data: row.data }));
        return { files, folderId };
    },
    async markCopied(entryId, folderId, ids) {
        if (ids.length === 0) return;
        await db
            .update(updateLogFiles)
            .set({ driveFolderId: folderId, driveCopiedAt: sql`now()`, driveError: null })
            .where(and(eq(updateLogFiles.entryId, entryId), inArray(updateLogFiles.id, ids)));
    },
    async markCopyFailed(ids, reason) {
        if (ids.length === 0) return;
        await db.update(updateLogFiles).set({ driveError: reason.slice(0, 300) }).where(and(inArray(updateLogFiles.id, ids), isNull(updateLogFiles.driveCopiedAt)));
    },
    async remove(id) {
        const rows = await db.delete(updateLogFiles).where(eq(updateLogFiles.id, id)).returning({ id: updateLogFiles.id });
        return rows.length > 0;
    }
});
