/**
 * «النتائج» تُقرأ وتوصل (ر-7 · ر-10) — والعددُ بعربيّةٍ صحيحة (D-177).
 *
 * كانت الشاشةُ بلا رابطٍ واحد، وعنوانُها تاريخان خامّان ثانيهما خارج الأسبوع،
 * وتكتب «1 منشورا خرجت». والفحصُ هنا على الوسم المرسوم لا على الدوالّ.
 */
import { describe, expect, it } from 'vitest'
import { reportBody, reportScreen } from './reportView'
import { machineCard } from './parts'
import { barChart } from './chart'
import { summarize, type ReportPost, type StoredReport } from '../../lib/report/weekly'
import type { Pulse } from '../../lib/ops/heartbeat'

const NOW = new Date('2026-10-04T09:00:00Z')
const FROM = new Date('2026-09-21T00:00:00Z')
const TO = new Date('2026-09-28T00:00:00Z')

/**
 * ما لا يُكتب بعد D-177: رقمٌ ثمّ معدودٌ مفردٌ في غير موضعه. **والكلمةُ تامّة**:
 * «5 منشورات» صوابٌ وأوّلُها «منشورا»، فلا يتبعها حرف.
 */
const BAD_COUNT = /\d+ (منشورا|مزوّدا|دورة|يوما|نداءً)(?![\u0621-\u064A])/

const post = (
  id: string, window: ReportPost['window'], impressions: number | null, interactions: number | null,
  text = `السطر الأوّل من ${id}\nوسطر ثان لا يُعرَض`,
): ReportPost => ({
  id, platform: 'x', text, publishedAt: '2026-09-22 10:00:00', window, impressions, interactions,
})

const stored = (id: string, from: Date, to: Date, posts: readonly ReportPost[]): StoredReport => {
  const body = summarize(posts, from, to, 0.5)
  return { id, from: body.from, to: body.to, createdAt: '2026-09-28 04:14:00', body }
}

describe('عنوان الأسبوع (خطّة التصميم ٥٫٨)', () => {
  /** **سبعةُ أيّامٍ لا ثمانية**: الحدُّ الأعلى الاثنينُ التالي، فآخرُ يومٍ الأحدُ قبله. */
  it('«أسبوع 21 إلى 27 سبتمبر» لا «2026-09-21 — 2026-09-28»', () => {
    const html = reportBody(summarize([], FROM, TO, 0), NOW)
    expect(html).toContain('<h1>أسبوع 21 إلى 27 سبتمبر</h1>')
    expect(html).not.toContain('2026-09-28')
  })

  it('وأسبوع يعبر شهرًا يسمّي الشهرين', () => {
    const html = reportBody(summarize([], TO, new Date('2026-10-05T00:00:00Z'), 0), NOW)
    expect(html).toContain('<h1>أسبوع 28 سبتمبر إلى 4 أكتوبر</h1>')
  })

  /** و«ما مضى» بالمدى نفسِه لا بمعرّفٍ خامّ، والعمودُ بأوّل يومٍ وحده فتبدأ الأعمدةُ من خطٍّ واحد. */
  it('و«ما مضى» بالأسماء نفسِها، والرابط بمعرّفه كما كان', () => {
    const html = reportScreen({
      reports: [
        stored('2026-09-21', FROM, TO, []),
        stored('2026-09-14', new Date('2026-09-14T00:00:00Z'), FROM, []),
      ],
      current: null, suggestions: [], promoCapUsd: 0, now: NOW,
    })
    expect(html).toContain('href="/panel/report/2026-09-21">21 إلى 27 سبتمبر</a>')
    expect(html).toContain('href="/panel/report/2026-09-14">14 إلى 20 سبتمبر</a>')
    expect(html).toContain('class="bar-name" href="/panel/report/2026-09-21">21 سبتمبر</a>')
    expect(html).not.toMatch(/>2026-09-\d\d</)
  })
})

describe('التقرير يوصل (ر-7)', () => {
  /** **كلُّ صفِّ منصّةٍ يوصل إلى شاشتها** — مقاييسُ كلِّ منشورٍ هناك. */
  it('صفّ المنصّة رابط إلى منشوراتها', () => {
    const html = reportBody(summarize([post('a', '72h', 1975, 58)], FROM, TO, 0), NOW)
    expect(html).toContain('<a class="tap" href="/panel/channels/x">اعرض منشوراتها</a>')
  })

  /**
   * **والمنشورُ الوحيدُ يُرى ولو لم يُرتَّب.** كان الأسبوعُ بمنشورٍ واحدٍ يقول
   * «لا ترتيب» فلا يعرف المالكُ أيُّ منشورٍ جلب ‏١٩٧٥ ظهورًا.
   */
  it('والمنشور الوحيد بسطره الأوّل وأرقامه ورابط سجلّه', () => {
    const html = reportBody(summarize([post('p-1', '72h', 1975, 58)], FROM, TO, 0), NOW)
    expect(html).toContain('<h2>منشور الأسبوع</h2>')
    expect(html).toContain('في نافذة 72 ساعة')
    expect(html).toContain('السطر الأوّل من p-1')
    expect(html).not.toContain('وسطر ثان')
    expect(html).toContain('<b>1975</b>ظهور')
    expect(html).toContain('<b>58</b>تفاعل')
    expect(html).toContain('href="/panel/journey/p-1">سجلُّه</a>')
    expect(html).not.toContain('لا ترتيب في هذا الأسبوع')
  })

  /** وتقريرٌ كُتب قبل الحقل يُقرأ كما كُتب — شهادةٌ لا يُعاد حسابُها. */
  it('وتقرير قديم بلا `only` يبقى على فقرته', () => {
    const { only: _only, ...old } = summarize([post('p-1', '72h', 1975, 58)], FROM, TO, 0)
    const html = reportBody(old, NOW)
    expect(html).toContain('لا ترتيب في هذا الأسبوع')
    expect(html).toContain('<h2>الأفضل داخل نافذته</h2>')
    // ‏وصاحبُ الرقم قبل جدول المنصّات (D-218)
    expect(html.indexOf('الأفضل داخل نافذته')).toBeLessThan(html.indexOf('<h2>ما خرج</h2>'))
  })

  it('والأوّل في الترتيب يوصل إلى سجلّه كذلك', () => {
    const html = reportBody(summarize([post('a', '24h', 100, 50), post('b', '24h', 100, 10)], FROM, TO, 0), NOW)
    expect(html).toContain('href="/panel/journey/a">سجلُّه</a>')
  })

  /** **«ضع السقف» رابطٌ إلى حقله** لا نصٌّ بخطٍّ أحاديّ — فيفتح الإعداداتِ عنده. */
  it('وبلا سقف ترويج رابط إلى حقله في الإعدادات', () => {
    const html = reportScreen({ reports: [], current: null, suggestions: [], promoCapUsd: 0, now: NOW })
    expect(html).toContain('<a class="tap" href="/panel/settings#c3">ضع سقف الترويج الأسبوعيّ</a>')
    expect(html).not.toContain('<span class="mono">سقف الترويج')
  })
})

describe('هذا الشهر تحت الرأس (ر-10)', () => {
  it('سطر صغير برقم الشهر، والرقم يفتح حدود الإنفاق', () => {
    const html = reportScreen({
      reports: [], current: stored('2026-09-21', FROM, TO, []), suggestions: [],
      promoCapUsd: 0, now: NOW, month: { total: 0.39, utc: false },
    })
    expect(html).toMatch(/<div class="sub rp-agency">هذا الشهر حتّى اليوم:\s*<a class="tap" href="\/panel\/settings#c2">\u200f?1\.46\sر\.س\.\u200f?<\/a><\/div>/)
  })

  it('ويُرسَم ولو لم يُكتب تقرير بعد، ويقول «بتوقيت الرياض» حين غابت منطقة المالك (D-201)', () => {
    const html = reportScreen({
      reports: [], current: null, suggestions: [], promoCapUsd: 0, now: NOW, month: { total: 0, utc: true },
    })
    expect(html).toMatch(/href="\/panel\/settings#c2">\u200f?0\.00\sر\.س\.\u200f?<\/a> بتوقيت الرياض/)
  })
})

describe('العدد ومعدودُه (D-177)', () => {
  it('«خرج منشور واحد، وقِيس» لا «1 منشورا خرجت»', () => {
    const html = reportBody(summarize([post('a', '72h', 1975, 58)], FROM, TO, 0), NOW)
    expect(html).toContain('خرج منشور واحد، وقِيس.')
    expect(html).toContain('منشور واحد · قِيس 1')
    expect(html).not.toMatch(BAD_COUNT)
  })

  it('واثنان وخمسة وأحد عشر بصيغها', () => {
    const two = reportBody(summarize([post('a', '24h', 100, 50), post('b', '24h', 100, 10)], FROM, TO, 0), NOW)
    expect(two).toContain('خرج منشوران، قِيس منهما <b>2</b>.')
    expect(two).toContain('بين <b>منشورَين</b> في النافذة نفسِها')
    const five = reportBody(summarize(['a', 'b', 'c', 'd', 'e'].map((id) => post(id, null, null, null)), FROM, TO, 0), NOW)
    expect(five).toContain('خرج 5 منشورات، قِيس منها <b>0</b>.')
    const eleven = reportBody(summarize(Array.from({ length: 11 }, (_, i) => post(`p${i}`, null, null, null)), FROM, TO, 0), NOW)
    expect(eleven).toContain('خرج 11 منشورًا')
    for (const html of [two, five, eleven]) expect(html).not.toMatch(BAD_COUNT)
  })

  /** «تأخّرت أو سقطت دورتان» — والفعلُ قبل المعدود فلا يُطابَق مثنّاه. */
  it('ورأس «هل النشر يعمل؟» يعدّ الدورات بعربيّة صحيحة', () => {
    const late = (job: Pulse['job']): Pulse => ({ job, label: job, state: 'late', beat: null, lateBy: 600 })
    expect(machineCard([late('scan')], NOW)).toContain('تأخّرت أو سقطت دورة واحدة')
    expect(machineCard([late('scan'), late('alerts')], NOW)).toContain('تأخّرت أو سقطت دورتان')
    const five = machineCard(['scan', 'alerts', 'metrics', 'report', 'publish'].map((j) => late(j as Pulse['job'])), NOW)
    expect(five).toContain('تأخّرت أو سقطت 5 دورات')
    expect(five).not.toMatch(BAD_COUNT)
  })

  it('ووصف «أين يذهب المال» لقارئ الشاشة بلا «3 مزوّدا»', () => {
    const html = barChart([{ label: 'Anthropic', value: 0.8 }, { label: 'X — النشر والقياس', value: 0.027 }], { unit: 'money' })
    const label = /aria-label="([^"]+)"/.exec(html)?.[1] ?? ''
    expect(label).toContain('خدمتان')
    expect(label).not.toMatch(BAD_COUNT)
  })
})

describe('ثلاثة أرقام بفرقها في رأس «النتائج» (D-208)', () => {
  const week = (impressions: number | null, interactions: number | null, spendUsd: number) => ({
    version: 1, from: '2026-10-05', to: '2026-10-12', published: 2, measured: 2,
    platforms: [{ platform: 'x', published: 2, measured: 2, impressions, impressionsFrom: 2, interactions, interactionsFrom: 2 }],
    top: null, spendUsd, notes: [],
  }) as never

  it('الظهور والتفاعل والإنفاق بفرقها عن الأسبوع الذي قبله، كلمةً لا لونًا', async () => {
    const { weekKpis } = await import('./reportView')
    const html = weekKpis(week(1200, 30, 1.5), week(1000, 40, 1.5))
    expect(html).toContain('<div class="kv-k">الوصول</div><div class="kv-v">1,200</div><div class="note">أكثر بـ20٪ من الأسبوع الماضي</div>')
    expect(html).toContain('أقلّ بـ25٪ من الأسبوع الماضي')
    expect(html).toContain('كالأسبوع الماضي')
  })

  it('وما لم يُقَس يقول ذلك، ولا فرق بلا أسبوع قبله', async () => {
    const { weekKpis } = await import('./reportView')
    const html = weekKpis(week(null, null, 0), null)
    expect(html).toContain('<div class="kv-v"><span class="kv-none">—</span><span class="kv-un">لم يُقَس بعد</span></div>')
    expect(html).toContain('لا أسبوع قبله يُقارَن به')
    expect(weekKpis(week(null, 5, 0), week(10, 5, 0))).toContain('لا يُقارَن: أحد الأسبوعين لم يُقَس')
  })

  it('وجملةٌ تقرأ الأرقام: من أين الظهور وبكم التفاعل — ولا تقول ما لم يُقَس (EASE-PLAN هـ)', async () => {
    const { weekSentence } = await import('./reportView')
    expect(weekSentence(week(1200, 30, 1.5))).toBe('<p class="lede m-0 mb-4">الظهورُ كلُّه من X، وكلّف التفاعلُ الواحد نحو \u200f0.188\u00a0ر.س.\u200f.</p>')
    const two = {
      ...(week(0, 0, 0) as object), spendUsd: 0,
      platforms: [
        { platform: 'x', published: 1, measured: 1, impressions: 900, impressionsFrom: 1, interactions: 9, interactionsFrom: 1 },
        { platform: 'linkedin', published: 1, measured: 1, impressions: 100, impressionsFrom: 1, interactions: 1, interactionsFrom: 1 },
      ],
    } as never
    expect(weekSentence(two)).toBe('<p class="lede m-0 mb-4">أكثرُ الظهور من X (90٪).</p>')
    // ‏لم يُقَس شيء، أو لم يخرج شيء: لا جملة
    expect(weekSentence(week(null, null, 2))).toBeNull()
    expect(weekSentence({ ...(week(5, 5, 1) as object), published: 0 } as never)).toBeNull()
  })

  it('والشاشة تقارن التقرير الحاليّ بالذي بعده في القائمة', () => {
    const reports = [
      { id: '2026-W42', body: week(1200, 30, 2), createdAt: '' },
      { id: '2026-W41', body: week(600, 30, 2), createdAt: '' },
    ] as never as StoredReport[]
    const html = reportScreen({ reports, current: reports[0]!, suggestions: [], promoCapUsd: 0, now: new Date('2026-10-13T08:00:00Z') })
    expect(html).toContain('أكثر بـ100٪ من الأسبوع الماضي')
  })
})

describe('تقريرٌ يُسلَّم للعميل (D-484)', () => {
  const s1 = stored('2026-09-21', FROM, TO, [post('a', '24h', 900, 30), post('b', '24h', 400, 9)])
  const base = { reports: [s1], current: s1, suggestions: [], promoCapUsd: 0, now: NOW } as const

  it('ثلاثةُ أرقامٍ أوّلًا: الوصول والتفاعل وما نُشر — قبل أفضل منشور', () => {
    const html = reportScreen(base)
    const head = html.indexOf('data-headline')
    expect(head).toBeGreaterThan(-1)
    expect(head).toBeLessThan(html.indexOf('الأفضل داخل نافذته'))
    const tiles = html.slice(head, html.indexOf('</div>\n  </div>', head) + 1)
    expect(tiles.indexOf('الوصول')).toBeLessThan(tiles.indexOf('التفاعل'))
    expect(tiles).toContain('منشورات نُشرت')
    // ‏وأفضلُ منشورٍ بنصّه الحقيقيّ
    expect(html).toContain('السطر الأوّل من a')
  })

  it('وطريقةُ الحساب داخل <details> «كيف حسبنا»', () => {
    const html = reportScreen(base)
    const at = html.indexOf('رُتِّب')
    const open = html.lastIndexOf('<details class="rp-how"><summary>كيف حسبنا</summary>', at)
    expect(open).toBeGreaterThan(-1)
    expect(html.indexOf('</details>', open)).toBeGreaterThan(at)
    expect(html.indexOf('كُتب هذا التقرير مرّة')).toBeGreaterThan(html.lastIndexOf('<summary>كيف حسبنا</summary>', html.indexOf('كُتب هذا التقرير مرّة')))
  })

  it('ومبدّلُ أسبوعٍ/شهر، والشهرُ يجمع، وكلفةُ العميل بعملته', () => {
    const week = reportScreen({ ...base, clientMonthUsd: 2 })
    expect(week).toContain('href="/panel/report?p=month"')
    expect(week).toMatch(/كلفة هذا العميل هذا الشهر: <b>\u200f?7\.50\sر\.س\./)
    const month = reportScreen({ ...base, period: 'month', now: new Date('2026-09-25T09:00:00Z') })
    expect(month).toContain('تقرير شهريّ')
    expect(month).toContain('<a class="fd-chip" href="/panel/report?p=month" aria-current="page">')
    expect(month).toContain('<div class="kv-k">الوصول</div><div class="kv-v">1,300</div>')
    expect(month).toContain('السطر الأوّل من a')
  })

  it('و«احفظ PDF» يطبع، والهويّةُ على الورق، وللطباعة قاعدةٌ في الورقة', async () => {
    const { PRINT_SCRIPT } = await import('./reportView')
    const { PAGES } = await import('./styles/10-pages')
    const html = reportScreen({ ...base, brand: { name: 'وكالة الأثر', logo: null } })
    expect(html).toMatch(/<button [^>]*data-print[^>]*><span>احفظ PDF<\/span><\/button>/)
    expect(PRINT_SCRIPT).toContain('window.print()')
    expect(html).toContain('<div class="rp-brand"><b>وكالة الأثر</b></div>')
    expect(PAGES).toMatch(/@media print\{[^}]*\.rp-tools/)
    expect(PAGES).toMatch(/\.rp-brand\{display:none\}/)
  })

  it('وأسبوعٌ يعبر حدَّ الشهر يُعدّ لشهرٍ واحد، ولا يدخل شهرًا لا يومَ له فيه (D-485)', () => {
    // ‏٢٥ مايو–١ يونيو (حصريّ): كلُّ أيّامه في مايو
    const may = stored('2026-05-25', new Date('2026-05-25T00:00:00Z'), new Date('2026-06-01T00:00:00Z'), [post('m', '7d', 900, 90)])
    const jun = reportScreen({ ...base, reports: [may], current: may, period: 'month', now: new Date('2026-06-10T09:00:00Z') })
    expect(jun).not.toContain('<div class="kv-v">900</div>')
    expect(jun).toContain('<div class="kv-k">منشورات نُشرت</div><div class="kv-v">0</div>')
    const mayView = reportScreen({ ...base, reports: [may], current: may, period: 'month', now: new Date('2026-05-28T09:00:00Z') })
    expect(mayView).toContain('<div class="kv-k">الوصول</div><div class="kv-v">900</div>')
    // ‏٢٩ يونيو–٦ يوليو: خميسُه ٢ يوليو، فهو ليوليو وحدَه
    const cross = stored('2026-06-29', new Date('2026-06-29T00:00:00Z'), new Date('2026-07-06T00:00:00Z'), [post('c', '7d', 700, 70)])
    const juneX = reportScreen({ ...base, reports: [cross], current: cross, period: 'month', now: new Date('2026-06-30T09:00:00Z') })
    const julyX = reportScreen({ ...base, reports: [cross], current: cross, period: 'month', now: new Date('2026-07-03T09:00:00Z') })
    expect(juneX).not.toContain('<div class="kv-v">700</div>')
    expect(julyX).toContain('<div class="kv-k">الوصول</div><div class="kv-v">700</div>')
  })

  it('وإنفاقُ الوكالة كلِّها لا يُطبَع على ورقة العميل، أسبوعًا وشهرًا (D-485)', async () => {
    const { PAGES } = await import('./styles/10-pages')
    for (const period of ['week', 'month'] as const) {
      const html = reportScreen({ ...base, period, month: { total: 9, utc: false }, clientMonthUsd: 1 })
      expect(html).toMatch(/<div class="sub rp-agency">هذا الشهر حتّى اليوم:/)
      expect(html).toContain('كلفة هذا العميل هذا الشهر')
    }
    expect(PAGES).toMatch(/@media print\{[^}]*\.rp-agency\{display:none!important\}/)
  })

  it('والأرقامُ المشرقيّة في عنوان الشهر حين تُختار', () => {
    const month = reportScreen({ ...base, period: 'month', prefs: { numerals: 'arab' } })
    expect(month).toMatch(/<h1>[^<]*[٠-٩]{4}[^<]*<\/h1>/)
  })
})
