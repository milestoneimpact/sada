/** نظرةُ الوكالة (D-463): أربعةُ أرقامٍ لكلّ عميلٍ من استعلامٍ واحد، مقصورةٌ على من يراه. */
import { describe, expect, it } from 'vitest'
import { fakeDb } from '../test/fakes'
import { agencyOverview, byNeed } from './agency'
import { runAs } from './access'

const NOW = new Date('2026-11-30T12:00:00Z')

function seed() {
  const db = fakeDb()
  db.raw.exec(`INSERT INTO orgs (id, name, kind) VALUES ('org_a', 'شركة أ', 'agency'), ('org_b', 'شركة ب', 'team')`)
  db.raw.exec(`INSERT INTO accounts (id, platform, kind, external_id, display_name) VALUES ('acc', 'linkedin', 'member', 'e', 'ع')`)
  const post = (id: string, org: string, status: string, at: string | null) => db.raw.exec(
    `INSERT INTO posts (id, platform, type, text, status, idempotency_key, org_id, scheduled_at, approved_by, approved_at, account_id)
     VALUES ('${id}', 'linkedin', 'text', 'ن', '${status}', 'k-${id}', '${org}', ${at === null ? 'NULL' : `'${at}'`},
       ${status === 'draft' ? 'NULL' : "'o'"}, ${status === 'draft' ? 'NULL' : "'2026-11-01 08:00:00'"}, ${status === 'draft' ? 'NULL' : "'acc'"})`)
  post('a1', 'org_a', 'draft', null)
  post('a2', 'org_a', 'draft', null)
  post('a3', 'org_a', 'queued', '2026-12-02T09:00:00Z')
  // ‏بعد سبعة أيّام: لا يُعدّ في الأسبوع
  post('a4', 'org_a', 'queued', '2026-12-09 09:00:00')
  post('b1', 'org_b', 'failed', '2026-11-20 09:00:00')
  post('b2', 'org_b', 'queued', '2026-12-01 10:00:00')
  db.raw.exec(`INSERT INTO plans (id, week_start, plan_json, model, org_id) VALUES ('pa', '2026-11-30', '{}', 'm', 'org_a'), ('pb', '2026-11-23', '{}', 'm', 'org_b'), ('pc', '2026-11-16', '{}', 'm', 'org_a')`)
  db.raw.exec(`INSERT INTO review_links (id, org_id, plan_id, token_hash, created_by, created_at, expires_at, revoked_at) VALUES
    ('la', 'org_a', 'pa', 'h1', 'owner', '2026-11-29 08:00:00', '2026-12-10T00:00:00.000Z', NULL),
    ('lb', 'org_b', 'pb', 'h2', 'owner', '2026-11-25 08:00:00', '2026-12-05T00:00:00.000Z', NULL),
    ('lc', 'org_a', 'pc', 'h3', 'owner', '2026-11-10 08:00:00', '2026-11-20T00:00:00.000Z', NULL)`)
  // ‏عميلُ ب ردّ، فلا ينتظر — وعميلُ أ لم يردّ، ورابطُه الثاني منتهٍ فلا يُعدّ
  db.raw.exec(`INSERT INTO review_verdicts (link_id, org_id, plan_id, item_key, verdict, at) VALUES ('lb', 'org_b', 'pb', 'k', 'approve', '2026-11-26 08:00:00')`)
  return db
}

describe('نظرةُ الوكالة (D-463)', () => {
  it('أربعةُ أرقامٍ لكلّ عميل', async () => {
    const rows = await agencyOverview(seed(), NOW)
    expect(rows.find((r) => r.id === 'org_a')).toMatchObject({ decide: 2, client: 1, week: 1, failed: 0 })
    expect(rows.find((r) => r.id === 'org_b')).toMatchObject({ decide: 0, client: 0, week: 1, failed: 1 })
  })

  it('باستعلامٍ واحدٍ مهما كثر العملاء', async () => {
    const db = seed()
    for (let i = 0; i < 30; i++) db.raw.exec(`INSERT INTO orgs (id, name, kind) VALUES ('org_${i}x', 'ش${i}', 'team')`)
    let n = 0
    const prepare = db.prepare.bind(db)
    const counted = Object.assign(Object.create(db) as typeof db, { prepare: (sql: string) => { n++; return prepare(sql) } })
    expect((await agencyOverview(counted, NOW)).length).toBeGreaterThan(30)
    expect(n).toBe(1)
  })

  it('موعدُ المنشور التالي لكلّ عميل (D-482)', async () => {
    const rows = await agencyOverview(seed(), NOW)
    expect(rows.find((r) => r.id === 'org_a')?.next).toBe('2026-12-02 09:00:00')
    expect(rows.find((r) => r.id === 'org_b')?.next).toBe('2026-12-01 10:00:00')
  })

  it('لا تذكر عميلًا لا يفتحه الزائر، ولا في أرقامها ولا في روابطها (D-482)', async () => {
    const { agencyScreen } = await import('../routes/ui/portfolioView')
    const mine = await runAs({ email: 'e@x.com', role: 'editor', orgs: ['org_a'] }, () => agencyOverview(seed(), NOW))
    const page = agencyScreen(mine, 'org_a', null, NOW)
    expect(page).not.toContain('org_b')
    expect(page).not.toContain('شركة ب')
    expect(page).toContain('name="next" value="/panel/feed?s=awaiting"')
    expect(page).toContain('name="next" value="/panel/feed?s=failed"')
    expect(page).toContain('data-next')
  })

  it('مقصورةٌ على شركات من يراها، والأحوجُ أوّلًا', async () => {
    const db = seed()
    const mine = await runAs({ email: 'v@x.com', role: 'viewer', orgs: ['org_b'] }, () => agencyOverview(db, NOW))
    expect(mine.map((r) => r.id)).toEqual(['org_b'])
    expect(byNeed(await agencyOverview(db, NOW)).map((r) => r.id).slice(0, 2)).toEqual(['org_a', 'org_b'])
  })

  it('ردٌّ بصيغة ISO صباحًا لا يُسقط رابطًا أُرسل ظهرَ اليوم نفسه (D-463)', async () => {
    const db = seed()
    db.raw.exec(`INSERT INTO review_links (id, org_id, plan_id, token_hash, created_by, created_at, expires_at, revoked_at) VALUES
      ('ld', 'org_b', 'pb', 'h4', 'owner', '2026-11-26 10:00:00', '2026-12-06T00:00:00.000Z', NULL)`)
    db.raw.exec(`UPDATE review_verdicts SET at = '2026-11-26T08:00:00.000Z' WHERE link_id = 'lb'`)
    const rows = await agencyOverview(db, NOW)
    expect(rows.find((r) => r.id === 'org_b')).toMatchObject({ client: 1 })
  })
})
