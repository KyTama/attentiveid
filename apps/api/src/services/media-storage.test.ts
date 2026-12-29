import { describe, expect, it, afterEach } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildVersionedMediaFilename,
  createMediaFileResponse,
  deleteVersionedMediaFile,
  getMediaFilePath,
  getMediaStorageDir,
  isVersionedMediaObjectKey,
  saveMediaFile,
} from './media-storage';

describe('Media Storage Service', () => {
  const originalMediaDir = process.env.MEDIA_DIR;

  afterEach(() => {
    if (originalMediaDir === undefined) {
      delete process.env.MEDIA_DIR;
    } else {
      process.env.MEDIA_DIR = originalMediaDir;
    }
  });

  it('respects MEDIA_DIR environment variable when set', () => {
    process.env.MEDIA_DIR = '/custom/media/path';
    expect(getMediaStorageDir()).toBe(path.resolve('/custom/media/path'));
  });

  it('saves file and returns filePath and publicUrl', async () => {
    const testDir = path.resolve('/tmp/test-media-storage');
    process.env.MEDIA_DIR = testDir;

    const dummyBuffer = Buffer.from('test image content');
    const result = await saveMediaFile({
      subDir: 'psychologists',
      filename: 'test-dr.webp',
      buffer: dummyBuffer
    });

    expect(result.publicUrl).toBe('/media/psychologists/test-dr.webp');
    expect(fs.existsSync(result.filePath)).toBe(true);
    expect(fs.readFileSync(result.filePath).toString()).toBe('test image content');

    const foundPath = getMediaFilePath('psychologists/test-dr.webp');
    expect(foundPath).toBe(result.filePath);

    // Clean up
    fs.rmSync(testDir, { recursive: true, force: true });
  });

  it('prevents path traversal in getMediaFilePath', () => {
    expect(getMediaFilePath('../../etc/passwd')).toBeNull();
    expect(getMediaFilePath('../../../secret.env')).toBeNull();
  });

  it('serves static media via createApp endpoint', async () => {
    const { createApp } = await import('../app');
    const testDir = path.resolve('/tmp/test-media-serving');
    process.env.MEDIA_DIR = testDir;

    await saveMediaFile({
      subDir: 'psychologists',
      filename: 'sample.webp',
      buffer: Buffer.from('binary-image-data')
    });

    const app = createApp({
      frontendOrigin: 'http://localhost:5173',
      landingContentService: { getPublishedContent: async () => null, getHeroSection: async () => null },
      psychologistsService: { getFeaturedPsychologists: async () => [] }
    });

    const res = await app.handle(new Request('http://localhost/media/psychologists/sample.webp'));
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).toBe('binary-image-data');

    const notFoundRes = await app.handle(new Request('http://localhost/media/psychologists/non-existent.webp'));
    expect(notFoundRes.status).toBe(404);

    // Clean up
    fs.rmSync(testDir, { recursive: true, force: true });
  });

  it('reclaims replaced versioned uploads while never deleting seeded baseline files', async () => {
    const testDir = path.resolve('/tmp/test-media-cleanup');
    process.env.MEDIA_DIR = testDir;

    const versionedFilename = buildVersionedMediaFilename('_Dr. Test_', 'jpg');
    expect(versionedFilename).toMatch(/^dr-test-[a-z0-9]+-[a-f0-9]{6}\.jpg$/);

    const versionedKey = `media/psychologists/${versionedFilename}`;
    expect(isVersionedMediaObjectKey(versionedKey)).toBe(true);
    expect(isVersionedMediaObjectKey('media/psychologists/haykal.webp')).toBe(false);
    expect(isVersionedMediaObjectKey('media/psychologists/default.webp')).toBe(false);

    await saveMediaFile({
      subDir: 'psychologists',
      filename: versionedFilename,
      buffer: Buffer.from('old-versioned-photo'),
    });
    await saveMediaFile({
      subDir: 'psychologists',
      filename: 'baseline-sample.webp',
      buffer: Buffer.from('seeded-baseline-photo'),
    });

    expect(deleteVersionedMediaFile(versionedKey)).toBe(true);
    expect(getMediaFilePath(`psychologists/${versionedFilename}`)).toBeNull();

    expect(deleteVersionedMediaFile('media/psychologists/baseline-sample.webp')).toBe(false);
    expect(getMediaFilePath('psychologists/baseline-sample.webp')).not.toBeNull();

    fs.rmSync(testDir, { recursive: true, force: true });
    for (const rootCandidate of [process.cwd(), path.resolve(import.meta.dir, '../../../..')]) {
      const distBaseline = path.resolve(rootCandidate, 'apps/web/dist/media/psychologists/baseline-sample.webp');
      if (fs.existsSync(distBaseline)) fs.unlinkSync(distBaseline);
    }
  });

  it('recognizes and deletes versioned .mp4 and .webm landing keys while sparing non-versioned video files', async () => {
    const testDir = path.resolve('/tmp/test-media-video-cleanup');
    process.env.MEDIA_DIR = testDir;

    const mp4Name = buildVersionedMediaFilename('hero-highlight', 'mp4');
    const webmName = buildVersionedMediaFilename('hero-highlight', 'webm');
    const mp4Key = `media/landing/${mp4Name}`;
    const webmKey = `media/landing/${webmName}`;

    expect(isVersionedMediaObjectKey(mp4Key)).toBe(true);
    expect(isVersionedMediaObjectKey(webmKey)).toBe(true);
    expect(isVersionedMediaObjectKey('media/landing/static-intro.mp4')).toBe(false);
    expect(isVersionedMediaObjectKey('media/landing/static-intro.webm')).toBe(false);

    await saveMediaFile({ subDir: 'landing', filename: mp4Name, buffer: Buffer.from('mp4-bytes') });
    await saveMediaFile({ subDir: 'landing', filename: webmName, buffer: Buffer.from('webm-bytes') });
    await saveMediaFile({ subDir: 'landing', filename: 'static-intro.mp4', buffer: Buffer.from('keep-me') });

    expect(deleteVersionedMediaFile(mp4Key)).toBe(true);
    expect(deleteVersionedMediaFile(webmKey)).toBe(true);
    expect(getMediaFilePath(`landing/${mp4Name}`)).toBeNull();
    expect(getMediaFilePath(`landing/${webmName}`)).toBeNull();
    expect(deleteVersionedMediaFile('media/landing/static-intro.mp4')).toBe(false);
    expect(getMediaFilePath('landing/static-intro.mp4')).not.toBeNull();

    fs.rmSync(testDir, { recursive: true, force: true });
  });

  it('streams media with HTTP 206 Partial Content, 416 Range Not Satisfiable, and Accept-Ranges on GET /media/*', async () => {
    const { createApp } = await import('../app');
    const testDir = path.resolve('/tmp/test-media-range');
    process.env.MEDIA_DIR = testDir;

    const payload = Buffer.from('0123456789abcdefghij'); // 20 bytes
    await saveMediaFile({
      subDir: 'landing',
      filename: 'clip-range.mp4',
      buffer: payload,
    });

    const app = createApp({
      frontendOrigin: 'http://localhost:5173',
      landingRepository: { getPublished: async () => null, getRevision: async () => null },
      psychologistsRepository: { list: async () => [], featured: async () => [], getBySlug: async () => ({ status: 'notFound' }) },
      previewCapabilities: { verify: async () => ({ landingRevisionId: '', expiresAt: '', tokenDigest: '' }) },
      previewSessions: { issue: async () => ({ token: '', expiresAt: '' }), verify: async () => ({ landingRevisionId: '', expiresAt: '' }) },
    });

    // Full 200 without Range header
    const fullRes = await app.handle(new Request('http://localhost/media/landing/clip-range.mp4'));
    expect(fullRes.status).toBe(200);
    expect(fullRes.headers.get('accept-ranges')).toBe('bytes');
    expect(fullRes.headers.get('content-type')).toBe('video/mp4');
    expect(fullRes.headers.get('x-content-type-options')).toBe('nosniff');
    expect(await fullRes.text()).toBe('0123456789abcdefghij');

    // Partial 206 Range: bytes=0-9
    const partRes = await app.handle(new Request('http://localhost/media/landing/clip-range.mp4', {
      headers: { Range: 'bytes=0-9' },
    }));
    expect(partRes.status).toBe(206);
    expect(partRes.headers.get('content-range')).toBe('bytes 0-9/20');
    expect(partRes.headers.get('content-length')).toBe('10');
    expect(partRes.headers.get('accept-ranges')).toBe('bytes');
    expect(await partRes.text()).toBe('0123456789');

    // Open-ended Range: bytes=15-
    const tailRes = await app.handle(new Request('http://localhost/api/media/landing/clip-range.mp4', {
      headers: { Range: 'bytes=15-' },
    }));
    expect(tailRes.status).toBe(206);
    expect(tailRes.headers.get('content-range')).toBe('bytes 15-19/20');
    expect(await tailRes.text()).toBe('fghij');

    // Suffix Range: bytes=-4
    const suffixRes = await app.handle(new Request('http://localhost/media/landing/clip-range.mp4', {
      headers: { Range: 'bytes=-4' },
    }));
    expect(suffixRes.status).toBe(206);
    expect(suffixRes.headers.get('content-range')).toBe('bytes 16-19/20');
    expect(await suffixRes.text()).toBe('ghij');

    // Unsatisfiable 416 Range
    const invalidRes = await app.handle(new Request('http://localhost/media/landing/clip-range.mp4', {
      headers: { Range: 'bytes=999-1024' },
    }));
    expect(invalidRes.status).toBe(416);
    expect(invalidRes.headers.get('content-range')).toBe('bytes */20');

    // Directory path must return 404 instead of EISDIR
    const dirRes = await app.handle(new Request('http://localhost/media/landing'));
    expect(dirRes.status).toBe(404);

    fs.rmSync(testDir, { recursive: true, force: true });
  });

  it('createMediaFileResponse serves Range: bytes=0-1023 with 206 Partial Content and rejects out-of-bounds range with 416', async () => {
    const testDir = path.resolve('/tmp/test-media-range-direct');
    process.env.MEDIA_DIR = testDir;

    const payload = Buffer.alloc(2048);
    for (let i = 0; i < payload.length; i += 1) {
      payload[i] = i % 251;
    }
    const saved = await saveMediaFile({
      subDir: 'landing',
      filename: 'hero-stream.mp4',
      buffer: payload,
    });

    const partialRes = createMediaFileResponse(
      saved.filePath,
      new Request('http://localhost/media/landing/hero-stream.mp4', {
        headers: { Range: 'bytes=0-1023' },
      }),
    );
    expect(partialRes.status).toBe(206);
    expect(partialRes.headers.get('content-range')).toBe('bytes 0-1023/2048');
    expect(partialRes.headers.get('content-length')).toBe('1024');
    expect(partialRes.headers.get('accept-ranges')).toBe('bytes');
    expect(partialRes.headers.get('content-type')).toBe('video/mp4');
    const slice = Buffer.from(await partialRes.arrayBuffer());
    expect(slice.equals(payload.subarray(0, 1024))).toBe(true);

    const oobRes = createMediaFileResponse(
      saved.filePath,
      new Request('http://localhost/media/landing/hero-stream.mp4', {
        headers: { Range: 'bytes=2048-4095' },
      }),
    );
    expect(oobRes.status).toBe(416);
    expect(oobRes.headers.get('content-range')).toBe('bytes */2048');
    expect(oobRes.headers.get('accept-ranges')).toBe('bytes');

    fs.rmSync(testDir, { recursive: true, force: true });
  });
});
