/**
 * شاشةُ **الخطّة** (D-286 · D-327) — الشهرُ كلُّه في تقويم، ثمّ أسبوعٌ يُختار، وفي كلّ يومٍ بطاقةٌ لكلّ منصّة.
 *
 * ## ما صار (D-327)
 *
 * كان الاعتمادُ علامةً والجدولةُ زرًّا في آخر الصفحة («ثبّت الخطّة»)، والمثبَّتةُ تفتح «العرض» بلا زرّ اعتماد. فقال المالك:
 * «أفتح الخطّة ولا أجد زرَّ اعتماد». فصارت الشاشةُ واحدة:
 *
 * - **التقويم**: كلُّ يومٍ بشعارات منصّاته وعددِ ما ينتظر — رابطٌ إلى يومه في أسبوعه.
 * - **الأسبوع**: شريطُ أسابيع (`?w=`)، يُعرَض واحدٌ منها بأيّامه؛ والافتراضُ أسبوعُ اليوم ثمّ أوّلُ أسبوعٍ فيه ما ينتظر.
 * - **البطاقة**: المنشورُ بشكل منصّته (`nativePost`)، و**✓ اعتمد** يعتمد ويجدول في موعد البند، و**✕ أزِل** يُخرج المنصّةَ من
 *   يومها، و«تراجَع» على المجدول ما دام لم يُرسَل. والصورةُ بأزرارها: «ولّد صورة» · «بدّلها» · «بدون صورة».
 * - **الجملة**: «اعتمد الأسبوع» و«اعتمد الخطّة كاملة» في شريطٍ ثابتٍ أسفل الشاشة.
 *
 * **وبلا سكربتٍ يعمل كلُّ شيء**: الأفعالُ نماذج والأسابيعُ روابط. والسكربتُ يُظهر شريطَ المحدَّد ويعدّه، ويعيد تحميل الصفحة
 * ما دام صدى يكتب أو يرسم — فتظهر البطاقاتُ تباعًا بلا يد.
 */
import { html, raw, type Html } from './html'
import { pageHead } from './parts'
import { LOGOS } from './logos'
import { nativePost } from './nativePost'
import { maySpend } from '../../lib/access'
import { btnClass, button } from './components/button'
import { cardClass } from './components/card'
import { menu, menuAction, menuItem } from './components/menu'
import { ICON } from './icons'
import { platformLabel } from '../../lib/oauth/providers'
import { postStatus } from '../../lib/status'
import { stamp, todayKey } from '../../lib/time/zone'
import { field } from './components/field'
import { escapeHtml } from './escape'
import { reviewScript } from '../../lib/ui/asset'
import { dayHeading } from './when'
import { card as cardBox } from './components/card'
import { segmented } from './components/tabs'
import { AR_LATN, counted, NOUNS, num } from '../../lib/format'
import { textProblem } from '../../lib/draft/store'
import { SPAN_LABEL, imageFor, spanDays } from '../../lib/plan/prompt'
import { GAP_LABEL, type Gap, type ReviewCard, type ReviewModel } from '../../lib/plan/review'

const AR = num

export function dayLabel(day: string, style: 'long' | 'short' = 'long'): string {
  const at = new Date(day + 'T12:00:00Z')
  return Number.isNaN(at.getTime())
    ? day
    : at.toLocaleDateString(AR_LATN, style === 'long' ? { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' } : { day: 'numeric', timeZone: 'UTC' })
}

export function shift(day: string, n: number): string {
  const at = new Date(day + 'T00:00:00Z')
  at.setUTCDate(at.getUTCDate() + n)
  return at.toISOString().slice(0, 10)
}

/** وجهُ الحال من المصدر الواحد (D-340) — بمفتاحَي هذه الشاشة. */
// ‏ux-plan: ثلاثُ كلماتٍ للحال في هذه الشاشة — «بانتظار موافقتك» و«سيُنشر تلقائيًا» و«نُشر»؛ وما سواها من المصدر الواحد
const face = (status: string): { tone: string; text: string } => {
  if (status === 'draft' || status === 'edited') return { tone: 'warn', text: 'بانتظار موافقتك' }
  if (status === 'queued') return { tone: 'idle', text: 'سيُنشر تلقائيًا' }
  if (status === 'published') return { tone: 'ok', text: 'نُشر' }
  const f = postStatus(status); return { tone: f.tone, text: f.label }
}

export interface ReviewView {
  /** الأسبوعُ المطلوب من العنوان (`?w=`): رقمٌ من 1 أو «all» — وما سواهما يُحسَب. */
  readonly week?: string | null
  readonly now?: Date
  readonly orgName?: string
  /** اسمُ الحساب لكلّ منصّة — رأسُ المنشور في معاينته. */
  readonly authors?: Readonly<Record<string, string>>
  /** رابطُ العميل النافذ لهذه الخطّة (D-353): عددُه وأبعدُ انتهاء — والرمزُ لا يُعاد عرضُه. */
  readonly share?: { readonly count: number; readonly until: string | null }
  /** مسوّداتٌ سُكّنت «كما هي» ونصُّها فكرتُها بعد (D-393) — عددُها على زرّ «اكتبها من أفكارها». */
  readonly seatedIdeas?: number
  /** رأيُ العميل في كلّ بندٍ ببصمته (D-353). */
  readonly verdicts?: ReadonlyMap<string, { readonly verdict: 'approve' | 'changes'; readonly note: string }>
  /** شريطُ التصفية (D-436): «تنتظر» أو «العميلُ موافق» أو منصّةٌ، ويومٌ واحد (`?d=`) — من العنوان، فيعمل بلا سكربت. */
  readonly filter?: { readonly only?: string | null; readonly day?: string | null }
  /** ‏منظارُ التقويم (D-456): `week` أسبوعُ المعروض وحدَه، وما سواه الشهرُ كلُّه — من `?cal=`. */
  readonly cal?: string | null
  /** ‏يومُ «أضف منشورًا» من «+» في خانةٍ فارغة (`?add=`): يُملأ به الحقلُ وتُفتح الطيّة. */
  readonly add?: string | null
}

/** ‏كلمةُ الحال في المصغَّرة (D-456): اللونُ لا يقول وحدَه — نقطةٌ بلونها وكلمةٌ بجانبها. */
const ST_WORD = { writing: 'يُكتب', wait: 'بانتظار موافقتك', set: 'سيُنشر تلقائيًا', done: 'نُشر', bad: 'تعذّر' } as const
/** ‏أوائلُ النصّ: سطرٌ مطويٌّ إلى ستّين حرفًا — والسطران في الخانة من CSS. */
const firstWords = (t: string): string => { const one = t.replace(/\s+/g, ' ').trim(); return one.length > 60 ? one.slice(0, 60) + '…' : one }

const WEEKDAYS: readonly string[] = ['أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت']

/** أيُّ أسبوعٍ من الخطّة يقع فيه اليوم — من 1. */
export function weekOfDay(start: string, day: string): number {
  const diff = Math.floor((Date.parse(day + 'T00:00:00Z') - Date.parse(start + 'T00:00:00Z')) / 86_400_000)
  return Math.floor(diff / 7) + 1
}

/** ما ينتظر يدَ المالك: مسوّدةٌ لم تُعتمد، أو معتمَدةٌ بلا موعد. */
const waits = (c: ReviewCard): boolean => c.post !== null && (c.post.status === 'draft' || c.post.status === 'approved' || c.post.status === 'edited')

/**
 * الأسبوعُ المعروض: ما طُلب إن صحّ، ثمّ أسبوعُ اليوم إن كان في المدى، ثمّ أوّلُ أسبوعٍ فيه ما ينتظر، ثمّ الأوّل.
 * و`0` الخطّةُ كلُّها («all»).
 */
export function shownWeek(m: ReviewModel, asked: string | null | undefined, now: Date | undefined, zone: string | null = null): number {
  const weeks = Math.ceil(spanDays(m.plan.span ?? 'week') / 7)
  if (asked === 'all') return 0
  const n = Number(asked)
  if (asked !== null && asked !== undefined && Number.isInteger(n) && n >= 1 && n <= weeks) return n
  if (weeks === 1) return 1
  if (now !== undefined) {
    const today = weekOfDay(m.plan.week, todayKey(now, zone))
    if (today >= 1 && today <= weeks && m.cards.some((c) => weekOfDay(m.plan.week, c.item.day) === today)) return today
  }
  const first = m.cards.filter((c) => c.post === null || waits(c)).map((c) => weekOfDay(m.plan.week, c.item.day)).sort((a, b) => a - b)[0]
  return first !== undefined && first >= 1 && first <= weeks ? first : 1
}

/** أزرارُ الصورة على البطاقة (D-327): تُولَّد أو تُبدَّل أو تُترك — والتوليدُ نداءٌ قد يُدفع، فلمن يملك الإنفاق وحدَه. */
function imageActs(c: ReviewCard, m: ReviewModel, w: string): Html {
  if (c.post === null || c.item.kind === 'video' || c.post.status === 'published' || c.post.status === 'queued') return html``
  if (c.mediaMime !== null && c.mediaMime !== undefined && c.mediaMime.startsWith('video/')) return html``
  const back = html`<input type="hidden" name="back" value="plan"><input type="hidden" name="index" value="${String(c.index)}"><input type="hidden" name="w" value="${w}">`
  // ‏ونوعُ الصورة نوعُ منصّتها (D-329)، وما اختير له «بلا صورة» يُرسم بالنوع العامّ حين يُطلب بالزرّ
  const chosen = imageFor(m.plan.choices, c.item.platform)
  const style = html`<input type="hidden" name="style" value="${chosen === 'none' ? m.plan.choices.imageStyle : chosen}">`
  // ‏«من المكتبة» (D-334): صورةٌ سبق رسمُها أو رفعُها تُربط بهذا المنشور بلا كلفة — رابطٌ إلى الأصول في وجه الاختيار
  const lib = raw(button({ label: 'من المكتبة', size: 'sm', href: '/panel/assets?kind=image&post=' + encodeURIComponent(c.post.id) + '&index=' + String(c.index) + (w === '' ? '' : '&w=' + encodeURIComponent(w)) }))
  if (c.mediaId === null) {
    return maySpend()
      ? html`<div class="row gap-2 rv-img"><span class="hint">بدون صورة</span><span class="grow"></span>${lib}
          <form class="inline" method="POST" action="/panel/media/generate" data-busy="تُرسم الصورة…">${back}${style}<input type="hidden" name="id" value="${c.post.id}">${raw(button({ label: 'ولّد صورة', size: 'sm', type: 'submit' }))}</form></div>`
      : html`<div class="row gap-2 rv-img"><span class="hint">بدون صورة</span><span class="grow"></span>${lib}</div>`
  }
  return html`<div class="row gap-2 rv-img"><span class="hint">الصورة</span><span class="grow"></span>${lib}
      ${maySpend() ? html`<form class="inline" method="POST" action="/panel/media/regenerate" data-busy="تُرسم الصورة…">${back}${style}<input type="hidden" name="id" value="${c.post.id}"><input type="hidden" name="media" value="${c.mediaId}">${raw(button({ label: 'بدّلها', size: 'sm', type: 'submit' }))}</form>` : html``}
      <form class="inline" method="POST" action="/panel/media/reject">${back}<input type="hidden" name="id" value="${c.mediaId}">${raw(button({ label: 'بدون صورة', size: 'sm', type: 'submit' }))}</form></div>`
}

/** ‏اسمُ وجهة البطاقة (D-423): صفحةُ LinkedIn باسمها «LinkedIn · صفحة …»، وما عداها اسمُ منصّته. */
export function cardLabel(c: Pick<ReviewCard, 'item' | 'post'>): string {
  if (c.post?.page !== undefined) return 'LinkedIn · صفحة ' + (c.post.page)
  return platformLabel(c.item.platform as never)
}

function card(c: ReviewCard, m: ReviewModel, zone: string | null, view: ReviewView, w: string): Html {
  const planId = m.plan.id
  const local = c.item.time
  const st = c.post === null ? (c.failed !== undefined ? { tone: 'bad', text: 'تعذّرت كتابتُه' } : { tone: 'idle', text: 'تُكتب الآن' }) : face(c.post.status)
  const hidden = html`<input type="hidden" name="id" value="${planId}"><input type="hidden" name="index" value="${String(c.index)}"><input type="hidden" name="key" value="${c.key}"><input type="hidden" name="w" value="${w}">`
  const label = cardLabel(c)
  const status = c.post?.status ?? ''
  // ‏والموعدُ الذي جُدولت إليه يُقال في الشارة: قد يكون أرجحَ ساعات المنصّة لا ساعةَ البند
  const when = status === 'queued' && c.post?.scheduledAt !== null && c.post?.scheduledAt !== undefined ? stamp(c.post.scheduledAt, zone).slice(5, 16) : ''
  const preview = c.post === null
    ? html`<div class="pd-pending"><p class="m-0">${c.item.angle}</p><span class="hint">${c.failed !== undefined ? 'تعذّرت كتابتُه: ' + c.failed : 'صدى يكتبه الآن — يظهر هنا وحدَه.'}</span></div>`
    : raw(nativePost({
      platform: c.item.platform as never, id: c.post.id, author: { name: view.authors?.[c.item.platform] ?? view.orgName ?? 'خطّتي', kind: null },
      text: c.post.text, when: local,
      media: c.mediaId === null ? null : { id: c.mediaId, mime: c.mediaMime ?? 'image/png', composed: true, width: c.mediaWidth ?? null, height: c.mediaHeight ?? null, small: true },
      poster: null, metrics: null, variant: 'feed',
    }))
  const approve = c.post === null || (status !== 'draft' && status !== 'approved' && status !== 'edited')
    ? html``
    : html`<form class="inline" method="POST" action="/panel/plan/review/approve" data-busy="جار…">${hidden}<input type="hidden" name="post" value="${c.post.id}"><input type="hidden" name="back" value="feed">${raw(button({ label: status === 'draft' ? 'وافق' : 'جدوِل', variant: 'primary', size: 'sm', type: 'submit', icon: ICON.check }))}</form>`
  // ‏**الفحصُ نفسُه الذي يردّ الاعتماد** (D-436): مسوّدةٌ نصُّها أقصرُ من منشورٍ تُبرَز قبل «اعتمد المحدّد» لا بعده
  const short = c.post !== null && waits(c) ? textProblem(c.item.platform, c.post.text) : null
  const undo = c.post === null || status !== 'queued'
    ? html``
    : html`<form class="inline" method="POST" action="/panel/plan/review/undo" data-busy="جار…">${hidden}<input type="hidden" name="post" value="${c.post.id}">${raw(button({ label: 'تراجَع', size: 'sm', type: 'submit' }))}</form>`
  return html`<article class="card rv${short === null ? '' : ' is-bad'}" id="c-${String(c.index)}" data-gaps="${c.gaps.join(' ')}">
    <header class="rv-h">
      <label class="rv-sel"><input type="checkbox" name="sel" form="rv-bulk" value="${String(c.index)}|${c.key}|${c.post?.id ?? ''}" aria-label="حدّد بند ${label} ${local}"></label>
      <span class="pf-logo rv-pf" data-pf="${c.post?.page !== undefined ? 'linkedin-page' : c.item.platform}" aria-hidden="true">${raw(LOGOS[c.item.platform] ?? '')}</span>
      <b>${label}</b><bdi class="mono">${local}</bdi>
      <span class="grow"></span>
      <span class="st ${st.tone}">${st.text}</span>${when === '' ? html`` : html`<bdi class="mono">${when}</bdi>`}
    </header>
    <div class="rv-pv">${preview}</div>
    ${c.post === null || c.item.why === 'من خطّتك المرفوعة' ? html`` : html`<p class="hint m-0">${c.item.angle}</p>`}
    ${c.item.note === undefined ? html`` : html`<p class="hint m-0">ملاحظة: ${c.item.note}</p>`}
    ${c.gaps.includes('clash') ? html`<div class="row gap-2"><span class="chip">${GAP_LABEL.clash}</span></div>` : html``}${short === null ? html`` : html`<p class="rv-short m-0" role="note"><b>قصير</b> — ${short}. افتح البطاقة وأكمل نصَّها، ثمّ اعتمد.</p>`}
    ${clientSaid(view.verdicts?.get(c.key))}
    ${imageActs(c, m, w)}
    <div class="row gap-2 rv-acts">
      ${approve}${undo}
      ${c.post === null || status === 'published' ? html`` : html`<a class="btn btn-secondary btn-sm" href="/panel?open=${encodeURIComponent(c.post.id)}#ed" data-sheet="${String(c.index)}">عدّل</a>`}
      ${/*
        ‏**فعلٌ أوّلٌ ظاهر، والباقي في «أفعال أخرى»** (D-351 · رونق): كانت البطاقةُ ستّةَ أزرارٍ متساوية — اعتمد، وعدّل، وأخّر يومًا، وأسبوعًا،
        ‏وأزِل — فلا تقول العينُ أيّها الأهمّ. والتأخيرُ يقع بالسحب في التقويم أيضًا (D-330)، والإزالةُ حمراءُ في القائمة كما كانت في الصفّ
        ‏(مراجعة D-323: حوارُ التأكيد يقرأ الهدمَ من لونها).
      */''}
      ${status === 'published' ? html`` : raw(menu({ label: 'أفعال أخرى', variant: 'icon', size: 'sm', icon: ICON.more, items: [
        menuAction({ label: 'أخّر يومًا', action: '/panel/plan/review/delay', fields: { id: planId, index: String(c.index), key: c.key, w, days: '1' } }),
        menuAction({ label: 'أخّر أسبوعًا', action: '/panel/plan/review/delay', fields: { id: planId, index: String(c.index), key: c.key, w, days: '7' } }),
        menuAction({ label: 'أزِل', action: '/panel/plan/review/drop', danger: true, fields: { id: planId, index: String(c.index), key: c.key, w },
          confirm: 'أزِل ' + label + ' من هذا اليوم؟' + (c.post === null ? '' : status === 'queued' ? ' يُسحب موعدُ منشوره ويُرفض، ويبقى بكلفته.' : ' ومسوّدتُه تُرفض وتبقى بكلفتها.') }),
      ] }))}
    </div>
  </article>`
}

/** رأيُ العميل على البطاقة (D-353): وسمٌ بحاله، وملحوظتُه إن كتب. */
function clientSaid(v: { readonly verdict: 'approve' | 'changes'; readonly note: string } | undefined): Html {
  if (v === undefined) return html``
  return html`<div class="rv-client" data-verdict="${v.verdict}"><span class="st ${v.verdict === 'approve' ? 'ok' : 'warn'}">${v.verdict === 'approve' ? 'العميل: موافق' : 'العميل: يطلب تعديلًا'}</span>${v.note === '' ? html`` : html`<q>${v.note}</q>`}</div>`
}

/** «شارك مع العميل» (D-353): رابطٌ يُنشأ ويُعرض مرّةً، أو حالُ الرابط النافذ وإلغاؤه. */
const shareBtn = btnClass('secondary', 'sm')
/**
 * **رابطُ العميل الذي يُعرض مرّةً** (D-436): حقلٌ للقراءة وحدها يُحدَّد كلُّه بلمسة، و«انسخ الرابط» (الحافظة) و«شارك»
 * (`navigator.share`) زرّان يظهران حين يقدر المتصفّح. وبلا سكربتٍ الحقلُ نفسُه يُنسخ باليد. ولا يُطفأ وحدَه: لا يُستعاد.
 */
export function shareLinkBox(text: string, url: string): string {
  return cardBox({ title: text, titleId: 'rv-link-t', attrs: 'aria-labelledby="rv-link-t"', body: html`<div class="row gap-2 rv-link">
    ${raw(field({ id: 'rv-link-u', label: 'رابطُ العميل', hint: 'يرى به العميلُ منشوراتِ هذه الخطّة ويقول رأيه، ولا ينشر ولا يعتمد.',
      control: '<input type="url" id="rv-link-u" class="mono" dir="ltr" readonly value="' + escapeHtml(url) + '">' }))}
    ${raw(button({ label: 'انسخ الرابط', variant: 'primary', size: 'sm', attrs: 'data-copy="rv-link-u"' }))}
    ${raw(button({ label: 'شارك', size: 'sm', attrs: 'data-share="rv-link-u" hidden' }))}
    <a class="${shareBtn}" href="${whatsappHref(url)}" target="_blank" rel="noopener noreferrer">أرسل عبر واتساب</a></div>`.value })
}

/** «أرسل عبر واتساب» (D-453): رابطُ `wa.me` برسالةٍ قصيرةٍ ورابطِ المراجعة — يعمل بلا سكربت، ويختار المالكُ المحادثةَ هناك. */
export function whatsappHref(url: string): string {
  return 'https://wa.me/?text=' + encodeURIComponent('السلام عليكم، هذه منشوراتُ الخطّة للمراجعة — قل «موافق» أو «أطلب تعديلًا» على كلٍّ منها:\n' + url)
}

/** سكربتُ «شارك» — و«انسخ الرابط» بـ`COPY_SCRIPT` العامّ (الحافظةُ ثمّ التحديد). يُرسَل مع الصفحة التي فيها الرابطُ وحدَها، لا مع كلّ مراجعة. */
export const SHARE_LINK_SCRIPT = `(function(){var u=document.getElementById('rv-link-u'), sh=document.querySelector('[data-share]'); if(!u)return;
  u.onfocus=function(){u.select();};
  if(navigator.share){sh.hidden=false; sh.onclick=function(){navigator.share({url:u.value}).catch(function(){});};}})();`

function shareBox(m: ReviewModel, view: ReviewView): Html {
  const s = view.share ?? { count: 0, until: null }
  const said = view.verdicts === undefined ? 0 : [...view.verdicts.values()].length
  const changes = view.verdicts === undefined ? 0 : [...view.verdicts.values()].filter((v) => v.verdict === 'changes').length
  // ‏فعلٌ ثانويٌّ بأيقونة المشاركة (§6.2) لا طيّةٌ بعرض الصفحة: الطيُّ نفسُه «details» فيعمل بلا سكربت
  return html`<details class="rv-share"><summary class="${shareBtn}">${raw(ICON.share)}<span>شارك مع العميل${s.count > 0 ? ' · رابطٌ نافذ' : ''}${said > 0 ? ' · قال رأيه في ' + AR(said) + (changes > 0 ? '، ويطلب تعديلَ ' + AR(changes) : '') : ''}</span></summary>
    <p class="hint">يرى به العميلُ منشوراتِ الخطّة ويقول في كلٍّ «موافق» أو «أطلب تعديلًا». لا ينشر ولا يعتمد، وينتهي بعد 14 يومًا أو بخطّةٍ أحدث.</p>
    <div class="row gap-2">
      <form class="inline" method="POST" action="/panel/plan/share" data-busy="جار…"><input type="hidden" name="id" value="${m.plan.id}">
        ${raw(button({ label: s.count > 0 ? 'أنشئ رابطًا آخر' : 'أنشئ رابطَ العميل', variant: s.count > 0 ? 'secondary' : 'primary', type: 'submit', size: 'sm' }))}</form>
      ${s.count === 0 ? html`` : html`<span class="hint">نافذٌ حتّى ${dayLabel((s.until ?? '').slice(0, 10))}</span>
      <form class="inline" method="POST" action="/panel/plan/share/revoke" data-busy="جار…" data-confirm="يتوقّف كلُّ رابطٍ أُرسل للعميل عن العمل. أتابع؟"><input type="hidden" name="id" value="${m.plan.id}">
        ${raw(button({ label: 'ألغِ الروابط', variant: 'danger', type: 'submit', size: 'sm' }))}</form>`}
    </div></details>`
}

/**
 * تقويمُ الخطّة: كلُّ يومٍ بشعارات منصّاته وعددِ بنوده. و`hrefOf` يقول إلى أين يذهب اليوم — المراجعةُ إلى أسبوعه، والعرضُ إلى
 * موضعه في الصفحة. **واللونُ لا يقول وحدَه**: ما ينتظر يُكتب في اسم الرابط ويُعلَّم بإطارٍ متقطّع.
 */
export function calendar(m: ReviewModel, hrefOf: (day: string) => string = (day) => '#d-' + day, board?: {
  readonly zone: string | null; readonly cardHref: (c: ReviewCard) => string
  /** ‏(D-456) اليومُ الفارغُ يحمل «+» هادئًا إلى «أضف منشورًا» بيومه — رابطٌ يعمل بلا سكربت. */
  readonly addHref?: ((day: string) => string) | undefined
  /** ‏(D-456) منظارُ الأسبوع: من أوّل يومٍ فيه سبعةُ أيّام — وبلا قيمةٍ الشهرُ كلُّه. */
  readonly from?: string | undefined
  /** ‏(D-458) التصفية: تُخفي المصغَّراتِ وحدَها — والعددُ و«تنتظر» و«+» من الخطّة كلِّها، فلا يُقال يومٌ مشغولٌ فارغًا. */
  readonly kept?: ((c: ReviewCard) => boolean) | undefined
}, now: Date = new Date()): Html {
  const start = board?.from ?? m.plan.week
  // ‏«اليوم» بمنطقة المالك (D-401): اللوحةُ تحملها؛ ووثيقةُ الخطّة بلا منطقةٍ فبالاحتياط (الرياض · D-201) كسائر الواجهة
  const today = todayKey(now, board?.zone ?? null)
  const cur = (day: string): string => day === today ? ' aria-current="date"' : ''
  const days = board?.from === undefined ? spanDays(m.plan.span ?? 'week') : 7
  const byDay = new Map<string, ReviewCard[]>()
  for (const c of m.cards) byDay.set(c.item.day, [...(byDay.get(c.item.day) ?? []), c])
  const cells: Html[] = []
  // ‏**الأسبوعُ يبدأ من أوّل أيّام الخطّة** (D-436): رأسُ الأيّام يدور إليه، فلا خاناتٍ فارغةً قبل البداية
  const lead = new Date(start + 'T12:00:00Z').getUTCDay()
  for (let i = 0; i < days; i += 1) {
    const day = shift(start, i)
    const cards = (byDay.get(day) ?? []).sort((a, b) => a.item.time.localeCompare(b.item.time))
    const n = cards.length
    if (n === 0) {
      // ‏وفي اللوحة: اليومُ الفارغُ هدفُ إفلاتٍ أيضًا (D-330)، فيحمل تاريخَه
      cells.push(board === undefined
        ? html`<span class="rv-cd"${raw(cur(day) === '' ? ' aria-hidden="true"' : cur(day))}><b>${dayLabel(day, 'short')}</b></span>`
        : html`<div class="rv-cd is-day" data-day="${day}"${raw(cur(day))}><b aria-hidden="true">${dayLabel(day, 'short')}</b>${board.addHref === undefined ? '' : html`<a class="rv-cd-add" href="${board.addHref(day)}" aria-label="أضف منشورًا يوم ${dayLabel(day)}">+</a>`}</div>`)
      continue
    }
    const open = cards.filter((c) => c.post === null || waits(c)).length
    const platforms = [...new Set(cards.map((c) => c.item.platform))]
    const shownCards = board?.kept === undefined ? cards : cards.filter(board.kept)
    const hid = n - shownCards.length
    const said = html`<span>${AR(n)}<i class="vh"> ${n === 1 ? 'منشور' : 'منشورات'}${open > 0 ? '، ' + AR(open) + ' تنتظر' : '، كلُّها مجدولة'}${hid > 0 ? '، ' + AR(hid) + ' مخفيّة بالتصفية' : ''}</i></span>`
    if (board === undefined) {
      // ‏والاسمُ ممّا يُرى (WCAG 2.5.3): رقمُ اليوم والعددُ نصٌّ ظاهر، وما يشرحهما نصٌّ لقارئ الشاشة بينهما — لا `aria-label` يحجبهما
      cells.push(html`<a class="rv-cd is-on${open > 0 ? ' is-wait' : ''}" href="${hrefOf(day)}"${raw(cur(day))}><b>${dayLabel(day, 'short')}</b>
      ${cards.some((c) => c.mediaId !== null) ? html`<span class="rv-cth" aria-hidden="true">${cards.filter((c) => c.mediaId !== null).slice(0, 2).map((c) => html`<img src="/panel/media/${encodeURIComponent(c.mediaId ?? '')}?w=96" alt="" width="40" height="40" loading="lazy">`)}</span>` : html``}<span class="rv-dots" aria-hidden="true">${platforms.map((p) => html`<span class="rv-pfc rv-pf" data-pf="${p}">${raw(LOGOS[p] ?? '')}<i>${AR(cards.filter((c) => c.item.platform === p).length)}</i></span>`)}</span>${said}</a>`)
      continue
    }
    /*
     * ‏**لوحةُ الشهر** (D-330): اليومُ بمصغَّرات منشوراته — صورتُها وشعارُ منصّتها وساعتُها وحالُها — لا نقطةٌ وعدد. المصغَّرةُ رابطٌ
     * ‏إلى بطاقتها في أسبوعها (فتعمل بلا سكربت)، والسكربتُ يفتح بها لوحَ البطاقة ويسحبها إلى يومٍ آخر. وما نُشر لا يُسحب.
     */
    cells.push(html`<div class="rv-cd is-on is-day${open > 0 ? ' is-wait' : ''}" data-day="${day}"${raw(cur(day))}>
      <a class="rv-cd-h" href="${hrefOf(day)}"><b>${dayLabel(day, 'short')}</b><span class="rv-cd-w" aria-hidden="true">${WEEKDAYS[new Date(day + 'T12:00:00Z').getUTCDay()]}</span>${said}</a>
      ${hid > 0 && shownCards.length === 0 ? html`<span class="ago" aria-hidden="true">مخفيّة بالتصفية</span>` : html``}${shownCards.map((c) => {
        const st = c.post === null ? (c.failed !== undefined ? 'bad' : 'writing') : waits(c) ? 'wait' : c.post.status === 'published' ? 'done' : c.post.status === 'failed' ? 'bad' : 'set'
        const movable = c.post === null || c.post.status !== 'published'
        return html`<a class="rv-mini" href="${board.cardHref(c)}" data-sheet="${String(c.index)}" data-st="${st}"${movable ? raw(' draggable="true" data-move="' + String(c.index) + '"') : ''} data-key="${c.key}">
          ${/* ‏ولا مصغَّرةَ صورةٍ في خانة اليوم (§6.2): ‏28px لا تُقرأ، وصورةٌ لم تصل كانت أيقونةَ صورةٍ مكسورة. الشعارُ والشريطُ بلون المنصّة يقولانها */''}
          <i class="pf-stripe" data-pf="${c.item.platform}" aria-hidden="true"></i><span class="pf-logo rv-pf rv-dot" data-pf="${c.item.platform}" aria-hidden="true">${raw(LOGOS[c.item.platform] ?? '')}</span>
          <bdi class="mono">${c.item.time}</bdi><span class="vh">${platformLabel(c.item.platform as never)}، </span><span class="rv-st">${ST_WORD[st]}</span><span class="rv-mini-t" aria-hidden="true">${firstWords(c.post === null ? c.item.angle : c.post.text)}</span></a>`
      })}
    </div>`)
  }
  return html`<nav class="rv-cal${board === undefined ? '' : ' is-board'}" aria-label="أيّام الخطّة">${WEEKDAYS.slice(lead).concat(WEEKDAYS.slice(0, lead)).map((d) => html`<span class="rv-wd" aria-hidden="true">${d}</span>`)}${cells}</nav>`
}

function gapsBar(m: ReviewModel): Html {
  const order: Gap[] = ['unwritten', 'pending', 'no_image', 'clash']
  const present = order.filter((g) => m.gaps[g] > 0)
  if (present.length === 0) return html`<p class="rv-ok m-0" role="status"><b>لا ينقص شيء</b> — كلُّ ما في الخطّة معتمَد.</p>`
  return html`<div class="row gap-2 rv-gaps" role="status"><b>ما ينقص:</b>${present.map((g) => {
    const first = m.cards.find((c) => c.gaps.includes(g))
    const wk = first === undefined ? 1 : weekOfDay(m.plan.week, first.item.day)
    return html`<a class="chip" href="?w=${String(wk)}#c-${String(first?.index ?? 0)}">${AR(m.gaps[g])} ${GAP_LABEL[g]}</a>`
  })}</div>`
}

/** شريطُ الأسابيع: رابطٌ لكلّ أسبوعٍ بمداه وما ينتظر فيه، و«الكلّ». ولا شريطَ لخطّة أسبوعٍ واحد. */
const scopeName = (m: ReviewModel, shown: number): string => shown === 0 ? 'الخطّة' : weeksOf(m) === 1 ? 'الأسبوع' : 'الأسبوع ' + AR(shown)

function weekTabs(m: ReviewModel, shown: number, q = ''): Html {
  const weeks = Math.ceil(spanDays(m.plan.span ?? 'week') / 7)
  if (weeks <= 1) return html``
  const tabs: Html[] = []
  for (let w = 1; w <= weeks; w += 1) {
    const from = shift(m.plan.week, (w - 1) * 7)
    const inWeek = m.cards.filter((c) => weekOfDay(m.plan.week, c.item.day) === w)
    const open = inWeek.filter((c) => c.post === null || waits(c)).length
    tabs.push(html`<a class="rv-wk${w === shown ? ' is-on' : ''}" href="?w=${String(w)}${q}"${w === shown ? raw(' aria-current="page"') : ''}><b>الأسبوع ${AR(w)}</b>
      <span class="ago">${dayLabel(from, 'short')}–${dayLabel(shift(from, 6), 'short')} · ${AR(inWeek.length)} ${open > 0 ? html`· <em>${AR(open)} تنتظر</em>` : ''}</span></a>`)
  }
  tabs.push(html`<a class="rv-wk${shown === 0 ? ' is-on' : ''}" href="?w=all${q}"${shown === 0 ? raw(' aria-current="page"') : ''}><b>الكلّ</b><span class="ago">${counted(m.cards.length, NOUNS.post)}</span></a>`)
  return html`<nav class="rv-weeks" aria-label="أسابيع الخطّة">${tabs}</nav>`
}

const firstDayOf = (m: ReviewModel, shown: number): string => shown === 0 ? m.plan.week : shift(m.plan.week, (shown - 1) * 7)

/**
 * **شريطُ التصفية** (D-436): نموذجُ GET بـ«تنتظر» أو «العميلُ موافق» أو منصّة — يعمل بلا سكربت. والمنظارُ روابطُ تعمل فعلًا:
 * الشهرُ «الكلّ» (`?w=all`)، والأسبوعُ شريطُ الأسابيع (`?w=N`)، واليومُ خانتُه في التقويم (`?d=`) ومعه رابطُ العودة إلى أسبوعه. و«حدّد كلّ الظاهر» في شريط الجملة يحدّد ما بقي بعد التصفية.
 */
function filterBar(m: ReviewModel, w: string, day: string | null, fl: NonNullable<ReviewView['filter']>, wk: boolean): Html {
  const opts: [string, string][] = [['', 'الكلّ'], ['wait', 'تنتظر'], ['client', 'العميلُ موافق'],
    ...[...new Set(m.cards.map((c) => c.item.platform))].map((p): [string, string] => [p, platformLabel(p as never)])]
  return html`<form method="GET" class="rv-filter"><input type="hidden" name="w" value="${w}">${wk ? html`<input type="hidden" name="cal" value="week">` : ''}${day === null ? html`` : html`<input type="hidden" name="d" value="${day}"><a href="?w=${String(weekOfDay(m.plan.week, day))}${fl.only === null || fl.only === undefined || fl.only === '' ? '' : '&only=' + encodeURIComponent(fl.only)}">${dayLabel(day, 'short')} وحدَه · اعرض أسبوعه</a>`}
    <select name="only" aria-label="صفِّ">${opts.map(([v, l]) => html`<option value="${v}"${(fl.only ?? '') === v ? raw(' selected') : ''}>${l}</option>`)}</select>
    ${raw(button({ label: 'صفِّ', variant: 'secondary', size: 'sm', type: 'submit' }))}</form>`
}

/**
 * **أفعالُ الخطّة كلِّها في مكانٍ واحد** (طلبُ المالك 2026-11-15: «لا أجد طريقةً لتعديل الخطّة أو إلغائها أو إكمالها»):
 * المتابعة، والعرضُ للطباعة، وإعادةُ البناء، والإلغاء — قائمةٌ ثانويّة بجانب المنظار، والأوّليُّ في الشاشة يبقى «اعتمد».
 * والإلغاءُ نموذجٌ بلا سكربت (D-328) بتأكيدٍ يقول ما يقع، ولا يمسّ ما جُدول (يُسحب من «المنشورات» إن أراد المالك).
 */
function planActions(m: ReviewModel): Html {
  const scheduled = m.cards.filter((c) => c.post !== null && (c.post.status === 'queued' || c.post.status === 'published')).length
  const drafts = m.cards.filter((c) => c.post !== null && (c.post.status === 'draft' || c.post.status === 'approved')).length
  const keep = scheduled === 0 ? '' : '، ويبقى المجدولُ (' + AR(scheduled) + ') في موعده.'
  // ‏«⋯» (§6.2): أفعالُ الخطّة كلِّها نادرةٌ ولا تنافس «اعتمد» — زرُّ أيقونةٍ اسمُه «أفعال الخطّة»
  return html`${raw(menu({ label: 'أفعال الخطّة', variant: 'icon', size: 'sm', icon: ICON.more, items: [
    // ‏ولا «جدول النشر» هنا (D-451): هو في الرافدة بجوار «الخطّة» دائمًا، وبندٌ ثانٍ له في القائمة تكرار
    menuItem({ label: 'اعرض واطبع', href: '/panel/plan/view' }),
    menuItem({ label: 'أعد بناء الخطّة', href: '/panel/plan/new' }),
    menuAction({ label: 'ألغِ الخطّة', action: '/panel/plan/cancel', fields: { id: m.plan.id }, danger: true,
      confirm: 'ألغِ الخطّة؟ تُرفض مسوّداتُها (' + AR(drafts) + ')' + keep }),
  ] }))}`
}

export function planReviewScreen(m: ReviewModel, zone: string | null, view: ReviewView = {}): string {
  const span = SPAN_LABEL[m.plan.span ?? 'week']
  const end = shift(m.plan.week, spanDays(m.plan.span ?? 'week') - 1)
  const fl = view.filter ?? {}
  const wk = view.cal === 'week' && weeksOf(m) > 1
  const calQ = wk ? '&cal=week' : ''
  const oneDay = fl.day !== null && fl.day !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(fl.day) ? fl.day : null
  // ‏ويومٌ وحدَه (`?d=`) يقع في أسبوعه: شريطُ الأسابيع يعلّمه
  const shown = shownWeek(m, view.week ?? (oneDay === null ? 'all' : String(weekOfDay(m.plan.week, oneDay))), view.now, zone)
  const w = shown === 0 ? 'all' : String(shown)
  // ‏**«غير مثبَّت» شريطٌ يُفعل به** (D-447): الشارةُ كانت تقول الحالَ ولا تدلّ على ما بعده، فصارت سطرَ `.notice` فيه «قارن»
  // ‏إلى الإصدارات المحفوظة (D-448: الطيّةُ مفتوحةٌ ما دام غيرَ مثبَّت، فالرابطُ لا يقع على ملخّصٍ مغلق). ولا زرَّ تثبيتٍ هنا: الاعتمادُ يجدول (D-327) و«ثبّت» خرج من هذه الشاشة عمدًا
  const unpinned = m.lockedAt === null && m.versions.length > 0
    ? html`<p class="hint m-0 rv-ver">الإصدار ${AR(m.version)} عُدّل ولم يُثبَّت · <a href="#rv-versions">الإصدارات</a></p>`
    : html``
  // ‏بلا لصيقةٍ فوق العنوان (§8 «رأسٌ واحد بلا روابط رجوع»): «المنشورات» فوق «خطّةُ النشر» كانت فتاتَ خبزٍ في ثوبٍ آخر، والموضعُ في الرافدة
  const head = pageHead('', 'خطّةُ النشر', span + ' · ' + dayLabel(m.plan.week) + ' – ' + dayLabel(end))
  const written = m.cards.filter((c) => c.post !== null).length
  // ‏ما تعذّر لا يُنتظر (PL-23): يُقال سببُه ومعه «أعد كتابة ما تعذّر»، والصفحةُ لا تتحدّث له
  const failed = m.cards.filter((c) => c.post === null && c.failed !== undefined)
  const inFlight = m.cards.length - written - failed.length
  const settled = m.cards.filter((c) => c.post !== null && (c.post.status === 'queued' || c.post.status === 'published')).length
  // ‏ما يُكتب أو يُرسم الآن: الصفحةُ تعيد تحميلَ نفسها ما دام شيءٌ في الطريق (السكربتُ يقرأ `data-live`)
  const live = inFlight > 0 ? 'write' : m.gaps.no_image > 0 ? 'image' : ''
  // ‏**شريطُ تقدّمٍ أصليّ** (D-447): `<progress>` بتسميةٍ ظاهرة وعدد، و«حدّث» رابطٌ إلى الشاشة نفسِها يعمل بلا سكربت؛
  // ‏والسكربتُ يُعلن تبدّلَ العدد في منطقةٍ مهذّبة (`aria-live`) لا تُنشأ إلّا به
  const progress = html`<div class="rv-progress">
      <div class="rv-prog-h"><label for="rv-prog">جاهز للنشر:</label><span data-prog>${AR(settled)} من ${AR(m.cards.length)}</span><a class="rv-refresh" href="">حدّث</a></div>
      <progress class="rv-prog" id="rv-prog" max="${String(Math.max(1, m.cards.length))}" value="${String(settled)}"></progress>
      <span class="hint">${inFlight > 0
        ? 'صدى يكتب الباقي الآن.'
        : failed.length > 0
        ? 'تعذّرت كتابةُ ' + AR(failed.length) + ': ' + failed[0]!.failed!
        : m.gaps.pending > 0 ? AR(m.gaps.pending) + ' تنتظر اعتمادك' : ''}</span>
      ${(view.seatedIdeas ?? 0) > 0 && maySpend() ? html`<form class="inline" method="POST" action="/panel/plan/review/write-seated" data-busy="تُكتب…"><input type="hidden" name="id" value="${m.plan.id}">${raw(button({ label: 'اكتبها من أفكارها بقواعد الإرشادات (' + AR(view.seatedIdeas ?? 0) + ' نداءً مدفوعًا)', variant: 'secondary', size: 'sm', type: 'submit' }))}</form>` : html``}
      ${inFlight === 0 && failed.length > 0 ? html`<form class="inline" method="POST" action="/panel/plan/review/redraft"><input type="hidden" name="id" value="${m.plan.id}">${raw(button({ label: 'أعد كتابة ما تعذّر (' + AR(failed.length) + ')', variant: 'secondary', size: 'sm', type: 'submit' }))}</form>` : html``}</div>`
  const kept = (c: ReviewCard): boolean => fl.only === 'wait' ? c.post === null || waits(c) : fl.only === 'set' ? c.post?.status === 'queued'
      : fl.only === 'done' ? c.post?.status === 'published' : fl.only === 'client' ? view.verdicts?.get(c.key)?.verdict === 'approve'
      : fl.only === null || fl.only === undefined || fl.only === '' || c.item.platform === fl.only
  const visible = [...m.cards]
    .filter((c) => oneDay !== null ? c.item.day === oneDay : shown === 0 || weekOfDay(m.plan.week, c.item.day) === shown)
    .filter(kept)
    .sort((a, b) => (a.item.day + a.item.time).localeCompare(b.item.day + b.item.time))
  const byDay = new Map<string, ReviewCard[]>()
  for (const c of visible) byDay.set(c.item.day, [...(byDay.get(c.item.day) ?? []), c])
  const list = byDay.size === 0
    ? html`<p class="hint" role="status">لا منشورَ في هذا الأسبوع — اختر أسبوعًا آخر من الشريط.</p>`
    : [...byDay.entries()].map(([day, cards]) => html`<section class="rv-day" aria-labelledby="d-${day}">
      <h2 class="rv-dh" id="d-${day}">${dayHeading(dayLabel(day), cards.length)}</h2>
      <div class="rv-cards">${cards.map((c) => card(c, m, zone, view, w))}</div></section>`)
  // ‏عرضُ القائمة (D-337): المعروضُ نفسُه جدولًا مضغوطًا — يومٌ وساعةٌ ومنصّةٌ وحالٌ وأوّلُ النصّ، والصفُّ يفتح لوحَ بطاقته.
  // ‏تبديلُ المنظار بالسكربت وحدَه (D-328)، وبلا سكربتٍ البطاقاتُ كما هي والجدولُ مخفيّ
  const rows = visible.map((c) => {
    const st = c.post === null ? (c.failed !== undefined ? { tone: 'bad', text: 'تعذّرت كتابتُه' } : { tone: 'idle', text: 'تُكتب الآن' }) : face(c.post.status)
    const text = c.post === null ? c.item.angle : c.post.text.replace(/\s+/g, ' ').trim()
    return html`<tr><td><span>${dayLabel(c.item.day, 'short')}</span> <bdi dir="ltr" class="mono">${c.item.time}</bdi></td>
      <td><span class="pf-logo rv-pf rv-dot" data-pf="${c.item.platform}" aria-hidden="true">${raw(LOGOS[c.item.platform] ?? '')}</span> ${platformLabel(c.item.platform as never)}</td><td><span class="st ${st.tone}">${st.text}</span></td>
      <td><a class="rv-row" href="#c-${String(c.index)}" data-sheet="${String(c.index)}">${c.mediaId === null ? html`` : html`<img class="rv-th" src="/panel/media/${encodeURIComponent(c.mediaId)}?w=128" alt="" width="48" height="48" loading="lazy">`}<span class="rv-row-t">${text.length > 160 ? text.slice(0, 160) + '…' : text}</span></a></td>
      <td>${c.post !== null && c.post.status === 'draft' ? html`<form class="inline" method="POST" action="/panel/plan/review/approve" data-busy="جار…"><input type="hidden" name="id" value="${m.plan.id}"><input type="hidden" name="index" value="${String(c.index)}"><input type="hidden" name="key" value="${c.key}"><input type="hidden" name="w" value="${w}"><input type="hidden" name="post" value="${c.post.id}">${raw(button({ label: 'وافق', variant: 'secondary', size: 'sm', type: 'submit', icon: ICON.check }))}</form>` : html``}</td></tr>`
  })
  const table = visible.length === 0 ? html`` : html`<div class="scroll rv-list"><table><caption class="vh">منشوراتُ ${scopeName(m, shown)} قائمةً</caption>
      <thead><tr><th scope="col">الموعد</th><th scope="col">المنصّة</th><th scope="col">الحال</th><th scope="col">المنشور</th><th scope="col"><span class="vh">الفعل</span></th></tr></thead><tbody>${rows}</tbody></table></div>`
  // ‏مقطعٌ (segmented · §6.2) لا زرّان متساويان: اختيارٌ واحدٌ من اثنين، بلغة «الاختيار» في D-189
  const toggle = html`<span class="rv-vw" hidden>${raw(segmented('طريقة العرض', 'view', [{ value: 'cards', label: 'بطاقات', pressed: true }, { value: 'list', label: 'قائمة' }]))}</span>`
  // ‏**شريطُ الأقسام مرّةً واحدة** (D-436): كانت «صفحاتُ الخطّة» (الخطّة · عرض للطباعة · خطّة جديدة) شريطًا ثانيًا يكرّر الرافدةَ
  // ‏وقائمةَ «أفعال الخطّة» التي فيها الرابطان نفسُهما — فبقيت القائمةُ وحدَها
  const versions = m.versions.length === 0 ? html`` : html`<details class="fold mt-4" id="rv-versions"${m.lockedAt === null ? ' open' : ''}><summary><span>الإصدارات المحفوظة (${AR(m.versions.length)})</span></summary>
      <ul class="plain">${m.versions.map((v) => html`<li>الإصدار ${AR(v.version)} — ثُبّت ${stamp(v.lockedAt, zone)}، ${counted(v.items, NOUNS.item)}، جُدول منها ${AR(v.scheduled)}${v.lockedBy === null ? '' : ' · ' + v.lockedBy}</li>`)}</ul></details>`
  // ‏«اعتمد الأسبوع»: مسوّداتُ المعروض كلُّها بنموذج الجملة نفسِه — لا طريقَ ثانيًا حول فحص الاعتماد
  const weekDrafts = visible.filter((c) => c.post !== null && c.post.status === 'draft')
  const allDrafts = m.gaps.pending
  const scope = scopeName(m, shown)
  // ‏زرٌّ واحدٌ في الذيل (D-387): «اعتمد الأسبوع» يعتمد ويجدول في المواعيد، ويعود إلى جدول النشر (`back=feed`). وكان بجواره
  // ‏«اعتمد الخطّة كاملة» ثانيًا؛ فصار في رأس جدول النشر «اعتمد كلّ ما ينتظر» وحدَه
  const approveWeek = weekDrafts.length === 0 ? html`` : html`<form class="inline" method="POST" action="/panel/plan/review/bulk" data-busy="جار الاعتماد…" data-away
      data-confirm="${'وافق على ' + counted(weekDrafts.length, NOUNS.post, 'acc') + ' وجدوِلها في مواعيدها؟ تُنشر بعدها وحدَها.'}">
      <input type="hidden" name="id" value="${m.plan.id}"><input type="hidden" name="w" value="${w}"><input type="hidden" name="back" value="feed">
      ${weekDrafts.map((c) => html`<input type="hidden" name="sel" value="${String(c.index)}|${c.key}|${c.post?.id ?? ''}">`)}
      ${raw(button({ label: 'اعتمد ' + scope + ' (' + AR(weekDrafts.length) + ')', variant: 'primary', type: 'submit', name: 'do', value: 'approve', icon: ICON.check }))}</form>`
  const rest = allDrafts <= weekDrafts.length ? html`` : html`<span class="hint">و${AR(allDrafts - weekDrafts.length)} في أسابيعَ أخرى — كلُّها في جدول النشر</span>`
  // ‏«أضف منشورًا» (D-336): يومٌ من المعروض، ومنصّةٌ من قنوات الخطّة، وساعةٌ بتوقيت المالك، وجملةٌ تقول ما يقوله — نموذجٌ إلى مساره
  const channels = [...new Set([...m.plan.choices.channels, ...m.cards.map((c) => c.item.platform)])]
  const firstDay = firstDayOf(m, shown)
  const lastDay = shown === 0 ? end : [shift(firstDay, 6), end].sort()[0]!
  const today = todayKey(view.now ?? new Date(), zone)
  const asked = view.add ?? ''
  const addDay = asked >= firstDay && asked <= lastDay ? asked : today >= firstDay && today <= lastDay ? today : firstDay
  const add = channels.length === 0 ? html`` : html`<details class="fold rv-add" id="rv-add"${asked === addDay ? ' open' : ''}><summary><span>أضف منشورًا إلى ${scope}</span></summary>
      <form method="POST" action="/panel/plan/review/add" class="rv-add-f" data-busy="يُضاف…">
        <input type="hidden" name="id" value="${m.plan.id}"><input type="hidden" name="w" value="${w}">
        ${raw(field({ id: 'rv-add-angle', label: 'ما يقوله المنشور', hint: 'جملةٌ واحدة — صدى يكتب المنشورَ منها ومن مصادر الخطّة.', control: html`<input type="text" id="rv-add-angle" name="angle" maxlength="200" required>`.value }))}
        <div class="row">
          ${raw(field({ id: 'rv-add-p', label: 'المنصّة', control: html`<select id="rv-add-p" name="platform">${channels.map((p) => html`<option value="${p}">${platformLabel(p as never)}</option>`)}</select>`.value }))}
          ${raw(field({ id: 'rv-add-day', label: 'اليوم', control: html`<input type="date" id="rv-add-day" name="day" value="${addDay}" min="${firstDay}" max="${lastDay}" dir="ltr" required>`.value }))}
          ${raw(field({ id: 'rv-add-time', label: 'الساعة بتوقيتك', control: html`<input type="time" id="rv-add-time" name="time" value="09:00" dir="ltr" required>`.value }))}
          ${raw(button({ label: 'أضف واكتبه', variant: 'primary', type: 'submit' }))}
        </div>
      </form></details>`
  /*
   * ‏**زرُّ سطر الحالة الأوّليّ** (§6.2): «تابع الكتابة» إلى أوّل بندٍ يحتاج يدَ المالك — لم يُكتب، أو كُتب وينتظر قرارَه — في أسبوعه.
   * ‏رابطٌ لا نموذج: الكتابةُ تجري وحدَها، والمالكُ يتابع من حيث وقفت. وحين لا شيء ينتظر لا زرّ: الحالُ تقول ذلك
   */
  const due = [...m.cards].filter((c) => (c.post === null && c.failed === undefined) || waits(c))
    .sort((a, b) => (a.item.day + a.item.time).localeCompare(b.item.day + b.item.time))[0]
  const next = due === undefined ? html`` : raw(button({ label: 'تابع الكتابة', variant: 'primary', size: 'sm', href: '?w=' + String(weekOfDay(m.plan.week, due.item.day)) + '#c-' + String(due.index) }))
  // ‏**اليومُ في التقويم يفتح يومَه وحدَه** (D-436 · منظارُ اليوم): الأسبوعُ من شريط الأسابيع، والشهرُ «الكلّ»
  const keep = fl.only === null || fl.only === undefined || fl.only === '' ? '' : '&only=' + encodeURIComponent(fl.only)
  const weekHref = (day: string): string => '?d=' + day + keep + calQ + '#d-' + day
  /*
   * ‏**منظارُ التقويم** (D-456): الشهرُ شبكةً كاملة، أو الأسبوعُ المعروضُ وحدَه — رابطان (`?cal=`) يعملان بلا سكربت، ويحفظان الأسبوعَ والتصفية.
   * ‏ولا منظارَ لخطّة أسبوعٍ واحد: الشهرُ هو الأسبوع
   */
  const calToggle = weeksOf(m) <= 1 ? html`` : html`<nav class="rv-calv" aria-label="منظار التقويم">${(['month', 'week'] as const).map((v) => html`<a href="?w=${w}${keep}${v === 'week' ? '&cal=week' : ''}"${(v === 'week') === wk ? raw(' aria-current="page"') : ''}>${v === 'week' ? 'الأسبوع' : 'الشهر'}</a>`)}</nav>`
  /*
   * ‏**الصفحةُ تقويمٌ ولوح** (D-505): سطرُ حالٍ واحد وزرٌّ أوّليٌّ واحد، ثمّ مرشّحٌ واحد، ثمّ التقويم. المنشورُ يُفتح في لوحه بشكل منصّته.
   * ‏والقائمةُ تحت التقويم جدولًا مضغوطًا، والبطاقاتُ والتحديدُ بالجملة في طيّةٍ لمن أرادها.
   */
  const waiting = m.gaps.pending
  const approveAll = waiting === 0 ? html`` : html`<form class="inline" method="POST" action="/panel/plan/review/bulk" data-busy="جار الاعتماد…" data-away
      data-confirm="${'اعتمد ' + counted(waiting, NOUNS.post, 'acc') + ' وجدوِلها في مواعيدها؟ تُنشر بعدها وحدَها.'}">
      <input type="hidden" name="id" value="${m.plan.id}"><input type="hidden" name="w" value="all"><input type="hidden" name="back" value="feed">
      ${m.cards.filter((c) => c.post !== null && c.post.status === 'draft').map((c) => html`<input type="hidden" name="sel" value="${String(c.index)}|${c.key}|${c.post?.id ?? ''}">`)}
      ${raw(button({ label: 'وافق على الكلّ (' + AR(waiting) + ')', variant: 'primary', type: 'submit', name: 'do', value: 'approve', icon: ICON.check }))}</form>`
  const published = m.cards.filter((c) => c.post?.status === 'published').length
  const only = fl.only ?? ''
  const pfs = [...new Set(m.cards.map((c) => c.item.platform))]
  // ‏**بطاقاتُ الأرقام مرشِّحاتٌ** (D-506): أربعةُ أرقامٍ تُقرأ بالعين، وكلٌّ منها رابطٌ يصفّي الصفحة — فلا شريطَ مرشّحٍ ثانٍ
  const busyDays = new Set(m.cards.map((c) => c.item.day))
  const tile = (v: string, n: number, l: string): Html => html`<li><a class="fd-chip" href="?w=all${v === '' ? '' : '&only=' + v}"${only === v && v !== '' ? raw(' aria-current="page"') : ''}><b class="num">${AR(n)}</b><span>${l}</span></a></li>`
  const tiles = html`<nav class="fd-chips rv-tiles" aria-label="حالُ الخطّة"><ul class="plain">${tile('wait', waiting, 'بانتظار موافقتك')}${tile('set', settled - published, 'سيُنشر تلقائيًا')}${tile('done', published, 'نُشر')}</ul></nav>`
  const pfNav = (pfs.length < 2 || m.cards.length <= 8) && only === '' ? html`` : html`<nav class="rv-seg" aria-label="المنصّة"><a href="?w=all"${only === '' ? raw(' aria-current="page"') : ''}>الكلّ</a>${pfs.map((p) => html`<a href="?w=all&only=${p}"${only === p ? raw(' aria-current="page"') : ''}><span class="pf-logo rv-pf rv-dot" data-pf="${p}" aria-hidden="true">${raw(LOGOS[p] ?? '')}</span>${platformLabel(p as never)}</a>`)}</nav>`
  /*
   * ‏**التقويمُ صغيرٌ وبجانبه اليوم** (D-506): الخاناتُ نقاطُ منصّاتٍ وعدد، واليومُ المختارُ عمودٌ بمنشوراته بشكل منصّتها.
   * ‏اليومُ: ما في العنوان (`?d=`)، وإلّا اليومُ إن كان فيه شيء، وإلّا أوّلُ يومٍ ينتظر، وإلّا أوّلُ يومٍ فيه منشور
   */
  const todayK = todayKey(view.now ?? new Date(), zone)
  const sorted = [...m.cards].sort((a, b) => (a.item.day + a.item.time).localeCompare(b.item.day + b.item.time))
  const agendaDay = oneDay ?? (busyDays.has(todayK) ? todayK : (sorted.find((c) => c.post === null || waits(c)) ?? sorted.find((c) => c.item.day >= todayK) ?? sorted[0])?.item.day ?? null)
  const dayCards = agendaDay === null ? [] : sorted.filter((c) => c.item.day === agendaDay).filter(kept)
  const okForm = (c: ReviewCard): Html => c.post !== null && c.post.status === 'draft' ? html`<form class="inline" method="POST" action="/panel/plan/review/approve" data-busy="جار…"><input type="hidden" name="id" value="${m.plan.id}"><input type="hidden" name="index" value="${String(c.index)}"><input type="hidden" name="key" value="${c.key}"><input type="hidden" name="w" value="${w}"><input type="hidden" name="post" value="${c.post.id}">${raw(button({ label: 'وافق', variant: 'primary', size: 'sm', type: 'submit', icon: ICON.check }))}</form>` : html``
  const agendaCard = (c: ReviewCard): Html => {
    const st = c.post === null ? (c.failed !== undefined ? { tone: 'bad', text: 'تعذّرت كتابتُه' } : { tone: 'idle', text: 'تُكتب الآن' }) : face(c.post.status)
    // ‏ux-plan: سطرٌ واحدٌ بأوّل الكلمات و«افتح» — المعاينةُ الكاملةُ في اللوح وحدَه
    return html`<article class="${cardClass()} rv-ag" data-pf="${c.item.platform}">
      <header class="rv-h"><span class="rv-pfc rv-pf" data-pf="${c.item.platform}" aria-hidden="true">${raw(LOGOS[c.item.platform] ?? '')}</span><b>${platformLabel(c.item.platform as never)}</b><bdi class="mono">${c.item.time}</bdi><span class="grow"></span><span class="st ${st.tone}">${st.text}</span></header>
      <div class="rv-ag-b">${c.mediaId === null ? html`<span class="rv-ag-img" data-pf="${c.item.platform}" aria-hidden="true"></span>` : html`<img class="rv-ag-img" src="/panel/media/${encodeURIComponent(c.mediaId)}?w=256" alt="" width="96" height="96" loading="lazy">`}<p class="rv-ag-t m-0">${(c.post === null ? c.item.angle : c.post.text).replace(/\s+/g, ' ').trim().slice(0, 180)}</p></div>
      <div class="row gap-2">${okForm(c)}${raw(button({ label: 'افتح', variant: 'secondary', size: 'sm', href: '#c-' + String(c.index), attrs: 'data-sheet="' + String(c.index) + '"' }))}</div>
    </article>`
  }
  const agenda = html`<section class="rv-agenda" id="rv-agenda" aria-labelledby="rv-ag-h"><h2 class="rv-dh" id="rv-ag-h">${agendaDay === null ? 'لا منشورَ بعد' : dayLabel(agendaDay)}</h2>
    ${dayCards.length === 0 ? html`<p class="hint">لا منشورَ في هذا اليوم${channels.length === 0 || agendaDay === null ? '' : '.'}${channels.length === 0 || agendaDay === null ? html`` : html` <a href="?w=all&add=${agendaDay}#rv-add">أضف منشورًا</a>`}</p>` : dayCards.map(agendaCard)}</section>`
  const dayHref = (day: string): string => '?w=all&d=' + day + keep + '#rv-agenda'
  return html`${raw(head)}
    <div id="rv-root" data-live="${live}" data-plan="${m.plan.id}" data-w="${w}" data-view="list">
    <section class="${cardClass()} rv-hero" aria-labelledby="rv-hero-h">
    <span class="rv-ring" style="--p:${String(m.cards.length === 0 ? 0 : Math.round((settled / m.cards.length) * 100))}%" aria-hidden="true"><b class="num">${AR(m.cards.length === 0 ? 0 : Math.round((settled / m.cards.length) * 100))}٪</b></span>
    <div class="rv-hero-b"><div class="row gap-2 rv-status"><p class="rv-lead m-0" id="rv-hero-h"><b>${waiting === 0 ? 'كلُّ شيءٍ جاهز' : 'منشوراتٌ تنتظر موافقتك'}</b></p><span class="grow"></span>${approveAll}${shareBox(m, view)}${planActions(m)}</div>
    <p class="hint m-0">${waiting === 0 ? 'كلُّ منشوراتك تُنشر وحدها في مواعيدها.' : 'وافق عليها، ثمّ تُنشر وحدها في مواعيدها.'}</p>
    ${tiles}${live !== '' || failed.length > 0 ? progress : html``}${unpinned}</div></section>
    ${pfNav}
    <div class="rv-split">
    <section class="${cardClass()} rv-panel" aria-label="التقويم">${calendar(m, dayHref, undefined, view.now)}</section>
    <div class="${cardClass()} rv-panel">${agenda}</div>
    </div>
    ${oneDay === null ? html`` : html`<p class="hint mt-4"><a class="tap" href="?w=all${keep}${calQ}">اعرض كلّ الأيّام</a></p>`}
    ${/* ‏D-509: القائمةُ الكاملةُ مطويّةٌ — العمودُ الجانبيُّ يعرض اليومَ، فلا تُعاد المنشوراتُ مرّتين */''}
    <details class="fold mt-4" id="rv-all"${oneDay === null ? '' : ' open'}><summary><span>كلُّ المنشورات قائمةً</span></summary>
    ${table}
    </details>
    <details class="fold mt-4" id="rv-more"><summary><span>تعديل عدّة منشورات معًا</span></summary>
    ${weekTabs(m, shown, keep + calQ)}
    ${gapsBar(m)}
    <form method="POST" action="/panel/plan/review/bulk" id="rv-bulk" class="rv-bulk card card-inset">
      <input type="hidden" name="id" value="${m.plan.id}"><input type="hidden" name="w" value="${w}"><input type="hidden" name="back" value="review">${fl.only === null || fl.only === undefined || fl.only === '' ? html`` : html`<input type="hidden" name="only" value="${fl.only}">`}${oneDay === null ? html`` : html`<input type="hidden" name="d" value="${oneDay}">`}
      <span id="rv-n">حدّد بنودًا</span><span class="grow"></span>
      ${raw(button({ label: 'حدّد كلّ الظاهر', size: 'sm', attrs: 'data-all hidden' }))}
      <button class="btn btn-secondary btn-sm" type="submit" name="do" value="approve">اعتمد المحدّد</button>
      <button class="btn btn-secondary btn-sm" type="submit" name="do" value="delay">أخّرها يومًا</button>
      <button class="btn btn-danger btn-sm" type="submit" name="do" value="drop" data-confirm="أزِل البنودَ المحدَّدة من الخطّة؟">أزِلها</button>
    </form>
    <div class="rv-days">${list}</div>
    </details>
    ${add}
    ${versions}
    </div>
    ${/* ‏لوحُ البطاقة (D-330): «<dialog>» أصليّ يحبس التركيزَ ويُغلق بـEsc، يملؤه السكربتُ من `/panel/plan/review/card` */''}
    <dialog class="rv-sheet" id="rv-sheet" aria-labelledby="rv-sh-t"></dialog>`.value
}

/**
 * **لوحُ البطاقة** (D-330) — بندٌ واحدٌ بكلّ ما يُفعل به: معاينتُه بشكل منصّته، ونصُّه يُكتب ويُحفظ في مكانه، وصورتُه، وموعدُه
 * (يومٌ وساعةٌ بتوقيت المالك)، وأفعالُه. جزءُ صفحةٍ يطلبه السكربتُ، **ونماذجُه هي نماذجُ البطاقة نفسُها إلى مساراتها** — فلا
 * طريقَ ثانيًا حول حارس (D-328). و`null` لرقمٍ لا بندَ له (حُذف منذ فُتحت الصفحة).
 */
export function planSheet(m: ReviewModel, index: number, zone: string | null, view: ReviewView = {}): string | null {
  const c = Number.isInteger(index) ? m.cards.find((x) => x.index === index) : undefined
  if (c === undefined) return null
  const w = view.week === 'all' ? 'all' : String(weekOfDay(m.plan.week, c.item.day))
  const order = [...m.cards].sort((a, b) => (a.item.day + a.item.time).localeCompare(b.item.day + b.item.time))
  const at = order.findIndex((x) => x.index === c.index)
  const prev = order[at - 1], next = order[at + 1]
  const label = cardLabel(c)
  const status = c.post?.status ?? ''
  const st = c.post === null ? (c.failed !== undefined ? { tone: 'bad', text: 'تعذّرت كتابتُه' } : { tone: 'idle', text: 'تُكتب الآن' }) : face(status)
  // ‏البندُ بتوقيت المالك كما هو (D-384)
  const localDay = c.item.day
  const localTime = c.item.time
  const hidden = html`<input type="hidden" name="id" value="${m.plan.id}"><input type="hidden" name="index" value="${String(c.index)}"><input type="hidden" name="key" value="${c.key}"><input type="hidden" name="w" value="${w}">`
  const preview = c.post === null
    ? html`<div class="pd-pending"><p class="m-0">${c.item.angle}</p><span class="hint">${c.failed !== undefined ? 'تعذّرت كتابتُه: ' + c.failed : 'صدى يكتبه الآن — يظهر هنا وحدَه.'}</span></div>`
    : raw(nativePost({
      platform: c.item.platform as never, id: c.post.id, author: { name: view.authors?.[c.item.platform] ?? view.orgName ?? 'خطّتي', kind: null },
      text: c.post.text, when: localTime,
      media: c.mediaId === null ? null : { id: c.mediaId, mime: c.mediaMime ?? 'image/png', composed: true, width: c.mediaWidth ?? null, height: c.mediaHeight ?? null },
      poster: null, metrics: null, variant: 'feed',
    }))
  const edit = c.post === null
    ? html``
    : status === 'draft'
      ? html`<form method="POST" action="/panel/plan/review/text" class="stack" data-busy="جار الحفظ…">${hidden}<input type="hidden" name="post" value="${c.post.id}">
          ${raw(field({ id: 'rv-sh-text', label: 'النصّ', hint: 'اكتب هنا ثمّ احفظ — يبقى مسوّدةً حتّى تعتمده.',
            control: html`<textarea id="rv-sh-text" name="text" rows="7" dir="auto">${c.post.text}</textarea>`.value }))}
          ${/* ‏رقائقُ الهاشتاق (D-336): يملؤها السكربتُ من النصّ نفسِه — ضغطةٌ تُزيل الوسمَ من النصّ، والحفظُ بالنموذج كما هو */''}
          <div class="rv-tags" id="rv-sh-tags" role="group" aria-label="هاشتاقات المنشور — اضغط وسمًا لتُزيله من النصّ"></div>
          <div class="row gap-2">${raw(button({ label: 'احفظ النصّ', size: 'sm', type: 'submit' }))}</div></form>`
      : status === 'published'
        ? html``
        : html`<p class="hint m-0">${status === 'queued' ? 'مجدولة — «تراجَع» يعيدها مسوّدةً لتعدّل نصَّها.' : 'معتمَدة — نصُّها يُعدَّل من محرّرها.'}</p>`
  const move = status === 'published'
    ? html``
    : html`<form method="POST" action="/panel/plan/review/move" class="stack" data-busy="جار النقل…">${hidden}
        <div class="rv-sh-when">
          ${raw(field({ id: 'rv-sh-day', label: 'اليوم', control: html`<input type="date" id="rv-sh-day" name="day" value="${localDay}" min="${m.plan.week}" max="${shift(m.plan.week, spanDays(m.plan.span ?? 'week') - 1)}" dir="ltr">`.value }))}
          ${raw(field({ id: 'rv-sh-time', label: 'الساعة بتوقيتك', control: html`<input type="time" id="rv-sh-time" name="time" value="${localTime}" dir="ltr">`.value }))}
        </div>
        <div class="row gap-2">${raw(button({ label: 'انقل الموعد', size: 'sm', type: 'submit' }))}</div></form>`
  const approve = c.post === null || (status !== 'draft' && status !== 'approved' && status !== 'edited')
    ? html``
    : html`<form class="inline" method="POST" action="/panel/plan/review/approve" data-busy="جار…">${hidden}<input type="hidden" name="post" value="${c.post.id}"><input type="hidden" name="back" value="feed">${raw(button({ label: 'وافق — يُنشر تلقائيًا في موعده', variant: 'primary', type: 'submit', icon: ICON.check }))}</form>`
  const undo = c.post === null || status !== 'queued'
    ? html``
    : html`<form class="inline" method="POST" action="/panel/plan/review/undo" data-busy="جار…">${hidden}<input type="hidden" name="post" value="${c.post.id}">${raw(button({ label: 'ألغِ الموافقة', type: 'submit' }))}</form>`
  const drop = status === 'published'
    ? c.post !== null && (c.item.platform === 'linkedin' || c.item.platform === 'x')
      ? raw(button({ label: 'صحّح المنشور', variant: 'secondary', href: '/panel/posts/' + c.post.id + '/correct' }))
      : html`<span class="hint">نُشر هذا المنشور، ومنصّتُه لا تقبل التعديل بعد النشر.</span>`
    : html`<form class="inline" method="POST" action="/panel/plan/review/drop" data-confirm="${'أزِل ' + label + ' من هذا اليوم؟' + (c.post === null ? '' : status === 'queued' ? ' يُسحب موعدُ منشوره ويُرفض، ويبقى بكلفته.' : ' ومسوّدتُه تُرفض وتبقى بكلفتها.')}">${hidden}${raw(button({ label: 'أزِل المنشور', variant: 'ghost', size: 'sm', type: 'submit' }))}</form>`
  // ‏السابقُ والتالي بترتيب الموعد — روابطُ إلى بطاقتيهما (تعمل بلا سكربت)، والسكربتُ يملأ بهما اللوح
  const nav = (x: ReviewCard | undefined, text: string, icon: string): string => x === undefined
    ? ''
    : button({ label: text, variant: 'icon', icon, href: '?w=' + String(weekOfDay(m.plan.week, x.item.day)) + '#c-' + String(x.index), attrs: 'data-sheet="' + String(x.index) + '"' })
  const before = nav(prev, 'البند السابق', ICON.go)
  const after = nav(next, 'البند التالي', ICON.back)
  // ‏من المنشور إلى أصله (D-345): مصدرُه في المكتبة، ورحلتُه بعد أن يُجدول أو يُنشر — ضغطةٌ واحدةٌ لكلٍّ منهما
  const srcName = m.sourceNames?.[c.item.sourceId]
  const origin = srcName === undefined && (c.post === null || (status !== 'queued' && status !== 'published'))
    ? html``
    : html`<p class="hint m-0">${srcName === undefined ? html`` : html`كُتب من <a href="/panel/library#sources">${srcName}</a>`}${
        c.post !== null && (status === 'queued' || status === 'published') ? html`${srcName === undefined ? '' : ' · '}<a href="/panel/journey/${c.post.id}">رحلةُ المنشور</a>` : html``}</p>`
  return html`<div class="rv-sh" data-index="${String(c.index)}">
    <header class="rv-sh-h">
      <span class="pf-logo rv-pf" data-pf="${c.post?.page !== undefined ? 'linkedin-page' : c.item.platform}" aria-hidden="true">${raw(LOGOS[c.item.platform] ?? '')}</span>
      <h2 class="rv-sh-t" id="rv-sh-t">${label} · ${dayLabel(localDay)}</h2>
      <span class="st ${st.tone}">${st.text}</span>
      <span class="grow"></span>
      ${raw(before)}${raw(after)}
      ${raw(button({ label: 'أغلق', variant: 'icon', icon: ICON.close, attrs: 'data-sheet-close' }))}
    </header>
    <div class="rv-sh-b">
      <div class="rv-pv">${preview}</div>
      ${approve.value === '' && undo.value === '' ? html`` : html`<div class="rv-sh-decide">${approve}${undo}</div>`}
      ${c.post === null || c.item.why === 'من خطّتك المرفوعة' ? html`` : html`<p class="hint m-0">الزاوية: ${c.item.angle}</p>`}
      ${origin}
      ${edit}
      ${status === 'published' ? html`` : html`<details class="fold rv-sh-more"><summary><span>تغيير الموعد أو الصورة</span></summary>${move}${imageActs(c, m, w)}</details>`}
    </div>
    <footer class="rv-sh-f">${drop}</footer>
  </div>`.value
}

const weeksOf = (m: ReviewModel): number => Math.ceil(spanDays(m.plan.span ?? 'week') / 7)

// ‏السكربتُ في ملفٍّ بلا استيراد (D-456): يُخدَم أصلًا من «/a/» ببصمته، فلا يُحسب في وزن الشاشة
export { compact, PLAN_REVIEW_SCRIPT } from './planReviewScript'
/** ‏وسمُه في جسد الصفحة بـ`defer` و`nonce`: يُنفَّذ بعد سكربت العُدّة (`CONFIRM_SCRIPT` يسبقه كما كان سطرًا في الذيل). */
export const reviewScriptTag = (nonce: string): string => '<script defer nonce="' + escapeHtml(nonce) + '" src="' + reviewScript().path + '"></script>'
