# Common Issues Catalog

Deterministic facts, compile errors, test gotchas, and API rules that are settled by code or tools.

## How to add or refine a rule
Run the engine: [`how-to-learn.md`](../principles/how-to-learn.md) (7 steps).

## Active rules and gotchas

| # | Rule / Gotcha | Detail / Symptoms |
|---|---------------|-------------------|
| 1 | Create pipeline output directories before concurrent consumers start | [pipeline-output-directory-race.md](./pipeline-output-directory-race.md) |
| 2 | Probe GNU `stat` before BSD `stat` in portable scripts | [portable-stat-mode-probe.md](./portable-stat-mode-probe.md) |
| 3 | Make artifact staging safe when source already equals destination | [idempotent-artifact-staging.md](./idempotent-artifact-staging.md) |
| 4 | Match DB seed media references with public static media paths and case-sensitive Linux filesystems | [lowercase-static-media-paths.md](./lowercase-static-media-paths.md) |
| 5 | Return lifecycle hook objects from Elysia macros to ensure route interceptors attach | [elysia-macro-return-hooks.md](./elysia-macro-return-hooks.md) |
| 6 | Propagate auth bearer tokens to standalone service clients outside React component hooks | [standalone-service-auth-propagation.md](./standalone-service-auth-propagation.md) |
| 7 | Entity ID separation in author capabilities & atomic revision publish transitions | [article-author-foreign-key-and-publish-transitions.md](./article-author-foreign-key-and-publish-transitions.md) |
| 8 | Register Drizzle migrations in journal and seed with force upsert | [drizzle-migration-journal-and-seed-upsert.md](./drizzle-migration-journal-and-seed-upsert.md) |
| 9 | Account for updated practitioner seed fixtures in contract test assertions | [seed-fixture-coupling-in-contract-tests.md](./seed-fixture-coupling-in-contract-tests.md) |
| 10 | Keep PII/clinical free-text out of git & visitor emails, neutralize CSV/Sheets/XLSX formulas, and auto-extend Sheet headers non-destructively | [public-form-pii-and-csv-export.md](./public-form-pii-and-csv-export.md) |
| 11 | Containerized media uploads in read-only filesystems require shared volumes and configurable MEDIA_DIR | [readonly-filesystem-and-shared-media-volume.md](./readonly-filesystem-and-shared-media-volume.md) |
| 12 | Service method signature alignment and atomic single-step CMS publish | [content-transition-method-signatures-and-atomic-publish.md](./content-transition-method-signatures-and-atomic-publish.md) |
| 13 | Hero section trust metrics counter parity with CMS default template | [hero-section-trust-metrics-cms-parity.md](./hero-section-trust-metrics-cms-parity.md) |
| 14 | Never auto-seed or reseed live VPS databases during deployment (`--upsert` clobbers CMS edits) | [deploy-reseed-overwriting-cms-data.md](./deploy-reseed-overwriting-cms-data.md) |
| 15 | Persist hero campaigns in `contact` JSON envelope, filter deprecated portals, and sync non-PII VPS content tables via `DELETE FROM` (`session_replication_role = replica`) without ever truncating local `users` passwords | [hero-campaigns-envelope-persistence-and-vps-seed-sync.md](./hero-campaigns-envelope-persistence-and-vps-seed-sync.md) |
| 16 | Lock multi-slide hero stage heights, preserve Fragment spaces, keep full-res Slide 1 photo, and drive tab timer/progress via a unified rAF clock | [hero-carousel-accessibility-and-layout-stability.md](./hero-carousel-accessibility-and-layout-stability.md) |
| 17 | Reject invalid non-empty CMS publish payloads, compare preview timestamps numerically, and coalesce StrictMode preview loads | [cms-publish-validation-and-strictmode-preview.md](./cms-publish-validation-and-strictmode-preview.md) |
| 18 | Isolate booking clinical intakes, lock 15-min buffers, align Header-Aware Sheets (`A1:<col>1:append`) & Gmail outbox, and guard Vitest fetch | [booking-migration-and-clinical-privacy-outbox.md](./booking-migration-and-clinical-privacy-outbox.md) |
| 19 | Scope experimental pages as native SPA routes, guard null 2D/WebGL contexts, and clean up side effects on unmount | [standalone-experimental-spa-route-scoping.md](./standalone-experimental-spa-route-scoping.md) |
| 20 | Version uploaded media filenames, reset file inputs, harden JPEG/MP4/WebM header scanning, support HTTP 206 Range streaming, and protect OG thumbnails | [versioned-media-uploads-and-file-input-reset.md](./versioned-media-uploads-and-file-input-reset.md) |
| 21 | Expose Slide 3 `steps` in Landing CMS + simulator and render custom uploaded visuals in `HeroSlideVisual` (`big10`) | [hero-slide-steps-and-custom-visual-parity.md](./hero-slide-steps-and-custom-visual-parity.md) |
| 22 | Match reordered hero slides by `id`/`layout` (not positional index), exclude `usedIds` + `usedLayouts` on backfill, and use a curated tree-shakeable icon allowlist | [hero-slide-reorder-identity-and-icon-catalog.md](./hero-slide-reorder-identity-and-icon-catalog.md) |
