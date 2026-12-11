/**
 * ‏**«انشر على الصفحة أيضًا»** (D-512): منشورُ LinkedIn على الحساب الشخصيّ يُولد له **توأمٌ** على صفحة الشركة المربوطة —
 * ‏بالنصّ والوسيط والموعد نفسِها، **وصفٌّ له ومفتاحٌ له** (D-004): `<مفتاح الأصل>:dest:<حساب الصفحة>` كنُسخ الوجهات (D-423)،
 * ‏فلا يُنشأ مرّتين ولا يُرسَل بمفتاح أصله.
 *
 * ‏- **الإعدادُ للمساحة** (`settings.linkedin_also_page` = معرّفُ حساب الصفحة)، و**يُطبَّق على ما يُنشأ بعده** وحدَه: يُستدعى
 * ‏  `ensureTwin` من أبواب الإنشاء (الخطّة المستورَدة، والاعتماد، والمسوّدة، والمحرّر)، لا من قراءةٍ عامّة. وما قبله لا يُمسّ إلّا بـ
 * ‏  «طبّقه على المنشورات المجدولة القادمة» (`applyUpcoming`).
 * ‏- **والتوأمُ يتبع قرارَ أصله** (`syncTwins`): اعتمادُ الأصل يعتمده، ورفضُه يرفضه، وتعديلُ نصّه قبل الاعتماد يعدّله.
 * ‏- **ويُجدوَل مع أصله** (`followTwins` من `schedulePost`)، **ولا يمسكه**: صفحةٌ غائبةٌ أو بلا `w_organization_social` تُبقي التوأمَ
 * ‏  معتمَدًا بسببٍ من `PAGE_SAY`، والأصلُ يُجدوَل كما هو.
 * ‏- **ولا يراه العميل**: لا `plan_id` ولا `plan_item_id` له، فرابطُ الموافقة يعرض البندَ مرّةً، ورأيُ العميل يُحكم به على التوأم
 * ‏  من أصله (`clientApprovalHold`).
 */
import type { Db } from './tokens'
import { destinationKeyOf, PAGE_SAY, pageCanPublish } from './linkedinPage'

export const ALSO_PAGE_KEY = 'linkedin_also_page'
/** ‏اختيارُ المنشور الواحد: «لا توأم». */
export const ALSO_PAGE_OFF = 'off'

export interface LinkedPage { readonly id: string; readonly name: string; readonly active: boolean }

/** ‏صفحاتُ LinkedIn المربوطة في المساحة. */
export async function linkedPages(db: Db, org: string): Promise<LinkedPage[]> {
  const { results } = await db
    .prepare("SELECT id, display_name, status FROM accounts WHERE org_id = ? AND platform = 'linkedin' AND kind = 'org' ORDER BY display_name, id")
    .bind(org)
    .all<{ id: string; display_name: string; status: string }>()
    .catch(() => ({ results: [] as { id: string; display_name: string; status: string }[] }))
  return results.map((r) => ({ id: r.id, name: r.display_name, active: r.status === 'active' }))
}

/** ‏الصفحةُ المختارة في الإعداد — أو `null` حين يُطفأ. */
export async function readAlsoPage(db: Db, org: string): Promise<string | null> {
  const row = await db.prepare('SELECT value FROM settings WHERE key = ? AND org_id = ?').bind(ALSO_PAGE_KEY, org)
    .first<{ value: string }>().catch(() => null)
  const v = row?.value.trim() ?? ''
  return v === '' || v === ALSO_PAGE_OFF ? null : v
}

/** ‏يكتب الإعداد: معرّفُ صفحةٍ مربوطةٍ أو `null` للإطفاء. صفحةٌ ليست في المساحة تُردّ. */
export async function writeAlsoPage(db: Db, org: string, account: string | null, by: string): Promise<{ ok: true } | { ok: false; reason: string }> {
  if (account !== null && !(await linkedPages(db, org)).some((p) => p.id === account)) {
    return { ok: false, reason: 'هذه الصفحةُ ليست مربوطةً في هذه المساحة — اربطها أوّلًا' }
  }
  await db
    .prepare(`INSERT INTO settings (key, value, updated_by, org_id) VALUES (?, ?, ?, ?)
              ON CONFLICT (org_id, key) DO UPDATE SET value = excluded.value, updated_by = excluded.updated_by, updated_at = datetime('now')`)
    .bind(ALSO_PAGE_KEY, account ?? ALSO_PAGE_OFF, by, org)
    .run()
  return { ok: true }
}

interface OriginRow {
  id: string; platform: string; status: string; idempotency_key: string; text: string; account_id: string | null
  approved_by: string | null; approved_at: string | null; scheduled_at: string | null
}

const ORIGIN_COLS = 'id, platform, status, idempotency_key, text, account_id, approved_by, approved_at, scheduled_at'

async function origin(db: Db, org: string, postId: string): Promise<OriginRow | null> {
  return db.prepare(`SELECT ${ORIGIN_COLS} FROM posts WHERE id = ? AND org_id = ?`).bind(postId, org).first<OriginRow>()
}

/** ‏أصلٌ يصلح له توأم: LinkedIn شخصيّ، ليس نسخةَ وجهة، ولم يُرفض ولم يُنشر. */
async function eligible(db: Db, org: string, p: OriginRow): Promise<boolean> {
  if (p.platform !== 'linkedin' || p.idempotency_key.includes(':dest:') || p.idempotency_key.includes(':rejected:')) return false
  if (!['draft', 'approved', 'edited', 'queued'].includes(p.status)) return false
  if (p.account_id === null) return true
  const acct = await db.prepare('SELECT kind FROM accounts WHERE id = ? AND org_id = ?').bind(p.account_id, org).first<{ kind: string }>()
  return acct?.kind !== 'org'
}

/** ‏حسابُ الصفحة من مفتاح التوأم — يبقى ولو مُحي `account_id` بسحب الموعد. */
export function pageOfKey(key: string): string | null {
  const at = key.lastIndexOf(':dest:')
  if (at < 0) return null
  const acct = key.slice(at + 6)
  return acct === '' || acct.includes(':') ? null : acct
}

async function choiceOf(db: Db, org: string, postId: string): Promise<string | null> {
  const row = await db.prepare('SELECT also_page FROM posts WHERE id = ? AND org_id = ?').bind(postId, org)
    .first<{ also_page: string | null }>().catch(() => null)
  return row?.also_page ?? null
}

/**
 * ‏**يُنشئ التوأمَ إن وجب** — يُستدعى من أبواب الإنشاء. `choice`: اختيارُ المحرّر («on» أو «off») يُحفظ على المنشور ويغلب الإعداد.
 * ‏ويعيد التوأمَ (قائمًا أو جديدًا) أو `null`. وإعادةُ الاستدعاء لا تكرّر شيئًا: المفتاحُ مشتقّ.
 */
export async function ensureTwin(db: Db, org: string, postId: string, choice?: 'on' | 'off'): Promise<{ id: string; created: boolean } | null> {
  const p = await origin(db, org, postId)
  if (p === null || !(await eligible(db, org, p))) return null
  const setting = await readAlsoPage(db, org)
  if (choice === 'off') {
    await db.prepare('UPDATE posts SET also_page = ? WHERE id = ? AND org_id = ?').bind(ALSO_PAGE_OFF, postId, org).run().catch(() => undefined)
    // ‏وتوأمٌ لم يغادر يُمحى — أُطفئ له
    await dropOpenTwins(db, org, p.idempotency_key)
    return null
  }
  const stored = await choiceOf(db, org, postId)
  if (choice === undefined && stored === ALSO_PAGE_OFF) return null
  let page = stored !== null && stored !== ALSO_PAGE_OFF ? stored : setting
  if (choice === 'on' && page === null) page = (await linkedPages(db, org))[0]?.id ?? null
  if (page === null) return null
  if (choice === 'on') await db.prepare('UPDATE posts SET also_page = ? WHERE id = ? AND org_id = ?').bind(page, postId, org).run().catch(() => undefined)

  const key = destinationKeyOf(p.idempotency_key, page)
  const found = await db.prepare('SELECT id FROM posts WHERE idempotency_key = ? AND org_id = ?').bind(key, org).first<{ id: string }>()
  if (found !== null) return { id: found.id, created: false }
  const exists = await db.prepare("SELECT id FROM accounts WHERE id = ? AND org_id = ? AND platform = 'linkedin' AND kind = 'org'").bind(page, org).first<{ id: string }>()
  const id = crypto.randomUUID()
  // ‏المجدولُ يولد توأمُه معتمَدًا ثمّ يُجدوَل بموعده — والطابورُ يرسل كلًّا وحده
  const status = p.status === 'queued' ? 'approved' : p.status
  await db
    .prepare(
      `INSERT INTO posts (id, org_id, brand_id, platform, source_id, source_hash, model, cost_usd, type, text, media_json, source_refs,
                          rationale, has_url, status, idempotency_key, approved_by, approved_at, original_text, copy_origin, edited_in_sada, account_id)
       SELECT ?1, org_id, brand_id, platform, source_id, source_hash, model, 0, type, text, media_json, source_refs,
              rationale, has_url, ?5, ?2, approved_by, approved_at, original_text, copy_origin, edited_in_sada, ?6
         FROM posts WHERE id = ?3 AND org_id = ?4`,
    )
    .bind(id, key, postId, org, status, exists === null ? null : page)
    .run()
  await db
    .prepare(
      `INSERT INTO media (id, post_id, org_id, brand_id, r2_key, mime, bytes, prompt, model, cost_usd, status, idempotency_key, note, headline, width, height, upload_id, duration_ms)
       SELECT lower(hex(randomblob(16))), ?1, org_id, brand_id, r2_key, mime, bytes, prompt, model, 0, status, idempotency_key || ':dest:' || ?2, note, headline, width, height, upload_id, duration_ms
         FROM media WHERE post_id = ?3 AND org_id = ?4 AND status = 'ready'`,
    )
    .bind(id, page, postId, org)
    .run()
  return { id, created: true }
}

/** ‏يمحو توائمَ المفتاح التي لم تغادر (مسوّدةٌ أو معتمَدةٌ لم تُجدوَل) ووسيطَها — ويعيد عددَها. */
export async function dropOpenTwins(db: Db, org: string, key: string): Promise<number> {
  const prefix = key + ':dest:'
  const { results } = await db.prepare(`SELECT id, idempotency_key FROM posts WHERE org_id = ? AND substr(idempotency_key, 1, ?) = ?
                                         AND status IN ('draft', 'approved', 'edited') AND dispatched_at IS NULL`)
    .bind(org, prefix.length, prefix).all<{ id: string; idempotency_key: string }>()
  let n = 0
  for (const r of results) {
    if (pageOfKey(r.idempotency_key) === null) continue
    await db.prepare('DELETE FROM media WHERE post_id = ? AND org_id = ?').bind(r.id, org).run()
    await db.prepare("DELETE FROM posts WHERE id = ? AND org_id = ? AND status IN ('draft', 'approved', 'edited')").bind(r.id, org).run()
    n += 1
  }
  return n
}

interface TwinRow { id: string; status: string; idempotency_key: string; text: string; dispatched_at: string | null; scheduled_at: string | null }

/** ‏توائمُ الأصل على الصفحات — بالمفتاح المشتقّ نفسِه، لا النُّسخُ بنصٍّ آخر (`:t:`). */
export async function twinsOf(db: Db, org: string, key: string): Promise<TwinRow[]> {
  const prefix = key + ':dest:'
  const { results } = await db
    .prepare(`SELECT p.id, p.status, p.idempotency_key, p.text, p.dispatched_at, p.scheduled_at FROM posts p
               WHERE p.org_id = ? AND substr(p.idempotency_key, 1, ?) = ? AND p.platform = 'linkedin' ORDER BY p.id`)
    .bind(org, prefix.length, prefix)
    .all<TwinRow>()
  return results.filter((r) => pageOfKey(r.idempotency_key) !== null)
}

/**
 * ‏**التوأمُ يتبع قرارَ أصله** — يُستدعى بعد كلّ قرارٍ على الأصل (اعتماد، رفض، حفظُ نصّ، تراجع). وما غادر (مجدولٌ أو منشور) لا يُمسّ.
 */
export async function syncTwins(db: Db, org: string, postId: string): Promise<number> {
  const p = await origin(db, org, postId)
  if (p === null || p.idempotency_key.includes(':dest:')) return 0
  const base = p.idempotency_key.replace(/:rejected:[^:]+$/, '')
  let changed = 0
  for (const t of await twinsOf(db, org, base)) {
    const open = t.status === 'draft' || t.status === 'approved' || t.status === 'edited' || t.status === 'rejected'
    if (!open || t.dispatched_at !== null) continue
    let next: string | null = null
    if (p.status === 'rejected') next = 'rejected'
    else if (p.status === 'draft') next = 'draft'
    else if (['approved', 'edited', 'queued', 'published'].includes(p.status)) next = p.status === 'edited' ? 'edited' : 'approved'
    if (next === null) continue
    // ‏نصُّ التوأم نصُّ أصله ما دام لم يُعتمد — والمعتمَدُ يأخذ النصَّ المعتمَد ساعةَ اعتماده
    const text = next === 'rejected' ? t.text : p.text
    if (next === t.status && text === t.text) continue
    await db
      .prepare(`UPDATE posts SET status = ?, text = ?, has_url = (SELECT has_url FROM posts WHERE id = ? AND org_id = ?), type = (SELECT type FROM posts WHERE id = ? AND org_id = ?),
                       approved_by = CASE WHEN ? IN ('approved', 'edited') THEN ? ELSE approved_by END,
                       approved_at = CASE WHEN ? IN ('approved', 'edited') THEN ? ELSE approved_at END
                 WHERE id = ? AND org_id = ? AND dispatched_at IS NULL AND status IN ('draft', 'approved', 'edited', 'rejected')`)
      .bind(next, text, p.id, org, p.id, org, next, p.approved_by, next, p.approved_at, t.id, org)
      .run()
    changed += 1
  }
  return changed
}

/** ‏سببُ إمساك التوأم عند صفحته — من `PAGE_SAY`، أو `null` حين تنشر. */
export async function pageHold(db: Db, org: string, accountId: string): Promise<string | null> {
  const acct = await db.prepare("SELECT status FROM accounts WHERE id = ? AND org_id = ? AND platform = 'linkedin' AND kind = 'org'")
    .bind(accountId, org).first<{ status: string }>().catch(() => null)
  if (acct === null || acct.status !== 'active') return PAGE_SAY.none
  const tok = await db.prepare('SELECT scopes FROM tokens WHERE account_id = ? AND org_id = ?').bind(accountId, org).first<{ scopes: string }>().catch(() => null)
  if (tok === null || !pageCanPublish(tok.scopes)) return PAGE_SAY.scope
  return null
}

export interface TwinFollow { readonly id: string; readonly ok: boolean; readonly reason?: string }

/**
 * ‏**يُجدوَل التوأمُ مع أصله** — من `schedulePost` بعد نجاح الأصل. وسقوطُه لا يمسّ الأصل: يبقى معتمَدًا بسببه.
 */
export async function followTwins(db: Db, org: string, postId: string, when: string, now: Date, holdSeconds = 0): Promise<TwinFollow[]> {
  const p = await origin(db, org, postId)
  if (p === null || p.platform !== 'linkedin' || p.idempotency_key.includes(':dest:')) return []
  await syncTwins(db, org, postId)
  const { schedulePost } = await import('./schedule/job')
  const out: TwinFollow[] = []
  for (const t of await twinsOf(db, org, p.idempotency_key)) {
    if (t.status !== 'approved' && t.status !== 'edited') continue
    const page = pageOfKey(t.idempotency_key)!
    const held = await pageHold(db, org, page)
    if (held !== null) { out.push({ id: t.id, ok: false, reason: held }); continue }
    const r = await schedulePost(db, t.id, page, when, now, org, holdSeconds)
    out.push(r.ok ? { id: t.id, ok: true } : { id: t.id, ok: false, reason: r.reason })
  }
  return out
}

export interface ApplyUpcoming { readonly created: number; readonly scheduled: number; readonly held: number }

/**
 * ‏**«طبّقه على المنشورات المجدولة القادمة»**: توأمٌ لكلّ منشور LinkedIn شخصيٍّ مجدولٍ بعد الآن بلا توأم، ويُجدوَل بموعده.
 * ‏وإعادتُه لا تكرّر: المفتاحُ مشتقّ، وما له توأمٌ يُتخطّى.
 */
export async function applyUpcoming(db: Db, org: string, now: Date): Promise<ApplyUpcoming | { reason: string }> {
  const page = await readAlsoPage(db, org)
  if (page === null) return { reason: 'شغّل «انشر على الصفحة أيضًا» واختر صفحةً أوّلًا' }
  const at = now.toISOString().slice(0, 19).replace('T', ' ')
  const { results } = await db
    .prepare(`SELECT id, scheduled_at FROM posts WHERE org_id = ? AND platform = 'linkedin' AND status = 'queued' AND dispatched_at IS NULL
                AND scheduled_at > ? AND instr(idempotency_key, ':dest:') = 0 ORDER BY scheduled_at, id LIMIT 500`)
    .bind(org, at)
    .all<{ id: string; scheduled_at: string }>()
  let created = 0
  let scheduled = 0
  let held = 0
  const { schedulePost } = await import('./schedule/job')
  for (const r of results) {
    const twin = await ensureTwin(db, org, r.id)
    if (twin === null) continue
    if (twin.created) created += 1
    const row = await db.prepare('SELECT status, idempotency_key FROM posts WHERE id = ? AND org_id = ?').bind(twin.id, org).first<{ status: string; idempotency_key: string }>()
    if (row === null || (row.status !== 'approved' && row.status !== 'edited')) continue
    const acct = pageOfKey(row.idempotency_key)!
    if ((await pageHold(db, org, acct)) !== null) { held += 1; continue }
    const s = await schedulePost(db, twin.id, acct, r.scheduled_at.replace(' ', 'T'), now, org)
    if (s.ok) scheduled += 1
    else held += 1
  }
  return { created, scheduled, held }
}
