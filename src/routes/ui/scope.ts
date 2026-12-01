/**
 * ‏**أين أعمل الآن؟** — مبدّلُ المنظّمة أعلى الرافدة (D-242 · وثيقةُ الرؤية §التنقّل).
 *
 * ‏صارت شاشاتُ اللوحة كلُّها تقرأ المنظّمةَ النشطةَ وحدَها، والانتقالُ بينها في «الإعدادات ← المنظّمات» وحده:
 * ‏ثلاثُ نقراتٍ لسؤالٍ يُسأل كلَّ يوم، **واسمُ المنظّمة لا يُرى في أيّ شاشة** — فمن يعتمد مسوّدةً لا يعرف لمن
 * ‏يعتمدها. فاسمُها أعلى الرافدة حيث يضعه Slack وLinear وVercel، وتحته قائمةُ الانتقال.
 *
 * ‏**ومنظّمةٌ واحدةٌ لا مبدّلَ لها**: اسمٌ لا يتغيّر في كلّ شاشةٍ ضجيجٌ لمن يملك صدى وحده. والهاتفُ بلا رأس رافدة
 * ‏(D-107)، فالاسمُ هناك في قائمة الحساب سطرًا. والانتقالُ نموذجٌ إلى المسار الذي كان (`/panel/orgs/switch`)،
 * ‏ويعود إلى الصفحة التي بدأ منها لا إلى الإعدادات.
 */
import { ownerViewing } from '../../lib/access'
import { ORG_KIND_LABEL, type OrgRow } from '../../lib/tenancy'
import { escapeHtml } from './escape'
import { html, raw } from './html'
import { DEMO_LABEL } from '../../lib/demoFlag'
import { ICON } from './icons'
import { menuAction, menuItem } from './components/menu'

export interface Scope {
  readonly orgs: readonly OrgRow[]
  /** المنظّمةُ النشطة — معرّفُها. */
  readonly active: string
  /** أين يعود الانتقال: مسارٌ تحت `/panel` (يمرّ بـ`safeNext` على الخادم). */
  readonly next: string
}

const brands = (n: number): string => (n === 1 ? 'علامةٌ واحدة' : n === 2 ? 'علامتان' : `${n} علامات`)

/** المنظّمةُ النشطة من القائمة، و`null` إن كانت واحدةً لا تحتاج مبدّلًا. */
export function current(scope: Scope | undefined): OrgRow | null {
  if (scope === undefined || scope.orgs.length < 2) return null
  return scope.orgs.find((o) => o.id === scope.active) ?? null
}

/** الحرفان الأوّلان من الاسم — صورةُ العميل حين لا شعارَ له (D-482). */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter((w) => w !== '')
  const first = (w: string | undefined): string => (w === undefined ? '' : Array.from(w)[0] ?? '')
  return (first(words[0]) + first(words[1])) || '؟'
}

/** صورةُ العميل: شعارُه إن كان، وإلّا حرفاه — زينةٌ لا تُقرأ، فالاسمُ بجوارها. */
export function avatar(o: Pick<OrgRow, 'name' | 'brandLogoUrl'>): string {
  const logo = o.brandLogoUrl ?? null
  return logo !== null && /^https:\/\//.test(logo)
    ? html`<span class="scope-av" aria-hidden="true"><img src="${logo}" alt="" width="28" height="28"></span>`.value
    : html`<span class="scope-av" aria-hidden="true">${initials(o.name)}</span>`.value
}

/**
 * ‏بنودُ المبدّل (D-482): كلُّ مساحات العمل التي يراها المستخدم — النشطةُ معلَّمةٌ لا نموذجَ لها، والأخرى نموذجُ
 * ‏`/panel/orgs/switch` القائم (لا مسارَ دخولٍ جديد) — ثمّ «كل العملاء» إلى نظرة الوكالة لمن يفتحها.
 */
function switchItems(scope: Scope, now: OrgRow): string[] {
  const items = scope.orgs.map((o) => o.id === now.id
    ? html`<span class="menu-item" aria-current="true" data-ws="${o.id}">${raw(avatar(o))}<span>${o.name}</span></span>`.value
    : menuAction({
      label: o.name, note: `${ORG_KIND_LABEL[o.kind]} · ${brands(o.brands)}`,
      action: '/panel/orgs/switch', fields: { org: o.id, next: scope.next }, busy: 'جارٍ الانتقال…',
    }))
  return [...items, ...(ownerViewing() ? [menuItem({ label: 'كل العملاء', href: '/panel/agency', note: 'ما ينتظر وما فشل وما جُدول لكلّ عميل' })] : [])]
}

/** المبدّلُ أعلى الرافدة — `''` لمنظّمةٍ واحدة. */
export function scopeMenu(scope: Scope | undefined): string {
  const now = current(scope)
  if (now === null || scope === undefined) return ''
  return `<details class="menu scope" id="scope">
    <summary class="scope-btn" aria-label="العميل النشط: ${escapeHtml(now.name)} — بدّله">
      ${avatar(now)}<span class="scope-t"><b>${escapeHtml(now.name)}</b><span>${now.demo === true ? DEMO_LABEL + ' · ' : ''}${ORG_KIND_LABEL[now.kind]} · ${brands(now.brands)}</span></span>
      <span class="menu-caret" aria-hidden="true">${ICON.chevron}</span>
    </summary>
    <div class="menu-list">${switchItems(scope, now).join('')}${menuItem({ label: 'المحفظة', href: '/panel/portfolio', note: 'الفترات والتفاعل والإنفاق' })}${menuItem({ label: 'إدارة المنظّمات', href: '/panel/settings#orgs' })}</div>
  </details>`
}

/** سطرُ المنظّمة في قائمة الحساب — للهاتف حيث لا رأسَ رافدة. */
export function scopeLine(scope: Scope | undefined): string[] {
  const now = current(scope)
  if (now === null || scope === undefined) return []
  return [html`<div class="menu-seg scope-line">${raw(avatar(now))}<b>${now.name}</b></div>`.value, ...switchItems(scope, now)]
}

/** عنوانُ الصفحة بالعميل (D-482): «جدول النشر · مطعم الريف» — والاسمُ من المنظّمة النشطة، ولا لاحقةَ لمن لا اسمَ له. */
export function titled(label: string, scope: Scope | undefined): string {
  const name = scope?.orgs.find((o) => o.id === scope.active)?.name
  return name === undefined || name === '' ? label : label + ' · ' + name
}
