# Hero Slide Reorder Identity Matching & Curated Icon Catalog

- **Symptom:** When hero slides can be reordered in `LandingCmsPage`, merging persisted `slideItems` against `DEFAULT_HERO_SLIDES[index]` by positional index causes a moved slide (e.g., `big10` at index `0`) to inherit `practice` defaults (`location`, `heroSection.media`), and backfilling missing defaults solely by `id` creates duplicate tabs when legacy/test fixtures use custom slide IDs (e.g., `id: 'practice'` instead of `'hero-slide-1'`).
- **Root Causes:**
  1. `buildMergedHeroSlideItems` and `resolveHeroSlides` in `apps/web/src/features/content/hero-slides.ts` looked up base defaults by array position (`DEFAULT_HERO_SLIDES[index]`), and `LandingCmsPage.tsx` used `index < DEFAULT_HERO_SLIDE_COUNT` to decide whether a slide is built-in.
  2. `remainingDefaults` backfill only checked `usedIds`, missing slides that already represented a built-in `layout` under a custom `id`.
- **Rules:**
  1. Always match persisted `HeroSlideItem` entries to defaults by `saved.id` first, then `saved.layout`, and only fall back to positional defaults when backfilling missing slots — excluding both `usedIds` and `usedLayouts`.
  2. Guard built-in slide deletion using `isBuiltInHeroSlide(slide)` (by ID membership in `DEFAULT_HERO_SLIDE_IDS`), not array index.
  3. Only inherit legacy top-level `heroSection.media` onto slide `0` when `!saved || saved.id === DEFAULT_HERO_SLIDES[0]?.id`, and sync top-level hero fields whenever slides are reordered.
  4. Keep adjustable hero slide icons (`detailIcon`, `pillIcon`) in a curated tree-shakeable Lucide allowlist (`HERO_SLIDE_ICONS` in `packages/shared/src/content.ts`) paired with a searchable visual picker (`HeroSlideIconPicker`) to avoid bundle bloat while preserving zero-CLS rendering.
