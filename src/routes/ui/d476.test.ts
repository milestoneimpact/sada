/** ‏‏D-476 · كثافةُ جدول النشر ومنشوراتٍ جديدة على الهاتف — بلا ساعة حائط (D-467). */
import { describe, expect, it } from 'vitest'
import { feedScreen } from './feedView'
import { newScreen } from './newView'
import { deskQueue } from './sections/desk'
import { STYLE } from './styles'
import { sheet } from '../../test/css'
import { below } from './tokens'
import { fabNew } from '../panelView'
import type { DraftRow } from '../../lib/draft/store'
import type { FeedCard, FeedModel } from '../../lib/feed'

const NOW = new Date('2026-11-26T08:00:00Z')
const Q = '0a1b2c3d-0001-4000-8000-000000000001'
const F = '0a1b2c3d-0002-4000-8000-000000000002'

function card(id: string, status: string, at: string): FeedCard {
  return { id, kind: 'post', platform: 'linkedin', status, text: 'نصّ', at, local: null, planId: null, media: null, metrics: null,
    warning: null, edited: false, correction: null } as unknown as FeedCard
}
function model(cards: FeedCard[]): FeedModel {
  return { upcoming: cards, past: [], counts: { published: 0, queued: 1, awaiting: 0, writing: 0 }, plan: null,
    awaitingIds: [], window: { from: '2026-10-01', to: '2026-11-26', older: null } } as unknown as FeedModel
}
const css = sheet(STYLE)

describe('D-476 · جدولُ النشر', () => {
  const html = feedScreen({ model: model([card(Q, 'queued', '2026-11-28 06:00:00'), card(F, 'failed', '2026-11-29 06:00:00')]), zone: 'Asia/Riyadh', now: NOW, role: 'owner' })
  const queued = html.slice(html.indexOf('id="f-' + Q + '"'))

  it('المجدولةُ: لا نموذجَ نقلٍ خارج «أجّل ▾»', () => {
    const li = queued.slice(0, queued.indexOf('</li>'))
    expect(li).toMatch(/<details class="menu" data-fd-later>/)
    expect(li).toContain('أجّل')
    const outside = li.replace(/<details class="menu" data-fd-later>[\s\S]*?<\/details>/, '')
    expect(outside).not.toContain('/panel/drafts/reschedule')
    expect(li).toContain('/panel/drafts/reschedule')
  })

  it('الفاشلةُ أوّلًا في «ما سيُنشر» وبصنف الخطر', () => {
    expect(html.indexOf('id="f-' + F + '"')).toBeLessThan(html.indexOf('id="f-' + Q + '"'))
    expect(html).toMatch(new RegExp('class="[^"]*fd-failed[^"]*" id="f-' + F + '"'))
    expect(css.rule('.fd-card.fd-failed')['border-inline-start']).toBe('var(--stripe) solid var(--bad)')
  })

  it('الشرائحُ شبكةٌ من عمودين على الهاتف، والتسميةُ 13px، و«main» فوق الشريط', () => {
    const narrow = `@media${below('md')}`
    expect(css.rule('.fd-chips ul', narrow)).toMatchObject({ display: 'grid', 'grid-template-columns': 'repeat(2,1fr)', gap: 'var(--s-2)' })
    expect(css.rule('.fd-chip span', narrow)['font-size']).toBe('var(--t-caption)')
    expect(css.rule('body:has(nav.tabs) main', narrow)['padding-bottom']).toBe('calc(var(--s-16) + var(--safe-b))')
  })
})

describe('D-476 · صفُّ البتّ ومنشوراتٌ جديدة', () => {
  it('«اعتمد» بعرض الصفّ وموعدُه تحته، و«عدّل» و«ارفض» صفٌّ ثانويّ', () => {
    const row = { id: 'w', status: 'draft', platform: 'linkedin', accountName: null, text: 'نصّ', createdAt: '2026-10-15 09:00:00', scheduledAt: null } as unknown as DraftRow
    const h = deskQueue([row], NOW, [{ id: 'a1', platform: 'linkedin', label: 'عمر · LinkedIn' }], [])
    expect(h).toMatch(/<form class="desk-decide"[\s\S]*?class="btn btn-primary"[^>]*aria-describedby="at-w"><span>اعتمد<\/span><\/button>\s*<small class="desk-at" id="at-w">غدًا/)
    const more = h.slice(h.indexOf('class="desk-more"'))
    expect(more).toContain('عدّل')
    expect(more).toContain('value="reject"')
  })

  it('بطاقاتُ الطرق: سطرٌ وشارةُ كلفة و«كيف يعمل»، وروابطُ القوالب أزرارٌ هادئة', () => {
    const h = newScreen({ hasPackage: false })
    expect(h.match(/<details class="nw-how">/g)).toHaveLength(3)
    expect(h).toMatch(/data-paid="yes">[\s\S]*?مدفوع<\/span>/)
    expect(h).toMatch(/data-paid="no">[\s\S]*?مجاني<\/span>/)
    expect(h).not.toMatch(/<a class="tap" href="\/panel\/plan\/month-template/)
    expect(h).toMatch(/class="btn btn-ghost[^"]*"[^>]*href="\/panel\/plan\/month-template/)
  })
})

describe('D-477 · العائمُ بابُ كتابة، فلمن يكتب وحدَه', () => {
  it('لا يُرسم للقارئ، ويُرسم للمحرّر والمالك ولصفحةٍ بلا دور', () => {
    expect(fabNew('viewer')).toBe('')
    expect(fabNew('editor')).toContain('<details class="fab">')
    expect(fabNew('owner')).toContain('/panel#idea')
    expect(fabNew(undefined)).toContain('<details class="fab">')
  })
})
