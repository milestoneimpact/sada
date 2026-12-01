import { describe, expect, it } from 'vitest'
import { monthScreen, type MonthScreenData } from './planMonthView'
import { monthJourney } from '../../lib/plan/month'
import { fmtDay, fmtMonth, fmtMonthName } from '../../lib/fmtMonth'
import { parseCalQuery } from '../../lib/plan/calendar'

// ‏بلا ساعة حائط (D-467): «اليوم» ثابتٌ في البيانات
const TODAY = '2026-11-24'
const base = (over: Partial<MonthScreenData> = {}): MonthScreenData => ({
  period: '2026-11', planId: 'pl1', dailyCap: 5, prev: '2026-10', next: '2026-12', canApprove: true,
  perDay: { '2026-11-10': 6 }, approval: '32 بندًا جاهزة',
  checks: { planId: 'pl1', canFix: true, findings: [
    { rule: 'daily_total', severity: 'warn', keys: ['k1'], day: '2026-11-10', fix: 'spread', message: '6 منشورات في ' + fmtDay('2026-11-10') },
  ] },
  diff: [{ itemNo: '14', platform: 'linkedin', kind: 'text', awaiting: true, detail: 'ينتظر قرارك' }],
  journey: [
    monthJourney({ period: '2026-11', hasPlan: true, reviewed: true, items: 32, approved: 3, queued: 18, published: 7, failed: 1 }, TODAY),
    monthJourney({ period: '2026-12', hasPlan: false, reviewed: false, items: 0, approved: 0, queued: 0, published: 0, failed: 0 }, TODAY),
  ],
  ...over,
})
/** ‏النصُّ المرئيّ: بلا وسوم ولا سمات. */
const visible = (h: string): string => h.replace(/<[^>]*>/g, ' ')
const ISO = /\b\d{4}-\d{2}(-\d{2})?\b/

describe('D-474 · شهرُ الخطّة: التقويمُ أوّلًا والتواريخُ بلغة القارئ', () => {
  it('الشهرُ واليومُ بالعربيّة وأرقامٍ لاتينيّة', () => {
    expect(fmtMonth('2026-11')).toBe('نوفمبر 2026')
    expect(fmtMonthName('2026-10')).toBe('أكتوبر')
    expect(fmtDay('2026-11-10')).toBe('الثلاثاء 10 نوفمبر')
    expect(fmtMonth('x')).toBe('x')
  })

  it('لا تاريخَ ISO في النصّ المرئيّ، والروابطُ تبقى ISO', () => {
    for (const view of ['month', 'week', 'day'] as const) {
      const q = { ...parseCalQuery(new URLSearchParams('p=2026-11&v=' + view + '&d=2026-11-10'), TODAY, ['x']), view }
      const h = monthScreen(base({ cal: { q, items: [{ id: 'i1', due: '2026-11-10 09:00', platform: 'x', status: 'scheduled', title: 'بند', ready: false } as never], platforms: ['x'] } }))
      expect(visible(h)).not.toMatch(ISO)
      expect(h).toContain('p=2026-12')
    }
    const h = monthScreen(base())
    expect(visible(h)).not.toMatch(ISO)
    expect(h).toContain('‹ أكتوبر')
    expect(h).toContain('ديسمبر ›')
    expect(h).toContain('شهر نوفمبر 2026')
    expect(visible(monthScreen(base({ planId: null })))).not.toMatch(ISO)
  })

  it('التقويمُ قبل شريط الملاحظات، والملاحظاتُ شريطٌ واحدٌ مطويّ', () => {
    const h = monthScreen(base())
    const cal = h.indexOf('id="month-cal"')
    const notes = h.indexOf('id="month-notes"')
    expect(cal).toBeGreaterThan(0)
    expect(notes).toBeGreaterThan(cal)
    expect(h.match(/<details class="mt-3" id="month-notes">/g)).toHaveLength(1)
    expect(h).toMatch(/<summary>[^<]+ قبل الاعتماد · اعرض<\/summary>/)
    // ‏التحذيرُ والفرقُ والخططُ المستوردة داخل الشريط لا فوق التقويم
    for (const s of ['قبل الاعتماد', 'الفرق قبل الاعتماد', 'خطط مستوردة']) expect(h.lastIndexOf(s)).toBeGreaterThan(notes)
    // ‏ورحلةُ الشهرين في سطر الشهر قبل التقويم
    expect(h.indexOf('/panel/plan/month?p=2026-12')).toBeLessThan(cal)
    expect(h).not.toContain('رحلة الشهرين')
  })

  it('D-475 · عددُ الملاحظات بالعربيّة، ولا شريطَ إن لم تكن ملاحظة', () => {
    const clean = { planId: 'pl1', canFix: true, findings: [] }
    const zero = monthScreen(base({ checks: clean, diff: [], journey: [] }))
    expect(zero).not.toContain('<details')
    expect(zero).not.toContain('0 ملاحظات')
    expect(zero).toContain('خطط مستوردة')
    expect(monthScreen(base({ planId: null, journey: [] }))).not.toContain('<details')
    const one = monthScreen(base({ diff: [], journey: [] }))
    expect(one).toContain('<summary>ملاحظة واحدة قبل الاعتماد · اعرض</summary>')
    const two = monthScreen(base({ journey: [] }))
    expect(two).toContain('<summary>ملاحظتان قبل الاعتماد')
    const f = base().checks.findings[0]!
    const eleven = monthScreen(base({ checks: { ...clean, findings: Array(11).fill(f) }, diff: [], journey: [] }))
    expect(eleven).toContain('<summary>11 ملاحظةً قبل الاعتماد')
  })
})
