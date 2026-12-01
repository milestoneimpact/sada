/**
 * **رابطُ موافقة العميل** — المسارُ العامّ (D-353). لا جلسة: الرمزُ في الرابط هو الإذنُ كلُّه، ويُقارَن ببصمته وحدها.
 *
 * - الرابطُ لخطّةٍ بعينها: إن صارت للمنظّمة خطّةٌ أحدث سقط، ويطلب العميلُ رابطًا جديدًا.
 * - الصورُ بعناوين موقَّعة لربع ساعة (`/m/…`، D-050) لا بعناوين اللوحة التي تطلب جلسة.
 * - الرفضُ جوابٌ واحد بلا سبب (لا يوجد · انتهى · أُلغي · أحدث): لا يُعلَم من الجواب أيُّ الرموز كان صحيحًا.
 * - والعميلُ لا ينشر ولا يعتمد: قرارُه يُكتب في `review_verdicts`، ويُسجَّل في السجلّ، ويظهر إشعارًا للمالك.
 */
import { Hono, type Context } from 'hono'
import type { Env } from '../env'
import { clientIdentity, findLink, recordVerdict, verdictsFor, type ClientVerdict, type ReviewLink } from '../lib/clientReview'
import { findClientLink, findEntry, issueEntries, markOpened, normEmail, shadowReviewLink } from '../lib/clientLink'
import { ipBucket } from '../lib/rateLimit'
import { sendText } from '../lib/mail/send'
import { validZone } from '../lib/time/zone'
import { CLIENT_TZ_COOKIE, CLIENT_TZ_SCRIPT, pastDue } from './ui/clientReviewView'
import { latestPlan } from '../lib/plan/job'
import { reviewModel } from '../lib/plan/review'
import { ownerZone } from '../lib/time/ownerZone'
import { signMediaToken } from '../lib/media/link'
import { record } from '../lib/audit'
import { shell } from './ui/shell'
import { clientEnterScreen, clientReviewGone, clientReviewScreen, type ClientCard } from './ui/clientReviewView'
import { page } from './panel/shared'

/** صورةُ المعاينة: أيقونةُ صدى من الخادم نفسِه (`/icons/sada.png`، D-151) — لا CDN ولا صورةَ منشور. */
export const OG_IMAGE = '/icons/sada.png'

export const review = new Hono<{ Bindings: Env }>()

const TITLE = 'صدى — راجع منشوراتك'

/** منطقةُ متصفّح العميل من كعكته القصيرة على `/r` (D-428) — ليست سرًّا ولا تدخل قرارًا. */
export function clientZoneOf(cookie: string | null): string | null {
  const m = new RegExp('(?:^|;\\s*)' + CLIENT_TZ_COOKIE + '=([^;]+)').exec(cookie ?? '')
  if (m === null) return null
  // ‏و«UTC» ليست منطقةَ إنسان (D-436): متصفّحٌ بلا ضبطٍ أو آليٌّ يقولها، فيُعاد الرسمُ بعد «موافق» بغرينتش — فتسقط إلى منطقة المالك
  try { const z = validZone(decodeURIComponent(m[1]!)); return z === null || /^(Etc\/)?(UTC|GMT|Universal|Zulu)$/i.test(z) ? null : z } catch { return null }
}

function gone(): Response {
  return page((nonce) => shell(TITLE, clientReviewGone(), nonce, '', { prefetch: false }), 404)
}

// ‏صيغةُ العدد بالعربيّة: مفردٌ ومثنّى وجمعٌ (٣–١٠) وتمييزٌ مفرد (١١ فما فوق)
export function waitingPhrase(n: number): string {
  if (n === 1) return 'منشورٌ واحد'
  if (n === 2) return 'منشوران'
  if (n % 100 >= 3 && n % 100 <= 10) return n + ' منشوراتٍ'
  return n + ' منشورًا'
}

/** ‏موضعُ المنشور من `?i=` (D-457): رقمٌ أو «end» — وما سواهما كأنّه لم يُكتب. */
export function atOf(q: string | undefined): number | 'end' | null {
  if (q === 'end') return 'end'
  return q !== undefined && /^\d{1,4}$/.test(q) ? Number(q) : null
}

/**
 * ‏ما تحتاجه الصفحةُ من رابطها: المنظّمة، والخطّةُ التي يفتحها، ومسارُه، وصفُّ `review_links` الذي يُكتب عليه الرأي.
 */
interface Opened {
  readonly org: string
  readonly planId: string
  readonly base: string
  readonly expiresAt: string | null
  readonly link: () => Promise<ReviewLink>
}

type C = Context<{ Bindings: Env }>

async function show(c: C, o: Opened, now: Date, noteError?: { readonly key: string }): Promise<Response> {
  const plan = await latestPlan(c.env.DB, o.org)
  if (plan === null || plan.id !== o.planId) return gone()
  const [model, verdicts, zone, identity, accounts] = await Promise.all([
    reviewModel(c.env.DB, o.org, plan),
    verdictsFor(c.env.DB, o.org, plan.id),
    ownerZone(c.env.DB, null),
    clientIdentity(c.env.DB, o.org),
    c.env.DB.prepare("SELECT platform, display_name FROM accounts WHERE org_id = ? AND status = 'active' ORDER BY id")
      .bind(o.org).all<{ platform: string; display_name: string | null }>().then((r) => r.results).catch(() => []),
  ])
  const authors: Record<string, string> = {}
  for (const a of accounts) if (authors[a.platform] === undefined && a.display_name !== null) authors[a.platform] = a.display_name
  const cards: ClientCard[] = await Promise.all(model.cards.map(async (card) => ({
    card,
    mediaSrc: card.mediaId === null ? null : '/m/' + await signMediaToken(c.env.TOKEN_ENC_KEY, card.mediaId, now).catch(() => ''),
  })))
  const body = clientReviewScreen({
    token: c.req.param('token') ?? '', base: o.base, orgName: identity.name, initials: identity.initials, logoUrl: identity.logoUrl, whatsapp: identity.whatsapp, authors, cards, verdicts, zone: zone ?? null,
    clientZone: clientZoneOf(c.req.header('Cookie') ?? null),
    expiresAt: o.expiresAt, saved: c.req.query('saved') === '1', at: atOf(c.req.query('i')), now,
    ...(noteError === undefined ? {} : { noteError }),
  })
  // ‏بطاقةُ المعاينة (D-453): اسمُ العلامة وعددُ المنشورات وحده — لا نصَّ منشورٍ ولا صورتَه في معاينةٍ تُخزَّن عند المنصّة
  const base = c.env.PUBLIC_BASE_URL ?? new URL(c.req.url).origin
  // ‏العددُ للبنود التي لا رأيَ فيها بعدُ وحدها — كما يعدّها «اعتمد الكلّ»
  const posted = cards.filter((x) => x.card.post !== null)
  const waiting = posted.filter((x) => !verdicts.has(x.card.key)).length
  const og = { url: base + o.base, image: base + OG_IMAGE }
  const description = posted.length === 0 ? 'صفحةُ مراجعةٍ خاصّة — تظهر المنشوراتُ هنا حين تُكتب.'
    : waiting === 0 ? 'قلتَ رأيك في كلّ المنشورات — شكرًا لك.'
    : waitingPhrase(waiting) + ' بانتظار رأيك — قل «موافق» أو «أطلب تعديلًا».'
  // ‏ولا جلبَ مسبقًا لروابط اللوحة (D-470): العميلُ بلا جلسة
  const res = page((nonce) => shell(identity.name + ' — راجع منشوراتك', body, nonce, CLIENT_TZ_SCRIPT, { og, description, prefetch: false }), noteError === undefined ? 200 : 422)
  // ‏الرمزُ في العنوان: لا يُرسَل إلى موقعٍ آخر في «Referer»، ولا تُخزَّن الصفحةُ في وسيط
  return privately(res)
}

function privately(res: Response): Response {
  res.headers.set('Referrer-Policy', 'no-referrer')
  res.headers.set('Cache-Control', 'no-store')
  return res
}

async function say(c: C, o: Opened, now: Date): Promise<Response> {
  const plan = await latestPlan(c.env.DB, o.org)
  if (plan === null || plan.id !== o.planId) return gone()
  let form: FormData
  try { form = await c.req.formData() } catch { form = new FormData() }
  const key = String(form.get('key') ?? '')
  const verdict = String(form.get('verdict') ?? '')
  const all = form.get('all') === '1'
  // ‏‏بعد الرأي ينتقل العميلُ إلى المنشور التالي (D-457) — وبعد الأخير إلى «شكرًا» (الصفحةُ تقرأ ما فوق العدد «end»)
  const atRaw = /^i(\d{1,4})$/.exec(String(form.get('at') ?? ''))
  const anchor = atRaw === null ? '' : '&i=' + String(Number(atRaw[1]) + 1)
  if (verdict !== 'approve' && verdict !== 'changes') return c.text('قرارٌ غير معروف', 400)
  // ‏البندُ من هذه الخطّة وحدها — بصمةٌ لا تطابق بندًا قائمًا لا تُكتب
  const [model, zone] = await Promise.all([reviewModel(c.env.DB, o.org, plan), ownerZone(c.env.DB, null)])
  // ‏ما فات موعدُه لا يقبل رأيًا من الخادم أيضًا (D-479) — التعطيلُ في الصفحة وحده تتخطّاه «وافقتُ على الكلّ» أو طلبٌ مصنوع
  const late = (k: Parameters<typeof pastDue>[0]): boolean => pastDue(k, zone ?? null, now)
  if (all) {
    // ‏«اعتمد الكلّ» (D-453): الموافقةُ وحدها، وللبنود التي لا رأيَ فيها بعدُ وحدها — «أطلب تعديلًا» لا تُمحى بضغطةٍ جامعة
    if (verdict !== 'approve') return c.text('قرارٌ غير معروف', 400)
    const said = await verdictsFor(c.env.DB, o.org, plan.id)
    const keys = model.cards.filter((x) => x.post !== null && !said.has(x.key) && !late(x)).map((x) => x.key)
    const link = await o.link()
    for (const k of keys) await recordVerdict(c.env.DB, link, k, 'approve', '', now)
    await record(c.env.DB, { actor: 'client', action: 'review.approve_all', target: plan.id, detail: String(keys.length) }, c.req.raw)
    return new Response(null, { status: 303, headers: { Location: o.base + '?saved=1&i=end', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store' } })
  }
  const target = model.cards.find((x) => x.key === key && x.post !== null)
  if (target === undefined) return c.text('لا منشورَ بهذا المرجع', 400)
  if (late(target)) return c.text('فات موعدُ هذا المنشور', 409)
  const note = String(form.get('note') ?? '')
  // ‏«أطلب تعديلًا» بلا ملحوظة لا يقول للفريق ما يُغيَّر (D-470): يُعاد رسمُ المنشور نفسِه بخطأ الحقل، ولا يُكتب شيء
  if (verdict === 'changes' && note.trim() === '') return show(c, o, now, { key })
  await recordVerdict(c.env.DB, await o.link(), key, verdict as ClientVerdict, note, now)
  await record(c.env.DB, { actor: 'client', action: 'review.' + verdict, target: plan.id, detail: key }, c.req.raw)
  return new Response(null, { status: 303, headers: { Location: o.base + '?saved=1' + anchor, 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store' } })
}

/** رابطُ الخطّة (D-353). */
async function byPlanLink(c: C, now: Date): Promise<Opened | null> {
  const token = c.req.param('token') ?? ''
  const link = await findLink(c.env.DB, token, now)
  return link === null ? null : { org: link.org, planId: link.planId, base: '/r/' + token, expiresAt: link.expiresAt, link: async () => link }
}

/** رابطُ العميل الدائم أو رابطُ دخوله بالبريد (D-460): يفتح أحدثَ خطّةٍ للعميل أيًّا كانت. */
async function byClientLink(c: C, entry: boolean, now: Date): Promise<Opened | null> {
  const token = c.req.param('token') ?? ''
  const link = entry ? await findEntry(c.env.DB, token, now) : await findClientLink(c.env.DB, token)
  if (link === null) return null
  const plan = await latestPlan(c.env.DB, link.org)
  if (plan === null) return null
  return { org: link.org, planId: plan.id, base: (entry ? '/c/e/' : '/c/') + token, expiresAt: null, link: () => shadowReviewLink(c.env.DB, link, plan.id) }
}

function goneClient(): Response {
  return privately(page((nonce) => shell(TITLE, clientEnterScreen({ sent: false, gone: true }), nonce, '', { prefetch: false }), 404))
}

review.get('/r/:token', async (c) => {
  const now = new Date()
  const o = await byPlanLink(c, now)
  return o === null ? gone() : show(c, o, now)
})

review.post('/r/:token', async (c) => {
  const now = new Date()
  const o = await byPlanLink(c, now)
  return o === null ? gone() : say(c, o, now)
})

for (const entry of [false, true]) {
  const path = entry ? '/c/e/:token' : '/c/:token'
  review.get(path, async (c) => {
    const now = new Date()
    const o = await byClientLink(c, entry, now)
    if (o === null) return goneClient()
    const link = entry ? await findEntry(c.env.DB, c.req.param('token'), now) : await findClientLink(c.env.DB, c.req.param('token'))
    if (link !== null) await markOpened(c.env.DB, link, now)
    return show(c, o, now)
  })
  review.post(path, async (c) => {
    const now = new Date()
    const o = await byClientLink(c, entry, now)
    return o === null ? goneClient() : say(c, o, now)
  })
}

/** ‏بابُ العودة بالبريد (D-460). */
review.get('/c', (c) => privately(page((nonce) => shell(TITLE, clientEnterScreen({ sent: c.req.query('sent') === '1' }), nonce, '', { prefetch: false }))))

/** ‏حدُّ الطلب: خمسةٌ في ربع ساعةٍ لكلّ عنوان (أو شبكة `/64`) — والزائدُ يُجاب بالجواب نفسِه ولا يُرسَل شيء. */
export const ENTRY_MAX = 5

review.post('/c', async (c) => {
  let form: FormData
  try { form = await c.req.formData() } catch { form = new FormData() }
  const email = normEmail(String(form.get('email') ?? ''))
  const done = new Response(null, { status: 303, headers: { Location: '/c?sent=1', 'Cache-Control': 'no-store' } })
  const bucket = 'client-entry:' + ipBucket(c.req.raw)
  const tries = Number(await c.env.KV.get(bucket).catch(() => null) ?? '0')
  if (email === null || tries >= ENTRY_MAX) return done
  await c.env.KV.put(bucket, String(tries + 1), { expirationTtl: 15 * 60 }).catch(() => undefined)
  // ‏العملُ كلُّه بعد الجواب (D-461): الردُّ 303 فورًا في الحالين، فلا يكشف زمنُه أنّ البريد مسجَّل
  const env = c.env
  const raw = c.req.raw
  const base = env.PUBLIC_BASE_URL ?? new URL(c.req.url).origin
  const work = (async () => {
    for (const e of await issueEntries(env.DB, email)) {
      const name = (await clientIdentity(env.DB, e.org)).name
      const r = await sendText(env.EMAIL, email, name + ' — رابطُ الدخول إلى صفحة مراجعتك',
        'افتح هذا الرابط لترى منشورات ' + name + ' وتقول رأيك فيها. يعمل سبعةَ أيّام، ولا تشاركه.\n\n' + base + '/c/e/' + e.token + '\n')
      // ‏السببُ وحده يُسجَّل — لا البريدُ ولا الرمز
      await record(env.DB, { actor: 'client', action: 'client_link.entry', target: e.org, detail: r.sent ? 'أُرسل' : 'تعذّر: ' + r.reason, org: e.org }, raw)
    }
  })().catch(() => undefined)
  let ctx: { waitUntil(p: Promise<unknown>): void } | null = null
  try { ctx = c.executionCtx } catch { ctx = null }
  ctx?.waitUntil(work)
  return done
})
