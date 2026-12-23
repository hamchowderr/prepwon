import { describe, expect, it } from 'vitest'
import { contrast, DEFAULT_LOOK, mixColors, PAGE_GREY, PAGE_INK, pageColors, READABLE, toHex } from '../src/index.ts'

/** Every text and background the page puts together. */
function pairs(brand: string, hot: string): [string, string, string][] {
  const c = pageColors({ brand, hot })
  return [
    ['text on the main colour', c.brandInk, c.brand],
    ['quiet text on the main colour', c.brandSoft, c.brand],
    ['main colour on white', c.brandText, '#ffffff'],
    ['main colour on the tint', c.brandText, c.tint],
    ['main colour on grey', c.brandText, PAGE_GREY],
    ['text on the highlight', c.hotInk, c.hot],
    ['highlight on the main colour', c.hotOnBrand, c.brand],
    ['page text on the tint', PAGE_INK, c.tint],
    ['quiet page text on the tint', '#51605d', c.tint],
    ['page text on a filled square', PAGE_INK, mixColors(c.brand, c.tint, 0.2)],
  ]
}

describe('page colours', () => {
  it('reads at 4.5 to 1 or better in every pair, whatever two colours are picked', () => {
    const steps = ['00', '33', '66', '99', 'cc', 'ff']
    const colors = steps.flatMap((r) => steps.flatMap((g) => steps.map((b) => `#${r}${g}${b}`)))
    const bad: string[] = []
    for (const brand of [...colors, '#757575', '#777777', '#7a7a7a'])
      for (const hot of ['#ffb84d', '#000000', '#ffffff', '#777777', '#ff0000', '#0000ff', brand])
        for (const [what, a, b] of pairs(brand, hot)) if (contrast(a, b) < READABLE) bad.push(`${brand} ${hot} ${what} ${contrast(a, b).toFixed(2)}`)
    expect(bad).toEqual([])
  })

  it('leaves the default colours as they are', () => {
    expect(pageColors(DEFAULT_LOOK)).toMatchObject({ brand: '#0b5563', brandInk: '#ffffff', brandText: '#0b5563', hot: '#ffb84d', hotInk: PAGE_INK, hotOnBrand: '#ffb84d' })
  })

  it('keeps the highlight its own colour on the main one, only lighter or darker', () => {
    const { hotOnBrand } = pageColors({ brand: '#1d4ed8', hot: '#facc15' })
    expect(contrast(hotOnBrand, '#1d4ed8')).toBeGreaterThanOrEqual(READABLE)
    expect(contrast(hotOnBrand, '#facc15')).toBeLessThan(1.2)
  })

  it('keeps a white or near-white pick visible on the white page', () => {
    const c = pageColors({ brand: '#ffffff', hot: '#fefefe' })
    expect(contrast(c.brand, '#ffffff')).toBeGreaterThanOrEqual(1.3)
    expect(contrast(c.hot, '#ffffff')).toBeGreaterThanOrEqual(1.3)
  })

  it('reads the ways a website writes a colour, and nothing else', () => {
    expect(['#ABC', ' #FF6B35 ', 'rgb(255, 107, 53)', 'rgba(255,107,53,1)', 'rgb(1 2 3)'].map(toHex)).toEqual(['#aabbcc', '#ff6b35', '#ff6b35', '#ff6b35', '#010203'])
    expect(['rgba(0,0,0,0.5)', 'rgb(300,0,0)', 'red', '', null, undefined, 'url(x)'].map(toHex)).toEqual(Array(7).fill(null))
  })

  it('measures contrast the WCAG way', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21)
    expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 2)
  })
})
