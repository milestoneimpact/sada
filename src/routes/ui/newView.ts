/**
 * **«منشورات جديدة»** (D-387 · D-487): بابٌ واحدٌ يسأل «من أين تأتي المنشورات؟» — بطاقتان كبيرتان، وثالثةٌ «تابِع من شهرك السابق» لمن ربط مستودعًا (D-492)، (والحزمةُ في «الإعدادات ›
 * التكاملات» حين يُربط مستودع)، كلٌّ منها جملةٌ تقول ما يفعله الطريق، ومتى يُختار، وكم يكلّف المنشور، وزرٌّ واحد. والطرقُ
 * قائمةٌ لم تُمسّ: المعالجُ (`/panel/plan/new`) والاستيرادُ (`/panel/plan/import`) والحزمةُ (`/panel/package`) — وبلا سكربت.
 */
import { pageHead } from './parts'
import { ICON } from './icons'
import { button } from './components/button'
import { cardClass } from './components/card'
import { statusBadge } from './components/badge'
import { html, raw, type Html } from './html'

export interface NewView {
  /** حزمةُ GitHub مربوطة: «اكتبها لي» يفتح المعالجَ بطلبه صراحةً (D-377). وأبوابُ الحزمة في «الإعدادات › التكاملات» (D-487). */
  readonly hasPackage: boolean
  /**
   * ‏**كلفةُ المنشور الواحد** (D-487) من الدفتر (`unitCosts` ثمّ `estimatePlan` لبندٍ واحد)، مكتوبةً بعملة المالك (`fmtMoney`).
   * ‏و`null` أو الغيابُ: لا سابقةَ يُقاس عليها، فلا رقمَ مخترَع.
   */
  readonly perPost?: string | null
}

interface Way {
  readonly id: string
  readonly icon: string
  readonly title: string
  /** ‏‏سطرٌ واحد يقول ما يفعله الطريق (D-476)، والتفصيلُ في «كيف يعمل». */
  readonly line: string
  /** ‏‏شارةُ الكلفة: «مجاني» أو «مدفوع» (D-006 · D-008)، والجملةُ الكاملة في `cost`. */
  readonly paid: boolean
  readonly what: string
  readonly when: string
  readonly cost: string
  readonly href: string
  readonly label: string
}

/** ‏جملةُ الكلفة للمالك (D-487): «حوالي {المبلغ} للمنشور» — أو أنّها تُقدَّر بعد أوّل منشور، لا «نداء». */
export function perPostLine(perPost: string | null | undefined): string {
  return perPost === null || perPost === undefined
    ? 'تُقدَّر الكلفةُ بعد أوّل منشورٍ يُكتب لهذا العميل.'
    : 'حوالي ' + perPost + ' للمنشور.'
}

/** ‏الطريقان كما يُقرآن (D-487): «اكتبها لي» و«عندي خطّة في ملف» — والكلفةُ من الدفتر، لا وعدٌ جديد (D-006 · D-008). */
export function newWays(hasPackage: boolean, perPost?: string | null): readonly Way[] {
  const cost = perPostLine(perPost)
  // ‏‏«تابِع من شهرك السابق» (D-492) أوّلًا لمن ربط مستودعًا: الشهرُ القادم يُبنى من سابقه، والملخّصُ مجّانيّ (D-491)
  // ‏و«ابنِ الشهر كاملًا» (D-502) قبلها: زرٌّ واحدٌ يكتب الشهرَ وموادَّه في فرعٍ مؤقّت، والكلفةُ على الزرّ قبل الضغط
  const chain: readonly Way[] = !hasPackage ? [] : [{
    id: 'build-month', icon: ICON.plan, title: 'ابنِ الشهر كاملًا', line: 'الخطّةُ ونصوصُها وموادُّ الموشن في ضغطة، من شهرك السابق.', paid: true,
    what: 'صدى يكتب الشهرَ كلَّه في فرعٍ مؤقّت من مستودعك: كلَّ يومٍ بمنشوره، وموادَّ الموشن بمشاهدها وسيناريوهاتها، بانيًا على ملخّص الشهر السابق وإرشاداتك. ثمّ تعاينه وتعتمده.',
    when: 'حين تريد شهرًا جاهزًا بلا كتابةٍ منك.',
    cost: 'تقديرُ الكلفة على الزرّ قبل الضغط، ويُسجَّل ما يُنفق فعلًا.',
    href: '/panel/plan/build', label: 'ابنِ الشهر',
  }, {
    id: 'continue', icon: ICON.package, title: 'تابِع من شهرك السابق', line: 'الشهرُ القادم يُبنى من سابقه: سلاسلُه وما نجح وما بقي.', paid: false,
    what: 'صدى يقرأ شهرَك الماضي ونتائجَه، فيعرض أين بلغت كلُّ سلسلة، وأنجحَ المنشورات برقمها، وما لم يُنشر، والأصولَ الجاهزة، ثمّ ملخّصًا تبني عليه الشهرَ القادم.',
    when: 'حين يكون عندك شهرٌ سابقٌ في حزمتك.',
    cost: 'الملخّصُ يُقرأ بلا كلفة. وما يُكتب بعده: ' + cost,
    href: '/panel/plan/continue', label: 'تابِع',
  }]
  return [
    ...chain,
    {
      id: 'assistant', icon: ICON.plan, title: 'اكتبها لي', line: 'صدى يقترح خطّةً ويكتب منشوراتِها لتراجعها.', paid: true,
      what: 'صدى يقرأ ما حُلّل من مصادرك ويقترح خطّةَ أسبوعٍ أو شهر، ثمّ يكتب كلَّ منشورٍ فيها وتراجعه قبل أن يُنشر شيء.',
      when: 'حين لا خطّةَ مكتوبةً عندك.',
      cost: cost + ' والعددُ والمجموعُ يُعرضان قبل البناء.',
      href: hasPackage ? '/panel/plan/new?way=build' : '/panel/plan/new', label: 'اكتبها لي',
    },
    {
      id: 'file', icon: ICON.sources, title: 'عندي خطّة في ملف', line: 'خطّتُك في جدولٍ أو PDF أو Word تُسكَّن في مواعيدها.', paid: false,
      what: 'جدولُك كما هو: CSV أو Excel أو PDF أو Word، يُقرأ ويُسكَّن بنودًا في مواعيدها، وما لا نصَّ له يُكتب.',
      when: 'حين عندك خطّةٌ جاهزة في ملفّ.',
      cost: 'الجدولُ يُقرأ بلا كلفة. وما لا نصَّ له يُكتب: ' + cost,
      href: '/panel/plan/import', label: 'ارفع الملفّ',
    },
  ]
}

/**
 * ‏‏**بطاقةُ الطريق مختصرة** (D-476): عنوانٌ وسطرٌ واحد وشارةُ الكلفة («مجاني»/«مدفوع») وزرٌّ واحد؛ وما يفعله ومتى يُختار
 * ‏‏وكلفتُه كاملةً في `<details>` «كيف يعمل» بلا سكربت. وروابطُ القوالب أزرارٌ هادئة لا سطرُ روابطَ بنقاط.
 */
function way(w: Way, primary: boolean): Html {
  return html`<li class="${cardClass()} nw-way" id="nw-${w.id}">
    <span class="nw-ico" aria-hidden="true">${raw(w.icon)}</span>
    <h2 class="nw-t">${w.title} ${raw(w.paid ? statusBadge('warn', '!', 'مدفوع', 'data-paid="yes"') : statusBadge('ok', '✓', 'مجاني', 'data-paid="no"'))}</h2>
    <p class="m-0">${w.line}</p>
    <details class="nw-how"><summary class="tap">كيف يعمل</summary>
      <p class="m-0">${w.what}</p>
      <p class="hint m-0">${w.when}</p>
      <p class="nw-cost m-0">${w.cost}</p></details>
    <div class="row mt-3">${raw(button({ label: w.label, variant: primary ? 'primary' : 'secondary', size: 'lg', href: w.href }))}</div>
  </li>`
}

export function newScreen(v: NewView): string {
  const head = pageHead('', 'منشورات جديدة', 'اختر طريقًا واحدًا. وقبل أن يُنشر شيءٌ تراجعه وتوافق عليه.')
  const all = newWays(v.hasPackage, v.perPost)
  // ‏زرٌّ رئيسيٌّ واحد في الصفحة: للبطاقة الأولى وحدها، و«تابِع» رابطٌ هادئٌ تحت البطاقات لا طريقٌ رابع يتنافس
  const cards = all.filter((w) => w.id !== 'continue')
  const cont = all.find((w) => w.id === 'continue')
  const more = cont === undefined ? '' : html`<p class="m-0 mt-3" id="nw-${cont.id}"><a class="tap" href="${cont.href}">${cont.title}</a> ${raw(statusBadge('ok', '✓', 'مجاني', 'data-paid="no"'))} <span class="hint">${cont.line}</span></p>`.value
  return head + html`<ol class="plain nw-ways" aria-label="طرق المنشورات الجديدة">${cards.map((w, i) => way(w, i === 0))}</ol>`.value + more
}
