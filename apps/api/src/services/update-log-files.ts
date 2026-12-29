/** Copies the files attached to an update history entry into Google Drive: Web App Development / Update History / year-month / entry. */
import type { DriveRequests } from './drive-reports';
import { HISTORY_FOLDER } from './drive-reports';
import { cleanName } from './feedback-files';
import type { UpdateLogFilesRepository } from '../repositories/update-log-files.repository';

const jakarta = (at: Date) => new Date(at.getTime() + 7 * 3600_000).toISOString().slice(0, 16).replace('T', ' ');

/** "2026-12-06 1030 - Title (a1b2c3d4)" */
export const historyFolderName = (entry: { id: string; title: string; at: string }): string =>
    `${jakarta(new Date(entry.at)).replace(':', '')} - ${cleanName(entry.title, 60)} (${entry.id.slice(0, 8)})`;

/** Sends every file of the entry that is not in Drive yet. A failure is recorded on the files and never thrown. */
export const copyEntryFilesToDrive = async (
    entry: { id: string; title: string; at: string },
    repository: UpdateLogFilesRepository,
    drive: DriveRequests
): Promise<boolean> => {
    const { files, folderId } = await repository.pending(entry.id);
    if (files.length === 0) return true;
    try {
        const saved = await drive.saveRequest({
            section: HISTORY_FOLDER,
            folderName: historyFolderName(entry),
            at: new Date(entry.at),
            // Once the entry has a folder it is reused, even if the title changes later.
            folderId: folderId ?? undefined,
            files: files.map((file) => ({ name: file.name, mimeType: file.mimeType, data: new Uint8Array(file.data) }))
        });
        await repository.markCopied(entry.id, saved.folderId, files.map((file) => file.id));
        return true;
    } catch (error) {
        const reason = error instanceof Error ? error.message : 'error';
        console.error('[update-log] Drive copy failed:', reason);
        await repository.markCopyFailed(files.map((file) => file.id), reason).catch(() => undefined);
        return false;
    }
};
