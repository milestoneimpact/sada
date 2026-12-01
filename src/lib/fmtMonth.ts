/**
 * ‏**الشهرُ واليومُ بلغة القارئ** (D-474): «نوفمبر 2026» و«الثلاثاء 10 نوفمبر» لا `2026-11` و`2026-11-10`.
 *
 * ‏التقويمُ ميلاديٌّ والأرقامُ لاتينيّة (`ar-SA-u-ca-gregory-nu-latn`) بمنطقة الرياض. والمدخلُ نصٌّ ISO يُقرأ ظهرًا بالـ UTC،
 * ‏فلا تنقله المنطقةُ إلى يومٍ آخر — ولا ساعةَ حائطٍ هنا (D-467). والروابطُ ومعاملاتُ العنوان تبقى ISO؛ هذا للنصّ المرئيّ وحده.
 */
const LOCALE = 'ar-SA-u-ca-gregory-nu-latn'
const ZONE = 'Asia/Riyadh'
const MONTH_YEAR = new Intl.DateTimeFormat(LOCALE, { month: 'long', year: 'numeric', timeZone: ZONE })
const MONTH = new Intl.DateTimeFormat(LOCALE, { month: 'long', timeZone: ZONE })
const DAY = new Intl.DateTimeFormat(LOCALE, { weekday: 'long', day: 'numeric', month: 'long', timeZone: ZONE })

const noon = (iso: string): Date | null => {
  const d = new Date(iso + 'T12:00:00Z')
  return Number.isNaN(d.getTime()) ? null : d
}
const asPeriod = (p: string): Date | null => (/^\d{4}-\d{2}$/.test(p) ? noon(p + '-15') : null)

/** ‏`2026-11` ← «نوفمبر 2026». وما ليس شهرًا يُعاد كما هو. */
export function fmtMonth(period: string): string {
  const d = asPeriod(period)
  return d === null ? period : MONTH_YEAR.format(d)
}

/** ‏`2026-10` ← «أكتوبر» — لأزرار السابق والتالي. */
export function fmtMonthName(period: string): string {
  const d = asPeriod(period)
  return d === null ? period : MONTH.format(d)
}

/** ‏`2026-11-10` ← «الثلاثاء 10 نوفمبر». */
export function fmtDay(day: string): string {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(day) ? noon(day) : null
  return d === null ? day : DAY.format(d).replace('،', '')
}
