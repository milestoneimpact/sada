/**
 * رابطُ موافقة العميل (D-353) من طرفه إلى طرفه: المالكُ ينشئه، والعميلُ يفتحه بلا جلسة ويقول رأيه، والرأيُ على البطاقة وفي
 * الإشعارات — والرابطُ لا يفتح بعد إلغائه ولا لخطّةٍ أحدث، والقاعدةُ لا تحفظ رمزَه.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { emailLogin } from '../test/emailLogin'
import { toBase64 } from '../lib/crypto'
import { fakeDb, fakeKv, type FakeDb } from '../test/fakes'
import { createLink, findLink, hashToken, identityFrom, initialsOf } from '../lib/clientReview'
import { CAFE_TEXTS, cafeCards } from '../test/cafeFixture'
import { clientReviewScreen, deadline, dueAt, hourPhrase, type ClientCard } from './ui/clientReviewView'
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
    expect(html).toMatch(/class="cr-mark"[^>]*>م<\/span>/)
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
    // ‏معطَّلٌ قبل آخر منشور (D-478)، ومفعَّلٌ فيه
    expect(await (await app.request('/r/' + token, {}, env)).text()).toContain('data-approve-all="locked"')
    const html = await (await app.request('/r/' + token + '?i=2', {}, env)).text()
    expect(html).toContain('وافقتُ على الكلّ (3)')
    // ‏تحت بطاقة المنشور لا فوقها (D-470)
    expect(html.indexOf('name="all"')).toBeGreaterThan(html.indexOf('class="cr-list"'))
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

  describe('ما فات موعدُه لا يقبل رأيًا من الخادم (D-479)', () => {
    afterEach(() => { vi.useRealTimers() })
    it('«وافقتُ على الكلّ» وطلبٌ مصنوع لا يكتبان رأيًا في منشورٍ فات موعده', async () => {
      const { token } = await createLink(db, 'org_owner', 'pl1', 'owner')
      const key = /name="key" value="([^"]+)"/.exec(await (await app.request('/r/' + token, {}, env)).text())?.[1] ?? ''
      db.raw.exec(`UPDATE review_links SET expires_at = '2199-01-01T00:00:00Z'`)
      // ‏ساعةٌ مثبَّتة بعد مواعيد الخطّة كلِّها (2099-01-04…) — لا ساعةَ حائط (D-467)
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(new Date('2099-03-01T00:00:00Z'))
      const page = await (await app.request('/r/' + token + '?i=2', {}, env)).text()
      expect(page).not.toContain('وافقتُ على الكلّ (')
      expect((await app.request('/r/' + token, { method: 'POST', body: form({ all: '1', verdict: 'approve' }) }, env)).status).toBe(303)
      expect((await app.request('/r/' + token, { method: 'POST', body: form({ key, verdict: 'approve' }) }, env)).status).toBe(409)
      expect(db.raw.prepare('SELECT COUNT(*) AS n FROM review_verdicts').get()).toEqual({ n: 0 })
    })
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
      const res = await app.request('/r/' + token, { method: 'POST', body: form({ key, verdict: i === 0 ? 'approve' : 'changes', note: i === 0 ? '' : 'اختصره', at: 'i' + String(i) }) }, env)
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

describe('صقلُ صفحة العميل (D-470)', () => {
  it('حرفُ العلامة واحد: «مقهى النخلة» و«من مقهى النخلة» ← «م»، و«Acme Co» ← «A»', () => {
    expect(initialsOf('مقهى النخلة')).toBe('م')
    expect(initialsOf('من مقهى النخلة')).toBe('م')
    expect(initialsOf('Acme Co')).toBe('A')
    expect(initialsOf('النخلة')).toBe('ن')
    expect(initialsOf('  ')).toBe('ص')
  })

  it('لا جلبَ مسبقًا ولا ذكرَ لـ/panel/ في صفحة العميل ولا في «شكرًا»', async () => {
    const { token } = await createLink(db, 'org_owner', 'pl1', 'owner')
    const view = await (await app.request('/r/' + token, {}, env)).text()
    const end = await (await app.request('/r/' + token + '?i=end&saved=1', {}, env)).text()
    for (const h of [view, end]) {
      expect(h).not.toContain('speculationrules')
      expect(h).not.toContain('/panel/')
    }
  })

  it('«أطلب تعديلًا» بلا ملحوظة يُردّ بخطأ الحقل ولا يُكتب، و«موافق» يقبل الفارغة', async () => {
    const { token } = await createLink(db, 'org_owner', 'pl1', 'owner')
    const html = await (await app.request('/r/' + token, {}, env)).text()
    expect(html).not.toContain('(اختياريّة)')
    expect(html).toContain('placeholder="مثلاً: غيّر الصورة، اختصر النصّ"')
    const key = /name="key" value="([^"]+)"/.exec(html)?.[1] ?? ''
    const bad = await app.request('/r/' + token, { method: 'POST', body: form({ key, verdict: 'changes', note: '   ', at: 'i0' }) }, env)
    expect(bad.status).toBe(422)
    const body = await bad.text()
    expect(body).toContain('اكتب ما تريد تغييره')
    expect(body).toContain('aria-invalid="true"')
    expect(body).toContain('name="key" value="' + key + '"')
    expect(db.raw.prepare('SELECT COUNT(*) AS n FROM review_verdicts').get()).toEqual({ n: 0 })
    const ok = await app.request('/r/' + token, { method: 'POST', body: form({ key, verdict: 'approve', note: '', at: 'i0' }) }, env)
    expect(ok.status).toBe(303)
    expect(db.raw.prepare('SELECT verdict FROM review_verdicts').get()).toEqual({ verdict: 'approve' })
  })

  it('المهلةُ سطرٌ واحد: باقٍ N أيام · اليوم، وتنبيهٌ عند يومٍ، و«انتهت المهلة» بعدها', () => {
    const now = new Date('2026-11-14T08:00:00Z')
    expect(deadline('2026-11-20T08:00:00Z', now)).toEqual({ text: 'باقٍ 6 أيام · الجمعة 20 نوفمبر', warn: false })
    expect(deadline('2026-11-14T20:00:00Z', now)).toEqual({ text: 'تنتهي اليوم · السبت 14 نوفمبر', warn: true })
    expect(deadline('2026-11-13T08:00:00Z', now)).toEqual({ text: 'انتهت المهلة', warn: true })
  })

  it('المهلةُ بمنطقة القارئ (D-471): اليومُ والعدد تقويميّان، لا يومُ غرينتش', () => {
    const now = new Date('2026-11-14T08:00:00Z')
    // ‏22:30Z يوم 20 هو 01:30 فجرَ السبت 21 في الرياض.
    expect(deadline('2026-11-20T22:30:00Z', now, 'Asia/Riyadh')).toEqual({ text: 'باقٍ 7 أيام · السبت 21 نوفمبر', warn: false })
    expect(deadline('2026-11-20T22:30:00Z', now, 'UTC')).toEqual({ text: 'باقٍ 6 أيام · الجمعة 20 نوفمبر', warn: false })
    // ‏أقلُّ من ٢٤ ساعة لكنّها غدًا: يومٌ واحد بيوم الغد، لا «اليوم».
    expect(deadline('2026-11-15T06:00:00Z', new Date('2026-11-14T20:00:00Z'), 'Asia/Riyadh')).toEqual({ text: 'باقٍ يومٌ واحد · الأحد 15 نوفمبر', warn: true })
    expect(deadline('2026-11-14T20:30:00Z', new Date('2026-11-14T20:00:00Z'), 'Asia/Riyadh')).toEqual({ text: 'تنتهي اليوم · السبت 14 نوفمبر', warn: true })
  })

  const card = (key: string, day: string): ClientCard => ({
    mediaSrc: null,
    card: { index: 0, key, item: { sourceId: 's', platform: 'linkedin', kind: 'text', angle: 'ز', day, time: '07:00', why: 'ل' }, post: { id: 'p' + key, text: 'نصّ', status: 'draft', scheduledAt: null }, mediaId: null, gaps: [] } as never,
  })
  const base = { token: 'T'.repeat(43), orgName: 'مقهى', initials: 'م', authors: {}, zone: 'Asia/Riyadh', clientZone: null, saved: false, now: new Date('2026-11-14T08:00:00Z') }

  it('منشورٌ فات موعده يحمل شارة «فات موعده»، والقادمُ لا', () => {
    const cards = [card('a', '2026-11-10'), card('b', '2026-11-20')]
    const past = clientReviewScreen({ ...base, cards, verdicts: new Map(), expiresAt: null, at: 0 })
    const next = clientReviewScreen({ ...base, cards, verdicts: new Map(), expiresAt: null, at: 1 })
    expect(past).toContain('فات موعده')
    expect(next).not.toContain('فات موعده')
    expect(clientReviewScreen({ ...base, cards, verdicts: new Map(), expiresAt: '2026-11-20T08:00:00Z', at: 0 })).toMatch(/class="ph-kpi cr-due"><b>باقٍ 6 أيام · الجمعة 20 نوفمبر<\/b>/)
  })

  it('«وافقتُ على الكلّ (N)» لا يعدّ ما فات موعده ولا يعرض عنوانه (D-479)', () => {
    const cards = [card('a', '2026-11-10'), card('b', '2026-11-20'), card('c', '2026-11-21')]
    ;(cards[0]!.card.post as { text: string }).text = 'منشورٌ فائت'
    const out = clientReviewScreen({ ...base, cards, verdicts: new Map(), expiresAt: null, at: 2 })
    expect(out).toContain('وافقتُ على الكلّ (2)')
    expect(out.slice(out.indexOf('cr-sum'))).not.toContain('منشورٌ فائت')
  })

  it('«وافقتُ على الكلّ (N)» بعدد ما لا رأيَ فيه، ويختفي عند الصفر؛ و«شكرًا» أوّلُ ما تحت الرأس بلا شريط «حُفظ»', () => {
    const cards = [card('a', '2026-11-20'), card('b', '2026-11-21')]
    const one = new Map([['a', { itemKey: 'a', verdict: 'approve' as const, note: '', at: 'x' }]])
    expect(clientReviewScreen({ ...base, cards, verdicts: one, expiresAt: null, at: 1 })).toContain('وافقتُ على الكلّ (1)')
    const both = new Map([...one, ['b', { itemKey: 'b', verdict: 'approve' as const, note: '', at: 'x' }]])
    const end = clientReviewScreen({ ...base, cards, verdicts: both, expiresAt: null, saved: true, at: 'end' })
    expect(end).not.toContain('name="all"')
    expect(end).not.toContain('cr-saved')
    expect(end.slice(end.indexOf('</header>'), end.indexOf('cr-thanks'))).not.toMatch(/<(p|form|div) /)
    expect(clientReviewScreen({ ...base, cards, verdicts: one, expiresAt: null, saved: true, at: 1 })).toContain('cr-saved')
  })

  describe('صقلُ صفحة العميل (D-478)', () => {
    it('الرأسُ باسم الوكالة وشعارها، ويعود إلى اسم المنظّمة حين يفرغان', () => {
      expect(identityFrom(['علامتي'], { name: 'مقهى النخلة', brand_name: 'وكالة رواء', brand_logo_url: 'https://cdn.example.com/l.png', brand_whatsapp: '+966 50 123 4567' }))
        .toEqual({ name: 'وكالة رواء', initials: 'و', logoUrl: 'https://cdn.example.com/l.png', whatsapp: '966501234567' })
      expect(identityFrom([], { name: 'مقهى النخلة', brand_name: null, brand_logo_url: 'javascript:alert(1)', brand_whatsapp: null }))
        .toEqual({ name: 'مقهى النخلة', initials: 'م', logoUrl: null, whatsapp: null })
      const cards = [card('a', '2026-11-20')]
      const withLogo = clientReviewScreen({ ...base, cards, verdicts: new Map(), expiresAt: null, at: 0, logoUrl: 'https://cdn.example.com/l.png' })
      expect(withLogo).toContain('class="cr-logo" src="https://cdn.example.com/l.png"')
      expect(clientReviewScreen({ ...base, cards, verdicts: new Map(), expiresAt: null, at: 0 })).toContain('class="cr-mark"')
    })

    it('التذييلُ مصحَّح، وبإدارة صدى', () => {
      const out = clientReviewScreen({ ...base, cards: [card('a', '2026-11-20')], verdicts: new Map(), expiresAt: null, at: 0 })
      expect(out).toContain('صفحةُ مراجعةٍ خاصّةٌ بك — لا تشاركها')
      expect(out).toContain('بإدارة صدى')
    })

    it('الموعدُ في سطرٍ عريض وتحته «الوقت غير مناسب؟»', () => {
      const out = clientReviewScreen({ ...base, cards: [card('a', '2026-11-08')], verdicts: new Map(), expiresAt: null, at: 0, now: new Date('2026-11-07T10:00:00Z') })
      expect(out).toContain('<b>يُنشر: الأحد 8 نوفمبر، 7 صباحاً</b>')
      expect(out).toContain('الوقت غير مناسب؟ اكتبه في الملاحظة')
      expect(hourPhrase('15:30')).toBe('3:30 مساءً')
      expect(hourPhrase('12:00 م')).toBe('12 مساءً')
    })

    it('المهلةُ أقربُ الموعدين: انتهاءُ الرابط أو أقربُ منشورٍ لم يُنشر', () => {
      const now = new Date('2026-11-14T08:00:00Z')
      const cards = [card('a', '2026-11-10'), card('b', '2026-11-16'), card('c', '2026-11-25')]
      // ‏البندُ b في 16 نوفمبر 07:00 الرياض = 04:00Z — قبل انتهاء الرابط في 20
      expect(dueAt('2026-11-20T08:00:00Z', cards, 'Asia/Riyadh', now)).toBe('2026-11-16T04:00:00.000Z')
      expect(dueAt('2026-11-15T08:00:00Z', cards, 'Asia/Riyadh', now)).toBe('2026-11-15T08:00:00.000Z')
      expect(dueAt(null, [card('a', '2026-11-10')], 'Asia/Riyadh', now)).toBeNull()
      const out = clientReviewScreen({ ...base, cards, verdicts: new Map(), expiresAt: '2026-11-20T08:00:00Z', at: 1, now })
      expect(out).toContain('باقٍ يومان · ')
    })

    it('ما فات موعدُه: شارةٌ وأزرارُ قرارٍ معطَّلة', () => {
      const out = clientReviewScreen({ ...base, cards: [card('a', '2026-11-10'), card('b', '2026-11-20')], verdicts: new Map(), expiresAt: null, at: 0 })
      expect(out).toContain('فات موعده')
      expect(out).toMatch(/name="verdict" value="approve" disabled/)
      expect(out).toMatch(/name="verdict" value="changes" disabled/)
      const ok = clientReviewScreen({ ...base, cards: [card('a', '2026-11-10'), card('b', '2026-11-20')], verdicts: new Map(), expiresAt: null, at: 1 })
      expect(ok).not.toMatch(/value="approve" disabled/)
    })

    it('الملحوظةُ مطويّةٌ خلف «أطلب تعديلًا»، وتُفتح بخطئها', () => {
      const cards = [card('a', '2026-11-20')]
      const out = clientReviewScreen({ ...base, cards, verdicts: new Map(), expiresAt: null, at: 0 })
      expect(out).toMatch(/<details class="cr-edit">\s*<summary[^>]*>أطلب تعديلًا<\/summary>/)
      expect(out).toContain('ماذا تريد أن نغيّر؟')
      expect(out).toMatch(/<textarea[^>]*autofocus/)
      expect(clientReviewScreen({ ...base, cards, verdicts: new Map(), expiresAt: null, noteError: { key: 'a' } })).toContain('<details class="cr-edit" open>')
    })

    it('«وافقتُ على الكلّ» معطَّلٌ قبل آخر منشور، ويؤكّد بعناوينها فيه', () => {
      const cards = [card('a', '2026-11-20'), card('b', '2026-11-21')]
      const first = clientReviewScreen({ ...base, cards, verdicts: new Map(), expiresAt: null, at: 0 })
      expect(first).toContain('data-approve-all="locked"')
      expect(first).not.toContain('name="all"')
      expect(first).toMatch(/وافقتُ على الكلّ \(2\)/)
      const lastPage = clientReviewScreen({ ...base, cards, verdicts: new Map(), expiresAt: null, at: 1 })
      expect(lastPage).toContain('name="all"')
      expect(lastPage).toContain('class="cr-all-confirm"')
      expect(lastPage).toContain('<li>نصّ</li>')
    })

    it('العدّادُ «راجعتَ X من N»، و«التالي» بعرض الصفحة، وصندوقُ «الصورة قيد الإعداد»', () => {
      const cards = [card('a', '2026-11-20'), card('b', '2026-11-21')]
      const one = new Map([['a', { itemKey: 'a', verdict: 'approve' as const, note: '', at: 'x' }]])
      const out = clientReviewScreen({ ...base, cards, verdicts: one, expiresAt: null, at: 0 })
      expect(out).toContain('راجعتَ 1 من 2')
      expect(out).toMatch(/class="cr-next"><a class="btn btn-secondary" href="[^"]+\?i=1"[^>]*>[\s\S]{0,80}التالي/)
      expect(out).toContain('الصورة قيد الإعداد')
    })

    it('«شكرًا» تعد برابطٍ جديد حين طُلب تعديل، وتربط واتساب الوكالة', () => {
      const cards = [card('a', '2026-11-20')]
      const v = new Map([['a', { itemKey: 'a', verdict: 'changes' as const, note: 'أقصر', at: 'x' }]])
      const out = clientReviewScreen({ ...base, cards, verdicts: v, expiresAt: null, at: 'end', whatsapp: '966501234567' })
      expect(out).toContain('سيصلك رابطٌ جديد بالتعديل خلال يوم عمل')
      expect(out).toContain('href="https://wa.me/966501234567"')
      expect(out).toContain('افتح المنشور 1 على')
      const ok = clientReviewScreen({ ...base, cards, verdicts: new Map([['a', { itemKey: 'a', verdict: 'approve' as const, note: '', at: 'x' }]]), expiresAt: null, at: 'end' })
      expect(ok).not.toContain('سيصلك رابطٌ جديد')
      expect(ok).not.toContain('wa.me')
    })

    it('لا رمزَ ولا سرَّ في الصفحة', () => {
      const out = clientReviewScreen({ ...base, cards: [card('a', '2026-11-20')], verdicts: new Map(), expiresAt: null, at: 0 })
      expect(out).not.toMatch(/access_token|refresh_token|client_secret|TOKEN_ENC_KEY/)
    })

    it('عيّنةُ المقهى نصوصُ مقهى، ولا «مجلس الإدارة»', () => {
      expect(CAFE_TEXTS.join(' ')).not.toContain('مجلس الإدارة')
      expect(CAFE_TEXTS.join(' ')).toMatch(/قهوة|مشروب/)
      const out = cafeCards([{ post: { text: 'مجلس الإدارة' } }, { post: null }])
      expect(JSON.stringify(out)).not.toContain('مجلس الإدارة')
    })
  })
})
