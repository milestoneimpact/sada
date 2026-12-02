import { describe, expect, it } from 'vitest'
import { chainChecks, normText, pastPosts } from './chainChecks'
import { fakeDb } from '../../test/fakes'
import type { SnapshotEntry } from './diff'
import { readChain } from './layout'
import { RULE_LABEL } from '../plan/checks'

const row = (item: string, date: string, text: string, idea = 'فكرة', platform = 'x'): SnapshotEntry =>
  ({ item, platform, date, time: '20:00', format: 'نص', idea, text, media: null, mediaName: null, problems: [] })
const LONG = 'الأثرُ يبدأ من سؤالٍ صغير، ثمّ يكبر حين نعمل عليه معًا.'

describe('D-493 · فحصُ السلسلة عبر الشهور', () => {
  it('التطبيعُ يتجاوز التشكيلَ والهمزاتِ والروابطَ والعلامات', () => {
    expect(normText('الأثرُ  يبدأ! https://x.co/a')).toBe(normText('الاثر يبدا'))
  })

  it('نصٌّ نُشر على المنصّة نفسِها خلال تسعين يومًا يُحذَّر منه، لا خارجها ولا على منصّةٍ أخرى ولا معلَنًا «إعادة»', () => {
    const past = [{ platform: 'x', day: '2026-11-10', text: LONG }, { platform: 'linkedin', day: '2027-01-01', text: LONG }]
    const f = chainChecks({ rows: [
      row('2027-01/01', '2027-01-05', 'الأثرُ يبدأ من سؤالٍ صغيرٍ، ثمّ يكبرُ حين نعملُ عليه معاً!'),
      row('2027-01/02', '2027-03-01', LONG),
      row('2027-01/03', '2027-01-06', LONG, 'إعادة لأنجح منشور'),
      row('2027-01/04', '2027-01-07', 'قصير'),
    ], past: [...past, { platform: 'x', day: '2026-11-10', text: 'قصير' }], chain: null })
    expect(f).toHaveLength(1)
    expect(f[0]).toMatchObject({ rule: 'repeat_90', severity: 'warn', keys: ['2027-01-05|2027-01/01|x'], fix: 'edit' })
    expect(f[0]!.message).toContain('قبل 56 يومًا')
    expect(RULE_LABEL.repeat_90).toBe('تكرار خلال 90 يومًا')
  })

  it('السلسلةُ تُحذَّر حين تتجاوز حلقاتُها ما في العقد، ومادّةٌ على منصّتين حلقةٌ واحدة', () => {
    const chain = readChain(JSON.stringify({ series: [{ id: 'impact', name: 'سلسلة الأثر', episodes: 3 }, { id: 'open', name: 'مفتوحة' }] }))
    const past = [{ platform: 'x', day: '2026-12-01', text: '#impact ١' }, { platform: 'linkedin', day: '2026-12-01', text: '#impact ١' }, { platform: 'x', day: '2026-12-08', text: 'سلسلة الأثر ٢' }]
    const ok = chainChecks({ rows: [row('2027-01/01', '2027-01-05', 'نص', '#impact ٣'), row('2027-01/01', '2027-01-05', 'نص', '#impact ٣', 'linkedin')], past, chain })
    expect(ok).toEqual([])
    const over = chainChecks({ rows: [row('2027-01/01', '2027-01-05', 'نص', '#impact ٣'), row('2027-01/02', '2027-01-12', 'نص', '#impact ٤'), row('2027-01/03', '2027-01-13', 'نص', '#open')], past, chain })
    expect(over).toHaveLength(1)
    expect(over[0]).toMatchObject({ rule: 'series_over', keys: ['2027-01-05|2027-01/01|x', '2027-01-12|2027-01/02|x'] })
    expect(over[0]!.message).toContain('مخطّطةٌ 3 حلقات، وهذه النسخة تبلغ بها 4')
  })

  it('التاريخُ بمنظّمته، في التسعين يومًا، وبلا أشهر النسخة نفسِها ولا المسوّدات', async () => {
    const db = fakeDb()
    db.raw.exec(`INSERT INTO accounts (id, platform, kind, external_id, display_name, status) VALUES ('acc-x', 'x', 'member', 'e1', 'صدى', 'active')`)
    const post = (id: string, org: string, status: string, due: string, period: string | null): void => {
      db.raw.prepare(`INSERT INTO posts (id, platform, type, text, status, idempotency_key, org_id, package_item_no, copy_origin, package_due, package_period, approved_at, account_id, scheduled_at)
        VALUES (?, 'x', 'text', ?, ?, ?, ?, '01', 'package', ?, ?, ?, 'acc-x', ?)`).run(id, 'نص ' + id, status, 'k:' + id, org, due, period, status === 'draft' ? null : '2026-11-01 00:00', due.replace(' ', 'T') + ':00Z')
    }
    post('in', 'org_owner', 'published', '2026-11-20 20:00', '2026-11')
    post('old', 'org_owner', 'published', '2026-09-01 20:00', '2026-09')
    post('self', 'org_owner', 'queued', '2027-01-02 20:00', '2027-01')
    post('draft', 'org_owner', 'draft', '2026-12-20 20:00', '2026-12')
    post('other', 'org_other', 'published', '2026-12-20 20:00', '2026-12')
    const got = await pastPosts(db, 'org_owner', [row('2027-01/01', '2027-01-05', 'x')])
    expect(got).toEqual([{ platform: 'x', day: '2026-11-20', text: 'نص in' }])
  })
})
