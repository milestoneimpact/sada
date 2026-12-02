/**
 * **«راجع الاستمرار»** (D-491): ما يرثه الشهرُ القادم من سابقه في صفحةٍ واحدة، بلا سكربت ولا كلفة.
 *
 * منتقي الشهر الأساس، ثمّ أربعُ بطاقات: السلاسلُ وأين بلغت، والأنجحُ برقمه، والساعةُ إن ثبتت، وما يُحمَل والأصولُ والخيطُ
 * المفتوح. والفعلُ الواحد «نزّل الملخّص» (`00-brief.md` للوكيل). والبناءُ نفسُه في D-492 وما بعده.
 */
import type { ContinuityBrief } from '../../lib/package/continuity'
import { pageHead } from './parts'
import { card } from './components/card'
import { button } from './components/button'
import { html, raw } from './html'

const PLATFORM: Readonly<Record<string, string>> = { x: 'X', linkedin: 'LinkedIn', 'linkedin-page': 'صفحة LinkedIn' }
const pct = (n: number): string => (Math.round(n * 1000) / 10).toFixed(1) + '٪'
const STATUS: Readonly<Record<string, string>> = { failed: 'تعثّر', draft: 'مسوّدة', none: 'لم يُكتب' }

export interface ContinuityScreen {
  readonly brief: ContinuityBrief | null
  readonly months: readonly string[]
}

export function continuityScreen(m: ContinuityScreen): string {
  const head = pageHead('المنشورات', 'تابِع من شهرك السابق', 'ما يرثه الشهرُ القادم من سابقه: السلاسلُ وما نجح وما بقي. مجّانيّ، ولا يُنشر شيء.')
  const b = m.brief
  if (b === null) {
    return html`${raw(head)}<div class="stack">${raw(card({ title: 'لا شهرَ تبني عليه بعد', level: 2, body: html`<p class="m-0">حين تُقرأ خطّةُ شهرٍ من حزمتك يظهر هنا ملخّصُه.</p>
      <p class="m-0">${raw(button({ label: 'حزمة المحتوى', variant: 'secondary', href: '/panel/package' }))}</p>`.value }))}</div>`.value
  }
  const pick = m.months.length < 2 ? html`` : html`<nav class="row gap-2 mb-4" aria-label="الشهر الأساس">${m.months.map((x) =>
    raw(button({ label: x, href: '/panel/plan/continue?from=' + x, size: 'sm', variant: x === b.from ? 'primary' : 'secondary', ...(x === b.from ? { attrs: 'aria-current="page"' } : {}) })))}</nav>`
  const facts = html`<dl class="pv-facts">
    <div><dt>الأساس</dt><dd>${b.from}</dd></div>
    <div><dt>الشهرُ القادم</dt><dd>${b.next}</dd></div>
    <div><dt>منشورات</dt><dd>${String(b.total)} · نُشر ${String(b.published)}</dd></div>
    <div><dt>لكلّ منصّة</dt><dd>${Object.entries(b.perPlatform).map(([k, n]) => (PLATFORM[k] ?? k) + ' ' + String(n)).join(' · ')}</dd></div></dl>`
  const series = b.series.length === 0 ? html`<p class="m-0">لا سلاسل معرّفة في حزمتك بعد.</p>`
    : html`<ul class="plain">${b.series.map((s) => html`<li><strong>${s.name}</strong>: ${String(s.inMonth)} في الشهر، نُشر ${String(s.published)}${s.planned === null ? '' : ' من ' + String(s.planned) + ' مخطّطة'}</li>`)}</ul>`
  const unlinked = b.unlinked === 0 ? html`` : html`<p class="m-0">${String(b.unlinked)} مادّةً لم تذكر سلسلة.</p>`
  const problems = b.problems.length === 0 ? html`` : html`<ul class="plain">${b.problems.map((p) => html`<li>${p}</li>`)}</ul>`
  const top = b.top.length === 0 ? html`<p class="m-0">لا منشورَ مقيسٌ بعد.</p>`
    : html`<ol>${b.top.map((t) => html`<li>المادّة ${t.item} على ${PLATFORM[t.platform] ?? t.platform}: تفاعلٌ ${pct(t.rate)} من ${String(t.impressions)} ظهورًا${t.idea === '' ? '' : '. ' + t.idea}</li>`)}</ol>`
  const hours = html`<ul class="plain">${b.hours.map((h) => html`<li>${PLATFORM[h.platform] ?? h.platform}: ${h.hour === null ? h.why : h.hour + ' بتفاعل ' + pct(h.rate!) + ' مقابل متوسّط ' + pct(h.avg!)}</li>`)}</ul>`
  const carry = b.carry.length === 0 ? html`<p class="m-0">لا شيء: نُشر كلُّ ما خُطّط.</p>`
    : html`<ul class="plain">${b.carry.map((c) => html`<li>المادّة ${c.item} على ${PLATFORM[c.platform] ?? c.platform} (${STATUS[c.status] ?? c.status}): ${c.idea}</li>`)}</ul>`
  const assets = b.assets.length === 0 ? html`<p class="m-0">لا أصولَ مشتركة بعد.</p>` : html`<ul class="plain">${b.assets.map((a) => html`<li><bdi>${a}</bdi></li>`)}</ul>`
  return html`${raw(head)}${pick}<div class="stack">
    ${raw(card({ title: 'الشهرُ الأساس', level: 2, body: facts.value }))}
    ${raw(card({ title: 'السلاسل', level: 2, body: html`${series}${unlinked}${problems}`.value }))}
    ${raw(card({ title: 'ما نجح', level: 2, body: html`${top}${hours}`.value }))}
    ${raw(card({ title: 'ما يُحمَل', level: 2, body: html`${carry}<h3>أصولٌ جاهزة</h3>${assets}<h3>الخيطُ المفتوح</h3><p class="m-0">${b.openThread ?? 'لم يُترك خيط.'}</p>`.value }))}
    <p class="m-0">${raw(button({ label: 'نزّل الملخّص', variant: 'primary', href: '/panel/plan/continue/brief?from=' + b.from }))}</p></div>`.value
}
