/**
 * «ابنِ الشهر» (D-502): الكلفةُ على الزرّ، والضغطُ يحجز البناءَ ويرسله إلى الطابور بالسعر الذي رآه المالك وحده.
 */
import { describe, expect, it, vi } from 'vitest'
import { emailLogin, fakeMailer } from '../test/emailLogin'
import { toBase64 } from '../lib/crypto'
import { fakeDb, fakeKv } from '../test/fakes'
import { saveSource } from '../lib/package/sync'
import { app } from '../index'

function setup() {
  const db = fakeDb()
  const sent: unknown[] = []
  const env = {
    SADA_ENV: 'staging', PUBLIC_BASE_URL: 'https://sada2.basserh.com', DRIVE_FOLDER_ID: 'folder', DB: db, KV: fakeKv(),
    TOKEN_ENC_KEY: toBase64(new Uint8Array(32).fill(3)), ADMIN_TOKEN: 'Yk3pQ9vX2mLsA7nR4tWfZ8cB6dH1jG0e', EMAIL: fakeMailer(),
    GITHUB_CONTENT_TOKEN: 'ghp_test', GENERATE_QUEUE: { send: async (m: unknown) => { sent.push(m) } },
  }
  return { db, env, sent }
}

describe('D-502 · ابنِ الشهر', () => {
  it('الصفحةُ تعرض التقديرَ على الزرّ، والضغطُ بالسعر نفسِه يحجز ويرسل، وبسعرٍ آخر لا', async () => {
    const { db, env, sent } = setup()
    const cookie = ((await emailLogin(app, env)).headers.get('Set-Cookie') ?? '').split(';')[0]!
    await saveSource(db, 'org_owner', { owner: 'o', repo: 'r', branch: 'b', root: '' })
    const page = await (await app.request('/panel/plan/build?p=2099-01', { headers: { Cookie: cookie } }, env)).text()
    expect(page).toContain('ابنِ الشهر كاملًا')
    const est = /name="estimate" value="([^"]+)"/.exec(page)![1]!
    const p = /name="p" value="([^"]+)"/.exec(page)![1]!
    expect(page).toContain('بنحو $' + est)
    const post = async (estimate: string) => {
      const form = new FormData()
      form.set('_csrf', /name="_csrf" value="([^"]+)"/.exec(page)![1]!)
      form.set('p', p); form.set('estimate', estimate); form.set('note', 'ركّز على القيادة')
      return app.request('/panel/plan/build', { method: 'POST', body: form, headers: { Cookie: cookie } }, env)
    }
    await post('999.00')
    expect(sent).toHaveLength(0)
    expect((await post(est)).status).toBe(303)
    expect(sent).toHaveLength(1)
    const row = await db.prepare('SELECT status, note, estimate FROM month_builds').first<{ status: string; note: string; estimate: number }>()
    expect(row).toEqual({ status: 'queued', note: 'ركّز على القيادة', estimate: Number(est) })
    // ‏ما دام في الطابور لا يُحجز ثانٍ
    await post(est)
    expect(sent).toHaveLength(1)
    const after = await (await app.request('/panel/plan/build?p=' + p, { headers: { Cookie: cookie } }, env)).text()
    expect(after).toContain('ننتظر دورنا')
  })
})

describe('D-504 · اعتمد الشهر', () => {
  it('يدمج draft/الشهر في الفرع المربوط، ويطلب المزامنة، ويُسجَّل', async () => {
    const { db, env, sent } = setup()
    const cookie = ((await emailLogin(app, env)).headers.get('Set-Cookie') ?? '').split(';')[0]!
    await saveSource(db, 'org_owner', { owner: 'o', repo: 'r', branch: 'social-media-video', root: '' })
    const page = await (await app.request('/panel/plan/build', { headers: { Cookie: cookie } }, env)).text()
    const calls: { url: string; body: unknown }[] = []
    vi.stubGlobal('fetch', (async (u: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ url: String(u), body: init?.body === undefined ? null : JSON.parse(String(init.body)) })
      return new Response('{"sha":"m1"}', { status: 201 })
    }) as typeof fetch)
    try {
      const form = new FormData()
      form.set('_csrf', /name="_csrf" value="([^"]+)"/.exec(page)![1]!)
      form.set('p', '2027-02')
      const res = await app.request('/panel/plan/continue/draft/merge', { method: 'POST', body: form, headers: { Cookie: cookie } }, env)
      expect(res.headers.get('Location')).toBe('/panel/package')
    } finally { vi.unstubAllGlobals() }
    expect(calls).toHaveLength(1)
    expect(calls[0]!.url).toMatch(/\/repos\/o\/r\/merges$/)
    expect(calls[0]!.body).toEqual({ base: 'social-media-video', head: 'draft/2027-02', commit_message: 'صدى: اعتمادُ 2027-02' })
    expect(sent).toEqual([{ packageSync: { sourceId: expect.any(String), force: true } }])
    const audit = await db.prepare("SELECT target, detail FROM audit_log WHERE action = 'package.merge_draft'").first()
    expect(audit).toEqual({ target: 'draft/2027-02', detail: 'merged' })
  })
})
