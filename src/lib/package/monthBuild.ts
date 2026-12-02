/**
 * **بناءُ الشهر في صدى** (D-500) — دالّاتٌ نقيّة: ما يُطلب من النموذج، وما يُقبل من جوابه، وما يُكتب في فرع المسوّدة.
 *
 * النموذجُ يعيد JSON بمخطّطٍ مفروض (`MONTH_SCHEMA`): صفوفُ الشهر، وموادُّ الموشن بمشاهد محرّك المالك. وصدى **لا يكتب شيئًا
 * لم يسلم من فحصه**: الصفوفُ تمرّ بقارئ القالب نفسِه (`checkPlanFile`)، والأيّامُ تغطّي الشهرَ كلَّه (D-498)، والمشهدُ لا يحمل
 * إلّا مفاتيحَ المحرّك، والنصُّ في المشهد لا يحمل وسمًا إلّا `<br>` و`<span class="g">`.
 */
import { checkPlanFile } from '../plan/schema'
import { renderTemplate, type TemplateRow } from '../plan/template'
import { monthDays } from './continuity'

export type Framework = 'm' | 'i' | 'l' | 'x'
export interface Scene {
  readonly d: number
  readonly lab?: string; readonly big?: string; readonly mid?: string; readonly sub?: string; readonly sub0?: string
  readonly strike?: boolean; readonly st?: number
  readonly row?: readonly (readonly [string, string])[]; readonly fill?: boolean; readonly gap?: number
  readonly list?: readonly (readonly [string, string])[]
  readonly vs?: readonly (readonly [string, string, number?])[]
  readonly opts?: readonly string[]; readonly ans?: number; readonly reveal?: number
  readonly logo?: boolean
}
export interface MonthItem { readonly n: string; readonly fw: Framework; readonly slug: string; readonly title: string; readonly scenes: readonly Scene[]; readonly script: readonly string[] }
export interface MonthRow { readonly date: string; readonly time: string; readonly platform: 'x' | 'linkedin' | 'linkedin-page'; readonly text: string; readonly item: string | null; readonly kind: string }
export interface MonthBuild { readonly theme: string; readonly rows: readonly MonthRow[]; readonly items: readonly MonthItem[] }

const str = { type: 'string' } as const
const pair = { type: 'array', items: str } as const
const nul = (t: Record<string, unknown>): Record<string, unknown> => ({ ...t, type: [t['type'], 'null'] })
/** ‏مفاتيحُ المشهد كلُّها مطلوبةٌ تقبل `null` (الوضعُ الصارم يشترط الكلّ)، و`cleanScene` يُسقط الفارغ. */
const SCENE_PROPS: Record<string, unknown> = {
  d: { type: 'number' }, lab: nul(str), big: nul(str), mid: nul(str), sub: nul(str), sub0: nul(str), strike: nul({ type: 'boolean' }), st: nul({ type: 'number' }),
  row: nul({ type: 'array', items: pair }), fill: nul({ type: 'boolean' }), gap: nul({ type: 'number' }), list: nul({ type: 'array', items: pair }),
  vs: nul({ type: 'array', items: { type: 'array', items: str } }), opts: nul({ type: 'array', items: str }), ans: nul({ type: 'number' }), reveal: nul({ type: 'number' }), logo: nul({ type: 'boolean' }),
}
/** مشهدُ الجواب بلا مفاتيحه الفارغة. */
export function cleanScene(s: Record<string, unknown>): Scene {
  return Object.fromEntries(Object.entries(s).filter(([, v]) => v !== null && v !== undefined)) as unknown as Scene
}
/** مخطَّطُ الجواب: يُفرض على النموذج. */
export const MONTH_SCHEMA: Record<string, unknown> = {
  type: 'object', additionalProperties: false, required: ['theme', 'rows', 'items'],
  properties: {
    theme: str,
    rows: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['date', 'time', 'platform', 'text', 'item', 'kind'], properties: {
      date: str, time: str, platform: { type: 'string', enum: ['x', 'linkedin', 'linkedin-page'] }, text: str, item: { type: ['string', 'null'] }, kind: str } } },
    items: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['n', 'fw', 'slug', 'title', 'scenes', 'script'], properties: {
      n: str, fw: { type: 'string', enum: ['m', 'i', 'l', 'x'] }, slug: str, title: str, script: { type: 'array', items: str },
      scenes: { type: 'array', items: { type: 'object', additionalProperties: false, required: Object.keys(SCENE_PROPS), properties: SCENE_PROPS } } } } },
  },
}

const SCENE_KEYS = new Set(['d', 'lab', 'big', 'mid', 'sub', 'sub0', 'strike', 'st', 'row', 'fill', 'gap', 'list', 'vs', 'opts', 'ans', 'reveal', 'logo'])
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/
const PRICE = /(\d[\d,.]*\s*(ريال|ر\.س|دولار|\$|SAR|USD|درهم))|خصم\s*\d|\d+\s*٪\s*خصم/i

/**
 * نصُّ المشهد: يُدخله المحرّكُ `innerHTML`، فلا يُقبل منه إلّا `<br>` و`<span class="g">…</span>`؛ وكلُّ وسمٍ غيرهما يُهرَّب.
 */
export function sceneText(s: string): string {
  const esc = s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
  return esc.replace(/&lt;br\s*\/?&gt;/gi, '<br>').replace(/&lt;span class=&quot;g&quot;&gt;/g, '<span class="g">').replace(/&lt;\/span&gt;/g, '</span>')
}

/** يفحص البناءَ قبل أيّ كتابة — كلُّ ملحوظةٍ بالعربيّة، وفارغةٌ إن سلم. */
export function checkBuild(b: MonthBuild, period: string): string[] {
  const out: string[] = []
  const itemNos = new Set(b.items.map((i) => i.n))
  for (const r of b.rows) {
    if (!r.date.startsWith(period + '-')) out.push(`${r.date}: خارج شهر ${period}`)
    if (r.item !== null && !itemNos.has(r.item)) out.push(`${r.date}: يذكر المادّة ${r.item} ولا مادّةَ بهذا الرقم`)
    if (PRICE.test(r.text)) out.push(`${r.date} ${r.platform}: سعرٌ أو خصم، وهما ممنوعان`)
  }
  const days = new Set(b.rows.map((r) => r.date))
  const empty = monthDays(period).filter((d) => !days.has(d))
  if (empty.length > 0) out.push(`${empty.length} يومًا بلا منشور: ${empty.map((d) => d.slice(8)).join('، ')}`)
  const seen = new Set<string>()
  for (const i of b.items) {
    if (!/^\d{2,3}$/.test(i.n)) out.push(`المادّة «${i.n}»: الرقمُ رقمان أو ثلاثة`)
    if (seen.has(i.n)) out.push(`المادّة ${i.n} مكرّرة`)
    seen.add(i.n)
    if (!SLUG.test(i.slug)) out.push(`المادّة ${i.n}: الاسمُ اللاتينيّ «${i.slug}» حروفٌ صغيرةٌ وأرقامٌ وشرطاتٌ فقط`)
    if (i.scenes.length < 2 || i.scenes.length > 7) out.push(`المادّة ${i.n}: ${i.scenes.length} مشاهد، والمقبولُ من 2 إلى 7`)
    const total = i.scenes.reduce((a, s) => a + s.d, 0)
    if (total < 10 || total > 45) out.push(`المادّة ${i.n}: ${Math.round(total)} ثانية، والمقبولُ من 10 إلى 45`)
    for (const s of i.scenes) for (const k of Object.keys(s)) if (!SCENE_KEYS.has(k)) out.push(`المادّة ${i.n}: مفتاحُ المشهد «${k}» لا يعرفه المحرّك`)
    if (i.scenes.at(-1)?.logo !== true) out.push(`المادّة ${i.n}: آخرُ مشهدٍ الشعار`)
  }
  const md = monthMarkdown(b, period)
  const r = checkPlanFile(`plans/${period}.md`, md)
  for (const l of r.lines) out.push(l)
  return out
}

/** مسارُ مقطع المادّة في الشهر، بالتناوب داكنًا وفاتحًا. */
export const mediaPath = (period: string, i: MonthItem, k: number): string =>
  `months/${period}/04-media/${i.n}-${i.slug}/${i.n}-${i.slug}-v1-${k % 2 === 0 ? 'dark' : 'light'}-1080x1080.mp4`

/** جدولُ الشهر بالقالب (D-390): الملفُّ يُربط بالمادّة، والملاحظةُ نوعُ المنشور. */
export function monthMarkdown(b: MonthBuild, period: string): string {
  const order = new Map(b.items.map((i, k) => [i.n, k]))
  const byN = new Map(b.items.map((i) => [i.n, i]))
  const rows: TemplateRow[] = [...b.rows].sort((x, y) => (x.date + x.time).localeCompare(y.date + y.time)).map((r) => {
    const it = r.item === null ? undefined : byN.get(r.item)
    return { day: r.date, time: r.time, platform: r.platform, text: r.text, media: it === undefined ? '' : mediaPath(period, it, order.get(it.n)!), note: it === undefined ? r.kind : `مادّة ${it.n} · ${it.title}` }
  })
  return renderTemplate(period, 'md', rows, `خطّة ${period}: ${b.theme}`)
}

/** ملفُّ المحرّك `04-media/engine/items/NN.js`: JSON مهرَّبُ النصوص، لا شيفرةٌ من النموذج. */
export function engineItem(i: MonthItem, of: number): string {
  const t = (v: string | undefined): string | undefined => (v === undefined ? undefined : sceneText(v))
  const scenes = i.scenes.map((s) => ({
    ...s, lab: t(s.lab), big: t(s.big), mid: t(s.mid), sub: t(s.sub), sub0: t(s.sub0),
    row: s.row?.map(([a, b]) => [sceneText(a), sceneText(b)]), list: s.list?.map(([a, b]) => [sceneText(a), sceneText(b)]),
    vs: s.vs?.map((c) => [sceneText(String(c[0])), sceneText(String(c[1])), ...(c[2] === undefined ? [] : [Number(c[2])])]),
    opts: s.opts?.map(sceneText),
  }))
  return 'window.ITEM=' + JSON.stringify({ n: i.n, of: String(of), fw: i.fw, slug: i.slug, scenes }) + ';\n'
}

/** ما يُكتب في فرع المسوّدة: مسارٌ ← محتوى. */
export function buildFiles(b: MonthBuild, period: string): Record<string, string> {
  const last = Math.max(0, ...b.items.map((i) => Number(i.n)))
  const files: Record<string, string> = { [`months/${period}/plans/${period}.md`]: monthMarkdown(b, period) }
  for (const i of b.items) {
    const posts = b.rows.filter((r) => r.item === i.n)
    const x = posts.find((r) => r.platform === 'x')?.text ?? ''
    const li = posts.find((r) => r.platform !== 'x')?.text ?? ''
    files[`months/${period}/03-scripts/${i.n}-${i.slug}-v1.md`] = [`# المادّة ${i.n}: ${i.title} (v1)`, '', '## المشاهد', '', ...i.script.map((s, k) => `${k + 1}. ${s}`), '', '---', '', '## نصّ X', '', x, '', '---', '', '## نصّ LinkedIn', '', li, ''].join('\n')
    files[`04-media/engine/items/${i.n}.js`] = engineItem(i, last)
  }
  files[`months/${period}/README.md`] = [`# ${period}: ${b.theme}`, '', `بناه صدى: ${b.rows.length} منشورًا و${b.items.length} مادّة موشن. المقاطعُ يصيّرها \`.github/workflows/sada-render.yml\` في هذا الفرع.`, '',
    '| المادّة | العنوان |', '|---|---|', ...b.items.map((i) => `| ${i.n} | ${i.title} |`), ''].join('\n')
  return files
}

/** ما يُعطى للنموذج: الملخّصُ وإرشاداتُ المالك وما نُشر قريبًا، ومشاهدُ المحرّك. **لا رمزَ ولا معرّفَ حساب**. */
export function monthPrompt(i: {
  readonly period: string
  readonly brief: string
  readonly guidelines: string
  readonly recent: readonly string[]
  readonly firstItem: number
  readonly platforms: readonly string[]
  readonly note: string
}): { system: string; user: string } {
  const system = [
    'أنت محرّرُ محتوى لحسابٍ مهنيّ عربيّ. تكتب خطّةَ نشرٍ لشهرٍ كامل بالعربيّة الفصيحة الواضحة: جملٌ قصيرة، فكرةٌ واحدةٌ للمنشور، بلا تهويل.',
    'القواعد التي لا تُكسر: لا أسعار ولا خصومات ولا وعود ولا أرقامَ أو إحصاءاتٍ غيرَ موثّقة، ولا أسماءَ عملاء، ولا تكرارَ لنصٍّ نُشر، وثلاثةُ وسومٍ على الأكثر، وX لا يتجاوز 280 حرفًا للتغريدة (وسطرُ --- يفصل تغريدات السلسلة).',
    'غطِّ كلَّ يومٍ في الشهر بمنشورٍ واحدٍ على الأقلّ. وإرشاداتُ المالك تعلو هذا في النبرة والإيقاع والساعة والوسوم.',
    'موادُّ الموشن مشاهدُ لمحرّكٍ ثابت (1080×1080). مفاتيحُ المشهد: d مدّتُه بالثواني؛ lab تسميةٌ لاتينيّةٌ صغيرة؛ big عنوانٌ كبير؛ mid جملةٌ وسطى؛ sub وsub0 سطرٌ صغيرٌ تحت أو فوق؛ strike مع st شطبُ الجملة بعد st ثانية؛ row أو list عناصرُ [عنوان، وصف] (row أفقيّةٌ حتّى 4، list عموديّةٌ حتّى 4)؛ vs عمودان [عنوان، قيمة، 1 للغالب]؛ opts وans وreveal سؤالُ اختيار؛ logo true مشهدُ الشعار الأخير.',
    'في نصوص المشاهد يُسمح بـ<br> لسطرٍ جديد و<span class="g">…</span> لكلمةٍ بالذهبيّ، ولا وسمَ غيرهما. والإطار fw: m المعالم، i الأثر، l القيادة، x عامّ.',
  ].join('\n')
  const user = [
    `الشهر: ${i.period}. المنصّات: ${i.platforms.join('، ')}. أرقامُ الموادّ تبدأ من ${String(i.firstItem).padStart(2, '0')}.`,
    i.note === '' ? '' : `طلبُ المالك: ${i.note}`,
    '', '## ملخّصُ الشهر السابق', i.brief,
    '', '## إرشاداتُ المالك', i.guidelines === '' ? 'لا ورقةَ إرشادات.' : i.guidelines,
    '', '## نُشر في التسعين يومًا الماضية (لا تكرّره)', ...i.recent.slice(0, 80).map((t) => '- ' + t.replace(/\s+/g, ' ').slice(0, 160)),
  ].filter((l) => l !== '').join('\n')
  return { system, user }
}
