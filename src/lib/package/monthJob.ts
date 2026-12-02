/**
 * **وظيفةُ «ابنِ الشهر»** (D-502) — في الطابور: ثلاثةُ نداءاتٍ للنموذج (الموادّ، ثمّ نصفا الشهر)، كلٌّ بصفّه في الدفتر قبل أن
 * يُقرأ (D-008)، ثمّ الفحصُ (D-500)، ثمّ التزامٌ واحدٌ في `draft/YYYY-MM` (D-501). **ولا يُكتب حرفٌ لم يسلم من الفحص.**
 *
 * والصفُّ يُحجز بمقارنةٍ وتبديل (`queued` ← `running`) قبل أوّل نداء: رسالةٌ مُعادة لا تدفع مرّتين (D-004). ومزوّدُ مهمّة «plan»
 * هو المزوّد، وAnthropic وحده: المخطَّطُ المفروض شرطٌ لا يُستغنى عنه هنا.
 */
import type { Db } from '../tokens'
import { recordCost } from '../cost'
import { blockerReason, checkAllowance, checkProvider } from '../limits'
import { costOf, getProvider, resolveKey } from '../providers'
import { routeFor } from '../ai/routes'
import { anthropicChat } from '../ai/anthropic'
import { portableSchema } from '../ai/portableSchema'
import { spentOf, type Spent } from '../ai/spent'
import { rulesSection, type PlanRules } from '../plan/guidelines'
import { lastAppliedSnapshot } from './revision'
import { briefMarkdown, continuityBrief, libraryAssets, monthDays, monthResults, prevMonth, snapshotMonths } from './continuity'
import { commitFiles, ensureDraftBranch, branchHead, type RepoRef } from './github'
import { draftBranchName } from './draftBranch'
import { buildFiles, checkBuild, cleanScene, MONTH_SCHEMA, monthPrompt, type MonthBuild, type MonthItem, type MonthRow } from './monthBuild'
import type { PackageSource } from './sync'
import type { Chain } from './layout'

export interface MonthBuildMessage { readonly monthBuild: { readonly id: string; readonly org: string } }

/** تقديرُ الكلفة قبل الضغط: ثلاثةُ نداءات، مدخلٌ نحو 9 آلاف رمز ومخرجٌ نحو 14 ألفًا لكلٍّ. */
export const ESTIMATE_TOKENS = { calls: 3, input: 9_000, output: 14_000 } as const

export async function estimateBuild(db: Db): Promise<{ usd: number; provider: string; model: string } | null> {
  const route = await routeFor(db, 'plan')
  const p = await getProvider(db, route.provider)
  if (p === null || p.kind !== 'anthropic') return null
  const one = costOf(p, { inputTokens: ESTIMATE_TOKENS.input, outputTokens: ESTIMATE_TOKENS.output })
  return { usd: Math.round(one.total * ESTIMATE_TOKENS.calls * 100) / 100, provider: p.label, model: route.model }
}

export async function queueBuild(db: Db, org: string, period: string, note: string, estimate: number): Promise<string> {
  const id = 'mb_' + crypto.randomUUID().replace(/-/g, '').slice(0, 20)
  await db.prepare("INSERT INTO month_builds (id, org_id, period, status, note, estimate) VALUES (?, ?, ?, 'queued', ?, ?)").bind(id, org, period, note.slice(0, 600), estimate).run()
  return id
}

export interface BuildRow { readonly id: string; readonly period: string; readonly status: 'queued' | 'running' | 'written' | 'failed'; readonly note: string; readonly estimate: number; readonly cost: number; readonly commitSha: string | null; readonly problems: readonly string[]; readonly reason: string | null; readonly createdAt: string; readonly updatedAt: string }

export async function latestBuild(db: Db, org: string, period: string): Promise<BuildRow | null> {
  const r = await db.prepare('SELECT id, period, status, note, estimate, cost, commit_sha, problems, reason, created_at, updated_at FROM month_builds WHERE org_id = ? AND period = ? ORDER BY created_at DESC, rowid DESC LIMIT 1')
    .bind(org, period).first<{ id: string; period: string; status: BuildRow['status']; note: string; estimate: number; cost: number; commit_sha: string | null; problems: string | null; reason: string | null; created_at: string; updated_at: string }>()
  if (r === null) return null
  let problems: string[] = []
  try { problems = r.problems === null ? [] : JSON.parse(r.problems) as string[] } catch { problems = [] }
  return { id: r.id, period: r.period, status: r.status, note: r.note, estimate: r.estimate, cost: r.cost, commitSha: r.commit_sha, problems, reason: r.reason, createdAt: r.created_at, updatedAt: r.updated_at }
}

const ITEMS_SCHEMA = { type: 'object', additionalProperties: false, required: ['theme', 'items'], properties: { theme: (MONTH_SCHEMA['properties'] as Record<string, unknown>)['theme'], items: (MONTH_SCHEMA['properties'] as Record<string, unknown>)['items'] } }
const ROWS_SCHEMA = { type: 'object', additionalProperties: false, required: ['rows'], properties: { rows: (MONTH_SCHEMA['properties'] as Record<string, unknown>)['rows'] } }

export interface BuildDeps {
  readonly db: Db
  readonly encKey: string
  readonly anthropicKey: string | undefined
  readonly token: string
  readonly fetchImpl?: typeof fetch
}

/** يبني الشهر ويكتبه — ولا يرمي: كلُّ عطلٍ حالٌ «تعذّر» بسببه في الصفّ. */
export async function runBuild(deps: BuildDeps, source: PackageSource, id: string): Promise<BuildRow['status']> {
  const { db } = deps
  const org = source.org
  const claim = await db.prepare("UPDATE month_builds SET status = 'running', updated_at = datetime('now') WHERE id = ? AND org_id = ? AND status = 'queued'").bind(id, org).run() as { meta?: { changes?: number }; changes?: number }
  if ((claim.meta?.changes ?? claim.changes ?? 0) !== 1) return 'running'
  const row = await db.prepare('SELECT period, note FROM month_builds WHERE id = ? AND org_id = ?').bind(id, org).first<{ period: string; note: string }>()
  const fail = async (reason: string, problems: readonly string[] = []): Promise<'failed'> => {
    await db.prepare("UPDATE month_builds SET status = 'failed', reason = ?, problems = ?, updated_at = datetime('now') WHERE id = ? AND org_id = ?")
      .bind(reason.slice(0, 400), problems.length === 0 ? null : JSON.stringify(problems.slice(0, 40)), id, org).run()
    return 'failed'
  }
  if (row === null) return 'failed'
  const period = row.period
  let spentTotal = 0
  try {
    const allowance = await checkAllowance(db, 'plan', org)
    if (allowance.blocker !== null) return await fail(blockerReason(allowance.blocker))
    const route = await routeFor(db, 'plan')
    const provider = await getProvider(db, route.provider)
    if (provider === null || provider.kind !== 'anthropic') return await fail('بناءُ الشهر يحتاج مزوّدَ Anthropic لمهمّة «الخطّة» في الإعدادات')
    const per = await checkProvider(db, provider.name)
    if (per !== null) return await fail(blockerReason(per))
    const key = await resolveKey(db, deps.encKey, provider.name, provider.builtin ? deps.anthropicKey : undefined)
    if (key.key === null) return await fail(`لا مفتاح لـ ${provider.label}`)

    // ‏السياق: ملخّصُ الشهر السابق وإرشاداتُ المالك وما نُشر قريبًا — من المحفوظ، بلا نداءٍ خارجيّ
    const snap = await lastAppliedSnapshot(db, org).catch(() => null)
    const base = prevMonth(period)
    let brief = 'لا شهرَ سابقٌ في الحزمة.'
    if (snap !== null && snapshotMonths(snap).includes(base)) {
      const [results, assets] = await Promise.all([monthResults(db, org, base), libraryAssets(db, org)])
      brief = briefMarkdown(continuityBrief({ from: base, entries: snap.entries, chain: (snap as { chain?: Chain | null }).chain ?? null, results, assets }))
    }
    const rules = (snap as { rules?: PlanRules | null } | null)?.rules ?? null
    const platforms = ['x', 'linkedin']
    const guidelines = platforms.map((p) => rulesSection(rules, p)).filter((s) => s !== '').join('\n')
    const { results: recentRows } = await db.prepare("SELECT text FROM posts WHERE org_id = ? AND status IN ('published', 'queued', 'approved', 'edited') AND text IS NOT NULL AND coalesce(package_due, scheduled_at, created_at) >= datetime('now', '-90 days') ORDER BY coalesce(package_due, scheduled_at, created_at) DESC LIMIT 80")
      .bind(org).all<{ text: string }>()
    const nos = (snap?.entries ?? []).map((e) => Number((e.item.split('/').pop() ?? '').replace(/\D/g, ''))).filter((n) => Number.isFinite(n) && n < 900)
    const firstItem = Math.max(0, ...nos) + 1
    const prompt = monthPrompt({ period, brief, guidelines, recent: recentRows.map((r) => r.text), firstItem, platforms, note: row.note })

    const call = async (user: string, schema: Record<string, unknown>, step: string): Promise<unknown> => {
      const charge = async (s: Spent): Promise<void> => {
        const priced = costOf(provider, s)
        const units = s.inputTokens + s.cachedInputTokens + s.outputTokens
        await recordCost(db, { provider: provider.name, operation: `month-build:${step}:${s.model}`, units, unitCost: units === 0 ? 0 : priced.total / units, refId: id, org })
        spentTotal += priced.total
      }
      try {
        const r = await anthropicChat({ apiKey: key.key!, model: route.model, system: prompt.system, user, schema: portableSchema(schema as never), effort: 'medium', ...(deps.fetchImpl === undefined ? {} : { fetchImpl: deps.fetchImpl }) })
        await charge(r)
        return JSON.parse(r.text) as unknown
      } catch (e) {
        const late = spentOf(e)
        if (late !== null) await charge(late)
        throw e
      }
    }

    const a = await call(prompt.user + '\n\n## المطلوب الآن\nاكتب عنوانَ الشهر (theme) وموادَّ الموشن فقط: من 8 إلى 12 مادّة بالترتيب الثابت للأطر، لكلٍّ مشاهدُها وسيناريو قصيرٌ بخطواته.', ITEMS_SCHEMA, 'items') as { theme: string; items: MonthItem[] }
    const days = monthDays(period)
    const half = Math.ceil(days.length / 2)
    const ranges = [[days[0]!, days[half - 1]!], [days[half]!, days[days.length - 1]!]] as const
    const list = a.items.map((i) => `${i.n} · ${i.title} · ${i.fw}`).join('\n')
    const rows: MonthRow[] = []
    for (const [from, to] of ranges) {
      const b = await call(prompt.user + `\n\n## موادُّ الشهر (رقم · عنوان · إطار)\n${list}\n\n## المطلوب الآن\nاكتب صفوفَ النشر من ${from} إلى ${to} وحدها: كلُّ يومٍ منشورٌ على X الساعة 20:00 على الأقلّ، وLinkedIn الساعة 09:00 أيّامَ الأحد إلى الأربعاء وأيّامَ الموادّ. وزّع الموادّ على أيّامها بالترتيب، ولكلّ مادّةٍ صفّان في يومها (X وLinkedIn) بحقل item رقمِها، وبقيّةُ الأيّام نصوصٌ (اقتباس، سؤال، أداة، ملخّص) بـitem null. ونوعُ كلّ صفٍّ في kind.`, ROWS_SCHEMA, from.slice(8) + '-' + to.slice(8)) as { rows: MonthRow[] }
      rows.push(...b.rows)
    }
    await db.prepare("UPDATE month_builds SET cost = ?, updated_at = datetime('now') WHERE id = ? AND org_id = ?").bind(spentTotal, id, org).run()
    const build: MonthBuild = { theme: a.theme, items: a.items.map((i) => ({ ...i, scenes: i.scenes.map((x) => cleanScene(x as unknown as Record<string, unknown>)) })), rows }
    const problems = checkBuild(build, period)
    if (problems.length > 0) return await fail('لم يسلم البناءُ من الفحص، ولم يُكتب شيء', problems)

    // ‏الكتابة: فرعُ المسوّدة من رأس الفرع المربوط، ثمّ التزامٌ واحد
    const repo: RepoRef = { owner: source.owner, repo: source.repo, branch: source.branch, token: deps.token }
    const head = await branchHead(repo, null, deps.fetchImpl)
    if (head.kind !== 'head') return await fail('تعذّرت قراءةُ رأس الفرع المربوط')
    const branch = draftBranchName(period)
    const made = await ensureDraftBranch(repo, branch, head.sha, deps.fetchImpl)
    if (made.kind !== 'ready') return await fail(made.reason)
    const out = await commitFiles(repo, branch, source.root, buildFiles(build, period), `صدى: بناءُ ${period} (${build.rows.length} منشورًا، ${build.items.length} مادّة)`, deps.fetchImpl)
    if (out.kind !== 'committed') return await fail(out.reason)
    await db.prepare("UPDATE month_builds SET status = 'written', commit_sha = ?, cost = ?, reason = NULL, problems = NULL, updated_at = datetime('now') WHERE id = ? AND org_id = ?").bind(out.sha, spentTotal, id, org).run()
    return 'written'
  } catch (e) {
    await db.prepare('UPDATE month_builds SET cost = ? WHERE id = ? AND org_id = ?').bind(spentTotal, id, org).run().catch(() => undefined)
    return await fail(e instanceof Error ? 'تعذّر البناء: ' + e.message.replace(/\s+/g, ' ').slice(0, 200) : 'تعذّر البناء')
  }
}
