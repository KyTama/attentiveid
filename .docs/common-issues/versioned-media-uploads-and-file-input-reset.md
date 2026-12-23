# Versioned Media Uploads, JPEG Marker Parsing, and File Input Reset

## Symptoms
- Replacing a psychologist or landing photo succeeds the first time only when switching to a different image extension (e.g. `.webp` → `.jpg`); subsequent replacements to `.jpg` or back to `.webp` keep showing the old photo despite a success notification.
- Re-selecting the same local file path in CMS `<input type="file">` controls does not trigger `onChange`.
- Valid JPEGs containing `0xFF` padding bytes, standalone markers (`0xD0–0xD9`), or non-baseline `SOF` markers fail server-side dimension extraction with HTTP `400`.
- Shared links to `/psychologists/:slug` fall back to the generic Attentive OG logo instead of the practitioner's directory photo.

## Root Cause
1. Upload handlers wrote to deterministic `${safeSlug}.${ext}` paths while `apps/web/Caddyfile` serves `/media/*` with `Cache-Control: public, max-age=86400, stale-while-revalidate=604800`, causing browsers to serve stale cached bytes whenever a replacement reused the same URL.
2. Dashboard `<input type="file">` elements did not reset `e.target.value = ''` after reading `e.target.files?.[0]`.
3. `extractImageDimensions` broke on JPEG `0xFF` padding and standalone markers without payload length.
4. `/api/content/share-html` queried only `share_previews` without consulting `psychologistsRepository.getBySlug`.

## Rule
1. **Versioned upload filenames**: Always generate unique filenames via `buildVersionedMediaFilename(slug, ext)` (`apps/api/src/services/media-storage.ts`) so every upload gets a fresh, cache-safe URL and preserves historical revision immutability.
2. **Reset file inputs**: Clear `e.target.value = ''` immediately after reading `e.target.files?.[0]` in every file input `onChange` handler.
3. **Complete JPEG marker scanning**: Skip `0xFF` fill bytes and standalone markers (`0x00`, `0x01`, `0xD0–0xD9`) before reading 2-byte segment lengths, and support all JPEG SOF markers with bounds checks.
4. **Directory-backed profile share images**: Resolve `/psychologists/:slug` (and `/psychologist/:slug`) thumbnails in `/api/content/share-html` from `psychologistsRepository.getBySlug`.
5. **Safe VPS storage reclamation**: On photo replacement in `saveAdmin` (`psychologists.repository.ts`) and via periodic `sweepAbandonedVersionedMedia` (`media-cleanup.ts`), remove unreferenced versioned files from disk (`deleteVersionedMediaFile`) only after DB commit while never touching seeded baseline assets (`isVersionedMediaObjectKey` supporting `webp|png|jpg|mp4|webm`).
6. **Lightweight highlight video uploads (`mp4`/`webm`)**:
   - Verify container headers server-side (`extractVideoMetadata`: ISO BMFF `ftyp` MP4 brand allowlist + bounded `moov`/`mvhd`/`tkhd` scan, or EBML `0x1A45DFA3` + `webm` DocType)—never trust client `file.type` or extension, and reject `.mov`/`.mkv`/spoofed HTML.
   - Keep Bun `maxRequestBodySize` (`24 MB`) and Nginx `client_max_body_size` (`24m`) comfortably above the route video limit (`HIGHLIGHT_VIDEO_MAX_BYTES = 16 MB`, `HIGHLIGHT_VIDEO_SOFT_WARN_BYTES = 10 MB`, `HIGHLIGHT_VIDEO_MAX_DURATION_SECONDS = 30`) so multipart boundary overhead never resets the TCP socket and oversized uploads receive structured HTTP `413` JSON.
   - Serve `/media/*` and `/api/media/*` with RFC-9110 `206 Partial Content` (`Range` / `Accept-Ranges: bytes`, `416` on invalid range, regular-file `isFile()` guard) for Safari/WebKit `<video>` streaming, strip extra response keys (`id`, `kind`, `mimeType`) via `toCleanLandingMedia` to satisfy TypeBox `additionalProperties: false`, and skip video references in `/api/content/og-image` so social link previews fall back to a static OG image.
