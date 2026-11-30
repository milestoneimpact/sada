/** قوالبُ المواسم من الطرف إلى الطرف (D-465): الشاشةُ بلا سكربت، والمختارُ يمرّ بـ«هذا ما فهمته» ثمّ يُبنى مسوّداتٍ لا تُجدوَل. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { emailLogin } from '../test/emailLogin'
import { toBase64 } from '../lib/crypto'
import { fakeDb, fakeKv, type FakeDb } from '../test/fakes'
import { nextDate, OCCASIONS } from '../lib/plan/occasions'
import { app } from '../index'

let db: FakeDb
let env: Record<string, unknown>

beforeEach(() => {
  db = fakeDb()
  env = {
    SADA_ENV: 'staging', PUBLIC_BASE_URL: 'https://sada2.basserh.com', DRIVE_FOLDER_ID: 'folder',
    DB: db, KV: fakeKv(), TOKEN_ENC_KEY: toBase64(crypto.getRandomValues(new Uint8Array(32))), ADMIN_TOKEN: 'Yk3pQ9vX2mLsA7nR4tWfZ8cB6dH1jG0e',
  }
  db.raw.exec(`INSERT INTO accounts (id, platform, kind, external_id, display_name, status) VALUES ('a1', 'linkedin', 'member', 'e1', 'عمر', 'active'), ('a2', 'x', 'member', 'e2', 'عمر', 'active')`)
  vi.stubGlobal('fetch', (async (input: unknown) => { throw new Error('نداء غير متوقّع: ' + String(input)) }) as typeof fetch)
})
afterEach(() => { vi.unstubAllGlobals() })

describe('قوالبُ المواسم (D-465)', () => {
  it('الشاشةُ تقترح التواريخ وتُعدَّل، والمختارُ يُبنى مسوّداتٍ بلا نداءٍ ولا جدولة', async () => {
    const cookie = ((await emailLogin(app, env)).headers.get('Set-Cookie') ?? '').split(';')[0]!
    const seat = await (await app.request('/panel/plan/import', { headers: { Cookie: cookie } }, env)).text()
    expect(seat).toContain('href="/panel/plan/occasions"')
    const screen = await (await app.request('/panel/plan/occasions', { headers: { Cookie: cookie } }, env)).text()
    const csrf = /name="_csrf" value="([^"]+)"/.exec(screen)?.[1] ?? ''
    expect(screen).not.toContain('<script src')
    for (const o of OCCASIONS) expect(screen).toContain(`name="id" value="${o.id}"`)
    expect(screen).toContain('يثبت برؤية الهلال')
    const today = new Date().toISOString().slice(0, 10)
    expect(screen).toContain(`value="${nextDate(OCCASIONS[0]!, today)}"`)

    const empty = new FormData(); empty.set('_csrf', csrf)
    const none = await app.request('/panel/plan/occasions', { method: 'POST', body: empty, headers: { Cookie: cookie } }, env)
    expect(none.headers.get('Location')).toBe('/panel/plan/occasions')

    const f = new FormData()
    f.set('_csrf', csrf); f.set('id', 'national-day'); f.set('date', '2099-09-22'); f.set('platform', 'linkedin')
    f.set('text', 'اليومُ الوطنيّ، نحتفي مع الوطن بذكرى توحيده ونفخر بأن نكون جزءًا من نهضته.')
    const res = await app.request('/panel/plan/occasions', { method: 'POST', body: f, headers: { Cookie: cookie } }, env)
    const to = res.headers.get('Location') ?? ''
    expect(to).toMatch(/^\/panel\/plan\/import\/preview\?k=/)
    expect(db.raw.prepare('SELECT count(*) AS n FROM posts').get()).toEqual({ n: 0 })
    const preview = await (await app.request(to, { headers: { Cookie: cookie } }, env)).text()
    expect(preview).toContain('هذا ما فهمته')
    const ok = new FormData(); ok.set('_csrf', csrf); ok.set('k', new URL(to, 'http://x').searchParams.get('k') ?? '')
    const built = await app.request('/panel/plan/import/confirm', { method: 'POST', body: ok, headers: { Cookie: cookie } }, env)
    expect(built.headers.get('Location')).toBe('/panel/plan/review')
    const posts = db.raw.prepare('SELECT platform, status, scheduled_at, idempotency_key FROM posts ORDER BY platform').all() as { platform: string; status: string; scheduled_at: string | null; idempotency_key: string }[]
    expect(posts.map((p) => [p.platform, p.status, p.scheduled_at])).toEqual([['linkedin', 'draft', null]])
    for (const p of posts) expect(p.idempotency_key).not.toBe('')
    expect(db.raw.prepare("SELECT count(*) AS n FROM plan_items").get()).toEqual({ n: 1 })
  })
})
