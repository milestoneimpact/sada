/**
 * معاينةُ فرع مسوّدة الشهر قبل الدمج (D-496) — **ما سيصير عليه الشهرُ لو دُمج `draft/YYYY-MM` الآن، بلا كتابةٍ في صدى ولا
 * في المستودع**.
 *
 * يُقرأ رأسُ الفرع، ثمّ لقطتُه بـ`readCommit` نفسِه الذي تقرأ به المراجعةُ الفرعَ المربوط، فما يُرى هنا هو ما سيُبنى بعد الدمج.
 * وصفوفُ الشهر وحده تُعرض، وفرقُها عن آخر لقطةٍ طُبّقت، ومشكلاتُ الملفّات، والمحمولُ إلى الفحص. **لا صفَّ في
 * `package_revisions` ولا قرار**: الفرعُ ليس مصدرًا، والمصدرُ يبقى الفرعَ المربوط.
 *
 * واللقطةُ تُخبَّأ في KV ساعةً ببصمة الالتزام: الفتحةُ الثانية للالتزام نفسِه نداءٌ واحدٌ لرأس الفرع. والكلفة صفر.
 */
import type { Db } from '../tokens'
import { branchHead, GitHubError, type RepoRef } from './github'
import { diffSnapshots, entryPeriod, type Change, type Snapshot, type SnapshotEntry } from './diff'
import { lastAppliedSnapshot, readCommit } from './revision'
import { draftBranchName } from './draftBranch'
import type { Chain } from './layout'
import type { PackageSource } from './sync'
import { emptyDays, prevMonth, tailGap } from './continuity'

export interface KvLike {
  get(key: string): Promise<string | null>
  put(key: string, value: string, opts?: { expirationTtl?: number }): Promise<void>
}

export type DraftPreview =
  | { readonly kind: 'missing'; readonly branch: string }
  | { readonly kind: 'failed'; readonly branch: string; readonly reason: string }
  | {
      readonly kind: 'ok'
      readonly branch: string
      readonly commit: string
      readonly rows: readonly SnapshotEntry[]
      readonly changes: readonly Change[]
      readonly problems: readonly string[]
      readonly chain: Chain | null
    }

interface Cached { readonly entries: readonly SnapshotEntry[]; readonly problems: readonly string[]; readonly chain: Chain | null }

const TTL = 3600

export async function previewDraft(
  deps: { readonly db: Db; readonly token: string; readonly kv?: KvLike; readonly fetchImpl?: typeof fetch },
  source: PackageSource, period: string,
): Promise<DraftPreview> {
  const branch = draftBranchName(period)
  const repo: RepoRef = { owner: source.owner, repo: source.repo, branch, token: deps.token }
  let commit: string
  try {
    const head = await branchHead(repo, null, deps.fetchImpl)
    if (head.kind !== 'head') return { kind: 'failed', branch, reason: 'لم يُقرأ رأسُ الفرع' }
    commit = head.sha
  } catch (e) {
    if (e instanceof GitHubError && e.status === 404) return { kind: 'missing', branch }
    return { kind: 'failed', branch, reason: e instanceof GitHubError ? e.message : 'تعذّر الوصول إلى المستودع' }
  }
  const key = 'draft-preview:' + source.org + ':' + commit
  let got: Cached | null = null
  const hit = deps.kv === undefined ? null : await deps.kv.get(key).catch(() => null)
  if (hit !== null) { try { got = JSON.parse(hit) as Cached } catch { got = null } }
  if (got === null) {
    try {
      const read = await readCommit(deps.db, source, repo, commit, deps.fetchImpl)
      const stored = read.stored as { planProblems?: readonly string[]; chain?: Chain | null }
      got = { entries: read.next.entries, problems: stored.planProblems ?? [], chain: stored.chain ?? null }
      await deps.kv?.put(key, JSON.stringify(got), { expirationTtl: TTL }).catch(() => undefined)
    } catch (e) {
      return { kind: 'failed', branch, reason: e instanceof GitHubError ? e.message : 'تعذّرت قراءةُ الفرع' }
    }
  }
  const rows = got.entries.filter((e) => entryPeriod(e) === period)
  const prev = await lastAppliedSnapshot(deps.db, source.org).catch(() => null)
  const only = (s: Snapshot | null): Snapshot | null => (s === null ? null : { ...s, entries: s.entries.filter((e) => entryPeriod(e) === period) })
  const changes = diffSnapshots(only(prev), { entries: rows, copySha: null, planPath: null })
  // ‏الفجوةُ قبل الشهر وداخله (D-498): أيّامٌ بلا منشورٍ في آخر الشهر السابق، وفي هذا الشهر
  const before = prevMonth(period)
  const tail = tailGap(got.entries.filter((e) => entryPeriod(e) === before), before)
  const empty = emptyDays(rows, period)
  const gaps = [
    ...(tail === null ? [] : [`${before}: من ${tail.from} إلى ${tail.to} (${tail.days} يومًا) بلا منشور قبل أن يبدأ ${period}. غطّها في ملفّ ${before} نفسِه`]),
    ...(rows.length === 0 || empty.length === 0 ? [] : [`${period}: ${empty.length} يومًا بلا منشور: ${empty.map((d) => d.slice(8)).join('، ')}`]),
  ]
  return { kind: 'ok', branch, commit, rows, changes, problems: [...gaps, ...got.problems], chain: got.chain }
}
