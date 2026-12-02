/**
 * ملخّصُ الاستمرار (D-491) — **ما يرثه الشهرُ القادم من سابقه، من اللقطة المحفوظة ونتائج النشر، بلا نداءٍ ولا كلفة**.
 *
 * أربعةُ أشياء: (١) السلاسلُ من `chain.json` وأين بلغت، والبندُ منها ما ذكر في فكرته `#معرّفها` أو اسمَها. (٢) أنجحُ ثلاثة
 * منشوراتٍ بنسبة التفاعل إلى الظهور، ولكلٍّ رقمُه. (٣) الساعةُ الأنجح لكلّ منصّة إن ثبتت على ثلاثة منشوراتٍ فأكثر. (٤) ما لم
 * يُنشر فيُحمَل، والأصولُ الجاهزة، والخيطُ المفتوح (آخرُ فكرةٍ في الشهر). ثمّ `briefMarkdown` يكتبه `00-brief.md` للوكيل.
 *
 * والاقتراحُ لا يُقطع بلا رقم: «لم تثبت بعد» حين تقلّ العيّنة (قاعدةُ دليل الوكيل: لا «الأفضل» بلا دليل).
 */
import type { Db } from '../tokens'
import type { Chain } from './layout'
import type { PlanRules, PlanRule } from '../plan/guidelines'
import { entryPeriod, type Snapshot, type SnapshotEntry } from './diff'

/** نتيجةُ منشورٍ من الشهر: حالُه وأرقامُه في أطول نافذةٍ قِيست. */
export interface PostResult {
  readonly item: string
  readonly platform: string
  readonly status: string
  /** «HH» بتوقيت المالك من موعد الحزمة، و`null` إن لم يُعرف. */
  readonly hour: string | null
  readonly impressions: number | null
  readonly engagements: number | null
}

export interface SeriesProgress {
  readonly id: string
  readonly name: string
  readonly planned: number | null
  /** بنودُ الشهر التي ذكرتها (مادّةٌ على منصّتين بندٌ واحد). */
  readonly inMonth: number
  readonly published: number
}

export interface TopPost { readonly item: string; readonly platform: string; readonly idea: string; readonly rate: number; readonly impressions: number }
export interface BestHour { readonly platform: string; readonly hour: string | null; readonly rate: number | null; readonly avg: number | null; readonly sample: number; readonly why: string }

export interface ContinuityBrief {
  readonly from: string
  readonly next: string
  readonly total: number
  readonly perPlatform: Readonly<Record<string, number>>
  readonly published: number
  readonly series: readonly SeriesProgress[]
  readonly unlinked: number
  readonly top: readonly TopPost[]
  readonly hours: readonly BestHour[]
  readonly carry: readonly { readonly item: string; readonly platform: string; readonly idea: string; readonly status: string }[]
  readonly assets: readonly string[]
  readonly openThread: string | null
  /** أيّامُ آخر الشهر بعد آخر منشورٍ مخطّط: الفجوةُ بين الشهرين (D-498)، و`null` إن غطّت الخطّةُ الشهرَ إلى آخره. */
  readonly gap: { readonly from: string; readonly to: string; readonly days: number } | null
  readonly problems: readonly string[]
}

/** أيّامُ الشهر «YYYY-MM-DD» بالترتيب. */
export function monthDays(month: string): string[] {
  const [y, m] = month.split('-').map(Number) as [number, number]
  const n = new Date(Date.UTC(y, m, 0)).getUTCDate()
  return Array.from({ length: n }, (_, k) => `${month}-${String(k + 1).padStart(2, '0')}`)
}

/** أيّامُ الشهر التي لا منشورَ مخطّطًا فيها (D-498). */
export function emptyDays(entries: readonly { readonly date: string }[], month: string): string[] {
  const has = new Set(entries.map((e) => e.date.slice(0, 10)))
  return monthDays(month).filter((d) => !has.has(d))
}

/** ما بعد آخر منشورٍ مخطّط إلى آخر الشهر — فجوةُ 22 إلى 31 ديسمبر التي وجدها المالك (D-498). */
export function tailGap(entries: readonly { readonly date: string }[], month: string): ContinuityBrief['gap'] {
  const days = monthDays(month)
  const last = entries.map((e) => e.date.slice(0, 10)).filter((d) => d.startsWith(month)).sort().pop()
  if (last === undefined) return null
  const rest = days.filter((d) => d > last)
  return rest.length === 0 ? null : { from: rest[0]!, to: rest[rest.length - 1]!, days: rest.length }
}

/** «2026-12» ← «2027-01». */
export function nextMonth(month: string): string {
  const [y, m] = month.split('-').map(Number) as [number, number]
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`
}

const MIN_SAMPLE = 3
const rateOf = (r: PostResult): number | null =>
  r.impressions === null || r.impressions <= 0 || r.engagements === null ? null : r.engagements / r.impressions
const plain = (item: string): string => item.split('/').pop() ?? item
/** ما يُقرأ من الصفّ: فكرتُه، أو نصُّه حين لا فكرة — قالبُ `plans/YYYY-MM.md` (D-390) يكتب النصَّ وحده (وجدته التجربةُ الكاملة، D-497). */
export const gist = (e: { readonly idea: string; readonly text: string | null }): string => (e.idea.trim() !== '' ? e.idea : e.text ?? '')

/** هل تذكر الفكرةُ السلسلة: `#impact` أو اسمُها كما في العقد. */
export function mentions(idea: string, s: { readonly id: string; readonly name: string }): boolean {
  return new RegExp('(^|[^a-z0-9-])#' + s.id + '(?![a-z0-9-])', 'i').test(idea) || idea.includes(s.name)
}

export function continuityBrief(i: {
  readonly from: string
  readonly entries: readonly SnapshotEntry[]
  readonly chain: Chain | null
  readonly results: readonly PostResult[]
  readonly assets: readonly string[]
}): ContinuityBrief {
  const month = i.entries.filter((e) => entryPeriod(e) === i.from)
  const perPlatform: Record<string, number> = {}
  for (const e of month) perPlatform[e.platform] = (perPlatform[e.platform] ?? 0) + 1
  const res = new Map(i.results.map((r) => [r.item + '|' + r.platform, r]))
  const isPublished = (e: SnapshotEntry): boolean => res.get(e.item + '|' + e.platform)?.status === 'published'
  const ideaOf = new Map(month.map((e) => [e.item, gist(e)]))

  const linked = new Set<string>()
  const series = (i.chain?.series ?? []).map((s) => {
    const items = [...new Set(month.filter((e) => mentions(gist(e), s)).map((e) => e.item))]
    items.forEach((x) => linked.add(x))
    return { id: s.id, name: s.name, planned: s.episodes, inMonth: items.length, published: items.filter((x) => month.some((e) => e.item === x && isPublished(e))).length }
  })
  const allItems = new Set(month.map((e) => e.item))

  const scored = i.results.map((r) => ({ r, rate: rateOf(r) })).filter((x): x is { r: PostResult; rate: number } => x.rate !== null)
  const top = [...scored].sort((a, b) => b.rate - a.rate || (b.r.impressions ?? 0) - (a.r.impressions ?? 0)).slice(0, 3)
    .map(({ r, rate }) => ({ item: plain(r.item), platform: r.platform, idea: ideaOf.get(r.item) ?? '', rate, impressions: r.impressions ?? 0 }))

  const hours: BestHour[] = Object.keys(perPlatform).sort().map((platform) => {
    const own = scored.filter((x) => x.r.platform === platform && x.r.hour !== null)
    if (own.length < MIN_SAMPLE) return { platform, hour: null, rate: null, avg: null, sample: own.length, why: `لم تثبت بعد: ${own.length} من ${MIN_SAMPLE} منشوراتٍ مقيسة` }
    const avg = own.reduce((a, x) => a + x.rate, 0) / own.length
    const byHour = new Map<string, number[]>()
    for (const x of own) byHour.set(x.r.hour!, [...(byHour.get(x.r.hour!) ?? []), x.rate])
    const best = [...byHour].filter(([, v]) => v.length >= MIN_SAMPLE).map(([h, v]) => ({ h, rate: v.reduce((a, b) => a + b, 0) / v.length, n: v.length }))
      .sort((a, b) => b.rate - a.rate)[0]
    if (best === undefined) return { platform, hour: null, rate: null, avg, sample: own.length, why: `لا ساعةَ فيها ${MIN_SAMPLE} منشوراتٍ مقيسة` }
    if (best.rate <= avg) return { platform, hour: null, rate: best.rate, avg, sample: best.n, why: 'لا ساعةَ تعلو متوسّط المنصّة' }
    return { platform, hour: best.h + ':00', rate: best.rate, avg, sample: best.n, why: '' }
  })

  const carry = month.filter((e) => { const s = res.get(e.item + '|' + e.platform)?.status; return s === 'failed' || s === undefined || s === 'draft' })
    .map((e) => ({ item: plain(e.item), platform: e.platform, idea: gist(e), status: res.get(e.item + '|' + e.platform)?.status ?? 'none' }))
  const last = [...month].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)).pop()

  return {
    from: i.from, next: nextMonth(i.from), total: month.length, perPlatform,
    published: month.filter(isPublished).length,
    series, unlinked: [...allItems].filter((x) => !linked.has(x)).length,
    top, hours, carry, assets: [...i.assets].sort(),
    openThread: last === undefined || gist(last).trim() === '' ? null : gist(last).trim(),
    gap: tailGap(month, i.from),
    problems: i.chain?.problems ?? [],
  }
}

const PLATFORM: Readonly<Record<string, string>> = { x: 'X', linkedin: 'LinkedIn', 'linkedin-page': 'صفحة LinkedIn' }
const pct = (n: number): string => (Math.round(n * 1000) / 10).toFixed(1) + '٪'
const STATUS: Readonly<Record<string, string>> = { failed: 'تعثّر', draft: 'مسوّدة', none: 'لم يُكتب' }

/** `months/YYYY-MM/00-brief.md`: ما يقرؤه الوكيلُ قبل كتابة الشهر القادم (دليلُ الوكيل). */
export function briefMarkdown(b: ContinuityBrief): string {
  const L: string[] = [`# ملخّص الاستمرار: من ${b.from} إلى ${b.next}`, '',
    `> كتبه صدى من خطّة ${b.from} ونتائجها. اقرأه قبل كتابة \`months/${b.next}/\`، وارفع رقم الحلقة، وأعد استعمال \`library/\`.`, '',
    '## الشهر السابق', '', `${b.total} منشورًا، نُشر منها ${b.published}. ` + Object.entries(b.perPlatform).map(([k, n]) => `${PLATFORM[k] ?? k} ${n}`).join('، ') + '.', '',
    '## السلاسل', '']
  if (b.series.length === 0) L.push('لا سلاسل في `chain.json`.')
  for (const s of b.series) {
    const next = s.planned !== null && s.inMonth >= s.planned ? 'اكتملت حلقاتها المخطّطة' : `الحلقةُ التالية تبدأ بعد ${s.inMonth}`
    L.push(`- **${s.name}** (\`#${s.id}\`): ${s.inMonth} في الشهر، نُشر ${s.published}${s.planned === null ? '' : ` من ${s.planned} مخطّطة`}. ${next}.`)
  }
  if (b.unlinked > 0) L.push('', `${b.unlinked} مادّةً لم تذكر سلسلة. اكتب \`#معرّف_السلسلة\` في الفكرة لتُعدّ.`)
  L.push('', '## الأنجح', '')
  if (b.top.length === 0) L.push('لا منشورَ مقيسٌ بعد.')
  b.top.forEach((t, k) => L.push(`${k + 1}. المادّة ${t.item} على ${PLATFORM[t.platform] ?? t.platform}: تفاعلٌ ${pct(t.rate)} من ${t.impressions} ظهورًا. ${t.idea}`))
  L.push('', '## الساعة', '')
  for (const h of b.hours) L.push(`- ${PLATFORM[h.platform] ?? h.platform}: ` + (h.hour === null ? h.why : `${h.hour} بتفاعل ${pct(h.rate!)} مقابل متوسّط ${pct(h.avg!)} على ${h.sample} منشورات`))
  L.push('', '## يُحمَل إلى الشهر القادم', '')
  if (b.carry.length === 0) L.push('لا شيء: نُشر كلُّ ما خُطّط.')
  for (const c of b.carry) L.push(`- المادّة ${c.item} على ${PLATFORM[c.platform] ?? c.platform} (${STATUS[c.status] ?? c.status}): ${c.idea}`)
  L.push('', '## أصولٌ جاهزة', '')
  if (b.assets.length === 0) L.push('لا أصلَ في `library/` بعد.')
  for (const a of b.assets) L.push(`- \`${a}\``)
  if (b.gap !== null) L.push('', '## أيّامٌ بلا خطّة', '', `من ${b.gap.from} إلى ${b.gap.to} (${b.gap.days} يومًا) لا منشورَ فيها. غطّها **في ملفّ ${b.from} نفسِه** قبل أن يبدأ ${b.next}: ملفٌّ جديدٌ لـ${b.from} يحلّ محلّ خطّته كلِّها.`)
  L.push('', '## الخيط المفتوح', '', b.openThread ?? 'لم يُترك خيط: ابدأ الشهر بفكرةٍ تصل بآخر ما نُشر.', '')
  return L.join('\n')
}

/** الأشهرُ التي في آخر لقطةٍ طُبّقت، الأحدثُ أوّلًا. */
export function snapshotMonths(snap: Snapshot | null): string[] {
  return [...new Set((snap?.entries ?? []).map(entryPeriod).filter((p) => p !== ''))].sort().reverse()
}

/** نتائجُ منشورات الحزمة لشهرٍ، كلُّ استعلامٍ بمنظّمته. */
export async function monthResults(db: Db, org: string, month: string): Promise<PostResult[]> {
  const { results } = await db.prepare(
    `SELECT p.package_item_no AS item, p.platform AS platform, p.status AS status, substr(p.package_due, 12, 2) AS hour,
            m.impressions AS impressions,
            CASE WHEN m.post_id IS NULL THEN NULL ELSE coalesce(m.reactions, 0) + coalesce(m.comments, 0) + coalesce(m.shares, 0) END AS engagements
       FROM posts p
       LEFT JOIN metrics m ON m.org_id = p.org_id AND m.post_id = p.id
            AND m.window = (SELECT m2.window FROM metrics m2 WHERE m2.org_id = p.org_id AND m2.post_id = p.id
                             ORDER BY CASE m2.window WHEN '7d' THEN 0 WHEN '72h' THEN 1 ELSE 2 END LIMIT 1)
      WHERE p.org_id = ? AND p.package_period = ? AND p.package_item_no IS NOT NULL AND p.status <> 'rejected'
      LIMIT 800`,
  ).bind(org, month).all<{ item: string; platform: string; status: string; hour: string | null; impressions: number | null; engagements: number | null }>()
  return results.map((r) => ({ ...r, hour: r.hour !== null && /^\d{2}$/.test(r.hour) ? r.hour : null }))
}

/** الأصولُ الجاهزة: وسائطُ `library/` المنقولةُ إلى صدى. */
export async function libraryAssets(db: Db, org: string): Promise<string[]> {
  const { results } = await db.prepare("SELECT path FROM package_media WHERE org_id = ? AND is_current = 1 AND item_no LIKE 'lib/%' ORDER BY path LIMIT 200")
    .bind(org).all<{ path: string }>()
  return results.map((r) => r.path)
}

/** «2027-01» ← «2026-12». */
export function prevMonth(month: string): string {
  const [y, m] = month.split('-').map(Number) as [number, number]
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`
}

const SCRIPT_CLIP = 600

/** مقتطفُ السيناريو للسياق (D-495): بلا عناوين markdown ولا أسطرٍ فارغة، بسقف 600 محرف. */
export function scriptExcerpt(md: string): string {
  const flat = md.split('\n').map((l) => l.replace(/^#+\s*/, '').trim()).filter((l) => l !== '').join(' ')
  return flat.length > SCRIPT_CLIP ? flat.slice(0, SCRIPT_CLIP - 1) + '…' : flat
}

/** فكرةُ الصفّ ومعها سيناريو مادّته إن وُجد: النموذجُ يكتب من المادّة نفسِها لا من سطرٍ واحد. */
export function ideaWithScript(idea: string, script: string | undefined): string {
  return script === undefined || script === '' ? idea : idea + ' — من سيناريو المادّة: ' + script
}

/**
 * سياقُ الاستمرار في قواعد الكتابة (D-495): بنودٌ تُلحق بقواعد كلّ منصّة في الخطّة، فتمرّ من `rulesSection` القائم إلى
 * تعليمات الكتابة بلا مسارٍ جديد. الخيطُ المفتوح، وأين بلغت كلُّ سلسلة، وفكرةُ أنجح منشور — وصفٌ يُراعى لا قيد.
 */
export function continuityRules(rules: PlanRules | null, b: ContinuityBrief, platforms: readonly string[]): PlanRules {
  const add: PlanRule[] = []
  if (b.openThread !== null) add.push({ item: 'الخيطُ المفتوح من ' + b.from, value: b.openThread.slice(0, 300) })
  for (const s of b.series) add.push({ item: 'السلسلة «' + s.name + '»', value: `بلغت ${s.inMonth} في ${b.from}${s.planned === null ? '' : ` من ${s.planned}`}، فما يُكتب لها يكمل من الحلقة ${s.inMonth + 1}` })
  const top = b.top[0]
  if (top !== undefined && top.idea !== '') add.push({ item: 'الأنجحُ في ' + b.from, value: `${top.idea.slice(0, 200)} (تفاعل ${(Math.round(top.rate * 1000) / 10).toFixed(1)}٪)` })
  if (add.length === 0) return rules ?? {}
  const out: Record<string, readonly PlanRule[]> = { ...(rules ?? {}) }
  for (const p of platforms) {
    const key = Object.keys(out).find((k) => k.toLowerCase() === p) ?? p
    out[key] = [...(out[key] ?? []), ...add]
  }
  return out
}
