/**
 * **التجربةُ الكاملة لسلسلة الشهور** (D-497) — ديسمبر يُبنى ويُنشر ويُقاس، ثمّ يناير يُبنى منه، على مستودعٍ في الذاكرة.
 *
 * تمشي الدورةَ كما يمشيها المالك في `docs/MONTH-CHAIN-GUIDE.md`، بالدوالّ التي تمشيها المساراتُ نفسُها:
 *  ١ ديسمبر في `months/2026-12/` مع `chain.json` ← مراجعةٌ تُطبَّق (`revisePackage`) ← خطّةُ الشهر بنودُها
 *  ٢ ديسمبر يُنشر ويُقاس (حالُ المنشورات ونتائجُها)
 *  ٣ ملخّصُ الاستمرار (`continuityBrief`) ← يُكتب في `draft/2027-01` (`writeBrief`)، والفرعُ المربوط لا يُمسّ
 *  ٤ الوكيلُ يكتب يناير في فرع المسوّدة ← المعاينةُ قبل الدمج (`previewDraft`) وفحصُ السلسلة (`chainChecks`)
 *  ٥ المالكُ يدمج ← مراجعةٌ جديدة ← خطّةُ يناير بنودُها، وديسمبر كما هو
 *
 * لا GitHub حقيقيّ ولا نموذج ولا منصّة: لا كلفة، ولا شيءَ يُنشر.
 */
import { describe, expect, it } from 'vitest'
import { fakeDb } from '../../test/fakes'
import { readSource, saveSource } from './sync'
import { lastAppliedSnapshot, revisePackage } from './revision'
import { briefMarkdown, continuityBrief, libraryAssets, monthResults, snapshotMonths } from './continuity'
import { writeBrief } from './draftBranch'
import { previewDraft } from './draftPreview'
import { chainChecks, pastPosts } from './chainChecks'
import type { Chain } from './layout'

const ROOT = 'social-media'

/** مستودعٌ في الذاكرة: فروعٌ تشير إلى التزامات، والتزامٌ خريطةُ ملفّات. يكفي ما تناديه صدى، ويعدّ كلَّ كتابة. */
function memoryRepo(files: Record<string, string>, linked: string) {
  let n = 0
  const sha = (): string => (++n).toString(16).padStart(40, '0')
  const blob = (s: string): string => 'b' + [...s].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7).toString(16).padStart(39, '0')
  const commits = new Map<string, Map<string, string>>()
  const branches = new Map<string, string>()
  const first = sha()
  commits.set(first, new Map(Object.entries(files).map(([p, c]) => [ROOT + '/' + p, c])))
  branches.set(linked, first)
  const writes: string[] = []
  const commit = (branch: string, path: string, content: string): string => {
    const next = new Map(commits.get(branches.get(branch)!)!)
    next.set(path, content)
    const s = sha()
    commits.set(s, next)
    branches.set(branch, s)
    return s
  }
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = decodeURIComponent(String(input))
    const method = init?.method ?? 'GET'
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) as Record<string, string> : {}
    let m: RegExpExecArray | null
    if ((m = /\/branches\/(.+)$/.exec(url)) !== null) {
      const s = branches.get(m[1]!)
      return s === undefined ? new Response('{}', { status: 404 }) : Response.json({ commit: { sha: s, commit: { tree: { sha: s } } } })
    }
    if ((m = /\/git\/ref\/heads\/(.+)$/.exec(url)) !== null) return new Response('{}', { status: branches.has(m[1]!) ? 200 : 404 })
    if (method === 'POST' && url.endsWith('/git/refs')) {
      writes.push('branch ' + body['ref'])
      branches.set(body['ref']!.replace('refs/heads/', ''), body['sha']!)
      return new Response('{}', { status: 201 })
    }
    if ((m = /\/git\/trees\/([0-9a-f]{40})/.exec(url)) !== null) {
      const tree = [...(commits.get(m[1]!) ?? new Map<string, string>())].map(([path, c]) => ({ path, type: 'blob', size: c.length, sha: blob(c) }))
      return Response.json({ truncated: false, tree })
    }
    if ((m = /\/commits\/([0-9a-f]{40})$/.exec(url)) !== null) return Response.json({ parents: [], commit: { message: 'التزام ' + m[1]!.slice(-3) } })
    if ((m = /\/contents\/([^?]+)(?:\?ref=(.+))?$/.exec(url)) !== null) {
      const path = m[1]!
      if (method === 'PUT') {
        writes.push('put ' + body['branch'] + ' ' + path)
        const content = new TextDecoder().decode(Uint8Array.from(atob(body['content']!), (ch) => ch.charCodeAt(0)))
        commit(body['branch']!, path, content)
        return Response.json({ content: { sha: blob(content) } })
      }
      const ref = m[2] ?? ''
      const at = commits.get(ref) ?? commits.get(branches.get(ref) ?? '')
      const c = at?.get(path)
      return c === undefined ? new Response('', { status: 404 }) : new Response(c)
    }
    return new Response('', { status: 404 })
  }) as typeof fetch
  return { fetchImpl, branches, commits, writes, commit }
}

const table = (rows: readonly (readonly string[])[]): string => ['| اليوم | الساعة | المنصة | النص | الملف | ملاحظة |', '|---|---|---|---|---|---|',
  ...rows.map((r) => '| ' + r.join(' | ') + ' |')].join('\n')

const CHAIN = JSON.stringify({ format: 'sada-chain/1', series: [{ id: 'impact', name: 'سلسلة الأثر', episodes: 4 }], pillars: [{ id: 'teach', name: 'تعليم', share: 0.5 }] })
const REPEATED = 'الأثرُ لا يُقاس بعدد ما نشرناه، بل بما تغيّر عند من قرأه بعد أسبوع.'
const DECEMBER = table([
  ['2026-12-06', '20:00', 'x', '#impact الحلقة الأولى: من أين يبدأ الأثر؟ من سؤالٍ واحدٍ صادق.', '', ''],
  ['2026-12-07', '09:00', 'linkedin', '#impact الحلقة الأولى على LinkedIn: من أين يبدأ الأثر في فريقٍ صغير؟', '', ''],
  ['2026-12-13', '20:00', 'x', REPEATED, '', ''],
  ['2026-12-20', '20:00', 'x', '#impact الحلقة الثانية: الأثرُ يحتاج صبرًا أطولَ من حملة.', '', ''],
  ['2026-12-27', '20:00', 'x', 'ختامُ ديسمبر: ما الذي ستقيسه في يناير؟ اكتبه لنا.', '', ''],
])

describe('D-497 · التجربةُ الكاملة: ديسمبر ثمّ يناير', () => {
  it('من البناء إلى النشر إلى الملخّص إلى فرع المسوّدة إلى المعاينة إلى الدمج، بلا كتابةٍ في الفرع المربوط', async () => {
    const db = fakeDb()
    const org = 'org_owner'
    db.raw.exec(`INSERT INTO accounts (id, platform, kind, external_id, display_name, status) VALUES ('acc-x', 'x', 'member', 'e1', 'صدى', 'active')`)
    const repo = memoryRepo({ 'chain.json': CHAIN, 'months/2026-12/plans/2026-12.md': DECEMBER }, 'social-media-video')
    await saveSource(db, org, { owner: 'o', repo: 'r', branch: 'social-media-video', root: ROOT })
    const source = (await readSource(db, org))!
    const deps = { db, token: 't', fetchImpl: repo.fetchImpl }

    // ── ١ ديسمبر يُقرأ ويُطبَّق: البنودُ مقيَّدةٌ بشهرها، والعقدُ في اللقطة
    const dec = await revisePackage(deps, source, repo.branches.get('social-media-video')!)
    expect(dec.kind).toBe('applied')
    const snapDec = await lastAppliedSnapshot(db, org)
    expect(snapDec!.entries.map((e) => e.item)).toEqual(['2026-12/d06', '2026-12/d07', '2026-12/d13', '2026-12/d20', '2026-12/d27'])
    expect((snapDec as unknown as { chain: Chain }).chain.series[0]!.name).toBe('سلسلة الأثر')
    const posts = db.raw.prepare("SELECT id, package_item_no AS item, platform FROM posts WHERE org_id = ? AND package_period = '2026-12' ORDER BY package_item_no, platform").all(org) as { id: string; item: string; platform: string }[]
    expect(posts).toHaveLength(5)

    // ── ٢ ديسمبر يُنشر ويُقاس (ما تفعله المنصّةُ والجامعُ في الحياة)
    const reach: Record<string, [number, number]> = { '2026-12/d06': [2000, 160], '2026-12/d07': [900, 45], '2026-12/d13': [1500, 30], '2026-12/d20': [1800, 120], '2026-12/d27': [700, 14] }
    for (const p of posts) {
      db.raw.prepare("UPDATE posts SET status = 'published', approved_at = '2026-12-01 00:00', account_id = 'acc-x', scheduled_at = coalesce(scheduled_at, '2026-12-01T00:00:00Z') WHERE id = ?").run(p.id)
      const [imp, eng] = reach[p.item]!
      db.raw.prepare("INSERT INTO metrics (post_id, window, impressions, reactions, comments, shares, org_id) VALUES (?, '7d', ?, ?, 0, 0, ?)").run(p.id, imp, eng, org)
    }

    // ── ٣ ملخّصُ الاستمرار، ثمّ فرعُ المسوّدة
    expect(snapshotMonths(snapDec)).toEqual(['2026-12'])
    const brief = continuityBrief({ from: '2026-12', entries: snapDec!.entries, chain: (snapDec as unknown as { chain: Chain }).chain,
      results: await monthResults(db, org, '2026-12'), assets: await libraryAssets(db, org) })
    expect(brief.next).toBe('2027-01')
    expect(brief.series[0]).toMatchObject({ name: 'سلسلة الأثر', planned: 4, inMonth: 3, published: 3 })
    expect(brief.top[0]).toMatchObject({ item: 'd06', platform: 'x' })
    expect(brief.openThread).toContain('ما الذي ستقيسه في يناير')
    // ‏والفجوةُ بعد آخر منشور (D-498): ديسمبر ينتهي 27، فأربعةُ أيّامٍ بلا خطّة
    expect(brief.gap).toEqual({ from: '2026-12-28', to: '2026-12-31', days: 4 })
    expect(briefMarkdown(brief)).toContain('## أيّامٌ بلا خطّة')
    const written = await writeBrief(deps, source, brief)
    expect(written).toMatchObject({ branch: 'draft/2027-01', status: 'written' })
    expect(repo.writes).toEqual(['branch refs/heads/draft/2027-01', 'put draft/2027-01 ' + ROOT + '/months/2027-01/00-brief.md'])
    const linkedHead = repo.branches.get('social-media-video')!
    expect(repo.commits.get(linkedHead)!.has(ROOT + '/months/2027-01/00-brief.md')).toBe(false)
    expect(repo.commits.get(repo.branches.get('draft/2027-01')!)!.get(ROOT + '/months/2027-01/00-brief.md')).toBe(briefMarkdown(brief))

    // ── ٤ الوكيلُ يكتب يناير في الفرع، ثمّ المعاينةُ قبل الدمج
    repo.commit('draft/2027-01', ROOT + '/months/2027-01/plans/2027-01.md', table([
      ['2027-01-03', '20:00', 'x', '#impact الحلقة الثالثة: قِس الأثرَ بسؤالٍ تطرحه بعد أسبوع، لا بعدد الإعجابات.', '', 'يكمل خيطَ ختام ديسمبر'],
      ['2027-01-04', '09:00', 'linkedin', '#impact الحلقة الثالثة على LinkedIn: كيف يقيس فريقٌ صغير أثرَه بلا أدواتٍ مكلفة؟', '', ''],
      ['2027-01-10', '20:00', 'x', REPEATED, '', ''],
      ['2027-01-17', '20:00', 'x', '#impact الحلقة الرابعة: حين يصير الأثرُ عادةً لا حملة.', '', ''],
      ['2027-01-24', '20:00', 'x', '#impact الحلقة الخامسة: ما بعد الأثر.', '', ''],
    ]))
    const pv = await previewDraft(deps, source, '2027-01')
    expect(pv.kind).toBe('ok')
    if (pv.kind !== 'ok') return
    // ‏والمعاينةُ تقول الفجوتين قبل الدمج (D-498): آخرَ ديسمبر، وأيّامَ يناير الخالية
    expect(pv.problems[0]).toContain('2026-12: من 2026-12-28 إلى 2026-12-31')
    expect(pv.problems.some((p) => p.startsWith('2027-01: ') && p.includes('يومًا بلا منشور'))).toBe(true)
    expect(pv.rows).toHaveLength(5)
    expect(pv.changes.every((c) => c.kind === 'added')).toBe(true)
    const findings = chainChecks({ rows: pv.rows, past: await pastPosts(db, org, pv.rows), chain: pv.chain })
    // ‏النصُّ المكرَّر من 13 ديسمبر يُحذَّر منه، والسلسلةُ تبلغ ستَّ حلقاتٍ وعقدُها أربع
    expect(findings.map((f) => f.rule).sort()).toEqual(['repeat_90', 'series_over'])
    expect(findings.find((f) => f.rule === 'series_over')!.message).toContain('مخطّطةٌ 4 حلقات، وهذه النسخة تبلغ بها 7')
    expect(await db.prepare('SELECT count(*) AS n FROM package_revisions WHERE org_id = ?').bind(org).first<{ n: number }>()).toEqual({ n: 1 })

    // ── ٥ المالكُ يصلح العقدَ ويدمج: الفرعُ المربوط يصير رأسَ المسوّدة، ومراجعةٌ جديدة تبني يناير
    repo.commit('draft/2027-01', ROOT + '/chain.json', JSON.stringify({ format: 'sada-chain/1', series: [{ id: 'impact', name: 'سلسلة الأثر', episodes: 8 }] }))
    repo.branches.set('social-media-video', repo.branches.get('draft/2027-01')!)
    const jan = await revisePackage(deps, (await readSource(db, org))!, repo.branches.get('social-media-video')!)
    expect(jan.kind).toBe('applied')
    const months = db.raw.prepare("SELECT period, (SELECT count(*) FROM plan_items i WHERE i.plan_id = plans.id AND i.org_id = plans.org_id) AS items FROM plans WHERE org_id = ? AND period IS NOT NULL ORDER BY period").all(org)
    expect(months).toEqual([{ period: '2026-12', items: 5 }, { period: '2027-01', items: 5 }])
    // ‏ديسمبر المنشورُ لم يتغيّر، ويناير مسوّداتٌ تنتظر اعتمادَ المالك
    expect(db.raw.prepare("SELECT status, count(*) AS n FROM posts WHERE org_id = ? GROUP BY package_period, status ORDER BY package_period").all(org))
      .toEqual([{ status: 'published', n: 5 }, { status: 'draft', n: 5 }])
    const after = await lastAppliedSnapshot(db, org)
    expect(snapshotMonths(after)).toEqual(['2027-01', '2026-12'])
  })
})
