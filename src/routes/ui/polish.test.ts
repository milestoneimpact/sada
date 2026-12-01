/**
 * ‏**انضباطُ الأسطح وثلاثُ لحظاتٍ وخلفيّةُ الواجهة** (D-466): الحركاتُ الثلاث تحت علامة التهيئة وحدها وداخل «no-preference»
 * ‏ويسكتها «data-motion=reduced»؛ والخلفيّةُ على بطل الواجهة العامّة وحده وتسقط في الطباعة والألوان القسريّة؛ والافتراضُ بمحدّدٍ صفريّ.
 */
import { describe, expect, it } from 'vitest'
import { STYLE } from './styles'
import { sheet } from '../../test/css'

const css = sheet(STYLE)
const ONB = '[data-surface="onboard"]'
const NAMES = /^(ob-count-[123]|ob-reveal|ob-shine) /

describe('D-466', () => {
  it('الحركاتُ الثلاث تحت العلامة وحدها، وداخل «no-preference»، ويسكتها المبدّل', () => {
    const anim = css.decls().filter((d) => (d.prop === 'animation' || d.prop === 'animation-name') && /ob-(count|reveal|shine)/.test(d.value))
    expect(anim.length).toBeGreaterThanOrEqual(5)
    for (const d of anim) {
      expect(d.at).toContain('prefers-reduced-motion:no-preference')
      for (const s of d.selectors) { expect(s).toContain(ONB); expect(s).toContain(':not([data-motion=reduced])') }
    }
    expect(anim.filter((d) => d.prop === 'animation').every((d) => NAMES.test(d.value) && d.value.includes('var(--dur-4)'))).toBe(true)
  })

  it('التتابعُ يقف عند الثالثة، واللمعةُ مرّةً لا حلقة', () => {
    const sel = `:root:not([data-motion=reduced]) ${ONB} .ob-steps>:nth-child(n+3)`
    expect(css.decls().find((d) => d.selectors.includes(sel) && d.prop === 'animation-delay')?.value).toBe('calc(2 * var(--stagger))')
    expect(css.decls().filter((d) => /ob-shine/.test(d.value)).every((d) => !d.value.includes('infinite'))).toBe(true)
  })

  it('الخلفيّةُ على بطل الواجهة وحده، ولا تُطبع ولا تُرسم قسرًا', () => {
    const bg = css.decls().filter((d) => d.prop === 'mask-image' && d.value.includes('ellipse 70% 60%'))
    expect(bg.flatMap((d) => d.selectors)).toEqual(['.site-hero::before'])
    expect(css.decls().filter((d) => d.selectors.some((x) => x.endsWith('::before')) && d.prop === 'background-size' && d.value === 'var(--s-8) var(--s-8)')
      .flatMap((d) => d.selectors)).toEqual(['.site-hero::before'])
    const hidden = css.decls().filter((d) => d.selectors.includes('.site-hero::before') && d.prop === 'display' && d.value === 'none').map((d) => d.at)
    expect(hidden.some((a) => a.includes('print'))).toBe(true)
    expect(hidden.some((a) => a.includes('forced-colors'))).toBe(true)
  })

  it('الحوارُ بنصف قطر اللوح وحدّه بمحدّدٍ صفريّ', () => {
    expect(css.rule(':where(dialog)')['border-radius']).toBe('var(--r-sheet)')
    expect(css.rule(':where(dialog)')['border']).toBe('var(--bd)')
  })
})
