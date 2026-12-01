/**
 * **صفحةُ العميل** (D-353): خطّةٌ واحدة يراها العميلُ بلا حساب — كلُّ منشورٍ بشكل منصّته، وأمامه «موافق» و«أطلب تعديلًا»
 * بملحوظة. لا تنقُّلَ إلى اللوحة، ولا اسمَ حسابٍ ولا إعداد: ما يراه هو ما سيُنشر، وقرارُه.
 */
import { html, raw, type Html } from './html'
import { nativePost } from './nativePost'
import { btnClass, button } from './components/button'
import { field } from './components/field'
import { cardClass } from './components/card'
import { ICON } from './icons'
import { ART } from './art'
import { dayLabel } from './planReviewView'
import { platformLabel } from '../../lib/oauth/providers'
import { NOTE_MAX, type VerdictRow } from '../../lib/clientReview'
import type { ReviewCard } from '../../lib/plan/review'
import { localToUtc } from '../../lib/time/local'
import { clock, dayKey, zoneName } from '../../lib/time/zone'

/** كعكةُ منطقة العميل (D-428): على `/r` وحده، فلا تلتبس بـ`sada_tz` منطقةِ المالك في اللوحة. */
export const CLIENT_TZ_COOKIE = 'sada_ctz'
export const CLIENT_TZ_SCRIPT = '(function(){try{var tz=Intl.DateTimeFormat().resolvedOptions().timeZone||\'\';' +
  'if(tz!==\'\')document.cookie=\'' + CLIENT_TZ_COOKIE + '=\'+encodeURIComponent(tz)+\'; Path=\'+(location.pathname.indexOf(\'/c/\')===0?\'/c\':\'/r\')+\'; SameSite=Strict; Max-Age=86400\'+' +
  '(location.protocol===\'https:\'?\'; Secure\':\'\');}catch(e){}})();'

/**
 * وقتُ البند بمنطقة العميل: البندُ مكتوبٌ بيوم المالك وساعته (D-384)، فيُردّ إلى لحظةٍ ثمّ يُقرأ بمنطقة العميل — وإن جُهلت
 * فبمنطقة المالك. واسمُ المنطقة بجانبه دائمًا: العميلُ لا يُحسَب عليه فرقُ الساعات.
 */
export function clientWhen(day: string, time: string, ownerZone: string | null, clientZone: string | null): { day: string; time: string; label: string } {
  const [y, mo, dd] = day.split('-').map(Number)
  const [h, mi] = time.split(':').map(Number)
  const at = localToUtc(y ?? 0, mo ?? 0, dd ?? 0, h ?? -1, mi ?? -1, ownerZone)
  const zone = clientZone ?? ownerZone
  if (at === null) return { day, time, label: time + ' بتوقيت ' + zoneName(ownerZone) }
  const t = clock(at, zone)
  return { day: dayKey(at, zone), time: t, label: t + ' بتوقيت ' + zoneName(zone) }
}

export interface ClientCard {
  readonly card: ReviewCard
  /** عنوانُ الصورة موقَّعًا — أو `null` بلا صورة. */
  readonly mediaSrc: string | null
}

export interface ClientReviewData {
  readonly token: string
  readonly orgName: string
  /** حرفا العلامة — علامتُها حين لا شعار (D-428). */
  readonly initials: string
  /** ‏شعارُ الوكالة بعنوان https (D-478) — أو `null`/غائبٌ فالحرفُ علامتُها. */
  readonly logoUrl?: string | null
  /** ‏رقمُ واتساب الوكالة أرقامًا (D-478) — يظهر به «راسلنا على واتساب» في «شكرًا». */
  readonly whatsapp?: string | null
  /** اسمُ الحساب لكلّ منصّة — رأسُ المنشور كما في المراجعة. */
  readonly authors: Readonly<Record<string, string>>
  readonly cards: readonly ClientCard[]
  readonly verdicts: ReadonlyMap<string, VerdictRow>
  readonly zone: string | null
  /** منطقةُ متصفّح العميل إن عُرفت (`sada_ctz`) — وإلّا فمنطقةُ المالك. */
  readonly clientZone: string | null
  /** آخرُ يومٍ يعمل فيه الرابط — و`null` لرابط العميل الدائم (D-460). */
  readonly expiresAt: string | null
  /** مسارُ الصفحة: ‏`/r/<رمز>` لرابط الخطّة، و`/c/<رمز>` أو `/c/e/<رمز>` لرابط العميل (D-460). الغيابُ ‏`/r/<رمز>`. */
  readonly base?: string
  readonly saved: boolean
  /**
   * ‏أيُّ منشورٍ يُعرض (D-457): رقمُه من `?i=`، أو `'end'` لشاشة «شكرًا» — و`null` يعني «أوّلُ ما لا رأيَ فيه، وإلّا فشكرًا».
   */
  readonly at?: number | 'end' | null
  /** ‏اللحظةُ التي تُقاس بها المهلةُ و«فات موعده» (D-470) — تُمرَّر في الاختبار والعيّنة فلا يتبع الرسمُ ساعةَ الجدار. */
  readonly now?: Date
  /** ‏«أطلب تعديلًا» بلا ملحوظة (D-470): يُعاد رسمُ المنشور نفسِه بخطأ الحقل. */
  readonly noteError?: { readonly key: string }
}

/** ‏الموضعُ الذي يُعرض: رقمُ منشورٍ أو شاشةُ «شكرًا». */
export function clientAt(at: ClientReviewData['at'], shown: readonly ClientCard[], verdicts: ReadonlyMap<string, VerdictRow>): number | 'end' {
  if (typeof at === 'number' && at >= 0 && at < shown.length) return at
  if (typeof at === 'number' || at === 'end') return 'end'
  const first = shown.findIndex((c) => !verdicts.has(c.card.key))
  return first === -1 ? 'end' : first
}

/** ‏‏`<summary>` بهيئة زرّ (D-478) — الإفصاحُ بلا سكربت. */
const EDIT_BTN = btnClass('secondary')
const ALL_BTN = btnClass('primary')

const baseOf = (d: ClientReviewData): string => d.base ?? '/r/' + d.token

const SAID: Readonly<Record<VerdictRow['verdict'], string>> = { approve: 'وافقتَ عليه', changes: 'طلبتَ تعديله' }

function item(c: ClientCard, d: ClientReviewData, n: number): Html {
  const it = c.card.item
  const post = c.card.post
  if (post === null) return html``
  const when = clientWhen(it.day, it.time, d.zone, d.clientZone)
  const v = d.verdicts.get(c.card.key)
  const media = c.card.mediaId === null || c.mediaSrc === null ? null
    : { id: c.card.mediaId, mime: c.card.mediaMime ?? 'image/png', composed: true, width: c.card.mediaWidth ?? null, height: c.card.mediaHeight ?? null, src: c.mediaSrc }
  const late = isLate(c, d)
  const err = d.noteError?.key === c.card.key
  const noteId = 'cr-note-' + String(n)
  const off = late ? ' disabled' : ''
  return html`<article class="${cardClass()} cr-item" id="i${String(n)}"${v === undefined ? '' : raw(' data-verdict="' + v.verdict + '"')}>
    <div class="cr-head"><b>${platformLabel(it.platform as never)}</b>
      ${late ? html`<span class="cr-late">فات موعده</span>` : html``}
      ${v === undefined ? html`` : html`<span class="cr-said">${SAID[v.verdict]}</span>`}</div>
    <p class="cr-when m-0"><b>يُنشر: ${whenPhrase(when.day, when.time)}</b> <span class="hint">${when.label}</span></p>
    <p class="hint m-0">${TIME_HINT}</p>
    <div class="cr-split">
      <div>
        ${media === null ? html`<div class="cr-noimg"><span>${NO_IMAGE}</span></div>` : html``}
        ${raw(nativePost({ platform: it.platform as never, id: post.id, author: { name: d.authors[it.platform] ?? d.orgName, kind: null }, text: post.text, when: when.time, media, poster: null, metrics: null, variant: 'feed' }))}
      </div>
      <form method="POST" action="${baseOf(d)}" class="cr-form">
        <input type="hidden" name="key" value="${c.card.key}"><input type="hidden" name="at" value="i${String(n)}">
        <div class="cr-acts">
          ${raw(button({ label: 'موافق', variant: 'primary', type: 'submit', icon: ICON.check, attrs: 'name="verdict" value="approve"' + off }))}
        </div>
        <details class="cr-edit"${err || v?.verdict === 'changes' ? raw(' open') : ''}>
          <summary class="${EDIT_BTN} tap"${late ? raw(' aria-disabled="true"') : ''}>أطلب تعديلًا</summary>
          <div class="cr-edit-body">
            <label class="cr-note" for="${noteId}">${NOTE_LABEL}</label>
            <textarea id="${noteId}" class="cr-note-in" name="note" rows="3" maxlength="${String(NOTE_MAX)}" placeholder="${NOTE_HINT}" autofocus${err ? raw(' aria-invalid="true" aria-describedby="' + noteId + '-err"') : ''}${raw(off)}>${v?.note ?? ''}</textarea>
            ${err ? html`<p class="field-err" id="${noteId}-err" role="alert">${NOTE_REQUIRED}</p>` : html``}
            ${raw(button({ label: 'أرسل طلب التعديل', variant: 'secondary', type: 'submit', attrs: 'name="verdict" value="changes"' + off }))}
          </div>
        </details>
      </form>
    </div>
  </article>`
}

/** ‏«الوقت غير مناسب؟» (D-478): العميلُ لا يغيّر الموعد، يكتبه للفريق. */
export const TIME_HINT = 'الوقت غير مناسب؟ اكتبه في الملاحظة'
export const NOTE_LABEL = 'ماذا تريد أن نغيّر؟'
export const NO_IMAGE = 'الصورة قيد الإعداد'
export const FOOT = 'صفحةُ مراجعةٍ خاصّةٌ بك — لا تشاركها'
export const EDIT_SOON = 'سيصلك رابطٌ جديد بالتعديل خلال يوم عمل'

/** ‏«6 صباحاً» و«3:30 مساءً» (D-478). */
export function hourPhrase(time: string): string {
  // ‏‏`clock` يكتب «7:00 ص»/«3:30 م» — فيُردّ إلى ساعة اليوم أوّلًا
  const ar = /^(\d{1,2}):(\d{2})\s*([صم])/u.exec(time)
  if (ar !== null) time = String((Number(ar[1]) % 12) + (ar[3] === 'م' ? 12 : 0)) + ':' + ar[2]!
  const [h, m] = time.split(':').map(Number)
  if (h === undefined || m === undefined || Number.isNaN(h) || Number.isNaN(m)) return time
  const h12 = h % 12 === 0 ? 12 : h % 12
  return String(h12) + (m === 0 ? '' : ':' + String(m).padStart(2, '0')) + ' ' + (h < 12 ? 'صباحاً' : 'مساءً')
}

/** ‏«الأحد 8 نوفمبر، 6 صباحاً» (D-478). */
export function whenPhrase(day: string, time: string): string {
  return dayLabel(day).replace('،', '') + '، ' + hourPhrase(time)
}

/** ‏فات موعدُه (D-470): لحظتُه قبل «الآن» ولم يُنشر. */
function isLate(c: ClientCard, d: ClientReviewData): boolean {
  return pastDue(c.card, d.zone, d.now ?? new Date())
}

/**
 * ‏**فات موعدُه** (D-479): منشورٌ لم يُنشر وموعدُه قبل `now` — لا يقبل رأيًا، لا في الصفحة ولا في الخادم ولا في «وافقتُ على الكلّ».
 */
export function pastDue(card: ReviewCard, zone: string | null, now: Date): boolean {
  if (card.post === null || card.post.status === 'published') return false
  const at = scheduledAt(card.item.day, card.item.time, zone)
  return at !== null && at.getTime() < now.getTime()
}

/**
 * ‏**المهلةُ أقربُ الموعدين** (D-478): انتهاءُ الرابط، أو أقربُ منشورٍ لم يُنشر ولم يفت — فرأيٌ بعد موعد النشر لا ينفع.
 */
export function dueAt(expiresAt: string | null, cards: readonly ClientCard[], zone: string | null, now: Date): string | null {
  let best = expiresAt === null ? Infinity : Date.parse(expiresAt)
  for (const c of cards) {
    if (c.card.post === null || c.card.post.status === 'published') continue
    const at = scheduledAt(c.card.item.day, c.card.item.time, zone)
    if (at !== null && at.getTime() > now.getTime() && at.getTime() < best) best = at.getTime()
  }
  return best === Infinity ? null : new Date(best).toISOString()
}

/**
 * ‏**التنقّلُ بلا سكربت** (D-457): «السابق» و«التالي» رابطان إلى `?i=` — يعملان في كلّ متصفّح، ويُحفظ الموضعُ في العنوان.
 */
function nextButton(d: ClientReviewData, n: number, total: number): Html {
  const href = baseOf(d) + '?i=' + (n + 1 < total ? String(n + 1) : 'end')
  return html`<div class="cr-next">${raw(button({ label: n + 1 < total ? 'التالي' : 'إنهاء', href, variant: 'secondary' }))}</div>`
}

function pager(d: ClientReviewData, n: number, total: number): Html {
  const href = (i: number | 'end'): string => baseOf(d) + '?i=' + String(i)
  return html`<nav class="cr-pager" aria-label="التنقّل بين المنشورات">
    ${n === 0 ? html`<span class="cr-pg-gap"></span>` : html`<a class="tap cr-pg" rel="prev" href="${href(n - 1)}">${raw(ICON.back)}<span>السابق</span></a>`}
    <span class="cr-pos" aria-current="step">المنشور ${String(n + 1)} من ${String(total)}</span>
    <a class="tap cr-pg" rel="next" href="${href(n + 1 < total ? n + 1 : 'end')}"><span>${n + 1 < total ? 'التالي' : 'إنهاء'}</span>${raw(ICON.go)}</a>
  </nav>`
}

/** ‏«شكرًا» (D-457): ما قاله العميلُ في كلّ منشور، وما بقي بلا رأي برابطه — وتذكيرٌ بأنّ الموافقة لا تنشر. */
function thanks(d: ClientReviewData, shown: readonly ClientCard[]): Html {
  const left = shown.findIndex((c) => !d.verdicts.has(c.card.key))
  return html`<section class="${cardClass()} cr-thanks m-celebrate" aria-labelledby="cr-ty">
    <img class="ob-art" src="${ART.win}" alt="" width="160" height="120">
    <h2 id="cr-ty" class="ob-hero m-0">${left === -1 ? 'شكرًا لك' : 'شكرًا — بقي القليل'}</h2>
    <p class="m-0">${left === -1 ? 'وصل رأيُك في كلّ المنشورات إلى الفريق.' : 'وصل ما قلتَه إلى الفريق، وبقيت منشوراتٌ بلا رأي.'} ${NOT_NOW}</p>
    <ol class="cr-sum">${shown.map((c, n) => {
      const v = d.verdicts.get(c.card.key)
      return html`<li><a class="tap" href="${baseOf(d) + '?i=' + String(n)}">افتح المنشور ${String(n + 1)} على ${platformLabel(c.card.item.platform as never)}</a> — ${v === undefined ? 'بلا رأيٍ بعد' : SAID[v.verdict]}</li>`
    })}</ol>
    ${[...d.verdicts.values()].some((v) => v.verdict === 'changes') ? html`<p class="m-0"><b>${EDIT_SOON}</b></p>` : html``}
    ${d.whatsapp === undefined || d.whatsapp === null ? html`` : html`<p class="m-0">${raw(button({ label: 'راسلنا على واتساب', href: 'https://wa.me/' + d.whatsapp, variant: 'secondary', attrs: 'rel="noopener"' }))}</p>`}
    ${left === -1 ? html`` : html`<p class="m-0">${raw(button({ label: 'أكمل المراجعة', href: baseOf(d) + '?i=' + String(left), variant: 'primary' }))}</p>`}
  </section>`
}

/** ‏«أطلب تعديلًا» بلا ملحوظة لا يقول للفريق شيئًا (D-470): الخادمُ يردّه بهذا الخطأ. */
export const NOTE_REQUIRED = 'اكتب ما تريد تغييره'
const NOTE_HINT = 'مثلاً: غيّر الصورة، اختصر النصّ'

/** ‏لحظةُ البند: يومُ المالك وساعتُه (D-384) بمنطقته — أو `null` إن لم تُقرأ. */
function scheduledAt(day: string, time: string, ownerZone: string | null): Date | null {
  const [y, mo, dd] = day.split('-').map(Number)
  const [h, mi] = time.split(':').map(Number)
  return localToUtc(y ?? 0, mo ?? 0, dd ?? 0, h ?? -1, mi ?? -1, ownerZone)
}

const DAY_MS = 86_400_000

function daysPhrase(n: number): string {
  if (n === 1) return 'يومٌ واحد'
  if (n === 2) return 'يومان'
  if (n % 100 >= 3 && n % 100 <= 10) return String(n) + ' أيام'
  return String(n) + ' يومًا'
}

/**
 * ‏**المهلةُ في سطرٍ واحد** (D-470، D-471): «باقٍ ٦ أيام · الجمعة 20 نوفمبر» — اليومُ وعددُ الأيام كلاهما بمنطقة القارئ
 * (العميل، وإلّا فالمالك)، والعددُ فرقُ أيّامٍ تقويميّة لا قسمةُ ميلّي‌ثوانٍ: فلا يُقرأ يومٌ قبل يومه، ولا «يومٌ واحد» لمهلةٍ تنتهي الليلة.
 * وبنبرة تنبيهٍ حين يبقى يومٌ أو أقلّ، و«انتهت المهلة» بعدها.
 */
export function deadline(expiresAt: string, now: Date, zone: string | null = null): { text: string; warn: boolean } {
  const end = Date.parse(expiresAt)
  if (!(end > now.getTime())) return { text: 'انتهت المهلة', warn: true }
  const day = dayKey(new Date(end), zone)
  const left = Math.round((Date.parse(day + 'T00:00:00Z') - Date.parse(dayKey(now, zone) + 'T00:00:00Z')) / DAY_MS)
  const label = dayLabel(day).replace('،', '')
  if (left <= 0) return { text: 'تنتهي اليوم · ' + label, warn: true }
  return { text: 'باقٍ ' + daysPhrase(left) + ' · ' + label, warn: left <= 1 }
}

/** ‏السطرُ الذي يطمئن (D-457): الموافقةُ رأيٌ يصل إلى الفريق، لا زرُّ نشر. */
const NOT_NOW = 'موافقتك لا تنشر شيئًا الآن: يُنشر المنشورُ في موعده المكتوب، بعد أن يعتمده الفريق.'

export function clientReviewScreen(d: ClientReviewData): string {
  const shown = d.cards.filter((c) => c.card.post !== null)
  const done = shown.filter((c) => d.verdicts.has(c.card.key)).length
  const errAt = d.noteError === undefined ? -1 : shown.findIndex((c) => c.card.key === d.noteError?.key)
  const at = errAt === -1 ? clientAt(d.at ?? null, shown, d.verdicts) : errAt
  const now = d.now ?? new Date()
  const dueIso = dueAt(d.expiresAt, shown, d.zone, now)
  const due = dueIso === null ? null : deadline(dueIso, now, d.clientZone ?? d.zone)
  const cur = at === 'end' ? null : shown[at]!
  // ‏ما فات موعدُه لا يُعدّ ولا يُعرض في تأكيد «وافقتُ على الكلّ» (D-479)
  const left = shown.filter((c) => !d.verdicts.has(c.card.key) && !pastDue(c.card, d.zone, now))
  const logo = d.logoUrl ?? null
  return html`<main class="cr-page" data-surface="onboard">
    <header class="ph-hero cr-hero">
      <span class="cr-brand">${logo === null ? html`<span class="cr-mark" aria-hidden="true">${d.initials}</span>` : html`<img class="cr-logo" src="${logo}" alt="" width="40" height="40" referrerpolicy="no-referrer">`}<b>${d.orgName}</b></span>
      <h1 class="ph-title">راجع منشوراتك</h1>
      <p class="ph-lede m-0">كلُّ منشورٍ كما سيظهر في منصّته، واحدًا بعد واحد. قل «موافق» أو «أطلب تعديلًا» واكتب ما تريد تغييره — يصل إلى الفريق فورًا.</p>
      <div class="ph-kpis">
        <div class="ph-kpi"><b>راجعتَ ${String(done)} من ${String(shown.length)}</b><span>قلتَ فيها رأيك</span></div>
        ${due === null ? html`<div class="ph-kpi"><b>دائم</b><span>رابطُك يفتح كلَّ خطّةٍ جديدة</span></div>`
          : html`<div class="ph-kpi cr-due"${due.warn ? raw(' data-tone="warn"') : ''}><b>${due.text}</b><span>آخرُ موعدٍ لرأيك</span></div>`}
      </div>
    </header>
    ${d.saved && at !== 'end' ? html`<p class="cr-saved" role="status">حُفظ رأيك. شكرًا لك.</p>` : html``}
    ${shown.length === 0
      ? html`<div class="${cardClass()}"><h2 class="m-0">لا منشوراتَ مكتوبةً بعد</h2><p class="hint m-0">افتح الرابطَ نفسَه لاحقًا: تظهر هنا حين تُكتب.</p></div>`
      : cur === null || at === 'end' ? thanks(d, shown)
      : html`${pager(d, at, shown.length)}<p class="cr-not-now">${NOT_NOW}</p><div class="cr-list">${item(cur, d, at)}</div>${nextButton(d, at, shown.length)}`}
    ${left.length === 0 ? html`` : approveAll(baseOf(d), left, at === 'end' || at === shown.length - 1)}
    <p class="cr-foot">${FOOT}</p>
    <p class="cr-powered">بإدارة صدى</p>
  </main>`.value
}

/** ‏عنوانُ المنشور في تأكيد «وافقتُ على الكلّ»: أوّلُ سطرٍ منه مقصوصًا. */
function titleOf(c: ClientCard): string {
  const t = Array.from(((c.card.post?.text ?? '').trim().split('\n')[0] ?? ''))
  return t.length > 60 ? t.slice(0, 60).join('') + '…' : t.join('')
}

/**
 * **«وافقتُ على الكلّ (N)»** (D-453، D-470، D-478): يُرسم معطَّلًا حتّى يبلغ العميلُ آخرَ منشور — بلا سكربت يُفعَّل في الصفحة
 * الأخيرة وحدها (و«شكرًا»). ويفتح تأكيدًا بعناوين المنشورات قبل الإرسال، ويكتب «موافق» لكلّ بندٍ لم يُقَل فيه رأي.
 */
function approveAll(action: string, left: readonly ClientCard[], last: boolean): Html {
  const label = 'وافقتُ على الكلّ (' + String(left.length) + ')'
  if (!last) {
    return html`<div class="${cardClass()} cr-all" data-approve-all="locked">
      <p class="m-0 hint" id="cr-all-why">بلغ آخرَ منشورٍ لتوافق عليها كلِّها مرّةً واحدة.</p>
      ${raw(button({ label, variant: 'secondary', type: 'button', icon: ICON.check, attrs: 'disabled aria-describedby="cr-all-why"' }))}
    </div>`
  }
  return html`<form method="POST" action="${action}" class="${cardClass()} cr-all" data-approve-all="open">
    <input type="hidden" name="all" value="1"><input type="hidden" name="verdict" value="approve">
    <details class="cr-all-confirm"><summary class="${ALL_BTN} tap">${label}</summary>
      <p class="m-0"><b>توافق على هذه المنشورات:</b></p>
      <ol class="cr-sum">${left.map((c) => html`<li>${titleOf(c)}</li>`)}</ol>
      <p class="m-0 hint">وما طلبتَ تعديلَه يبقى كما هو.</p>
      ${raw(button({ label: 'نعم، وافق عليها', variant: 'primary', type: 'submit', icon: ICON.check }))}
    </details>
  </form>`
}

/** الرابطُ لا يفتح شيئًا — جوابٌ واحد لكلّ سبب: لا يوجد، انتهى، أُلغي، أو خطّةٌ أحدث. */
export function clientReviewGone(): string {
  return html`<main class="cr-page"><div class="${cardClass()}">
    <h1 class="m-0">هذا الرابطُ لم يعد يعمل</h1>
    <p class="hint m-0">انتهت مدّتُه أو أُلغي أو صارت للخطّة نسخةٌ أحدث. اطلب من الفريق رابطًا جديدًا.</p></div></main>`.value
}

/**
 * **بابُ العودة بالبريد** (D-460): العميلُ يكتب بريدَه، فإن سجّله الفريقُ له وصله رابطُ دخول. بلا كلمة مرور، وبلا سكربت،
 * والجوابُ بعد الإرسال واحدٌ طابق البريدُ أم لا — فلا يُعلَم منه أيُّ العناوين مسجّل.
 */
export function clientEnterScreen(d: { readonly sent: boolean; readonly gone?: boolean }): string {
  return html`<main class="cr-page" data-surface="onboard"><div class="${cardClass()} stack">
    <h1 class="m-0">${d.gone === true ? 'هذا الرابطُ لم يعد يعمل' : 'ادخل إلى صفحة مراجعتك'}</h1>
    ${d.gone === true ? html`<p class="hint m-0">لعلّ الفريقَ جدّده أو ألغاه. اكتب بريدَك، فإن كان مسجّلًا لك وصلك رابطُ دخولٍ جديد.</p>` : html``}
    ${d.sent
      ? html`<p class="cr-saved m-0" role="status">إن كان هذا البريدُ مسجّلًا لدى الفريق فقد وصلك رابطُ دخولٍ يعمل سبعةَ أيّام. افتح بريدك.</p>`
      : html`<form method="POST" action="/c" class="stack">
      ${raw(field({ id: 'ce-email', label: 'بريدُك الذي سجّله الفريق',
        control: '<input type="email" id="ce-email" name="email" required autocomplete="email" inputmode="email" dir="ltr" maxlength="254">' }))}
      <div class="cr-acts">${raw(button({ label: 'أرسل لي رابطَ دخول', variant: 'primary', type: 'submit' }))}</div>
    </form>`}
    <p class="hint m-0">لا كلمةَ مرور: الرابطُ في بريدك هو الدخول.</p>
  </div></main>`.value
}
