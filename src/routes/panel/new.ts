/**
 * **«منشورات جديدة»** `/panel/new` (D-387): بابٌ واحدٌ إلى الطريقين — المعالجُ والملفّ (والحزمةُ في «التكاملات»، D-487). قراءةٌ لا فعل، لكنّ الطرقَ
 * كلَّها كتابةٌ وبناء، فالبابُ للمحرّر فأعلى: القارئُ يُردّ إلى جدول النشر بسببه (كما تُخفي الصفحاتُ أزرارَها عنه).
 */
import { Hono } from 'hono'
import type { Env } from '../../env'
import { loadSession } from '../../lib/session'
import { activeOrg, readDisplayPrefs } from '../../lib/tenancy'
import { estimatePlan, unitCosts } from '../../lib/estimate'
import { fmtMoney } from '../../lib/format'
import { allows } from '../../lib/access'
import { readSource } from '../../lib/package/sync'
import { newScreen } from '../ui/newView'
import { injectCsrf, soloPage } from '../ui/shell'
import { soloNav } from '../ui/rail'
import { buildCommands } from '../ui/command'
import { loginResponse, page, setFlash } from './shared'

export const newEntry = new Hono<{ Bindings: Env }>()

newEntry.get('/panel/new', async (c) => {
  const session = await loadSession(c.env.KV, c.req.raw, c.env.ADMIN_TOKEN)
  if (session === null) return loginResponse(c.env, c.req.raw)
  if (!allows(session.record.role ?? 'owner', 'editor')) {
    await setFlash(c.env, c.req.raw, { kind: 'warn', text: 'المنشوراتُ الجديدة للمحرّر فأعلى — وجدولُ النشر يُقرأ.' })
    return c.redirect('/panel/feed', 303)
  }
  const org = activeOrg(session.record)
  const [source, units, prefs] = await Promise.all([
    readSource(c.env.DB, org).catch(() => null),
    unitCosts(c.env.DB, org),
    readDisplayPrefs(c.env.DB, org),
  ])
  // ‏كلفةُ المنشور الواحد من الدفتر (D-487): بندٌ واحدٌ في `estimatePlan` — بلا صورة، والصورةُ تُعرض في تأكيد البناء
  const usd = estimatePlan({ items: [{}], autoImage: false, perDraft: units.perDraft, perImage: units.perImage }).usd
  const perPost = usd === null ? null : fmtMoney(usd, prefs)
  return page((nonce) => soloPage('صدى — منشورات جديدة', { href: '/panel/feed', label: 'جدول النشر', at: '/panel/new' },
    injectCsrf(newScreen({ hasPackage: source !== null, perPost }), session.record.csrf), nonce, '', buildCommands({ onPanel: false }), soloNav('feed')))
})
