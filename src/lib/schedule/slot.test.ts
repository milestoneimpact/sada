/** ‏‏«أقرب موعد فارغ» بإيقاع العميل (D-464). */
import { describe, expect, it } from 'vitest'
import { gapHours, nextFreeSlot, slotPreset } from './slot'
import { presetAt } from '../time/local'

const NOW = new Date('2026-11-30T05:00:00Z') // ‏8:00 ص بالرياض

describe('أقرب موعد فارغ (D-464)', () => {
  it('الفاصلُ من الإيقاع الأسبوعيّ، وصفرٌ منشورٌ في اليوم', () => {
    expect(gapHours(3)).toBe(56)
    expect(gapHours(7)).toBe(24)
    expect(gapHours(0)).toBe(24)
  })

  it('بلا مجدولٍ: اليومَ التاسعةَ بتوقيت المالك', () => {
    expect(nextFreeSlot({ now: NOW, zone: 'Asia/Riyadh', perWeek: 3, taken: [] })?.toISOString()).toBe('2026-11-30T06:00:00.000Z')
  })

  it('يتخطّى ما يقرب من مجدولٍ بأقلَّ من الفاصل', () => {
    const taken = [new Date('2026-11-30T06:00:00Z')]
    // ‏ثلاثةٌ في الأسبوع: 56 ساعة — فالثلاثاء لا يكفي، والأربعاء 9:00 ص
    expect(nextFreeSlot({ now: NOW, zone: 'Asia/Riyadh', perWeek: 3, taken })?.toISOString()).toBe('2026-12-03T06:00:00.000Z')
    expect(nextFreeSlot({ now: NOW, zone: 'Asia/Riyadh', perWeek: 7, taken })?.toISOString()).toBe('2026-12-01T06:00:00.000Z')
  })

  it('وساعةُ الذروة تغلب التاسعة، وما مضى اليومَ إلى الغد', () => {
    const late = new Date('2026-11-30T15:00:00Z')
    expect(nextFreeSlot({ now: late, zone: 'Asia/Riyadh', perWeek: 7, taken: [], hour: 20 })?.toISOString()).toBe('2026-11-30T17:00:00.000Z')
    expect(nextFreeSlot({ now: late, zone: 'Asia/Riyadh', perWeek: 7, taken: [] })?.toISOString()).toBe('2026-12-01T06:00:00.000Z')
  })

  it('زرُّه يُقرأ على الخادم لحظتَه نفسَها، ولا يُقبل ماضيًا', () => {
    const at = new Date('2026-12-03T06:00:00Z')
    expect(presetAt(slotPreset(at), NOW, 'Asia/Riyadh')?.toISOString()).toBe(at.toISOString())
    expect(presetAt(slotPreset(new Date('2026-11-30T05:05:00Z')), NOW, 'Asia/Riyadh')).toBeNull()
  })
})
