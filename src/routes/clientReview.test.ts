/**
 * رابطُ موافقة العميل (D-353) من طرفه إلى طرفه: المالكُ ينشئه، والعميلُ يفتحه بلا جلسة ويقول رأيه، والرأيُ على البطاقة وفي
 * الإشعارات — والرابطُ لا يفتح بعد إلغائه ولا لخطّةٍ أحدث، والقاعدةُ لا تحفظ رمزَه.
 */
import { beforeEach, describe, expect, it } from 'vitest'
import { emailLogin } from '../test/emailLogin'
import { toBase64 } from '../lib/crypto'
import { fakeDb, fakeKv, type FakeDb } from '../test/fakes'
import { createLink, findLink, hashToken } from '../lib/clientReview'
import { app } from '../index'

let db: FakeDb
let env: Record<string, unknown>

beforeEach(() => {
  db = fakeDb()
  env = {
    SADA_ENV: 'staging', PUBLIC_BASE_URL: 'https://sada2.basserh.com', DRIVE_FOLDER_ID: 'folder',
    DB: db, KV: fakeKv(), TOKEN_ENC_KEY: toBase64(crypto.getRandomValues(new Uint8Array(32))), ADMIN_TOKEN: 'Yk3pQ9vX2mLsA7nR4tWfZ8cB6dH1jG0e',
  }
  db.raw.exec(`INSERT INTO sources (id, drive_file_id, name, mime, content_hash) VALUES ('s1', 's1', 'تقرير', 'text/plain', 'md5:a')`)
  db.raw.exec(`INSERT INTO accounts (id, platform, kind, external_id, display_name, status) VALUES ('a1', 'linkedin', 'member', 'e1', 'عمر', 'active')`)
  const items = [{ sourceId: 's1', platform: 'linkedin', kind: 'text', angle: 'زاوية أولى', day: '2099-01-04', time: '07:00', why: 'ل' }]
  db.raw.prepare(`INSERT INTO plans (id, week_start, plan_json, model, status, span, choices_json) VALUES ('pl1', '2099-01-04', ?, 'm', 'approved', 'week', ?)`)
    .run(JSON.stringify({ rationale: 'ر', items }), JSON.stringify({ channels: ['linkedin'], autoImage: true }))
  db.raw.exec(`INSERT INTO posts (id, platform, type, text, status, idempotency_key, plan_id, source_id) VALUES
    ('p1', 'linkedin', 'text', 'نصُّ المنشور الأوّل كما كُتب ليراه العميل ويقول رأيه فيه قبل أن يُعتمَد ويُنشر.', 'draft', 'k1', 'pl1', 's1')`)
})

async function owner(): Promise<{ cookie: string; csrf: string }> {
  const cookie = ((await emailLogin(app, env)).headers.get('Set-Cookie') ?? '').split(';')[0]!
  const html = await (await app.request('/panel/plan/review', { headers: { Cookie: cookie } }, env)).text()
  return { cookie, csrf: /name="_csrf" value="([^"]+)"/.exec(html)?.[1] ?? '' }
}

const form = (fields: Record<string, string>): FormData => {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.set(k, v)
  return f
}

describe('رابطُ موافقة العميل (D-353)', () => {
  it('المالكُ ينشئه ويُعرض مرّةً، والقاعدةُ تحفظ بصمتَه لا رمزَه', async () => {
    const s = await owner()
    const res = await app.request('/panel/plan/share', { method: 'POST', headers: { Cookie: s.cookie }, body: form({ _csrf: s.csrf, id: 'pl1' }) }, env)
    expect(res.status).toBe(303)
    const page = await (await app.request('/panel/plan/review', { headers: { Cookie: s.cookie } }, env)).text()
    const token = /\/r\/([A-Za-z0-9_-]{43})/.exec(page)?.[1] ?? ''
    expect(token).not.toBe('')
    const row = db.raw.prepare('SELECT token_hash FROM review_links').get() as { token_hash: string }
    expect(row.token_hash).toBe(await hashToken(token))
    expect(JSON.stringify(db.raw.prepare('SELECT * FROM review_links').all())).not.toContain(token)
  })

  it('العميلُ يرى المنشورَ بلا جلسة، ويقول رأيه، فيظهر على البطاقة وفي الإشعارات', async () => {
    const { token } = await createLink(db, 'org_owner', 'pl1', 'owner')
    const view = await app.request('/r/' + token, {}, env)
    expect(view.status).toBe(200)
    expect(view.headers.get('Referrer-Policy')).toBe('no-referrer')
    const html = await view.text()
    expect(html).toContain('نصُّ المنشور الأوّل')
    expect(html).not.toContain('_csrf')
    const key = /name="key" value="([^"]+)"/.exec(html)?.[1] ?? ''
    const said = await app.request('/r/' + token, { method: 'POST', body: form({ key, verdict: 'changes', note: 'غيّروا الافتتاحيّة', at: 'i0' }) }, env)
    expect(said.status).toBe(303)
    expect(said.headers.get('Location')).toBe('/r/' + token + '?saved=1&i=1')
    expect(await (await app.request('/r/' + token + '?saved=1', {}, env)).text()).toContain('طلبتَ تعديله')

    const s = await owner()
    const review = await (await app.request('/panel/plan/review', { headers: { Cookie: s.cookie } }, env)).text()
    expect(review).toContain('العميل: يطلب تعديلًا')
    expect(review).toContain('غيّروا الافتتاحيّة')
    const notices = await (await app.request('/panel/notices', { headers: { Cookie: s.cookie } }, env)).text()
    expect(notices).toContain('يطلب العميل تعديل منشور')
  })

  it('رمزٌ خاطئ أو ملغى أو لخطّةٍ أحدث: جوابٌ واحد، ولا يُكتب رأي', async () => {
    expect((await app.request('/r/' + 'A'.repeat(43), {}, env)).status).toBe(404)
    expect((await app.request('/r/short', {}, env)).status).toBe(404)
    const { token } = await createLink(db, 'org_owner', 'pl1', 'owner')
    const s = await owner()
    await app.request('/panel/plan/share/revoke', { method: 'POST', headers: { Cookie: s.cookie }, body: form({ _csrf: s.csrf, id: 'pl1' }) }, env)
    expect(await findLink(db, token)).toBeNull()
    const res = await app.request('/r/' + token, { method: 'POST', body: form({ key: 'x', verdict: 'approve' }) }, env)
    expect(res.status).toBe(404)
    expect(db.raw.prepare('SELECT COUNT(*) AS n FROM review_verdicts').get()).toEqual({ n: 0 })

    const fresh = await createLink(db, 'org_owner', 'pl1', 'owner')
    db.raw.prepare(`INSERT INTO plans (id, week_start, plan_json, model, status, span, choices_json) VALUES ('pl2', '2099-02-01', '{"rationale":"ر","items":[]}', 'm', 'draft', 'week', '{}')`).run()
    expect((await app.request('/r/' + fresh.token, {}, env)).status).toBe(404)
  })

  it('بندٌ ليس في الخطّة أو قرارٌ غير معروف يُردّ', async () => {
    const { token } = await createLink(db, 'org_owner', 'pl1', 'owner')
    expect((await app.request('/r/' + token, { method: 'POST', body: form({ key: 'غريب', verdict: 'approve' }) }, env)).status).toBe(400)
    expect((await app.request('/r/' + token, { method: 'POST', body: form({ key: 'x', verdict: 'publish' }) }, env)).status).toBe(400)
  })
})

describe('صفحةُ العميل بهويّته (D-428)', () => {
  it('اسمُ علامة العميل وحرفاه في الرأس، و«بإدارة صدى» صغيرةً، ولا شيءَ من علامة عميلٍ آخر', async () => {
    db.raw.exec(`INSERT INTO brands (id, org_id, name, created_at) VALUES ('b_c', 'org_owner', 'مقهى النخلة', '2000-01-01 00:00:00')`)
    db.raw.exec(`INSERT INTO orgs (id, name, kind) VALUES ('org_x', 'وكالةٌ أخرى', 'agency')`)
    db.raw.exec(`INSERT INTO brands (id, org_id, name, created_at) VALUES ('b_x', 'org_x', 'متجر الغير', '1999-01-01 00:00:00')`)
    const { token } = await createLink(db, 'org_owner', 'pl1', 'owner')
    const html = await (await app.request('/r/' + token, {}, env)).text()
    expect(html).toContain('<title>مقهى النخلة — راجع منشوراتك</title>')
    expect(html).toMatch(/class="cr-mark"[^>]*>من<\/span>/)
    expect(html).toContain('class="cr-powered"')
    expect(html).not.toContain('متجر الغير')
  })

  it('الوقتُ بمنطقة العميل حين يعرفها متصفّحُه، واسمُ المنطقة بجانبه', async () => {
    const { token } = await createLink(db, 'org_owner', 'pl1', 'owner')
    const first = await (await app.request('/r/' + token, {}, env)).text()
    expect(first).toContain('7:00 ص بتوقيت الرياض')
    expect(first).toContain('sada_ctz=')
    const html = await (await app.request('/r/' + token, { headers: { Cookie: 'sada_ctz=Europe%2FLondon' } }, env)).text()
    expect(html).toContain('4:00 ص بتوقيت لندن')
  })
})

describe('واتساب ومعاينةُ الرابط و«اعتمد الكلّ» (D-453)', () => {
  beforeEach(() => {
    db.raw.exec(`INSERT INTO posts (id, platform, type, text, status, idempotency_key, plan_id, source_id) VALUES
      ('p2', 'linkedin', 'text', 'نصٌّ ثانٍ', 'draft', 'k2', 'pl1', 's1'), ('p3', 'linkedin', 'text', 'نصٌّ ثالث', 'draft', 'k3', 'pl1', 's1')`)
    const items = ['2099-01-04', '2099-01-05', '2099-01-06'].map((day, i) => ({ sourceId: 's1', platform: 'linkedin', kind: 'text', angle: 'زاوية ' + String(i), day, time: '07:00', why: 'ل' }))
    db.raw.prepare(`UPDATE plans SET plan_json = ? WHERE id = 'pl1'`).run(JSON.stringify({ rationale: 'ر', items }))
  })

  it('رابطُ العميل يُعرض مع «أرسل عبر واتساب» إلى wa.me برسالةٍ فيها الرابط، بلا سكربت', async () => {
    const s = await owner()
    await app.request('/panel/plan/share', { method: 'POST', headers: { Cookie: s.cookie }, body: form({ _csrf: s.csrf, id: 'pl1' }) }, env)
    const page = await (await app.request('/panel/plan/review', { headers: { Cookie: s.cookie } }, env)).text()
    const href = /href="(https:\/\/wa\.me\/\?text=[^"]+)"[^>]*>أرسل عبر واتساب/.exec(page)?.[1] ?? ''
    expect(href).not.toBe('')
    const text = decodeURIComponent(href.replace(/&amp;/g, '&').split('text=')[1]!)
    expect(text).toMatch(/https:\/\/sada2\.basserh\.com\/r\/[A-Za-z0-9_-]{43}$/)
  })

  it('بطاقةُ Open Graph: اسمُ العلامة وعددٌ وصورةٌ من الخادم، ولا نصَّ منشور', async () => {
    const { token } = await createLink(db, 'org_owner', 'pl1', 'owner')
    const html = await (await app.request('/r/' + token, {}, env)).text()
    const head = html.slice(0, html.indexOf('</head>'))
    expect(head).toContain('<meta property="og:title" content="')
    expect(head).toContain('<meta property="og:image" content="https://sada2.basserh.com/icons/sada.png">')
    expect(head).toContain('<meta property="og:url" content="https://sada2.basserh.com/r/' + token + '">')
    expect(head).toMatch(/og:description" content="3 منشوراتٍ بانتظار رأيك/)
    expect(head).not.toContain('نصُّ المنشور')
    expect(head).not.toContain('sada.basserh.com/')
  })

  it('«اعتمد الكلّ» يوافق على ما لا رأيَ فيه وحده، ويُبقي «أطلب تعديلًا»، بلا سكربتٍ ولا جلسة', async () => {
    const { token } = await createLink(db, 'org_owner', 'pl1', 'owner')
    const html = await (await app.request('/r/' + token, {}, env)).text()
    expect(html).toContain('اعتمد الكلّ')
    expect(html).toMatch(/<input type="hidden" name="all" value="1">/)
    // ‏منشورٌ واحدٌ في الصفحة (D-457): المفاتيحُ الثلاثة من مواضعها الثلاثة
    expect([...html.matchAll(/name="key" value="([^"]+)"/g)].length).toBe(1)
    const keys: string[] = []
    for (const i of [0, 1, 2]) keys.push(/name="key" value="([^"]+)"/.exec(await (await app.request('/r/' + token + '?i=' + String(i), {}, env)).text())?.[1] ?? '')
    expect(new Set(keys).size).toBe(3)
    await app.request('/r/' + token, { method: 'POST', body: form({ key: keys[0]!, verdict: 'changes', note: 'لا' }) }, env)
    const res = await app.request('/r/' + token, { method: 'POST', body: form({ all: '1', verdict: 'approve' }) }, env)
    expect(res.status).toBe(303)
    const rows = db.raw.prepare('SELECT item_key, verdict FROM review_verdicts ORDER BY item_key').all() as { item_key: string; verdict: string }[]
    expect(rows.filter((r) => r.verdict === 'approve').map((r) => r.item_key).sort()).toEqual([keys[1], keys[2]].sort())
    expect(rows.find((r) => r.item_key === keys[0])?.verdict).toBe('changes')
    const after = await (await app.request('/r/' + token, {}, env)).text()
    expect(after).not.toContain('name="all"')
    expect((await app.request('/r/' + token, { method: 'POST', body: form({ all: '1', verdict: 'changes' }) }, env)).status).toBe(400)
  })

  it('«اعتمد الكلّ» برمزٍ ملغى أو غريبٍ لا يكتب شيئًا', async () => {
    expect((await app.request('/r/' + 'B'.repeat(43), { method: 'POST', body: form({ all: '1', verdict: 'approve' }) }, env)).status).toBe(404)
    const { token } = await createLink(db, 'org_owner', 'pl1', 'owner')
    const s = await owner()
    await app.request('/panel/plan/share/revoke', { method: 'POST', headers: { Cookie: s.cookie }, body: form({ _csrf: s.csrf, id: 'pl1' }) }, env)
    expect((await app.request('/r/' + token, { method: 'POST', body: form({ all: '1', verdict: 'approve' }) }, env)).status).toBe(404)
    expect(db.raw.prepare('SELECT COUNT(*) AS n FROM review_verdicts').get()).toEqual({ n: 0 })
  })
})

describe('منشورٌ واحدٌ في المرّة و«شكرًا» (D-457)', () => {
  beforeEach(() => {
    db.raw.exec(`INSERT INTO posts (id, platform, type, text, status, idempotency_key, plan_id, source_id) VALUES
      ('p2', 'linkedin', 'text', 'نصٌّ ثانٍ', 'draft', 'k2', 'pl1', 's1')`)
    const items = ['2099-01-04', '2099-01-05'].map((day, i) => ({ sourceId: 's1', platform: 'linkedin', kind: 'text', angle: 'زاوية ' + String(i), day, time: '07:00', why: 'ل' }))
    db.raw.prepare(`UPDATE plans SET plan_json = ? WHERE id = 'pl1'`).run(JSON.stringify({ rationale: 'ر', items }))
  })

  it('السابقُ والتالي رابطان بلا سكربت، وسطرُ «لا تنشر الآن» فوق المنشور', async () => {
    const { token } = await createLink(db, 'org_owner', 'pl1', 'owner')
    const first = await (await app.request('/r/' + token, {}, env)).text()
    expect(first).toContain('المنشور 1 من 2')
    expect(first).toContain('href="/r/' + token + '?i=1"')
    expect(first).not.toContain('rel="prev"')
    expect(first).toContain('موافقتك لا تنشر شيئًا الآن')
    const second = await (await app.request('/r/' + token + '?i=1', {}, env)).text()
    expect(second).toContain('المنشور 2 من 2')
    expect(second).toContain('rel="prev" href="/r/' + token + '?i=0"')
    expect(second).toContain('href="/r/' + token + '?i=end"')
    const keyOf = (h: string): string => /name="key" value="([^"]+)"/.exec(h)?.[1] ?? ''
    expect(keyOf(second)).not.toBe(keyOf(first))
    expect([...second.matchAll(/name="key"/g)].length).toBe(1)
  })

  it('الرأيُ ينقل إلى التالي، وبعد الأخير «شكرًا» بملخّص ما قيل', async () => {
    const { token } = await createLink(db, 'org_owner', 'pl1', 'owner')
    for (const i of [0, 1]) {
      const html = await (await app.request('/r/' + token + '?i=' + String(i), {}, env)).text()
      const key = /name="key" value="([^"]+)"/.exec(html)?.[1] ?? ''
      const res = await app.request('/r/' + token, { method: 'POST', body: form({ key, verdict: i === 0 ? 'approve' : 'changes', at: 'i' + String(i) }) }, env)
      expect(res.headers.get('Location')).toBe('/r/' + token + '?saved=1&i=' + String(i + 1))
    }
    const end = await (await app.request('/r/' + token + '?saved=1&i=2', {}, env)).text()
    expect(end).toContain('شكرًا لك')
    expect(end).toContain('وافقتَ عليه')
    expect(end).toContain('طلبتَ تعديله')
    expect(end).not.toContain('name="key"')
    // ‏وبلا موضعٍ وقد قيل كلُّ شيء: «شكرًا» أيضًا
    expect(await (await app.request('/r/' + token, {}, env)).text()).toContain('شكرًا لك')
  })

  it('«شكرًا» وما بقي بلا رأي: زرٌّ يعود إليه', async () => {
    const { token } = await createLink(db, 'org_owner', 'pl1', 'owner')
    const end = await (await app.request('/r/' + token + '?i=end', {}, env)).text()
    expect(end).toContain('شكرًا — بقي القليل')
    expect(end).toContain('أكمل المراجعة')
    expect(end).toContain('href="/r/' + token + '?i=0"')
  })
})
