import { describe, expect, it } from 'vitest'
import { HERO_SLIDES_MAX } from '@attentiveid/shared'
import {
  buildMergedHeroSlideItems,
  getDefaultHeroSlideItems,
  newHeroSlide,
  reorderHeroSlideItems,
  resolveHeroSlides,
} from '../src/features/content/hero-slides'

describe('more highlight slides', () => {
  const five = getDefaultHeroSlideItems()

  it('keeps added slides after the five built-in ones', () => {
    const added = newHeroSlide('big10', five)
    expect(added).toMatchObject({ id: 'hero-slide-extra-6', layout: 'big10', visible: false })
    const merged = buildMergedHeroSlideItems({ slideItems: [...five, { ...added, visible: true }] })
    expect(merged).toHaveLength(6)
    expect(merged[5]).toMatchObject({ id: 'hero-slide-extra-6', layout: 'big10', visible: true })
    expect(resolveHeroSlides({ slideItems: merged }, 'id')[5]!.layout).toBe('big10')
    expect(new Set(merged.map((slide) => slide.id)).size).toBe(6)
  })

  it('never goes past the limit and still shows five for old content', () => {
    let list = five
    while (list.length < HERO_SLIDES_MAX + 2) list = [...list, newHeroSlide('practice', list)]
    expect(buildMergedHeroSlideItems({ slideItems: list })).toHaveLength(HERO_SLIDES_MAX)
    expect(buildMergedHeroSlideItems(null)).toHaveLength(5)
  })

  it('preserves reordered slides without leaking positional defaults or top-level hero media', () => {
    const reordered = reorderHeroSlideItems(five, 2, 0)
    expect(reordered.map((slide) => slide.id)).toEqual([
      'hero-slide-3',
      'hero-slide-1',
      'hero-slide-2',
      'hero-slide-4',
      'hero-slide-5',
    ])
    const resolved = resolveHeroSlides(
      {
        slideItems: reordered,
        media: { reference: '/media/landing/legacy-slide-1.jpg' },
      },
      'id'
    )
    expect(resolved[0]).toMatchObject({
      id: 'hero-slide-3',
      layout: 'big10',
      hasCustomMedia: false,
    })
    expect(resolved[0]!.location).toBeUndefined()
    expect(resolved[1]).toMatchObject({
      id: 'hero-slide-1',
      layout: 'practice',
      detailIcon: 'map-pin',
    })
  })

  it('resolves default and custom detailIcon / pillIcon per slide', () => {
    const customized = five.map((slide, idx) =>
      idx === 0
        ? { ...slide, detailIcon: 'clock' as const }
        : idx === 2
          ? { ...slide, pillIcon: 'clipboard-check' as const }
          : slide
    )
    const resolved = resolveHeroSlides({ slideItems: customized }, 'id')
    expect(resolved[0]!.detailIcon).toBe('clock')
    expect(resolved[1]!.detailIcon).toBe('paw-print')
    expect(resolved[2]!.pillIcon).toBe('clipboard-check')
    expect(resolved[3]!.pillIcon).toBe('sparkles')
  })
})
