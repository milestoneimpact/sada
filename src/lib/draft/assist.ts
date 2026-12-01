/**
 * ‏**أزرارُ المساعدة في المحرّر** (D-464): «اختصر» و«عدّل النبرة» و«اقترح وسومًا» — واستنتاجُ نبرة العميل من آخر ٢٠ منشورًا.
 *
 * ‏كلُّها **نداءُ الكتابة الواحد** (`writeOnce`): الإيقافُ وسقفُ الإنفاق وسقفُ المنظّمة وسقفُ المزوّد قبل النداء، والعميلُ
 * ‏التجريبيّ يُردّ هناك (D-462)، **والكلفةُ في `cost_ledger` قبل أن يُقرأ الجواب** (D-008) وفي الفشل حين وصل جوابٌ ثمّ رُدّ.
 *
 * ‏**ولا يُكتب شيءٌ في المنشور من هنا**: الجوابُ اقتراحٌ يُعرض بجوار النصّ، والمالكُ يضغط «استعمل الاقتراح» فيمرّ بالحفظ نفسِه
 * ‏(`saveText`) بفحصه. والنبرةُ المستنتَجة تُكتب في حقل «بأيّ نبرة؟» من الموجز — مخزّنةٌ ويعدّلها المالكُ كما يشاء.
 */
import { BRIEF_MAX, readBrief, voiceSection, writeBrief } from '../brief'
import { PLATFORMS, type Platform } from './prompt'
import { writeOnce, type WriterDeps } from './writer'
import { textProblem } from './store'

export type AssistHow = 'shorter' | 'tone' | 'tags'
export const ASSIST_HOWS: readonly AssistHow[] = ['shorter', 'tone', 'tags']
export const ASSIST_LABEL: Readonly<Record<AssistHow, string>> = {
  shorter: 'اختصر',
  tone: 'بنبرة العميل',
  tags: 'اقترح وسومًا',
}

export const isAssistHow = (v: string): v is AssistHow => (ASSIST_HOWS as readonly string[]).includes(v)

/** كم منشورًا يُقرأ لاستنتاج النبرة، وأقلُّ ما يُستنتَج منه. */
export const TONE_SAMPLE = 20
export const TONE_MIN = 3

const TEXT_SCHEMA = {
  type: 'object',
  properties: { text: { type: 'string' } },
  required: ['text'],
  additionalProperties: false,
} as const

const TAGS_SCHEMA = {
  type: 'object',
  properties: { tags: { type: 'array', items: { type: 'string' } } },
  required: ['tags'],
  additionalProperties: false,
} as const

const TONE_SCHEMA = {
  type: 'object',
  properties: { tone: { type: 'string' } },
  required: ['tone'],
  additionalProperties: false,
} as const

const RULES = 'لا تضف رقمًا ولا اسمًا ولا تاريخًا ولا رابطًا ليس في النصّ. وأجب JSON وحده.'

/** الموجّهُ لكلّ زرّ — والنصُّ الأصلُ مادّتُه الوحيدة. */
export function assistPrompt(how: AssistHow, platform: Platform, voice: string): { readonly system: string; readonly schema: Readonly<Record<string, unknown>> } {
  const spec = PLATFORMS[platform]
  const task = how === 'shorter'
    ? `أعد كتابة منشور ${spec.label} أقصرَ بنحو الثلث، بالمعنى نفسِه ونبرتِه، ولا يتجاوز ${spec.hardLimit} محرف. أجب {"text": "..."}.`
    : how === 'tone'
      ? `أعد كتابة منشور ${spec.label} بنبرة العميل الموصوفة أدناه، بالمعنى نفسِه وطولٍ قريب، ولا يتجاوز ${spec.hardLimit} محرف. أجب {"text": "..."}.`
      : `اقترح من ثلاثة إلى خمسة وسومٍ (هاشتاغ) تناسب منشور ${spec.label} هذا وجمهورَه، كلٌّ كلمةٌ أو كلماتٌ موصولة بلا مسافة. أجب {"tags": ["#..."]}.`
  return { system: [task, RULES, voice].filter((x) => x !== '').join('\n\n'), schema: how === 'tags' ? TAGS_SCHEMA : TEXT_SCHEMA }
}

/** وسمٌ واحدٌ كما يُكتب: بعلامته، بلا مسافةٍ ولا علامة ترقيم. */
export function cleanTag(raw: string): string | null {
  const body = raw.normalize('NFC').trim().replace(/^#+/, '').replace(/[\s\p{P}]+/gu, '_').replace(/^_+|_+$/g, '')
  return body === '' || body.length > 40 ? null : '#' + body
}

/** يقرأ جوابَ النموذج اقتراحًا — **بعد أن سُجّلت كلفتُه**. */
export function readSuggestion(how: AssistHow, original: string, platform: Platform, raw: string): { ok: true; text: string } | { ok: false; reason: string } {
  let v: unknown
  try { v = JSON.parse(raw) } catch { return { ok: false, reason: 'جواب النموذج ليس JSON صالحًا' } }
  const o = (typeof v === 'object' && v !== null ? v : {}) as { text?: unknown; tags?: unknown }
  const limit = PLATFORMS[platform].hardLimit
  if (how === 'tags') {
    const tags = [...new Set((Array.isArray(o.tags) ? o.tags : []).map((t) => cleanTag(String(t))).filter((t): t is string => t !== null))].slice(0, 5)
    // ‏وما في النصّ من وسومٍ لا يُكرَّر
    const fresh = tags.filter((t) => !original.includes(t))
    if (fresh.length === 0) return { ok: false, reason: 'لم يقترح النموذجُ وسمًا جديدًا' }
    const text = original.trimEnd() + '\n\n' + fresh.join(' ')
    if (text.length > limit) return { ok: false, reason: `النصّ مع الوسوم أطول من حدّ المنصّة (${limit})` }
    return { ok: true, text }
  }
  const text = typeof o.text === 'string' ? o.text.replace(/\r\n?/g, '\n').trim() : ''
  if (text.length < 10) return { ok: false, reason: 'جاء الجوابُ فارغًا أو أقصرَ من منشور' }
  if (text.length > limit) return { ok: false, reason: `الاقتراح أطول من حدّ المنصّة (${limit})` }
  if (how === 'shorter' && text.length >= original.trim().length) return { ok: false, reason: 'لم يأتِ الاقتراحُ أقصرَ من النصّ' }
  return { ok: true, text }
}

export type AssistOutcome =
  | { readonly kind: 'suggested'; readonly text: string; readonly cost: number; readonly base: string }
  | { readonly kind: 'blocked'; readonly reason: string }
  | { readonly kind: 'failed'; readonly reason: string; readonly cost?: number }

/** ‏اقتراحٌ لمسوّدةٍ تنتظر القرار — والمنشورُ نفسُه لا يُمَسّ. */
export async function assistDraft(deps: WriterDeps, org: string, postId: string, how: AssistHow): Promise<AssistOutcome> {
  const row = await deps.db.prepare('SELECT platform, text, status FROM posts WHERE id = ? AND org_id = ?')
    .bind(postId, org).first<{ platform: string; text: string; status: string }>()
  if (row === null) return { kind: 'failed', reason: 'لا منشور بهذا المعرّف' }
  if (row.status !== 'draft') return { kind: 'failed', reason: 'المساعدةُ للمسوّدة التي تنتظر قرارك وحدها' }
  if (!(row.platform in PLATFORMS)) return { kind: 'failed', reason: 'منصّةٌ لا يُكتب لها' }
  const platform = row.platform as Platform
  const brief = await readBrief(deps.db, org)
  if (how === 'tone' && brief.tone === '') {
    return { kind: 'failed', reason: 'لا نبرةَ في موجز العميل بعد — اكتبها أو استنتجها من «العميل ← الموجز»' }
  }
  const { system, schema } = assistPrompt(how, platform, voiceSection(brief))
  const out = await writeOnce(deps, { org, system, user: row.text, schema, operation: `assist:${how}`, refId: postId })
  if (out.kind === 'blocked') return out
  if (out.kind === 'failed') return { kind: 'failed', reason: out.reason, ...(out.cost === undefined ? {} : { cost: out.cost }) }
  const read = readSuggestion(how, row.text, platform, out.text)
  // ‏‏وما سيردّه الحفظُ لا يُعرض اقتراحًا (`textProblem` نفسُه): «استعمل الاقتراح» لا يصطدم بفحصٍ بعده
  const refused = read.ok ? textProblem(platform, read.text) : null
  if (refused !== null) return { kind: 'failed', reason: refused, cost: out.cost }
  return read.ok ? { kind: 'suggested', text: read.text, cost: out.cost, base: row.text } : { kind: 'failed', reason: read.reason, cost: out.cost }
}

export type ToneOutcome =
  | { readonly kind: 'written'; readonly tone: string; readonly cost: number; readonly from: number }
  | { readonly kind: 'blocked'; readonly reason: string }
  | { readonly kind: 'failed'; readonly reason: string; readonly cost?: number }

/**
 * ‏**نبرةُ العميل من آخر ٢٠ منشورًا** له — ما اعتُمد أو جُدوِل أو نُشر، لا المسوّداتُ ولا المرفوض: ما قَبِله هو. وتُكتب في
 * ‏حقل النبرة من الموجز، وسائرُ الموجز كما هو.
 */
export async function inferTone(deps: WriterDeps, org: string): Promise<ToneOutcome> {
  const rows = await deps.db.prepare(
    `SELECT text FROM posts WHERE org_id = ? AND status IN ('approved','edited','queued','published')
      ORDER BY coalesce(scheduled_at, created_at) DESC LIMIT ?`,
  ).bind(org, TONE_SAMPLE).all<{ text: string }>()
  const texts = (rows.results ?? []).map((r) => r.text.trim()).filter((t) => t !== '')
  if (texts.length < TONE_MIN) {
    return { kind: 'failed', reason: `تُستنتَج النبرةُ من ${TONE_MIN} منشوراتٍ معتمَدة على الأقلّ — وعند العميل ${texts.length}` }
  }
  const system = [
    'هذه منشوراتٌ اعتمدها العميل. صِف نبرتَها في جملةٍ أو جملتين بالعربيّة يقرؤهما كاتبٌ ليكتب مثلها:',
    'الرسميّةُ، وطولُ الجمل، والضمير، والرموزُ التعبيريّة والوسوم إن كانت. لا تلخّص موضوعاتها.',
    `أجب {"tone": "..."} في أقلّ من ${BRIEF_MAX} محرف.`,
  ].join('\n')
  const user = texts.map((t, i) => `--- ${i + 1}\n${t}`).join('\n\n')
  const out = await writeOnce(deps, { org, system, user, schema: TONE_SCHEMA, operation: 'assist:tone-infer', refId: org })
  if (out.kind === 'blocked') return out
  if (out.kind === 'failed') return { kind: 'failed', reason: out.reason, ...(out.cost === undefined ? {} : { cost: out.cost }) }
  let tone = ''
  try { tone = String((JSON.parse(out.text) as { tone?: unknown }).tone ?? '').replace(/\s+/g, ' ').trim() } catch { tone = '' }
  if (tone.length < 6) return { kind: 'failed', reason: 'جاء وصفُ النبرة فارغًا', cost: out.cost }
  const brief = await readBrief(deps.db, org)
  const saved = await writeBrief(deps.db, org, { ...brief, tone })
  return { kind: 'written', tone: saved.tone, cost: out.cost, from: texts.length }
}
