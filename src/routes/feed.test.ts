/**
 * **جدول النشر** (D-386): العرضُ بكلّ حال، وترتيبُ القسمين، والمنطقةُ (06:00Z تُقرأ 9:00 ص بالرياض)، والاعتمادُ من البطاقة يعود
 * إليها بإشعاره والبطاقةُ مجدولة، والقارئُ يرى بلا أزرار، و«اعتمد كلّ ما ينتظر» يمضي بالخطّة ويعود.
 */
import { beforeEach, describe, expect, it } from 'vitest'
import { emailLogin } from '../test/emailLogin'
import { toBase64 } from '../lib/crypto'
import { fakeDb, fakeKv, type FakeDb } from '../test/fakes'
import { app } from '../index'

let db: FakeDb
let env: Record<string, unknown>

const TEXT = 'نصُّ منشورٍ فيه ما يكفي من الكلام ليكون منشورًا حقيقيًّا يقرؤه الناس ويعتمده المالك قبل أن يُنشر.'

beforeEach(() => {
  db = fakeDb()
  env = {
    SADA_ENV: 'staging', PUBLIC_BASE_URL: 'https://sada2.basserh.com', DRIVE_FOLDER_ID: 'folder',
    DB: db, KV: fakeKv(), TOKEN_ENC_KEY: toBase64(crypto.getRandomValues(new Uint8Array(32))), ADMIN_TOKEN: 'Yk3pQ9vX2mLsA7nR4tWfZ8cB6dH1jG0e',
  }
  db.raw.exec(`INSERT INTO sources (id, drive_file_id, name, mime, content_hash) VALUES ('s1', 's1', 'تقرير', 'text/plain', 'md5:a'), ('s2', 's2', 'مراجعة', 'text/plain', 'md5:b'), ('s3', 's3', 'عرض', 'text/plain', 'md5:c')`)
  db.raw.exec(`INSERT INTO accounts (id, platform, kind, external_id, display_name, status) VALUES ('a1', 'linkedin', 'member', 'e1', 'عمر', 'active')`)
  const items = [
    { id: 'i1', sourceId: 's1', platform: 'linkedin', kind: 'text', angle: 'زاوية أولى', day: '2099-01-04', time: '09:00', why: 'ل' },
    { id: 'i2', sourceId: 's2', platform: 'linkedin', kind: 'text', angle: 'زاوية ثانية', day: '2099-01-05', time: '09:00', why: 'ل' },
    { id: 'i3', sourceId: 's3', platform: 'linkedin', kind: 'text', angle: 'بندٌ لم يُكتب بعد', day: '2099-01-06', time: '09:00', why: 'ل' },
  ]
  db.raw.prepare(`INSERT INTO plans (id, week_start, plan_json, model, status, span, choices_json) VALUES ('pl1', '2099-01-04', ?, 'm', 'approved', 'week', ?)`)
    .run(JSON.stringify({ rationale: 'ر', items }), JSON.stringify({ channels: ['linkedin'], autoImage: false }))
  // ‏مسوّدةٌ من الخطّة تنتظر، ومجدولٌ في 06:00Z، ومنشورٌ، وفاشل
  db.raw.exec(`INSERT INTO posts (id, platform, type, text, status, idempotency_key, plan_id, source_id, source_refs, account_id, scheduled_at, approved_by, approved_at, created_at) VALUES
    ('0a1b2c3d-0001-4000-8000-000000000001', 'linkedin', 'text', '${TEXT} الأوّل', 'draft', 'k1', 'pl1', 's1', '["item:i1"]', 'a1', NULL, NULL, NULL, '2026-01-01 10:00:00'),
    ('p2', 'linkedin', 'text', '${TEXT} الثاني', 'queued', 'k2', 'pl1', 's2', '["item:i2"]', 'a1', '2099-01-05 06:00:00', 'owner', datetime('now'), '2026-01-01 11:00:00'),
    ('p3', 'linkedin', 'text', '${TEXT} المنشور', 'published', 'k3', NULL, NULL, '[]', 'a1', datetime('now', '-3 days'), 'owner', datetime('now'), '2026-01-01 12:00:00'),
    ('p4', 'x', 'text', '${TEXT} الفاشل', 'failed', 'k4', NULL, NULL, '[]', 'a1', datetime('now', '-1 day'), 'owner', datetime('now'), '2026-01-01 13:00:00')`)
})

async function session(email?: string): Promise<{ cookie: string; csrf: string }> {
  const cookie = ((await emailLogin(app, env, email === undefined ? {} : { email })).headers.get('Set-Cookie') ?? '').split(';')[0]!
  const html = await (await app.request('/panel/feed', { headers: { Cookie: cookie } }, env)).text()
  return { cookie, csrf: /name="_csrf" value="([^"]+)"/.exec(html)?.[1] ?? '' }
}

const form = (fields: Record<string, string>): FormData => {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.set(k, v)
  return f
}

describe('جدول النشر (D-386)', () => {
  it('«?s=failed» شريحةُ الفاشل وحدَه (D-482)', async () => {
    const { cookie } = await session()
    const html = await (await app.request('/panel/feed?s=failed', { headers: { Cookie: cookie } }, env)).text()
    expect(html).toContain('الفاشل')
    expect(html).not.toContain('المنشور</')
    expect(html).not.toContain(`${TEXT} الثاني`)
  })

  it('بطاقةٌ لكلّ حال، و«ما سيُنشر» قبل «الآن» قبل «ما نُشر»، والمجدولُ 06:00Z يُقرأ 9:00 ص بالرياض', async () => {
    const { cookie } = await session()
    const res = await app.request('/panel/feed', { headers: { Cookie: cookie } }, env)
    expect(res.status).toBe(200)
    const html = await res.text()
    expect(html).toContain('<h1>جدول النشر</h1>')
    // ‏والعنوانُ باسم العميل النشط (D-482)
    expect(html).toContain('<title>صدى — جدول النشر · منظّمتي</title>')
    // ‏بابُ «منشور جديد» واحدٌ في جدول النشر: رأسُه يحمله، فلا يُكرَّر في رأس الصفحة (D-420)
    expect(html.match(/<summary[^>]*>[^]*?منشور جديد/g)?.length ?? 0).toBeLessThanOrEqual(1)
    expect(html).not.toContain('data-tb-new')
    expect(html).toContain('تنتظر موافقتك')
    // ‏الحالاتُ من مصدرها الواحد (D-340)، والبندُ الذي لم يُكتب «يُكتب الآن»
    for (const s of ['تنتظر موافقتك', 'سيُنشر في موعده', 'نُشر', 'لم يُنشر، يحتاجك', 'يُكتب الآن', 'بندٌ لم يُكتب بعد']) expect(html).toContain(s)
    // ‏ترتيبُ القسمين وخطُّ الآن بينهما
    const up = html.indexOf('id="fd-up"')
    const now = html.indexOf('class="fd-now"')
    const past = html.indexOf('id="fd-past"')
    expect(up).toBeGreaterThan(0)
    expect(now).toBeGreaterThan(up)
    expect(past).toBeGreaterThan(now)
    // ‏المنشورُ في قسمه: المجدولُ والفاشلُ والمسوّدةُ قبل «الآن»، والمنشورُ بعده
    for (const id of ['f-0a1b2c3d-0001-4000-8000-000000000001', 'f-p2', 'f-p4']) expect(html.indexOf(`id="${id}"`)).toBeLessThan(now)
    expect(html.indexOf('id="f-p3"')).toBeGreaterThan(now)
    // ‏والمنطقة: 2099-01-05 06:00Z هو الاثنين 5 يناير 9:00 ص بالرياض (المنطقةُ الاحتياطيّة، D-201)
    expect(html).toContain('الاثنين 5 يناير 2099 · 9:00 ص')
    // ‏وما لا موعدَ له (ينتظر قرارك) قبل المجدول
    expect(html.indexOf('id="f-0a1b2c3d-0001-4000-8000-000000000001"')).toBeLessThan(html.indexOf('id="f-p2"'))
    // ‏والفعلُ بالحال: «اعتمد» من مسار المراجعة لمسوّدة الخطّة، و«افتح» للمجدول، و«أعد المحاولة» للفاشل، و«النتائج» للمنشور
    expect(html).toContain('action="/panel/plan/review/approve"')
    expect(html).toContain('href="/panel/plan/post/p2"')
    expect(html).toContain('action="/panel/drafts/requeue"')
    expect(html).toContain('href="/panel/journey/p3">النتائج</a>')
    // ‏وزرٌّ أوّليٌّ واحد في الرأس: كلُّ ما ينتظر من الخطّة فاعتمادُها
    expect(html).toContain('action="/panel/plan/approve-all"')
    expect(html).toContain('وافق على كلّ ما ينتظر (1)')
    // ‏والرافدةُ تعلّم جدول النشر
    expect(html).toContain('href="/panel/feed" data-bar aria-current="page"')
    // ‏وبابُ «منشورات جديدة» ثانويٌّ بجوار الاعتماد (D-387)، و«ورشة الخطّة» رابطٌ صغير
    expect(html).toContain('href="/panel/new"')
    expect(html).toContain('href="/panel/plan/review"')
    expect(html).not.toContain('اعتمد فقط')
  })

  it('«اعتمد» على بطاقةٍ تنتظر يجدولها في موعد بندها ويعود إلى بطاقتها في جدول النشر بإشعاره — فتصير مجدولة', async () => {
    const { cookie, csrf } = await session()
    const res = await app.request('/panel/plan/review/approve', { method: 'POST', body: form({ _csrf: csrf, id: 'pl1', post: '0a1b2c3d-0001-4000-8000-000000000001', back: 'feed' }), headers: { Cookie: cookie } }, env)
    expect(res.status).toBe(303)
    expect(res.headers.get('Location')).toBe('/panel/feed#f-0a1b2c3d-0001-4000-8000-000000000001')
    // ‏09:00 بالرياض تُخزَّن 06:00Z (D-384)
    expect(db.raw.prepare("SELECT status, scheduled_at FROM posts WHERE id = '0a1b2c3d-0001-4000-8000-000000000001'").get()).toEqual({ status: 'queued', scheduled_at: '2099-01-04 06:00:00' })
    const html = await (await app.request('/panel/feed', { headers: { Cookie: cookie } }, env)).text()
    const card = html.slice(html.indexOf('id="f-0a1b2c3d-0001-4000-8000-000000000001"'), html.indexOf('id="f-p2"'))
    expect(card).toContain('سيُنشر في موعده')
    expect(card).not.toContain('تنتظر موافقتك')
    expect(html).toContain('اعتُمدت وجُدولت في موعدها')
    // ‏ولا شيءَ ينتظر، فلا زرَّ في الرأس
    expect(html).not.toContain('action="/panel/plan/approve-all"')
  })

  it('«اعتمد كلّ ما ينتظر» من جدول النشر يعود إليه، و«اعتمد المحدّد» حين يخالط مسوّداتِ الخطّة غيرُها', async () => {
    db.raw.exec(`INSERT INTO posts (id, platform, type, text, status, idempotency_key, account_id, created_at) VALUES ('0a1b2c3d-0005-4000-8000-000000000005', 'linkedin', 'text', '${TEXT} بنفسي', 'draft', 'k5', 'a1', '2026-01-02 10:00:00')`)
    const { cookie, csrf } = await session()
    const html = await (await app.request('/panel/feed', { headers: { Cookie: cookie } }, env)).text()
    expect(html).toContain('action="/panel/drafts/approve-many"')
    expect(html).toContain('وافق على كلّ ما ينتظر (2)')
    // ‏ومسوّدةٌ من خارج الخطّة تُعتمَد بقرار المسوّدات وتعود إلى بطاقتها
    const one = await app.request('/panel/drafts/decide', { method: 'POST', body: form({ _csrf: csrf, id: '0a1b2c3d-0005-4000-8000-000000000005', do: 'approve', back: 'feed' }), headers: { Cookie: cookie } }, env)
    expect(one.headers.get('Location')).toBe('/panel/feed#f-0a1b2c3d-0005-4000-8000-000000000005')
    expect(db.raw.prepare("SELECT status FROM posts WHERE id = '0a1b2c3d-0005-4000-8000-000000000005'").get()).toEqual({ status: 'approved' })
    // ‏‏ومن الرئيسيّة والبدءُ لم يكتمل (D-455): إلى بطاقة البدء، ولحظةُ أوّل اعتمادٍ مرسومةٌ هناك
    db.raw.exec(`INSERT INTO posts (id, platform, type, text, status, idempotency_key, account_id, created_at) VALUES ('0a1b2c3d-0006-4000-8000-000000000006', 'linkedin', 'text', '${TEXT} مرّة', 'draft', 'k6', 'a1', '2026-01-02 10:00:00')`)
    const home = await app.request('/panel/drafts/decide', { method: 'POST', body: form({ _csrf: csrf, id: '0a1b2c3d-0006-4000-8000-000000000006', do: 'approve', back: 'home' }), headers: { Cookie: cookie } }, env)
    // ‏‏والخطّةُ موضوعةٌ فالاعتمادُ أتمّ البدءَ ولا بطاقةَ تُرسم (D-458): إلى بطاقة المنشور، لا مرساةٍ ميّتة
    expect(home.headers.get('Location')).toBe('/panel#s-0a1b2c3d-0006-4000-8000-000000000006')
    const f = form({ _csrf: csrf, id: '0a1b2c3d-0001-4000-8000-000000000001', back: 'feed' })
    const all = await app.request('/panel/drafts/approve-many', { method: 'POST', body: f, headers: { Cookie: cookie } }, env)
    expect(all.headers.get('Location')).toBe('/panel/feed#feed')
    const res = await app.request('/panel/plan/approve-all', { method: 'POST', body: form({ _csrf: csrf, id: 'pl1', back: 'feed' }), headers: { Cookie: cookie } }, env)
    expect(res.headers.get('Location')).toBe('/panel/feed')
    // ‏وبلا خطّةٍ تبقى بطاقةُ البدء ولحظتُها، فإليها
    db.raw.exec(`INSERT INTO posts (id, platform, type, text, status, idempotency_key, account_id, created_at) VALUES ('0a1b2c3d-0007-4000-8000-000000000007', 'linkedin', 'text', '${TEXT} ثالثة', 'draft', 'k7', 'a1', '2026-01-02 10:00:00'), ('0a1b2c3d-0008-4000-8000-000000000008', 'linkedin', 'text', '${TEXT} رابعة', 'draft', 'k8', 'a1', '2026-01-02 10:00:00')`)
    db.raw.exec(`UPDATE posts SET plan_id = NULL; DELETE FROM plans`)
    const first = await app.request('/panel/drafts/decide', { method: 'POST', body: form({ _csrf: csrf, id: '0a1b2c3d-0007-4000-8000-000000000007', do: 'approve', back: 'home' }), headers: { Cookie: cookie } }, env)
    expect(first.headers.get('Location')).toBe('/panel#first-run')
    // ‏والرفضُ من الرئيسيّة إلى بطاقة المسوّدة لا إلى بطاقة البدء
    const no = await app.request('/panel/drafts/decide', { method: 'POST', body: form({ _csrf: csrf, id: '0a1b2c3d-0008-4000-8000-000000000008', do: 'reject', back: 'home' }), headers: { Cookie: cookie } }, env)
    expect(no.headers.get('Location')).toBe('/panel#d-0a1b2c3d-0008-4000-8000-000000000008')
  })

  it('بعد «اعتمد» يعود التحويلُ إلى البطاقة التالية التي تنتظر بحقل «next»، وما ليس بنمط vtName يُترك (D-417)', async () => {
    db.raw.exec(`INSERT INTO posts (id, platform, type, text, status, idempotency_key, account_id, created_at) VALUES ('0a1b2c3d-0005-4000-8000-000000000005', 'linkedin', 'text', '${TEXT} بنفسي', 'draft', 'k5', 'a1', '2026-01-02 10:00:00')`)
    const { cookie, csrf } = await session()
    const html = await (await app.request('/panel/feed', { headers: { Cookie: cookie } }, env)).text()
    // ‏الزرُّ يقول ما يفعل، وجدولُ النشر يملأ «next» لكلّ بطاقةٍ تنتظر
    expect(html).toContain('وافق')
    expect(html).toContain('data-busy="يُعتمَد…"')
    expect(html.match(/name="next" value="[0-9a-f-]+"/g)?.length ?? 0).toBeGreaterThanOrEqual(2)
    const one = await app.request('/panel/drafts/decide', { method: 'POST', body: form({ _csrf: csrf, id: '0a1b2c3d-0005-4000-8000-000000000005', do: 'approve', back: 'feed', next: '0a1b2c3d-0001-4000-8000-000000000001' }), headers: { Cookie: cookie } }, env)
    expect(one.headers.get('Location')).toBe('/panel/feed#f-0a1b2c3d-0001-4000-8000-000000000001')
    const bad = await app.request('/panel/plan/review/approve', { method: 'POST', body: form({ _csrf: csrf, id: 'pl1', post: '0a1b2c3d-0001-4000-8000-000000000001', back: 'feed', next: '"><script>' }), headers: { Cookie: cookie } }, env)
    expect(bad.headers.get('Location')).toBe('/panel/feed#f-0a1b2c3d-0001-4000-8000-000000000001')
  })

  it('القارئُ يرى جدول النشر بلا زرّ اعتماد، ومن لا جلسةَ له يُردّ إلى الدخول', async () => {
    db.raw.prepare("INSERT INTO members (email, role, orgs, invited_by) VALUES ('v@example.com', 'viewer', '*', 'owner')").run()
    const { cookie } = await session('v@example.com')
    const html = await (await app.request('/panel/feed', { headers: { Cookie: cookie } }, env)).text()
    expect(html).toContain('<h1>جدول النشر</h1>')
    expect(html).not.toContain('action="/panel/plan/review/approve"')
    expect(html).not.toContain('action="/panel/plan/approve-all"')
    expect(html).not.toContain('action="/panel/drafts/requeue"')
    expect(html).not.toContain('وافق على كلّ ما ينتظر')
    // ‏والبطاقةُ كلُّها رابطٌ إلى شاشتها (D-480)، بلا زرّ «افتح»
    expect(html).toContain('class="fd-who fd-link" href="/panel/plan/post/0a1b2c3d-0001-4000-8000-000000000001"')
    expect(html).not.toMatch(/>\s*افتح\s*</)
    expect((await app.request('/panel/feed', {}, env)).status).toBe(401)
  })

  it('«ما نُشر» ستّون يومًا، و?before يفتح ما قبلها، والعنوانُ الفاسدُ يُهمَل', async () => {
    db.raw.exec(`INSERT INTO posts (id, platform, type, text, status, idempotency_key, account_id, scheduled_at, approved_by, approved_at, created_at) VALUES
      ('p9', 'x', 'text', '${TEXT} القديم', 'published', 'k9', 'a1', datetime('now', '-100 days'), 'owner', datetime('now'), '2025-01-01 10:00:00')`)
    const { cookie } = await session()
    const html = await (await app.request('/panel/feed', { headers: { Cookie: cookie } }, env)).text()
    expect(html).toContain('id="f-p3"')
    expect(html).not.toContain('id="f-p9"')
    const older = /href="\/panel\/feed\?before=(\d{4}-\d{2}-\d{2})">أقدم<\/a>/.exec(html)
    expect(older).not.toBeNull()
    const prev = await (await app.request('/panel/feed?before=' + older![1]!, { headers: { Cookie: cookie } }, env)).text()
    expect(prev).toContain('id="f-p9"')
    expect(prev).not.toContain('id="f-p3"')
    expect((await app.request('/panel/feed?before=x', { headers: { Cookie: cookie } }, env)).status).toBe(200)
  })
})

/**
 * ‏**رأسُ جدول النشر بابُ كلّ شيء** (D-388): أوّليٌّ واحدٌ بحاله، و«منشور جديد ▾» ثانويٌّ بجوار «منشورات جديدة»، و«ورشة الخطّة»
 * ‏و«تقويم الشهر» حين تكون خطّة؛ و«افتح» على ما ليس من خطّةٍ يفتح بطاقتَه في لوح المنشورات؛ والقارئُ بلا أبواب.
 */
describe('رأس جدول النشر بحالاته (D-388)', () => {
  const head = (html: string): string => html.slice(html.indexOf('<div class="row gap-2 fd-entry">'), html.indexOf('<div class="fd">'))

  it('ينتظر شيء: «اعتمد كلّ ما ينتظر» أوّليٌّ وحدَه أوّلًا، ثمّ «+ جديد» و«المزيد» قائمتان ثانويّتان (D-446)', async () => {
    const { cookie } = await session()
    const html = await (await app.request('/panel/feed', { headers: { Cookie: cookie } }, env)).text()
    const h = head(html)
    // ‏«اعتمد كلّ ما ينتظر» خرج من الرأس إلى ما فوق أوّل بطاقةٍ تنتظر مباشرةً (D-480)، والرأسُ بلا أوّليّ
    expect(h).not.toContain('وافق على كلّ ما ينتظر')
    const bulk = html.indexOf('<li class="fd-bulk">')
    const firstAwaiting = html.lastIndexOf('<li', html.indexOf('data-status="draft"'))
    expect(bulk).toBeGreaterThan(-1)
    expect(bulk).toBeLessThan(firstAwaiting)
    expect(html.slice(bulk, firstAwaiting)).not.toContain('class="card')
    expect(html.slice(bulk, firstAwaiting)).toContain('وافق على كلّ ما ينتظر')
    expect((html.match(/btn-primary/g) ?? []).length).toBeGreaterThan(0)
    expect(h.indexOf('data-feed-new')).toBeLessThan(h.indexOf('data-feed-more'))
    expect(h).toMatch(/<details[^>]*data-feed-new[^>]*>\s*<summary class="btn btn-secondary/)
    expect(h).toMatch(/<details[^>]*data-feed-more[^>]*>\s*<summary class="btn btn-secondary/)
    expect((h.match(/btn-primary/g) ?? []).length).toBe(0)
    expect(h).toContain('href="/panel/plan/review"')
    expect(h).toContain('href="/panel/plan/month"')
    // ‏والأبوابُ كلُّها في القائمتين بمساراتها
    for (const href of ['/panel/new', '/panel#idea', '/panel#write', '/panel#own', '/panel/library#videos', '/panel#plan-import']) expect(h).toContain(`href="${href}"`)
  })

  it('لا شيءَ ينتظر: «+ جديد» أوّليٌّ — أوّليٌّ واحدٌ أبدًا؛ وبلا خطّةٍ لا ورشةَ ولا تقويم', async () => {
    db.raw.exec("UPDATE posts SET status = 'queued', scheduled_at = '2099-01-04 06:00:00', approved_by = 'owner', approved_at = datetime('now') WHERE status = 'draft'")
    const { cookie } = await session()
    let h = head(await (await app.request('/panel/feed', { headers: { Cookie: cookie } }, env)).text())
    expect(h).not.toContain('وافق على كلّ ما ينتظر')
    expect(h).toMatch(/<details[^>]*data-feed-new[^>]*>\s*<summary class="btn btn-primary/)
    expect((h.match(/btn-primary/g) ?? []).length).toBe(1)
    db.raw.exec("UPDATE plans SET status = 'superseded'")
    h = head(await (await app.request('/panel/feed', { headers: { Cookie: cookie } }, env)).text())
    expect(h).not.toContain('ورشة الخطّة')
    expect(h).not.toContain('تقويم الشهر')
    expect(h).toContain('data-feed-new')
  })

  it('شرائحُ الحال بترتيبها روابطَ ?s=، والتصفيةُ في الخادم (D-446)', async () => {
    db.raw.exec(`INSERT INTO posts (id, platform, type, text, status, idempotency_key, account_id, scheduled_at, approved_by, approved_at, created_at) VALUES
      ('q8', 'x', 'text', '${TEXT} مجدولٌ للشريحة', 'queued', 'k8', 'a1', '2099-02-01 06:00:00', 'owner', datetime('now'), '2026-01-01 14:00:00')`)
    const { cookie } = await session()
    const get = async (q: string): Promise<string> => (await app.request('/panel/feed' + q, { headers: { Cookie: cookie } }, env)).text()
    const all = await get('')
    const nav = all.slice(all.indexOf('<nav class="fd-chips"'), all.indexOf('</nav>', all.indexOf('<nav class="fd-chips"')))
    const order = ['?s=awaiting', '?s=writing', '?s=queued', '?s=published'].map((k) => nav.indexOf(k))
    expect(order.every((x, i) => x > 0 && (i === 0 || x > order[i - 1]!))).toBe(true)
    expect(nav).toContain('<b class="num">')
    expect(nav).not.toContain('aria-current')
    expect(all).toContain('id="f-q8"')
    const queued = await get('?s=queued')
    expect(queued).toContain('id="f-q8"')
    expect(queued).not.toContain('data-status="draft"')
    expect(queued).toMatch(/href="\/panel\/feed\?s=queued" aria-current="page"/)
    expect(queued).toContain('href="/panel/feed">الكلّ</a>')
    const awaiting = await get('?s=awaiting')
    expect(awaiting).toContain('data-status="draft"')
    expect(awaiting).not.toContain('id="f-q8"')
    const writing = await get('?s=writing')
    expect(writing).toContain('id="f-item-')
    expect(writing).not.toContain('class="card fd-card" id="f-p')
    expect(await get('?s=published')).not.toContain('id="fd-up"')
    expect(await get('?s=x')).toContain('id="f-q8"')
  })

  it('شارةُ حالٍ واحدةٌ لكلّ بطاقة، ولا زرَّ «افتح»، والأعلامُ الثانويّة تلميحٌ تحت النصّ (D-480)', async () => {
    const { cookie } = await session()
    const html = await (await app.request('/panel/feed', { headers: { Cookie: cookie } }, env)).text()
    const cards = html.split('<li class="').filter((x) => /^[^"]*fd-card/.test(x))
    expect(cards.length).toBeGreaterThan(0)
    for (const c of cards) expect((c.match(/class="st[ "]/g) ?? []).length).toBeLessThanOrEqual(1)
    expect(html).not.toMatch(/>\s*افتح\s*</)
  })

  it('«افتح» على مجدولٍ ليس من خطّةٍ يفتح بطاقتَه في لوح المنشورات، ومنشورُ الخطّة شاشةَ التعديل', async () => {
    db.raw.exec(`INSERT INTO posts (id, platform, type, text, status, idempotency_key, account_id, scheduled_at, approved_by, approved_at, created_at) VALUES
      ('q9', 'x', 'text', '${TEXT} المجدول وحدَه', 'queued', 'k9', 'a1', '2099-02-01 06:00:00', 'owner', datetime('now'), '2026-01-01 14:00:00')`)
    const { cookie } = await session()
    const html = await (await app.request('/panel/feed', { headers: { Cookie: cookie } }, env)).text()
    expect(html).toContain('href="/panel#d-q9"')
    expect(html).toContain('href="/panel/plan/post/p2"')
  })

  it('القارئُ بلا «منشورات جديدة» ولا «منشور جديد ▾»، والرابطان الصغيران يبقيان له', async () => {
    db.raw.prepare("INSERT INTO members (email, role, orgs, invited_by) VALUES ('v2@example.com', 'viewer', '*', 'owner')").run()
    const { cookie } = await session('v2@example.com')
    // ‏الرأسُ وحدَه: لوحةُ الأوامر تفهرس «منشورات جديدة» لكلّ أحد، والصفحةُ نفسُها تردّ القارئ
    const h = head(await (await app.request('/panel/feed', { headers: { Cookie: cookie } }, env)).text())
    expect(h).not.toContain('href="/panel/new"')
    expect(h).not.toContain('data-feed-new')
    expect(h).toContain('href="/panel/plan/review"')
    expect(h).toContain('href="/panel/plan/month"')
  })

  it('الخطُّ الزمنيّ والمتابعةُ و«الخطّة» تحويلاتٌ لا صفحات', async () => {
    const { cookie } = await session()
    const to = async (path: string): Promise<[number, string | null]> => {
      const r = await app.request(path, { headers: { Cookie: cookie } }, env)
      return [r.status, r.headers.get('Location')]
    }
    expect(await to('/panel/timeline')).toEqual([301, '/panel/feed'])
    expect(await to('/panel/plan/follow')).toEqual([303, '/panel/feed'])
    expect(await to('/panel/plan')).toEqual([303, '/panel/plan/review'])
  })
  it('رصّةُ اللوحة في جدول النشر من الحكم الواحد: وعاءٌ واحد، الأشدُّ ظاهرٌ والباقي في «‏+N»، ولكلٍّ إغلاقُه (D-481)', async () => {
    db.raw.exec(`INSERT INTO accounts (id, platform, kind, external_id, display_name, status) VALUES ('a2', 'x', 'member', 'e2', 'عمر', 'needs_reauth')`)
    // ‏‏يقترب نسبةً إلى ساعة القاعدة لا الحائط (D-467)
    db.raw.exec(`INSERT INTO tokens (account_id, access_enc, access_iv, expires_at, scopes)
      VALUES ('a1', 'e', 'i', strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '+3 days'), 'openid profile w_member_social')`)
    const { cookie } = await session()
    const html = await (await app.request('/panel/feed', { headers: { Cookie: cookie } }, env)).text()
    expect(html.match(/class="banners"/g)).toHaveLength(1)
    const stack = html.slice(html.indexOf('<div class="banners">'))
    const more = stack.indexOf('<details class="banner-more">')
    expect(more).toBeGreaterThan(0)
    expect(stack.slice(0, more).match(/class="sys-banner /g)).toHaveLength(1)
    expect(stack.slice(0, more)).toContain('class="sys-banner bad"')
    expect(stack.slice(more)).toContain('class="sys-banner warn"')
    expect(html.match(/data-banner-close/g)).toHaveLength(2)
    // ‏‏والرصّةُ قبل جدول النشر في `main` لا خارجه
    expect(html.indexOf('<div class="banners">')).toBeGreaterThan(html.indexOf('<main id="main">'))
  })
})
