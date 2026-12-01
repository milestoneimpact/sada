/**
 * العميلُ التجريبيّ (D-462): محتوى مزروعٌ يُستكشَف، و«تجريبي» حيث يُرى، ولا نشرَ ولا إنفاقَ منه في أيّ طبقة، ويُزال بضغطة.
 */
import { beforeEach, describe, expect, it } from 'vitest'
import { emailLogin } from '../test/emailLogin'
import { toBase64 } from '../lib/crypto'
import { fakeDb, fakeKv, type FakeDb } from '../test/fakes'
import { createDemo, demoOrgId, DEMO_SAY, removeDemo } from '../lib/demo'
import { checkAllowance } from '../lib/limits'
import { publishPost } from '../lib/publish/publisher'
import { listOrgs } from '../lib/tenancy'
import { app } from '../index'

let db: FakeDb
let env: Record<string, unknown>

beforeEach(() => {
  db = fakeDb()
  env = {
    SADA_ENV: 'staging', PUBLIC_BASE_URL: 'https://sada2.basserh.com', DRIVE_FOLDER_ID: 'folder',
    DB: db, KV: fakeKv(), TOKEN_ENC_KEY: toBase64(crypto.getRandomValues(new Uint8Array(32))), ADMIN_TOKEN: 'Yk3pQ9vX2mLsA7nR4tWfZ8cB6dH1jG0e',
  }
})

const count = (sql: string, ...args: string[]): number => (db.raw.prepare(sql).get(...args) as { n: number }).n

async function owner(): Promise<{ cookie: string; csrf: string }> {
  const cookie = ((await emailLogin(app, env)).headers.get('Set-Cookie') ?? '').split(';')[0]!
  const html = await (await app.request('/panel/settings', { headers: { Cookie: cookie } }, env)).text()
  return { cookie, csrf: /name="_csrf" value="([^"]+)"/.exec(html)?.[1] ?? '' }
}

const post = (s: { cookie: string; csrf: string }, path: string, fields: Record<string, string> = {}) => {
  const f = new FormData()
  for (const [k, v] of Object.entries({ _csrf: s.csrf, ...fields })) f.set(k, v)
  return app.request(path, { method: 'POST', headers: { Cookie: s.cookie }, body: f }, env)
}

describe('العميلُ التجريبيّ (D-462)', () => {
  it('يُزرع بخطّةٍ ومنشوراتٍ ورأيِ عميل، مرّةً واحدة، ومعلَّمًا', async () => {
    const first = await createDemo(db)
    expect(first.created).toBe(true)
    expect((await createDemo(db)).id).toBe(first.id)
    expect(count('SELECT COUNT(*) AS n FROM orgs WHERE is_demo = 1')).toBe(1)
    expect(count('SELECT COUNT(*) AS n FROM plans WHERE org_id = ?', first.id)).toBe(1)
    expect(count('SELECT COUNT(*) AS n FROM posts WHERE org_id = ?', first.id)).toBe(4)
    expect(count("SELECT COUNT(*) AS n FROM posts WHERE org_id = ? AND status IN ('queued', 'published')", first.id)).toBe(0)
    expect(count('SELECT COUNT(*) AS n FROM review_verdicts WHERE org_id = ?', first.id)).toBe(2)
    expect((await listOrgs(db)).find((o) => o.id === first.id)?.demo).toBe(true)
  })

  it('القاعدةُ ترفض الجدولةَ والنشرَ ومحاولتَه وسطرَ الدفتر والرمز', async () => {
    const { id } = await createDemo(db)
    const p = (db.raw.prepare('SELECT id, idempotency_key FROM posts WHERE org_id = ? LIMIT 1').get(id) as { id: string; idempotency_key: string })
    expect(() => db.raw.prepare("UPDATE posts SET status = 'queued', approved_at = datetime('now'), scheduled_at = '2099-01-01 00:00:00' WHERE id = ?").run(p.id)).toThrow(/demo_org/)
    expect(() => db.raw.prepare(`INSERT INTO publish_attempts (id, post_id, idempotency_key, attempt_no, request_json, status, org_id)
      VALUES ('x', ?, ?, 1, '{}', 'sent', ?)`).run(p.id, p.idempotency_key, id)).toThrow(/demo_org/)
    expect(() => db.raw.prepare(`INSERT INTO cost_ledger (id, provider, operation, units, unit_cost, total, org_id)
      VALUES ('c', 'x', 'publish', 1, 0.01, 0.01, ?)`).run(id)).toThrow(/demo_org/)
    // ‏ومنظّمةٌ حقيقيّةٌ لا تتأثّر
    db.raw.prepare(`INSERT INTO cost_ledger (id, provider, operation, units, unit_cost, total, org_id)
      VALUES ('c2', 'x', 'publish', 1, 0.01, 0.01, 'org_owner')`).run()
  })

  it('مستهلكُ الطابور يردّه بلا نداءٍ ولا محاولةٍ ولا دفتر، وحارسُ الإنفاق يردّه', async () => {
    const { id } = await createDemo(db)
    const p = (db.raw.prepare("SELECT id FROM posts WHERE org_id = ? AND status = 'approved'").get(id) as { id: string })
    let calls = 0
    const out = await publishPost({ db, encKey: env['TOKEN_ENC_KEY'] as string, fetchImpl: async () => { calls += 1; return new Response('{}') } }, { postId: p.id })
    expect(out).toEqual({ kind: 'failed', reason: 'demo_org', retryable: false })
    expect(calls).toBe(0)
    expect(count('SELECT COUNT(*) AS n FROM publish_attempts')).toBe(0)
    expect(count('SELECT COUNT(*) AS n FROM cost_ledger')).toBe(0)
    expect((await checkAllowance(db, 'publish', id)).blocker).toEqual({ kind: 'demo' })
    expect((await checkAllowance(db, 'publish', 'org_owner')).blocker).toBeNull()
  })

  it('من اللوحة: يُفتح بضغطة، ويُعلَّم «تجريبي»، وتُردّ الجدولةُ والربط، ويُزال بضغطة', async () => {
    const s = await owner()
    const made = await post(s, '/panel/orgs/demo')
    expect(made.status).toBe(303)
    expect(made.headers.get('Location')).toBe('/panel/plan/review')
    const id = await demoOrgId(db)
    expect(id).not.toBeNull()

    const opened = await app.request('/panel/plan/review', { headers: { Cookie: s.cookie } }, env)
    const page = await opened.text()
    expect(page).toContain('data-demo')
    expect(page).toContain('<b>تجريبي</b>')
    expect(page).toContain('action="/panel/orgs/demo/remove"')

    const p = (db.raw.prepare("SELECT id FROM posts WHERE org_id = ? AND status = 'approved'").get(id) as { id: string })
    const sched = await post(s, '/panel/drafts/schedule', { id: p.id, at: '2099-01-01T10:00' })
    expect(sched.status).toBe(303)
    expect(sched.headers.get('Location')).toBe('/panel')
    expect(await (await app.request('/panel', { headers: { Cookie: s.cookie } }, env)).text()).toContain(DEMO_SAY.slice(0, 20))
    expect(count("SELECT COUNT(*) AS n FROM posts WHERE org_id = ? AND status = 'queued'", id!)).toBe(0)
    const oauth = await app.request('/oauth/linkedin/start', { headers: { Cookie: s.cookie } }, env)
    expect(oauth.headers.get('Location')).toBe('/panel')

    const gone = await post(s, '/panel/orgs/demo/remove')
    expect(gone.status).toBe(303)
    expect(count('SELECT COUNT(*) AS n FROM orgs WHERE id = ?', id!)).toBe(0)
    expect(count('SELECT COUNT(*) AS n FROM posts WHERE org_id = ?', id!)).toBe(0)
    expect(count('SELECT COUNT(*) AS n FROM plans WHERE org_id = ?', id!)).toBe(0)
  })

  it('الإزالةُ لا تمسّ منظّمةً ليست تجريبيّة', async () => {
    expect(await removeDemo(db, 'org_owner')).toBeNull()
    expect(count("SELECT COUNT(*) AS n FROM orgs WHERE id = 'org_owner'")).toBe(1)
  })
})
