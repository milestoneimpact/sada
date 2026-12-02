import { describe, expect, it } from 'vitest'
import { classifyPath } from './classify'
import { mergeCopies } from './copy'
import { readChain, splitMonth } from './layout'
import { mergeMonthPlans, planFiles, planVersion, scopeToMonth, type PackagePlan } from './plan'

const plan = (rows: { item: string; date: string }[]): PackagePlan => ({
  entries: rows.map((r) => ({ ...r, platform: 'x', time: '20:00', idea: 'فكرة', format: 'نص', mediaHint: '' })),
  rules: null, days: rows.length, columns: [], problems: [],
})

describe('D-490 · بنيةُ سلسلة الشهور', () => {
  it('يفصل الشهرَ عن مساره، والقديمُ بلا شهر', () => {
    expect(splitMonth('months/2027-01/02-copy/copy-v1.md')).toEqual({ month: '2027-01', inner: '02-copy/copy-v1.md' })
    expect(splitMonth('02-copy/copy-v1.md')).toEqual({ month: null, inner: '02-copy/copy-v1.md' })
    expect(splitMonth('months/2027-13/02-copy/a.md').month).toBeNull()
  })

  it('يصنّف ما في الشهر كأنّه في الجذر، ورقمُ المادّة مقيَّدٌ بشهره', () => {
    expect(classifyPath('months/2027-01/04-media/06-impact/06-impact-v2-dark-sound-1080x1080.mp4'))
      .toMatchObject({ role: 'media', itemNo: '2027-01/06', variant: 'dark', version: 2, hasSound: true })
    expect(classifyPath('04-media/06-impact/06-impact-v2-dark-sound-1080x1080.mp4')).toMatchObject({ role: 'media', itemNo: '06' })
    expect(classifyPath('months/2027-01/03-scripts/06-impact-v1.md')).toMatchObject({ role: 'script', itemNo: '2027-01/06' })
    expect(classifyPath('months/2027-01/02-copy/copy-v1.md').role).toBe('copy')
    expect(classifyPath('months/2027-01/04-media/engine/x.mp4').role).toBe('ignored')
  })

  it('قالبُ الشهر في مجلّده وحده، والمتداخلُ لا يُقرأ', () => {
    expect(classifyPath('months/2027-01/plans/2027-01.md').role).toBe('plan')
    expect(classifyPath('months/2027-01/plans/2027-02.md').role).toBe('ignored')
    expect(classifyPath('months/2027-01/months/2027-02/plans/2027-02.md').role).toBe('ignored')
    expect(planFiles(['months/2027-01/plans/2027-02.md', 'months/2027-01/plans/2027-01.md', '01-plan/p-v3.xlsx']))
      .toEqual(['months/2027-01/plans/2027-01.md', '01-plan/p-v3.xlsx'])
  })

  it('المكتبةُ وسيطةٌ مشتركةٌ برقم «lib/NN»، وما لا يُسمّى يُترك', () => {
    expect(classifyPath('library/01-intro/01-intro-v1-light-cover.png')).toMatchObject({ role: 'cover', itemNo: 'lib/01', variant: 'light' })
    expect(classifyPath('library/notes.md').role).toBe('ignored')
  })

  it('ملفُّ الشهر يغلب ملفَّ الجذر لشهره، ولا يمسّ شهرًا غيرَه', () => {
    expect(planVersion('months/2027-01/01-plan/p-v1.xlsx')).toBeGreaterThan(planVersion('plans/2027-01.md'))
    const root = { path: '01-plan/p-v9.xlsx', plan: plan([{ item: '06', date: '2026-12-06' }, { item: '06', date: '2027-01-06' }]) }
    const jan = { path: 'months/2027-01/01-plan/p-v1.xlsx', plan: scopeToMonth(plan([{ item: '06', date: '2027-01-06' }, { item: '07', date: '2027-02-01' }]), 'months/2027-01/01-plan/p-v1.xlsx') }
    expect(jan.plan.entries.map((e) => e.item)).toEqual(['2027-01/06'])
    expect(jan.plan.problems.join()).toContain('خارج شهر مجلّده 2027-01')
    const m = mergeMonthPlans([root, jan])
    expect(m.files).toEqual({ '2026-12': '01-plan/p-v9.xlsx', '2027-01': 'months/2027-01/01-plan/p-v1.xlsx' })
  })

  it('نصوصُ الشهر لمادّة شهرها: «06» ديسمبر لا تكتب فوق «06» يناير', () => {
    const md = (t: string): string => `## 06 — عنوان\n\n**X**\n\n${t}\n`
    const c = mergeCopies([{ path: '02-copy/copy-v1.md', md: md('ديسمبر') }, { path: 'months/2027-01/02-copy/copy-v1.md', md: md('يناير') }])
    expect(c.items.get('06')?.x?.text).toContain('ديسمبر')
    expect(c.items.get('2027-01/06')?.x?.text).toContain('يناير')
  })

  it('يقرأ عقدَ السلسلة، ويقول ما لا يُفهم ولا يرمي', () => {
    const ok = readChain(JSON.stringify({ format: 'sada-chain/1', series: [{ id: 'impact', name: 'سلسلة الأثر', episodes: 8 }], pillars: [{ id: 'teach', name: 'تعليم', share: 0.4 }] }))
    expect(ok).toEqual({ series: [{ id: 'impact', name: 'سلسلة الأثر', episodes: 8 }], pillars: [{ id: 'teach', name: 'تعليم', share: 0.4 }], problems: [] })
    expect(readChain('{').problems).toEqual(['chain.json: ليس JSON صالحًا'])
    const bad = readChain(JSON.stringify({ series: [{ id: 'A B', name: 'x' }, { id: 'a', name: 'أ', episodes: 0 }, { id: 'a', name: 'ب' }], pillars: [{ id: 'p', name: 'ب', share: 0.7 }, { id: 'q', name: 'ج', share: 0.6 }] }))
    expect(bad.series.map((s) => s.id)).toEqual(['a'])
    expect(bad.problems.join('\n')).toMatch(/المعرّف «A B»[\s\S]*الحلقات[\s\S]*مكرّر[\s\S]*130٪/)
  })
})
