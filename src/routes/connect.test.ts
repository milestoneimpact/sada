/**
 * ‏ربطٌ بزرٍّ واحد لكلّ عميل (D-459): التطبيقُ للوكالة، والعميلُ يرى «اربط» أو الانتظار فقط.
 */
import { beforeEach, describe, expect, it } from 'vitest'
import { emailLogin } from '../test/emailLogin'
import { toBase64 } from '../lib/crypto'
import { fakeDb, fakeKv, type FakeDb } from '../test/fakes'
import { app } from '../index'
import { channelHealth, viewChannels } from '../lib/channels'
import { CONNECT_SAY, connectKind, isAgencyOrg } from '../lib/oauth/connect'
import { OWNER_ORG } from '../lib/tenancy'

const TOKEN = 'Yk3pQ9vX2mLsA7nR4tWfZ8cB6dH1jG0e'
const KEY = toBase64(crypto.getRandomValues(new Uint8Array(32)))

let db: FakeDb
let kv: ReturnType<typeof fakeKv>
let env: Record<string, unknown>
let csrf = ''

beforeEach(() => {
  db = fakeDb()
  kv = fakeKv()
  env = {
    SADA_ENV: 'staging',
    PUBLIC_BASE_URL: 'https://sada2.basserh.com',
    DRIVE_FOLDER_ID: 'folder',
    DB: db,
    KV: kv,
    TOKEN_ENC_KEY: KEY,
    ADMIN_TOKEN: TOKEN,
  }
})

function withSession(cookie: string, init: RequestInit = {}): RequestInit {
  if (init.body instanceof FormData && !init.body.has('_csrf')) init.body.set('_csrf', csrf)
  return { ...init, headers: { ...(init.headers ?? {}), Cookie: cookie } }
}

async function login(): Promise<string> {
  const response = await emailLogin(app, env)
  const cookie = (response.headers.get('Set-Cookie') ?? '').split(';')[0]!
  const page = await app.request('/panel', { headers: { Cookie: cookie } }, env)
  csrf = /name="_csrf" value="([^"]+)"/.exec(await page.text())?.[1] ?? ''
  return cookie
}

/** ‏ينشئ منظّمةَ عميلٍ وينتقل إليها — كما يفعل المالكُ من اللوحة. */
async function asClient(cookie: string): Promise<string> {
  const body = new FormData()
  body.set('name', 'عميل الأفق')
  body.set('kind', 'team')
  await app.request('/panel/orgs', withSession(cookie, { method: 'POST', body }), env)
  const org = db.raw.prepare("SELECT id FROM orgs WHERE name = 'عميل الأفق'").get() as { id: string }
  const to = new FormData()
  to.set('org', org.id)
  await app.request('/panel/orgs/switch', withSession(cookie, { method: 'POST', body: to }), env)
  return org.id
}

describe('الحكم (D-459)', () => {
  it('الوكالة منظّمة المالك وحدها، والجاهزية من الناقص', () => {
    expect(isAgencyOrg(OWNER_ORG)).toBe(true)
    expect(isAgencyOrg('org_x')).toBe(false)
    expect(connectKind([])).toBe('ready')
    expect(connectKind(['X_CLIENT_ID'])).toBe('waiting')
  })

  it('العميل بلا تطبيق يرى «بانتظار تطبيق الوكالة» لا «أكمل الإعداد»', () => {
    const [client] = viewChannels([], () => false, { client: true }).filter((v) => v.spec.id === 'x')
    const h = channelHealth(client!, new Date())
    expect(h.label).toBe(CONNECT_SAY.waiting)
    expect(h.button?.label).not.toBe('أكمل الإعداد')
    const [agency] = viewChannels([], () => false).filter((v) => v.spec.id === 'x')
    expect(channelHealth(agency!, new Date()).button?.label).toBe('أكمل الإعداد')
  })
})

describe('شاشة العميل بلا حقول مطوّر (D-459)', () => {
  it('التطبيق غير مضبوط: سطر انتظار، ولا Client ID ولا رابط عودة ولا اسم سرّ', async () => {
    const cookie = await login()
    await asClient(cookie)
    const html = await (await app.request('/panel/channels/x?tab=setup', withSession(cookie), env)).text()
    expect(html).toContain(CONNECT_SAY.waiting)
    expect(html).not.toContain('name="client_secret"')
    expect(html).not.toContain('name="client_id"')
    expect(html).not.toContain('X_CLIENT_SECRET')
    expect(html).not.toContain('/oauth/x/callback')
  })

  it('التطبيق مضبوط في أسرار Worker: زرّ «اربط» واحد يبدأ OAuth', async () => {
    env['X_CLIENT_ID'] = 'id-agency'
    env['X_CLIENT_SECRET'] = 'secret-agency-value'
    const cookie = await login()
    await asClient(cookie)
    const html = await (await app.request('/panel/channels/x?tab=setup', withSession(cookie), env)).text()
    expect(html).toContain('href="/oauth/x/start">اربط X</a>')
    expect(html).not.toContain('name="client_id"')
    expect(html).not.toContain('id-agency')
  })

  it('صفحة LinkedIn بلا التطبيق الثاني: «بانتظار المراجعة» بلا أسماء أسرار', async () => {
    const cookie = await login()
    await asClient(cookie)
    const html = await (await app.request('/panel/channels/linkedin?tab=setup', withSession(cookie), env)).text()
    expect(html).toContain(CONNECT_SAY.pagePending)
    expect(html).not.toContain('LINKEDIN_ORG_CLIENT_SECRET')
  })

  it('الوكالة ما زالت ترى دليل الضبط وحقليه', async () => {
    const cookie = await login()
    const html = await (await app.request('/panel/channels/x?tab=setup', withSession(cookie), env)).text()
    expect(html).toContain('name="client_secret"')
  })
})

describe('أسرار التطبيق للوكالة وحدها (D-459)', () => {
  it('حفظ سرّين من سياق عميل يُردّ ولا يُكتب صفّ', async () => {
    const cookie = await login()
    await asClient(cookie)
    const body = new FormData()
    body.set('platform', 'x')
    body.set('client_id', 'evil')
    body.set('client_secret', 'evil-secret-value')
    const res = await app.request('/panel/channels/app', withSession(cookie, { method: 'POST', body }), env)
    expect(res.status).toBe(303)
    const n = db.raw.prepare('SELECT COUNT(*) AS n FROM oauth_apps').get() as { n: number }
    expect(n.n).toBe(0)
  })

  it('وحذفه من سياق عميل يُردّ ويبقى الصفّ', async () => {
    const cookie = await login()
    const save = new FormData()
    save.set('platform', 'x')
    save.set('client_id', 'agency-id')
    save.set('client_secret', 'agency-secret-value')
    await app.request('/panel/channels/app', withSession(cookie, { method: 'POST', body: save }), env)
    await asClient(cookie)
    const del = new FormData()
    del.set('platform', 'x')
    await app.request('/panel/channels/app/delete', withSession(cookie, { method: 'POST', body: del }), env)
    const n = db.raw.prepare('SELECT COUNT(*) AS n FROM oauth_apps').get() as { n: number }
    expect(n.n).toBe(1)
  })

  it('«اربط» من عميل بلا تطبيق يقول إنّ الوكالة هي التي تنقص', async () => {
    const cookie = await login()
    await asClient(cookie)
    const res = await app.request('/oauth/x/start', withSession(cookie), env)
    expect(res.status).toBe(303)
    const page = await (await app.request(res.headers.get('Location')!, withSession(cookie), env)).text()
    expect(page).toContain(CONNECT_SAY.waiting)
    expect(page).not.toContain('ينقص معرّف تطبيق')
  })
})
