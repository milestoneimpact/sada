/**
 * ‏‏أزرارُ المساعدة واستنتاجُ النبرة (D-464): **الحارسُ قبل النداء، والدفترُ قبل القراءة**، والمسوّدةُ لا تُمَسّ.
 */
import { beforeEach, describe, expect, it } from 'vitest'
import { fakeDb, type FakeDb } from '../../test/fakes'
import { writeSetting } from '../settings'
import { readBrief, writeBrief } from '../brief'
import { assistDraft, cleanTag, inferTone, readSuggestion } from './assist'
import type { WriterDeps } from './writer'

let db: FakeDb
let calls: number

const TEXT = 'نصُّ منشورٍ طويلٍ بما يكفي ليُختصر، فيه فكرةٌ عن الحوكمة وأثرها في المجالس، وجملةٌ ثانيةٌ تشرحها بلا رقمٍ مخترَع.'

function net(answer: unknown) {
  calls = 0
  return (async (input: unknown): Promise<Response> => {
    const url = input instanceof Request ? input.url : String(input)
    if (!url.includes('api.anthropic.com')) throw new Error('نداء غير متوقّع: ' + url)
    calls++
    return new Response(JSON.stringify({
      id: 'm', type: 'message', role: 'assistant', model: 'claude-opus-5', stop_reason: 'end_turn',
      content: [{ type: 'text', text: JSON.stringify(answer) }],
      usage: { input_tokens: 500, output_tokens: 100 },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }) as unknown as typeof fetch
}

const deps = (f: typeof fetch): WriterDeps => ({ db, encKey: '', workerSecrets: { ANTHROPIC_API_KEY: 'sk-test' }, fetchImpl: f })

async function seed(status = 'draft', text = TEXT, org = 'org_owner'): Promise<string> {
  const id = crypto.randomUUID()
  const approved = status === 'draft' || status === 'rejected' ? null : '2026-11-01 10:00:00'
  await db.prepare(`INSERT INTO posts (id, platform, type, text, status, idempotency_key, org_id, approved_at, scheduled_at)
    VALUES (?, 'linkedin', 'text', ?, ?, ?, ?, ?, ?)`).bind(id, text, status, 'k-' + id, org, approved, approved).run()
  return id
}

const ledger = async (): Promise<{ operation: string; total: number }[]> =>
  (await db.prepare('SELECT operation, total FROM cost_ledger').all<{ operation: string; total: number }>()).results

beforeEach(() => { db = fakeDb() })

describe('أزرارُ المساعدة (D-464)', () => {
  it('«اختصر» يعيد اقتراحًا أقصر، والكلفةُ في الدفتر، والمسوّدةُ كما هي', async () => {
    const id = await seed()
    const out = await assistDraft(deps(net({ text: 'الحوكمةُ تصنع أثرًا في المجالس، بلا رقمٍ مخترَع.' })), 'org_owner', id, 'shorter')
    expect(out.kind).toBe('suggested')
    const book = await ledger()
    expect(book).toHaveLength(1)
    expect(book[0]!.operation).toMatch(/^assist:shorter:/)
    expect(book[0]!.total).toBeGreaterThan(0)
    const row = await db.prepare('SELECT text FROM posts WHERE id = ?').bind(id).first<{ text: string }>()
    expect(row!.text).toBe(TEXT)
  })

  it('جوابٌ أطولُ من الأصل يُردّ — بعد أن سُجّلت كلفتُه', async () => {
    const id = await seed()
    const out = await assistDraft(deps(net({ text: TEXT + ' وزيادة.' })), 'org_owner', id, 'shorter')
    expect(out).toMatchObject({ kind: 'failed' })
    expect(await ledger()).toHaveLength(1)
  })

  it('سقفُ الإنفاق يمنع قبل النداء، فلا نداءَ ولا صفّ', async () => {
    const id = await seed()
    await writeSetting(db, 'paused', 'true', 'test')
    const out = await assistDraft(deps(net({ text: 'قصير بما يكفي هنا.' })), 'org_owner', id, 'shorter')
    expect(out.kind).toBe('blocked')
    expect(calls).toBe(0)
    expect(await ledger()).toHaveLength(0)
  })

  it('المعتمَدُ لا يُساعَد، و«بنبرة العميل» بلا نبرةٍ في الموجز يُردّ — بلا نداء', async () => {
    const approved = await seed('approved')
    expect(await assistDraft(deps(net({})), 'org_owner', approved, 'shorter')).toMatchObject({ kind: 'failed' })
    const draft = await seed()
    expect(await assistDraft(deps(net({})), 'org_owner', draft, 'tone')).toMatchObject({ kind: 'failed' })
    expect(calls).toBe(0)
    expect(await ledger()).toHaveLength(0)
  })

  it('منشورُ منظّمةٍ أخرى لا يُقرأ', async () => {
    const id = await seed('draft', TEXT, 'org_other')
    expect(await assistDraft(deps(net({ text: 'x' })), 'org_owner', id, 'shorter')).toMatchObject({ kind: 'failed' })
    expect(calls).toBe(0)
  })

  it('الوسومُ تُنظَّف وتُلحَق ولا يُكرَّر ما في النصّ', () => {
    expect(cleanTag(' حوكمة الشركات ')).toBe('#حوكمة_الشركات')
    expect(cleanTag('##')).toBeNull()
    const r = readSuggestion('tags', 'نصّ #حوكمة', 'linkedin', JSON.stringify({ tags: ['#حوكمة', 'مجالس الإدارة'] }))
    expect(r).toEqual({ ok: true, text: 'نصّ #حوكمة\n\n#مجالس_الإدارة' })
  })
})

describe('استنتاجُ النبرة (D-464)', () => {
  it('يقرأ المعتمَد ويكتب النبرةَ في الموجز وسائرُه كما هو، والكلفةُ في الدفتر', async () => {
    await writeBrief(db, 'org_owner', { goal: 'أن يُعرف خبيرًا', perWeek: 4, channels: ['linkedin'] })
    for (let i = 0; i < 3; i++) await seed('approved', TEXT + i)
    await seed('draft', 'مسوّدة لا تُقرأ')
    const out = await inferTone(deps(net({ tone: 'هادئة واثقة بجمل قصيرة وبلا رموز.' })), 'org_owner')
    expect(out).toMatchObject({ kind: 'written', from: 3 })
    const b = await readBrief(db, 'org_owner')
    expect(b.tone).toBe('هادئة واثقة بجمل قصيرة وبلا رموز.')
    expect(b.goal).toBe('أن يُعرف خبيرًا')
    expect(b.perWeek).toBe(4)
    expect((await ledger())[0]!.operation).toMatch(/^assist:tone-infer:/)
  })

  it('أقلُّ من ثلاثة منشوراتٍ معتمَدة: لا نداء', async () => {
    await seed('approved')
    expect(await inferTone(deps(net({ tone: 'x' })), 'org_owner')).toMatchObject({ kind: 'failed' })
    expect(calls).toBe(0)
  })
})
