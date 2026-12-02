/**
 * «تابِع من شهرك السابق» (D-491): الصفحةُ والملخّصُ المنزَّل من اللقطة المحفوظة، بمنظّمتها، وبلا حزمةٍ يعود إلى «منشورات جديدة».
 */
import { describe, expect, it } from 'vitest'
import { emailLogin, fakeMailer } from '../test/emailLogin'
import { toBase64 } from '../lib/crypto'
import { fakeDb, fakeKv } from '../test/fakes'
import { saveSource } from '../lib/package/sync'
import { app } from '../index'

function setup() {
  const db = fakeDb()
  const env = {
    SADA_ENV: 'staging', PUBLIC_BASE_URL: 'https://sada2.basserh.com', DRIVE_FOLDER_ID: 'folder', DB: db, KV: fakeKv(),
    TOKEN_ENC_KEY: toBase64(new Uint8Array(32).fill(3)), ADMIN_TOKEN: 'Yk3pQ9vX2mLsA7nR4tWfZ8cB6dH1jG0e', EMAIL: fakeMailer(),
    GENERATE_QUEUE: { send: async () => {} },
  }
  return { db, env }
}

const entry = (item: string, date: string, idea: string) => ({ item, platform: 'x', date, time: '20:00', format: 'نص', idea, text: 'نص', media: null, mediaName: null, problems: [] })

async function applied(db: ReturnType<typeof fakeDb>, org: string, id: string, source: string, entries: unknown[]): Promise<void> {
  const snap = { entries, copySha: null, planPath: null, chain: { series: [{ id: 'impact', name: 'سلسلة الأثر', episodes: 4 }], pillars: [], problems: [] } }
  await db.prepare(`INSERT INTO package_revisions (id, org_id, source_id, commit_sha, status, snapshot_json, diff_json, summary_counts, attempts)
                    VALUES (?, ?, ?, ?, 'applied', ?, '[]', '{}', 1)`).bind(id, org, source, id.padEnd(40, '0').slice(0, 40), JSON.stringify(snap)).run()
}

describe('D-491 · تابِع من شهرك السابق', () => {
  it('بلا حزمةٍ يعود إلى «منشورات جديدة»', async () => {
    const { env } = setup()
    const cookie = ((await emailLogin(app, env)).headers.get('Set-Cookie') ?? '').split(';')[0]!
    const res = await app.request('/panel/plan/continue', { headers: { Cookie: cookie } }, env)
    expect(res.status).toBe(303)
    expect(res.headers.get('Location')).toBe('/panel/new')
  })

  it('الصفحةُ تعرض أحدثَ شهر، والمنتقي يفتح غيرَه، والملخّصُ يُنزَّل باسم الشهر القادم', async () => {
    const { db, env } = setup()
    const cookie = ((await emailLogin(app, env)).headers.get('Set-Cookie') ?? '').split(';')[0]!
    const src = await saveSource(db, 'org_owner', { owner: 'o', repo: 'r', branch: 'b', root: '' })
    await applied(db, 'org_owner', 'a1', src, [entry('2026-11/01', '2026-11-03', 'نوفمبر #impact'), entry('2026-12/01', '2026-12-02', '#impact الأولى'), entry('2026-12/02', '2026-12-30', 'خيطُ يناير')])
    const page = await (await app.request('/panel/plan/continue', { headers: { Cookie: cookie } }, env)).text()
    expect(page).toContain('تابِع من شهرك السابق')
    expect(page).toContain('2027-01')
    expect(page).toContain('سلسلة الأثر')
    expect(page).toContain('خيطُ يناير')
    expect(page).toContain('href="/panel/plan/continue?from=2026-11"')
    // ‏لغةُ المالك في المحتوى (D-487): لا «GitHub» ولا «نداء» في المتن
    expect(/<main[\s\S]*<\/main>/.exec(page)![0]).not.toMatch(/GitHub|نداء/)
    const nov = await (await app.request('/panel/plan/continue?from=2026-11', { headers: { Cookie: cookie } }, env)).text()
    expect(nov).toContain('2026-12')
    const dl = await app.request('/panel/plan/continue/brief?from=2026-12', { headers: { Cookie: cookie } }, env)
    expect(dl.headers.get('Content-Disposition')).toBe('attachment; filename="00-brief-2027-01.md"')
    const md = await dl.text()
    expect(md).toContain('# ملخّص الاستمرار: من 2026-12 إلى 2027-01')
    expect(md).not.toContain('نوفمبر')
  })

  it('لا يرى لقطةَ منظّمةٍ أخرى', async () => {
    const { db, env } = setup()
    const cookie = ((await emailLogin(app, env)).headers.get('Set-Cookie') ?? '').split(';')[0]!
    const src = await saveSource(db, 'org_owner', { owner: 'o', repo: 'r', branch: 'b', root: '' })
    await applied(db, 'org_other', 'b1', src, [entry('2026-12/01', '2026-12-02', 'سرُّ منظّمةٍ أخرى')])
    const page = await (await app.request('/panel/plan/continue', { headers: { Cookie: cookie } }, env)).text()
    expect(page).toContain('لا شهرَ تبني عليه بعد')
    expect(page).not.toContain('سرُّ منظّمةٍ أخرى')
  })

  it('«اكتبه في فرع الشهر القادم» بلا إذنٍ على المستودع يُقال ولا يُكتب شيء (D-494)', async () => {
    const { db, env } = setup()
    const cookie = ((await emailLogin(app, env)).headers.get('Set-Cookie') ?? '').split(';')[0]!
    const src = await saveSource(db, 'org_owner', { owner: 'o', repo: 'r', branch: 'b', root: '' })
    await applied(db, 'org_owner', 'a1', src, [entry('2026-12/01', '2026-12-02', 'فكرة')])
    const page = await (await app.request('/panel/plan/continue', { headers: { Cookie: cookie } }, env)).text()
    expect(page).toContain('اكتبه في فرع الشهر القادم')
    expect(page).toContain('draft/2027-01')
    const form = new FormData()
    form.set('_csrf', /name="_csrf" value="([^"]+)"/.exec(page)![1]!)
    form.set('from', '2026-12')
    const res = await app.request('/panel/plan/continue', { method: 'POST', body: form, headers: { Cookie: cookie } }, env)
    expect(res.status).toBe(303)
    const after = await (await app.request(res.headers.get('Location')!, { headers: { Cookie: cookie } }, env)).text()
    expect(after).toContain('لا إذنَ لصدى على مستودعك بعد')
    expect(db.raw.prepare('SELECT count(*) AS n FROM draft_branches').get()).toEqual({ n: 0 })
  })

  it('«عاين الفرع قبل الدمج» بعد الكتابة، والمعاينةُ بلا إذنٍ تقول السبب، والشهرُ الفاسد يعود (D-496)', async () => {
    const { db, env } = setup()
    const cookie = ((await emailLogin(app, env)).headers.get('Set-Cookie') ?? '').split(';')[0]!
    const src = await saveSource(db, 'org_owner', { owner: 'o', repo: 'r', branch: 'b', root: '' })
    await applied(db, 'org_owner', 'a1', src, [entry('2026-12/01', '2026-12-02', 'فكرة')])
    db.raw.prepare("INSERT INTO draft_branches (org_id, period, branch, base_commit, status) VALUES ('org_owner', '2027-01', 'draft/2027-01', ?, 'written')").run('e'.repeat(40))
    const page = await (await app.request('/panel/plan/continue', { headers: { Cookie: cookie } }, env)).text()
    expect(page).toContain('href="/panel/plan/continue/draft?p=2027-01"')
    expect(page).toContain('فُتح من الالتزام eeeeeee')
    const pv = await (await app.request('/panel/plan/continue/draft?p=2027-01', { headers: { Cookie: cookie } }, env)).text()
    expect(pv).toContain('عاين فرعَ الشهر القادم')
    expect(pv).toContain('لا إذنَ لصدى على مستودعك بعد')
    const bad = await app.request('/panel/plan/continue/draft?p=2027-13', { headers: { Cookie: cookie } }, env)
    expect(bad.status).toBe(303)
  })
})
