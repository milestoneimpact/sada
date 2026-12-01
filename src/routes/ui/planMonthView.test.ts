import { describe, expect, it } from 'vitest'
import { CAL_CELL_MAX, calClip, journeyPills, monthScreen, unifiedCalendar, type MonthScreenData } from './planMonthView'
import { occasionsIn } from '../../lib/plan/occasions'
import { readFileSync } from 'node:fs'
import type { CalItem } from '../../lib/plan/calendar'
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
    expect(h).toContain('› أكتوبر')
    expect(h).toContain('ديسمبر ‹')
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

describe('D-486 · خانةُ الشهر بطاقاتٌ، والأسهمُ بخطّ اليمين', () => {
  const q = parseCalQuery(new URLSearchParams('p=2026-11'), TODAY, ['x', 'linkedin'])
  const it5: CalItem[] = ['14:00', '09:00', '18:30', '11:15', '07:45'].map((t, i) => ({
    id: 'p' + String(i), platform: i % 2 === 0 ? 'linkedin' : 'x', due: '2026-11-10 ' + t, title: 'بند ' + String(i), status: 'scheduled', ready: false,
  }))
  const LONG = 'عنوانٌ طويلٌ جدًّا يتجاوز الثلاثين حرفًا بكثيرٍ لا شكّ فيه'
  const one: CalItem = { id: 'o', platform: 'x', due: '2026-11-12 08:05', title: LONG, status: 'awaiting', ready: true }
  const cell = (h: string, day: string): string => {
    const at = h.indexOf('d=' + day + '"')
    return h.slice(at, h.indexOf('</td>', at))
  }
  const m = unifiedCalendar({ q, items: [...it5, one], platforms: ['x', 'linkedin'], dailyCap: 5 })

  it('يومٌ بخمسة بنودٍ: ثلاثُ بطاقاتٍ بالوقت ثمّ «+2» إلى يومه', () => {
    const c = cell(m, '2026-11-10')
    expect(CAL_CELL_MAX).toBe(3)
    expect(c.match(/class="cal-post"/g)).toHaveLength(3)
    expect(c).toContain('>+2</a>')
    expect(c).toMatch(/class="cal-more" href="\/panel\/plan\/month\?v=day&amp;d=2026-11-10"/)
    // ‏مرتّبةٌ بالوقت: 07:45 ثمّ 09:00 ثمّ 11:15، و14:00 خارجَ الخانة
    const times = [...c.matchAll(/class="cal-t mono">(\d\d:\d\d)</g)].map((x) => x[1])
    expect(times).toEqual(['07:45', '09:00', '11:15'])
    expect(c).not.toContain('14:00')
    expect(c).toContain('class="cal-load"')
  })

  it('يومٌ ببندٍ واحد: وقتُه وأوّلُ ثلاثين حرفًا ونقطةُ الحال وشعارُ المنصّة', () => {
    const c = cell(m, '2026-11-12')
    expect(c).toContain('08:05')
    expect(c).toContain(calClip(LONG))
    expect(calClip(LONG)).toBe([...LONG].slice(0, 30).join('') + '…')
    expect(calClip('قصير')).toBe('قصير')
    expect(c).not.toContain(LONG)
    expect(c).toContain('class="dot tone-warn" role="img" aria-label="ينتظر الاعتماد"')
    expect(c).toContain('aria-label="X"')
    expect(c).toContain('<svg')
    expect(c).not.toContain('cal-more')
  })

  it('لا علاماتِ عدٍّ لكلّ منصّةٍ في الخانة', () => {
    expect(m).not.toMatch(/LinkedIn · حسابي \d/)
    expect(m).not.toMatch(/class="chip"/)
    expect(m).toContain('aria-label="LinkedIn · حسابي"')
  })

  it('الموسمُ شارةٌ في يومه، من OCCASIONS نفسِها', () => {
    const occ = occasionsIn('2026-09')
    expect(occ['2026-09-23']).toContain('اليوم الوطني السعودي')
    const q9 = parseCalQuery(new URLSearchParams('p=2026-09'), TODAY, ['x'])
    const h = unifiedCalendar({ q: q9, items: [], platforms: ['x'], dailyCap: 5, occasions: occ })
    expect(cell(h, '2026-09-23')).toContain('<span class="cal-occ">اليوم الوطني السعودي</span>')
    expect(cell(h, '2026-09-22')).not.toContain('cal-occ')
  })

  it('الأسهمُ: «› » قبل الشهر السابق، والأسبوعُ «› السابق» و«التالي ‹»', () => {
    const h = monthScreen(base())
    expect(h).toContain('› أكتوبر')
    expect(h).not.toContain('‹ أكتوبر')
    expect(h).toContain('ديسمبر ‹')
    const w = unifiedCalendar({ q: parseCalQuery(new URLSearchParams('v=week&d=2026-11-10'), TODAY, ['x']), items: it5, platforms: ['x'], dailyCap: 5 })
    expect(w).toContain('› السابق')
    expect(w).toContain('التالي ‹')
    expect(w).not.toContain('‹ السابق')
  })

  it('الشهرُ التالي بأصفاره كلّها زرٌّ «ضع خطّة ديسمبر» لا صفَّ أعداد', () => {
    const j = journeyPills(base().journey ?? [])
    expect(j).toContain('ضع خطّة ديسمبر')
    expect(j).toContain('href="/panel/plan/new"')
    expect(j).not.toContain('/panel/plan/month?p=2026-12')
    expect(j).toContain('/panel/plan/month?p=2026-11')
    // ‏وشهرٌ تالٍ فيه شيءٌ يبقى صفَّ أعداد
    const busy = monthJourney({ period: '2026-12', hasPlan: true, reviewed: false, items: 4, approved: 0, queued: 0, published: 0, failed: 0 }, TODAY)
    const j2 = journeyPills([base().journey![0]!, busy])
    expect(j2).not.toContain('ضع خطّة')
    expect(j2).toContain('/panel/plan/month?p=2026-12')
  })

  it('على الهاتف: الشعارُ والنقطةُ وحدَهما', () => {
    const narrow = readFileSync(new URL('./styles/11-narrow.ts', import.meta.url), 'utf8')
    expect(narrow).toContain('.cal-post .cal-t,.cal-post .cal-title{display:none}')
  })
})
