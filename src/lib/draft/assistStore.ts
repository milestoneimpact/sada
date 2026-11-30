/**
 * ‏‏**اقتراحُ المساعدة المعروض** (D-464) — في KV ساعةً واحدة، لكلّ منظّمةٍ ومنشور، **ومعه النصُّ الذي كُتب عليه**.
 *
 * ‏فيُعرض ما دام نصُّ المسوّدة كما كان، ويختفي حين يُحفظ غيرُه (ومنه «استعمل الاقتراح»). **وضغطةٌ ثانيةٌ بالزرّ نفسِه على
 * ‏النصّ نفسِه لا تُنادي ثانيةً**: الاقتراحُ القائمُ يُعاد بلا كلفة — النقرةُ المزدوجة لا تُدفع مرّتين.
 */
import { isAssistHow, type AssistHow } from './assist'

export const ASSIST_TTL_SECONDS = 3600

export interface KvLike {
  get(key: string): Promise<string | null>
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>
}

export interface StoredAssist {
  readonly how: AssistHow
  readonly text: string
  /** النصُّ الذي كُتب عليه الاقتراح. */
  readonly base: string
}

const keyOf = (org: string, postId: string): string => `assist:${org}:${postId}`

async function readRaw(kv: KvLike, org: string, postId: string): Promise<StoredAssist | null> {
  try {
    const raw = await kv.get(keyOf(org, postId))
    if (raw === null) return null
    const v = JSON.parse(raw) as Partial<StoredAssist>
    if (typeof v.how !== 'string' || !isAssistHow(v.how) || typeof v.text !== 'string' || typeof v.base !== 'string') return null
    return { how: v.how, text: v.text, base: v.base }
  } catch {
    return null
  }
}

/** الاقتراحُ إن كان لهذا النصّ نفسِه — وإلّا لا شيء. */
export async function readAssist(kv: KvLike, org: string, postId: string, current: string): Promise<{ readonly how: AssistHow; readonly text: string } | null> {
  const s = await readRaw(kv, org, postId)
  return s === null || s.base !== current || s.text === current ? null : { how: s.how, text: s.text }
}

/** أيوجد اقتراحٌ بهذا الزرّ على هذا النصّ؟ — فلا نداءَ ثانٍ. */
export async function sameAssist(kv: KvLike, org: string, postId: string, how: AssistHow, current: string): Promise<boolean> {
  const s = await readRaw(kv, org, postId)
  return s !== null && s.how === how && s.base === current
}

export async function writeAssist(kv: KvLike, org: string, postId: string, value: StoredAssist): Promise<void> {
  await kv.put(keyOf(org, postId), JSON.stringify(value), { expirationTtl: ASSIST_TTL_SECONDS })
}
