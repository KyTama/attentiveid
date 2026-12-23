import { describe, expect, it } from 'bun:test';
import fs from 'fs';
import path from 'path';
import { extractImageDimensions, extractVideoMetadata } from './image-metadata';

describe('extractImageDimensions', () => {
  it('correctly reads existing psychologist webp images', () => {
    const haykalPath = path.resolve(process.cwd(), 'apps/web/public/media/psychologists/haykal.webp');
    if (fs.existsSync(haykalPath)) {
      const buffer = fs.readFileSync(haykalPath);
      const dimensions = extractImageDimensions(buffer);
      expect(dimensions).not.toBeNull();
      expect(dimensions?.mimeType).toBe('image/webp');
      expect(dimensions?.width).toBe(600);
      expect(dimensions?.height).toBe(750);
    }
  });

  it('returns null on invalid or short buffer', () => {
    expect(extractImageDimensions(Buffer.from('not an image'))).toBeNull();
  });

  it('parses JPEG with 0xFF padding bytes and standalone markers', () => {
    // SOI (FF D8) + APP0 (FF E0, len 4) + 0xFF padding + SOF0 (FF C0, 600x800)
    const jpeg = Buffer.from([
      0xff, 0xd8,
      0xff, 0xe0, 0x00, 0x04, 0x00, 0x00,
      0xff, 0xff, 0xc0, 0x00, 0x0b, 0x08, 0x03, 0x20, 0x02, 0x58, 0x03, 0x01, 0x22, 0x00,
    ]);
    expect(extractImageDimensions(jpeg)).toEqual({
      width: 600,
      height: 800,
      mimeType: 'image/jpeg',
    });
  });
});

function buildBox(type: string, payload: Buffer): Buffer {
  const header = Buffer.alloc(8);
  header.writeUInt32BE(8 + payload.length, 0);
  header.write(type, 4, 4, 'ascii');
  return Buffer.concat([header, payload]);
}

function makeTestMp4(opts: {
  brand?: string;
  width?: number;
  height?: number;
  durationSeconds?: number;
  timescale?: number;
} = {}): Buffer {
  const brand = opts.brand ?? 'isom';
  const ftypPayload = Buffer.alloc(12);
  ftypPayload.write(brand, 0, 4, 'ascii');
  ftypPayload.writeUInt32BE(512, 4);
  ftypPayload.write(brand, 8, 4, 'ascii');
  const ftyp = buildBox('ftyp', ftypPayload);

  const timescale = opts.timescale ?? 1000;
  const duration = Math.round((opts.durationSeconds ?? 12) * timescale);
  const mvhdPayload = Buffer.alloc(100);
  mvhdPayload[0] = 0; // version 0
  mvhdPayload.writeUInt32BE(timescale, 12);
  mvhdPayload.writeUInt32BE(duration, 16);
  const mvhd = buildBox('mvhd', mvhdPayload);

  const tkhdPayload = Buffer.alloc(84);
  tkhdPayload[0] = 0; // version 0
  tkhdPayload.writeUInt32BE(((opts.width ?? 1280) << 16) >>> 0, 76);
  tkhdPayload.writeUInt32BE(((opts.height ?? 720) << 16) >>> 0, 80);
  const tkhd = buildBox('tkhd', tkhdPayload);
  const trak = buildBox('trak', tkhd);
  const moov = buildBox('moov', Buffer.concat([mvhd, trak]));

  return Buffer.concat([ftyp, moov]);
}

function makeTestWebm(docType = 'webm'): Buffer {
  const docTypeBytes = Buffer.from(docType, 'ascii');
  const buf = Buffer.alloc(32);
  buf[0] = 0x1a;
  buf[1] = 0x45;
  buf[2] = 0xdf;
  buf[3] = 0xa3;
  buf[4] = 0x9f;
  buf[5] = 0x42;
  buf[6] = 0x82;
  buf[7] = 0x80 | docTypeBytes.length;
  docTypeBytes.copy(buf, 8);
  return buf;
}

describe('extractVideoMetadata', () => {
  it('extracts mimeType, dimensions, and duration from valid MP4 ISO BMFF headers', () => {
    const mp4 = makeTestMp4({ width: 1080, height: 1920, durationSeconds: 18 });
    expect(extractVideoMetadata(mp4)).toEqual({
      mimeType: 'video/mp4',
      ext: 'mp4',
      width: 1080,
      height: 1920,
      durationSeconds: 18,
    });
  });

  it('verifies WebM EBML header with webm DocType and rejects Matroska (.mkv)', () => {
    expect(extractVideoMetadata(makeTestWebm('webm'))).toEqual({
      mimeType: 'video/webm',
      ext: 'webm',
    });
    expect(extractVideoMetadata(makeTestWebm('matroska'))).toBeNull();
  });

  it('rejects QuickTime-only .mov files, spoofed HTML/scripts, and handles malformed box sizes safely', () => {
    expect(extractVideoMetadata(makeTestMp4({ brand: 'qt  ' }))).toBeNull();
    expect(extractVideoMetadata(Buffer.from('<script>alert(1)</script>'))).toBeNull();

    // Malformed zero-size box after ftyp should terminate cleanly without throwing or looping
    const validFtyp = makeTestMp4().subarray(0, 20);
    const badBox = Buffer.from([0x00, 0x00, 0x00, 0x02, 0x6d, 0x6f, 0x6f, 0x76]);
    expect(extractVideoMetadata(Buffer.concat([validFtyp, badBox]))).toEqual({
      mimeType: 'video/mp4',
      ext: 'mp4',
    });
  });
});
