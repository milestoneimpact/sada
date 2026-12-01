/**
 * **المحفظة** (D-273) — كلُّ شركاتك في شاشةٍ واحدة تُقرأ في ثلاث ثوانٍ: ستّةُ أرقامٍ مجموعةً فوق، ثمّ صفٌّ لكلّ شركةٍ بأرقامها وزرِّ
 * «افتحها». والفلاترُ روابطُ (الفترة · المنصّة · الشركة) تعمل بلا سكربت وتُحفظ في العنوان.
 */
import { escapeHtml } from './escape'
import { button } from './components/button'
import { card } from './components/card'
import { pageHead } from './parts'
import { whenTag } from './time'
import { filterBar, pctChange, statTile } from './components/filterbar'
import { LOGOS } from './logos'
import { money } from '../../lib/format'
import { platformLabel, PLATFORM_IDS } from '../../lib/oauth/providers'
import { byNeed, type AgencyRow } from '../../lib/agency'
import { PERIODS, totals, type PortfolioFilter, type PortfolioRow } from '../../lib/portfolio'
import type { OrgRow } from '../../lib/tenancy'
import { html, raw } from './html'
import { stamp, todayKey, zoneName } from '../../lib/time/zone'
import { postStatus } from '../../lib/status'
import { CAL_DAYS, type CalPost } from '../../lib/portfolioCalendar'
import { dayLabel, shift } from './planReviewView'


const WEEKDAY = new Intl.DateTimeFormat('ar', { weekday: 'long', timeZone: 'UTC' })

/**
 * **تقويمُ العملاء** (D-354): أسبوعان من اليوم، يومٌ في خانة، وفي كلّ خانةٍ منشوراتُ كلّ الشركات بساعتها وشعار منصّتها واسم
 * شركتها. اليومُ المزدحم يُرى مزدحمًا، والفارغُ فارغًا — وهذا ما لا يُرى من شاشة شركةٍ واحدة.
 */
export function clientsCalendar(posts: readonly CalPost[], orgs: readonly OrgRow[], now: Date, zone: string | null): string {
  const names = new Map(orgs.map((o) => [o.id, o.name]))
  const today = todayKey(now, zone)
  const days = Array.from({ length: CAL_DAYS }, (_, i) => shift(today, i))
  const byDay = new Map<string, CalPost[]>()
  for (const p of posts) {
    const local = stamp(p.at.replace('T', ' ').slice(0, 16), zone)
    const day = local.slice(0, 10)
    byDay.set(day, [...(byDay.get(day) ?? []), { ...p, at: local }])
  }
  const busiest = Math.max(0, ...days.map((d) => byDay.get(d)?.length ?? 0))
  return html`<section class="pc-cal" aria-labelledby="pc-cal-t">
    <div class="pc-head"><h2 id="pc-cal-t">تقويمُ العملاء</h2><span class="hint">أسبوعان من اليوم بتوقيت ${zoneName(zone)} · ${String(posts.length)} منشورًا${busiest > 0 ? ' · أزحمُ يومٍ ' + String(busiest) : ''}</span></div>
    ${posts.length === 0 ? html`<p class="hint">لا منشورَ مجدولًا في الأسبوعين القادمين لأيّ شركة.</p>` : html`<ol class="pc-grid">${days.map((d) => {
      const list = byDay.get(d) ?? []
      return html`<li class="pc-day"${list.length === 0 ? raw(' data-empty') : ''}${d === today ? raw(' aria-current="date"') : ''}>
        <span class="pc-dh">${WEEKDAY.format(new Date(d + 'T12:00:00Z'))} ${dayLabel(d, 'short')}</span>
        ${list.map((p) => html`<span class="pc-post" data-st="${p.status}" title="${p.text}">
          <span class="pc-logo" data-pf="${p.platform}" aria-hidden="true">${raw(LOGOS[p.platform] ?? '')}</span>
          <bdi class="mono" dir="ltr">${p.at.slice(11, 16)}</bdi>
          <span class="pc-org">${names.get(p.org) ?? p.org}</span>
          <span class="vh">${platformLabel(p.platform as never)} · ${postStatus(p.status).label}</span></span>`)}
      </li>`
    })}</ol>`}
  </section>`.value
}

function href(f: PortfolioFilter, change: Partial<PortfolioFilter>): string {
  const n = { ...f, ...change }
  const q = new URLSearchParams()
  if (n.period !== 30) q.set('days', String(n.period))
  if (n.platform !== null) q.set('p', n.platform)
  if (n.org !== null) q.set('org', n.org)
  const s = q.toString()
  return `/panel/portfolio${s === '' ? '' : `?${s}`}`
}

export function portfolioScreen(rows: readonly PortfolioRow[], orgs: readonly OrgRow[], f: PortfolioFilter, active: string, before: readonly PortfolioRow[] = [], calendar = ''): string {
  const t = totals(rows)
  const p = totals(before)
  const bar = filterBar([
    { kind: 'seg', label: 'الفترة', options: PERIODS.map((d) => ({ label: `${d} يومًا`, href: href(f, { period: d }), current: f.period === d })) },
    { kind: 'logos', label: 'المنصّة', options: [
      { label: 'كلّ المنصّات', href: href(f, { platform: null }), current: f.platform === null },
      ...PLATFORM_IDS.map((x) => ({ label: platformLabel(x), href: href(f, { platform: x }), current: f.platform === x, logo: LOGOS[x] ?? '' })),
    ] },
    ...(orgs.length < 2 ? [] : [{ kind: 'pick' as const, label: 'الشركة', options: [
      { label: 'كلّ الشركات', href: href(f, { org: null }), current: f.org === null },
      ...orgs.map((o) => ({ label: o.name, href: href(f, { org: o.id }), current: f.org === o.id })),
    ] }]),
  ], 'فلتر المحفظة')

  // ‏الأحوجُ أوّلًا: ما ينتظر قرارك وما فشل، ثمّ الحاليّة
  const need = (r: PortfolioRow): number => r.waiting + r.failed * 2
  const sorted = [...rows].sort((a, b) => need(b) - need(a) || (a.org.id === active ? -1 : b.org.id === active ? 1 : 0))
  /**
   * **بطاقةٌ لكلّ شركة** (Metricool · Sprout): الاسمُ، ثمّ سطرُ أرقامٍ صغيرٍ بما فيه شيءٌ وحدَه، ثمّ «افتحها». كانت جدولًا يصير على
   * الهاتف سبعةَ أسطرٍ لكلّ شركةٍ أغلبُها «—».
   */
  const fact = (k: string, n: number | string, tone = ''): string => `<span class="oc-f"${tone === '' ? '' : ` data-tone="${tone}"`}><b class="num">${n}</b>${escapeHtml(k)}</span>`
  const cards = sorted.map((r) => {
    const facts = [
      r.waiting > 0 ? fact('ينتظر قرارك', r.waiting, 'warn') : '',
      r.failed > 0 ? fact('فشل', r.failed, 'bad') : '',
      r.queued > 0 ? fact('مجدول', r.queued) : '',
      r.published > 0 ? fact('خرج', r.published) : '',
      r.engagement > 0 ? fact('تفاعل', r.engagement) : '',
      r.spend > 0 ? fact('أُنفق', escapeHtml(money(r.spend))) : '',
    ].filter((x) => x !== '')
    return `<article class="card card-inset oc"${r.org.id === active ? ' aria-current="true"' : ''}>
      <div class="oc-h"><b><bdi>${escapeHtml(r.org.name)}</bdi></b>${r.org.id === active ? '<span class="chip">الحاليّة</span>' : ''}
        <span class="oc-ch">${r.channels === 0 ? 'لا قنوات' : `${r.channels} ${r.channels === 1 ? 'قناة' : 'قنوات'}`}</span></div>
      <div class="oc-fs">${facts.length === 0 ? '<span class="oc-quiet">هادئة — لا شيء ينتظرك</span>' : facts.join('')}</div>
      <form method="POST" action="/panel/orgs/switch"><input type="hidden" name="org" value="${escapeHtml(r.org.id)}">
        <input type="hidden" name="next" value="/panel"><button class="btn ${r.waiting + r.failed > 0 ? 'btn-primary' : 'btn-secondary'} btn-sm" type="submit">افتحها</button></form>
    </article>`
  }).join('')

  return `${pageHead('المحفظة', 'كلُّ شركاتك', '')}
  ${bar}
  <div class="kpis">
    ${statTile({ label: 'ينتظر قرارك', value: String(t.waiting), note: t.queued === 0 ? 'لا شيء مجدول' : `و${t.queued} مجدولًا` })}
    ${statTile({ label: 'خرج', value: String(t.published), delta: pctChange(t.published, p.published), note: t.failed === 0 ? `في ${f.period} يومًا` : `وفشل ${t.failed}` })}
    ${statTile({ label: 'التفاعل', value: String(t.engagement), delta: pctChange(t.engagement, p.engagement), note: 'في اليوم الأوّل' })}
    ${statTile({ label: 'أُنفق', value: escapeHtml(money(t.spend)), delta: pctChange(Math.round(t.spend * 100), Math.round(p.spend * 100)), good: 'down', note: f.platform === null ? 'كلُّ المنصّات' : 'لكلّ المنصّات — لا يُقسَم' })}
  </div>
  ${rows.length === 0 ? '<p class="hint">لا شركةَ في محفظتك بعد.</p>' : `<div class="oc-grid">${cards}</div>`}
  ${calendar}`
}

/**
 * **نظرةُ الوكالة** (D-463): بطاقةٌ لكلّ عميلٍ بأرقامها الأربعة دائمًا — الصفرُ يُكتب، فالعميلُ الهادئُ يُرى هادئًا لا ناقصًا —
 * و«افتحه» يبدّل الشركةَ النشطة إلى لوحته بنموذجٍ بلا سكربت (`/panel/orgs/switch`).
 */
export function agencyScreen(rows: readonly AgencyRow[], active: string, zone: string | null = null, now: Date = new Date()): string {
  // ‏كلُّ رقمٍ بابٌ إلى جدول نشر عميله مصفًّى (D-482): نموذجُ الانتقال القائم (`/panel/orgs/switch`) بـ`next` — لا مسارَ دخولٍ جديد
  const fact = (r: AgencyRow, k: string, n: number, tone: string, s: string | null) => {
    const label = html`<b class="num">${String(n)}</b>${k}`
    if (s === null) return html`<span class="oc-f"${n > 0 && tone !== '' ? raw(' data-tone="' + tone + '"') : ''}>${label}</span>`
    return html`<form method="POST" action="/panel/orgs/switch" class="oc-f"${n > 0 && tone !== '' ? raw(' data-tone="' + tone + '"') : ''}><input type="hidden" name="org" value="${r.id}"><input type="hidden" name="next" value="${'/panel/feed?s=' + s}"><button type="submit" class="tap" data-count="${s}" aria-label="${k} عند ${r.name}: ${String(n)}">${label}</button></form>`
  }
  const sum = (k: 'decide' | 'client' | 'week' | 'failed'): number => rows.reduce((t, r) => t + r[k], 0)
  const cards = byNeed(rows).map((r) => raw(card({
    variant: 'inset', classes: 'oc',
    attrs: 'data-agency="' + escapeHtml(r.id) + '"' + (r.id === active ? ' aria-current="true"' : ''),
    body: html`<div class="oc-h"><b><bdi>${r.name}</bdi></b>${r.demo ? raw('<span class="chip">تجريبي</span>') : ''}${r.id === active ? raw('<span class="chip">الحاليّة</span>') : ''}</div>
      <div class="oc-fs">${fact(r, 'ينتظر قرارك', r.decide, 'warn', 'awaiting')}${fact(r, 'ينتظر العميل', r.client, '', null)}${fact(r, 'مجدولٌ هذا الأسبوع', r.week, '', 'queued')}${fact(r, 'فشل', r.failed, 'bad', 'failed')}</div>
      <p class="hint" data-next>${r.next === null ? 'لا منشورَ مجدولًا' : raw(whenTag(r.next, { label: 'التالي:', zone, now }))}</p>
      <form method="POST" action="/panel/orgs/switch"><input type="hidden" name="org" value="${r.id}"><input type="hidden" name="next" value="/panel">${raw(button({ label: 'افتح ' + r.name, variant: r.decide + r.failed > 0 ? 'primary' : 'secondary', size: 'sm', type: 'submit' }))}</form>`.value,
  })))
  return html`${raw(pageHead('كل العملاء', 'ما ينتظر وما فشل وما جُدول لكلّ عميل', ''))}
  <div class="kpis">
    ${raw(statTile({ label: 'ينتظر قرارك', value: String(sum('decide')), note: 'مسوّداتٌ عند كلّ العملاء' }))}
    ${raw(statTile({ label: 'ينتظر العميل', value: String(sum('client')), note: 'خططٌ أُرسلت ولم يُردّ عليها' }))}
    ${raw(statTile({ label: 'مجدولٌ هذا الأسبوع', value: String(sum('week')), note: 'في السبعة أيّام القادمة' }))}
    ${raw(statTile({ label: 'فشل', value: String(sum('failed')), note: 'منشوراتٌ حالُها الآن فشل' }))}
  </div>
  ${rows.length === 0 ? raw('<p class="hint">لا عميلَ بعد.</p>') : html`<div class="oc-grid">${cards}</div>`}
  <p class="hint"><a href="/panel/portfolio">المحفظة</a> للفترات والتفاعل والإنفاق.</p>`.value
}
