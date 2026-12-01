/**
 * ‏**«أقرب موعدٍ فارغ» بإيقاع العميل** (D-464).
 *
 * ‏الإيقاعُ الافتراضيّ لكلّ عميل هو «كم منشورًا في الأسبوع» من موجزه (`briefs.per_week`، D-257) — مخزّنٌ لكلّ منظّمة ويُعدَّل
 * ‏من «العميل ← الموجز»، فلا ترحيلَ ولا إعدادَ ثانٍ يفترق عنه. ومنه **الفاصلُ** بين منشورين: ‎168 ÷ الإيقاع‎ ساعة (وصفرٌ يُعدّ
 * ‏منشورًا في اليوم). والساعةُ ساعةُ الذروة المقيسة إن وُجدت، وإلّا التاسعةُ صباحًا بتوقيت المالك — كـ«غدًا 9:00 ص».
 *
 * ‏والموعدُ أوّلُ يومٍ من اليوم فصاعدًا، على تلك الساعة، **لا يقرب من منشورٍ مجدولٍ للعميل نفسِه بأقلَّ من الفاصل**، ولا أقربَ
 * ‏من ربع ساعة (دورةُ الإرسال). اقتراحٌ يُعرض بجوار الأزرار، والجدولةُ بعده كما هي بحرّاسها.
 */
import { localToUtc } from '../time/local'
import { localParts } from '../time/zone'
import type { Db } from '../tokens'

export const DEFAULT_HOUR = 9
/** إلى كم يومًا يُبحث — وما بعده لا يُقترح. */
export const SLOT_HORIZON_DAYS = 60

/** الفاصلُ بالساعات بين منشورين من إيقاعٍ أسبوعيّ. */
export function gapHours(perWeek: number): number {
  const n = Number.isFinite(perWeek) && perWeek > 0 ? perWeek : 7
  return Math.max(1, Math.floor(168 / n))
}

export interface SlotInput {
  readonly now: Date
  readonly zone: string | null
  readonly perWeek: number
  /** مواعيدُ ما جُدوِل للعميل (UTC). */
  readonly taken: readonly Date[]
  /** الساعةُ المحلّيّة — من الذروة إن قِيست. */
  readonly hour?: number
}

/** أوّلُ موعدٍ يحترم الإيقاع — أو `null` إن امتلأ الأفق. */
export function nextFreeSlot(input: SlotInput): Date | null {
  const gap = gapHours(input.perWeek) * 3_600_000
  const hour = input.hour !== undefined && Number.isInteger(input.hour) && input.hour >= 0 && input.hour <= 23 ? input.hour : DEFAULT_HOUR
  const earliest = input.now.getTime() + 15 * 60_000
  const today = localParts(input.now, input.zone)
  for (let i = 0; i <= SLOT_HORIZON_DAYS; i++) {
    const d = new Date(Date.UTC(today.year, today.month - 1, today.day + i))
    const at = localToUtc(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), hour, 0, input.zone)
    if (at === null || at.getTime() < earliest) continue
    if (input.taken.every((t) => Math.abs(t.getTime() - at.getTime()) >= gap)) return at
  }
  return null
}

/** يقرأ ما جُدوِل للعميل في الأفق — `queued` لم يخرج بعد. */
export async function takenSlots(db: Db, org: string, now: Date): Promise<Date[]> {
  const rows = await db.prepare(
    `SELECT scheduled_at FROM posts WHERE org_id = ? AND status = 'queued' AND scheduled_at IS NOT NULL
      AND dispatched_at IS NULL LIMIT 500`,
  ).bind(org).all<{ scheduled_at: string }>().catch(() => ({ results: [] as { scheduled_at: string }[] }))
  const from = now.getTime() - 7 * 86_400_000
  return (rows.results ?? [])
    .map((r) => new Date(/[Zz]|[+-]\d\d:?\d\d$/.test(r.scheduled_at) ? r.scheduled_at : r.scheduled_at.replace(' ', 'T') + 'Z'))
    .filter((d) => !Number.isNaN(d.getTime()) && d.getTime() >= from)
}

/** ‏مفتاحُ الزرّ: `slot-<دقائق منذ الحقبة>` — يقرؤه `presetAt` فيعيد اللحظةَ نفسَها ما دامت في المستقبل. */
export const slotPreset = (at: Date): string => 'slot-' + String(Math.floor(at.getTime() / 60_000))
