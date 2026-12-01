/**
 * تنبيهُ النظام — **مكوّنٌ واحد أعلى المحتوى، لما يوقف النشر وحدَه** (D-381، §4.4).
 *
 * كان العطلُ نفسُه يُقال ثلاثًا: شريطٌ أعلى اللوحة، وزرٌّ في رأس الرئيسيّة، وبندٌ في «ما ينتظرك». فصار
 * سطرًا واحدًا: أيقونةٌ ونصٌّ قصير و**زرُّ فعلٍ واحد** يذهب إلى حيث يُصلَح، وزرُّ إغلاقٍ مؤقّت. والإغلاقُ
 * سكربتٌ (D-328): مخفيٌّ بلا سكربت فالتنبيهُ يبقى ظاهرًا، ويُطوى للجلسة وحدَها (`sessionStorage`) فيعود
 * في جلسةٍ تالية ما دام العطلُ قائمًا. **ولا يُطوى ما لم يُصلَح**: المفتاحُ نصُّه، فعطلٌ جديدٌ يظهر.
 */
import { html, raw } from '../html'
import { GLYPH_ICON, ICON } from '../icons'
import { button } from './button'

export interface BannerInput {
  readonly tone: 'bad' | 'warn' | 'ok'
  /** النصّ — وسمٌ جاهزٌ مهرَّبٌ عند من كتبه. */
  readonly html: string
  /** الفعلُ الواحد: اسمُه ومساره. */
  readonly action: { readonly label: string; readonly href: string }
  /** مفتاحُ الإغلاق المؤقّت — يتغيّر بتغيّر العطل. */
  readonly key: string
}

export function systemBanner(input: BannerInput): string {
  // ‏النصُّ والزرُّ وسمٌ جاهز (‏الأوّلُ مهرَّبٌ عند من كتبه، والثاني من العُدّة): يُوثَقان عند الحدّ (D-281)
  return html`<div class="sys-banner ${input.tone}" role="alert" data-banner="${input.key}"><span class="toast-ic">${raw(GLYPH_ICON['!'] ?? '')}</span><span class="toast-t">${raw(input.html)}</span>${raw(button({ label: input.action.label, size: 'sm', href: input.action.href, ...(input.tone === 'bad' ? { variant: 'danger' as const } : {}) }))}<button type="button" class="btn btn-icon btn-sm" data-banner-close aria-label="أخفِ التنبيه الآن" hidden>${raw(ICON.close)}</button></div>`.value
}

const SEVERITY = { bad: 0, warn: 1, ok: 2 } as const

/**
 * ‏**رصّةُ التنبيهات** (D-468): وعاءٌ واحدٌ في مجرى الصفحة (‏`flex` عموديّ بلا تموضعٍ مطلق)، والأشدُّ وحدَه كاملًا
 * ‏(bad ثمّ warn ثمّ ok)، وما بقي مطويٌّ تحت «‏+N تنبيه آخر».
 *
 * ‏**والمطويُّ في الصفحة نفسِها لا في غيرها** (D-469): كان رابطًا إلى `/panel/notices`، وتلك تشتقّ من `token_alerts` في
 * ‏يومين فلا ترى إذنًا يقترب بعد ثلاثة أيّام — فيُعَدّ تنبيهٌ لا يوجد حيث يُدَلّ عليه. فصار `<details>` يُفتح بلا سكربت،
 * ‏وحين يُغلَق الأعلى يرفع السكربتُ ما تحته (`RAIL_SCRIPT`) ويُخفي الوعاءَ إن فرغ.
 */
export function bannerStack(banners: readonly BannerInput[]): string {
  if (banners.length === 0) return ''
  const sorted = [...banners].sort((a, b) => SEVERITY[a.tone] - SEVERITY[b.tone])
  const top = sorted[0] as BannerInput
  const rest = sorted.slice(1)
  return html`<div class="banners">${raw(systemBanner(top))}${rest.length === 0 ? '' : html`<details class="banner-more"><summary class="tap">+${String(rest.length)} تنبيه آخر</summary><div class="banner-rest">${raw(rest.map(systemBanner).join(''))}</div></details>`}</div>`.value
}
