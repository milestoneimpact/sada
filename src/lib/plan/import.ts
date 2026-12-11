/**
 * خطّةُ المالك من ملفّ (D-181) — **تُقرأ، وتُعرض صفًّا صفًّا بمشكلاتها، ولا يُجدوَل
 * شيءٌ قبل اعتمادٍ واحدٍ منه**.
 *
 * سأل المالك: «لو لديّ خطّة، كيف أرفعها لتُنفَّذ تلقائيًّا؟». والخطّةُ الأسبوعيّةُ
 * (D-041) تقترح ولا تجدول، وتمرّ بنموذجٍ مدفوع. وهذه خطّتُه هو: ملفُّ CSV (ويُصدَّر من
 * Google Sheets أو Excel) بأعمدةٍ معروفة، **لا نموذجَ ولا نداءَ مدفوعًا** (D-006).
 *
 * والتنفيذُ يمرّ من حرّاس الجدولة نفسِها (`schedulePost`): معتمَدٌ، وحسابٌ نشطٌ على
 * منصّته، وموعدٌ في المستقبل. ولكلّ صفٍّ مفتاحٌ من محتواه (D-004): استيرادُ الملفّ
 * نفسِه مرّتين لا يصنع منشورًا مكرّرًا.
 */
import { PLATFORM_LABEL } from '../oauth/providers'
import { atomically, type Db, type DbStatement } from '../tokens'
import { freeTwinKeys } from '../alsoPage'
import { isLinkedInPage, isPublishablePage, type LinkedAccount } from '../channels'
import { PAGE_SAY } from '../linkedinPage'
import { isThread, longestTweet, THREAD_MAX, tweetsOf } from '../draft/thread'
import { FALLBACK_ZONE, localParts, validZone } from '../time/zone'
import { localToUtc } from '../time/local'
import { dbNow, schedulePost } from '../schedule/job'
import { attachStatement } from '../library'
import { readRules } from './checkStore'
import { arrangeSlots, HELD_SAY, type SlotIn } from './scheduler'
import { itemNumber, matchMedia, variantOf, type LibraryMedia, type MediaMatch } from '../drive/media'
import { planMediaFor, type PackagePick } from '../package/pick'
import { captionProblem, isVideoPlatform, readyUpload, uploadMediaRow, videoChecks, type UploadRow, type VideoPlatform } from '../media/uploads'

/** أكبرُ ملفٍّ يُقرأ، وأكثرُ صفوفٍ تُستورَد مرّة — خطّةُ شهرٍ كثيفةٍ دونهما. */
export const MAX_PLAN_BYTES = 512 * 1024
export const MAX_PLAN_ROWS = 200

/** المنطقةُ حين لا يذكرها الملفّ ولا المتصفّح — منطقةُ العرض الاحتياطيّة نفسُها (D-201). */
export const DEFAULT_ZONE = FALLBACK_ZONE

export type PlanPlatform = 'linkedin' | 'x' | 'youtube' | 'tiktok' | 'instagram'

/** حدُّ النصّ المكتوب — X بوزنه (D-071). وحدودُ نصّ المقطع في `captionProblem`. */
const TEXT_LIMIT: Readonly<Record<'linkedin' | 'x', number>> = { linkedin: 3000, x: 280 }

/** اسمُ المنصّة من مصدره الواحد (D-340). */
const LABEL: Readonly<Record<string, string>> = PLATFORM_LABEL

/**
 * أسماءُ المنصّات كما قد يكتبها المالك — بالعربيّة أو بالإنجليزيّة، بأيّ حالةٍ أحرف.
 * وما لا يُعرَف يُقال «منصّةٌ لا أعرفها» ولا يُخمَّن.
 */
const PLATFORM_NAMES: Readonly<Record<string, PlanPlatform>> = {
  linkedin: 'linkedin', 'لينكدإن': 'linkedin', 'لينكد إن': 'linkedin', 'لينكدان': 'linkedin',
  x: 'x', twitter: 'x', 'تويتر': 'x', 'إكس': 'x', 'اكس': 'x',
  youtube: 'youtube', 'يوتيوب': 'youtube', shorts: 'youtube',
  tiktok: 'tiktok', 'تيك توك': 'tiktok', 'تيكتوك': 'tiktok',
  instagram: 'instagram', 'إنستغرام': 'instagram', 'انستغرام': 'instagram', 'انستقرام': 'instagram', 'إنستقرام': 'instagram',
}

/**
 * ‏**صفحةُ LinkedIn وجهةٌ في الملفّ** (D-423): `linkedin-page` — والمنصّةُ `linkedin`، والحسابُ صفحةٌ تنشر باسمها.
 * ‏ويُقبل `linkedin:page` و«صفحة لينكدإن» لمن كتبها كذلك.
 */
export const PAGE_NAMES: ReadonlySet<string> = new Set(['linkedin-page', 'linkedin:page', 'linkedin page', 'صفحة لينكدإن', 'صفحة linkedin'])

/** منصّةُ خانةٍ كما كتبها المالك (D-436 · المعاينة): `linkedin-page` لصفحة، والمعرّفُ لما يُعرف، و`null` لما لا يُعرف. */
export function platformOfCell(cell: string): PlanPlatform | 'linkedin-page' | null {
  const k = norm(cell)
  return PAGE_NAMES.has(k) ? 'linkedin-page' : PLATFORM_NAMES[k] ?? null
}

/** أعمدةُ الملفّ — والعنوانُ بالعربيّة أو بالإنجليزيّة. */
type Column = 'date' | 'time' | 'platform' | 'text' | 'video' | 'zone' | 'item' | 'media' | 'format'
const COLUMNS: Readonly<Record<string, Column>> = {
  date: 'date', 'التاريخ': 'date', day: 'date', 'اليوم': 'date',
  time: 'time', 'الوقت': 'time', 'الساعة': 'time',
  platform: 'platform', 'المنصة': 'platform', 'المنصّة': 'platform',
  text: 'text', caption: 'text', 'النص': 'text', 'النصّ': 'text', 'نص المنشور': 'text', 'نصّ المنشور': 'text',
  video: 'video', 'الفيديو': 'video', 'المقطع': 'video',
  timezone: 'zone', zone: 'zone', 'المنطقة': 'zone', 'المنطقة الزمنية': 'zone',
  // ‏ووسائطُ المالك من مكتبته (D-363): رقمُ المادّة، وتلميحُ الملفّ، والشكلُ الذي يقول صورةً أم مقطعًا أم نصًّا فقط
  item: 'item', 'رقم المادة': 'item', 'رقم المادّة': 'item', 'المادة': 'item', 'المادّة': 'item',
  file: 'media', media: 'media', 'الملف': 'media', 'الملفّ': 'media', 'الوسيطة': 'media',
  format: 'format', 'الشكل': 'format', 'الصيغة': 'format', 'نوع المحتوى': 'format', 'القالب': 'format',
}

/**
 * CSV بقاعدة RFC 4180: الفاصلةُ، والاقتباسُ المزدوجُ ومضاعفُه، والسطرُ داخل الاقتباس،
 * و`CRLF`، وعلامةُ BOM التي يضعها Excel في أوّل الملفّ. **ولا مكتبة**: ثلاثون سطرًا
 * يُختبَر كلُّ فرعٍ منها خيرٌ من اعتمادٍ لا نعرف ما يفعل بالعربيّة.
 */
export function parseCsv(input: string): string[][] {
  return parseCsvRecords(input).map((r) => r.cells)
}

/**
 * كـ `parseCsv` ومع كلّ سجلٍّ رقمُه في الملفّ (D-182) — **قبل إسقاط الفارغ**.
 * كان الرقمُ يُعَدّ بعد الإسقاط، فصفٌّ فاصلٌ بين أسبوعين يُزيح كلَّ ما بعده سطرًا،
 * ويصلح المالكُ صفًّا غيرَ الذي أُشير إليه. والرقمُ رقمُ الصفّ في الجدول لا سطرُ النصّ:
 * خليّةٌ بسطرين تبقى صفًّا واحدًا كما يراه في Sheets.
 */
export function parseCsvRecords(input: string): { readonly cells: string[]; readonly line: number }[] {
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++ } else quoted = false
      } else cell += c
      continue
    }
    if (c === '"' && cell === '') quoted = true
    else if (c === ',') { row.push(cell); cell = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      row.push(cell); cell = ''
      rows.push(row); row = []
    } else cell += c
  }
  if (cell !== '' || row.length > 0) { row.push(cell); rows.push(row) }
  // ‏والسطورُ الفارغةُ (ومنها ما يتركه Excel في آخر الملفّ) تُسقَط — بعد أن يُحفظ رقمُ كلٍّ
  return rows
    .map((cells, i) => ({ cells, line: i + 1 }))
    .filter((r) => r.cells.some((x) => x.trim() !== ''))
}

/**
 * الأرقامُ العربيّةُ والفارسيّةُ لاتينيّة، وعلاماتُ الاتّجاه والتشكيلُ تُمحى. Excel العربيُّ
 * و«لوحةُ المفاتيح العربيّة» يكتبان «٢٠٢٦-١٠-٠٩» و«٩:٠٠ م»، وكانا يُردّان «غيرَ مفهومَين».
 */
function latin(s: string): string {
  return s
    .replace(/[\u0660-\u0669]/g, (c) => String(c.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (c) => String(c.charCodeAt(0) - 0x06f0))
    .replace(/[\u200E\u200F\u061C\u202A-\u202E\u2066-\u2069\u064B-\u0652]/g, '')
    .trim()
}

/** ترتيبُ اليوم والشهر في «10/9/2026» — للملفّ كلِّه، لا لكلّ صفٍّ وحده. */
export type DateOrder = 'dmy' | 'mdy'

const SLASHED = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})$/

/**
 * ترتيبُ الملفّ من صفوفه (D-182): **اليومُ أوّلًا كما في الإعداد العربيّ**، إلّا أن يكون
 * في الملفّ تاريخٌ ثانيه فوق 12 ولا تاريخَ أوّلُه فوقها — فذاك ملفٌّ حُفظ بإعدادٍ أمريكيّ
 * («10/13/2026»)، وصفوفُه كلُّها شهرٌ ثمّ يوم. والمعاينةُ تقول التاريخَ بالعربيّة
 * («الجمعة 9 أكتوبر») فيرى المالكُ ما فُهم قبل أن يعتمد.
 */
export function dateOrder(dates: readonly string[]): DateOrder {
  let dayFirst = false
  let monthFirst = false
  for (const raw of dates) {
    const m = SLASHED.exec(latin(raw).split(/[ T]/)[0] ?? '')
    if (m === null) continue
    if (Number(m[1]) > 12) dayFirst = true
    if (Number(m[2]) > 12) monthFirst = true
  }
  return monthFirst && !dayFirst ? 'mdy' : 'dmy'
}

/** «2026-10-09» و«9/10/2026» و«٩-١٠-٢٠٢٦» إلى أجزائها — و`null` لما لا يُفهم. */
function readDate(raw: string, order: DateOrder): { y: number; mo: number; d: number } | null {
  const s = latin(raw)
  const iso = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(s)
  if (iso !== null) return { y: Number(iso[1]), mo: Number(iso[2]), d: Number(iso[3]) }
  const m = SLASHED.exec(s)
  if (m === null) return null
  const [a, b] = [Number(m[1]), Number(m[2])]
  const y = m[3]!.length === 2 ? 2000 + Number(m[3]) : Number(m[3])
  // ‏وإن زاد الثاني على 12 فهو اليومُ أيًّا كان ترتيبُ الملفّ
  const monthFirst = b > 12 || (order === 'mdy' && a <= 12)
  return monthFirst ? { y, mo: a, d: b } : { y, mo: b, d: a }
}

/** «9:30» و«09:30:00» و«9:30 PM» و«9:00 م» و«٩ مساءً» إلى ساعةٍ ودقيقة بنظام 24. */
function readTime(raw: string): { h: number; mi: number } | null {
  const s = latin(raw).toLowerCase().replace(/\s+/g, ' ')
  const m = /^(\d{1,2})(?::(\d{2}))?(?::\d{2})?\s*(am|pm|a\.m\.|p\.m\.|ص|صباحا|صباح|م|مساءا|مساء)?$/.exec(s)
  if (m === null) return null
  const h = Number(m[1])
  const mi = m[2] === undefined ? 0 : Number(m[2])
  if (mi > 59) return null
  const meridiem = m[3]
  // ‏ساعةٌ وحدها بلا «ص» ولا «م» لا تُفهم: «9» صباحٌ أم مساء؟
  if (meridiem === undefined) return m[2] === undefined || h > 23 ? null : { h, mi }
  if (h > 12) return null
  const pm = meridiem.startsWith('p') || meridiem.startsWith('م')
  return { h: (h % 12) + (pm ? 12 : 0), mi }
}

/**
 * موعدُ الصفّ كما فهمه صدى: `local` بلا منطقة (`YYYY-MM-DD HH:MM`، ومنه المفتاح)،
 * و`at` اللحظةُ بمنطقته. **وخليّةُ التاريخ قد تحمل وقتًا** («10/9/2026 9:30» من عمود
 * تاريخٍ ووقت في Excel): يُؤخذ إن خلت خليّةُ الوقت، وإلّا فخليّةُ الوقت أولى.
 */
export function readWhen(
  date: string, time: string, zone: string | null, order: DateOrder = 'dmy',
): { readonly local: string; readonly at: Date } | null {
  const [datePart = '', ...rest] = latin(date).split(/[ T]+/)
  const d = readDate(datePart, order)
  const t = readTime(time.trim() === '' ? rest.join(' ') : time)
  if (d === null || t === null) return null
  const at = localToUtc(d.y, d.mo, d.d, t.h, t.mi, zone)
  if (at === null) return null
  const two = (n: number): string => String(n).padStart(2, '0')
  return { local: `${d.y}-${two(d.mo)}-${two(d.d)} ${two(t.h)}:${two(t.mi)}`, at }
}

export interface PlanRow {
  /** رقمُ السطر في الملفّ (العنوانُ ‏1) — ليجده المالكُ في جدوله. */
  readonly line: number
  readonly platform: PlanPlatform | null
  /** ‏السطرُ لصفحة LinkedIn (`linkedin-page`، D-423). */
  readonly page?: boolean
  readonly platformRaw: string
  readonly date: string
  readonly time: string
  readonly zone: string
  /** المنطقةُ كما في عمود الملفّ — فارغةٌ إن لم يذكرها؛ ومنها المفتاحُ لا من كعكة المتصفّح. */
  readonly zoneCell: string
  readonly text: string
  readonly video: string
  /** الموعدُ بصيغة الجدولة (`YYYY-MM-DDTHH:MM` بـ UTC) — و`null` إن لم يُفهم أو مضى. */
  readonly whenUtc: string | null
  /**
   * الموعدُ كما فُهم ولو مضى (`YYYY-MM-DDTHH:MM` بـ UTC) — تعرضه المعاينةُ بالعربيّة
   * («الجمعة 9 أكتوبر 09:30»)، فيرى المالكُ أنّ «10/9» قُرئت أكتوبر لا سبتمبر قبل أن يعتمد.
   */
  readonly understoodUtc: string | null
  /** الموعدُ المحلّيُّ بصيغةٍ واحدة (`YYYY-MM-DD HH:MM`) أيًّا كانت كتابتُه — ومنه المفتاح. */
  readonly local: string | null
  readonly accountId: string | null
  readonly accountName: string | null
  readonly uploadId: string | null
  /** رقمُ المادّة كما في الملفّ (D-363) — فارغٌ إن خلا منه. */
  readonly item: string
  /** تلميحُ الوسيطة («04-media/01-…/ (داكن أو فاتح بالتناوب)»). */
  readonly mediaHint: string
  /** الشكلُ («فيديو مربع 1080 + نص»، «اقتباس (نص فقط)»). */
  readonly format: string
  /** وسيطتُه من مكتبة Drive — و`null` للصفّ الذي لا رقمَ مادّةٍ له. */
  readonly media: MediaMatch | null
  /** وسيطتُه من حزمة المحتوى (`g:<sha>`، D-366) — تغلب وسيطةَ Drive، وغيابُها لا يغيّر شيئًا. */
  readonly packageRef?: string | null
  /** ما يمنع هذا الصفّ — والصفُّ بلا مشكلةٍ وحدَه يُعتمَد. */
  readonly problems: readonly string[]
}

export interface PlanRead {
  readonly rows: readonly PlanRow[]
  /** ما يمنع الملفَّ كلَّه: عنوانٌ ناقص، أو ملفٌّ فارغ، أو صفوفٌ فوق الحدّ. */
  readonly fileProblems: readonly string[]
}

export interface PlanFacts {
  readonly accounts: readonly LinkedAccount[]
  readonly uploads: readonly UploadRow[]
  readonly now: Date
  /** منطقةُ المتصفّح من كعكته، أو الافتراض. */
  readonly zone: string
  /** المنصّاتُ التي ينشر لها صدى فعلًا (مرتبة `publish`). */
  readonly publishable: ReadonlySet<string>
  /**
   * ما هو مجدولٌ الآن (`scheduled_at` بصيغة القاعدة) — ليُقال «النصُّ نفسُه مجدولٌ في
   * موعدٍ آخر» قبل أن يُنشر مرّتين. واختياريٌّ: الاختبارُ بلا قاعدةٍ لا يحتاجه.
   */
  readonly scheduled?: readonly { readonly platform: string; readonly text: string; readonly at: string }[]
  /** وسائطُ المالك من Drive (D-363) — اختياريّة: بلاها لا يُطابَق شيء. */
  readonly library?: readonly LibraryMedia[]
  /** المعتمدُ من حزمة المحتوى (D-366) — اختياريّ: بلاه تبقى مطابقةُ Drive وحدها. */
  readonly package?: readonly PackagePick[]
}

/** مفتاحُ مقارنةٍ للاسم: بلا فراغٍ زائدٍ ولا حالةِ أحرف. */
const norm = (s: string): string => s.trim().replace(/\s+/g, ' ').toLowerCase()

/** «2026-10-12 06:30:00» بـ UTC إلى «2026-10-12 09:30» بمنطقة المالك. */
/** ساعةُ المالك من موعدٍ بتوقيت UTC (`YYYY-MM-DDTHH:MM`)، كما يحسبها `dueLocalOf`: ساعاتُ الهدوء واليومُ تُقاس بها. */
function ownerLocal(whenUtc: string, zone: string): string {
  const l = localParts(new Date(whenUtc + ':00Z'), zone === '' ? null : zone)
  const two = (n: number): string => String(n).padStart(2, '0')
  return `${String(l.year)}-${two(l.month)}-${two(l.day)} ${two(l.hour)}:${two(l.minute)}`
}

function localStamp(dbAt: string, zone: string): string {
  const p = localParts(new Date(`${dbAt.replace(' ', 'T')}Z`), zone)
  const two = (n: number): string => String(n).padStart(2, '0')
  return `${p.year}-${two(p.month)}-${two(p.day)} ${two(p.hour)}:${two(p.minute)}`
}

/**
 * يقرأ الملفَّ صفًّا صفًّا — **نقيًّا بلا قاعدة**: الحقائقُ (الحساباتُ والمقاطعُ والآن)
 * تُمرَّر، فيُختبَر كلُّ فرع. والصفُّ يحمل مشكلاته كلَّها لا أوّلَها: من يصلح ملفَّه
 * مرّةً خيرٌ له من أن يصلحه ثلاثًا.
 */
export function readPlan(csv: string, facts: PlanFacts): PlanRead {
  const table = parseCsvRecords(csv)
  if (table.length === 0) return { rows: [], fileProblems: ['الملفّ فارغ'] }
  const header = table[0]!.cells.map((h) => COLUMNS[norm(h)] ?? COLUMNS[h.trim()] ?? null)
  const missing = (['date', 'time', 'platform', 'text'] as const).filter((c) => !header.includes(c))
  if (missing.length > 0) {
    const names = { date: 'date / التاريخ', time: 'time / الوقت', platform: 'platform / المنصة', text: 'text / النص' }
    return { rows: [], fileProblems: [`أعمدة ناقصة في السطر الأوّل: ${missing.map((m) => names[m]).join('، ')}`] }
  }
  const body = table.slice(1)
  if (body.length === 0) return { rows: [], fileProblems: ['لا صفوف تحت العنوان'] }
  if (body.length > MAX_PLAN_ROWS) {
    return { rows: [], fileProblems: [`${body.length} صفًّا — والحدّ ${MAX_PLAN_ROWS} في الملفّ الواحد. قسّمه ملفّين`] }
  }

  const cell = (r: string[], k: Column): string => {
    const i = header.indexOf(k)
    return i < 0 ? '' : (r[i] ?? '').trim()
  }
  const seen = new Map<string, number>()
  const order = dateOrder(body.map(({ cells }) => cell(cells, 'date')))
  const rows = body.map(({ cells: r, line }): PlanRow => {
    const problems: string[] = []
    const platformRaw = cell(r, 'platform')
    const page = PAGE_NAMES.has(norm(platformRaw))
    const platform = page ? 'linkedin' : PLATFORM_NAMES[norm(platformRaw)] ?? null
    const date = cell(r, 'date')
    const time = cell(r, 'time')
    const text = cell(r, 'text')
    const video = cell(r, 'video')
    const zoneRaw = cell(r, 'zone')
    const zone = zoneRaw === '' ? facts.zone : (validZone(zoneRaw) ?? '')

    if (platform === null) problems.push(platformRaw === '' ? 'المنصّة فارغة' : `منصّة لا أعرفها: «${platformRaw}»`)
    else if (!facts.publishable.has(platform)) problems.push(`${LABEL[platform]} لا ينشر لها صدى بعد`)
    if (zone === '') problems.push(`منطقة زمنيّة لا أعرفها: «${zoneRaw}» — مثل Asia/Riyadh`)

    let whenUtc: string | null = null
    const when = zone === '' ? null : readWhen(date, time, zone, order)
    const at = when?.at ?? null
    if (at === null) problems.push(`لم أفهم الموعد «${`${date} ${time}`.trim()}» — اكتبه مثل 2026-10-09 و9:30`)
    else if (at.getTime() <= facts.now.getTime() + 15 * 60_000) problems.push('الموعد مضى أو أقرب من ربع ساعة')
    else whenUtc = at.toISOString().slice(0, 16)

    // ‏ملفٌّ حُفظ بترميز Windows-1256 يُقرأ محارفَ بديلة — والمسارُ يردّه، وهذا حارسٌ ثانٍ
    if ([text, video, platformRaw].some((x) => x.includes('\uFFFD'))) {
      problems.push('محارف تالفة — احفظ الملفّ بصيغة «CSV UTF-8» ثمّ ارفعه')
    }
    if (text === '') problems.push('النصّ فارغ')
    else if (platform !== null && isVideoPlatform(platform)) {
      // ‏وصفُ YouTube يُردّ بعد رفع المقطع فتضيع حصّةُ يومه (D-182): يُقال الآن لا بعد ساعات
      const why = captionProblem(platform, text)
      if (why !== null) problems.push(why)
    } else if (platform !== null) {
      // ‏ونصُّ X بسطر `---` سلسلة (D-324): الحدُّ على أطول تغريدة لا على النصّ كلِّه، كما يحكم الاعتمادُ والناشر
      const length = platform === 'x' ? longestTweet('x', text) : text.length
      if (length > TEXT_LIMIT[platform]) problems.push(`النصّ ${length} محرفًا و${LABEL[platform]} تقبل ${TEXT_LIMIT[platform]}`)
      // ‏**وسقفُ السلسلة كما في «احفظ» و«اعتمد»** (`threadProblem`): الملفُّ يُعتمَد ويُجدوَل بلا «اعتمد»، وكلُّ تغريدةٍ نداءٌ مدفوع
      const tweets = platform === 'x' ? tweetsOf('x', text).length : 1
      if (tweets > THREAD_MAX) problems.push(`السلسلة ${tweets} تغريدةً والحدّ ${THREAD_MAX}`)
    }

    // ‏المقطعُ يُطابَق باسمه في «فيديوهاتك» — الأحدثُ إن تكرّر الاسم
    let uploadId: string | null = null
    if (video !== '') {
      const found = facts.uploads.find((u) => u.status === 'ready' && norm(u.name) === norm(video))
      if (found === undefined) problems.push(`لا مقطع مرفوعًا باسم «${video}» — ارفعه في «فيديوهاتك» أوّلًا`)
      else if (platform === 'linkedin' || platform === 'x') problems.push(`${LABEL[platform]} لا تنشر المقطع من صدى بعد — اتركه فارغًا`)
      else if (platform !== null) {
        const check = videoChecks(found).find((c) => c.platform === (platform as VideoPlatform))
        if (check?.level === 'block') problems.push(`المقطع: ${check.note}`)
        else uploadId = found.id
      }
    } else if (platform === 'youtube' || platform === 'tiktok' || platform === 'instagram') {
      problems.push(`${LABEL[platform]} تحتاج مقطعًا — اكتب اسمَه كما في «فيديوهاتك»`)
    }

    // ‏الحسابُ: أوّلُ حسابٍ نشطٍ على المنصّة — وبلا حسابٍ لا موعد. وصفحةُ الشركة على
    // LinkedIn لا تُختار (D-087): النشرُ باسمها لم يُبنَ، فمنشورُها يُردّ ساعةَ النشر
    // ‏وسطرُ `linkedin-page` لصفحةٍ تنشر باسمها وحدها (D-423) — لا يسقط إلى الحساب الشخصيّ
    const account = platform === null ? undefined
      : page
        ? facts.accounts.find((a) => a.status === 'active' && isPublishablePage(a))
        : facts.accounts.find((a) => a.platform === platform && a.status === 'active' && !isLinkedInPage(a))
    if (page && account === undefined) {
      problems.push(`لا صفحة LinkedIn مربوطة تنشر باسمها — ${PAGE_SAY.pending}`)
    } else if (platform !== null && account === undefined) {
      problems.push(facts.accounts.some((a) => a.platform === platform && a.status === 'active' && isLinkedInPage(a))
        ? 'المتّصل على LinkedIn صفحة شركة — والنشر باسمها لم يُبن بعد؛ اربط حسابَك الشخصيّ'
        : `لا حساب متّصلًا على ${LABEL[platform]} — اربطه أوّلًا`)
    }

    // ‏النصُّ نفسُه مجدولٌ على المنصّة نفسِها في موعدٍ آخر: الملفُّ نفسُه من منطقةٍ أخرى،
    // أو صفٌّ نُقل موعدُه — وكلاهما نشرٌ مكرّر. والموعدُ نفسُه ليس مشكلة: هو المنشورُ نفسُه
    if (platform !== null && whenUtc !== null && text !== '') {
      const at = `${whenUtc.replace('T', ' ')}:00`
      const twin = (facts.scheduled ?? []).find((s) => s.platform === platform && s.at !== at && norm(s.text) === norm(text))
      if (twin !== undefined) {
        problems.push(`النصّ نفسُه مجدول على ${LABEL[platform]} في ${localStamp(twin.at, zone === '' ? facts.zone : zone)} — اسحبه أوّلًا أو غيّر النصّ`)
      }
    }

    const dupKey = [page ? 'linkedin-page' : platform, whenUtc, norm(text), norm(video)].join('|')
    const first = seen.get(dupKey)
    if (first !== undefined) problems.push(`مكرّر للسطر ${first}`)
    else seen.set(dupKey, line)

    return {
      ...(page ? { page: true } : {}),
      line, platform, platformRaw, date, time, zone, zoneCell: zoneRaw, text, video, whenUtc,
      understoodUtc: at === null ? null : at.toISOString().slice(0, 16), local: when?.local ?? null,
      accountId: account?.id ?? null, accountName: account?.displayName ?? null, uploadId,
      item: cell(r, 'item'), mediaHint: cell(r, 'media'), format: cell(r, 'format'), media: null, problems,
    }
  })
  // ‏والمطابقةُ بعد الصفوف كلِّها: التناوبُ بين الداكن والفاتح يعدّ صفوفَ المادّة الواحدة بترتيبها
  const matches = matchMedia(rows.map((r) => (r.item === '' ? null : { item: r.item, hint: r.mediaHint, format: r.format })), facts.library ?? [])
  const picks = facts.package ?? []
  const withPkg = (r: PlanRow): PlanRow => {
    const item = itemNumber(r.item)
    if (picks.length === 0 || r.platform === null) return r
    // ‏والسببُ إن سقط المقطعُ إلى الغلاف أو إلى لا شيء يُرى في مراجعة الخطّة، كما في «ما تغيّر في حزمتك» (diff.ts)
    // ‏ومسارُ الملفّ في «الملف» أوّلًا (D-394)، ورقمُ المادّة احتياطًا
    const { ref, note } = planMediaFor(picks, item, r.platform, r.mediaHint, variantOf(r.mediaHint))
    const withNote = note === null ? r : { ...r, problems: [...r.problems, `الوسيطة: ${note}`] }
    return ref === null ? withNote : { ...withNote, packageRef: ref }
  }
  return { rows: rows.map((r, i) => withPkg(matches[i] === null ? r : { ...r, media: matches[i]! })), fileProblems: [] }
}

/**
 * مفتاحُ الصفّ (D-004): من منصّته وموعده **كما كُتب في الملفّ** ونصّه ومقطعه — فالصفُّ
 * نفسُه مرّتين منشورٌ واحد. كان الموعدُ بعد تحويله إلى UTC، والتحويلُ بمنطقة المتصفّح
 * حين يخلو الملفُّ من عمودها؛ فالملفُّ نفسُه من هاتفٍ بمنطقةٍ أخرى صنع مفاتيحَ جديدة
 * ونُشر كلُّ صفٍّ مرّتين (D-182). والمنطقةُ تدخل المفتاحَ إن كتبها الملفّ وحده.
 */
export async function rowKey(row: PlanRow): Promise<string> {
  // ‏«2026-10-2» و«9:30» و«2/10/2026» و«9:30 ص» موعدٌ واحد: المفتاحُ من الموعد كما فُهم بلا منطقة.
  // ‏فملفٌّ أعاد Excel حفظَ تواريخه بصيغةٍ أخرى لا يصنع منشوراتٍ مكرّرة. وصيغتُه «2026-10-02|09:30»
  // ‏هي صيغةُ المفتاح قبلها، فما اعتُمد من قبل يبقى مفتاحُه
  const pad = (s: string): string => s.trim().replace(/(^|[-:])(\d)(?=$|[-:])/g, '$10$2')
  const [day, clock] = row.local === null ? [pad(row.date), pad(row.time)] : row.local.split(' ')
  // ‏وصفحةُ LinkedIn مفتاحُها غيرُ مفتاح الحساب الشخصيّ (D-423): النصُّ نفسُه في الموعد نفسِه منشوران
  const raw = [row.page === true ? 'linkedin-page' : row.platform, day, clock, row.zoneCell.trim(), norm(row.text), norm(row.video)].join('|')
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw))
  return `plan:${[...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 32)}`
}

/**
 * مرجعُ وسيطة Drive في المكتبة (`d:<معرّف Drive>`، D-363) — **الصورةُ لمنشورٍ نصّيّ على LinkedIn أو X وحدها**: المقطعُ ينشر من
 * «فيديوهاتك» بعمود المقطع، وما لم يُنزَّل إلى R2 بعد لا يُربط.
 */
export function driveAssetRef(row: PlanRow): string | null {
  // ‏ووسيطةُ الحزمة أوّلًا (D-366): الغلافُ أو المقطعُ المعتمد بالصوت، مطابقًا برقم المادّة ولونها
  if (row.packageRef !== undefined && row.packageRef !== null) return row.packageRef
  const m = row.media
  if (m === null || m.kind !== 'matched' || m.media.r2Key === null || m.media.kind !== 'image') return null
  if (row.platform !== 'linkedin' && row.platform !== 'x') return null
  return 'd:' + m.media.id
}

/** صفُّ `media` لوسيطة Drive بـ`attachStatement` نفسِه — مفتاحُه من المرجع والمنشور (D-004) و`OR IGNORE`: إعادةُ الملفّ لا تكرّره. */
export function driveMediaRow(db: Db, org: string, postId: string, row: PlanRow): DbStatement | null {
  const ref = driveAssetRef(row)
  return ref === null ? null : attachStatement(db, org, postId, ref)
}

export interface ApplyOutcome {
  readonly line: number
  readonly result: 'scheduled' | 'exists' | 'failed'
  /** سببُ الفشل، أو حالُ المنشور الموجود («مجدولٌ» أو «نُشر» أو «فشل»). */
  readonly reason?: string
  /** معرّفُ المنشور المجدول — لـ«تراجَع» في الإشعار (D-434). */
  readonly id?: string
}

/** حالُ منشورٍ موجودٍ بالمفتاح نفسِه — يقولها المنادي كما هي لا «كان مجدولًا» لكلّ حال. */
const EXISTING: Readonly<Record<string, string>> = {
  queued: 'مجدول من قبل',
  published: 'نُشر من قبل',
  failed: 'فشل نشرُه من قبل — أعده من بطاقته',
}

/**
 * يعتمد الصفوفَ السليمةَ ويجدولها — **والاعتمادُ اعتمادُ المالك**: ضغطَ «اعتمد وجدوِل»
 * على جدولٍ رآه صفًّا صفًّا. وكلُّ صفٍّ يمرّ من `schedulePost` بحرّاسه، فحسابٌ سقط
 * بين القراءة والاعتماد يُردّ صفُّه ولا يُجدوَل.
 *
 * و`shown` أرقامُ السطور التي عرضتها المعاينةُ جاهزةً (D-182): **ما لم يُعرَض جاهزًا لا
 * يُجدوَل**، وما عُرض جاهزًا ثمّ صارت له مشكلةٌ يُردّ بها ولا يُسقَط صامتًا.
 *
 * والمنشورُ ووسيطُه يُكتبان معًا أو لا يُكتبان (`atomically`). ومفتاحٌ موجودٌ لا يعني
 * «مجدولٌ» دائمًا: المرفوضُ يُحرَّر مفتاحُه ويُكتب من جديد، والمعتمَدُ بلا موعدٍ (جدولةٌ
 * سقطت في المرّة الأولى) يُكمَّل وسيطُه ويُجدوَل — فإعادةُ الملفّ تُصلح ولا تكذب.
 */
export async function applyPlan(
  db: Db,
  /** منظّمةُ الجلسة — المفاتيحُ والمقاطعُ والمنشوراتُ فيها وحدَها (D-277). */
  org: string,
  rows: readonly PlanRow[],
  by: string,
  now: Date,
  shown?: ReadonlySet<number>,
): Promise<ApplyOutcome[]> {
  const out: ApplyOutcome[] = []
  // ‏ما يُجدوَل يُجمع ثمّ يمرّ من المُجدوِل الواحد (D-383): التباعدُ على الحساب الواحد، وموعدُ الملفّ يُحترم بدقيقته
  const pending: { readonly at: number; readonly line: number; readonly slot: SlotIn }[] = []
  for (const row of rows) {
    if (shown !== undefined && !shown.has(row.line)) continue
    if (row.problems.length > 0 || row.platform === null || row.whenUtc === null || row.accountId === null) {
      if (shown !== undefined) out.push({ line: row.line, result: 'failed', reason: row.problems.join('؛ ') })
      continue
    }
    const key = await rowKey(row)
    const existing = await db
      .prepare('SELECT id, status FROM posts WHERE idempotency_key = ? AND org_id = ?')
      .bind(key, org)
      .first<{ id: string; status: string }>()
    const upload = row.uploadId === null ? null : await readyUpload(db, org, row.uploadId)
    if (row.uploadId !== null && upload === null) {
      out.push({ line: row.line, result: 'failed', reason: 'المقطع لم يعد جاهزًا' })
      continue
    }

    let postId: string
    if (existing !== null && (existing.status === 'approved' || existing.status === 'edited')) {
      // ‏كُتب ولم يُجدوَل: يُكمَّل وسيطُه إن نقص، ثمّ يُجدوَل
      postId = existing.id
      if (row.uploadId !== null && upload !== null) {
        const has = await db.prepare('SELECT 1 AS x FROM media WHERE post_id = ? AND upload_id = ? AND org_id = ?').bind(postId, row.uploadId, org).first()
        if (has === null) await uploadMediaRow(db, postId, row.uploadId, upload).run()
      }
    } else if (existing !== null && existing.status !== 'rejected') {
      out.push({ line: row.line, result: 'exists', reason: EXISTING[existing.status] ?? existing.status })
      continue
    } else {
      const statements: DbStatement[] = []
      if (existing !== null) {
        // ‏رفضه المالكُ ثمّ اعتمد الملفَّ من جديد: المرفوضُ يبقى سجلًّا، ومفتاحُه يُحرَّر (كـ D-088)
        // ‏ومفتاحُ توأمه على الصفحة يُحرَّر معه وقبله (مراجعة D-514)
        statements.push(freeTwinKeys(db, org, existing.id))
        statements.push(db
          .prepare(`UPDATE posts SET idempotency_key = idempotency_key || ':rejected:' || id WHERE id = ? AND org_id = ?`)
          .bind(existing.id, org))
      }
      postId = crypto.randomUUID()
      statements.push(db
        .prepare(
          `INSERT INTO posts (id, platform, type, text, status, idempotency_key, model, approved_by, approved_at, rationale,
                              org_id, brand_id)
           VALUES (?, ?, ?, ?, 'approved', ?, 'owner', ?, ?, 'من خطّة مستورَدة',
                   -- ‏منظّمة الحساب الذي يُنشر منه وعلامتُه
                   coalesce((SELECT org_id FROM accounts WHERE id = ?), 'org_owner'),
                   coalesce((SELECT brand_id FROM accounts WHERE id = ?), 'brand_owner'))`,
        )
        // ‏ونصُّ X بسطر `---` سلسلةٌ بنوعها (D-324) كما يكتبه الاعتماد
        .bind(postId, row.platform, isThread(row.platform ?? '', row.text) ? 'thread' : 'text', row.text, key, by, dbNow(now), row.accountId, row.accountId))
      if (row.uploadId !== null && upload !== null) statements.push(uploadMediaRow(db, postId, row.uploadId, upload))
      await atomically(db, statements)
      // ‏وتوأمُ الصفحة (D-513) يولد معه، ويُجدوَل بجدولته
      const { ensureTwin } = await import('../alsoPage')
      await ensureTwin(db, org, postId).catch(() => null)
    }
    // ‏وسيطتُه من مكتبة Drive (D-363) تُربط كما يُختار من المكتبة — ولا تُولَّد له صورة
    const drive = driveMediaRow(db, org, postId, row)
    if (drive !== null) {
      await drive.run()
      // ‏ووسيطُ Drive يصل توأمَ الصفحة (مراجعة D-514): وُلد التوأمُ قبله
      const { syncTwins } = await import('../alsoPage')
      await syncTwins(db, org, postId).catch(() => 0)
    }
    pending.push({ at: out.length, line: row.line, slot: { id: postId, account: row.accountId, at: row.whenUtc, local: row.local ?? ownerLocal(row.whenUtc, row.zone), exact: true } })
    out.push({ line: row.line, result: 'failed', reason: '' })
  }
  if (pending.length === 0) return out
  const arranged = arrangeSlots(pending.map((p) => p.slot), await readRules(db, org), now)
  const held = new Map(arranged.held.map((h) => [h.id, h.reason]))
  const placed = new Map(arranged.placed.map((s) => [s.id, s]))
  for (const p of pending) {
    const slot = placed.get(p.slot.id)
    if (slot === undefined) {
      out[p.at] = { line: p.line, result: 'failed', reason: `اعتُمد ولم يُجدوَل: ${HELD_SAY[held.get(p.slot.id) ?? 'past']}` }
      continue
    }
    const scheduled = await schedulePost(db, slot.id, slot.account, slot.at, now)
    out[p.at] = scheduled.ok
      ? { line: p.line, result: 'scheduled', id: slot.id }
      : { line: p.line, result: 'failed', reason: `اعتُمد ولم يُجدوَل: ${scheduled.reason}` }
  }
  return out
}

/**
 * نموذجُ الملفّ — العنوانُ وصفّان يُريان الصيغة، ويُفتح في Excel وGoogle Sheets.
 * **والعناوينُ بالعربيّة**: المالكُ يقرؤها في جدوله، والقراءةُ تقبلها بالعربيّة والإنجليزيّة.
 */
export const PLAN_TEMPLATE = '﻿' + [
  'التاريخ,الوقت,المنصة,النص,المقطع',
  '2026-10-12,09:30,LinkedIn,"المعلم ليس نقطةً على الخطّ الزمنيّ — هو نقطة قرار.",',
  '2026-10-13,18:00,YouTube,"ثلاث طبقات للحوكمة في دقيقة",قيادة المعالم.mp4',
].join('\r\n') + '\r\n'
