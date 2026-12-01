/**
 * **قوالبُ المواسم** (D-465): رمضانُ وعيدُ الفطر وعيدُ الأضحى واليومُ الوطنيّ (23 سبتمبر) ويومُ التأسيس (22 فبراير).
 *
 * لكلّ موسمٍ موعدُه القادم من اليوم وهيكلُ نصٍّ عربيّ يكمله المالك. والمواعيدُ الهجريّة تُحسب بتقويم أمّ القرى
 * (`islamic-umalqura` من Intl) — **تقريبيّةٌ ويثبتها الهلال**، فالتاريخُ حقلٌ يعدّله المالك قبل أن يُسكَّن.
 *
 * **لا مسارَ موازٍ**: ما يختاره يصير جدولًا بأعمدة القالب ويمرّ بـ«هذا ما فهمته» ثمّ «ابنِ» (`seatPlan`) مسوّداتٍ في خطّة
 * شهرها — بلا نداءٍ مدفوع ولا جدولةٍ ولا نشر.
 */

export type OccasionId = 'ramadan' | 'eid-fitr' | 'eid-adha' | 'national-day' | 'founding-day'
export type OccasionPlatform = 'linkedin' | 'x'

export interface Occasion {
  readonly id: OccasionId
  readonly name: string
  /** هجريٌّ بشهره ويومه، أو ميلاديٌّ ثابت. */
  readonly when: { readonly hijri: readonly [number, number] } | { readonly fixed: readonly [number, number] }
  readonly text: Readonly<Record<OccasionPlatform, string>>
}

/** الهياكل: ما بين «[ ]» يكمله المالك، ولا رقمَ مخترع. ونصُّ X تحت 280 محرفًا. */
export const OCCASIONS: readonly Occasion[] = [
  {
    id: 'ramadan', name: 'رمضان', when: { hijri: [9, 1] },
    text: {
      linkedin: 'رمضانُ كريم.\n\nمع أوّل أيّام الشهر، نشكر [فريقنا وعملاءنا] على [ما تحقّق معًا]. وفي رمضان نعمل بـ[ساعات العمل أو ما يتغيّر].\n\n[سطرٌ عن قيمةٍ يعنيها الشهرُ لكم].\n\nكلّ عامٍ وأنتم بخير.',
      x: 'رمضانُ كريم\n[سطرٌ واحدٌ عن قيمةٍ يعنيها الشهرُ لكم]\nكلّ عامٍ وأنتم بخير.',
    },
  },
  {
    id: 'eid-fitr', name: 'عيد الفطر', when: { hijri: [10, 1] },
    text: {
      linkedin: 'عيدُكم مبارك.\n\nتقبّل اللهُ صيامكم وقيامكم. نهنّئ [فريقنا وعملاءنا وشركاءنا] بعيد الفطر، و[موعد العودة أو ما يتغيّر في الإجازة].\n\nكلّ عامٍ وأنتم بخير.',
      x: 'عيدُكم مبارك، وتقبّل اللهُ منّا ومنكم.\n[سطرٌ قصيرٌ باسم الجهة]',
    },
  },
  {
    id: 'eid-adha', name: 'عيد الأضحى', when: { hijri: [12, 10] },
    text: {
      linkedin: 'عيدُ أضحى مبارك.\n\nنهنّئ [فريقنا وعملاءنا] وحجّاجَ بيت الله بعيد الأضحى، ونسأل اللهَ القبول. [موعد العودة أو ما يتغيّر في الإجازة].\n\nكلّ عامٍ وأنتم بخير.',
      x: 'عيدُ أضحى مبارك، وتقبّل اللهُ من الحجّاج.\n[سطرٌ قصيرٌ باسم الجهة]',
    },
  },
  {
    id: 'national-day', name: 'اليوم الوطني السعودي', when: { fixed: [9, 23] },
    text: {
      linkedin: 'اليومُ الوطنيّ السعوديّ.\n\nنحتفي مع الوطن بذكرى توحيده، ونفخر بأن نكون جزءًا من [مجال عملكم] فيه. [سطرٌ عن إسهامكم أو ما يعنيه اليومُ لفريقكم].\n\nدام عزُّك يا وطن.',
      x: 'اليومُ الوطنيّ السعوديّ\n[سطرٌ واحدٌ عمّا يعنيه اليومُ لكم]\nدام عزُّك يا وطن.',
    },
  },
  {
    id: 'founding-day', name: 'يوم التأسيس', when: { fixed: [2, 22] },
    text: {
      linkedin: 'يومُ التأسيس.\n\nنستحضر جذورَ الدولة منذ ١٧٢٧م، ونعتزّ بـ[قيمةٍ من تاريخها تعنيكم]. [سطرٌ عن فريقكم أو عملكم اليوم].\n\nيومُ بدينا.',
      x: 'يومُ التأسيس — يومُ بدينا.\n[سطرٌ واحدٌ عمّا يعنيه لكم]',
    },
  },
]

const HIJRI = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { day: 'numeric', month: 'numeric', year: 'numeric', timeZone: 'UTC' })

/** شهرُ اليوم الهجريّ ويومُه بأمّ القرى. */
export function hijriOf(day: string): { readonly month: number; readonly day: number } {
  const parts = HIJRI.formatToParts(new Date(day + 'T12:00:00Z'))
  const n = (t: string): number => Number(parts.find((p) => p.type === t)?.value ?? 0)
  return { month: n('month'), day: n('day') }
}

const iso = (d: Date): string => d.toISOString().slice(0, 10)

/** أوّلُ موعدٍ للموسم من اليوم (اليومُ نفسُه داخل)، بتاريخٍ «YYYY-MM-DD». */
export function nextDate(o: Occasion, today: string): string {
  const start = new Date(today + 'T12:00:00Z')
  if ('fixed' in o.when) {
    const [m, d] = o.when.fixed
    const y = start.getUTCFullYear()
    const pad = (x: number): string => String(x).padStart(2, '0')
    const thisYear = `${y}-${pad(m)}-${pad(d)}`
    return thisYear >= today ? thisYear : `${y + 1}-${pad(m)}-${pad(d)}`
  }
  const [hm, hd] = o.when.hijri
  for (let i = 0; i < 400; i++) {
    const day = iso(new Date(start.getTime() + i * 86_400_000))
    const h = hijriOf(day)
    if (h.month === hm && h.day === hd) return day
  }
  throw new Error('لا موعد للموسم ' + o.id)
}

export function isHijri(o: Occasion): boolean { return 'hijri' in o.when }

/** الساعةُ المقترحة بتوقيت المالك — ساعاتُ القالب (`SUGGESTED`). */
export const OCCASION_TIME: Readonly<Record<OccasionPlatform, string>> = { linkedin: '09:00', x: '20:00' }

export interface OccasionChoice { readonly id: OccasionId; readonly date: string; readonly platform: OccasionPlatform; readonly text: string }

/** حقلُ CSV مقتبسٌ دائمًا، فالفاصلةُ والسطرُ داخل النصّ لا يكسران الصفّ. */
const csvField = (v: string): string => '"' + v.replace(/"/g, '""') + '"'

/** ما اختاره المالك جدولًا بأعمدة القالب، يقرؤه `readPlan` كأيّ ملف. */
export function occasionsCsv(choices: readonly OccasionChoice[]): string {
  return ['التاريخ,الوقت,المنصة,النص', ...choices.map((c) =>
    [c.date, OCCASION_TIME[c.platform], c.platform === 'x' ? 'X' : 'LinkedIn', csvField(c.text)].join(','))].join('\r\n') + '\r\n'
}

/**
 * يقرأ نموذجَ موسمٍ واحد: تاريخٌ صحيحٌ لا يسبق اليوم ونصٌّ غيرُ فارغ — وما سواه يُقال ولا يُخمَّن. **موسمٌ في كلّ نموذج**
 * لأنّ الملفّ الواحد يحلّ في خطّة شهرٍ واحد (D-404)، والمواسمُ في أشهرٍ شتّى.
 */
export function readChoice(form: { get(k: string): unknown }, today: string): { readonly choice: OccasionChoice } | { readonly problem: string } {
  const o = OCCASIONS.find((x) => x.id === String(form.get('id') ?? ''))
  if (o === undefined) return { problem: 'لم تختر موسمًا' }
  const date = String(form.get('date') ?? '').trim()
  const platform: OccasionPlatform = String(form.get('platform') ?? '') === 'x' ? 'x' : 'linkedin'
  const text = String(form.get('text') ?? '').trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date + 'T00:00:00Z'))) return { problem: o.name + ': التاريخ غير مفهوم' }
  if (date < today) return { problem: o.name + ': التاريخ مضى' }
  if (text === '') return { problem: o.name + ': النصّ فارغ' }
  return { choice: { id: o.id, date, platform, text } }
}

/** ‏مواسمُ الشهر بأيّامها (D-486): من `OCCASIONS` و`nextDate` نفسِهما، فلا مصدرَ جديد. والتاريخُ الهجريُّ تقريبيٌّ كما في قوالب المواسم. */
export function occasionsIn(period: string): Record<string, string[]> {
  const out: Record<string, string[]> = {}
  for (const o of OCCASIONS) {
    const day = nextDate(o, period + '-01')
    if (day.startsWith(period + '-')) (out[day] ??= []).push(o.name)
  }
  return out
}
