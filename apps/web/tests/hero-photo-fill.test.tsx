import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { HeroSlideVisual } from '../src/components/landing/HeroSlideVisual'
import { getDefaultHeroSlideItems, resolveHeroSlides } from '../src/features/content/hero-slides'

const brief = (hidden: string[]) => {
  const slides = getDefaultHeroSlideItems()
  const at = slides.findIndex((slide) => slide.layout === 'scientific-brief')
  slides[at] = { ...slides[at]!, media: { reference: 'media/landing/own.png', width: 1600, height: 1517, alt: { id: 'a', en: 'a' } }, elements: hidden.map((key) => ({ key, hidden: true })) }
  return resolveHeroSlides({ slideItems: slides }, 'en')[at]!
}

describe('scientific brief picture', () => {
  it('fills the box once every decoration is hidden, and stays a sheet otherwise', () => {
    const full = render(<HeroSlideVisual isId={false} slide={brief(['leftSheet', 'rightSheet', 'stat', 'badge', 'pill'])} />)
    expect(full.container.querySelectorAll('img')).toHaveLength(1)
    expect(full.container.querySelector('img')!.className).toContain('object-cover')
    full.unmount()
    const sheets = render(<HeroSlideVisual isId={false} slide={brief(['stat'])} />)
    expect(sheets.container.querySelectorAll('img').length).toBeGreaterThan(1)
  })
})
