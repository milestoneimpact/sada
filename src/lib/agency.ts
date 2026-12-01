/**
 * **نظرةُ الوكالة** (D-463) — صفٌّ لكلّ عميلٍ بأربعة أرقامٍ تقول أين يُنتظَر من: **ينتظر قرارك** (مسوّدات)، **ينتظر العميل**
 * (خطّةٌ أُرسل رابطُ موافقتها النافذ ولم يردّ عليه منذ أُرسل)، **مجدولٌ في سبعة أيّام**، **فشل** (منشورٌ حالُه الآن فشل).
 *
 * **استعلامٌ واحدٌ لمجموعة المنظّمات** (`orgs` مع استعلاماتٍ فرعيّةٍ مرتبطة) لا استعلامٌ لكلّ عميل، ومقصورٌ على من يراه
 * (`orgAllowed` بـ`whoNow`) — والمسارُ نفسُه للمالك وحده (`requiredRole`).
 */
import type { Db } from './tokens'
import { orgAllowed, whoNow } from './access'

export const WEEK_DAYS = 7 // ‏‏= FEED_WEEK_DAYS في feedView (D-483)

export interface AgencyRow {
  readonly id: string
  readonly name: string
  readonly demo: boolean
  readonly decide: number
  readonly client: number
  readonly week: number
  readonly failed: number
  /** موعدُ أقرب منشورٍ مجدولٍ قادم (D-482) بصيغة `datetime('now')`، و`null` إن لم يكن. */
  readonly next: string | null
}

/** صيغةُ `datetime('now')` — ومواعيدُ ISO تُطبَّع إليها بـ`replace(…, 'T', ' ')` في الاستعلام. */
const stamp = (d: Date): string => d.toISOString().slice(0, 19).replace('T', ' ')

export const AGENCY_SQL = `SELECT o.id, o.name, o.is_demo,
    (SELECT COUNT(*) FROM posts p WHERE p.org_id = o.id AND p.status = 'draft') AS decide,
    (SELECT COUNT(DISTINCT l.plan_id) FROM review_links l
      WHERE l.org_id = o.id AND l.revoked_at IS NULL AND l.expires_at > ?1 AND l.created_by <> 'client-link'
        AND NOT EXISTS (SELECT 1 FROM review_verdicts v WHERE v.org_id = o.id AND v.plan_id = l.plan_id AND replace(substr(v.at, 1, 19), 'T', ' ') >= replace(substr(l.created_at, 1, 19), 'T', ' '))) AS client,
    (SELECT COUNT(*) FROM posts p WHERE p.org_id = o.id AND p.status = 'queued'
        AND replace(substr(p.scheduled_at, 1, 19), 'T', ' ') >= ?2 AND replace(substr(p.scheduled_at, 1, 19), 'T', ' ') < ?3) AS week,
    (SELECT COUNT(*) FROM posts p WHERE p.org_id = o.id AND p.status = 'failed') AS failed,
    (SELECT MIN(replace(substr(p.scheduled_at, 1, 19), 'T', ' ')) FROM posts p WHERE p.org_id = o.id AND p.status = 'queued'
        AND replace(substr(p.scheduled_at, 1, 19), 'T', ' ') >= ?2) AS next
  FROM orgs o ORDER BY o.created_at, o.id`

export async function agencyOverview(db: Db, now: Date): Promise<AgencyRow[]> {
  const { results } = await db.prepare(AGENCY_SQL)
    .bind(now.toISOString(), stamp(now), stamp(new Date(now.getTime() + WEEK_DAYS * 86_400_000)))
    .all<{ id: string; name: string; is_demo: number; decide: number; client: number; week: number; failed: number; next: string | null }>()
  const who = whoNow()
  return results
    .filter((r) => who === undefined || orgAllowed(who, r.id))
    .map((r) => ({
      id: r.id, name: r.name, demo: r.is_demo === 1,
      decide: Number(r.decide), client: Number(r.client), week: Number(r.week), failed: Number(r.failed),
      next: r.next ?? null,
    }))
}

/** الأحوجُ أوّلًا: ما فشل، ثمّ ما ينتظرك، ثمّ ما ينتظر العميل — والتعادلُ بترتيب الإنشاء. */
export function byNeed(rows: readonly AgencyRow[]): AgencyRow[] {
  const need = (r: AgencyRow): number => r.failed * 4 + r.decide * 2 + r.client
  return rows.map((r, i) => [r, i] as const).sort((a, b) => need(b[0]) - need(a[0]) || a[1] - b[1]).map(([r]) => r)
}
