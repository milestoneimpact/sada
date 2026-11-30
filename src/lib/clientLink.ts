/**
 * **رابطُ العميل الدائم** (D-460 · 0073): رابطٌ واحدٌ لكلّ عميل — لا لكلّ خطّة — يفتح أحدثَ خطّةٍ له بالصفحة نفسِها التي
 * يفتحها رابطُ الموافقة (D-353). المالكُ ينشئه وينسخه ويرسله بواتساب، ويدوّره ويلغيه.
 *
 * - **الرمز**: ‏32 بايتًا عشوائيّة، ولا يُحفظ إلّا بصمتُه (SHA-256) — فيُعرض للمالك مرّةً عند إنشائه أو تدويره، ولا يُستعاد.
 * - **العودة بالبريد**: العميلُ يكتب بريدَه في `/c`؛ إن طابق بريدًا سجّله المالكُ لعميلٍ رابطُه نافذ وصله رابطُ دخولٍ لسبعة
 *   أيّام (`client_entries`، بصمتُه لا رمزُه). لا كلمةَ مرور، والجوابُ واحدٌ طابق البريدُ أم لا.
 * - **القرار**: يُكتب في `review_verdicts` كما يُكتب من رابط الموافقة، بصفٍّ ظلٍّ في `review_links` لكلّ (رابط، خطّة) —
 *   بصمتُه نصٌّ لا يطابق بصمةَ أيّ رمز، فلا يفتح `/r/` شيئًا. فحارسُ الجدولة (D-412) يقرأ رأيه كما يقرأ رأيَ الرابط القديم.
 */
import type { Db } from './tokens'
import { hashToken, type ReviewLink } from './clientReview'

const TOKEN_SHAPE = /^[A-Za-z0-9_-]{43}$/
export const ENTRY_DAYS = 7
/** صانعُ صفوف الظلّ في `review_links` — يُستثنى من «رابطٌ نافذ» في المراجعة. */
export const SHADOW_BY = 'client-link'
const EMAIL_SHAPE = /^[^\s@<>"]{1,64}@[^\s@<>"]{1,190}\.[^\s@<>"]{2,24}$/

export interface ClientLink {
  readonly id: string
  readonly org: string
}

export interface ClientLinkState {
  readonly id: string
  readonly createdAt: string
  readonly openedAt: string | null
  readonly remindedAt: string | null
}

export interface ClientContact {
  readonly email: string | null
  readonly phone: string | null
}

function b64url(bytes: Uint8Array): string {
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

const newToken = (): string => b64url(crypto.getRandomValues(new Uint8Array(32)))

/** البريدُ مطبَّعًا — أو `null` إن لم يكن بريدًا. */
export function normEmail(raw: string): string | null {
  const e = raw.trim().toLowerCase()
  return e.length <= 254 && EMAIL_SHAPE.test(e) ? e : null
}

/** الهاتفُ أرقامًا دوليّة لـ`wa.me` (٨–١٥ رقمًا) — أو `null`. */
export function normPhone(raw: string): string | null {
  const digits = raw.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[\s\-()+.]/g, '').replace(/^00/, '')
  return /^\d{8,15}$/.test(digits) ? digits : null
}

/** **إنشاءٌ أو تدوير**: يُلغي النافذَ إن وُجد، ويعيد الرمزَ الجديد مرّةً واحدة. */
export async function rotateClientLink(db: Db, org: string, by: string, now: Date = new Date()): Promise<{ token: string; rotated: boolean }> {
  const revoked = await revokeClientLink(db, org, now)
  const token = newToken()
  await db.prepare('INSERT INTO client_links (id, org_id, token_hash, created_by, created_at) VALUES (?, ?, ?, ?, ?)')
    .bind(crypto.randomUUID(), org, await hashToken(token), by, now.toISOString()).run()
  return { token, rotated: revoked > 0 }
}

export async function revokeClientLink(db: Db, org: string, now: Date = new Date()): Promise<number> {
  const r = await db.prepare('UPDATE client_links SET revoked_at = ? WHERE org_id = ? AND revoked_at IS NULL').bind(now.toISOString(), org).run()
  return Number((r as { meta?: { changes?: number } }).meta?.changes ?? 0)
}

/** الرابطُ النافذ لهذا العميل — للّوحة. */
export async function clientLinkState(db: Db, org: string): Promise<ClientLinkState | null> {
  const row = await db.prepare('SELECT id, created_at, opened_at, reminded_at FROM client_links WHERE org_id = ? AND revoked_at IS NULL ORDER BY created_at DESC LIMIT 1')
    .bind(org).first<{ id: string; created_at: string; opened_at: string | null; reminded_at: string | null }>().catch(() => null)
  return row === null ? null : { id: row.id, createdAt: row.created_at, openedAt: row.opened_at, remindedAt: row.reminded_at }
}

/** الرابطُ لرمزه — `null` بلا تفريقٍ بين «لا يوجد» و«أُلغي». */
export async function findClientLink(db: Db, token: string): Promise<ClientLink | null> {
  if (!TOKEN_SHAPE.test(token)) return null
  const row = await db.prepare('SELECT id, org_id FROM client_links WHERE token_hash = ? AND revoked_at IS NULL LIMIT 1')
    .bind(await hashToken(token)).first<{ id: string; org_id: string }>().catch(() => null)
  return row === null ? null : { id: row.id, org: row.org_id }
}

/** رابطُ الدخول بالبريد لرمزه — نافذٌ في مدّته، ورابطُه الدائمُ لم يُلغَ. */
export async function findEntry(db: Db, token: string, now: Date = new Date()): Promise<ClientLink | null> {
  if (!TOKEN_SHAPE.test(token)) return null
  const row = await db.prepare(`SELECT l.id, l.org_id, e.expires_at FROM client_entries e JOIN client_links l ON l.id = e.link_id
      WHERE e.token_hash = ? AND l.revoked_at IS NULL LIMIT 1`)
    .bind(await hashToken(token)).first<{ id: string; org_id: string; expires_at: string }>().catch(() => null)
  if (row === null || Date.parse(row.expires_at) <= now.getTime()) return null
  return { id: row.id, org: row.org_id }
}

/** فتحُ العميل — يُكتب ليقول المالكُ «لم يُفتح منذ…». */
export async function markOpened(db: Db, link: ClientLink, now: Date = new Date()): Promise<void> {
  await db.prepare('UPDATE client_links SET opened_at = ? WHERE id = ?').bind(now.toISOString(), link.id).run().catch(() => undefined)
}

export async function markReminded(db: Db, org: string, now: Date = new Date()): Promise<void> {
  await db.prepare('UPDATE client_links SET reminded_at = ? WHERE org_id = ? AND revoked_at IS NULL').bind(now.toISOString(), org).run()
}

/** صفُّ الظلّ في `review_links` لهذا الرابط وهذه الخطّة — ليُكتب القرارُ حيث يقرؤه حارسُ الجدولة. */
export async function shadowReviewLink(db: Db, link: ClientLink, planId: string): Promise<ReviewLink> {
  const id = 'cl:' + link.id + ':' + planId
  await db.prepare(`INSERT OR IGNORE INTO review_links (id, org_id, plan_id, token_hash, created_by, expires_at) VALUES (?, ?, ?, ?, ?, '9999-12-31T00:00:00.000Z')`)
    .bind(id, link.org, planId, id, SHADOW_BY).run()
  return { id, org: link.org, planId, expiresAt: '9999-12-31T00:00:00.000Z' }
}

export async function readContact(db: Db, org: string): Promise<ClientContact> {
  const row = await db.prepare('SELECT email, phone FROM client_contacts WHERE org_id = ?').bind(org)
    .first<{ email: string | null; phone: string | null }>().catch(() => null)
  return { email: row?.email ?? null, phone: row?.phone ?? null }
}

export async function writeContact(db: Db, org: string, c: ClientContact): Promise<void> {
  await db.prepare(`INSERT INTO client_contacts (org_id, email, phone, updated_at) VALUES (?, ?, ?, datetime('now'))
      ON CONFLICT (org_id) DO UPDATE SET email = excluded.email, phone = excluded.phone, updated_at = excluded.updated_at`)
    .bind(org, c.email, c.phone).run()
}

/**
 * روابطُ دخولٍ لبريدٍ مسجّل — واحدٌ لكلّ عميلٍ سجّل هذا البريد ورابطُه نافذ. يعيد الرموزَ لتُرسَل، ولا يُحفظ إلّا بصماتُها.
 */
export async function issueEntries(db: Db, email: string, now: Date = new Date()): Promise<{ org: string; token: string }[]> {
  const rows = await db.prepare(`SELECT l.id, l.org_id FROM client_contacts c JOIN client_links l ON l.org_id = c.org_id AND l.revoked_at IS NULL
      WHERE c.email = ? LIMIT 5`).bind(email).all<{ id: string; org_id: string }>().then((r) => r.results).catch(() => [])
  const expires = new Date(now.getTime() + ENTRY_DAYS * 86_400_000).toISOString()
  const out: { org: string; token: string }[] = []
  for (const r of rows) {
    const token = newToken()
    await db.prepare('INSERT INTO client_entries (token_hash, link_id, created_at, expires_at) VALUES (?, ?, ?, ?)')
      .bind(await hashToken(token), r.id, now.toISOString(), expires).run()
    out.push({ org: r.org_id, token })
  }
  return out
}

/** أيّامٌ كاملةٌ منذ آخر فتح — أو منذ الإنشاء إن لم يُفتح قطّ. */
export function idleDays(s: ClientLinkState, now: Date = new Date()): number {
  const since = Date.parse((s.openedAt ?? s.createdAt).replace(' ', 'T') + ((s.openedAt ?? s.createdAt).includes('Z') ? '' : 'Z'))
  return Number.isNaN(since) ? 0 : Math.max(0, Math.floor((now.getTime() - since) / 86_400_000))
}

/** نصُّ التذكير — بلا رمز: الرمزُ لا يُستعاد، فيُذكَّر العميلُ بالرابط الذي عنده وبباب العودة بالبريد. */
export function reminderText(orgName: string, base: string): string {
  return 'مرحبًا — منشوراتُ ' + orgName + ' بانتظار رأيك. افتح رابطَ المراجعة الذي أرسلناه لك، '
    + 'وإن لم تجده فاطلب رابطَ دخولٍ إلى بريدك من ' + base + '/c'
}
