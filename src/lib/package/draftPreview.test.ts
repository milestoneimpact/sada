/**
 * معاينةُ فرع المسوّدة (D-496): لقطةُ الفرع بقارئ المراجعة نفسِه، صفوفُ الشهر وحده، بلا صفٍّ في المراجعات، والفتحةُ الثانية من الخبء.
 */
import { describe, expect, it } from 'vitest'
import { fakeDb, fakeKv } from '../../test/fakes'
import { readSource, saveSource } from './sync'
import { previewDraft } from './draftPreview'

const HEAD = 'd'.repeat(40)
const TEMPLATE = [
  '| اليوم | الساعة | المنصة | النص | الملف | ملاحظة |',
  '|---|---|---|---|---|---|',
  '| 2027-01-05 | 20:00 | x | الحلقةُ الثالثة من سلسلة الأثر: كيف يبدأ التغيير من سؤال. |  |  |',
  '| 2027-01-06 | 09:00 | linkedin |  |  |  |',
].join('\n')

function github(o: { missing?: boolean } = {}) {
  const urls: string[] = []
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = decodeURIComponent(String(input))
    urls.push((init?.method ?? 'GET') + ' ' + url)
    if (url.includes('/branches/')) {
      if (o.missing === true) return new Response('{}', { status: 404 })
      return Response.json({ commit: { sha: HEAD, commit: { tree: { sha: 't'.repeat(40) } } } })
    }
    if (url.includes('/git/trees/')) return Response.json({ truncated: false, tree: [{ path: 'sm/months/2027-01/plans/2027-01.md', type: 'blob', size: 1, sha: 'p1' }] })
    if (url.includes('/contents/sm/months/2027-01/plans/2027-01.md?')) return new Response(TEMPLATE)
    return new Response('', { status: 404 })
  }) as typeof fetch
  return { urls, fetchImpl }
}

async function source(db: ReturnType<typeof fakeDb>) {
  await saveSource(db, 'org_owner', { owner: 'o', repo: 'r', branch: 'main', root: 'sm' })
  return (await readSource(db, 'org_owner'))!
}

describe('D-496 · معاينةُ فرع المسوّدة', () => {
  it('يقرأ draft/2027-01 لا الفرعَ المربوط، ويعرض صفوفَ الشهر وفرقَها، ولا يكتب شيئًا', async () => {
    const db = fakeDb()
    const gh = github()
    const p = await previewDraft({ db, token: 't', fetchImpl: gh.fetchImpl }, await source(db), '2027-01')
    expect(p.kind).toBe('ok')
    if (p.kind !== 'ok') return
    expect(p).toMatchObject({ branch: 'draft/2027-01', commit: HEAD })
    expect(p.rows.map((r) => [r.date, r.platform, r.text === null])).toEqual([['2027-01-05', 'x', false]])
    expect(p.changes.map((c) => c.kind)).toEqual(['added'])
    expect(gh.urls.some((u) => u.includes('/branches/draft/2027-01'))).toBe(true)
    expect(gh.urls.some((u) => u.includes('/branches/main'))).toBe(false)
    expect(gh.urls.every((u) => u.startsWith('GET '))).toBe(true)
    expect(db.raw.prepare('SELECT count(*) AS n FROM package_revisions').get()).toEqual({ n: 0 })
  })

  it('الفتحةُ الثانية للالتزام نفسِه من الخبء: نداءٌ واحدٌ لرأس الفرع', async () => {
    const db = fakeDb()
    const kv = fakeKv()
    const s = await source(db)
    await previewDraft({ db, token: 't', kv, fetchImpl: github().fetchImpl }, s, '2027-01')
    const gh = github()
    const again = await previewDraft({ db, token: 't', kv, fetchImpl: gh.fetchImpl }, s, '2027-01')
    expect(again.kind).toBe('ok')
    expect(gh.urls).toHaveLength(1)
  })

  it('فرعٌ غائبٌ يُقال، ولا يرمي', async () => {
    const db = fakeDb()
    expect(await previewDraft({ db, token: 't', fetchImpl: github({ missing: true }).fetchImpl }, await source(db), '2027-01'))
      .toEqual({ kind: 'missing', branch: 'draft/2027-01' })
  })
})
