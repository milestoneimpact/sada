import { describe, expect, it } from 'vitest'
import { fakeDb } from '../../test/fakes'
import { readSource, saveSource } from './sync'
import { latestBuild, queueBuild, runBuild } from './monthJob'
import { monthDays } from './continuity'

const PERIOD = '2027-02'
const items = { theme: 'من الفكرة إلى الممارسة', items: [{ n: '27', fw: 'm', slug: 'portfolio-review', title: 'مراجعة المحفظة', script: ['افتتاح', 'الشعار'],
  scenes: [{ d: 5, mid: 'لكلّ مبادرةٍ قرار' }, { d: 6, row: [['استمرار', 'الدليل معها'], ['إيقاف', 'لم تعد تخدم']] }, { d: 3.5, logo: true }] }] }
const rowsFor = (from: number, to: number, bad = false) => ({ rows: monthDays(PERIOD).slice(from, to).map((date, k) => ({
  date, time: '20:00', platform: 'x', text: bad && k === 0 ? 'اشترك بـ 500 ريال' : `منشورُ ${date}: فكرةٌ واحدة.`, item: date.endsWith('-03') ? '27' : null, kind: 'نص' })) })

function world(opts: { bad?: boolean; githubStatus?: number } = {}) {
  const asks: string[] = []
  const gh: string[] = []
  let n = 0
  const f = (async (u: RequestInfo | URL, init?: RequestInit) => {
    const url = String(u); const method = init?.method ?? 'GET'
    if (url.includes('api.anthropic.com')) {
      n += 1
      const user = JSON.parse(String(init?.body)).messages[0].content as string
      asks.push(user)
      const body = n === 1 ? items : n === 2 ? rowsFor(0, 14, opts.bad) : rowsFor(14, 28)
      return Response.json({ id: 'm' + n, type: 'message', role: 'assistant', model: 'claude-opus-5', stop_reason: 'end_turn',
        content: [{ type: 'text', text: JSON.stringify(body) }], usage: { input_tokens: 9000, output_tokens: 12000 } })
    }
    const path = url.replace(/^.*\/repos\/o\/r/, '')
    gh.push(method + ' ' + path)
    if (opts.githubStatus !== undefined && method !== 'GET') return new Response('{}', { status: opts.githubStatus })
    if (method === 'GET' && path.startsWith('/branches/')) return Response.json({ commit: { sha: 'a'.repeat(40), commit: { tree: { sha: 'b'.repeat(40) } } } }, { headers: { ETag: '"e"' } })
    if (method === 'GET' && path.startsWith('/git/ref/heads/draft')) return new Response('{}', { status: 404 })
    if (method === 'POST' && path === '/git/refs') return new Response('{}', { status: 201 })
    if (method === 'POST' && path === '/git/trees') return Response.json({ sha: 't2' })
    if (method === 'POST' && path === '/git/commits') return Response.json({ sha: 'c'.repeat(40) })
    if (method === 'PATCH') return Response.json({})
    return new Response('{}', { status: 404 })
  }) as typeof fetch
  return { f, asks, gh }
}

async function setup() {
  const db = fakeDb()
  await saveSource(db, 'org_owner', { owner: 'o', repo: 'r', branch: 'social-media-video', root: 'social-media' })
  const source = (await readSource(db, 'org_owner'))!
  return { db, source }
}

describe('ابنِ الشهر (D-502)', () => {
  it('ثلاثةُ نداءات، كلٌّ بصفّه في الدفتر، ثمّ التزامٌ واحدٌ في draft/2027-02 والفرعُ المربوط لا يُمسّ', async () => {
    const { db, source } = await setup()
    const id = await queueBuild(db, 'org_owner', PERIOD, 'ركّز على القيادة', 0.9)
    const w = world()
    expect(await runBuild({ db, encKey: 'k'.repeat(64), anthropicKey: 'sk-test', token: 'gh', fetchImpl: w.f }, source, id)).toBe('written')
    expect(w.asks).toHaveLength(3)
    expect(w.asks[0]).toContain('طلبُ المالك: ركّز على القيادة')
    const ledger = await db.prepare("SELECT operation, ref_id FROM cost_ledger WHERE ref_id = ? ORDER BY rowid").bind(id).all<{ operation: string; ref_id: string }>()
    expect(ledger.results.map((r) => r.operation.split(':')[1])).toEqual(['items', '01-14', '15-28'])
    expect(w.gh.filter((g) => !g.startsWith('GET'))).toEqual(['POST /git/refs', 'POST /git/trees', 'POST /git/commits', 'PATCH /git/refs/heads/draft/2027-02'])
    const b = (await latestBuild(db, 'org_owner', PERIOD))!
    expect(b.status).toBe('written')
    expect(b.commitSha).toBe('c'.repeat(40))
    expect(b.cost).toBeGreaterThan(0)
  })
  it('بناءٌ لا يسلم من الفحص لا يُكتب، والكلفةُ مسجّلةٌ والسببُ مقروء', async () => {
    const { db, source } = await setup()
    const id = await queueBuild(db, 'org_owner', PERIOD, '', 0.9)
    const w = world({ bad: true })
    expect(await runBuild({ db, encKey: 'k'.repeat(64), anthropicKey: 'sk-test', token: 'gh', fetchImpl: w.f }, source, id)).toBe('failed')
    expect(w.gh).toHaveLength(0)
    const b = (await latestBuild(db, 'org_owner', PERIOD))!
    expect(b.reason).toContain('لم يسلم')
    expect(b.problems.join(' ')).toContain('سعرٌ أو خصم')
    expect(b.cost).toBeGreaterThan(0)
  })
  it('رسالةٌ مُعادة لا تدفع مرّتين', async () => {
    const { db, source } = await setup()
    const id = await queueBuild(db, 'org_owner', PERIOD, '', 0.9)
    const w = world()
    await runBuild({ db, encKey: 'k'.repeat(64), anthropicKey: 'sk-test', token: 'gh', fetchImpl: w.f }, source, id)
    expect(await runBuild({ db, encKey: 'k'.repeat(64), anthropicKey: 'sk-test', token: 'gh', fetchImpl: w.f }, source, id)).toBe('running')
    expect(w.asks).toHaveLength(3)
  })
  it('بلا إذن كتابة: «تعذّر» بسببه', async () => {
    const { db, source } = await setup()
    const id = await queueBuild(db, 'org_owner', PERIOD, '', 0.9)
    expect(await runBuild({ db, encKey: 'k'.repeat(64), anthropicKey: 'sk-test', token: 'gh', fetchImpl: world({ githubStatus: 403 }).f }, source, id)).toBe('failed')
    expect((await latestBuild(db, 'org_owner', PERIOD))!.reason).toContain('Contents: write')
  })
})
