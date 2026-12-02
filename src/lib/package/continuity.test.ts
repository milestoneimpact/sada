import { describe, expect, it } from 'vitest'
import { briefMarkdown, continuityBrief, emptyDays, monthDays, tailGap, mentions, nextMonth, snapshotMonths, type PostResult } from './continuity'
import type { SnapshotEntry } from './diff'
import { readChain } from './layout'

const e = (item: string, platform: string, date: string, idea: string, time = '09:00'): SnapshotEntry =>
  ({ item, platform, date, time, format: 'نص', idea, text: 'نص', media: null, mediaName: null, problems: [] })
const r = (item: string, platform: string, status: string, hour: string | null, impressions: number | null, engagements: number | null): PostResult =>
  ({ item, platform, status, hour, impressions, engagements })

const chain = readChain(JSON.stringify({ series: [{ id: 'impact', name: 'سلسلة الأثر', episodes: 2 }, { id: 'faq', name: 'أسئلة' }] }))
const entries = [
  e('2026-12/01', 'x', '2026-12-01', '#impact الحلقة الأولى', '20:00'),
  e('2026-12/01', 'linkedin', '2026-12-01', '#impact الحلقة الأولى'),
  e('2026-12/02', 'x', '2026-12-08', 'سلسلة الأثر: الثانية', '20:00'),
  e('2026-12/03', 'x', '2026-12-15', 'فكرةٌ حرّة #impactful', '20:00'),
  e('2026-12/04', 'x', '2026-12-29', 'ما بعد الأثر: سؤالُ يناير', '21:00'),
  e('2026-11/01', 'x', '2026-11-30', 'نوفمبر'),
]

describe('D-491 · ملخّصُ الاستمرار', () => {
  it('الشهرُ التالي يعبر السنة، والأشهرُ الأحدثُ أوّلًا', () => {
    expect(nextMonth('2026-12')).toBe('2027-01')
    expect(nextMonth('2027-01')).toBe('2027-02')
    expect(snapshotMonths({ entries, copySha: null, planPath: null })).toEqual(['2026-12', '2026-11'])
    expect(snapshotMonths(null)).toEqual([])
  })

  it('السلسلةُ بمعرّفها كاملًا أو باسمها، لا ببادئته', () => {
    expect(mentions('#impact الحلقة', { id: 'impact', name: 'س' })).toBe(true)
    expect(mentions('#impactful', { id: 'impact', name: 'س' })).toBe(false)
    expect(mentions('سلسلة الأثر: ٢', { id: 'impact', name: 'سلسلة الأثر' })).toBe(true)
  })

  it('يحسب السلاسلَ والأنجحَ والمحمولَ والخيطَ من الشهر وحده', () => {
    const results = [
      r('2026-12/01', 'x', 'published', '20', 1000, 50),
      r('2026-12/01', 'linkedin', 'published', '09', 400, 40),
      r('2026-12/02', 'x', 'published', '20', 800, 8),
      r('2026-12/03', 'x', 'failed', '20', null, null),
    ]
    const b = continuityBrief({ from: '2026-12', entries, chain, results, assets: ['library/01-intro/b.png', 'library/01-intro/a.png'] })
    expect(b).toMatchObject({ from: '2026-12', next: '2027-01', total: 5, published: 3, perPlatform: { x: 4, linkedin: 1 } })
    expect(b.series).toEqual([
      { id: 'impact', name: 'سلسلة الأثر', planned: 2, inMonth: 2, published: 2 },
      { id: 'faq', name: 'أسئلة', planned: null, inMonth: 0, published: 0 },
    ])
    expect(b.unlinked).toBe(2)
    expect(b.top.map((t) => [t.item, t.platform])).toEqual([['01', 'linkedin'], ['01', 'x'], ['02', 'x']])
    expect(b.top[0]!.rate).toBeCloseTo(0.1)
    expect(b.carry.map((c) => [c.item, c.status])).toEqual([['03', 'failed'], ['04', 'none']])
    expect(b.openThread).toBe('ما بعد الأثر: سؤالُ يناير')
    expect(b.assets).toEqual(['library/01-intro/a.png', 'library/01-intro/b.png'])
  })

  it('الساعةُ لا تُقترح بلا ثلاثة منشوراتٍ مقيسةٍ فيها تعلو المتوسّط', () => {
    const few = continuityBrief({ from: '2026-12', entries, chain: null, results: [r('2026-12/01', 'x', 'published', '20', 100, 5)], assets: [] })
    expect(few.hours.find((h) => h.platform === 'x')).toMatchObject({ hour: null, sample: 1 })
    const many = [
      r('a', 'x', 'published', '20', 100, 10), r('b', 'x', 'published', '20', 100, 10), r('c', 'x', 'published', '20', 100, 10),
      r('d', 'x', 'published', '09', 100, 1), r('e', 'x', 'published', '09', 100, 1), r('f', 'x', 'published', '09', 100, 1),
    ]
    const h = continuityBrief({ from: '2026-12', entries, chain: null, results: many, assets: [] }).hours.find((x) => x.platform === 'x')!
    expect(h).toMatchObject({ hour: '20:00', sample: 3 })
    expect(h.rate!).toBeGreaterThan(h.avg!)
  })

  it('الملخّصُ نصًّا للوكيل: الأقسامُ كلّها، ولا شيءَ من شهرٍ آخر', () => {
    const md = briefMarkdown(continuityBrief({ from: '2026-12', entries, chain, results: [], assets: [] }))
    expect(md).toContain('# ملخّص الاستمرار: من 2026-12 إلى 2027-01')
    expect(md).toContain('`months/2027-01/`')
    for (const h of ['## السلاسل', '## الأنجح', '## الساعة', '## يُحمَل إلى الشهر القادم', '## أصولٌ جاهزة', '## الخيط المفتوح']) expect(md).toContain(h)
    expect(md).toContain('**سلسلة الأثر** (`#impact`): 2 في الشهر، نُشر 0 من 2 مخطّطة. اكتملت حلقاتها المخطّطة.')
    expect(md).not.toContain('نوفمبر')
  })
})

describe('D-495 · سياقُ الاستمرار في الكتابة', () => {
  it('الشهرُ السابق يعبر السنة، والسيناريو مقتطفٌ بسقفه', async () => {
    const { prevMonth, scriptExcerpt, ideaWithScript } = await import('./continuity')
    expect(prevMonth('2027-01')).toBe('2026-12')
    expect(prevMonth('2027-03')).toBe('2027-02')
    expect(scriptExcerpt('# العنوان\n\nسطرٌ أوّل\n## مشهد\nسطرٌ ثانٍ')).toBe('العنوان سطرٌ أوّل مشهد سطرٌ ثانٍ')
    expect(scriptExcerpt('ا'.repeat(900))).toHaveLength(600)
    expect(ideaWithScript('فكرة', undefined)).toBe('فكرة')
    expect(ideaWithScript('فكرة', 'مشهد')).toBe('فكرة — من سيناريو المادّة: مشهد')
  })

  it('يُلحق الخيطَ والسلاسلَ والأنجحَ بقواعد كلّ منصّة، ويبقي قواعدَ العميل أوّلًا، ويمرّ من rulesSection', async () => {
    const { continuityRules } = await import('./continuity')
    const { rulesSection } = await import('../plan/guidelines')
    const b = continuityBrief({ from: '2026-12', entries, chain, results: [r('2026-12/01', 'x', 'published', '20', 1000, 50)], assets: [] })
    const out = continuityRules({ X: [{ item: 'الطول', value: 'قصير' }] }, b, ['x', 'linkedin'])
    expect(out['X']!.map((x) => x.item)).toEqual(['الطول', 'الخيطُ المفتوح من 2026-12', 'السلسلة «سلسلة الأثر»', 'السلسلة «أسئلة»', 'الأنجحُ في 2026-12'])
    expect(out['linkedin']![0]!.item).toBe('الخيطُ المفتوح من 2026-12')
    const section = rulesSection(out, 'x')
    expect(section).toContain('- الطول: قصير')
    expect(section).toContain('فما يُكتب لها يكمل من الحلقة 3')
    expect(section).toContain('تفاعل 5.0٪')
    expect(continuityRules(null, continuityBrief({ from: '2026-12', entries: [], chain: null, results: [], assets: [] }), ['x'])).toEqual({})
  })
})

describe('فجوةُ آخر الشهر (D-498)', () => {
  it('أيّامُ الشهر بطوله، وفبراير الكبيسة', () => {
    expect(monthDays('2026-12')).toHaveLength(31)
    expect(monthDays('2028-02').at(-1)).toBe('2028-02-29')
  })
  it('خطّةٌ تنتهي 21 ديسمبر تترك 22 إلى 31: عشرةَ أيّام', () => {
    const rows = [{ date: '2026-12-02' }, { date: '2026-12-21' }, { date: '2026-11-30' }]
    expect(tailGap(rows, '2026-12')).toEqual({ from: '2026-12-22', to: '2026-12-31', days: 10 })
    expect(tailGap([...rows, { date: '2026-12-31' }], '2026-12')).toBeNull()
    expect(tailGap([], '2026-12')).toBeNull()
  })
  it('الأيّامُ الخالية داخل الشهر', () => {
    const rows = monthDays('2027-01').filter((d) => d !== '2027-01-05' && d !== '2027-01-20').map((date) => ({ date }))
    expect(emptyDays(rows, '2027-01')).toEqual(['2027-01-05', '2027-01-20'])
  })
  it('الملخّصُ يقول الفجوةَ ويحذّر من ملفٍّ جديد للشهر', () => {
    const md = briefMarkdown({ from: '2026-12', next: '2027-01', total: 0, perPlatform: {}, published: 0, series: [], unlinked: 0, top: [], hours: [], carry: [], assets: [], openThread: null, gap: { from: '2026-12-22', to: '2026-12-31', days: 10 }, problems: [] })
    expect(md).toContain('## أيّامٌ بلا خطّة')
    expect(md).toContain('في ملفّ 2026-12 نفسِه')
  })
})
