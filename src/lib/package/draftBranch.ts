/**
 * ملخّصُ الاستمرار في فرع المسوّدة (D-494) — **صدى تفتح `draft/YYYY-MM` من رأس الفرع المربوط وتكتب فيه
 * `months/YYYY-MM/00-brief.md`، ولا تكتب في الفرع المربوط أبدًا**. والدمجُ قرارُ المالك في مستودعه.
 *
 * لا يرمي: كلُّ نتيجةٍ صفٌّ في `draft_branches` بحالها وسببها بلا رمز. والكتابةُ الثانية للشهر نفسِه ترسل بصمةَ الملخّص
 * السابقة، فإن عدّله الوكيلُ بعدنا قُرئ الحاليُّ وكُتب فوقه بعلمٍ (`putFile`)، والفرعُ القائم لا يُعاد فتحه.
 * والكلفة صفر: نداءاتُ GitHub مجّانيّة.
 */
import type { Db } from '../tokens'
import { branchHead, ensureDraftBranch, putFile, type RepoRef } from './github'
import { briefMarkdown, type ContinuityBrief } from './continuity'
import type { PackageSource } from './sync'

export type DraftStatus = 'written' | 'needs_write' | 'failed'

export interface DraftRow {
  readonly period: string
  readonly branch: string
  readonly status: DraftStatus
  readonly reason: string | null
  readonly updatedAt: string
  /** رأسُ الفرع المربوط الذي فُتح منه الفرع، مختصرًا في البطاقة. */
  readonly baseCommit: string | null
}

export const draftBranchName = (period: string): string => 'draft/' + period
export const briefPath = (root: string, period: string): string => (root === '' ? '' : root + '/') + 'months/' + period + '/00-brief.md'

async function remember(db: Db, org: string, period: string, v: { branch: string; base: string | null; sha: string | null; status: DraftStatus; reason: string | null }): Promise<DraftRow> {
  await db.prepare(
    `INSERT INTO draft_branches (org_id, period, branch, base_commit, brief_sha, status, reason, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT (org_id, period) DO UPDATE SET branch = excluded.branch, base_commit = coalesce(excluded.base_commit, draft_branches.base_commit),
       brief_sha = coalesce(excluded.brief_sha, draft_branches.brief_sha), status = excluded.status, reason = excluded.reason, updated_at = excluded.updated_at`,
  ).bind(org, period, v.branch, v.base, v.sha, v.status, v.reason).run()
  return (await readDraft(db, org, period))!
}

export async function readDraft(db: Db, org: string, period: string): Promise<DraftRow | null> {
  const r = await db.prepare('SELECT period, branch, status, reason, updated_at, base_commit FROM draft_branches WHERE org_id = ? AND period = ?')
    .bind(org, period).first<{ period: string; branch: string; status: DraftStatus; reason: string | null; updated_at: string; base_commit: string | null }>().catch(() => null)
  return r === null ? null : { period: r.period, branch: r.branch, status: r.status, reason: r.reason, updatedAt: r.updated_at, baseCommit: r.base_commit }
}

/** يفتح فرعَ الشهر القادم ويكتب فيه الملخّص. */
export async function writeBrief(
  deps: { readonly db: Db; readonly token: string; readonly fetchImpl?: typeof fetch },
  source: PackageSource, brief: ContinuityBrief,
): Promise<DraftRow> {
  const { db } = deps
  const period = brief.next
  const branch = draftBranchName(period)
  const linked: RepoRef = { owner: source.owner, repo: source.repo, branch: source.branch, token: deps.token }
  let base: string
  try {
    const head = await branchHead(linked, null, deps.fetchImpl)
    if (head.kind !== 'head') throw new Error('unchanged')
    base = head.sha
  } catch {
    return remember(db, source.org, period, { branch, base: null, sha: null, status: 'failed', reason: 'تعذّرت قراءةُ رأس الفرع المربوط' })
  }
  const opened = await ensureDraftBranch(linked, branch, base, deps.fetchImpl)
  if (opened.kind !== 'ready') return remember(db, source.org, period, { branch, base, sha: null, status: opened.kind, reason: opened.reason })
  const had = await db.prepare('SELECT brief_sha FROM draft_branches WHERE org_id = ? AND period = ?').bind(source.org, period).first<{ brief_sha: string | null }>().catch(() => null)
  const put = await putFile({ ...linked, branch }, briefPath(source.root, period), briefMarkdown(brief),
    `ملخّص الاستمرار: من ${brief.from} إلى ${period}`, had?.brief_sha ?? null, deps.fetchImpl)
  if (put.kind === 'written') return remember(db, source.org, period, { branch, base, sha: put.sha, status: 'written', reason: null })
  return remember(db, source.org, period, { branch, base, sha: null, status: put.kind, reason: put.reason })
}
