/**
 * **شاشةُ جدول النشر** (D-386): عمودٌ واحد يُقرأ من الهاتف أوّلًا — رأسٌ بأعداد الشهر وزرٍّ أوّليٍّ واحد، ثمّ «ما سيُنشر»
 * الأقربُ أوّلًا، ثمّ خطُّ «الآن»، ثمّ «ما نُشر» الأحدثُ أوّلًا.
 *
 * البطاقةُ واحدةٌ لكلّ منشورٍ أو بند: شعارُ منصّته، ويومُه وساعتُه بتوقيت المالك، وثلاثةُ أسطرٍ من نصّه، وصورتُه إن كانت،
 * وشارةُ حالٍ واحدة من `postStatus` (D-340)، وشارةُ فحصٍ صغيرة إن وجد الفحصُ شيئًا، **وفعلٌ أوّليٌّ واحدٌ بحالها**: ينتظر
 * «اعتمد»، ومجدولٌ «افتح»، وفشل «أعد المحاولة»، ونُشر سطرُ مقاييسه أو «النتائج». ولا سكربتَ يلزمها: كلُّ فعلٍ نموذج.
 */
import type { FeedCard, FeedModel } from '../../lib/feed'
import { postStatus } from '../../lib/status'
import { clock, dayKey, dayKeyLabel, dayLabel } from '../../lib/time/zone'
import { parseSqliteUtc, num } from '../../lib/format'
import { PRESETS } from '../../lib/time/local'
import { platformLabel } from '../../lib/oauth/providers'
import { mayDo } from '../../lib/plan/rights'
import { allows } from '../../lib/access'
import type { Role } from '../../lib/ownerEmail'
import { EDITED_MARK } from '../../lib/plan/rights'
import { vtName, pageHead } from './parts'
import { LOGOS } from './logos'
import { ICON } from './icons'
import { statusBadge } from './components/badge'
import { button } from './components/button'
import { cardClass } from './components/card'
import { emptyState } from './components/empty'
import { newFeedMenu } from './newMenu'
import { menu, menuItem } from './components/menu'
import { html, raw, type Html } from './html'
import { nativePost, type NpPlatform } from './nativePost'

export interface FeedView {
  readonly model: FeedModel
  readonly zone: string | null
  readonly now: Date
  readonly role: Role
  /** شريحةُ الحال المختارة من `?s=` (D-446)، أو `null` للكلّ. */
  readonly filter?: FeedFilter | null
}

/** ‏**شرائحُ الحال** بترتيبها (D-446): ما يطلب يدَك أوّلًا، ثمّ ما يجري، ثمّ ما انتهى. */
export const FEED_FILTERS = [
  { key: 'awaiting', label: 'ينتظر اعتمادك' },
  { key: 'writing', label: 'يُكتب' },
  { key: 'queued', label: 'مجدول' },
  { key: 'published', label: 'نُشر' },
] as const
/** ‏و`failed` شريحةٌ بلا رقاقة (D-482): تُبلَغ من رقم «فشل» في «كل العملاء»، ولا تزيد صفَّ الرقائق الأربع. */
export type FeedFilter = (typeof FEED_FILTERS)[number]['key'] | 'failed' | 'week'

/** ‏‏أيّامُ شريحة `week` — مرآةُ `WEEK_DAYS` في `lib/agency.ts` (D-483)، فالرقمُ والقائمةُ بحدٍّ واحد. */
export const FEED_WEEK_DAYS = 7

/** ‏`?s=` إلى شريحةٍ معروفة، وما سواها الكلّ. */
export function parseFeedFilter(q: string | undefined): FeedFilter | null {
  if (q === 'failed' || q === 'week') return q
  return FEED_FILTERS.find((f) => f.key === q)?.key ?? null
}

/** ‏**التصفيةُ في الخادم** (D-446): الصفحةُ تُرسَم بما في الشريحة وحدَه — بلا سكربت يخفي ما سواه. */
function keep(c: FeedCard, f: FeedFilter, now: Date): boolean {
  if (f === 'writing') return c.kind === 'item'
  if (c.kind === 'item') return false
  // ‏‏«مجدولٌ هذا الأسبوع» (D-483): المجدولُ في [الآن، الآن + سبعة أيّام) — حدُّ `agencyOverview` نفسُه
  if (f === 'week') {
    if (c.status !== 'queued' || c.at === null) return false
    const d = parseSqliteUtc(c.at)
    return d !== null && d.getTime() >= now.getTime() && d.getTime() < now.getTime() + FEED_WEEK_DAYS * 86_400_000
  }
  if (f === 'awaiting') return c.status === 'draft'
  if (f === 'queued') return c.status === 'queued'
  if (f === 'failed') return c.status === 'failed'
  return c.status === 'published'
}

const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'] as const

/** «نوفمبر 2026» من مفتاح اليوم المحلّيّ. */
function monthName(todayKey: string): string {
  const m = /^(\d{4})-(\d{2})/.exec(todayKey)
  return m === null ? '' : (MONTHS[Number(m[2]) - 1] ?? '') + ' ' + m[1]
}

/** «الأحد 28 سبتمبر · 9:00 ص» للمنشور (UTC يُحوَّل)، و«28 سبتمبر · 09:00» لبندٍ بتوقيت المالك كما هو. */
function when(c: FeedCard, zone: string | null, now: Date): string {
  if (c.at !== null) {
    const d = parseSqliteUtc(c.at)
    if (d !== null) return dayLabel(d, zone, dayKey(d, zone).slice(0, 4) !== dayKey(now, zone).slice(0, 4)) + ' · ' + clock(d, zone)
  }
  if (c.local !== null) {
    // ‏البندُ بتوقيت المالك كما هو (D-384): يُقرأ بمنطقة غرينتش فلا يُحوَّل، ويُكتب بصيغة المنشور نفسِها
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(c.local.day)
    const t = /^(\d{2}):(\d{2})$/.exec(c.local.time)
    if (m !== null && t !== null) {
      const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(t[1]), Number(t[2])))
      return dayLabel(d, 'UTC', m[1] !== dayKey(now, zone).slice(0, 4)) + ' · ' + clock(d, 'UTC')
    }
    return dayKeyLabel(c.local.day) + ' · ' + c.local.time
  }
  return 'بلا موعد'
}

/** ثلاثةُ أسطرٍ من النصّ — والقصُّ في الورقة (`fd-text`)، وهنا سقفٌ للبايتات وحدَه. */
function excerpt(text: string): string {
  return text.replace(/\s+/g, ' ').trim().slice(0, 320)
}

function thumb(c: FeedCard): Html {
  if (c.media === null) return html``
  const video = c.media.mime.startsWith('video/')
  // ‏مصغّرةٌ ‏64×64 في طرف سطر الرأس (D-480): المعاينةُ الكاملة في المنشور المفتوح وحدَه
  const src = '/panel/media/' + encodeURIComponent(c.media.id) + (video ? '' : '?w=128')
  return video
    ? html`<video class="fd-thumb" src="${src}" width="64" height="64" preload="metadata" muted playsinline aria-hidden="true"></video>`
    : html`<img class="fd-thumb" src="${src}" alt="" width="64" height="64" loading="lazy">`
}

/** الفعلُ الواحد بحال البطاقة — ولمن يملكه (`mayDo`)، وما سواه رابطٌ إلى حيث يُقرأ. */
/**
 * ‏**البطاقةُ التالية التي تنتظر** (D-417): بعد «اعتمد» أو «أعد» يعود التحويلُ إليها بترتيب `awaitingIds` فيُعتمَد أسبوعٌ
 * ‏بلا فقد الموضع — وآخرُ ما ينتظر (أو ما ليس منه) يعود إلى نفسه. والخادمُ يفحصه بنمط `vtName` قبل أن يكتبه.
 */
function nextOf(c: FeedCard, v: FeedView): string {
  const ids = v.model.awaitingIds
  const i = ids.indexOf(c.id)
  return i >= 0 && i + 1 < ids.length ? ids[i + 1]! : c.id
}

/** ‏«يُنشر الأحد 28 سبتمبر · 9:00 ص» لزرّ الاعتماد حين يُعرف الموعد. */
function publishAttrs(c: FeedCard, v: FeedView): string {
  if (c.at === null) return ''
  const d = parseSqliteUtc(c.at)
  if (d === null) return ''
  const say = 'يُنشر ' + dayLabel(d, v.zone, false) + ' · ' + clock(d, v.zone)
  return html`title="${say}" aria-label="${'اعتمد وجدوِل: ' + say}"`.value
}

/** ‏الموعدُ نصًّا ظاهرًا في زرّ الاعتماد (الهاتفُ لا يرى `title`): «الأربعاء · 9:00 ص»، أو لا شيء. */
function publishWhen(c: FeedCard, v: FeedView): string {
  if (c.at === null) return ''
  const d = parseSqliteUtc(c.at)
  if (d === null) return ''
  return dayLabel(d, v.zone, false) + ' ' + clock(d, v.zone)
}

function action(c: FeedCard, v: FeedView): Html {
  const role = v.role
  if (c.kind === 'item') return html``
  const next = html`<input type="hidden" name="next" value="${nextOf(c, v)}">`
  if (c.status === 'draft') {
    if (!mayDo(role, 'approve', 'draft').ok) return html``
    const at = publishWhen(c, v)
    const approve = { label: at === '' ? 'اعتمد وجدوِل' : 'اعتمد وجدوِل · ' + at, variant: 'primary' as const, size: 'sm' as const, type: 'submit' as const, icon: ICON.check, attrs: publishAttrs(c, v) }
    // ‏مسوّدةُ الخطّة تُعتمَد بمسار المراجعة (D-327: الاعتمادُ يجدول في موعد بندها)، وما سواها بقرار المسوّدات
    return c.planId !== null
      ? html`<form class="inline" method="POST" action="/panel/plan/review/approve" data-busy="يُعتمَد…">
        <input type="hidden" name="id" value="${c.planId}"><input type="hidden" name="post" value="${c.id}"><input type="hidden" name="back" value="feed">${next}
        ${raw(button({ ...approve }))}</form>`
      : html`<form class="inline" method="POST" action="/panel/drafts/decide" data-busy="يُعتمَد…">
        <input type="hidden" name="id" value="${c.id}"><input type="hidden" name="back" value="feed">${next}
        ${raw(button({ ...approve, name: 'do', value: 'approve' }))}</form>`
  }
  if (c.status === 'failed') {
    return mayDo(role, 'approve', 'draft').ok
      ? html`<form class="inline" method="POST" action="/panel/drafts/requeue" data-busy="يُعاد…">
        <input type="hidden" name="id" value="${c.id}"><input type="hidden" name="back" value="feed">${next}
        ${raw(button({ label: 'أعد المحاولة', variant: 'primary', size: 'sm', type: 'submit' }))}</form>`
      : html``
  }
  if (c.status === 'published') {
    const fix = correctAction(c, v)
    const m = c.metrics
    if (m === null) return html`<a class="tap" href="/panel/journey/${c.id}">النتائج</a>${fix}`
    const n = (x: number | null): string => (x === null ? '—' : num(x))
    return html`<ul class="fd-metrics plain" aria-label="النتائج">
      <li>${raw(ICON.views)}<span class="num">${n(m.impressions)}</span><span class="vh"> ظهور</span></li>
      <li>${raw(ICON.heart)}<span class="num">${n(m.reactions)}</span><span class="vh"> تفاعل</span></li>
      <li>${raw(ICON.comment)}<span class="num">${n(m.comments)}</span><span class="vh"> تعليق</span></li>
      <li>${raw(ICON.share)}<span class="num">${n(m.shares)}</span><span class="vh"> مشاركة</span></li></ul>${fix}`
  }
  // ‏مجدولٌ أو معتمَدٌ بلا موعد: منشورُ الخطّة إلى شاشة التعديل والسجلّ (D-383 المرحلة ٧)، وما سواه إلى بطاقته في لوح
  // ‏المنشورات (D-388): فيها «انقلها إلى» بضغطةٍ (D-200) والمحرّرُ — واللوحُ خرج من الرافدة، وهذا بابُه
  // ‏والبطاقةُ كلُّها رابطُه (D-480)، فلا «افتح»؛ ويبقى «أجّل» شبحًا
  return c.status === 'queued' && mayDo(role, 'approve', 'draft').ok ? laterMenu(c.id) : html``
}

/**
 * ‏**«انقلها إلى» على بطاقة المجدولة في جدول النشر** (D-433): أزرارُ `PRESETS` نفسُها التي على بطاقة اللوح (D-200)، ترسل
 * ‏`preset` إلى `reschedule` فيحسبه الخادمُ بتوقيت المالك ويغيّر الموعدَ وحده (`reschedulePost`، والمُرسَلُ يُرفَض هناك).
 * ‏و`back=feed` يعيد إلى البطاقة `#f-{id}` في جدول النشر لا إلى اللوح. وإرسالٌ عاديّ بلا `data-swap`: جدولُ النشر صفحةٌ بلا سكربت اللوح، وتبديلُه يجلب `/panel` لا جدول النشر.
 */
function quickMove(id: string): Html {
  return html`<form class="inline" method="POST" action="/panel/drafts/reschedule" data-busy="جار…">
    <input type="hidden" name="id" value="${id}"><input type="hidden" name="back" value="feed">
    <span role="group" aria-label="انقل الموعد إلى">${raw(PRESETS.map((p) => button({ label: p.label, variant: 'secondary', size: 'sm', type: 'submit', name: 'preset', value: p.kind })).join(''))}</span></form>`
}

/**
 * ‏**«أجّل ▾» إفصاحًا واحدًا** (D-476): أزرارُ `PRESETS` الأربعة كانت سطرًا من الحبوب تحت كلّ بطاقةٍ مجدولة فتضاعف طولَها على
 * ‏الهاتف. فصارت النماذجُ نفسُها داخل `<details>` يعمل بلا سكربت، ويبقى «افتح» الفعلَ الظاهر.
 */
function laterMenu(id: string): Html {
  return raw(menu({ label: 'أجّل', variant: 'quiet', size: 'sm', caret: ICON.chevron, attrs: 'data-fd-later title="انقل الموعد إلى يوم آخر"', items: [quickMove(id).value] }))
}

/**
 * ‏**«صحّح المنشور»** (D-391) للمحرّر فأعلى على منشور LinkedIn أو X (`mayDo('correct')`)، رابطًا إلى صفحة التصحيح بلا سكربت.
 * ‏وما حذفه صدى ولم يُنشر بديلُه: «أعد المحاولة» ينشر البديلَ وحده بلا حذفٍ ثانٍ.
 */
function correctAction(c: FeedCard, v: FeedView): Html {
  if (!mayDo(v.role, 'correct', 'posted').ok) return html``
  const k = c.correction
  if (k !== null && k.retry !== null) {
    return html`<form class="inline" method="POST" action="/panel/posts/${c.id}/correct/retry" data-busy="جار…">
      <input type="hidden" name="correction" value="${k.retry}">
      ${raw(button({ label: 'أعد المحاولة', variant: 'primary', size: 'sm', type: 'submit' }))}</form>`
  }
  if (k !== null && (k.deleted || k.of !== null)) return html``
  if (c.platform !== 'linkedin' && c.platform !== 'x') return html``
  return html`<a class="tap" href="/panel/posts/${c.id}/correct">صحّح المنشور</a>`
}

/** شارةُ التصحيح ورابطُ الأصل أو البديل (D-391). */
function correctionLine(c: FeedCard): Html {
  const k = c.correction
  if (k === null) return html``
  if (k.of !== null) {
    return html`<p class="fd-fix">${k.kind === 'replace' ? 'بديلٌ لمنشورٍ حُذف' : 'ردٌّ تصحيحيّ'} · <a class="tap" href="/panel/journey/${k.of}">الأصل</a></p>`
  }
  if (k.retry !== null) return html`<p class="fd-fix">حُذف من X ولم يُنشر البديلُ بعد.</p>`
  const to = k.by === null ? html`` : html` · <a class="tap" href="/panel/journey/${k.by}">${k.deleted ? 'البديل' : 'التصحيح'}</a>`
  return html`<p class="fd-fix">${k.deleted ? 'حُذف من X وأُعيد نشرُه' : 'صُحّح'}${to}</p>`
}

/** ‏**شارةُ حالٍ أوّليّةٌ واحدة** لكلّ بطاقة (D-480). */
function badges(c: FeedCard): Html {
  const face = c.kind === 'item' ? { tone: 'pending' as const, glyph: '○', label: 'يُكتب الآن' } : postStatus(c.status)
  return raw(statusBadge(face.tone, face.glyph, face.label))
}

/** ‏والأعلامُ الثانويّة (التكرار، التعديل، التصحيح) نصٌّ تلميحٌ صغير تحت النصّ لا شاراتٌ (D-480). */
export function hints(c: FeedCard): string[] {
  const out: string[] = []
  if (c.warning !== null) out.push(c.warning.label + ' — افتحه لتعديله')
  if (c.kind === 'post' && c.status === 'failed') out.push('لم يصل المنشور إلى ' + platformLabel(c.platform as never) + '. اضغط «أعد المحاولة» فنحاول مرّة أخرى الآن')
  if (c.edited) out.push(EDITED_MARK)
  if (c.correction !== null && (c.correction.corrected || c.correction.deleted)) out.push('صُحّح')
  return out
}

/** ‏وجهةُ البطاقة (D-480): الرابطُ الممدود يحلّ محلّ «افتح». */
export function cardHref(c: FeedCard): string {
  if (c.kind === 'item') return '/panel/plan'
  if (c.planId !== null && c.status !== 'published' && c.status !== 'failed') return '/panel/plan/post/' + encodeURIComponent(c.id)
  if (c.status === 'published' || c.status === 'failed') return '/panel/journey/' + encodeURIComponent(c.id)
  return '/panel#d-' + encodeURIComponent(c.id)
}

/**
 * ‏**المنشورُ بشكل منصّته في جدول النشر** (D-505): البطاقةُ نفسُها التي في لوح الخطّة، مضغوطةً — فيُرى المنشورُ كما سيراه قارئُه
 * ‏في كلّ مكان. وبندٌ لم يُكتب، أو منصّةٌ لا قالبَ لها، يبقى نصًّا كما كان.
 */
const NATIVE: ReadonlySet<string> = new Set<NpPlatform>(['linkedin', 'x', 'instagram', 'tiktok', 'youtube'])
function native(c: FeedCard): Html {
  if (c.kind !== 'post' || !NATIVE.has(c.platform)) return html`<p class="fd-text">${excerpt(c.text)}</p>`
  return raw(nativePost({
    platform: c.platform as NpPlatform, id: c.id, author: { name: platformLabel(c.platform as never), kind: 'org' }, text: c.text, when: '',
    media: c.media === null ? null : { id: c.media.id, mime: c.media.mime, composed: true, width: c.media.width, height: c.media.height, small: true },
    poster: null, metrics: null, variant: 'compact',
  }))
}

function card(c: FeedCard, v: FeedView): Html {
  const id = c.kind === 'item' ? 'f-item-' + c.id.slice(5).replace(/[^\w-]+/g, '_') : vtName(c.id)
  // ‏والصنفُ من `cardClass` (D-325): البطاقةُ عنصرُ قائمةٍ لا `div`، فلا يرسمها `card()`
  // ‏و«id» البطاقة هو اسمُ انتقالها المشترك (D-401): رأسُ صفحة المنشور يحمله، و«view-transition-name:auto» يقرؤه — لا «style» (CSP)
  return html`<li class="${cardClass()} fd-card${c.status === 'failed' ? ' fd-failed' : ''}" id="${id}" data-status="${c.status}">
    <div class="fd-head">
      <span class="pf-logo rv-pf" data-pf="${c.platform}" aria-hidden="true">${raw(LOGOS[c.platform] ?? '')}</span>
      <a class="fd-who fd-link" href="${cardHref(c)}"><b>${platformLabel(c.platform)}</b><span class="fd-when">${when(c, v.zone, v.now)}</span></a>
      <span class="grow"></span>
      <span class="fd-st">${badges(c)}</span>${NATIVE.has(c.platform) && c.kind === 'post' ? '' : thumb(c)}
    </div>
    ${native(c)}
    ${hints(c).length === 0 ? '' : html`<p class="fd-hint">${hints(c).join(' · ')}</p>`}${correctionLine(c)}
    <div class="fd-acts">${action(c, v)}</div>
  </li>`
}

function approveAll(v: FeedView): Html {
  const m = v.model
  if (m.awaitingIds.length === 0 || !mayDo(v.role, 'approve', 'draft').ok) return html``
  // ‏كلُّ ما ينتظر من الخطّة الحاليّة: اعتمادُ الخطّة يجدول في مواعيد بنودها (D-327). وما خالطه غيرُه: «اعتمد المحدّد» على الكلّ
  const viaPlan = m.plan !== null && m.plan.awaiting === m.awaitingIds.length
  const label = 'اعتمد كلّ ما ينتظر (' + String(m.awaitingIds.length) + ')'
  const hint = html`<p class="hint m-0">يُنشر كلٌّ في موعده دون أن تفعل شيئًا</p>`
  return viaPlan
    ? html`<form class="inline" method="POST" action="/panel/plan/approve-all" data-busy="يُعتمَد…">
        <input type="hidden" name="id" value="${m.plan!.id}"><input type="hidden" name="back" value="feed">
        ${raw(button({ label, variant: 'primary', type: 'submit' }))}</form>${hint}`
    : html`<form class="inline" method="POST" action="/panel/drafts/approve-many" data-busy="يُعتمَد…">
        ${m.awaitingIds.map((id) => html`<input type="hidden" name="id" value="${id}">`)}<input type="hidden" name="back" value="feed">
        ${raw(button({ label, variant: 'primary', type: 'submit' }))}</form>${hint}`
}

/**
 * ‏**رأسُ جدول النشر: إجراءٌ رئيسيٌّ واحد** (D-446، كان D-387 · D-388 خمسةَ أبوابٍ متزاحمة): «اعتمد كلّ ما ينتظر» أوّليٌّ حين
 * ‏ينتظر شيء، ثمّ «+ جديد» قائمةً واحدة (أوّليّةً حين لا ينتظر شيء — فالأوّليُّ واحدٌ أبدًا، `audit_primary`)، ثمّ «المزيد»
 * ‏ثانويّةً فيها ورشةُ الخطّة وتقويمُ الشهر وبابا الخطّة. والكتابةُ للمحرّر فأعلى، والقراءةُ لكلّ دور.
 */
function entry(v: FeedView, approve: string): Html {
  const parts: Html[] = []
  const editor = allows(v.role, 'editor')
  if (editor) parts.push(raw(newFeedMenu('data-feed-new', approve === '' ? 'primary' : 'secondary')))
  // ‏بدايةُ الرحلة ظاهرةٌ لا في «المزيد»: بلا خطّةٍ «ابنِ خطّة الشهر» — ثانويٌّ إن كان «اعتمد كلّ ما ينتظر» أوّليًّا (D-446)
  if (editor && v.model.plan === null) parts.unshift(raw(button({ label: 'ابنِ خطّة الشهر', variant: 'secondary', size: 'sm', href: '/panel/plan/new' })))
  const more: string[] = []
  if (v.model.plan !== null) {
    more.push(menuItem({ label: 'ورشة الخطّة', note: 'راجع ما كُتب', href: '/panel/plan/review' }))
    more.push(menuItem({ label: 'تقويم الشهر', note: 'الحملُ يومًا يومًا', href: '/panel/plan/month' }))
  }
  if (editor) {
    more.push(menuItem({ label: 'خطّة جديدة', note: 'تُبنى من أهدافك', href: '/panel/plan/new' }))
    more.push(menuItem({ label: 'عندي خطّة', note: 'CSV لأسابيع', href: '/panel#plan-import' }))
  }
  if (more.length > 0) parts.push(raw(menu({ label: 'المزيد', variant: 'secondary', size: 'sm', attrs: 'data-feed-more', items: more })))
  return parts.length === 0 ? html`` : html`<div class="row gap-2 fd-entry">${parts}</div>`
}

/**
 * ‏**شرائحُ الحال** (D-446): أربعةُ روابط `?s=` بأرقامٍ جدوليّة كبيرة وتسمياتٍ خافتة، والمختارةُ `aria-current`؛ و«الكلّ»
 * ‏يظهر حين تُختار شريحة. والعددُ عددُ الشهر كما كان في السطر.
 */
function chips(v: FeedView): string {
  const n = v.model.counts
  const f = v.filter ?? null
  const items = FEED_FILTERS.map((c) => html`<li><a class="fd-chip" href="/panel/feed?s=${c.key}"${f === c.key ? raw(' aria-current="page"') : ''}><b class="num">${String(n[c.key])}</b><span>${c.label}</span></a></li>`)
  const all = f === null ? html`` : html`<li><a class="tap fd-all" href="/panel/feed">الكلّ</a></li>`
  return html`<nav class="fd-chips" aria-label="حالات جدول النشر"><ul class="plain">${items}${all}</ul></nav>`.value
}

/** ‏‏ما فشل في رأس «ما سيُنشر» بترتيبه، ثمّ الباقي بترتيبه. */
export function failedFirst(cards: readonly FeedCard[]): FeedCard[] {
  return [...cards.filter((c) => c.status === 'failed'), ...cards.filter((c) => c.status !== 'failed')]
}

export function feedScreen(v: FeedView): string {
  const f = v.filter ?? null
  const base = f === null ? v.model : { ...v.model, upcoming: v.model.upcoming.filter((c) => keep(c, f, v.now)), past: v.model.past.filter((c) => keep(c, f, v.now)) }
  // ‏‏**ما فشل أوّلًا** (D-476): بطاقةُ الفشل تطلب يدَك قبل كلّ موعد، والباقي بترتيبه (الفرزُ مستقرّ)
  const m = { ...base, upcoming: failedFirst(base.upcoming) }
  const today = dayKey(v.now, v.zone)
  const bulk = approveAll(v).value
  const head = pageHead(monthName(today), 'جدول النشر', '', entry(v, bulk).value) + chips(v)
  // ‏«اعتمد كلّ ما ينتظر» فوق أوّل بطاقةٍ تنتظر مباشرةً لا في الرأس (D-480)
  const first = m.upcoming.findIndex((c) => c.kind === 'post' && c.status === 'draft')
  const bulkLi = bulk === '' ? '' : html`<li class="fd-bulk">${raw(bulk)}</li>`.value
  const upcoming = m.upcoming.length === 0
    ? emptyState({ title: 'لا منشورات قادمة', html: 'ابنِ خطّة الشهر أو ارفع خطّتك لتبدأ.', echo: true,
        action: button({ label: 'منشورات جديدة', size: 'sm', href: '/panel/new' }) })
    : html`<ol class="plain fd-list">${m.upcoming.map((c, i) => html`${i === first ? raw(bulkLi) : ''}${card(c, v)}`)}</ol>`.value
  const past = m.past.length === 0
    ? emptyState({ title: 'لم يُنشر شيءٌ في هذه الأيّام', html: m.window.older === null ? 'ما يُنشر يظهر هنا بنتائجه.' : 'وما قبلها يُفتح من «أقدم».' })
    : html`<ol class="plain fd-list">${m.past.map((c) => card(c, v))}</ol>`.value
  const older = m.window.older === null ? '' : html`<p class="fd-older"><a class="tap" href="/panel/feed?before=${m.window.older}${f === null ? '' : '&s=' + f}">أقدم</a></p>`.value
  // ‏وشريحةٌ مختارة ترسم قسمَها وحدَه: «نُشر» ما نُشر، وما سواها ما سيُنشر — فلا قسمَ فارغٌ بلا سبب
  const showUp = f !== 'published'
  const showPast = f === null || f === 'published'
  return head + html`
  <div class="fd">
    ${showUp ? html`<section class="fd-sec" aria-labelledby="fd-up"><h2 id="fd-up" class="fd-h">ما سيُنشر</h2>${raw(upcoming)}</section>` : ''}
    ${showUp && showPast ? html`<div class="fd-now" role="separator" aria-label="الآن"><span>الآن</span></div>` : ''}
    ${showPast ? html`<section class="fd-sec" aria-labelledby="fd-past"><h2 id="fd-past" class="fd-h">ما نُشر</h2>${raw(past)}${raw(older)}</section>` : ''}
  </div>`.value
}
