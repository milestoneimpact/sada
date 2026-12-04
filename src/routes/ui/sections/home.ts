/**
 * رأسُ الرئيسيّة (D-177 · D-194): **خطوتُك التالية، ثمّ القمعُ وشريطُ الأسبوع، ثمّ المنصّات**.
 *
 * ثلاثُ طبقاتٍ تجيب ثلاثةَ أسئلةٍ بترتيبها: ماذا أفعل الآن؟ أين أنا من الرحلة؟
 * وأيُّ منصّةٍ متّصلةٌ وأيُّها لا؟ وما تحتها (ما ينتظرك، وما وقع، والمال، وصحّةُ
 * الدورات) يبقى كما كان — لكن بعد الجواب لا قبله.
 *
 * والحكمُ كلُّه في `lib/home.ts` نقيًّا مختبَرًا؛ وهنا رسمٌ وتهريبٌ فحسب.
 */
import { escapeHtml } from '../escape'
import { panelHref } from '../../../lib/nav/panes'
import {
  firstRun, firstWin, journeySteps, nextAction,
  type FirstRun, type FirstWin, type HomeFacts, type JourneyStep,
} from '../../../lib/home'
import { channelHealth } from '../../../lib/channels'
import { num, parseSqliteUtc } from '../../../lib/format'
import { clock, dayKey, dayKeyLabel, localParts } from '../../../lib/time/zone'
import { ART } from '../art'
import { platformLabel } from '../../../lib/oauth/providers'

import { LOGOS } from '../logos'
import { html, raw, type Html } from '../html'
import { card } from '../components/card'
// ‏باسمٍ آخر: «button» اسمُ حقلٍ في حال المنصّة (`h.button`)، وحارسُ القالب يقرأ الاسم
import { button as kitButton } from '../components/button'
import { todayKey } from '../../../lib/time/zone'
import { SPAN_LABEL, spanDays } from '../../../lib/plan/prompt'
import type { StoredPlan } from '../../../lib/plan/job'
import { dayLabel, shift } from '../planReviewView'

const ar = num
import { RUNG_MARK } from '../parts'
import { statusBadge } from '../components/badge'
import { glyph } from '../icons'
import { dayBars } from '../chart'
import { total } from '../../../lib/home'


/*
 * ‏ومحطّةُ النشر تقول «فشلت» لا «ساقطة» (الخطّة 8.2): علامةُ السلّم المشتركة تبقى
 * ‏لدرجاته ونقاطه، والمحطّةُ هنا منشورٌ فشل — والكلمةُ كلمةُ المالك
 */
const STEP_LABEL: Readonly<Partial<Record<JourneyStep['state'], string>>> = { failed: 'فشلت' }

/**
 * ‏**رحلةُ المنشور خطَّ مراحلَ عموديًّا** (SPEC-v1 §6.1 · D-381، بدل أشرطة D-194): الشريطُ بطول العدد كان يُقرأ «تقدّمًا» وهو
 * ‏عدد، فتطول «المسوّدة» وتقصر «النتائج» ولا يُفهم لماذا. فصارت كلُّ مرحلةٍ دائرةَ حالٍ على خطٍّ واحد، واسمَها وعددَها وسطرَها.
 * ‏**والمرحلةُ المميَّزة وحدَها مغسولةٌ بلون حالها** (`--warn-wash` لما ينتظرك، `--bad-wash` لما فشل) — سبعُ برتقاليّاتٍ ضجيج.
 * ‏ومرحلةٌ «تامّة» لم يمرّ بها شيء (النتائج 0) لا تلبس «تامّة»: تُرسَم «تنتظر» — فلا يُقرأ الصفرُ إنجازًا.
 */
function leg(s: JourneyStep, i: number, focus: number): string {
  const shown = s.state === 'done' && s.count === 0 ? 'waiting' : s.state
  const mark = RUNG_MARK[shown]
  const tone = shown === 'now' && i !== focus ? 'idle' : mark.cls
  return `<li data-state="${shown}"${i === focus ? ' data-focus' : ''}><a href="${escapeHtml(s.href)}">
      <span class="js-dot" data-tone="${tone}" aria-hidden="true">${glyph(mark.g)}</span>
      <span class="js-t"><b>${escapeHtml(s.title)}</b>${statusBadge(tone, mark.g, escapeHtml(STEP_LABEL[shown] ?? mark.label))}</span>
      <span class="js-n num">${s.count}</span>
      <span class="js-note">${escapeHtml(s.note)}</span></a></li>`
}

const WEEKDAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت']
/**
 * **والاسمُ القصيرُ على الهاتف** (D-325): «الأربعاء» ‏15px ثخينًا أعرضُ من عمودٍ ‏43px عند ‏390، فالتصقت الأسماءُ بجاراتها
 * («الخميسالجمعة») — والصفحةُ لا تفيض فلم يره مدقّق. فالاسمُ بلا «ال» تحت «sm»، والكاملُ فوقها، واحدٌ يُرى ويُقرأ في المرّة.
 */
const WEEKDAYS_SHORT = ['أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت']
/** والحرفُ الواحدُ تحت «xs» كتقويم الهاتف — و«الخميس» وحدَه ‏42px لا يسعه عمودُ ‏320 ولو قصُر. */
const WEEKDAYS_MIN = ['ح', 'ن', 'ث', 'ر', 'خ', 'ج', 'س']

/**
 * ‏**«هذا الأسبوع» ويُنشر اليومَ فيه** (SPEC-v1 §6.1 · D-381): كانا بطاقتين، و«يُنشر اليوم» صندوقٌ كاملٌ لعبارةٍ فارغة. فصار اليومُ
 * ‏أوّلَ الشريط بإطار العلامة، وما يخرج فيه قائمةٌ تحت الشريط بساعته ومنصّته. وسبعةُ أيّامٍ من اليوم **بتوقيت المالك**، في كلٍّ
 * ‏مربّعُ شعارٍ بلون منصّته (`--pf-*`) لكلّ منشورٍ مجدول وعددُها. **والمربّعُ لا النقطة** (D-325 باقٍ، أقوى من نصّ المواصفة):
 * ‏نقطةُ X ونقطةُ TikTok سوداوان لا تُفرَّقان (ΔE_OK ‏1.7)، والرمزُ الأبيضُ يفرّقهما. **ويومٌ فيه منشوراتٌ يُفتح** (`details` باسمٍ
 * ‏واحد، فلا يُفتح يومان معًا): قائمةُ منشوراته بساعاتها، بلا سكربت ومن لوحة المفاتيح.
 */
function week(items: readonly { platform: string; at: string }[], now: Date, zone: string | null): string {
  const key = (d: Date): string => { const p = localParts(d, zone); return `${p.year}-${p.month}-${p.day}` }
  const days = Array.from({ length: 7 }, (_, i) => new Date(now.getTime() + i * 86_400_000))
  const by = new Map<string, { platform: string; at: string; d: Date }[]>()
  for (const it of items) {
    const at = parseSqliteUtc(it.at)
    if (at === null || at.getTime() < now.getTime() - 3_600_000) continue
    const k = key(at)
    by.set(k, [...(by.get(k) ?? []), { platform: it.platform, at: it.at, d: at }])
  }
  for (const v of by.values()) v.sort((x, y) => x.d.getTime() - y.d.getTime())
  const total = days.reduce((n, d) => n + (by.get(key(d))?.length ?? 0), 0)
  const timed = (list: readonly { platform: string; at: string }[]): string => list.map((it) => html`<li><bdi dir="ltr" class="num">${clock(it.at, zone)}</bdi>
      <span class="td-pf">${raw(LOGOS[it.platform] ?? '')}${platformLabel(it.platform as never)}</span></li>`.value).join('')
  const cols = days.map((d, i) => {
    const p = localParts(d, zone)
    const list = by.get(key(d)) ?? []
    const pfs = list.map((x) => x.platform)
    // ‏والمنصّاتُ بأسمائها في اسم المربّعات (D-323): اللونُ وحدَه لا يقول المنصّة
    const names = pfs.map((pf) => platformLabel(pf)).join(' · ')
    const day = i === 0
      ? 'اليوم'
      : html`<span class="wk-long" aria-hidden="true">${WEEKDAYS[p.weekday] ?? ''}</span><span class="wk-short" aria-hidden="true">${
        WEEKDAYS_SHORT[p.weekday] ?? ''}</span><span class="wk-min" aria-hidden="true">${WEEKDAYS_MIN[p.weekday] ?? ''}</span><span class="vh">${WEEKDAYS[p.weekday] ?? ''}</span>`.value
    const cell = `<span class="wk-d">${day}</span>
      <span class="wk-n num">${p.day}</span>
      <span class="wk-dots" role="img" aria-label="${pfs.length === 0 ? 'لا منشور' : escapeHtml(String(pfs.length) + ' منشور: ' + names)}">${pfs.slice(0, 6).map((pf) =>
        `<span class="wk-pf" data-pf="${escapeHtml(pf)}">${LOGOS[pf] ?? ''}</span>`).join('')}</span>
      <span class="wk-c num">${pfs.length === 0 ? '—' : pfs.length}</span>`
    // ‏واليومُ يُفتح كغيره (§6.1.5): ما يخرج اليومَ في خانته المميَّزة، لا صندوقًا ثانيًا تحت الشريط
    const body = list.length === 0 ? cell
      : html`<details class="wk-day" name="wk"><summary>${raw(cell)}</summary><ol class="td-list wk-pop">${raw(timed(list))}</ol></details>`.value
    return `<li${i === 0 ? ' data-today' : ''}>${body}</li>`
  }).join('')
  return `<div class="card home-card" role="region" aria-labelledby="wk-t">
    <div class="card-head"><h2 id="wk-t">هذا الأسبوع</h2><div class="grow"></div>
      <span class="ago">${total} تنتظر موعد نشرها</span></div>
    <ol class="wk">${cols}</ol>
    <p class="hint wk-hint">${total === 0 ? 'لا شيء ينتظر موعد نشره في الأيّام السبعة — وافق على منشورٍ واختر له موعدًا.' : 'كلّ مربّعٍ منشورٌ بشعار منصّته، وافتح اليوم لترى ساعاته.'}</p>
  </div>`
}

/**
 * المحطّةُ المميَّزة — **ما يتكلّم عنه الفعلُ فوقها**، ثمّ الساقطة، ثمّ أوّلُ ما ينتظرك.
 *
 * كانت أوّلَ «تنتظرك» أو «فشلت» بترتيبها، فسبقت «المصدر» (تحليلٌ مدفوع) فشلَ منشورٍ
 * يقوله الفعلُ فوقها — والرحلةُ تقول غيرَ ما يقوله الفعل.
 */
function focusOf(trip: readonly JourneyStep[], step: JourneyStep['key'] | undefined): number {
  const live = (s: JourneyStep): boolean => s.state === 'now' || s.state === 'failed'
  const named = step === undefined ? -1 : trip.findIndex((s) => s.key === step && live(s))
  if (named >= 0) return named
  const failed = trip.findIndex((s) => s.state === 'failed')
  return failed >= 0 ? failed : trip.findIndex(live)
}

/** التحيّةُ بساعة المالك لا بساعة الخادم (D-265). */
export function greeting(now: Date, zone: string | null): string {
  const h = localParts(now, zone).hour
  return h >= 4 && h < 12 ? 'صباح الخير' : h >= 12 && h < 17 ? 'نهارك سعيد' : 'مساء الخير'
}

/**
 * ‏أربعةُ أرقامٍ من العدّ المجمَّع نفسِه — لا رقمَ يُخترَع — **في بطاقةٍ واحدةٍ مضغوطة** (SPEC-v1 §6.1، 5.4): كانت أربعَ بطاقاتٍ
 * ‏أصفارًا تحتلّ أفضلَ مساحة. **والصفرُ لا يُرى بلا سياق** (مبدأ «الثقة»): تحته سطرٌ يقول ماذا يعني وماذا يُفعل.
 */
function stats(f: HomeFacts): string {
  const failed = Object.values(f.counts.perPlatform).reduce((n, p) => n + (p.recentFailed ?? p.failed), 0)
  // ‏والحافّةُ الملوّنة لما ليس صفرًا وحدَه، و«بانتظار قرارك» محايدة (D-325)
  const cells: readonly [string, number, string, string, string][] = [
    ['تنتظر موعد نشرها', total(f.counts, 'queued'), '#posts', 'sched', 'وافق على منشورٍ واختر موعده'],
    ['نُشرت هذا الأسبوع', f.counts.publishedWeek, '#results', 'ok', 'لم يُنشر شيء بعد'],
    ['فشلت هذا الأسبوع', failed, '#posts', 'bad', 'لا فشل هذا الأسبوع'],
  ]
  return `<ul class="hstats">${cells.map(([k, n, href, tone, zero]) =>
    `<li data-tone="${n === 0 ? 'idle' : tone}"><a href="${escapeHtml(href)}"><span class="hs-k">${escapeHtml(k)}</span>
      <b class="hs-n num">${n}</b>${n === 0 ? `<span class="hs-z">${escapeHtml(zero)}</span>` : ''}</a></li>`).join('')}</ul>`
}

/** ما كُتب في أربعة عشر يومًا بتوقيت المالك — من المنشورات المرسومة وحدها. */
/** «ما كُتب في أسبوعين» — في «الكلفة وما وقع» المطويّة منذ D-309: سجلٌّ يُقرأ لا قرارٌ يُتّخذ. */
export function activityCard(f: HomeFacts, now: Date): string {
  const key = (d: Date): string => { const p = localParts(d, f.zone); return `${p.year}-${p.month}-${p.day}` }
  const by = new Map<string, number>()
  for (const at of f.written ?? []) {
    const d = parseSqliteUtc(at)
    if (d !== null) by.set(key(d), (by.get(key(d)) ?? 0) + 1)
  }
  const rows = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(now.getTime() - (13 - i) * 86_400_000)
    const p = localParts(d, f.zone)
    return { label: i === 13 ? 'اليوم' : `${p.day}/${p.month}`, value: by.get(key(d)) ?? 0 }
  })
  return `<div class="card home-card">
    <div class="card-head"><h2>ما كُتب في أسبوعين</h2><div class="grow"></div>
      <span class="ago">من آخر ستّين منشورًا</span></div>
    ${dayBars(rows, {
      title: 'لا منشورات في أسبوعين',
      html: 'اكتب فكرة في جملة، وصدى يحوّلها مسوّدة لكلّ قناة.',
      action: '<a class="btn btn-primary btn-sm" href="/panel#idea">اكتب فكرة</a>',
    })}
  </div>`
}

/**
 * ‏**كلمةُ الشدّة بجانب النقطة** (D-449 · WCAG 1.4.1): اللونُ وحدَه لا يقول «عاجل» لمن لا يميّز الأحمر من البرتقاليّ.
 */
export function sevWord(kind: 'bad' | 'warn' | 'ok'): string {
  return kind === 'bad' ? '<b class="sev">عاجل:</b> ' : kind === 'warn' ? '<b class="sev">تنبيه:</b> ' : ''
}

const FR_MARK = {
  done: { g: '●', cls: 'ok', label: 'تمّت' },
  now: { g: '◍', cls: 'warn', label: 'الآن' },
  waiting: { g: '○', cls: 'idle', label: 'تنتظر' },
} as const

/**
 * ‏**حلقةُ التقدّم** (D-455): ‏SVG يُرسَم على الخادم — قوسٌ بطول ما تمّ من ثلاث، ورقمُه في وسطه. لا سكربتَ ولا رسمٌ ملفّ: الحلقةُ
 * ‏معلومةٌ تتبدّل بالحال، والرسومُ الملفّاتُ زخرفٌ ثابت. ولونُها من الرموز بالصنف لا بسِمة (`.ob-ring .arc`)، فتتبع الثيمين.
 */
function ring(done: number, of: number): string {
  const r = 26
  const c = 2 * Math.PI * r
  const off = (c * (1 - done / of)).toFixed(2)
  return html`<svg class="ob-ring" viewBox="0 0 64 64" width="64" height="64" role="img" aria-label="تمّت ${String(done)} من ${String(of)}">
    <circle class="trk" cx="32" cy="32" r="${String(r)}" fill="none" stroke-width="6"/>
    <circle class="arc" cx="32" cy="32" r="${String(r)}" fill="none" stroke-width="6" stroke-linecap="round" stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${off}" transform="rotate(-90 32 32)"/>
    <text x="32" y="32" text-anchor="middle" dominant-baseline="central">${String(done)}/${String(of)}</text></svg>`.value
}

/** ‏«غدًا 9:00 ص» — اليومُ بكلمته إن قرُب، والساعةُ بتوقيت المالك. */
function whenWord(at: string, now: Date, zone: string | null): string {
  const key = dayKey(at, zone)
  const word = key === dayKey(now, zone) ? 'اليوم' : key === dayKey(new Date(now.getTime() + 86_400_000), zone) ? 'غدًا' : dayKeyLabel(key)
  return word + ' ' + clock(at, zone)
}

/** ‏صنفُ عدّاد الخطوة (D-466): الاسمُ كاملًا حرفيًّا ليراه مدقّقُ الأصناف، والحركةُ في 05-moment. */
const COUNT_CLASS = ['ob-count', 'ob-count n2', 'ob-count n3'] as const

/**
 * ‏**لحظةُ أوّل اعتماد** (D-455 · تقرير الانطباع الأوّل §٥ المرحلة ٢ ‏٤): «سيُنشر غدًا 9:00 ص على LinkedIn» بحركة `celebrate` — وهي
 * ‏نفسُها كتلةُ تأكيدٍ واضحةٌ بلا سكربت (الحركةُ زينةٌ تسكن لمن قلّلها، والجملةُ هي الخبر). و`role="status"` يعلنها حين يبدّلها
 * ‏السكربتُ بعد «اعتمد · غدًا» بلا تحميل، ولا يعلنها رسمُ الصفحة.
 */
function winBlock(w: FirstWin, now: Date, zone: string | null): Html {
  const where = w.platform === null ? '' : platformLabel(w.platform)
  const line = w.at === null
    ? html`وافقتَ عليه ولم يُحدَّد موعدُه بعد — اختر له موعدًا من «بانتظار قرارك».`
    : html`سيُنشر <bdi>${whenWord(w.at, now, zone)}</bdi>${where === '' ? '' : html` على <bdi>${where}</bdi>`}.`
  const body = html`${ART.win ? html`<img class="ob-art" src="${ART.win}" alt="" width="96" height="72">` : html``}
    <p class="m-0"><b>وافقتَ على أوّل منشور.</b> ${line}<span class="why">ولا يُنشر شيءٌ قبل موعده؛ ويُسحب الموعدُ من «المنشورات» متى شئت.</span></p>`.value
  return raw(card({ variant: 'alert', tone: 'ok', classes: 'ob-win m-celebrate mt-3', attrs: 'role="status"', body }))
}

/**
 * ‏**البدءُ الموجَّه** (D-455، بدل قائمة D-326 · خطّة التصميم 5.5 «أوّل تشغيل»): سطحُ تهيئةٍ (`data-surface="onboard"`) أوّلَ
 * ‏الرئيسيّة — رأسٌ بتدرّج العلامة وحلقةُ تقدّم، ثمّ ثلاثُ بطاقاتٍ مرسومة: اربط قناة، اكتب أوّل منشورٍ واعتمده، ضع خطّة الشهر.
 * ‏**ولكلّ خطوةٍ فعلُها حين تكون الآن، وهو الزرُّ الأوّليُّ الواحد** (بدل صفّ «خطوتك التالية» الذي كان يكرّره): الأولى إلى مساعد
 * ‏أوّل منصّة (`setupHref`) أو ربطها إن ضُبط، والثانيةُ بابُ الفكرة أو أوّلُ مسوّدةٍ تنتظر، والثالثةُ بابُ الخطّة. وحين يقول
 * ‏`nextAction` أمرًا عاجلًا (`bad`) يبقى صفُّه أوّليًّا، وفعلُ الخطوة ثانويًّا — فلا أوّليّان. وتختفي البطاقةُ حين يكتمل البدء.
 */
function firstRunCard(run: FirstRun, f: HomeFacts, now: Date, urgent: boolean): string {
  const done = run.steps.filter((x) => x.done).length
  const doors = f.channels
    .filter((c) => c.spec.built && c.accounts.length === 0)
    .map((c) => ({ c, h: channelHealth(c, now) }))
    .filter((x) => x.h.button !== null && (x.h.kind === 'setup' || x.h.kind === 'connectable'))
  const variant = urgent ? 'secondary' as const : 'primary' as const
  const go = (label: string, href: string): Html => html`<span class="ob-act">${raw(kitButton({ label, href, variant }))}</span>`
  const first = doors[0]
  const text: Readonly<Record<FirstRun['steps'][number]['key'], { what: string; why: string; act: Html }>> = {
    link: {
      what: 'اربط قناة',
      why: 'صدى يكتب ولا ينشر حتّى تربط منصّة. اختر واحدة ثمّ وافق على صفحتها.',
      act: first === undefined ? go('افتح الحسابات', '/panel/channels') : html`${go('اربط ' + first.c.spec.label, first.h.button!.href)}${doors.length < 2 ? html`` : html`<span class="why">أو: ${doors.slice(1).map((x, i) => html`${i === 0 ? '' : ' · '}<a class="tap" href="${x.h.button!.href}">${x.c.spec.label}</a>`)}</span>`}`,
    },
    approve: {
      what: run.written ? 'وافق على أوّل منشور' : 'اكتب أوّل منشور ووافق عليه',
      why: 'فكرةٌ بجملة تكفي. ينتظر موعده ثمّ يُنشر — ولا يُنشر شيءٌ قبل موافقتك.',
      act: run.written ? go('راجع المنشور', f.firsts.waiting === null ? '#posts' : '#d-' + f.firsts.waiting) : go('اكتب فكرتك', '/panel#idea'),
    },
    plan: {
      what: 'ضع خطّة الشهر',
      why: 'يقترح المساعدُ مواعيدَ الشهر وزواياه، وتوافق منها على ما تريد.',
      act: go('خطّط الشهر', '/panel/new'),
    },
  }
  const art: Readonly<Record<FirstRun['steps'][number]['key'], string>> = { link: ART.link, approve: ART.approve, plan: ART.plan }
  const rows = run.steps.map((x, i) => {
    const state = x.done ? 'done' : i === run.current ? 'now' : 'waiting'
    const mark = FR_MARK[state]
    const t = text[x.key]
    const inner = html`${art[x.key] ? html`<img class="ob-art" src="${art[x.key]}" alt="" width="160" height="120" loading="lazy">` : html``}
        <span class="ob-body"><span class="ob-n"><span class="step-n" aria-hidden="true">${i + 1}</span>${raw(statusBadge(mark.cls, mark.g, mark.label))}</span>
        <b class="what">${t.what}</b><span class="why">${t.why}</span>${state === 'now' ? t.act : ''}</span>`.value
    return html`<li data-step="${i + 1}">${raw(card({ body: inner, classes: 'ob-step ' + mark.cls + (state === 'now' ? ' at' : '') }))}</li>`
  })
  const win = firstWin(f, run)
  const now_ = run.steps[run.current]!
  // ‏‏رقمٌ واحدٌ للدائرة والسطر: الخطوةُ الحاليّة، والدائرةُ ما قبلها
  const shown = Math.min(3, Math.max(done, run.current) + 1)
  // ‏‏والعدّادُ يقول الخطوةَ الآن («الخطوة 3 من 3»)، والحلقةُ ما تمّ (2) — مراجعة D-326: لا رقمان متناقضان لقارئ الشاشة
  const body = html`<div class="ob-top ob-grad m-guide">
      ${raw(ring(shown - 1, 3))}
      <div class="ob-hello"><h2 id="fr-t" class="ob-hero m-0">ابدأ مع صدى</h2>
        <p class="m-0" data-fr-count>الخطوة <span class="${COUNT_CLASS[run.current] ?? COUNT_CLASS[0]}">${String(shown)}</span> من 3: ${text[now_.key].what}</p></div>
    </div>
    ${win === null ? '' : winBlock(win, now, f.zone)}
    <ol class="ob-steps m-guide">${rows}</ol>`.value
  return html`<div class="mb-3">${raw(card({ id: 'first-run', attrs: 'role="region" aria-labelledby="fr-t" data-surface="onboard"', body }))}</div>`.value
}

/** ‏‏محطّاتُ «خطوتك التالية» التي تحملها بطاقةُ البدء (D-455) — وما عداها أمرُ نظامٍ لا خطوةُ بدء. */
const GUIDED_STEPS: ReadonlySet<string> = new Set(['source', 'draft', 'approve', 'schedule'])

/** ما يُمرَّر إلى «ما ينتظرك»: صفوفُها (`<li>`) وأدواتُها الثانويّة (المسح ومراجعة المصادر). */
export interface Waiting {
  readonly rows: string
  readonly tools: string
  /** ‏صفوفُ الصيانة بعد الصفّين الأوّلين (D-431): تُطوى تحت «و N غيرُها» فلا تدفع القرارَ تحت الطيّة */
  readonly rest?: readonly string[]
  /** ‏‏عددُ القرار (`decisionCount`, D-452): الرقمُ نفسُه على «الرئيسيّة» في الرافدة */
  readonly decisions?: number
  /** ‏‏ومنه تغييراتُ الحزمة المنتظِرة (D-469): تُسمّى في البطاقة كي يقول عدّادُها ما تقوله الرافدة */
  readonly packageAwaiting?: number
}

/** عددُ ما يُنشر في الأيّام السبعة من الآن — العددُ نفسُه الذي يقوله «هذا الأسبوع». */
function weekCount(items: readonly { at: string }[], now: Date): number {
  return items.filter((it) => {
    const at = parseSqliteUtc(it.at)
    return at !== null && at.getTime() >= now.getTime() - 3_600_000 && at.getTime() < now.getTime() + 7 * 86_400_000
  }).length
}

/**
 * ‏**الرئيسيّة بترتيب SPEC-v1 §6.1** (D-381، بدل ترتيب D-177 وتخطيط D-355): التحيّةُ وسطرُ حالٍ واحد وبابُ الكتابة، ثمّ «ما
 * ‏ينتظرك» بعرض اللوح — **وخطوتُك التالية أوّلُ صفوفها** لا سطرًا مستقلًّا فوقها (موضعٌ بارزٌ واحد، وزرٌّ أوّليٌّ واحد فيه) — ثمّ
 * ‏البدءُ إن كان، وما ينتظر قرارَك، والأرقامُ صفًّا واحدًا، ثمّ عمودان: الأسبوعُ (2/3) والرحلةُ (1/3)، ثمّ الخطّة.
 *
 * ‏`entry`: «منشور جديد» في سطر التحيّة — أوّليٌّ، ويُرسَم حيث لا ترويسةَ تحمله (D-326)، فلا زرّان بالاسم نفسِه في شاشة.
 */
export function homeTop(f: HomeFacts, now: Date, kpis = '', lead = '', entry = '', waiting: Waiting = { rows: '', tools: '' }): string {
  const next = nextAction(f, now)
  const trip = journeySteps(f)
  const focus = focusOf(trip, next.step)
  const run = firstRun(f)
  // ‏والمؤشّراتُ مخفيّةٌ حتّى تتوفّر بيانات (D-326)
  const written = (['draft', 'approved', 'queued', 'published', 'failed'] as const).reduce((n, k) => n + total(f.counts, k), 0)
  const bare = run !== null && f.sources.total === 0 && written === 0 && (f.scheduled ?? []).length === 0
  // ‏ولا تُقال الحالُ مرّتين (D-289 · §4.4): منصّةٌ انقطعت يقولها تنبيهُ النظام أعلى الصفحة بزرّه، فلا صفَّ لها هنا
  const repeated = next.tone === 'bad' && next.href.startsWith('/oauth/')
  // ‏و«لا شيء ينتظرك» من `nextAction` ليست بندًا: هي الحالُ الفارغةُ نفسُها، فتُقال فيها لا صفًّا
  const idle = next.tone === 'ok' && next.text.startsWith('لا شيء ينتظرك')
  // ‏‏والعددُ عددُ ما في طابور القرار لا المسوّدات وحدها (مراجعة D-432): المعتمَدةُ بلا موعدٍ قرارٌ ينتظرك أيضًا
  const deskN = Number(/data-desk-n>(\d+)</.exec(kpis)?.[1] ?? 0)
  const waitingN = waiting.decisions ?? Math.max(total(f.counts, 'draft'), deskN)
  const waitWords = html`عندك <b class="num">${String(waitingN)}</b> منشورات تنتظر موافقتك`
  const status = html`<p class="hello-status m-0">${waitingN > 0 ? html`<a href="#desk">${waitWords}</a>` : waitWords} · <b class="num">${String(weekCount(f.scheduled ?? [], now))}</b> تنتظر موعد نشرها هذا الأسبوع</p>`
  // ‏‏والبدءُ الموجَّه يحمل الخطوةَ التالية بزرّها (D-455): صفُّها هنا تكرار — إلّا ما لا تقوله البطاقة (إذنٌ انتهى، نشرٌ متوقّف،
  // ‏‏سقفُ اليوم، إيقافٌ بقرارك): ذاك يبقى صفًّا بزرّه الأوّليّ، وفعلُ الخطوة ثانويٌّ بجواره
  const guided = run !== null && (next.label === 'اربط أوّل منصّة' || (next.step !== undefined && GUIDED_STEPS.has(next.step)))
  // ‏‏**وخطوتُك التالية سطرٌ تحت التحيّة** لا صفًّا في «تحسينات اختياريّة»: أوّلُ ما يُرى، بزرٍّ أوّليٍّ واحد
  const nextRow = repeated || idle || guided ? '' : html`<p class="home-next m-0" data-tone="${next.tone}"><span class="dot ${next.tone}" aria-hidden="true"></span>
      <span>${raw(sevWord(next.tone))}${next.text}</span>
      ${raw(kitButton({ label: next.label, href: next.href, variant: 'primary', size: 'sm' }))}</p>`.value
  const head = html`<div class="home-head"><div class="hello-t"><h1 class="hello m-0">${greeting(now, f.zone)}<span class="vh"> — الرئيسيّة</span></h1>${bare ? html`` : status}${raw(nextRow)}</div><span class="grow"></span>${raw(entry)}</div>`
  const rest = waiting.rest ?? []
  const rows = waiting.rows
  // ‏‏**مكانٌ واحدٌ بعدّادٍ واحد** (D-451): كان ما يحتاج المالكَ في ثلاثة مداخل — «ما ينتظرك» و«ينتظر قرارك» و«ما عليك».
  // ‏‏فصار طابورُ القرار أوّلَ هذه البطاقة، وصفوفُ الصيانة تحته، والعدّادُ واحدٌ لهما
  // ‏‏والعدّادُ عددُ القرار وحدَه (D-452): كان يضمّ صفوفَ الصيانة فتقول الرافدةُ ‏2 والبطاقةُ ‏6 للمكان نفسِه
  // ‏‏**بطاقتان لا خليط** (D-468): «بانتظار قرارك» للمنشورات وحدها، وعدّادُها عددُ ما فيها؛ و«إعداد ناقص» لصفوف
  // ‏‏الصيانة سطورًا مضغوطةً بنقطة تحذير — كان العدّادُ يقول ‏2 والصفوفُ أربعةٌ فلا يُعرف ما يُعَدّ
  const posts = kpis === '' ? 0 : deskN
  // ‏‏**وعدّادُ البطاقة هو عدّادُ الرافدة** (D-469): كان ‏3 هنا و‏5 على «الرئيسيّة» للمكان نفسِه. فالعددُ `decisionCount`،
  // ‏‏وما لا يُرسَم في الطابور (تغييراتُ الحزمة، وما بعد السقف) يُسمّى تحته برابطه فلا يكون رقمٌ بلا مصدر
  const decideN = waiting.decisions ?? posts
  const pkgN = Math.min(waiting.packageAwaiting ?? 0, Math.max(0, decideN - posts))
  const restN = Math.max(0, decideN - posts - pkgN)
  const elsewhere = decideN > posts && kpis !== '' ? html`<p class="hint m-0 mt-2">${pkgN > 0 ? html`<a class="tap" href="/panel/package"><b class="num">${String(pkgN)}</b> في حزمة المحتوى</a>` : html``}${pkgN > 0 && restN > 0 ? ' · ' : ''}${restN > 0 ? html`<a class="tap" href="${panelHref('posts')}"><b class="num">${String(restN)}</b> في المنشورات</a>` : html``}</p>` : html``
  const empty = html`<div class="empty empty-ok"><p class="empty-t m-0"><span class="dot ok"></span> لا شيء ينتظرك الآن</p><p class="hint m-0">${idle ? next.text : 'كلّ ما بُني مضبوط.'}</p>${idle ? html`<p class="m-0 mt-2"><a class="btn btn-primary btn-sm" href="${next.href}">${next.label}</a></p>` : html``}</div>`
  const box = html`<div class="card home-waiting" role="region" aria-labelledby="hw-t">
    <div class="card-head"><h2 id="hw-t">بانتظار قرارك</h2><div class="grow"></div>${kpis !== '' && decideN > 0 ? html`<span class="count" data-decide-n>${String(decideN)}</span>` : html``}</div>
    ${kpis === '' ? empty : raw(kpis)}${elsewhere}
  </div>`
  const setupN = (rows === '' ? 0 : (rows.match(/<li[\s>]/g) ?? []).length) + rest.length
  // ‏‏**مطويّةٌ ما لم يكن فيها خطر** (ux-start): بنودُ الصيانة الاختياريّة كانت تُقرأ أعطالًا
  const danger = /data-tone="bad"/.test(rows + rest.join(''))
  const setup = rows === '' && rest.length === 0 && waiting.tools === '' ? html`` : raw(card({ classes: 'home-setup', attrs: 'role="region" aria-labelledby="hs-t"', body: html`<details class="fold"${danger ? ' open' : ''}><summary><h2 id="hs-t" class="m-0">تحسينات اختياريّة (${String(setupN)})</h2></summary>
    ${rows === '' ? html`` : html`<ul class="todo todo-act todo-compact">${raw(rows)}</ul>`}
    ${rest.length === 0 ? html`` : html`<details class="fold"><summary><span>و${String(rest.length)} غيرُها</span></summary><ul class="todo todo-act todo-compact">${raw(rest.join(''))}</ul></details>`}
    ${waiting.tools === '' ? html`` : html`<div class="row gap-2 mt-3">${raw(waiting.tools)}</div>`}
  </details>`.value }))
  // ‏‏**القرارُ قبل الصيانة** (D-431): ما ينتظر قرارك أوّلًا حين يكون، فـ«اعتمد · غدًا» في الشاشة الأولى على الهاتف
    // ‏‏**والبدءُ أوّلُ بطاقة** ما دام لم يكتمل (D-449): كان ثانيًا تحت حدّ الشاشة، والشريطُ السفليُّ يغطّيه على الهاتف
  return `${head.value}
  ${run === null ? '' : firstRunCard(run, f, now, nextRow !== '')}
  ${/* ‏‏وصندوقٌ فارغٌ تحت البدء لا يُرسم (D-455): «لا شيء ينتظرك» بجوار ثلاث خطواتٍ تنتظر تناقض */''}
  ${(guided && rows === '' && kpis === '' && rest.length === 0 && waiting.tools === '') || (kpis === '' && setup.value !== '') ? '' : box.value}
  ${lead}
  ${/* ‏وطابورُ القرار بعد الأرقام (§6.1): بطاقةٌ بمنشورين كاملين كانت تدفع الأرقامَ تحت الطيّة، والخطوةُ الأولى في «ما ينتظرك» أصلًا */''}
  ${bare ? '' : raw(week(f.scheduled ?? [], now, f.zone))}
  ${/* ‏D-509: ثلاثُ كتلٍ تُرى — الخطوةُ التالية، وما ينتظر، وهذا الأسبوع؛ وما عداها في «المزيد» */''}
  ${bare && setup.value === '' ? '' : html`<details class="fold mt-4"><summary><span>المزيد: الأرقام والإعداد ورحلة المنشور</span></summary>
  ${raw(setup.value)}
  ${bare ? '' : raw(stats(f))}
  ${bare ? '' : html`<div class="home-grid">
    <aside class="home-aside" aria-label="رحلة المنشور">
      <div class="card home-card">
        <div class="card-head"><h2>رحلة المنشور</h2><div class="grow"></div>
          <span class="ago">كم مرّ بكلّ مرحلة</span></div>
        <ol class="jsteps">${raw(trip.map((s, i) => leg(s, i, focus)).join(''))}</ol>
      </div>
    </aside>
  </div>`}</details>`.value}`
}

/**
 * **«خطّةُ الشهر» أوّلَ الرئيسيّة** (D-289): الخطّةُ محورُ المنصّة، فهي أوّلُ ما يُرى — حالُها وتقدّمُ اعتمادها وأقربُ ثلاثة
 * منشوراتٍ فيها، وزرٌّ واحدٌ يتبع حالَها: بلا خطّة «ابنِ خطّة»، وتُكتب «تابع الكتابة»، وتنتظر «راجع واعتمد»، ومعتمَدةٌ
 * «ثبّت»، ومثبَّتةٌ «اعرض». **وقراءةٌ بلا جملةٍ جديدة**: الخطّةُ وعدُّها محمَّلان للوح «المنشورات» أصلًا.
 */
export function planCard(
  plan: StoredPlan | null,
  counts: { readonly written: number; readonly ready: number; readonly pending: number } | undefined,
  now: Date,
  zone: string | null,
): string {
  if (plan === null) {
    return html`<div class="card home-plan" role="region" aria-labelledby="hp-t">
      <div class="card-head"><h2 id="hp-t">خطّةُ الشهر</h2></div>
      ${/* ‏و«عندي خطّة» رابطٌ ثانويٌّ إلى بطاقة الاستيراد في اللوح نفسِه (D-422): خرج من «منشور جديد ▾» (D-417) فبقي بلا بابٍ في الرئيسيّة */''}
      ${/* ‏بابٌ واحد (D-387): يكتبها المساعد أو تُرفع من ملفّ — والاختيارُ في صفحته؛ وذكرُ GitHub زال (D-440): بابُ المطوّر لا المالك */''}
      <p class="m-0">لا خطّة بعد. يكتبها المساعد في أربع خطوات، أو ترفع خطّتك من ملفّ.</p>
      <div class="row gap-2 mt-3">${raw(kitButton({ label: 'ابنِ خطّة الشهر', href: '/panel/new', variant: 'primary' }))}<a class="tap" href="/panel#plan-import">ارفع خطّتك من ملفّ</a></div>
    </div>`.value
  }
  const total = plan.plan.items.length
  const c = counts ?? { written: 0, ready: 0, pending: 0 }
  const span = SPAN_LABEL[plan.span ?? 'week']
  const end = shift(plan.week, spanDays(plan.span ?? 'week') - 1)
  const locked = plan.lockedAt !== null && plan.lockedAt !== undefined
  const state = locked
    ? html`<span class="st ok">وافقتَ عليها</span>`
    : html`<span class="st idle">لم تُراجَع بعد</span>`
  /*
   * ‏**وخطّةٌ انقضى أسبوعُها تقول ذلك** (SPEC-v1 §6.1 · D-381): كانت الرئيسيّةُ تعرض أسبوع 4-10 أكتوبر واليومُ 16 نوفمبر، وزرُّها
   * ‏«تابع الكتابة» لخطّةٍ لن تُنشر. فوسمُ تحذير «خطّة منتهية»، والزرُّ الأوّليُّ الواحدُ يبني خطّةَ الأسبوع الحاليّ (المسارُ القائم).
   * ‏واليومُ بتوقيت المالك لا بـ UTC
   */
  const today = todayKey(now, zone)
  const expired = end < today
  const go = expired
    ? { href: '/panel/new', label: 'أنشئ خطّة الأسبوع الحاليّ' }
    : locked
    ? { href: '/panel/plan/view', label: 'اعرض الخطّة' }
    : c.written < total
      ? { href: '/panel/plan/review', label: 'تابع الكتابة' }
      : c.pending > 0
        ? { href: '/panel/plan/review', label: 'راجع ووافق (' + ar(c.pending) + ')' }
        : { href: '/panel/plan/review', label: 'وافق على الخطّة' }
  const next = expired ? [] : [...plan.plan.items].filter((i) => i.day >= today).sort((a, b) => (a.day + a.time).localeCompare(b.day + b.time)).slice(0, 3)
  return html`<div class="card home-plan" role="region" aria-labelledby="hp-t">
    <div class="card-head"><h2 id="hp-t">خطّةُ ${span === 'شهر' ? 'الشهر' : span}</h2><span class="grow"></span>${expired ? html`<span class="st warn">خطّة منتهية</span>` : html``}${state}</div>
    <p class="hint m-0">${dayLabel(plan.week)} — ${dayLabel(end)}</p>
    <div class="hp-prog"><progress max="${String(Math.max(1, total))}" value="${String(c.ready)}" aria-label="المعتمَد من الخطّة"></progress>
      <span><b>${ar(c.ready)}</b> من ${ar(total)} وافقتَ عليها${c.pending > 0 ? ' · ' + ar(c.pending) + ' تنتظرك' : ''}${c.written < total ? ' · ' + ar(total - c.written) + ' تُكتب' : ''}</span></div>
    ${next.length === 0 ? html`` : html`<ol class="hp-next" aria-label="أقربُ ما في الخطّة">${next.map((i) => html`<li>
      <span class="pf-logo rv-pf" data-pf="${i.platform}" aria-hidden="true">${raw(LOGOS[i.platform] ?? '')}</span>
      <b>${dayLabel(i.day)}</b><bdi class="mono">${i.time}</bdi><span class="hp-a">${i.angle}</span></li>`)}</ol>`}
    <div class="row gap-2 mt-3"><a class="btn btn-primary" href="${go.href}">${go.label}</a>${locked && !expired ? html`` : html`<a class="btn btn-secondary" href="/panel/plan/view">اعرض الخطّة</a>`}<a class="tap" href="/panel#plan-import">ارفع خطّتك من ملفّ</a></div>
  </div>`.value
}
