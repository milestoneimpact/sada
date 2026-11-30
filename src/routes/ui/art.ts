/**
 * ‏**رسومُ البدء الموجَّه** (D-455 تحت D-454): ثلاثةُ رسومٍ صغيرةٍ لخطوات البدء — قناةٌ تُربط، ومنشورٌ يُعتمد، وشهرٌ يُخطَّط —
 * ‏ولحظةُ الاحتفاء. **ملفّاتٌ من «/a/» لا وسمٌ مضمَّن** (D-454 §٢): تُخبَّأ سنةً ببصمتها فلا يدفعها المالكُ مع كلّ صفحة، ولا
 * ‏تُحسب في ميزانيّة الشاشة. وألوانُها ألوانُ اللحظة (`MOMENT`) لا ألوانٌ جديدة: أرضٌ داكنةٌ بإطارٍ مستدير، فتُقرأ في الثيمين
 * ‏كما تُقرأ اللحظةُ نفسُها — والرسمُ زخرفٌ (`alt=""`)، والمعنى في النصّ الذي بجانبه.
 */
import { MOMENT } from './tokens'
import { html, raw } from './html'

const { ground: G, ribbon: R, lit: L, sheen: S, ink: I, gold: A } = MOMENT

/** ‏إطارٌ مشترك: لوحٌ مستديرٌ بأرض اللحظة وحافّةٍ من شريطها. */
const frame = (inner: string): string =>
  html`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 120" width="160" height="120"><rect x="1" y="1" width="158" height="118" rx="20" fill="${G}" stroke="${R}" stroke-width="2"/>${raw(inner)}</svg>`.value

const SOURCES = {
  // ‏قناةٌ تُربط: عقدتان يصلهما خطّ، وعلامةُ وصلٍ ذهبيّة
  link: frame(html`<circle cx="48" cy="60" r="22" fill="${R}"/><circle cx="112" cy="60" r="22" fill="${L}"/><path d="M70 60h20" stroke="${S}" stroke-width="6" stroke-linecap="round"/><circle cx="80" cy="60" r="7" fill="${A}"/><path d="M40 60h16M48 52v16" stroke="${I}" stroke-width="4" stroke-linecap="round"/><path d="M104 54l6 6 10-10" fill="none" stroke="${G}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`.value),
  // ‏منشورٌ يُعتمد: ورقةٌ بأسطرها وختمُ قبول
  approve: frame(html`<rect x="40" y="22" width="64" height="78" rx="8" fill="${I}"/><path d="M52 40h40M52 52h40M52 64h26" stroke="${R}" stroke-width="5" stroke-linecap="round"/><circle cx="108" cy="84" r="20" fill="${A}"/><path d="M99 84l6 6 12-12" fill="none" stroke="${G}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`.value),
  // ‏شهرٌ يُخطَّط: تقويمٌ بخاناته، وثلاثٌ منها ممتلئة
  plan: frame(html`<rect x="32" y="26" width="96" height="72" rx="10" fill="${I}"/><rect x="32" y="26" width="96" height="16" rx="8" fill="${R}"/><g fill="${S}"><rect x="42" y="50" width="14" height="12" rx="3"/><rect x="62" y="50" width="14" height="12" rx="3"/><rect x="102" y="50" width="14" height="12" rx="3"/><rect x="42" y="70" width="14" height="12" rx="3"/><rect x="82" y="70" width="14" height="12" rx="3"/><rect x="102" y="70" width="14" height="12" rx="3"/></g><g fill="${L}"><rect x="82" y="50" width="14" height="12" rx="3"/><rect x="62" y="70" width="14" height="12" rx="3"/></g><rect x="42" y="50" width="14" height="12" rx="3" fill="${A}"/>`.value),
  // ‏لحظةُ الاحتفاء: شعاعٌ ونجمةٌ فوق ختم القبول
  win: frame(html`<g stroke="${S}" stroke-width="4" stroke-linecap="round"><path d="M80 14v12M80 94v12M34 60h12M114 60h12M47 27l8 8M105 85l8 8M113 27l-8 8M55 85l-8 8"/></g><circle cx="80" cy="60" r="26" fill="${A}"/><path d="M68 60l8 8 16-16" fill="none" stroke="${G}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`.value),
} as const

export type ArtKey = keyof typeof SOURCES

/** ‏FNV-1a كبصمة الورقة والسكربت (`asset.ts`): يتبدّل الاسمُ إن تبدّل الرسم، فتصحّ «immutable». */
function print(text: string): string {
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash.toString(16).padStart(8, '0')
}

/** ‏مسارُ كلّ رسمٍ ببصمته — ما يُكتب في `src`. */
export const ART: Readonly<Record<ArtKey, string>> = Object.fromEntries(
  (Object.keys(SOURCES) as ArtKey[]).map((k) => [k, '/a/ob-' + k + '.' + print(SOURCES[k]) + '.svg']),
) as Record<ArtKey, string>

/** ‏الرسمُ بمساره — أو لا شيء (يقرؤه `assetAt`). */
export function artAt(path: string): string | null {
  for (const k of Object.keys(SOURCES) as ArtKey[]) if (ART[k] === path) return SOURCES[k]
  return null
}
