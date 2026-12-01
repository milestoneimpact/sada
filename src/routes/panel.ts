/**
 * مسارات اللوحة.
 *
 * منفصلةٌ عن `/admin/*` عمدا: تلك تُنادى برمزٍ في ترويسة من طرفيّة، وهذه
 * بكعكة جلسةٍ من متصفّح. وخلطُ آليّتي مصادقة في مسارٍ واحد يصنع بابا لا
 * يُفحَص إلا في إحداهما.
 *
 * **وكلّ فعلٍ هنا يمرّ بالقيود نفسها** التي يمرّ بها نداءُ الطرفيّة: زرٌّ
 * في صفحةٍ ليس طريقا جانبيّا حول الحارس.
 */

import { Hono } from 'hono'
import type { Env } from '../env'
import { client } from './panel/client'
import { home } from './panel/home'
import { session } from './panel/session'
import { channels } from './panel/channels'
import { plan } from './panel/plan'
import { feed } from './panel/feed'
import { correct } from './panel/correct'
import { newEntry } from './panel/new'
import { sources } from './panel/sources'
import { media } from './panel/media'
import { pkg } from './panel/package'
import { reports } from './panel/reports'
import { drafts } from './panel/drafts'
import { notices } from './panel/notices'
import { vitals } from './panel/vitals'
import { help } from './panel/help'
import { privacy } from './panel/privacy'

import { dispatchSoon, SCHEDULING_PATHS } from './panel/shared'
import { loadSession } from '../lib/session'
import { activeOrg } from '../lib/tenancy'
import { isDemoOrg, mayBeDemo } from '../lib/demoFlag'
import { withDemoBanner } from './ui/demoBanner'

export { setFlash } from './panel/shared'

export const panel = new Hono<{ Bindings: Env }>()

// ‏**بعد كلّ فعلٍ يضع موعدًا: ما يحلّ قبل الدورة التالية يُرسَل إلى دقيقته** (D-320). وسيطٌ واحدٌ لا سطرٌ في كلّ مسار،
// ‏والمسارُ كما يوجّهه Hono (D-315). وما رُدّ لا يُرسَل له شيء
panel.use('*', async (c, next) => {
  await next()
  if (c.req.method === 'POST' && c.res.status < 400 && SCHEDULING_PATHS.test(c.req.path)) dispatchSoon(c)
})

// ‏**«تجريبي» على كلّ صفحةٍ في العميل التجريبيّ** (D-462): اللوحُ والصفحاتُ المفردة تُبنى بقوالبَ شتّى، فالشريطُ يُوضع هنا مرّةً
// ‏بعد الرسم — كما يُحقَن رمزُ النموذج في موضعٍ واحد (D-019): صفحةٌ تُضاف غدًا لا تنساه
panel.use('*', async (c, next) => {
  await next()
  if (c.req.method !== 'GET' || c.res.status !== 200 || !(c.res.headers.get('Content-Type') ?? '').startsWith('text/html')) return
  const session = await loadSession(c.env.KV, c.req.raw, c.env.ADMIN_TOKEN).catch(() => null)
  if (session === null || !mayBeDemo(activeOrg(session.record)) || !(await isDemoOrg(c.env.DB, activeOrg(session.record)))) return
  const headers = new Headers(c.res.headers)
  headers.delete('Content-Length')
  c.res = new Response(withDemoBanner(await c.res.text(), session.record.csrf), { status: 200, headers })
})

// الترتيبُ ترتيبُ التسجيل الأصليّ قبل القسمة (D-278): Hono يطابق بترتيب التسجيل.
panel.route('/', client)
panel.route('/', home)
panel.route('/', session)
panel.route('/', channels)
panel.route('/', plan)
panel.route('/', feed)
panel.route('/', correct)
panel.route('/', newEntry)
panel.route('/', sources)
panel.route('/', media)
panel.route('/', pkg)
panel.route('/', reports)
panel.route('/', drafts)
panel.route('/', notices)
panel.route('/', vitals)
panel.route('/', help)
panel.route('/', privacy)
