import { afterEach, describe, expect, it } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import { sweepAbandonedVersionedMedia } from './media-cleanup';
import { buildVersionedMediaFilename, saveMediaFile } from './media-storage';

describe('sweepAbandonedVersionedMedia (unit & TOCTOU safety)', () => {
  const originalMediaDir = process.env.MEDIA_DIR;
  const tempMediaDir = path.resolve('/tmp/test-media-cleanup-unit');

  afterEach(() => {
    if (originalMediaDir === undefined) {
      delete process.env.MEDIA_DIR;
    } else {
      process.env.MEDIA_DIR = originalMediaDir;
    }
    fs.rmSync(tempMediaDir, { recursive: true, force: true });
  });

  it('deletes from DB atomically BEFORE unlinking abandoned versioned file from disk', async () => {
    process.env.MEDIA_DIR = tempMediaDir;
    const filename = buildVersionedMediaFilename('abandoned-slide', 'mp4');
    const objectKey = `media/landing/${filename}`;
    const saved = await saveMediaFile({
      subDir: 'landing',
      filename,
      buffer: Buffer.from('abandoned-video-bytes'),
    });
    expect(fs.existsSync(saved.filePath)).toBe(true);

    const events: string[] = [];
    const mockDb: any = {
      select: () => ({
        from: () => ({
          where: () => ({
            limit: async () => {
              events.push('select_candidates');
              expect(fs.existsSync(saved.filePath)).toBe(true);
              return [{ id: 'media-uuid-1', objectKey }];
            },
          }),
        }),
      }),
      delete: () => ({
        where: () => ({
          returning: async () => {
            events.push('atomic_delete_returning');
            // Disk file MUST still exist until AFTER DB DELETE ... RETURNING resolves
            expect(fs.existsSync(saved.filePath)).toBe(true);
            return [{ id: 'media-uuid-1', objectKey }];
          },
        }),
      }),
    };

    const deletedCount = await sweepAbandonedVersionedMedia(mockDb, {
      force: true,
      ttlMs: 60_000,
      nowMs: Date.now() + 120_000,
    });

    expect(deletedCount).toBe(1);
    expect(events).toEqual(['select_candidates', 'atomic_delete_returning']);
    expect(fs.existsSync(saved.filePath)).toBe(false);
  });

  it('does NOT unlink file from disk when atomic DB DELETE returns 0 rows (concurrent attachment TOCTOU race)', async () => {
    process.env.MEDIA_DIR = tempMediaDir;
    const filename = buildVersionedMediaFilename('raced-attachment', 'webp');
    const objectKey = `media/landing/${filename}`;
    const saved = await saveMediaFile({
      subDir: 'landing',
      filename,
      buffer: Buffer.from('concurrently-attached-image'),
    });

    const mockDb: any = {
      select: () => ({
        from: () => ({
          where: () => ({
            limit: async () => [{ id: 'media-uuid-race', objectKey }],
          }),
        }),
      }),
      delete: () => ({
        where: () => ({
          returning: async () => [], // Concurrent request attached row before DELETE ran
        }),
      }),
    };

    const deletedCount = await sweepAbandonedVersionedMedia(mockDb, {
      force: true,
      ttlMs: 60_000,
      nowMs: Date.now() + 120_000,
    });

    expect(deletedCount).toBe(0);
    expect(fs.existsSync(saved.filePath)).toBe(true);
  });

  it('never deletes historical/referenced or non-versioned files when DB returns no unreferenced versioned rows', async () => {
    process.env.MEDIA_DIR = tempMediaDir;
    const historicalSupersededKey = `media/landing/${buildVersionedMediaFilename('superseded-location', 'webp')}`;
    const baselineKey = 'media/landing/static-baseline.webp';

    const savedHistorical = await saveMediaFile({
      subDir: 'landing',
      filename: historicalSupersededKey.replace('media/landing/', ''),
      buffer: Buffer.from('historical-branch-photo'),
    });
    const savedBaseline = await saveMediaFile({
      subDir: 'landing',
      filename: 'static-baseline.webp',
      buffer: Buffer.from('baseline-image'),
    });

    const mockDb: any = {
      select: () => ({
        from: () => ({
          where: () => ({
            limit: async () => [{ id: 'baseline-row', objectKey: baselineKey }],
          }),
        }),
      }),
      delete: () => ({
        where: () => ({
          returning: async () => {
            throw new Error('delete must not run when only non-versioned candidates exist');
          },
        }),
      }),
    };

    const deletedCount = await sweepAbandonedVersionedMedia(mockDb, {
      force: true,
      ttlMs: 0,
    });

    expect(deletedCount).toBe(0);
    expect(fs.existsSync(savedHistorical.filePath)).toBe(true);
    expect(fs.existsSync(savedBaseline.filePath)).toBe(true);
  });

  it('respects throttle unless force=true', async () => {
    const now = Date.now() + 1_000_000;
    let selectCalls = 0;
    const mockDb: any = {
      select: () => ({
        from: () => ({
          where: () => ({
            limit: async () => {
              selectCalls += 1;
              return [];
            },
          }),
        }),
      }),
      delete: () => ({
        where: () => ({
          returning: async () => [],
        }),
      }),
    };

    await sweepAbandonedVersionedMedia(mockDb, { force: true, nowMs: now });
    expect(selectCalls).toBe(1);

    // Within 10 minutes without force -> skipped
    const skipped = await sweepAbandonedVersionedMedia(mockDb, { nowMs: now + 60_000 });
    expect(skipped).toBe(0);
    expect(selectCalls).toBe(1);

    // After 10 minutes -> executes
    await sweepAbandonedVersionedMedia(mockDb, { nowMs: now + 11 * 60_000 });
    expect(selectCalls).toBe(2);
  });
});
