/**
 * **صفحةُ العميل** (D-353): خطّةٌ واحدة يراها العميلُ بلا حساب — كلُّ منشورٍ بشكل منصّته، وأمامه «موافق» و«أطلب تعديلًا»
 * بملحوظة. لا تنقُّلَ إلى اللوحة، ولا اسمَ حسابٍ ولا إعداد: ما يراه هو ما سيُنشر، وقرارُه.
 */
import { html, raw, type Html } from './html'
import { nativePost } from './nativePost'
import { button } from './components/button'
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
}

/** ‏الموضعُ الذي يُعرض: رقمُ منشورٍ أو شاشةُ «شكرًا». */
export function clientAt(at: ClientReviewData['at'], shown: readonly ClientCard[], verdicts: ReadonlyMap<string, VerdictRow>): number | 'end' {
  if (typeof at === 'number' && at >= 0 && at < shown.length) return at
  if (typeof at === 'number' || at === 'end') return 'end'
  const first = shown.findIndex((c) => !verdicts.has(c.card.key))
  return first === -1 ? 'end' : first
}

const baseOf = (d: ClientReviewData): string => d.base ?? '/r/' + d.token

const SAID: Readonly<Record<VerdictRow['verdict'], string>> = { approve: 'وافقتَ عليه', changes: 'طلبتَ تعديله' }

function item(c: ClientCard, d: ClientReviewData, n: number): Html {
  const it = c.card.item
  const post = c.card.post
  if (post === null) return html``
  const when = clientWhen(it.day, it.time, d.zone, d.clientZone)
  const local = when.time
  const v = d.verdicts.get(c.card.key)
  const media = c.card.mediaId === null || c.mediaSrc === null ? null
    : { id: c.card.mediaId, mime: c.card.mediaMime ?? 'image/png', composed: true, width: c.card.mediaWidth ?? null, height: c.card.mediaHeight ?? null, src: c.mediaSrc }
  const action = baseOf(d)
  return html`<article class="${cardClass()} cr-item" id="i${String(n)}"${v === undefined ? '' : raw(' data-verdict="' + v.verdict + '"')}>
    <div class="cr-head"><b>${platformLabel(it.platform as never)}</b><span class="ago">${dayLabel(when.day)} · ${when.label}</span>
      ${v === undefined ? html`` : html`<span class="cr-said">${SAID[v.verdict]}</span>`}</div>
    ${raw(nativePost({ platform: it.platform as never, id: post.id, author: { name: d.authors[it.platform] ?? d.orgName, kind: null }, text: post.text, when: local, media, poster: null, metrics: null, variant: 'feed' }))}
    <form method="POST" action="${action}" class="cr-form">
      <input type="hidden" name="key" value="${c.card.key}"><input type="hidden" name="at" value="i${String(n)}">
      <label class="cr-note"><span>ملحوظةٌ للفريق (اختياريّة)</span>
        <textarea name="note" rows="2" maxlength="${String(NOTE_MAX)}">${v?.note ?? ''}</textarea></label>
      <div class="cr-acts">
        ${raw(button({ label: 'موافق', variant: 'primary', type: 'submit', icon: ICON.check, attrs: 'name="verdict" value="approve"' }))}
        ${raw(button({ label: 'أطلب تعديلًا', variant: 'secondary', type: 'submit', attrs: 'name="verdict" value="changes"' }))}
      </div>
    </form>
  </article>`
}

/**
 * ‏**التنقّلُ بلا سكربت** (D-457): «السابق» و«التالي» رابطان إلى `?i=` — يعملان في كلّ متصفّح، ويُحفظ الموضعُ في العنوان.
 */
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
      return html`<li><a class="tap" href="${baseOf(d) + '?i=' + String(n)}">المنشور ${String(n + 1)} · ${platformLabel(c.card.item.platform as never)}</a> — ${v === undefined ? 'بلا رأيٍ بعد' : SAID[v.verdict]}</li>`
    })}</ol>
    ${left === -1 ? html`` : html`<p class="m-0">${raw(button({ label: 'أكمل المراجعة', href: baseOf(d) + '?i=' + String(left), variant: 'primary' }))}</p>`}
  </section>`
}

/** ‏السطرُ الذي يطمئن (D-457): الموافقةُ رأيٌ يصل إلى الفريق، لا زرُّ نشر. */
const NOT_NOW = 'موافقتك لا تنشر شيئًا الآن: يُنشر المنشورُ في موعده المكتوب، بعد أن يعتمده الفريق.'

export function clientReviewScreen(d: ClientReviewData): string {
  const shown = d.cards.filter((c) => c.card.post !== null)
  const done = shown.filter((c) => d.verdicts.has(c.card.key)).length
  const pending = shown.length - done
  const at = clientAt(d.at ?? null, shown, d.verdicts)
  const cur = at === 'end' ? null : shown[at]!
  return html`<main class="cr-page" data-surface="onboard">
    <header class="ph-hero cr-hero">
      <span class="cr-brand"><span class="cr-mark" aria-hidden="true">${d.initials}</span><b>${d.orgName}</b></span>
      <h1 class="ph-title">راجع منشوراتك</h1>
      <p class="ph-lede m-0">كلُّ منشورٍ كما سيظهر في منصّته، واحدًا بعد واحد. قل «موافق» أو «أطلب تعديلًا» واكتب ما تريد تغييره — يصل إلى الفريق فورًا.</p>
      <div class="ph-kpis">
        <div class="ph-kpi"><b>${String(done)}<em> / ${String(shown.length)}</em></b><span>قلتَ فيها رأيك</span></div>
        ${d.expiresAt === null ? html`<div class="ph-kpi"><b>دائم</b><span>رابطُك يفتح كلَّ خطّةٍ جديدة</span></div>`
          : html`<div class="ph-kpi"><b>${dayLabel(d.expiresAt.slice(0, 10))}</b><span>آخرُ يومٍ يعمل فيه الرابط</span></div>`}
      </div>
    </header>
    ${d.saved ? html`<p class="cr-saved" role="status">حُفظ رأيك. شكرًا لك.</p>` : html``}
    ${pending < 2 ? html`` : approveAll(baseOf(d), pending)}
    ${shown.length === 0
      ? html`<div class="${cardClass()}"><h2 class="m-0">لا منشوراتَ مكتوبةً بعد</h2><p class="hint m-0">افتح الرابطَ نفسَه لاحقًا: تظهر هنا حين تُكتب.</p></div>`
      : cur === null || at === 'end' ? thanks(d, shown)
      : html`${pager(d, at, shown.length)}<p class="cr-not-now">${NOT_NOW}</p><div class="cr-list">${item(cur, d, at)}</div>`}
    <p class="cr-foot">صفحةُ مراجعةٍ خاصّةٌ بك — لا تشاركها.</p>
    <p class="cr-powered">بإدارة صدى</p>
  </main>`.value
}

/**
 * **«اعتمد الكلّ»** (D-453): نموذجٌ واحدٌ بلا سكربت يكتب «موافق» لكلّ بندٍ لم يقل فيه العميلُ رأيًا بعد — وما طلب تعديلَه
 * يبقى كما هو. والقرارُ على بصمة كلّ بندٍ كما لو ضُغط «موافق» عليه، فحارسُ الجدولة (D-412/D-425) يقرؤه كما يقرأ الواحد.
 */
function approveAll(action: string, pending: number): Html {
  return html`<form method="POST" action="${action}" class="${cardClass()} cr-all">
    <input type="hidden" name="all" value="1"><input type="hidden" name="verdict" value="approve">
    <p class="m-0"><b>${String(pending)} منشوراتٍ بانتظار رأيك.</b> إن رضيتَها كلَّها فاعتمدها بضغطةٍ واحدة — وما طلبتَ تعديلَه يبقى كما هو.</p>
    ${raw(button({ label: 'اعتمد الكلّ', variant: 'primary', type: 'submit', icon: ICON.check }))}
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
