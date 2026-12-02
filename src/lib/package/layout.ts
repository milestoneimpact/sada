/**
 * بنيةُ سلسلة الشهور في المستودع (D-490) — **دالّاتٌ نقيّة: أين يقع الملفّ من الشهر والسلسلة**.
 *
 * ثلاثةُ أماكن فوق البنية القديمة، والقديمةُ تُقرأ كما هي:
 * - `months/YYYY-MM/…` شهرٌ كاملٌ بمجلّداته (`01-plan`، `02-copy`، `03-scripts`، `04-media`، أو `plans/YYYY-MM.md`).
 *   ورقمُ المادّة فيه يُقيَّد بشهره («2027-01/06») فلا تختلط مادّةُ يناير بمادّة ديسمبر في النصّ ولا الوسيطة.
 * - `library/NN-اسم/…` أصولٌ مشتركةٌ تُعاد من أيّ شهرٍ بمسارها، ورقمُها «lib/NN».
 * - `chain.json` عقدُ السلسلة: السلاسلُ وحلقاتُها، والركائزُ ونسبُها.
 */

/** شهرُ المجلّد ومسارُ الملفّ داخله — و`month = null` لما خارج `months/`. */
export interface MonthSplit { readonly month: string | null; readonly inner: string }

const MONTH_DIR = /^months\/(\d{4}-(?:0[1-9]|1[0-2]))\/(.+)$/

export function splitMonth(rel: string): MonthSplit {
  const m = MONTH_DIR.exec(rel)
  return m === null ? { month: null, inner: rel } : { month: m[1]!, inner: m[2]! }
}

/** رقمُ المادّة مقيَّدًا بمكانه: «06» في البنية القديمة، و«2027-01/06» في شهرٍ، و«lib/06» في المكتبة. */
export const qualifyItem = (scope: string | null, item: string): string => (scope === null || item.includes('/') ? item : scope + '/' + item)

export const CHAIN_PATH = 'chain.json'
export const LIBRARY_DIR = 'library'

export interface ChainSeries { readonly id: string; readonly name: string; readonly episodes: number | null }
export interface ChainPillar { readonly id: string; readonly name: string; readonly share: number | null }
export interface Chain {
  readonly series: readonly ChainSeries[]
  readonly pillars: readonly ChainPillar[]
  readonly problems: readonly string[]
}

const ID = /^[a-z0-9][a-z0-9-]{0,39}$/
const EMPTY: Chain = { series: [], pillars: [], problems: [] }

/**
 * يقرأ `chain.json` بلا رمي: ما لا يُفهم سببٌ بالعربيّة، والسليمُ يبقى. والصيغةُ:
 * `{"format":"sada-chain/1","series":[{"id":"impact","name":"سلسلة الأثر","episodes":8}],"pillars":[{"id":"teach","name":"تعليم","share":0.4}]}`
 */
export function readChain(text: string): Chain {
  let raw: unknown
  try { raw = JSON.parse(text) } catch { return { ...EMPTY, problems: ['chain.json: ليس JSON صالحًا'] } }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return { ...EMPTY, problems: ['chain.json: يُنتظر كائنٌ فيه series وpillars'] }
  const o = raw as Record<string, unknown>
  const problems: string[] = []
  if (o['format'] !== undefined && o['format'] !== 'sada-chain/1') problems.push(`chain.json: الصيغة «${String(o['format'])}» لا تُعرف، والمعروفة sada-chain/1`)
  const list = (k: string): Record<string, unknown>[] => {
    const v = o[k]
    if (v === undefined) return []
    if (!Array.isArray(v)) { problems.push(`chain.json: «${k}» ليست قائمة`); return [] }
    return v.filter((x, i) => {
      const ok = typeof x === 'object' && x !== null && !Array.isArray(x)
      if (!ok) problems.push(`chain.json: «${k}» البند ${i + 1} ليس كائنًا`)
      return ok
    }) as Record<string, unknown>[]
  }
  const seen = new Set<string>()
  const head = (k: string, x: Record<string, unknown>, i: number): { id: string; name: string } | null => {
    const id = typeof x['id'] === 'string' ? x['id'].trim() : ''
    const name = typeof x['name'] === 'string' ? x['name'].trim() : ''
    if (!ID.test(id)) { problems.push(`chain.json: «${k}» البند ${i + 1}: المعرّف «${id}» حروفٌ لاتينيّةٌ صغيرةٌ وأرقام`); return null }
    if (seen.has(k + ':' + id)) { problems.push(`chain.json: «${k}» المعرّف «${id}» مكرّر`); return null }
    if (name === '' || name.length > 80) { problems.push(`chain.json: «${k}» «${id}» بلا اسمٍ أو اسمُه فوق 80 محرفًا`); return null }
    seen.add(k + ':' + id)
    return { id, name }
  }
  const series: ChainSeries[] = []
  list('series').forEach((x, i) => {
    const h = head('series', x, i)
    if (h === null) return
    const e = x['episodes']
    const episodes = typeof e === 'number' && Number.isInteger(e) && e > 0 && e <= 365 ? e : null
    if (e !== undefined && episodes === null) problems.push(`chain.json: السلسلة «${h.id}»: عددُ الحلقات عددٌ صحيحٌ بين 1 و365`)
    series.push({ ...h, episodes })
  })
  const pillars: ChainPillar[] = []
  list('pillars').forEach((x, i) => {
    const h = head('pillars', x, i)
    if (h === null) return
    const s = x['share']
    const share = typeof s === 'number' && s > 0 && s <= 1 ? s : null
    if (s !== undefined && share === null) problems.push(`chain.json: الركيزة «${h.id}»: النسبةُ كسرٌ بين 0 و1`)
    pillars.push({ ...h, share })
  })
  const total = pillars.reduce((a, p) => a + (p.share ?? 0), 0)
  if (total > 1.0001) problems.push(`chain.json: مجموعُ نسب الركائز ${Math.round(total * 100)}٪ فوق 100٪`)
  return { series, pillars, problems }
}
