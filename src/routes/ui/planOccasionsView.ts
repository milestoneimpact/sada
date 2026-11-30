/**
 * شاشةُ **«قوالبُ المواسم»** (D-465): خمسةُ مواسم، لكلٍّ بطاقتُه ونموذجُه بتاريخه القادم في حقلٍ يُعدَّل والمنصّةُ والنصّ.
 * بلا سكربت، والزرُّ يذهب إلى «هذا ما فهمته» — والبناءُ بعدها مسوّداتٌ لا تُنشر.
 */
import { html, raw } from './html'
import { pageHead } from './parts'
import { button } from './components/button'
import { card } from './components/card'
import { field } from './components/field'
import { OCCASIONS, isHijri, nextDate, type Occasion } from '../../lib/plan/occasions'

function occasionCard(o: Occasion, today: string, canRead: boolean): string {
  const date = field({
    id: 'oc-date-' + o.id, label: 'التاريخ',
    hint: isHijri(o) ? 'تقريبيٌّ بتقويم أمّ القرى، ويثبت برؤية الهلال — عدّله إن لزم.' : 'ثابتٌ كلَّ عام، ولك أن تقدّمه يومًا.',
    control: html`<input type="date" name="date" value="${nextDate(o, today)}" min="${today}">`.value,
  })
  const platform = field({
    id: 'oc-pf-' + o.id, label: 'المنصّة',
    control: html`<select name="platform"><option value="linkedin">LinkedIn</option><option value="x">X</option></select>`.value,
  })
  const text = field({
    id: 'oc-text-' + o.id, label: 'النصّ', hint: 'ما بين [ ] تكمله أنت. وهيكلُ X أقصر تحته إن اخترته.',
    control: html`<textarea name="text" rows="6" dir="auto">${o.text.linkedin}</textarea>`.value,
  })
  const go = canRead
    ? button({ label: 'أضِف ' + o.name + ' إلى خطّة شهره', variant: 'primary', type: 'submit' })
    : html`<p class="m-0">إضافةُ الخطط للمدير فأعلى.</p>`.value
  const body = html`<form method="POST" action="/panel/plan/occasions" class="stack">
    <input type="hidden" name="id" value="${o.id}">${raw(date)}${raw(platform)}${raw(text)}
    <details><summary>هيكلُ X</summary><p class="m-0" dir="auto">${o.text.x}</p></details>
    <div class="row">${raw(go)}</div></form>`.value
  return card({ title: o.name, titleId: 'oc-h-' + o.id, body })
}

export function planOccasionsScreen(d: { readonly today: string; readonly canRead: boolean }): string {
  const head = pageHead('', 'قوالبُ المواسم', 'اختر الموسم، وعدّل التاريخ والنصّ — يُضاف إلى خطّة شهره مسوّدةً تراجعها، ولا يُنشر منه شيءٌ قبل أن تعتمده.')
  const note = html`<p class="hint">بلا كلفة: لا نداءَ لنموذجٍ ولا جدولة. كلُّ موسمٍ يُعرض عليك ثمّ يُبنى مسوّدةً في خطّة شهره.</p>`
  return html`${raw(head)}${note}<div class="stack">${OCCASIONS.map((o) => raw(occasionCard(o, d.today, d.canRead)))}</div>`.value
}
