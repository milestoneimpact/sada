/**
 * ‏‏أزرارُ المساعدة في المحرّر و«أقرب موعد فارغ» و«استنتج النبرة» من الطرف إلى الطرف (D-464): بلا سكربت، والاقتراحُ يُعرض ولا
 * ‏يُحفظ، والضغطةُ الثانية على النصّ نفسِه لا تُنادي، و«استعمل الاقتراح» يحفظه.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { emailLogin } from '../test/emailLogin'
import { toBase64 } from '../lib/crypto'
import { fakeDb, fakeKv, type FakeDb } from '../test/fakes'
import { readBrief } from '../lib/brief'
import { app } from '../index'

let db: FakeDb
let env: Record<string, unknown>
let calls = 0
const ID = '0a1b2c3d-0001-4000-8000-000000000001'
const TEXT = 'نصُّ منشورٍ طويلٍ بما يكفي ليُختصر، فيه فكرةٌ عن الحوكمة وأثرها في المجالس، وجملةٌ ثانيةٌ تشرحها بلا رقم.'
const SHORT = 'الحوكمةُ تصنع أثرًا في المجالس، وجملةٌ تشرحها بلا رقم.'

beforeEach(() => {
  db = fakeDb()
  calls = 0
  env = {
    SADA_ENV: 'staging', PUBLIC_BASE_URL: 'https://sada2.basserh.com', DRIVE_FOLDER_ID: 'folder', ANTHROPIC_API_KEY: 'sk-test',
    DB: db, KV: fakeKv(), TOKEN_ENC_KEY: toBase64(crypto.getRandomValues(new Uint8Array(32))), ADMIN_TOKEN: 'Yk3pQ9vX2mLsA7nR4tWfZ8cB6dH1jG0e',
  }
  db.raw.exec(`INSERT INTO accounts (id, platform, kind, external_id, display_name, status) VALUES ('a1', 'linkedin', 'member', 'e1', 'عمر', 'active')`)
  db.raw.exec(`INSERT INTO posts (id, platform, type, text, status, idempotency_key) VALUES ('${ID}', 'linkedin', 'text', '${TEXT}', 'draft', 'k1')`)
  vi.stubGlobal('fetch', (async (input: unknown, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input)
    if (!url.includes('api.anthropic.com')) throw new Error('نداء غير متوقّع: ' + url)
    calls++
    const body = String(input instanceof Request ? await input.clone().text() : init?.body ?? '')
    const answer = body.includes('tone') && body.includes('اعتمدها العميل') ? { tone: 'هادئة واثقة بجمل قصيرة.' } : { text: SHORT }
    return new Response(JSON.stringify({
      id: 'm', type: 'message', role: 'assistant', model: 'claude-opus-5', stop_reason: 'end_turn',
      content: [{ type: 'text', text: JSON.stringify(answer) }], usage: { input_tokens: 300, output_tokens: 50 },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }) as typeof fetch)
})
afterEach(() => { vi.unstubAllGlobals() })

async function session(): Promise<{ cookie: string; csrf: string }> {
  const cookie = ((await emailLogin(app, env, {})).headers.get('Set-Cookie') ?? '').split(';')[0]!
  const html = await (await app.request('/panel/feed', { headers: { Cookie: cookie } }, env)).text()
  return { cookie, csrf: /name="_csrf" value="([^"]+)"/.exec(html)?.[1] ?? '' }
}
const form = (fields: Record<string, string>): FormData => {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.set(k, v)
  return f
}

describe('مساعدةُ المحرّر (D-464)', () => {
  it('الأزرارُ في المحرّر، والاقتراحُ يُعرض ولا يُحفظ، والثانيةُ لا تُنادي، و«استعمل الاقتراح» يحفظه', async () => {
    const { cookie, csrf } = await session()
    const before = await (await app.request(`/panel?open=${ID}`, { headers: { Cookie: cookie } }, env)).text()
    expect(before).toContain('action="/panel/drafts/assist"')
    expect(before).toContain('value="shorter"')
    expect(before).toContain('أقرب موعد فارغ')

    const res = await app.request('/panel/drafts/assist', { method: 'POST', body: form({ _csrf: csrf, id: ID, how: 'shorter' }), headers: { Cookie: cookie } }, env)
    expect(res.status).toBe(303)
    expect(res.headers.get('Location')).toBe(`/panel?open=${ID}#ed-assist`)
    expect(calls).toBe(1)
    const book = db.raw.prepare("SELECT COUNT(*) AS n FROM cost_ledger WHERE operation LIKE 'assist:shorter:%'").get() as { n: number }
    expect(book.n).toBe(1)
    expect((db.raw.prepare('SELECT text FROM posts WHERE id = ?').get(ID) as { text: string }).text).toBe(TEXT)

    const shown = await (await app.request(`/panel?open=${ID}`, { headers: { Cookie: cookie } }, env)).text()
    expect(shown).toContain('id="ed-suggest"')
    expect(shown).toContain(SHORT)

    await app.request('/panel/drafts/assist', { method: 'POST', body: form({ _csrf: csrf, id: ID, how: 'shorter' }), headers: { Cookie: cookie } }, env)
    expect(calls).toBe(1)

    const use = await app.request('/panel/drafts/decide', { method: 'POST', body: form({ _csrf: csrf, id: ID, do: 'save', from: 'editor', text: SHORT }), headers: { Cookie: cookie } }, env)
    expect(use.status).toBe(303)
    expect((db.raw.prepare('SELECT text FROM posts WHERE id = ?').get(ID) as { text: string }).text).toBe(SHORT)
    const after = await (await app.request(`/panel?open=${ID}`, { headers: { Cookie: cookie } }, env)).text()
    expect(after).not.toContain('id="ed-suggest"')
  })

  it('«استنتج النبرة» يكتبها في الموجز ويعود إليه', async () => {
    const { cookie, csrf } = await session()
    for (let i = 0; i < 3; i++) {
      db.raw.exec(`INSERT INTO posts (id, platform, type, text, status, idempotency_key, approved_at) VALUES ('t${i}', 'linkedin', 'text', 'منشورٌ معتمَد ${i}', 'approved', 'kt${i}', datetime('now'))`)
    }
    const page = await (await app.request('/panel/client', { headers: { Cookie: cookie } }, env)).text()
    expect(page).toContain('action="/panel/client/tone"')
    const res = await app.request('/panel/client/tone', { method: 'POST', body: form({ _csrf: csrf }), headers: { Cookie: cookie } }, env)
    expect(res.status).toBe(303)
    expect(res.headers.get('Location')).toBe('/panel/client#brief')
    expect((await readBrief(db, 'org_owner')).tone).toBe('هادئة واثقة بجمل قصيرة.')
    expect(calls).toBe(1)
  })
})
