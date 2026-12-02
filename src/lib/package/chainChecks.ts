/**
 * فحصُ السلسلة عبر الشهور (D-493) — **دالّةٌ خالصة تُضاف إلى بوّابة الفحص (D-383) على نسخة الحزمة قبل البناء**.
 *
 * قاعدتان، كلتاهما تحذيرٌ لا يمنع (`warn`، والإصلاحُ في المحرّر):
 * - `repeat_90`: نصُّ الصفّ، بعد التطبيع، نُشر أو جُدول على المنصّة نفسِها في التسعين يومًا قبل يومه. والفكرةُ تُعاد
 *   معلَنةً بكلمة «إعادة» في فكرتها فلا تُعدّ. والقصيرُ (دون 24 محرفًا بعد التطبيع) لا يُحكم عليه.
 * - `series_over`: حلقاتُ السلسلة (`#معرّفها` أو اسمُها) فيما سبق مع ما في النسخة تجاوزت عددَها في `chain.json`.
 *
 * والتاريخُ بلا ساعة: منشوراتُ المنظّمة خارج أشهر النسخة، فلا تحكم النسخةُ على نفسها حين تُبنى ثانيةً.
 */
import type { Db } from '../tokens'
import type { Finding } from '../plan/checks'
import { packageRowKey } from '../plan/checkStore'
import { entryPeriod, type SnapshotEntry } from './diff'
import { mentions } from './continuity'
import type { Chain } from './layout'

export interface PastPost { readonly platform: string; readonly day: string; readonly text: string }

export const REPEAT_DAYS = 90
const MIN_LEN = 24

/** يطبّع النصَّ للمقارنة: بلا تشكيلٍ ولا تطويلٍ ولا روابطَ ولا علاماتٍ، والهمزاتُ ألفًا، والمسافاتُ واحدة. */
export function normText(t: string): string {
  return t.toLowerCase()
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[ً-ٰٟـ]/g, '')
    .replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N}#]+/gu, ' ')
    .trim().replace(/\s+/g, ' ')
}

const dayNo = (d: string): number => Math.floor(Date.parse(d + 'T00:00:00Z') / 86_400_000)

export function chainChecks(i: { readonly rows: readonly SnapshotEntry[]; readonly past: readonly PastPost[]; readonly chain: Chain | null }): Finding[] {
  const out: Finding[] = []
  const past = i.past.map((p) => ({ ...p, n: normText(p.text), d: dayNo(p.day) }))
  for (const r of i.rows) {
    const text = r.text ?? ''
    const n = normText(text)
    if (n.length < MIN_LEN || /إعادة/.test(r.idea)) continue
    const d = dayNo(r.date)
    const hit = past.filter((p) => p.platform === r.platform && p.n === n && p.d < d && d - p.d <= REPEAT_DAYS).sort((a, b) => b.d - a.d)[0]
    if (hit === undefined) continue
    out.push({ rule: 'repeat_90', severity: 'warn', keys: [packageRowKey(r)], day: r.date, platform: r.platform, fix: 'edit',
      message: `النصُّ نفسُه نُشر على المنصّة نفسِها يوم ${hit.day}، قبل ${d - hit.d} يومًا. غيّره، أو اكتب «إعادة» في فكرته إن كانت مقصودة.` })
  }
  for (const s of i.chain?.series ?? []) {
    if (s.episodes === null) continue
    const before = new Set(i.past.filter((p) => mentions(p.text, s)).map((p) => p.day)).size
    const items = [...new Set(i.rows.filter((r) => mentions(r.idea, s) || mentions(r.text ?? '', s)).map((r) => entryPeriod(r) + '|' + r.item))]
    const total = before + items.length
    if (total <= s.episodes || items.length === 0) continue
    const keys = i.rows.filter((r) => mentions(r.idea, s) || mentions(r.text ?? '', s)).map(packageRowKey)
    out.push({ rule: 'series_over', severity: 'warn', keys, fix: 'edit',
      message: `«${s.name}» مخطّطةٌ ${s.episodes} حلقات، وهذه النسخة تبلغ بها ${total}. ارفع عددَها في عقد السلسلة أو اختمها.` })
  }
  return out
}

/** ما نُشر أو جُدول أو اعتُمد في التسعين يومًا قبل أوّل صفّ، خارج أشهر النسخة — بمنظّمته. */
export async function pastPosts(db: Db, org: string, rows: readonly SnapshotEntry[]): Promise<PastPost[]> {
  const days = rows.map((r) => r.date).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort()
  if (days.length === 0) return []
  const months = [...new Set(rows.map(entryPeriod).filter((p) => p !== ''))]
  const { results } = await db.prepare(
    `SELECT platform, substr(coalesce(package_due, scheduled_at), 1, 10) AS day, text FROM posts
      WHERE org_id = ? AND status IN ('published', 'queued', 'approved', 'edited')
        AND substr(coalesce(package_due, scheduled_at), 1, 10) >= date(?, '-${REPEAT_DAYS} days') AND substr(coalesce(package_due, scheduled_at), 1, 10) <= ?
        AND (package_period IS NULL OR package_period NOT IN (SELECT value FROM json_each(?)))
      LIMIT 2000`,
  ).bind(org, days[0]!, days[days.length - 1]!, JSON.stringify(months)).all<PastPost>()
  return results
}

/** عقدُ السلسلة المحفوظ في لقطة النسخة (D-490)، و`null` بلا عقد. */
export async function revisionChain(db: Db, org: string, revisionId: string): Promise<Chain | null> {
  const r = await db.prepare('SELECT snapshot_json FROM package_revisions WHERE id = ? AND org_id = ?').bind(revisionId, org).first<{ snapshot_json: string | null }>().catch(() => null)
  if (r === null || r.snapshot_json === null) return null
  try { return (JSON.parse(r.snapshot_json) as { chain?: Chain | null }).chain ?? null } catch { return null }
}
