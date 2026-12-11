/**
 * ‏«انشر على الصفحة أيضًا» (D-513): توأمٌ على الصفحة لكلّ منشور LinkedIn شخصيٍّ جديد — بمفتاحه، يتبع قرارَ أصله،
 * ‏ويُجدوَل معه ولا يمسكه، ولا يراه العميلُ بطاقةً ثانية.
 */
import { beforeEach, describe, expect, it } from 'vitest'
import { fakeDb, type FakeDb } from '../test/fakes'
import { applyUpcoming, ensureTwin, pageOfKey, readAlsoPage, syncTwins, writeAlsoPage } from './alsoPage'
import { applyPlan, readPlan, type PlanFacts } from './plan/import'
import { seatPlan } from './plan/seat'
import { decide, saveText } from './draft/store'
import { clearForDispatch, reschedulePost, restoreSchedule, schedulePost, undoSchedule, unschedule } from './schedule/job'
import { createLink, findLink, recordVerdict } from './clientReview'
import { writeClientOptions } from './clientOptions'
import { reviewModel } from './plan/review'
import { planForId } from './plan/job'
import { alsoPageBlock } from '../routes/ui/platformView'
import { alsoPageField } from '../routes/ui/sections/editor'

const NOW = new Date('2098-12-20T10:00:00Z')
const ORG = 'org_owner'
let db: FakeDb

const rows = (sql: string): Record<string, unknown>[] => db.raw.prepare(sql).all() as Record<string, unknown>[]
const one = (sql: string): Record<string, unknown> => db.raw.prepare(sql).get() as Record<string, unknown>

function seedAccounts(scopes = 'w_organization_social r_organization_social'): void {
  db.raw.exec(`INSERT INTO accounts (id, platform, kind, external_id, display_name, status) VALUES
    ('me', 'linkedin', 'member', 'e1', 'عمر', 'active'),
    ('pg', 'linkedin', 'org', '111', 'بصيرة', 'active')`)
  db.raw.prepare(`INSERT INTO tokens (account_id, access_enc, access_iv, expires_at, scopes, org_id) VALUES ('me', 'x', 'x', '2099-12-01 00:00:00', 'w_member_social', 'org_owner'), ('pg', 'x', 'x', '2099-12-01 00:00:00', ?, 'org_owner')`).run(scopes)
}

const facts = (): PlanFacts => ({
  accounts: [{ id: 'me', platform: 'linkedin', kind: 'member', displayName: 'عمر', status: 'active', createdAt: '2098-01-01 00:00:00', expiresAt: '2099-12-01 00:00:00' }],
  uploads: [], now: NOW, zone: 'Asia/Riyadh', publishable: new Set(['linkedin', 'x']),
})

beforeEach(() => {
  db = fakeDb()
})

describe('الإعداد', () => {
  it('لا يُكتب لصفحةٍ غير مربوطة، ويُقرأ بعد الحفظ، ويُطفأ', async () => {
    seedAccounts()
    expect(await readAlsoPage(db, ORG)).toBeNull()
    expect(await writeAlsoPage(db, ORG, 'غريب', 'o')).toMatchObject({ ok: false })
    expect(await writeAlsoPage(db, ORG, 'pg', 'o')).toEqual({ ok: true })
    expect(await readAlsoPage(db, ORG)).toBe('pg')
    await writeAlsoPage(db, ORG, null, 'o')
    expect(await readAlsoPage(db, ORG)).toBeNull()
  })

  it('يُخفى بلا صفحةٍ مربوطة (تلميحٌ لا مفتاح)، ويظهر باختيارها، وصفحتان تُختار إحداهما', () => {
    const none = alsoPageBlock({ pages: [], selected: null })
    expect(none).toContain('اربطها أوّلًا')
    expect(none).not.toContain('<form')
    const single = alsoPageBlock({ pages: [{ id: 'pg', name: 'بصيرة' }], selected: 'pg' })
    expect(single).toContain('action="/panel/channels/also-page"')
    expect(single).toContain('طبّقه على المنشورات المجدولة القادمة')
    const two = alsoPageBlock({ pages: [{ id: 'a', name: 'أ' }, { id: 'b', name: 'ب' }], selected: null })
    expect(two.match(/<option/g)).toHaveLength(3)
    expect(two).toContain('<option value="" selected>')
    expect(two).not.toContain('طبّقه')
  })

  it('مربّعُ المحرّر يتبع الإعداد ويُعرض معه حقلُ «عُرض»', () => {
    expect(alsoPageField({ alsoPage: null })).toBe('')
    const on = alsoPageField({ alsoPage: { name: 'بصيرة', checked: true } })
    expect(on).toContain('وعلى الصفحة أيضًا')
    expect(on).toContain(' checked')
    expect(on).toContain('name="also_page_shown"')
    expect(alsoPageField({ alsoPage: { name: 'بصيرة', checked: false } })).not.toContain(' checked')
  })
})

describe('التوأمُ من الخطّة المستورَدة', () => {
  it('الملفُّ المجدوَل: أصلٌ وتوأمٌ بمفتاحين، ويُجدوَلان بالموعد نفسِه — وإعادةُ الملفّ لا تكرّر', async () => {
    seedAccounts()
    await writeAlsoPage(db, ORG, 'pg', 'o')
    const read = readPlan('date,time,platform,text\n2099-01-12,09:30,linkedin,أوّل\n', facts())
    expect((await applyPlan(db, ORG, read.rows, 'o', NOW))[0]).toMatchObject({ result: 'scheduled' })
    const all = rows("SELECT idempotency_key, status, account_id, scheduled_at, text FROM posts ORDER BY length(idempotency_key)")
    expect(all).toHaveLength(2)
    expect(all[1]!.idempotency_key).toBe(`${String(all[0]!.idempotency_key)}:dest:pg`)
    expect(all.map((r) => [r.status, r.account_id, r.scheduled_at, r.text])).toEqual([
      ['queued', 'me', '2099-01-12 06:30:00', 'أوّل'], ['queued', 'pg', '2099-01-12 06:30:00', 'أوّل'],
    ])
    await applyPlan(db, ORG, read.rows, 'o', NOW)
    expect(one('SELECT COUNT(*) AS n FROM posts').n).toBe(2)
  })

  it('مطفأً لا توأم — وما سبق الإعدادَ لا يُمسّ', async () => {
    seedAccounts()
    const read = readPlan('date,time,platform,text\n2099-01-12,09:30,linkedin,أوّل\n', facts())
    await applyPlan(db, ORG, read.rows, 'o', NOW)
    await writeAlsoPage(db, ORG, 'pg', 'o')
    expect(one('SELECT COUNT(*) AS n FROM posts').n).toBe(1)
  })

  it('مسوّدةُ «عندي خطّة» يولد لها توأمٌ مسوّدة، ويتبعها: التعديلُ قبل الاعتماد، والاعتماد، والرفض', async () => {
    seedAccounts()
    await writeAlsoPage(db, ORG, 'pg', 'o')
    await seatPlan(db, ORG, 'التاريخ,الوقت,المنصة,النص\n2099-01-04,09:00,LinkedIn,قيادةُ القيمة لا تُقاس بالمخرجات بل بالمعالم، وثلاثةُ أرقامٍ من تقرير الأثر\n2099-01-05,09:00,LinkedIn,سؤالٌ واحد قبل أيّ تمويل: ما الأثرُ الذي تقيسه في كلّ معلمٍ من معالم المشروع؟', facts(), new Map(), null)
    const origins = rows("SELECT id, idempotency_key FROM posts WHERE plan_id IS NOT NULL ORDER BY source_refs") as { id: string; idempotency_key: string }[]
    expect(origins).toHaveLength(2)
    const twinOf = (o: { idempotency_key: string }) => one(`SELECT status, text, plan_id, plan_item_id, approved_by FROM posts WHERE idempotency_key = '${o.idempotency_key}:dest:pg'`)
    expect(twinOf(origins[0]!)).toMatchObject({ status: 'draft', text: 'قيادةُ القيمة لا تُقاس بالمخرجات بل بالمعالم، وثلاثةُ أرقامٍ من تقرير الأثر', plan_id: null, plan_item_id: null })

    const s = await saveText(db, ORG, origins[0]!.id, 'قيادةُ القيمة لا تُقاس بالمخرجات بل بالمعالم، وثلاثةُ أرقامٍ من تقرير الأثر — معدَّل'); expect(s).toEqual({ ok: true, status: 'draft' })
    expect(twinOf(origins[0]!)).toMatchObject({ status: 'draft', text: 'قيادةُ القيمة لا تُقاس بالمخرجات بل بالمعالم، وثلاثةُ أرقامٍ من تقرير الأثر — معدَّل' })
    expect(await decide(db, ORG, origins[0]!.id, { kind: 'approve', text: 'قيادةُ القيمة لا تُقاس بالمخرجات بل بالمعالم، وثلاثةُ أرقامٍ من تقرير الأثر — معدَّل' }, 'omar')).toMatchObject({ ok: true })
    expect(twinOf(origins[0]!)).toMatchObject({ status: 'edited', text: 'قيادةُ القيمة لا تُقاس بالمخرجات بل بالمعالم، وثلاثةُ أرقامٍ من تقرير الأثر — معدَّل', approved_by: 'omar' })

    expect(await decide(db, ORG, origins[1]!.id, { kind: 'reject' }, 'omar')).toMatchObject({ ok: true })
    expect(twinOf(origins[1]!)).toMatchObject({ status: 'rejected' })
    // ‏ومفتاحان مختلفان لكلّ وجهة
    const keys = rows('SELECT idempotency_key FROM posts').map((r) => r.idempotency_key)
    expect(new Set(keys).size).toBe(keys.length)
  })
})

describe('المحرّر', () => {
  beforeEach(() => {
    seedAccounts()
    db.raw.exec(`INSERT INTO posts (id, platform, type, text, status, idempotency_key) VALUES ('d1', 'linkedin', 'text', 'مسوّدة', 'draft', 'draft:k1')`)
  })

  it('«وعلى الصفحة أيضًا» يُنشئ التوأمَ ولو كان الإعدادُ مطفأً، وتركُه يمحوه — والتكرارُ لا يضاعف', async () => {
    expect(await ensureTwin(db, ORG, 'd1')).toBeNull()
    const on = await ensureTwin(db, ORG, 'd1', 'on')
    expect(on).toMatchObject({ created: true })
    expect(await ensureTwin(db, ORG, 'd1', 'on')).toEqual({ id: on!.id, created: false })
    expect(one("SELECT COUNT(*) AS n FROM posts WHERE idempotency_key = 'draft:k1:dest:pg'").n).toBe(1)
    await ensureTwin(db, ORG, 'd1', 'off')
    expect(one("SELECT COUNT(*) AS n FROM posts WHERE idempotency_key LIKE '%:dest:%'").n).toBe(0)
    // ‏واختيارُ «لا» يغلب الإعدادَ بعده
    await writeAlsoPage(db, ORG, 'pg', 'o')
    expect(await ensureTwin(db, ORG, 'd1')).toBeNull()
  })
})

describe('الصفحةُ لا تمسك الشخصيّ', () => {
  it('صفحةٌ بلا w_organization_social: الأصلُ يُجدوَل، والتوأمُ يبقى معتمَدًا', async () => {
    seedAccounts('r_organization_social')
    await writeAlsoPage(db, ORG, 'pg', 'o')
    db.raw.exec(`INSERT INTO posts (id, platform, type, text, status, idempotency_key, approved_by, approved_at) VALUES ('a1', 'linkedin', 'text', 'ن', 'approved', 'k:a1', 'o', '2098-12-01')`)
    await ensureTwin(db, ORG, 'a1')
    expect((await schedulePost(db, 'a1', 'me', '2099-01-04T04:00', NOW, ORG)).ok).toBe(true)
    expect(rows("SELECT idempotency_key, status FROM posts ORDER BY idempotency_key")).toEqual([
      { idempotency_key: 'k:a1', status: 'queued' }, { idempotency_key: 'k:a1:dest:pg', status: 'approved' },
    ])
  })

  it('صفحةٌ فُصلت: الأصلُ يُجدوَل، والتوأمُ ينتظر', async () => {
    seedAccounts()
    await writeAlsoPage(db, ORG, 'pg', 'o')
    db.raw.exec(`INSERT INTO posts (id, platform, type, text, status, idempotency_key, approved_by, approved_at) VALUES ('a1', 'linkedin', 'text', 'ن', 'approved', 'k:a1', 'o', '2098-12-01')`)
    await ensureTwin(db, ORG, 'a1')
    db.raw.exec("UPDATE accounts SET status = 'needs_reauth' WHERE id = 'pg'")
    expect((await schedulePost(db, 'a1', 'me', '2099-01-04T04:00', NOW, ORG)).ok).toBe(true)
    expect(one("SELECT status FROM posts WHERE idempotency_key = 'k:a1:dest:pg'").status).toBe('approved')
  })
})

describe('«طبّقه على المنشورات المجدولة القادمة»', () => {
  it('توأمٌ لكلّ مجدولٍ قادمٍ بموعده، ولا شيءَ لما مضى — وإعادتُه لا تكرّر', async () => {
    seedAccounts()
    db.raw.exec(`INSERT INTO posts (id, platform, type, text, status, idempotency_key, account_id, scheduled_at, approved_by, approved_at) VALUES
      ('q1', 'linkedin', 'text', 'قادم', 'queued', 'k:q1', 'me', '2099-01-04 04:00:00', 'o', '2098-12-01'),
      ('q0', 'linkedin', 'text', 'مضى', 'queued', 'k:q0', 'me', '2098-12-01 04:00:00', 'o', '2098-12-01')`)
    expect(await applyUpcoming(db, ORG, NOW)).toMatchObject({ reason: expect.any(String) })
    await writeAlsoPage(db, ORG, 'pg', 'o')
    expect(await applyUpcoming(db, ORG, NOW)).toEqual({ created: 1, scheduled: 1, held: 0 })
    expect(one("SELECT status, scheduled_at, account_id FROM posts WHERE idempotency_key = 'k:q1:dest:pg'")).toEqual({ status: 'queued', scheduled_at: '2099-01-04 04:00:00', account_id: 'pg' })
    expect(await applyUpcoming(db, ORG, NOW)).toEqual({ created: 0, scheduled: 0, held: 0 })
    expect(one("SELECT COUNT(*) AS n FROM posts").n).toBe(3)
  })
})

describe('رابطُ العميل', () => {
  it('بطاقةٌ واحدةٌ للمنشور، ورأيُ العميل يحكم على التوأم أيضًا', async () => {
    seedAccounts()
    await writeAlsoPage(db, ORG, 'pg', 'o')
    db.raw.exec(`INSERT INTO sources (id, drive_file_id, name, mime, content_hash) VALUES ('s1', 's1', 'تقرير', 'text/plain', 'md5:a')`)
    const items = [{ sourceId: 's1', platform: 'linkedin', kind: 'text', angle: 'زاوية', day: '2099-01-04', time: '07:00', why: 'ل' }]
    db.raw.prepare(`INSERT INTO plans (id, week_start, plan_json, model, status, span, choices_json) VALUES ('pl1', '2099-01-04', ?, 'm', 'approved', 'week', ?)`)
      .run(JSON.stringify({ rationale: 'ر', items }), JSON.stringify({ channels: ['linkedin'], autoImage: false }))
    db.raw.exec(`INSERT INTO posts (id, platform, type, text, status, idempotency_key, plan_id, source_id, approved_by, approved_at) VALUES
      ('p1', 'linkedin', 'text', 'نصّ', 'approved', 'k1', 'pl1', 's1', 'owner', '2098-12-01')`)
    await ensureTwin(db, ORG, 'p1')
    await syncTwins(db, ORG, 'p1')
    const plan = await planForId(db, ORG, 'pl1')
    const model = await reviewModel(db, ORG, plan!)
    expect(model.cards.filter((c) => c.post !== null)).toHaveLength(1)

    await writeClientOptions(db, ORG, { approvalRequired: true, reportMail: false })
    const twin = one("SELECT id FROM posts WHERE idempotency_key = 'k1:dest:pg'").id as string
    expect((await schedulePost(db, twin, 'pg', '2099-01-04T04:00', NOW, ORG)).ok).toBe(false)
    const { token } = await createLink(db, ORG, 'pl1', 'owner', NOW)
    await recordVerdict(db, (await findLink(db, token, NOW))!, 's1|linkedin|2099-01-04|07:00', 'approve', '')
    expect((await schedulePost(db, 'p1', 'me', '2099-01-04T04:00', NOW, ORG)).ok).toBe(true)
    expect(one(`SELECT status FROM posts WHERE id = '${twin}'`).status).toBe('queued')
  })
})

describe('التوأمُ يتبع موعدَ أصله (مراجعة D-514)', () => {
  const twin = (): Record<string, unknown> => one("SELECT status, scheduled_at, account_id FROM posts WHERE idempotency_key = 'k:a1:dest:pg'")
  beforeEach(async () => {
    seedAccounts()
    await writeAlsoPage(db, ORG, 'pg', 'o')
    db.raw.exec(`INSERT INTO posts (id, platform, type, text, status, idempotency_key, approved_by, approved_at) VALUES ('a1', 'linkedin', 'text', 'ن', 'approved', 'k:a1', 'o', '2098-12-01')`)
    await ensureTwin(db, ORG, 'a1')
    expect((await schedulePost(db, 'a1', 'me', '2099-01-04T10:00', NOW, ORG)).ok).toBe(true)
    expect(twin()).toEqual({ status: 'queued', scheduled_at: '2099-01-04 10:00:00', account_id: 'pg' })
  })

  it('«اسحب» يسحب التوأمَ، و«تراجَع» يعيده بموعده', async () => {
    const pulled = await unschedule(db, 'a1', ORG)
    expect(pulled.ok).toBe(true)
    expect(twin()).toEqual({ status: 'approved', scheduled_at: null, account_id: null })
    expect((await restoreSchedule(db, 'a1', '2099-01-04 10:00:00', 'me', ORG)).ok).toBe(true)
    expect(twin()).toEqual({ status: 'queued', scheduled_at: '2099-01-04 10:00:00', account_id: 'pg' })
  })

  it('تغييرُ الموعد يحرّك التوأمَ معه', async () => {
    expect((await reschedulePost(db, 'a1', '2099-01-04T14:00', NOW, ORG)).ok).toBe(true)
    expect(twin()).toMatchObject({ status: 'queued', scheduled_at: '2099-01-04 14:00:00' })
  })

  it('«تراجَع» في إشعار الجدولة يعيد التوأمَ مسوّدةً مع أصله', async () => {
    const r = await undoSchedule(db, 'a1', ORG, { at: '2099-01-04 10:00:00', until: '2098-12-20T10:02:00Z', to: 'draft' }, NOW)
    expect(r.ok).toBe(true)
    expect(twin()).toEqual({ status: 'draft', scheduled_at: null, account_id: null })
  })

  it('إمساكُ الأصل عند الإرسال يمسك التوأمَ — وما خُتم للإرسال لا يُمسّ', async () => {
    db.raw.exec("UPDATE posts SET dispatched_at = '2099-01-04 10:00:00' WHERE idempotency_key = 'k:a1:dest:pg'")
    expect((await unschedule(db, 'a1', ORG)).ok).toBe(true)
    expect(twin()).toMatchObject({ status: 'queued', scheduled_at: '2099-01-04 10:00:00' })
  })

  it('clearForDispatch يُمسك الأصلَ فيُمسك توأمَه', async () => {
    await writeClientOptions(db, ORG, { approvalRequired: true, reportMail: false })
    expect(await clearForDispatch(db, [{ id: 'a1', org: ORG }])).toHaveLength(0)
    expect(one("SELECT status FROM posts WHERE id = 'a1'").status).toBe('approved')
    expect(twin()).toEqual({ status: 'approved', scheduled_at: null, account_id: null })
  })
})

describe('المرفوضُ يحرّر مفتاحَ توأمه (مراجعة D-514)', () => {
  it('إعادةُ الملفّ بعد الرفض: توأمٌ جديدٌ للأصل الجديد، والقديمُ لا يقوده', async () => {
    seedAccounts()
    await writeAlsoPage(db, ORG, 'pg', 'o')
    const read = readPlan('date,time,platform,text\n2099-01-12,09:30,linkedin,أوّل\n', facts())
    await applyPlan(db, ORG, read.rows, 'o', NOW)
    const a = one("SELECT id, idempotency_key FROM posts WHERE instr(idempotency_key, ':dest:') = 0") as { id: string; idempotency_key: string }
    await unschedule(db, a.id, ORG)
    db.raw.exec(`INSERT INTO media (id, post_id, org_id, brand_id, r2_key, mime, bytes, prompt, model, status, idempotency_key) SELECT 'm_old', id, org_id, brand_id, 'r/old', 'image/png', 1, 'p', 'm', 'ready', 'mk_old' FROM posts WHERE idempotency_key = '${a.idempotency_key}:dest:pg'`)
    db.raw.exec(`UPDATE posts SET status = 'rejected'`)
    await applyPlan(db, ORG, read.rows, 'o', NOW)
    const twins = rows("SELECT id, idempotency_key, status FROM posts WHERE instr(idempotency_key, ':dest:') > 0 ORDER BY status") as { id: string; idempotency_key: string; status: string }[]
    expect(twins.map((t) => t.status)).toEqual(['queued', 'rejected'])
    expect(twins[1]!.idempotency_key).toBe(`${a.idempotency_key}:rejected:${a.id}:dest:pg`)
    expect(one(`SELECT COUNT(*) AS n FROM media WHERE post_id = '${twins[0]!.id}'`).n).toBe(0)
    // ‏وقرارٌ على القديم لا يمسّ توأمَ الجديد
    await syncTwins(db, ORG, a.id)
    expect(one(`SELECT status FROM posts WHERE id = '${twins[0]!.id}'`).status).toBe('queued')
  })
})

describe('وسيطُ الأصل يصل توأمَه (مراجعة D-514)', () => {
  it('صورةٌ أُلحقت بالأصل بعد ولادة التوأم تصله، وإزالتُها تزيلها', async () => {
    seedAccounts()
    db.raw.exec(`INSERT INTO posts (id, platform, type, text, status, idempotency_key) VALUES ('d1', 'linkedin', 'text', 'مسوّدة', 'draft', 'draft:k1')`)
    const t = await ensureTwin(db, ORG, 'd1', 'on')
    db.raw.exec(`INSERT INTO media (id, post_id, r2_key, mime, bytes, prompt, model, status, idempotency_key) VALUES ('m1', 'd1', 'r/1', 'image/png', 1, 'p', 'm', 'ready', 'mk1')`)
    await syncTwins(db, ORG, 'd1')
    expect(rows(`SELECT r2_key, idempotency_key FROM media WHERE post_id = '${t!.id}'`)).toEqual([{ r2_key: 'r/1', idempotency_key: 'mk1:dest:pg' }])
    db.raw.exec("DELETE FROM media WHERE id = 'm1'")
    await syncTwins(db, ORG, 'd1')
    expect(one(`SELECT COUNT(*) AS n FROM media WHERE post_id = '${t!.id}'`).n).toBe(0)
  })
})

describe('مفتاحُ التوأم يحمل معرّفَ الحساب كما هو (D-517)', () => {
  it('معرّفٌ بنقطتين يُقرأ ولا يُردّ', () => {
    expect(pageOfKey('pkg:o:1:linkedin:rev_x:dest:linkedin:org:144872003')).toBe('linkedin:org:144872003')
    expect(pageOfKey('k:rejected:p1:dest:linkedin:org:9')).toBe('linkedin:org:9')
    expect(pageOfKey('k:dest:')).toBeNull()
    expect(pageOfKey('k')).toBeNull()
  })
})
