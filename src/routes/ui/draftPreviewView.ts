/**
 * **«عاين فرعَ الشهر القادم»** (D-496): ما سيُبنى لو دُمج `draft/YYYY-MM` الآن — بلا سكربت، ولا يُكتب شيءٌ في صدى ولا المستودع.
 *
 * رأسٌ بالفرع والتزامه المختصر، ثمّ «قبل الاعتماد» (الفحصُ القائم وفحصُ السلسلة)، ثمّ ما يتغيّر عن خطّة الشهر الحاليّة، ثمّ
 * الصفوفُ: اليومُ والساعةُ والمنصّةُ والفكرةُ وحالُ النصّ. والدمجُ في المستودع بيد المالك، وبعده تصير نسخةً في «من حزمتك».
 */
import type { DraftPreview } from '../../lib/package/draftPreview'
import { pageHead } from './parts'
import { card } from './components/card'
import { button } from './components/button'
import { statusBadge } from './components/badge'
import { html, raw } from './html'

const PLATFORM: Readonly<Record<string, string>> = { x: 'X', linkedin: 'LinkedIn', 'linkedin-page': 'صفحة LinkedIn' }
const KIND: Readonly<Record<string, string>> = { added: 'يُضاف', removed: 'يُحذف', text: 'نصٌّ تغيّر', time: 'موعدٌ تغيّر', format: 'صيغةٌ تغيّرت', media: 'وسيطةٌ تغيّرت' }

export interface DraftPreviewScreen {
  readonly period: string
  readonly preview: DraftPreview
  /** شريطُ «قبل الاعتماد» مرسومًا، أو فارغ. */
  readonly checks: string
  readonly branchUrl: string | null
  /** «اعتمد الشهر» (D-504): للمدير فأعلى، ويدمج الفرعَ في الفرع المربوط. */
  readonly canMerge?: boolean
  readonly flash?: { readonly tone: 'ok' | 'warn' | 'bad'; readonly text: string } | null
}

export function draftPreviewScreen(m: DraftPreviewScreen): string {
  const head = pageHead('المنشورات', 'عاين فرعَ الشهر القادم', 'ما سيُبنى لو دُمج الفرعُ الآن. لا يُكتب شيءٌ هنا، والدمجُ في مستودعك بيدك.')
  const back = raw(button({ label: 'عودة', variant: 'quiet', href: '/panel/plan/continue' }))
  const p = m.preview
  if (p.kind !== 'ok') {
    const say = p.kind === 'missing'
      ? html`<p class="m-0">لا فرعَ باسم <bdi>${p.branch}</bdi> بعد. افتحه بـ«اكتبه في فرع الشهر القادم».</p>`
      : html`<p class="m-0">${raw(statusBadge('bad', '!', 'تعذّرت القراءة'))} ${p.reason}</p>`
    return html`${raw(head)}<div class="stack">${raw(card({ title: p.branch, level: 2, body: html`${say}<p class="m-0">${back}</p>`.value }))}</div>`.value
  }
  const per: Record<string, number> = {}
  for (const r of p.rows) per[r.platform] = (per[r.platform] ?? 0) + 1
  const ready = p.rows.filter((r) => r.text !== null).length
  const facts = html`<dl class="pv-facts">
    <div><dt>الفرع</dt><dd><bdi>${p.branch}</bdi> · ${p.commit.slice(0, 7)}</dd></div>
    <div><dt>منشورات ${m.period}</dt><dd>${String(p.rows.length)} · بنصٍّ جاهز ${String(ready)}</dd></div>
    <div><dt>لكلّ منصّة</dt><dd>${Object.entries(per).map(([k, n]) => (PLATFORM[k] ?? k) + ' ' + String(n)).join(' · ') || 'لا شيء'}</dd></div></dl>`
  const problems = p.problems.length === 0 ? html``
    : html`<p class="m-0">${raw(statusBadge('warn', '!', 'في الملفّات'))}</p><ul class="plain">${p.problems.slice(0, 20).map((x) => html`<li>${x}</li>`)}</ul>`
  const counts: Record<string, number> = {}
  for (const c of p.changes) counts[c.kind] = (counts[c.kind] ?? 0) + 1
  const changes = p.changes.length === 0 ? html`<p class="m-0">لا يختلف عن خطّة الشهر الحاليّة.</p>`
    : html`<p class="m-0">${Object.entries(counts).map(([k, n]) => (KIND[k] ?? k) + ' ' + String(n)).join(' · ')}</p>`
  const rows = p.rows.length === 0 ? html`<p class="m-0">لا صفَّ لهذا الشهر في الفرع بعد.</p>`
    : html`<div class="pv-scroll"><table class="pv-table"><thead><tr><th>اليوم</th><th>الساعة</th><th>المنصّة</th><th>الفكرة</th><th>النصّ</th></tr></thead><tbody>
      ${p.rows.map((r) => html`<tr><td dir="ltr">${r.date}</td><td dir="ltr">${r.time}</td><td>${PLATFORM[r.platform] ?? r.platform}</td><td>${r.idea}</td>
        <td>${raw(r.text === null ? statusBadge('warn', '!', 'ينقصه نصّ') : statusBadge('ok', '✓', 'جاهز'))}</td></tr>`)}</tbody></table></div>`
  const open = m.branchUrl === null ? html`` : html`<a class="tap" href="${m.branchUrl}" rel="noopener">افتح الفرع</a>`
  const merge = m.canMerge !== true || p.rows.length === 0 ? html``
    : raw(card({ title: 'اعتمد الشهر', level: 2, body: html`<form method="post" action="/panel/plan/continue/draft/merge" class="stack">
        <input type="hidden" name="p" value="${m.period}">
        <p class="m-0">يُدمج الفرعُ في خطّتك، فيقرؤه صدى ويضع منشوراتِه في «من حزمتك» مسوّداتٍ تعتمدها وتجدولها. ${p.problems.length > 0 ? 'وفي الملفّات ملحوظاتٌ أعلاه: راجعها قبل الاعتماد.' : ''}</p>
        <p class="m-0">${raw(button({ label: 'اعتمد ' + m.period + ' (' + String(p.rows.length) + ' منشورًا)', variant: 'primary', type: 'submit' }))}</p></form>`.value }))
  const flash = m.flash == null ? html`` : raw(card({ variant: 'alert', tone: m.flash.tone, body: html`<p class="m-0" role="status">${m.flash.text}</p>`.value }))
  return html`${raw(head)}${flash}<div class="stack">
    ${raw(card({ title: 'ما في الفرع', level: 2, body: html`${facts}${problems}<p class="row gap-2 m-0">${open}${back}</p>`.value }))}
    ${raw(m.checks)}
    ${raw(card({ title: 'ما يتغيّر عن خطّتك', level: 2, body: changes.value }))}
    ${raw(card({ title: 'الصفوف', level: 2, body: rows.value }))}
    ${merge}</div>`.value
}
