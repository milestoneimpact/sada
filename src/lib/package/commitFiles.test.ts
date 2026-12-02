import { describe, expect, it } from 'vitest'
import { commitFiles } from './github'

const r = { owner: 'o', repo: 'r', branch: 'social-media-video', token: 't' }
function fake(status: Record<string, number> = {}) {
  const calls: { method: string; url: string; body: unknown }[] = []
  const f = (async (u: RequestInfo | URL, init?: RequestInit) => {
    const url = String(u); const method = init?.method ?? 'GET'
    calls.push({ method, url, body: typeof init?.body === 'string' ? JSON.parse(init.body) : null })
    const key = method + ' ' + url.replace(/^.*\/repos\/o\/r/, '')
    if (status[key] !== undefined) return new Response('{}', { status: status[key] })
    if (key.startsWith('GET /branches/')) return Response.json({ commit: { sha: 'head1', commit: { tree: { sha: 'tree1' } } } })
    if (key === 'POST /git/trees') return Response.json({ sha: 'tree2' })
    if (key === 'POST /git/commits') return Response.json({ sha: 'c2' })
    if (key.startsWith('PATCH /git/refs/heads/')) return Response.json({})
    return new Response('{}', { status: 404 })
  }) as typeof fetch
  return { f, calls }
}

describe('ملفّاتُ الشهر في التزامٍ واحد (D-501)', () => {
  it('شجرةٌ فوق الرأس ثمّ التزامٌ ثمّ نقلُ الفرع بلا فرض، والمساراتُ من جذر الحزمة', async () => {
    const { f, calls } = fake()
    const out = await commitFiles(r, 'draft/2027-02', 'social-media', { 'months/2027-02/plans/2027-02.md': '# x', '04-media/engine/items/27.js': 'window.ITEM={}' }, 'صدى: فبراير', f)
    expect(out).toEqual({ kind: 'committed', sha: 'c2' })
    expect(calls.map((c) => c.method + ' ' + c.url.replace(/^.*\/repos\/o\/r/, ''))).toEqual(['GET /branches/draft/2027-02', 'POST /git/trees', 'POST /git/commits', 'PATCH /git/refs/heads/draft/2027-02'])
    expect((calls[1]!.body as { tree: { path: string }[] }).tree.map((t) => t.path)).toEqual(['social-media/months/2027-02/plans/2027-02.md', 'social-media/04-media/engine/items/27.js'])
    expect(calls[3]!.body).toEqual({ sha: 'c2', force: false })
  })
  it('الفرعُ المربوط وغيرُ draft/YYYY-MM لا يُكتب فيهما', async () => {
    const { f, calls } = fake()
    expect((await commitFiles(r, 'social-media-video', '', { a: 'b' }, 'm', f)).kind).toBe('failed')
    expect((await commitFiles({ ...r, branch: 'draft/2027-02' }, 'draft/2027-02', '', { a: 'b' }, 'm', f)).kind).toBe('failed')
    expect(calls).toHaveLength(0)
  })
  it('403 يقول إذنَ الكتابة، ودفعٌ سبقنا (422) يُرفض ولا يُفرض', async () => {
    expect((await commitFiles(r, 'draft/2027-02', '', { a: 'b' }, 'm', fake({ 'POST /git/trees': 403 }).f)).kind).toBe('needs_write')
    expect((await commitFiles(r, 'draft/2027-02', '', { a: 'b' }, 'm', fake({ 'PATCH /git/refs/heads/draft/2027-02': 422 }).f)).kind).toBe('failed')
  })
})

describe('اعتمد الشهر: الدمجُ في الفرع المربوط (D-504)', () => {
  it('يدمج draft/YYYY-MM في الفرع المربوط، والتعارضُ يُقال ولا يُفرض', async () => {
    const { mergeDraft } = await import('./github')
    const calls: unknown[] = []
    const f = (status: number) => (async (_u: RequestInfo | URL, init?: RequestInit) => { calls.push(JSON.parse(String(init?.body))); return new Response(status === 201 ? '{"sha":"m1"}' : '{}', { status }) }) as typeof fetch
    expect(await mergeDraft(r, 'draft/2027-02', 'صدى: اعتماد', f(201))).toEqual({ kind: 'merged', sha: 'm1' })
    expect(calls[0]).toEqual({ base: 'social-media-video', head: 'draft/2027-02', commit_message: 'صدى: اعتماد' })
    expect((await mergeDraft(r, 'draft/2027-02', 'm', f(409))).kind).toBe('conflict')
    expect((await mergeDraft(r, 'draft/2027-02', 'm', f(403))).kind).toBe('needs_write')
    expect((await mergeDraft(r, 'social-media-video', 'm', f(201))).kind).toBe('failed')
    expect((await mergeDraft(r, 'main', 'm', f(201))).kind).toBe('failed')
  })
})
