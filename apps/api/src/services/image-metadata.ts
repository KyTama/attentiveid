export interface ImageDimensions {
  width: number;
  height: number;
  mimeType: 'image/webp' | 'image/png' | 'image/jpeg';
}

/**
 * Extracts width, height, and verified mimeType from image buffer headers
 * without external dependencies.
 */
export function extractImageDimensions(buffer: Buffer): ImageDimensions | null {
  if (buffer.length < 16) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (buffer.length >= 24 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4E && buffer[3] === 0x47) {
    const width = buffer.readUInt32BE(16);
    const height = buffer.readUInt32BE(20);
    if (width > 0 && height > 0) {
      return { width, height, mimeType: 'image/png' };
    }
    return null;
  }

  // WebP: RIFF .... WEBP
  if (buffer.length >= 30 && buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP') {
    const chunkType = buffer.subarray(12, 16).toString('ascii');
    if (chunkType === 'VP8 ') {
      const width = buffer.readUInt16LE(26) & 0x3fff;
      const height = buffer.readUInt16LE(28) & 0x3fff;
      return width > 0 && height > 0 ? { width, height, mimeType: 'image/webp' } : null;
    } else if (chunkType === 'VP8L') {
      const b0 = buffer[21], b1 = buffer[22], b2 = buffer[23], b3 = buffer[24];
      const width = 1 + (((b1 & 0x3f) << 8) | b0);
      const height = 1 + ((((b3 & 0xf) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6)));
      return width > 0 && height > 0 ? { width, height, mimeType: 'image/webp' } : null;
    } else if (chunkType === 'VP8X') {
      const width = 1 + buffer.readUIntLE(24, 3);
      const height = 1 + buffer.readUIntLE(27, 3);
      return width > 0 && height > 0 ? { width, height, mimeType: 'image/webp' } : null;
    }
  }

  // JPEG: FF D8
  if (buffer[0] === 0xff && buffer[1] === 0xd8) {
    let offset = 2;
    while (offset + 1 < buffer.length) {
      if (buffer[offset] !== 0xff) break;
      // Skip 0xFF fill bytes allowed before any JPEG marker
      while (offset < buffer.length && buffer[offset] === 0xff) {
        offset += 1;
      }
      if (offset >= buffer.length) break;
      const marker = buffer[offset];
      offset += 1;

      if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9)) {
        continue;
      }

      const isSof =
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf);
      if (isSof) {
        if (offset + 7 > buffer.length) break;
        const height = buffer.readUInt16BE(offset + 3);
        const width = buffer.readUInt16BE(offset + 5);
        return width > 0 && height > 0 ? { width, height, mimeType: 'image/jpeg' } : null;
      }

      if (offset + 2 > buffer.length) break;
      const length = buffer.readUInt16BE(offset);
      if (length < 2) break;
      offset += length;
    }
  }

  return null;
}

export interface VideoMetadata {
  mimeType: 'video/mp4' | 'video/webm';
  ext: 'mp4' | 'webm';
  width?: number;
  height?: number;
  durationSeconds?: number;
}

const MP4_COMPATIBLE_BRANDS = new Set([
  'isom',
  'iso2',
  'iso4',
  'iso5',
  'iso6',
  'mp41',
  'mp42',
  'avc1',
  'M4V ',
  'dash',
  'msdh',
  'msix',
]);

interface IsoBoxHeader {
  type: string;
  payloadStart: number;
  boxEnd: number;
}

function readIsoBoxHeader(buffer: Buffer, offset: number, limit: number): IsoBoxHeader | null {
  if (offset + 8 > limit) return null;
  const rawSize = buffer.readUInt32BE(offset);
  const type = buffer.subarray(offset + 4, offset + 8).toString('ascii');

  if (rawSize === 0) {
    return { type, payloadStart: offset + 8, boxEnd: limit };
  }

  if (rawSize === 1) {
    if (offset + 16 > limit) return null;
    const bigSize = buffer.readBigUInt64BE(offset + 8);
    if (bigSize < 16n || bigSize > BigInt(limit - offset)) return null;
    const boxSize = Number(bigSize);
    if (!Number.isSafeInteger(boxSize) || boxSize < 16) return null;
    return { type, payloadStart: offset + 16, boxEnd: offset + boxSize };
  }

  if (rawSize < 8 || offset + rawSize > limit) return null;
  return { type, payloadStart: offset + 8, boxEnd: offset + rawSize };
}

/**
 * Extracts verified container mimeType and optional dimensions/duration
 * from MP4 (ISO BMFF) or WebM (EBML) binary headers without trusting file extensions.
 */
export function extractVideoMetadata(buffer: Buffer): VideoMetadata | null {
  if (buffer.length < 16) return null;

  // MP4 (ISO BMFF): starts with 'ftyp' box
  if (buffer.subarray(4, 8).toString('ascii') === 'ftyp') {
    const ftyp = readIsoBoxHeader(buffer, 0, buffer.length);
    if (!ftyp) return null;

    const minFtypEnd = ftyp.payloadStart + 8; // major brand (4) + minor version (4)
    if (ftyp.boxEnd < minFtypEnd) return null;

    const majorBrand = buffer.subarray(ftyp.payloadStart, ftyp.payloadStart + 4).toString('ascii');
    let hasAllowedBrand = MP4_COMPATIBLE_BRANDS.has(majorBrand);
    if (!hasAllowedBrand) {
      for (let pos = ftyp.payloadStart + 8; pos + 4 <= ftyp.boxEnd; pos += 4) {
        const compatBrand = buffer.subarray(pos, pos + 4).toString('ascii');
        if (MP4_COMPATIBLE_BRANDS.has(compatBrand)) {
          hasAllowedBrand = true;
          break;
        }
      }
    }

    if (!hasAllowedBrand) return null;

    let width: number | undefined;
    let height: number | undefined;
    let durationSeconds: number | undefined;

    let offset = ftyp.boxEnd;
    while (offset < buffer.length) {
      const box = readIsoBoxHeader(buffer, offset, buffer.length);
      if (!box || box.boxEnd <= offset) break;

      if (box.type === 'moov') {
        let moovOffset = box.payloadStart;
        while (moovOffset < box.boxEnd) {
          const child = readIsoBoxHeader(buffer, moovOffset, box.boxEnd);
          if (!child || child.boxEnd <= moovOffset) break;

          if (child.type === 'mvhd' && child.payloadStart + 4 <= child.boxEnd) {
            const version = buffer[child.payloadStart];
            let timescale = 0;
            let duration = 0;
            if (version === 0 && child.payloadStart + 20 <= child.boxEnd) {
              timescale = buffer.readUInt32BE(child.payloadStart + 12);
              duration = buffer.readUInt32BE(child.payloadStart + 16);
            } else if (version === 1 && child.payloadStart + 32 <= child.boxEnd) {
              timescale = buffer.readUInt32BE(child.payloadStart + 20);
              duration = Number(buffer.readBigUInt64BE(child.payloadStart + 24));
            }
            if (timescale > 0 && duration > 0 && Number.isFinite(duration)) {
              durationSeconds = duration / timescale;
            }
          } else if (child.type === 'trak' && width === undefined) {
            let trakOffset = child.payloadStart;
            while (trakOffset < child.boxEnd) {
              const trakChild = readIsoBoxHeader(buffer, trakOffset, child.boxEnd);
              if (!trakChild || trakChild.boxEnd <= trakOffset) break;

              if (trakChild.type === 'tkhd' && trakChild.payloadStart + 4 <= trakChild.boxEnd) {
                const version = buffer[trakChild.payloadStart];
                let rawW = 0;
                let rawH = 0;
                if (version === 0 && trakChild.payloadStart + 84 <= trakChild.boxEnd) {
                  rawW = buffer.readUInt32BE(trakChild.payloadStart + 76);
                  rawH = buffer.readUInt32BE(trakChild.payloadStart + 80);
                } else if (version === 1 && trakChild.payloadStart + 96 <= trakChild.boxEnd) {
                  rawW = buffer.readUInt32BE(trakChild.payloadStart + 88);
                  rawH = buffer.readUInt32BE(trakChild.payloadStart + 92);
                }
                const trackW = Math.round(rawW / 65536);
                const trackH = Math.round(rawH / 65536);
                if (trackW > 0 && trackH > 0) {
                  width = trackW;
                  height = trackH;
                  break;
                }
              }
              trakOffset = trakChild.boxEnd;
            }
          }

          moovOffset = child.boxEnd;
        }
        break;
      }

      offset = box.boxEnd;
    }

    return {
      mimeType: 'video/mp4',
      ext: 'mp4',
      ...(width !== undefined ? { width } : {}),
      ...(height !== undefined ? { height } : {}),
      ...(durationSeconds !== undefined ? { durationSeconds } : {}),
    };
  }

  // WebM (EBML): starts with 0x1A 0x45 0xDF 0xA3 and contains DocType (0x42 0x82) 'webm'
  if (
    buffer.length >= 32 &&
    buffer[0] === 0x1a &&
    buffer[1] === 0x45 &&
    buffer[2] === 0xdf &&
    buffer[3] === 0xa3
  ) {
    const scanLimit = Math.min(buffer.length, 128);
    for (let i = 4; i + 7 <= scanLimit; i++) {
      if (
        buffer[i] === 0x42 &&
        buffer[i + 1] === 0x82 &&
        buffer[i + 2] === 0x84 &&
        buffer.subarray(i + 3, i + 7).toString('ascii') === 'webm'
      ) {
        return { mimeType: 'video/webm', ext: 'webm' };
      }
    }
  }

  return null;
}
