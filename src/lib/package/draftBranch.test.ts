/**
 * فرعُ مسوّدة الشهر (D-494): يُفتح من رأس الفرع المربوط ويُكتب فيه الملخّص، ولا يُكتب في الفرع المربوط أبدًا، ولا يرمي.
 */
import { describe, expect, it } from 'vitest'
import { fakeDb } from '../../test/fakes'
import { saveSource, readSource } from './sync'
import { briefPath, readDraft, writeBrief } from './draftBranch'
import { continuityBrief } from './continuity'
import { ensureDraftBranch } from './github'

const HEAD = 'a'.repeat(40)
const brief = continuityBrief({ from: '2026-12', entries: [], chain: null, results: [], assets: [] })

interface Call { readonly method: string; readonly url: string; readonly body: Record<string, unknown> | null }

function fakeGitHub(o: { branchExists?: boolean; refStatus?: number; putStatus?: number } = {}) {
  const calls: Call[] = []
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    const method = init?.method ?? 'GET'
    calls.push({ method, url, body: typeof init?.body === 'string' ? JSON.parse(init.body) as Record<string, unknown> : null })
    if (method === 'GET' && url.includes('/branches/')) return Response.json({ commit: { sha: HEAD, commit: { tree: { sha: 'b'.repeat(40) } } } })
    if (method === 'GET' && url.includes('/git/ref/heads/')) return new Response('{}', { status: o.branchExists === true ? 200 : 404 })
    if (method === 'POST' && url.endsWith('/git/refs')) return new Response('{}', { status: o.refStatus ?? 201 })
    if (method === 'PUT') return o.putStatus === undefined ? Response.json({ content: { sha: 'c'.repeat(40) } }) : new Response('{}', { status: o.putStatus })
    return new Response('{}', { status: 404 })
  }) as typeof fetch
  return { calls, fetchImpl }
}

async function source(db: ReturnType<typeof fakeDb>) {
  await saveSource(db, 'org_owner', { owner: 'o', repo: 'r', branch: 'social', root: 'social-media' })
  return (await readSource(db, 'org_owner'))!
}

describe('D-494 · فرعُ مسوّدة الشهر', () => {
  it('يفتح draft/2027-01 من رأس الفرع المربوط ويكتب الملخّصَ فيه وحده', async () => {
    const db = fakeDb()
    const gh = fakeGitHub()
    const out = await writeBrief({ db, token: 't', fetchImpl: gh.fetchImpl }, await source(db), brief)
    expect(out).toMatchObject({ period: '2027-01', branch: 'draft/2027-01', status: 'written', reason: null, baseCommit: HEAD })
    const ref = gh.calls.find((c) => c.method === 'POST')!
    expect(ref.body).toEqual({ ref: 'refs/heads/draft/2027-01', sha: HEAD })
    const put = gh.calls.find((c) => c.method === 'PUT')!
    expect(put.url).toContain('/contents/social-media/months/2027-01/00-brief.md')
    expect(put.body!['branch']).toBe('draft/2027-01')
    expect(new TextDecoder().decode(Uint8Array.from(atob(String(put.body!['content'])), (ch) => ch.charCodeAt(0)))).toContain('# ملخّص الاستمرار: من 2026-12 إلى 2027-01')
    // ‏لا كتابةَ في الفرع المربوط
    expect(gh.calls.filter((c) => c.method !== 'GET').every((c) => JSON.stringify(c.body).includes('draft/2027-01'))).toBe(true)
    expect(briefPath('', '2027-01')).toBe('months/2027-01/00-brief.md')
  })

  it('الفرعُ القائمُ لا يُعاد فتحه، والكتابةُ الثانية ترسل بصمةَ الأولى', async () => {
    const db = fakeDb()
    const s = await source(db)
    await writeBrief({ db, token: 't', fetchImpl: fakeGitHub().fetchImpl }, s, brief)
    const gh = fakeGitHub({ branchExists: true })
    await writeBrief({ db, token: 't', fetchImpl: gh.fetchImpl }, s, brief)
    expect(gh.calls.some((c) => c.method === 'POST')).toBe(false)
    expect(gh.calls.find((c) => c.method === 'PUT')!.body!['sha']).toBe('c'.repeat(40))
  })

  it('إذنُ القراءة وحده يُقال ولا يرمي، والحالُ محفوظةٌ بمنظّمتها', async () => {
    const db = fakeDb()
    const out = await writeBrief({ db, token: 't', fetchImpl: fakeGitHub({ refStatus: 403 }).fetchImpl }, await source(db), brief)
    expect(out.status).toBe('needs_write')
    expect(out.reason).toContain('Contents: write')
    expect(await readDraft(db, 'org_other', '2027-01')).toBeNull()
  })

  it('لا يفتح باسمٍ غير draft/YYYY-MM ولا الفرعَ المربوط نفسَه', async () => {
    const gh = fakeGitHub()
    const r = { owner: 'o', repo: 'r', branch: 'draft/2027-01', token: 't' }
    expect((await ensureDraftBranch(r, 'main', HEAD, gh.fetchImpl)).kind).toBe('failed')
    expect((await ensureDraftBranch(r, 'draft/2027-01', HEAD, gh.fetchImpl)).kind).toBe('failed')
    expect(gh.calls).toHaveLength(0)
  })
})
