/** ‏‏D-483 · رقمُ «مجدولٌ هذا الأسبوع» يفتح قائمةً بحدّه نفسِه — بلا ساعة حائط (D-467). */
import { describe, expect, it } from 'vitest'
import { feedScreen, parseFeedFilter, FEED_WEEK_DAYS } from './feedView'
import { agencyScreen } from './portfolioView'
import { WEEK_DAYS, type AgencyRow } from '../../lib/agency'
import type { FeedCard, FeedModel } from '../../lib/feed'

const NOW = new Date('2026-11-30T12:00:00Z')
const id = (n: number) => '0a1b2c3d-000' + n + '-4000-8000-00000000000' + n
function card(n: number, status: string, at: string): FeedCard {
  return { id: id(n), kind: 'post', platform: 'linkedin', status, text: 'نصّ', at, local: null, planId: null, media: null, metrics: null,
    warning: null, edited: false, correction: null } as unknown as FeedCard
}
const model = (cards: FeedCard[]) => ({ upcoming: cards, past: [], counts: { published: 0, queued: 3, awaiting: 0, writing: 0 }, plan: null,
  awaitingIds: [], window: { from: '2026-10-01', to: '2026-11-30', older: null } }) as unknown as FeedModel

describe('D-483 · «مجدولٌ هذا الأسبوع»', () => {
  it('رقمُ الوكالة يفتح `?s=week` لا كلَّ المجدول', () => {
    const row = { id: 'org_a', name: 'أ', demo: false, decide: 0, client: 0, week: 2, failed: 0, next: null } as unknown as AgencyRow
    const page = agencyScreen([row], 'org_a', null, NOW)
    expect(page).toContain('name="next" value="/panel/feed?s=week"')
    expect(page).not.toContain('name="next" value="/panel/feed?s=queued"')
  })

  it('`?s=week` يرسم المجدولَ في السبعة أيّام القادمة وحدَه', () => {
    expect(parseFeedFilter('week')).toBe('week')
    expect(FEED_WEEK_DAYS).toBe(WEEK_DAYS)
    const html = feedScreen({ model: model([
      card(1, 'queued', '2026-12-02 09:00:00'), card(2, 'queued', '2026-12-07 11:59:00'),
      card(3, 'queued', '2026-12-07 12:00:00'), card(4, 'queued', '2026-12-25 09:00:00'), card(5, 'draft', '2026-12-01 09:00:00'),
    ]), zone: 'UTC', now: NOW, role: 'owner', filter: 'week' })
    expect(html).toContain('id="f-' + id(1) + '"')
    expect(html).toContain('id="f-' + id(2) + '"')
    for (const n of [3, 4, 5]) expect(html).not.toContain('id="f-' + id(n) + '"')
  })
})
