/**
 * **جدول النشر** `/panel/feed` (D-386): قراءةٌ لكلّ دور، والأفعالُ على البطاقات بمساراتها القائمة وحرّاسِها (`access.ts`
 * و`mayDo`) — فلا اعتمادَ يُعاد بناؤه هنا، والصفحةُ تعرض الزرَّ لمن يملكه وتخفيه عمّن لا.
 *
 * `?s=awaiting|writing|queued|published` يرسم شريحةً واحدة في الخادم (D-446)، وما سواها الكلّ.
 * `?before=YYYY-MM-DD` يفتح ستّين يومًا قبله من «ما نُشر»؛ وما ليس يومًا يُهمَل.
 */
import { Hono } from 'hono'
import type { Env } from '../../env'
import { feedModel } from '../../lib/feed'
import { feedScreen, parseFeedFilter } from '../ui/feedView'
import { loadSession } from '../../lib/session'
import { activeOrg } from '../../lib/tenancy'
import { ownerZone } from '../../lib/time/ownerZone'
import { notice, toastRegion } from '../ui/components/toast'
import { escapeHtml } from '../ui/escape'
import { injectCsrf, soloPage } from '../ui/shell'
import { soloNav } from '../ui/rail'
import { channelBanners, fabNew } from '../panelView'
import { bannerStack } from '../ui/components/banner'
import { listAccounts, viewChannels } from '../../lib/channels'
import { buildCommands } from '../ui/command'
import { loginResponse, page, soloScope, takeFlash } from './shared'
import { titled } from '../ui/scope'

export const feed = new Hono<{ Bindings: Env }>()

feed.get('/panel/feed', async (c) => {
  const session = await loadSession(c.env.KV, c.req.raw, c.env.ADMIN_TOKEN)
  if (session === null) return loginResponse(c.env, c.req.raw)
  const org = activeOrg(session.record)
  const now = new Date()
  const q = c.req.query('before') ?? ''
  const before = /^\d{4}-\d{2}-\d{2}$/.test(q) ? q : null
  const [zone, flash, accounts] = await Promise.all([ownerZone(c.env.DB, c.req.header('Cookie') ?? null), takeFlash(c.env, c.req.raw), listAccounts(c.env.DB, org)])
  const scope = await soloScope(c.env.DB, session.record, '/panel/feed')
  const model = await feedModel(c.env.DB, org, zone, now, before)
  // ‏‏رصّةُ اللوحة نفسُها في مجرى الصفحة (D-481): المنقطعةُ والمقتربةُ وحدهما، والأسرارُ لا تغيّر حكمَهما فلا تُقرأ هنا
  const banners = bannerStack(channelBanners(viewChannels(accounts, () => true), now))
  const body = banners + feedScreen({ model, zone, now, role: session.record.role ?? 'owner', filter: parseFeedFilter(c.req.query('s')) }) +
    // ‏الزرُّ العائم بابُ الكتابة على الهاتف (D-480)، فيخفى «+ جديد» من الرأس هناك؛ وعلى العريض لا يُرسم
    fabNew(session.record.role) +
    (flash === null ? '' : toastRegion(notice({ tone: flash.kind, html: escapeHtml(flash.text), alert: flash.kind === 'bad' })))
  return page((nonce) => soloPage('صدى — ' + titled('جدول النشر', scope), { href: '/panel', label: 'الرئيسيّة' }, injectCsrf(body, session.record.csrf), nonce,
    '', buildCommands({ onPanel: false }), soloNav('feed', undefined, { scope }), undefined, scope))
})
