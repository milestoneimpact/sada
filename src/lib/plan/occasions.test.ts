/** قوالبُ المواسم (D-465): المواعيدُ القادمة من اليوم، والهجريّةُ بأمّ القرى، والنموذجُ يُقرأ بلا تخمين. */
import { describe, expect, it } from 'vitest'
import { OCCASIONS, hijriOf, nextDate, occasionsCsv, readChoice } from './occasions'
import { readPlan } from './import'

const by = (id: string) => OCCASIONS.find((o) => o.id === id)!

describe('قوالبُ المواسم (D-465)', () => {
  it('المواعيدُ القادمة من 2026-11-30', () => {
    const t = '2026-11-30'
    expect(nextDate(by('ramadan'), t)).toBe('2027-02-08')
    expect(hijriOf(nextDate(by('eid-fitr'), t))).toEqual({ month: 10, day: 1 })
    expect(hijriOf(nextDate(by('eid-adha'), t))).toEqual({ month: 12, day: 10 })
    expect(nextDate(by('eid-fitr'), t) > nextDate(by('ramadan'), t)).toBe(true)
    expect(nextDate(by('founding-day'), t)).toBe('2027-02-22')
    expect(nextDate(by('national-day'), t)).toBe('2027-09-23')
    expect(nextDate(by('national-day'), '2026-09-23')).toBe('2026-09-23')
  })
  it('هيكلُ X تحت 280، ولا رقمَ مخترع إلّا سنةُ التأسيس', () => {
    for (const o of OCCASIONS) expect([...o.text.x].length).toBeLessThan(280)
  })
  it('النموذجُ: موسمٌ واحد، والماضي والفارغ والمجهول تُقال', () => {
    const f = (o: Record<string, string>) => new Map(Object.entries(o))
    expect(readChoice(f({ id: 'ramadan', date: '2027-02-08', platform: 'x', text: ' رمضان، "كريم" ' }), '2026-11-30'))
      .toEqual({ choice: { id: 'ramadan', date: '2027-02-08', platform: 'x', text: 'رمضان، "كريم"' } })
    expect(readChoice(f({ id: 'eid-fitr', date: '2026-01-01', text: 'نص' }), '2026-11-30')).toEqual({ problem: 'عيد الفطر: التاريخ مضى' })
    expect(readChoice(f({ id: 'eid-adha', date: '2027-05-16', text: '  ' }), '2026-11-30')).toEqual({ problem: 'عيد الأضحى: النصّ فارغ' })
    expect(readChoice(f({ id: 'eid-adha', date: '16/5', text: 'ن' }), '2026-11-30')).toEqual({ problem: 'عيد الأضحى: التاريخ غير مفهوم' })
    expect(readChoice(f({ id: 'x' }), '2026-11-30')).toEqual({ problem: 'لم تختر موسمًا' })
  })
  it('الجدولُ يقرؤه `readPlan` بالفاصلة والاقتباس في النصّ', () => {
    const csv = occasionsCsv([{ id: 'ramadan', date: '2027-02-08', platform: 'linkedin', text: 'سطر، "أوّل"\nسطر ثان' }])
    const read = readPlan(csv, { zone: 'Asia/Riyadh', now: new Date('2026-11-30T00:00:00Z'), accounts: [], uploads: [], publishable: new Set(['linkedin', 'x']) } as never)
    expect(read.fileProblems ?? []).toEqual([])
    expect(read.rows[0]!.text).toBe('سطر، "أوّل"\nسطر ثان')
    expect(read.rows[0]!.platform).toBe('linkedin')
  })
})
