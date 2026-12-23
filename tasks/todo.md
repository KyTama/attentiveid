# Task: Fix Hero Highlight Card Slide 3 (`steps` CMS editor & custom visual rendering)

## Context & Investigation
- Synced non-PII tables and uploaded media from VPS `attentive_staging` (`postgres-shared`) to local DB (`attentiveid`) + seeded local superadmin accounts (`db:seed:users`).
- Inspected VPS DB (`landing_revisions` rev 41 published & rev 43 draft):
  - `hero-slide-3` (`layout: "big10"`) already had updated `tag`, `headline`, `description`, `primaryCta`, `secondaryCta`, and uploaded `media` (`media/landing/hero-slide-3-mwvmzpwx-a3e7a4.png`, 1448×1086).
  - `hero-slide-3.steps` remained stuck at Big 10 defaults (`Ikuti Tes Big 10`, `Dapatkan Tipe Attentive`, `Temui psikolog yang cocok`) because `LandingCmsPage.tsx` lacked form inputs and simulator preview for `steps`.
  - `HeroSlideVisual.tsx` (`layout === 'big10'`) ignored `slide.imageSrc` / custom `slide.media` and always rendered the hardcoded Big 10 collage.

## Action Items
- [x] **1. Expose `hasCustomMedia` and media dimensions in `hero-slides.ts`**: Update `ResolvedHeroSlide` and `resolveHeroSlides` so renderers know when a slide uses a custom CMS-uploaded image and preserve explicit `width`/`height` for zero CLS.
- [x] **2. Render custom uploaded visual for `big10` layout in `HeroSlideVisual.tsx`**: When `slide.layout === 'big10'` and `slide.hasCustomMedia` is true, display the uploaded `slide.imageSrc` cleanly with `object-contain` on matching warm cream backdrop (`#F6F0E6`) instead of the hardcoded Big 10 collage.
- [x] **3. Add bilingual `steps` editor & simulator preview in `LandingCmsPage.tsx`**: Support editing, adding (max 5), and removing `steps` (ID/EN) on Slide 3 (`big10` or any slide with `steps`), and render `steps`, `location`, and `note` in the CMS Live Simulator.
- [x] **4. Add regression tests & verify**: Add unit/component tests in `apps/web/tests/homepage.test.tsx` and `apps/web/tests/landing-cms.test.tsx`; run `bun run verify` and `./scripts/ci/verify-runtime-config.sh`.
- [x] **5. Update knowledge graph, push branch, PR, review with another model, and merge to `master`**: Rebuild `code-review-graph`, log lesson in `tasks/lessons.md`, push `fix/hero-slide-3-steps-and-visual`, open PR to `master`, run independent review with another model via subagent, and merge.


---

# Task: New 3-Step Bilingual Free Session (`/free-session` · `feat/new-free-session`)

## Action Items
- [x] **Phase 0 & 1 — Sync `master` to `origin/master` (`81fe2fb`), branch `feat/new-free-session`, lock contracts & orchestrator state**
- [x] **Phase 2 · Slice 1 — Shared plan contracts (`free-session-plan.ts`) & 17-column formula-safe CSV export (`packages/shared`)**
- [x] **Phase 2 · Slice 2 — Drizzle migration `0040_free_session_plan`, repository, API route, auto-header-extending Google Sheet sync, `.xlsx` export & staff/visitor emails (`apps/api`)**
- [x] **Phase 3 · Slice 3 — WebP assets, bilingual `copy.ts`, `service.ts` & 3-step `FreeSessionPage.tsx` with Zero CLS + Spring Motion (`apps/web`)**
- [x] **Phase 3 · Slice 4 — Admin portal report (`FreeSessionCmsPage.tsx`) & 3-step Vitest test suite (`apps/web`)**
- [x] **Phase 4 — Security & QA Gatekeeper audit (`security-gatekeeper`), knowledge graph sync & learning harvest**

## Review & Verification Summary (`feat/new-free-session`)
- **Shared Contracts (`packages/shared`)**: 299/299 tests passed (`free-session-plan.ts`, 17-column formula-safe CSV/report helpers).
- **Backend API, Drizzle Migration `0040` & Auto-Extending Google Sheet Sync (`apps/api`)**: 55/55 targeted route/sheet/RBAC/repository tests passed + `bun run build:api` passed (`0040_free_session_plan.sql` adds 7 nullable columns; `appendFreeSessionRecords` non-destructively extends missing Row-1 plan headers in Google Sheets; `GET /api/admin/free-session/export.xlsx` outputs zero-dependency text-formatted `.xlsx`; staff/visitor emails enforce clinical privacy wall).
- **Frontend 3-Step Bilingual UI & Portal Report (`apps/web`)**: 74/74 Vitest files (407/407 tests) passed, `eslint` 0 errors, `vite build` passed, Zero CLS + Framer Motion spring physics (`stiffness: 400, damping: 30`), `:root.admin-dark` token compliance.
- **Gatekeeper**: `VERDICT: APPROVED` + `./scripts/ci/verify-runtime-config.sh` passed.


---

# Task: Free Session Fixes Batch 2 (`feat/free-session-required-email`)

## Action Items
- [x] **Require email on `/free-session` validator & UI (keeping Postgres column nullable for legacy leads)**
- [x] **Phase 2 · Slice 1 — Clean gender label (`Lainnya`), allow multiple attempts with same phone/name/email, fix `syncPending` lost-wakeup race + 60s retry timer (`packages/shared` + `apps/api`)**
- [x] **Phase 3 · Slice 2 — Prevent honeypot autofill (`readOnly`), clean English gender label (`Other`), remove `"Apa kata riset?"` under `"Mengapa tidak gratis seterusnya?"`, and add regression tests (`apps/web`)**
- [x] **Phase 4 — Security & QA Gatekeeper audit (`security-gatekeeper`), knowledge graph sync & learning harvest**

## Review & Verification Summary (`feat/free-session-required-email`)
- **Required email**: enforced in `packages/shared/src/free-session.ts` & `FreeSessionPage.tsx` (Postgres `email` stays nullable for legacy rows).
- **DB/Spreadsheet reliability**: hardened hidden honeypot (`readOnly` + `autoComplete="new-password"`), removed 15s `SAME_CLICK_MS` silent reuse & `409` phone block, fixed `syncPending` lost-wakeup race (`rerunRequested` loop), and added 60s `.unref()` background sheet retry timer in `apps/api/src/index.ts`.
- **Gender list & Step 3 copy**: cleaned to exact 4 options (`Tidak ingin menjawab`, `Perempuan`, `Laki-laki`, `Lainnya` / `Prefer not to say`, `Female`, `Male`, `Other`) and removed `"Apa kata riset?"` inside `"Mengapa tidak gratis seterusnya?"`.
- **Gatekeeper**: `VERDICT: APPROVED` (`packages/shared` 300/300, `apps/api` 49/49, `apps/web` 74/74 files / 411/411 tests, `lint` 0 errors, `build` API+Web & `verify-runtime-config.sh` passed).


---

# Task: Lightweight Video Upload for Hero Highlight Editing (`feat/highlight-video-upload`)

## Action Items
- [x] **Phase 0 & 1 — Sync `master` to `origin/master` (`7c7b601`), create branch `feat/highlight-video-upload`, lock contracts & orchestrator state**
- [x] **Phase 2 · Slice 1 — Shared video limits/helpers (`packages/shared`) + binary MP4/WebM header validation, HTTP Range media streaming, RBAC & `POST /api/admin/landing/upload-highlight-media` (`apps/api`)**
- [x] **Phase 3 · Slice 2 — Highlight visual `<video>` renderer (`HeroSlideVisual.tsx`, `hero-slides.ts`, `service.ts`) with Zero CLS, above-the-fold eager metadata preload & reduced-motion guard (`apps/web`)**
- [x] **Phase 3 · Slice 3 — Highlight CMS video uploader & preview (`LandingCmsPage.tsx`, `HeroSlideElementsEditor.tsx`) with 16 MB / 30s pre-flight checks, >10 MB mobile 4G soft tip & Vitest regression suite (`apps/web`)**
- [x] **Phase 4 — Security & QA Gatekeeper audit (`security-gatekeeper`), knowledge graph sync & learning harvest**

## Review & Verification Summary (`feat/highlight-video-upload`)
- **Shared Contracts (`packages/shared`)**: 308/308 tests passed (`LANDING_IMAGE_MAX_BYTES = 5 MB`, `HIGHLIGHT_VIDEO_MAX_BYTES = 16 MB`, `HIGHLIGHT_VIDEO_SOFT_WARN_BYTES = 10 MB`, `HIGHLIGHT_VIDEO_MAX_DURATION_SECONDS = 30`, `isVideoMediaReference`, `inferMediaMimeType`, uniform default framing without per-slide `mediaFit`).
- **Backend API & Media Storage (`apps/api`)**: 69/69 targeted route/storage/RBAC/metadata/transition tests passed + `bun run build:api` passed (`extractVideoMetadata` verifies ISO BMFF MP4 brand allowlist & `moov`/`mvhd`/`tkhd` + EBML `webm` DocType; `POST /api/admin/landing/upload-highlight-media` enforces 5 MB image / 16 MB & 30s video limits under `landing:U` RBAC; `/media/*` & `/api/media/*` stream RFC-9110 `206 Partial Content` with `isFile()` guard; `/api/content/og-image` skips video refs; Bun `maxRequestBodySize` & Nginx `client_max_body_size` raised to 24 MB; `decodeHeroExtraPayload` strips any stray `mediaFit` fields).
- **Frontend Highlight Renderer, Per-Slide Compatibility & CMS Editor (`apps/web`)**: 78/78 Vitest files (449/449 tests) passed, `eslint` 0 errors, `tsc -b && vite build` passed, plus live Opera desktop (`1280×800`) / mobile (`390×844`) / `.admin-dark` verification across all 5 slides (`HeroSlideVisual` adapts `practice`, `pet-garden`, `big10`, `scientific-brief`, and `wisdom-ella` + sub-element video slots with uniform default `object-cover` video framing and Zero CLS; `HomepageHero` syncs autoplay dwell `7s..30s` to video duration; `LandingCmsPage` & `HeroSlideElementsEditor` enforce 16 MB cap + friendly >10 MB mobile 4G tip without redundant `Mode Bingkai Visual` controls).
- **Gatekeeper**: `VERDICT: APPROVED` + `./scripts/ci/verify-runtime-config.sh` & `./scripts/ci/verify-workflow-contracts.sh --fixtures-only` passed.
