import { describe, expect, it } from 'vitest'
import { buildFiles, checkBuild, engineItem, monthPrompt, sceneText, type MonthBuild } from './monthBuild'
import { monthDays } from './continuity'

const item = { n: '27', fw: 'm' as const, slug: 'portfolio-review', title: 'مراجعة المحفظة', script: ['افتتاح', 'الشعار'],
  scenes: [{ d: 5, mid: 'لكلّ مبادرةٍ<br>قرارٌ <span class="g">واحد</span>' }, { d: 6, row: [['استمرار', 'الدليل معها'], ['إيقاف', 'لم تعد تخدم']] as [string, string][] }, { d: 3.5, logo: true }] }
const full = (period: string): MonthBuild => ({
  theme: 'من الفكرة إلى الممارسة', items: [item],
  rows: monthDays(period).map((date, k) => ({ date, time: '20:00', platform: 'x' as const, text: `منشورُ اليوم ${k + 1}: فكرةٌ واحدة.`, item: k === 2 ? '27' : null, kind: 'نص' })),
})

describe('بناءُ الشهر (D-500)', () => {
  it('شهرٌ كاملٌ سليم لا ملحوظةَ فيه، والملفّاتُ في مواضعها', () => {
    const b = full('2027-02')
    expect(checkBuild(b, '2027-02')).toEqual([])
    const f = buildFiles(b, '2027-02')
    expect(Object.keys(f).sort()).toEqual(['04-media/engine/items/27.js', 'months/2027-02/03-scripts/27-portfolio-review-v1.md', 'months/2027-02/README.md', 'months/2027-02/plans/2027-02.md'])
    expect(f['months/2027-02/plans/2027-02.md']).toContain('months/2027-02/04-media/27-portfolio-review/27-portfolio-review-v1-dark-1080x1080.mp4')
  })
  it('يومٌ ناقص، وسعر، ومادّةٌ غائبة، ومفتاحُ مشهدٍ غريب: كلُّها تُقال', () => {
    const b = full('2027-02')
    const bad: MonthBuild = { ...b, rows: [...b.rows.filter((r) => r.date !== '2027-02-10').map((r) => (r.date === '2027-02-05' ? { ...r, text: 'الاشتراك بـ 500 ريال', item: '99' } : r))],
      items: [{ ...item, scenes: [{ d: 5, mid: 'x', html: '<script>' } as never, { d: 6, logo: true }] }] }
    const out = checkBuild(bad, '2027-02').join('\n')
    expect(out).toContain('يومًا بلا منشور: 10')
    expect(out).toContain('سعرٌ أو خصم')
    expect(out).toContain('المادّة 99')
    expect(out).toContain('«html»')
  })
  it('نصُّ المشهد لا يحمل إلّا <br> و<span class="g">', () => {
    expect(sceneText('أ<br>ب <span class="g">ج</span>')).toBe('أ<br>ب <span class="g">ج</span>')
    expect(sceneText('<img src=x onerror=alert(1)>')).toBe('&lt;img src=x onerror=alert(1)&gt;')
    expect(engineItem(item, 30)).toMatch(/^window\.ITEM=\{"n":"27","of":"30","fw":"m"/)
  })
  it('الطلبُ يحمل الملخّصَ والممنوعات ولا يحمل رمزًا', () => {
    const p = monthPrompt({ period: '2027-02', brief: '# ملخّص', guidelines: 'الوقت: 20:00', recent: ['نصٌّ قديم'], firstItem: 27, platforms: ['x', 'linkedin'], note: '' })
    expect(p.system).toContain('لا أسعار')
    expect(p.user).toContain('تبدأ من 27')
    expect(p.user).toContain('- نصٌّ قديم')
  })
})
