/** ‏خطّةُ الشهر تقويمًا (D-456): مصغَّراتٌ بكلمة الحال، ومنظارُ الشهر والأسبوع، و«+» هادئٌ في اليوم الفارغ — روابطُ بلا سكربت. */
import { describe, expect, it } from 'vitest'
import { calendar, planReviewScreen, PLAN_REVIEW_SCRIPT, reviewScriptTag } from './planReviewView'
import { assetAt, reviewScript } from '../../lib/ui/asset'

const items = [
  { sourceId: 's1', platform: 'linkedin', kind: 'text', angle: 'زاوية أولى', day: '2026-11-09', time: '06:00', why: 'ل' },
  { sourceId: 's1', platform: 'x', kind: 'text', angle: 'زاوية ثانية', day: '2026-11-17', time: '09:00', why: 'ل' },
]
const m = {
  plan: { id: 'pl1', week: '2026-11-08', plan: { rationale: '', items }, model: 'm', status: 'approved', createdAt: '2026-11-02 08:00:00', span: '2weeks',
    choices: { channels: ['linkedin', 'x'], cadence: {}, sources: 'all', ideas: [], assets: [], autoImage: true, imageStyle: 'illustration', startDay: '2026-11-08' } },
  version: 1, lockedAt: null, versions: [], gaps: { unwritten: 1, no_image: 0, pending: 1, clash: 0 },
  cards: [
    { index: 0, key: 'k0', item: items[0], post: { id: 'p0', status: 'draft', text: 'نصُّ المنشور الأوّل كما كتبه صدى', scheduledAt: null }, mediaId: null, gaps: ['pending'] },
    { index: 1, key: 'k1', item: items[1], post: null, mediaId: null, gaps: ['unwritten'] },
  ],
} as never
const now = new Date('2026-11-08T10:00:00Z')

describe('تقويمُ الخطّة (D-456)', () => {
  it('المصغَّرةُ بشعارها وساعتها وأوائل نصّها وكلمة حالها ظاهرةً', () => {
    const h = calendar(m, undefined, { zone: null, cardHref: () => '#' }, now).value
    expect(h).toMatch(/data-st="wait"[\s\S]*?<span class="rv-st">تنتظر<\/span><span class="rv-mini-t"[^>]*>نصُّ المنشور الأوّل/)
    expect(h).toContain('<span class="rv-st">يُكتب</span>')
  })
  it('اليومُ الفارغُ يحمل «+» إلى «أضف منشورًا» بيومه، والمشغولُ لا', () => {
    const h = calendar(m, undefined, { zone: null, cardHref: () => '#', addHref: (d) => '?add=' + d }, now).value
    expect(h).toContain('href="?add=2026-11-10"')
    expect(h).not.toContain('href="?add=2026-11-09"')
  })
  it('منظارُ الأسبوع سبعةُ أيّامٍ من أوّله', () => {
    const h = calendar(m, undefined, { zone: null, cardHref: () => '#', from: '2026-11-15' }, now).value
    expect((h.match(/data-day="/g) ?? []).length).toBe(7)
    expect(h).toContain('data-day="2026-11-17"')
    expect(h).not.toContain('data-day="2026-11-09"')
  })
  it('الشاشةُ: منظارٌ برابطين، والتصفيةُ تحفظه وتصفّي التقويم، و«+» يفتح الطيّةَ بيومه', () => {
    const wk = planReviewScreen(m, null, { week: '2', now, cal: 'week', filter: { only: 'x' } })
    expect(wk).toMatch(/<nav class="rv-calv"[^>]*><a href="\?w=2&amp;only=x">الشهر<\/a><a href="\?w=2&amp;only=x&amp;cal=week" aria-current="page">الأسبوع<\/a>/)
    expect(wk).toContain('<input type="hidden" name="cal" value="week">')
    expect(wk).not.toContain('data-key="k0"')
    const add = planReviewScreen(m, null, { week: '1', now, add: '2026-11-11' })
    expect(add).toMatch(/<details class="fold rv-add" id="rv-add" open>/)
    expect(add).toContain('name="day" value="2026-11-11"')
  })
  it('السكربتُ أصلٌ ببصمةٍ من «/a/» بـdefer وnonce، لا سطرٌ في الصفحة', () => {
    expect(reviewScriptTag('n')).toBe('<script defer nonce="n" src="' + reviewScript().path + '"></script>')
    expect(reviewScript().path).toMatch(/^\/a\/r\.[0-9a-f]+\.js$/)
    expect(assetAt(reviewScript().path)?.type).toContain('javascript')
    expect(assetAt(reviewScript().path)?.body.length).toBeGreaterThan(PLAN_REVIEW_SCRIPT.length / 2)
  })
})

describe('شريطُ الأسابيع والتقويمُ تحت التصفية (D-458)', () => {
  it('شريطُ الأسابيع يحفظ المنظارَ والتصفية', () => {
    const wk = planReviewScreen(m, null, { week: '1', now, cal: 'week', filter: { only: 'x' } })
    expect(wk).toContain('href="?w=2&amp;only=x&amp;cal=week"')
    expect(wk).toContain('href="?w=all&amp;only=x&amp;cal=week"')
  })
  it('يومٌ صفّت التصفيةُ منشوراتِه لا يُرسم فارغًا بـ«+»، ويقول عددَه وما ينتظر وما خُفي', () => {
    const h = calendar(m, undefined, { zone: null, cardHref: () => '#', addHref: (d) => '?add=' + d, kept: (c) => (c as { item: { platform: string } }).item.platform === 'x' }, now).value
    expect(h).not.toContain('href="?add=2026-11-09"')
    expect(h).not.toContain('data-key="k0"')
    expect(h).toMatch(/data-day="2026-11-09"[\s\S]*?1<i class="vh"> منشور، 1 تنتظر، 1 مخفيّة بالتصفية<\/i>/)
    expect(h).not.toMatch(/data-day="2026-11-09"[^]*?كلُّها مجدولة/)
  })
})
