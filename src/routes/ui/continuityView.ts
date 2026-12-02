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
import { statusBadge } from './components/badge'
import { draftBranchName, type DraftRow } from '../../lib/package/draftBranch'

const PLATFORM: Readonly<Record<string, string>> = { x: 'X', linkedin: 'LinkedIn', 'linkedin-page': 'صفحة LinkedIn' }
const pct = (n: number): string => (Math.round(n * 1000) / 10).toFixed(1) + '٪'
const STATUS: Readonly<Record<string, string>> = { failed: 'تعثّر', draft: 'مسوّدة', none: 'لم يُكتب' }

export interface ContinuityScreen {
  readonly brief: ContinuityBrief | null
  readonly months: readonly string[]
  /** فرعُ مسوّدة الشهر القادم إن كُتب أو جُرّب (D-494)، ورابطُه في المستودع. */
  readonly draft?: DraftRow | null
  readonly draftUrl?: string | null
  /** الكتابةُ في المستودع للمدير فأعلى. */
  readonly canWrite?: boolean
  readonly flash?: { readonly tone: 'ok' | 'warn' | 'bad'; readonly text: string } | null
}

const DRAFT_SAY: Readonly<Record<DraftRow['status'], string>> = {
  written: 'كُتب الملخّصُ في فرع الشهر القادم',
  needs_write: 'يلزم إذنُ الكتابة على المستودع',
  failed: 'تعذّرت الكتابة',
}

/** «اكتبه في فرع الشهر القادم» وحالُه (D-494): صدى تفتح الفرعَ وتكتب الملخّص، ولا تمسّ فرعَك المربوط. */
function draftCard(m: ContinuityScreen, next: string): string {
  const d = m.draft ?? null
  const state = d === null ? html`<p class="m-0">يُفتح فرعٌ باسم <bdi>${draftBranchName(next)}</bdi> من فرعك المربوط، ويُكتب فيه الملخّص، فيكمل وكيلُك الشهرَ هناك. لا يُمسّ فرعُك المربوط، والدمجُ قرارُك.</p>`
    : html`<p class="m-0">${raw(statusBadge(d.status === 'written' ? 'ok' : d.status === 'needs_write' ? 'warn' : 'bad', d.status === 'written' ? '✓' : '!', DRAFT_SAY[d.status]))} <bdi>${d.branch}</bdi>${d.baseCommit === null ? '' : ' · فُتح من الالتزام ' + d.baseCommit.slice(0, 7)}</p>
      ${d.reason === null ? html`` : html`<p class="hint m-0">${d.reason}</p>`}
      ${d.status === 'written' ? html`<p class="row gap-2 m-0">${raw(button({ label: 'عاين الفرع قبل الدمج', size: 'sm', variant: 'secondary', href: '/panel/plan/continue/draft?p=' + next }))}${m.draftUrl ? html`<a class="tap" href="${m.draftUrl}" rel="noopener">افتح الفرع</a>` : html``}</p>` : html``}`
  const act = m.canWrite !== true ? html`<p class="hint m-0">الكتابةُ في المستودع للمدير فأعلى.</p>`
    : html`<form method="POST" action="/panel/plan/continue" class="row" data-busy="يُكتب…"><input type="hidden" name="from" value="${m.brief?.from ?? ''}">
      ${raw(button({ label: d?.status === 'written' ? 'حدّث الملخّص في الفرع' : 'اكتبه في فرع الشهر القادم', type: 'submit', variant: 'secondary' }))}</form>`
  return card({ title: 'فرعُ الشهر القادم', level: 2, body: html`${state}${act}`.value })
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
  const flash = m.flash == null ? html`` : raw(card({ variant: 'alert', tone: m.flash.tone, body: html`<p class="m-0" role="status">${m.flash.text}</p>`.value }))
  const gap = b.gap === null ? html`` : raw(card({ variant: 'alert', tone: 'warn', body: html`<p class="m-0" role="status">من ${b.gap.from} إلى ${b.gap.to} (${b.gap.days} يومًا) لا منشورَ في خطّة ${b.from}. غطّها في ملفّ ${b.from} نفسِه قبل أن يبدأ ${b.next}، لا في ملفٍّ جديد: ملفٌّ جديدٌ للشهر يحلّ محلّ خطّته كلِّها.</p>`.value }))
  return html`${raw(head)}${flash}${gap}${pick}<div class="stack">
    ${raw(card({ title: 'الشهرُ الأساس', level: 2, body: facts.value }))}
    ${raw(card({ title: 'السلاسل', level: 2, body: html`${series}${unlinked}${problems}`.value }))}
    ${raw(card({ title: 'ما نجح', level: 2, body: html`${top}${hours}`.value }))}
    ${raw(card({ title: 'ما يُحمَل', level: 2, body: html`${carry}<h3>أصولٌ جاهزة</h3>${assets}<h3>الخيطُ المفتوح</h3><p class="m-0">${b.openThread ?? 'لم يُترك خيط.'}</p>`.value }))}
    ${raw(draftCard(m, b.next))}
    <p class="m-0">${raw(button({ label: 'نزّل الملخّص', variant: 'primary', href: '/panel/plan/continue/brief?from=' + b.from }))}</p></div>`.value
}
