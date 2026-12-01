/**
 * ‏‏D-489 · «المزيد» على الهاتف تُرى وتُلمس: لا شيءَ على «.rail» يجعلها كتلةَ احتواءٍ لـ«.more-panel» الثابتة.
 *
 * ‏‏أضاف D-480 «backdrop-filter» على الشريط السفليّ نفسِه؛ والمرشِّحُ (ومثلُه transform وfilter وcontain وwill-change
 * ‏‏وperspective) يجعل العنصرَ كتلةَ احتواءٍ للمتموضع الثابت، و«overflow:auto» على الشريط يقصّ ما خرج منه — فتُفتح
 * ‏‏«المزيد» ولا تُرى، ويقع اللمسُ على «عدّل» تحتها (أمسكته ر-1 ور-1·ضبط ور-2·stop على الهاتف). والضبابُ على «::before».
 */
import { describe, expect, it } from 'vitest'
import { BASE } from './styles/01-base'
import { SHELL } from './styles/02-shell'
import { HEAD } from './styles/03-head'
import { CARDS } from './styles/04-cards'
import { MOMENT } from './styles/05-moment'
import { TABLES } from './styles/06-tables'
import { CONTROLS } from './styles/07-controls'
import { SECTIONS } from './styles/08-sections'
import { DECISION } from './styles/09-decision'
import { PAGES } from './styles/10-pages'
import { NARROW } from './styles/11-narrow'
import { EXTRAS } from './styles/12-extras'
import { MOTION } from './styles/12-motion'
import { EDITIONS } from './styles/13-editions'
import { TOUCH } from './styles/14-touch'

const ALL = [BASE, SHELL, HEAD, CARDS, MOMENT, TABLES, CONTROLS, SECTIONS, DECISION, PAGES, NARROW, EXTRAS, MOTION, EDITIONS, TOUCH].join('\n')
const CONTAINS_FIXED = /(?:^|;|\{)\s*(?:-webkit-)?(?:backdrop-filter|filter|transform|perspective|contain|will-change)\s*:\s*(?!none\b)/

describe('D-489 · لوحُ «المزيد» لا يُقصّ', () => {
  it('لا قاعدةَ على «.rail» (أو «nav.tabs» أو «details.more-sheet») تجعلها كتلةَ احتواءٍ للثابت', () => {
    const bad: string[] = []
    for (const m of ALL.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const selectors = m[1]!.split(',').map((x) => x.trim())
      const hit = selectors.some((x) => /^(?:\.rail|nav\.tabs|details\.more-sheet|nav\.tabs > details\.more-sheet)$/.test(x))
      if (hit && CONTAINS_FIXED.test(`{${m[2]!}`)) bad.push(`${m[1]!.trim()}{${m[2]!.trim()}}`)
    }
    expect(bad).toEqual([])
  })

  it('والضبابُ باقٍ على طبقةٍ خلف الشريط لا تأخذ اللمس', () => {
    expect(EXTRAS).toMatch(/\.rail::before\{[^}]*pointer-events:none[^}]*backdrop-filter:blur/)
  })
})
