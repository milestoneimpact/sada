/**
 * رابطُ العميل الدائم (D-460): لكلّ عميلٍ لا لكلّ خطّة، بصمتُه وحدها في القاعدة، يُدوَّر ويُلغى، والعودةُ ببريدٍ سجّله المالك،
 * و«لم يُفتح منذ…» وتذكيرٌ بضغطة.
 */
import { beforeEach, describe, expect, it } from 'vitest'
import { emailLogin, fakeMailer } from '../test/emailLogin'
import { OWNER_EMAIL } from '../lib/ownerEmail'
import { toBase64 } from '../lib/crypto'
import { fakeDb, fakeKv, type FakeDb } from '../test/fakes'
import { hashToken } from '../lib/clientReview'
import { clientApprovalHold } from '../lib/clientGate'
import { findClientLink, idleDays, normPhone, rotateClientLink, writeContact } from '../lib/clientLink'
import { app } from '../index'

let db: FakeDb
let env: Record<string, unknown>
let sent: { to: string }[]
const mails = { get length() { return sent.filter((m) => m.to !== OWNER_EMAIL).length } }

beforeEach(() => {
  db = fakeDb()
  env = {
    SADA_ENV: 'staging', PUBLIC_BASE_URL: 'https://sada2.basserh.com', DRIVE_FOLDER_ID: 'folder',
    DB: db, KV: fakeKv(), TOKEN_ENC_KEY: toBase64(crypto.getRandomValues(new Uint8Array(32))), ADMIN_TOKEN: 'Yk3pQ9vX2mLsA7nR4tWfZ8cB6dH1jG0e',
  }
  const mailer = fakeMailer()
  env['EMAIL'] = mailer
  sent = mailer.sent
  db.raw.exec(`INSERT INTO sources (id, drive_file_id, name, mime, content_hash) VALUES ('s1', 's1', 'تقرير', 'text/plain', 'md5:a')`)
  db.raw.exec(`INSERT INTO accounts (id, platform, kind, external_id, display_name, status) VALUES ('a1', 'linkedin', 'member', 'e1', 'عمر', 'active')`)
  const items = [{ sourceId: 's1', platform: 'linkedin', kind: 'text', angle: 'زاوية', day: '2099-01-04', time: '07:00', why: 'ل' }]
  db.raw.prepare(`INSERT INTO plans (id, week_start, plan_json, model, status, span, choices_json) VALUES ('pl1', '2099-01-04', ?, 'm', 'approved', 'week', ?)`)
    .run(JSON.stringify({ rationale: 'ر', items }), JSON.stringify({ channels: ['linkedin'], autoImage: true }))
  db.raw.exec(`INSERT INTO posts (id, platform, type, text, status, idempotency_key, plan_id, source_id) VALUES
    ('p1', 'linkedin', 'text', 'نصُّ المنشور الأوّل ليراه العميل.', 'draft', 'k1', 'pl1', 's1')`)
})

async function owner(): Promise<{ cookie: string; csrf: string }> {
  const cookie = ((await emailLogin(app, env)).headers.get('Set-Cookie') ?? '').split(';')[0]!
  const html = await (await app.request('/panel/client', { headers: { Cookie: cookie } }, env)).text()
  return { cookie, csrf: /name="_csrf" value="([^"]+)"/.exec(html)?.[1] ?? '' }
}

const form = (fields: Record<string, string>): FormData => {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.set(k, v)
  return f
}

const post = (s: { cookie: string; csrf: string }, path: string, fields: Record<string, string> = {}) =>
  app.request(path, { method: 'POST', headers: { Cookie: s.cookie }, body: form({ _csrf: s.csrf, ...fields }) }, env)

describe('رابطُ العميل الدائم (D-460)', () => {
  it('المالكُ ينشئه فيُعرض مرّةً مع واتساب، والقاعدةُ تحفظ بصمتَه لا رمزَه', async () => {
    const s = await owner()
    const res = await post(s, '/panel/client/link')
    expect(res.status).toBe(303)
    const html = await (await app.request('/panel/client', { headers: { Cookie: s.cookie } }, env)).text()
    const token = /sada2\.basserh\.com\/c\/([A-Za-z0-9_-]{43})/.exec(html)?.[1] ?? ''
    expect(token).not.toBe('')
    expect(html).toContain('أرسل عبر واتساب')
    const row = db.raw.prepare('SELECT token_hash FROM client_links').get() as { token_hash: string }
    expect(row.token_hash).toBe(await hashToken(token))
    expect(JSON.stringify(db.raw.prepare('SELECT * FROM client_links').all())).not.toContain(token)
    // ‏ولا يُعرض ثانيةً
    expect(await (await app.request('/panel/client', { headers: { Cookie: s.cookie } }, env)).text()).not.toContain(token)
  })

  it('يفتح أحدثَ خطّة — وتبقى نافذةً بعد خطّةٍ جديدة — ورأيُه يقرؤه حارسُ الجدولة', async () => {
    const { token } = await rotateClientLink(db, 'org_owner', 'owner')
    const view = await app.request('/c/' + token, {}, env)
    expect(view.status).toBe(200)
    expect(view.headers.get('Referrer-Policy')).toBe('no-referrer')
    const html = await view.text()
    expect(html).toContain('نصُّ المنشور الأوّل')
    expect(html).toContain('action="/c/' + token + '"')
    expect(html).not.toContain('/r/' + token)
    const key = /name="key" value="([^"]+)"/.exec(html)?.[1] ?? ''
    const said = await app.request('/c/' + token, { method: 'POST', body: form({ key, verdict: 'approve', at: 'i0' }) }, env)
    expect(said.headers.get('Location')).toBe('/c/' + token + '?saved=1&i=1')
    expect(await clientApprovalHold(db, 'org_owner', 'p1')).toBeNull()
    expect((db.raw.prepare('SELECT opened_at FROM client_links').get() as { opened_at: string | null }).opened_at).not.toBeNull()
    // ‏رابطُ الظلّ لا يُقال «رابطٌ نافذ» في مراجعة الخطّة
    const s = await owner()
    expect(await (await app.request('/panel/plan/review', { headers: { Cookie: s.cookie } }, env)).text()).not.toContain('رابطٌ نافذ')

    db.raw.prepare(`INSERT INTO plans (id, week_start, plan_json, model, status, span, choices_json, created_at) VALUES ('pl2', '2099-02-01', '{"rationale":"ر","items":[]}', 'm', 'draft', 'week', '{}', '2999-01-01 00:00:00')`).run()
    expect((await app.request('/c/' + token, {}, env)).status).toBe(200)
  })

  it('التدويرُ والإلغاءُ يُسقطان القديم بجوابٍ واحد، ولا يُكتب رأي', async () => {
    const s = await owner()
    const { token } = await rotateClientLink(db, 'org_owner', 'owner')
    await post(s, '/panel/client/link', { rotate: '1' })
    expect(await findClientLink(db, token)).toBeNull()
    const gone = await app.request('/c/' + token, { method: 'POST', body: form({ key: 'x', verdict: 'approve' }) }, env)
    expect(gone.status).toBe(404)
    expect(await gone.text()).toContain('أرسل لي رابطَ دخول')
    expect(db.raw.prepare('SELECT COUNT(*) AS n FROM client_links WHERE revoked_at IS NULL').get()).toEqual({ n: 1 })
    await post(s, '/panel/client/link/revoke')
    expect(db.raw.prepare('SELECT COUNT(*) AS n FROM client_links WHERE revoked_at IS NULL').get()).toEqual({ n: 0 })
    expect((await app.request('/c/short', {}, env)).status).toBe(404)
  })

  it('العودةُ بالبريد: بريدٌ مسجّلٌ يصله رابطُ دخولٍ يفتح، وغيرُه الجوابُ نفسُه بلا رسالة', async () => {
    await rotateClientLink(db, 'org_owner', 'owner')
    await writeContact(db, 'org_owner', { email: 'client@example.com', phone: null })
    const later: Promise<unknown>[] = []
    const ctx = { waitUntil: (p: Promise<unknown>) => { later.push(p) }, passThroughOnException() {}, props: {} }
    const other = await app.request('/c', { method: 'POST', body: form({ email: 'nobody@example.com' }) }, env, ctx as never)
    expect(other.headers.get('Location')).toBe('/c?sent=1')
    await Promise.all(later)
    expect(mails.length).toBe(0)
    const res = await app.request('/c', { method: 'POST', body: form({ email: ' Client@Example.com ' }) }, env, ctx as never)
    expect(res.headers.get('Location')).toBe('/c?sent=1')
    await Promise.all(later)
    expect(mails.length).toBe(1)
    expect(sent.at(-1)!.to).toBe('client@example.com')
    // ‏الرمزُ لا يُحفظ: يُستخرَج من الرسالة (قد تُرمَّز) — فيُجرَّب الدخولُ بالقاعدة: صفٌّ واحدٌ ببصمةٍ لا برمز
    expect(db.raw.prepare('SELECT COUNT(*) AS n FROM client_entries').get()).toEqual({ n: 1 })
  })

  it('الجوابُ لا ينتظر الإرسال: بريدٌ مسجّلٌ يُجاب 303 قبل أن يبدأ العمل، فلا يكشف الزمنُ التسجيل (D-461)', async () => {
    await rotateClientLink(db, 'org_owner', 'owner')
    await writeContact(db, 'org_owner', { email: 'client@example.com', phone: null })
    let release: () => void = () => undefined
    const gate = new Promise<void>((r) => { release = r })
    const real = env['EMAIL'] as { send: (m: unknown) => Promise<unknown> }
    env['EMAIL'] = { send: async (m: unknown) => { await gate; return real.send(m) } }
    const later: Promise<unknown>[] = []
    const ctx = { waitUntil: (p: Promise<unknown>) => { later.push(p) }, passThroughOnException() {}, props: {} }
    const res = await app.request('/c', { method: 'POST', body: form({ email: 'client@example.com' }) }, env, ctx as never)
    expect(res.status).toBe(303)
    expect(later.length).toBe(1)
    expect(mails.length).toBe(0)
    release()
    await Promise.all(later)
    expect(mails.length).toBe(1)
  })

  it('رابطُ الدخول يفتح الصفحة، ويسقط بإلغاء الرابط الدائم', async () => {
    const { issueEntries } = await import('../lib/clientLink')
    await rotateClientLink(db, 'org_owner', 'owner')
    await writeContact(db, 'org_owner', { email: 'client@example.com', phone: null })
    const [e] = await issueEntries(db, 'client@example.com')
    expect((await app.request('/c/e/' + e!.token, {}, env)).status).toBe(200)
    const s = await owner()
    await post(s, '/panel/client/link/revoke')
    expect((await app.request('/c/e/' + e!.token, {}, env)).status).toBe(404)
  })

  it('«لم يُفتح منذ N يومًا» وتذكيرٌ بضغطة إلى واتساب برسالةٍ بلا رمز', async () => {
    const s = await owner()
    await post(s, '/panel/client/contact', { email: 'client@example.com', phone: '+966 50 123 4567' })
    const { token } = await rotateClientLink(db, 'org_owner', 'owner', new Date(Date.now() - 5 * 86_400_000))
    const html = await (await app.request('/panel/client', { headers: { Cookie: s.cookie } }, env)).text()
    expect(html).toContain('لم يفتحه العميلُ بعد — أُنشئ منذ 5 أيّام')
    expect(html).toContain('ذكّره بالبريد')
    const r = await post(s, '/panel/client/link/remind', { via: 'wa' })
    const to = r.headers.get('Location') ?? ''
    expect(to.startsWith('https://wa.me/966501234567?text=')).toBe(true)
    expect(decodeURIComponent(to)).toContain('https://sada2.basserh.com/c')
    expect(to).not.toContain(token)
    expect((db.raw.prepare('SELECT reminded_at FROM client_links WHERE revoked_at IS NULL').get() as { reminded_at: string | null }).reminded_at).not.toBeNull()
    const m = await post(s, '/panel/client/link/remind', { via: 'mail' })
    expect(m.headers.get('Location') ?? '').toMatch(/^mailto:client%40example\.com\?subject=/)
  })

  it('بياناتٌ غيرُ صالحة تُردّ ولا تُكتب', async () => {
    const s = await owner()
    await post(s, '/panel/client/contact', { email: 'not-an-email', phone: '' })
    expect(db.raw.prepare('SELECT COUNT(*) AS n FROM client_contacts').get()).toEqual({ n: 0 })
    expect(normPhone('٠٠٩٦٦٥٠١٢٣٤٥٦٧')).toBe('966501234567')
    expect(normPhone('123')).toBeNull()
    expect(idleDays({ id: 'x', createdAt: '2026-01-01 00:00:00', openedAt: null, remindedAt: null }, new Date('2026-01-04T01:00:00Z'))).toBe(3)
  })
})
