/**
 * **«منشورات جديدة»** (D-387): المختارُ ثلاثُ بطاقاتٍ إلى الطرق الثلاثة القائمة، وللمحرّر فأعلى (القارئُ يُردّ إلى جدول النشر)؛
 * والاعتمادُ من المراجعة يهبط في جدول النشر؛ و«اعتمد فقط» غائبٌ عن المراجعة وجدول النشر والرئيسيّة؛ وجدولُ النشر في شريط الهاتف.
 */
import { beforeEach, describe, expect, it } from 'vitest'
import { emailLogin } from '../test/emailLogin'
import { toBase64 } from '../lib/crypto'
import { fakeDb, fakeKv, type FakeDb } from '../test/fakes'
import { app } from '../index'
import { saveSource } from '../lib/package/sync'

let db: FakeDb
let env: Record<string, unknown>

const TEXT = 'نصُّ منشورٍ فيه ما يكفي من الكلام ليكون منشورًا حقيقيًّا يقرؤه الناس ويعتمده المالك قبل أن يُنشر.'

beforeEach(() => {
  db = fakeDb()
  env = {
    SADA_ENV: 'staging', PUBLIC_BASE_URL: 'https://sada2.basserh.com', DRIVE_FOLDER_ID: 'folder',
    DB: db, KV: fakeKv(), TOKEN_ENC_KEY: toBase64(crypto.getRandomValues(new Uint8Array(32))), ADMIN_TOKEN: 'Yk3pQ9vX2mLsA7nR4tWfZ8cB6dH1jG0e',
  }
  db.raw.exec(`INSERT INTO sources (id, drive_file_id, name, mime, content_hash) VALUES ('s1', 's1', 'تقرير', 'text/plain', 'md5:a')`)
  db.raw.exec(`INSERT INTO accounts (id, platform, kind, external_id, display_name, status) VALUES ('a1', 'linkedin', 'member', 'e1', 'عمر', 'active')`)
  const items = [{ id: 'i1', sourceId: 's1', platform: 'linkedin', kind: 'text', angle: 'زاوية أولى', day: '2099-01-04', time: '09:00', why: 'ل' }]
  db.raw.prepare(`INSERT INTO plans (id, week_start, plan_json, model, status, span, choices_json) VALUES ('pl1', '2099-01-04', ?, 'm', 'approved', 'week', ?)`)
    .run(JSON.stringify({ rationale: 'ر', items }), JSON.stringify({ channels: ['linkedin'], autoImage: false }))
  db.raw.exec(`INSERT INTO posts (id, platform, type, text, status, idempotency_key, plan_id, source_id, source_refs, account_id, created_at) VALUES
    ('0a1b2c3d-0001-4000-8000-000000000001', 'linkedin', 'text', '${TEXT} الأوّل', 'draft', 'k1', 'pl1', 's1', '["item:i1"]', 'a1', '2026-01-01 10:00:00'),
    ('0a1b2c3d-0002-4000-8000-000000000002', 'linkedin', 'text', '${TEXT} بنفسي', 'draft', 'k2', NULL, NULL, '[]', 'a1', '2026-01-02 10:00:00')`)
})

async function session(email?: string): Promise<{ cookie: string; csrf: string }> {
  const cookie = ((await emailLogin(app, env, email === undefined ? {} : { email })).headers.get('Set-Cookie') ?? '').split(';')[0]!
  const html = await (await app.request('/panel/plan/review', { headers: { Cookie: cookie } }, env)).text()
  return { cookie, csrf: /name="_csrf" value="([^"]+)"/.exec(html)?.[1] ?? '' }
}

const form = (fields: Record<string, string>): FormData => {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.set(k, v)
  return f
}

describe('«منشورات جديدة» (D-387)', () => {
  it('المختارُ طريقان كبيران: «اكتبها لي» و«عندي خطّة في ملف»، بزرٍّ أوّليٍّ في كلٍّ وسطرِ كلفة (D-487)', async () => {
    const { cookie } = await session()
    const res = await app.request('/panel/new', { headers: { Cookie: cookie } }, env)
    expect(res.status).toBe(200)
    const html = await res.text()
    expect(html).toContain('<h1>منشورات جديدة</h1>')
    expect(html.match(/class="card nw-way"/g)).toHaveLength(2)
    for (const t of ['اكتبها لي', 'عندي خطّة في ملف']) expect(html).toContain('<h2 class="nw-t">' + t + ' <span class="st')
    expect(html).toContain('href="/panel/plan/new"')
    expect(html).toContain('href="/panel/plan/import"')
    // ‏وأبوابُ GitHub خرجت إلى «الإعدادات › التكاملات»
    const main = html.slice(html.indexOf('</header>'), html.indexOf('</main>'))
    for (const gone of ['/panel/package', 'زامن الحزمة', 'README القالب', 'من GitHub', 'نداء']) expect(main).not.toContain(gone)
    expect(html.match(/class="nw-cost m-0"/g)).toHaveLength(2)
    // ‏وبلا سابقةٍ في الدفتر لا رقمَ مخترَع
    expect(main).toContain('تُقدَّر الكلفةُ بعد أوّل منشورٍ يُكتب')
    // ‏وفي المحتوى زرٌّ رئيسيٌّ واحد: «اكتبها لي» الأولى، و«ارفع الملفّ» ثانويّ — فيُعرف من أين يُبدأ
    const ways = main.slice(main.indexOf('nw-ways'))
    expect(ways.match(/btn btn-primary/g)).toHaveLength(1)
    expect(ways.match(/btn btn-secondary/g)).toHaveLength(1)
    expect((await app.request('/panel/new', {}, env)).status).toBe(401)
  })

  it('وكلفةُ المنشور من الدفتر بعملة المالك: «حوالي … للمنشور» (D-487)', async () => {
    db.raw.exec(`INSERT INTO cost_ledger (id, provider, operation, units, unit_cost, total, org_id) VALUES
      ('c1', 'anthropic', 'draft:linkedin', 1, 0.04, 0.04, 'org_owner')`)
    const { cookie } = await session()
    const html = await (await app.request('/panel/new', { headers: { Cookie: cookie } }, env)).text()
    expect(html).toMatch(/حوالي [^<]*ر\.س[^<]* للمنشور/)
    expect(html).not.toContain('$')
  })

  it('وأبوابُ GitHub في «الإعدادات › التكاملات» حين يُربط مستودعٌ وحدَه، بمساراتها نفسِها (D-487)', async () => {
    const { cookie } = await session()
    const before = await (await app.request('/panel/settings', { headers: { Cookie: cookie } }, env)).text()
    expect(before).not.toContain('id="integrations"')
    await saveSource(db, 'org_owner', { owner: 'o', repo: 'r', branch: 'b', root: '' })
    const after = await (await app.request('/panel/settings', { headers: { Cookie: cookie } }, env)).text()
    const block = after.slice(after.indexOf('id="integrations"'), after.indexOf('id="dev"'))
    expect(block).toContain('<h2>التكاملات</h2>')
    for (const href of ['/panel/package', '/panel/plan/month-template?f=readme', '/panel/plan/imports', '/panel/plan-rules']) expect(block).toContain('href="' + href + '"')
    expect(block).toContain('زامن الحزمة')
  })

  it('وبمستودعٍ مربوط: «ابنِ الشهر» بطاقةٌ أولى بالزرّ الرئيسيّ الوحيد، و«تابِع» رابطٌ هادئٌ تحت البطاقات (D-492 · D-502)', async () => {
    const { cookie } = await session()
    await saveSource(db, 'org_owner', { owner: 'o', repo: 'r', branch: 'b', root: '' })
    const html = await (await app.request('/panel/new', { headers: { Cookie: cookie } }, env)).text()
    expect(html.match(/class="card nw-way"/g)).toHaveLength(3)
    const main = html.slice(html.indexOf('</header>'), html.indexOf('</main>'))
    expect(main.indexOf('id="nw-build-month"')).toBeLessThan(main.indexOf('id="nw-assistant"'))
    expect(main.slice(main.indexOf('id="nw-build-month"'), main.indexOf('id="nw-assistant"'))).toContain('data-paid="yes"')
    expect(main).toContain('href="/panel/plan/build"')
    // ‏زرٌّ رئيسيٌّ واحد في الطرق كلّها
    const ways = main.slice(main.indexOf('nw-ways'))
    expect(ways.match(/btn-primary/g)).toHaveLength(1)
    expect(main.indexOf('id="nw-file"')).toBeLessThan(main.indexOf('id="nw-continue"'))
    expect(main.slice(main.indexOf('id="nw-continue"'))).toContain('data-paid="no"')
    expect(main).toContain('href="/panel/plan/continue"')
    expect(main).toContain('href="/panel/plan/new?way=build"')
    for (const gone of ['/panel/package', 'GitHub', 'نداء']) expect(main).not.toContain(gone)
  })

  it('القارئُ لا يفتح المختار: يُردّ إلى جدول النشر بسببه، ولا بابَ «منشورات جديدة» في رأسه', async () => {
    db.raw.prepare("INSERT INTO members (email, role, orgs, invited_by) VALUES ('v@example.com', 'viewer', '*', 'owner')").run()
    const { cookie } = await session('v@example.com')
    const res = await app.request('/panel/new', { headers: { Cookie: cookie } }, env)
    expect(res.status).toBe(303)
    expect(res.headers.get('Location')).toBe('/panel/feed')
    const feed = await (await app.request('/panel/feed', { headers: { Cookie: cookie } }, env)).text()
    expect(feed).toContain('للمحرّر فأعلى')
    // ‏(لوحةُ الأوامر تحمل الرابطَ نصًّا لكلّ دور؛ الزرُّ وحدَه يُخفى)
    expect(feed).not.toMatch(/class="btn btn-(?:primary|secondary)[^"]*" href="\/panel\/new"/)
  })

  it('الاعتمادُ من المراجعة يهبط في جدول النشر: البطاقةُ إلى بطاقتها، والجملةُ إلى رأسه — والتأخيرُ يبقى في الورشة', async () => {
    const { cookie, csrf } = await session()
    const review = await (await app.request('/panel/plan/review', { headers: { Cookie: cookie } }, env)).text()
    // ‏نماذجُ المراجعة تحمل back=feed سلفًا، وزرُّ الذيل واحد «اعتمد الأسبوع»
    expect(review).toContain('action="/panel/plan/review/approve"')
    expect(review.match(/name="back" value="feed"/g)!.length).toBeGreaterThanOrEqual(2)
    // ‏و«اعتمد المحدّد» يبقى في المراجعة (D-436): ما ردّه الفحصُ يُرى في بطاقته، لا في جدول النشر
    expect(review).toMatch(/id="rv-bulk"[\s\S]*?name="back" value="review"/)
    expect(review).toContain('وافق على الكلّ (1)')
    expect(review).toContain('>اعتمد المحدّد</button>')
    expect(review).not.toContain('اعتمد الخطّة كاملة')
    expect(review).not.toContain('اعتمد فقط')
    const key = /name="sel" form="rv-bulk" value="0\|([^|"]+)\|/.exec(review)?.[1] ?? ''
    const one = await app.request('/panel/plan/review/approve', { method: 'POST', body: form({ _csrf: csrf, id: 'pl1', index: '0', key, post: '0a1b2c3d-0001-4000-8000-000000000001', back: 'feed' }), headers: { Cookie: cookie } }, env)
    expect(one.headers.get('Location')).toBe('/panel/feed#f-0a1b2c3d-0001-4000-8000-000000000001')
    expect(db.raw.prepare("SELECT status FROM posts WHERE id = '0a1b2c3d-0001-4000-8000-000000000001'").get()).toEqual({ status: 'queued' })
    const bulk = form({ _csrf: csrf, id: 'pl1', do: 'approve', back: 'feed' })
    bulk.append('sel', `0|${key}|0a1b2c3d-0001-4000-8000-000000000001`)
    const all = await app.request('/panel/plan/review/bulk', { method: 'POST', body: bulk, headers: { Cookie: cookie } }, env)
    expect(all.headers.get('Location')).toBe('/panel/feed')
    // ‏وما كان مبتوتًا من قبل يُعدّ بجملة D-384 ولا يُقال «تعذّر»
    const feed = await (await app.request('/panel/feed', { headers: { Cookie: cookie } }, env)).text()
    expect(feed).toContain('اعتُمد 0 · 1 مجدولة من قبل فتُركت.')
    const delay = form({ _csrf: csrf, id: 'pl1', do: 'delay', back: 'feed' })
    delay.append('sel', `0|${key}|0a1b2c3d-0001-4000-8000-000000000001`)
    const later = await app.request('/panel/plan/review/bulk', { method: 'POST', body: delay, headers: { Cookie: cookie } }, env)
    expect(later.headers.get('Location')).toMatch(/^\/panel\/plan\/review/)
  })

  it('«اعتمد» من الرئيسيّة يهبط في جدول النشر، و«اعتمد فقط» غائبٌ عن الرئيسيّة وجدول النشر، وجدولُ النشر في شريط الهاتف', async () => {
    const { cookie, csrf } = await session()
    const home = await (await app.request('/panel', { headers: { Cookie: cookie } }, env)).text()
    expect(home).not.toContain('اعتمد فقط')
    expect(home).toMatch(/name="id" value="0a1b2c3d-0002-4000-8000-000000000002"><input type="hidden" name="back" value="feed">/)
    expect(home).toMatch(/<a href="\/panel\/feed" data-bar aria-label="[^"]*جدول النشر/)
    expect(home).not.toMatch(/<a href="#posts" data-bar/)
    const res = await app.request('/panel/drafts/decide', { method: 'POST', body: form({ _csrf: csrf, id: '0a1b2c3d-0002-4000-8000-000000000002', do: 'approve', back: 'feed' }), headers: { Cookie: cookie } }, env)
    expect(res.headers.get('Location')).toBe('/panel/feed#f-0a1b2c3d-0002-4000-8000-000000000002')
    const feed = await (await app.request('/panel/feed', { headers: { Cookie: cookie } }, env)).text()
    expect(feed).not.toContain('اعتمد فقط')
    expect(feed).toContain('<h1>جدول النشر</h1>')
  })
})
