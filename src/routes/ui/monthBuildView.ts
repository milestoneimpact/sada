/**
 * **«ابنِ الشهر»** (D-502): زرٌّ واحدٌ يكتب الشهرَ كاملًا في فرع `draft/YYYY-MM` — الخطّةَ ونصوصَها وموادَّ الموشن.
 *
 * الكلفةُ على الزرّ نفسِه قبل الضغط (المالكُ يوافق في كلّ مرّة)، والحالُ بعده: في الطابور، يُبنى، كُتب (ومنه المعاينةُ)، تعذّر (وسببُه).
 */
import type { BuildRow } from '../../lib/package/monthJob'
import { pageHead } from './parts'
import { card } from './components/card'
import { button } from './components/button'
import { statusBadge } from './components/badge'
import { html, raw } from './html'

export interface MonthBuildScreen {
  readonly period: string
  readonly periods: readonly string[]
  readonly build: BuildRow | null
  readonly estimate: { readonly usd: number; readonly provider: string; readonly model: string } | null
  readonly canBuild: boolean
  readonly flash: { readonly tone: 'ok' | 'warn' | 'bad'; readonly text: string } | null
}

const usd = (n: number): string => '$' + n.toFixed(2)

/** ‏اسمُ الشهر للعين («مارس 2027»)، والقيمةُ في الروابط والنموذج تبقى YYYY-MM. */
export function monthName(p: string): string {
  const [y, mo] = p.split('-').map(Number)
  if (!y || !mo) return p
  return new Date(Date.UTC(y, mo - 1, 15)).toLocaleDateString('ar', { month: 'long', year: 'numeric', timeZone: 'UTC' })
}

export function monthBuildScreen(m: MonthBuildScreen): string {
  const head = pageHead('المنشورات', 'ابنِ الشهر كاملًا', 'صدى يكتب منشوراتِ الشهر كلَّها، فتعاينها ثمّ توافق عليها. لا يُنشر شيءٌ قبل موافقتك.')
  const flash = m.flash === null ? html`` : raw(card({ variant: 'alert', tone: m.flash.tone, body: html`<p class="m-0" role="status">${m.flash.text}</p>`.value }))
  const pick = html`<nav class="cluster" aria-label="الشهر">${m.periods.map((p) => raw(button({ label: monthName(p), variant: p === m.period ? 'primary' : 'quiet', href: '/panel/plan/build?p=' + p })))}</nav>`
  const b = m.build
  const name = monthName(m.period)
  const state = b === null ? html`<p class="m-0">لم يُبنَ ${name} بعد.</p>`
    : b.status === 'queued' || b.status === 'running'
      ? html`<p class="m-0">${raw(statusBadge('pending', '…', b.status === 'queued' ? 'ننتظر دورنا' : 'يُبنى الآن'))} دقائقُ قليلة. حدّث الصفحة.</p>`
      : b.status === 'written'
        ? html`<p class="m-0">${raw(statusBadge('ok', '✓', 'جاهز للمعاينة'))} · الكلفة ${usd(b.cost)}</p>
          <p class="m-0">${raw(button({ label: 'عاين الشهر قبل الاعتماد', variant: 'primary', href: '/panel/plan/continue/draft?p=' + b.period }))}</p>`
        : html`<p class="m-0">${raw(statusBadge('bad', '!', 'تعذّر'))} ${b.reason ?? ''}${b.cost > 0 ? ' · أُنفق ' + usd(b.cost) : ''}</p>
          ${b.problems.length === 0 ? '' : html`<ul>${b.problems.map((p) => html`<li>${p}</li>`)}</ul>`}`
  const busy = b !== null && (b.status === 'queued' || b.status === 'running')
  const written = b !== null && b.status === 'written'
  const inner = m.estimate === null ? html`` : html`<form method="post" action="/panel/plan/build" class="stack">
          <input type="hidden" name="p" value="${m.period}">
          <input type="hidden" name="estimate" value="${m.estimate.usd.toFixed(2)}">
          <label class="stack">ما تريده هذا الشهر (اختياريّ)<textarea name="note" rows="3" maxlength="600" placeholder="مثلًا: ركّز على القيادة، أو موسمٌ أو مناسبة"></textarea></label>
          <p class="m-0">يُبنى من الشهر السابق وإرشاداتك، ويغطّي كلَّ يومٍ في الشهر. الكلفة نحو ${usd(m.estimate.usd)}، ويُسجَّل ما يُنفق فعلًا.</p>
          <p class="m-0">${raw(button({ label: (b === null ? 'ابنِ ' : 'أعد بناء ') + name + ' بنحو ' + usd(m.estimate.usd), variant: written ? 'quiet' : 'primary', type: 'submit' }))}</p>
        </form>`
  const form = !m.canBuild ? html`<p class="m-0">البناءُ للمدير فأعلى.</p>`
    : m.estimate === null ? html`<p class="m-0">البناءُ يحتاج مزوّدَ Anthropic لمهمّة «الخطّة» في الإعدادات.</p>`
      : busy ? html``
        // ‏وبعد الكتابة «عاين» وحده الزرُّ الرئيسيّ، وإعادةُ البناء مطويّةٌ بزرٍّ هادئ
        : written ? html`<details class="fold"><summary><span>أعد البناء</span></summary>${inner}</details>` : inner
  return html`${raw(head)}${flash}${pick}<div class="stack">
    ${raw(card({ title: name, level: 2, body: html`${state}${form}`.value }))}
  </div>`.value
}
