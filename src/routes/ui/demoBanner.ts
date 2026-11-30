/**
 * ‏**شريطُ «تجريبي»** (D-462) أعلى محتوى كلِّ صفحةٍ في العميل التجريبيّ — اللوحُ والصفحةُ المفردة معًا: ما هو، وأنّ النشرَ مغلق،
 * ‏وإزالتُه بضغطة. نموذجٌ بلا سكربت، ورمزُ النموذج فيه لأنّه يُحقَن بعد `injectCsrf`.
 */
import { DEMO_LABEL, DEMO_SAY } from '../../lib/demoFlag'
import { button } from './components/button'
import { notice } from './components/toast'
import { html, raw } from './html'

export function demoBanner(csrf: string): string {
  const say = html`<b>${DEMO_LABEL}</b> — ${DEMO_SAY}`.value
  return html`<div class="split mb-3" data-demo>${raw(notice({ tone: 'warn', html: say }))}<form class="inline" method="POST" action="/panel/orgs/demo/remove"><input type="hidden" name="_csrf" value="${csrf}">${raw(button({ label: 'أزل العميل التجريبيّ', size: 'sm', type: 'submit' }))}</form></div>`.value
}

/** ‏يضع الشريطَ أوّلَ ما في `<main id="main">` — وصفحةٌ بلا هذا الوسم تعود كما هي. */
export function withDemoBanner(page: string, csrf: string): string {
  return page.replace(/<main id="main"[^>]*>/, (tag) => tag + demoBanner(csrf))
}
