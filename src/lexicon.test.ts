/**
 * المعجمُ في الثوابت لا في المرسوم وحدَه (D-166).
 *
 * `measure_text` يقرأ ما ظهر في العيّنة، **وما لا يُرسَم فيها لا يُقرأ**: لوحةُ ⌘K
 * مخفيّة، وحالُ الصفر في البطاقة لا تقع في العيّنة، وسببُ المحاولة يُكتب في
 * القاعدة ثمّ يظهر في الرحلة. فأفلتت ستّةُ مواضع من D-155. وهنا يُمرّ على كلّ
 * نصٍّ مقتبسٍ في الشيفرة (بلا تعليقاتها، فالتعليقاتُ تناقش المعجمَ بألفاظه).
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ownerRows, type OwnerFacts } from './lib/owner'
import { laterScreen, tasksScreen } from './routes/ui/tasksView'
import { journeyBody } from './routes/ui/journeyView'
import { reportBody } from './routes/ui/reportView'
import { importsScreen } from './routes/ui/planMonthView'
import { summarize } from './lib/report/weekly'
import { teamScreen } from './routes/ui/teamView'
import { PAGE_SAY } from './lib/linkedinPage'
import { SAY as CORRECT_SAY } from './lib/publish/correct'

const ROOT = join(__dirname)

/** الألفاظُ نفسُها التي يمنعها `measure_text` في المرسوم. */
const BANNED: ReadonlyArray<readonly [RegExp, string]> = [
  [/\(D-\d{3}\)/, 'رقم قرار'],
  [/رمز[ُِ]? ?الإدارة|الرمز الإداري/, '«رمز الإدارة»'],
  [/رمز[ُِ]? ?(الوصول|التجديد)|رمز[َِ] (وصول|تجديد)/, '«رمز الوصول/التجديد»'],
  [/رمز[ُِ]? ?المتصفّح|رمز Cloudflare/, '«رمز المتصفّح»'],
  [/مليون رمز/, '«مليون رمز»'],
  [/وجهة/, '«الوجهة»'],
  [/الرمز وحده|حال رموزها|الرموز مشفّرة|رمز يُسرَّب/, '«الرمز» لكلمة الإدارة أو للإذن'],
]

function sources(dir: string): string[] {
  const out: string[] = []
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) {
      if (name !== 'test') out.push(...sources(path))
    } else if (name.endsWith('.ts') && !name.endsWith('.test.ts')) {
      out.push(path)
    }
  }
  return out
}

/** النصوصُ المقتبسة بلا التعليقات — وما بين `${…}` في القوالب يبقى شيفرةً لا نصًّا. */
export function quoted(source: string): string[] {
  const code = source.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:'"`])\/\/.*$/gm, '$1')
  const out: string[] = []
  for (const m of code.matchAll(/'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g)) {
    out.push((m[1] ?? m[2] ?? m[3] ?? '').replace(/\$\{[^}]*\}/g, ' '))
  }
  return out
}

describe('المعجم في ثوابت الشيفرة', () => {
  it('لا لفظ ممنوعًا في نصّ يصل إلى المالك', () => {
    const hits: string[] = []
    for (const file of sources(ROOT)) {
      for (const text of quoted(readFileSync(file, 'utf8'))) {
        for (const [pattern, why] of BANNED) {
          if (pattern.test(text)) hits.push(`${file.slice(ROOT.length + 1)} · ${why} · ${text.slice(0, 60)}`)
        }
      }
    }
    expect(hits).toEqual([])
  })

  it('والحارس يمسك لفظًا مزروعًا، ولا يقرأ التعليق', () => {
    const planted = quoted("// الوجهة في تعليق\nconst a = 'لا وجهة حيّة'\n/* الرمز وحده */")
    const found = planted.filter((t) => BANNED.some(([p]) => p.test(t)))
    expect(found).toEqual(['لا وجهة حيّة'])
  })
})

/**
 * ‏**لغةُ المطوّر لا تصل إلى المالك** (D-472): ما يُرسَم لصاحب الحساب يُقرأ بعد الرسم، وما بين `<details>` مستثنًى — هناك
 * ‏«تفاصيل تقنيّة» مطويّةٌ عمدًا. والساعةُ ثابتة (D-467).
 */
const JARGON = /wrangler|staging|claude-|gemini-|قاعدة البيانات|\bM-\d\d\b/

/** ما يبقى ظاهرًا: بلا `<details>…</details>` (متداخلةً أيضًا)، وبلا وسومٍ وسماتها. */
export function visible(html: string): string {
  let out = html
  for (let prev = ''; prev !== out;) {
    prev = out
    out = out.replace(/<details\b[^>]*>(?:(?!<details\b)[\s\S])*?<\/details>/g, ' ')
  }
  return out.replace(/<[^>]*>/g, ' ')
}

const NOW = new Date('2026-11-20T09:00:00Z')

const FACTS: OwnerFacts = {
  secrets: new Set(), linked: new Set(['linkedin']), appsConfigured: new Set(['x']), appsVerified: new Set(), vars: new Set(),
  anyPublished: false, videoPriced: false, tilesChosen: 0, promoCapUsd: 0, linkedInVersionDue: false,
}

function ownerViews(): Record<string, string> {
  const rows = ownerRows(FACTS)
  const report = summarize([], new Date('2026-11-09T00:00:00Z'), new Date('2026-11-16T00:00:00Z'), 0)
  return {
    tasks: tasksScreen({ rows, phase: '0', env: 'staging', internals: false }),
    later: laterScreen({ rows, env: 'staging', internals: false }),
    journey: journeyBody({
      postId: 'p1', platform: 'linkedin', text: 'نصّ', status: 'published', spent: 0.02,
      stations: [
        { kind: 'analysis', title: 'قُرئ وحُلّل', at: '2026-11-19T08:00:00Z', detail: 'eligibility 0.86', cost: null, model: 'gemini-2.5-flash', state: 'done' },
        { kind: 'draft', title: 'كُتبت المسوّدة', at: '2026-11-19T09:00:00Z', detail: 'تعليل', cost: 0.02, model: 'claude-sonnet-4-5', state: 'done' },
      ] as never,
    }, NOW),
    report: reportBody({ ...report, notes: [...report.notes, 'لينكدإن لا يعطي أرقام الظهور للحسابات الشخصيّة.'] }, NOW),
    imports: importsScreen([], true),
    team: teamScreen({ members: [], orgs: [], flash: null }),
    // ‏ونصوصُ الخطأ التي تصل المالكَ في الرحلة وفي الإشعار (D-473)
    pageSay: Object.values(PAGE_SAY).filter((v) => typeof v === 'string').join(' '),
    correctSay: Object.values(CORRECT_SAY).filter((v) => typeof v === 'string').join(' '),
  }
}

describe('لغةُ المطوّر خارج شاشات المالك (D-472)', () => {
  it('لا wrangler ولا staging ولا معرّفَ نموذج ولا رمزَ مهمّة خارج «تفاصيل تقنيّة»', () => {
    const hits = Object.entries(ownerViews())
      .map(([name, html]) => [name, visible(html).match(JARGON)?.[0]] as const)
      .filter(([, m]) => m !== undefined)
    expect(hits).toEqual([])
  })

  it('والمالكُ يرى ما يفعله بزرٍّ واحد: «اربط X»، والمربوطُ مربوط (D-487)', () => {
    const html = tasksScreen({ rows: ownerRows(FACTS), phase: '0', env: 'staging', internals: false })
    expect(html).toContain('<a class="btn btn-primary" href="/oauth/x/start"><span>اربط X</span></a>')
    expect(html).not.toContain('اربط LinkedIn')
    expect(html).toContain('مربوط: LinkedIn.')
    expect(html).not.toContain('npx wrangler')
  })

  it('والمطوّرُ يرى المهامَّ الداخليّة كما كانت', () => {
    const html = tasksScreen({ rows: ownerRows(FACTS), phase: '0', env: 'staging', internals: true })
    expect(html).toMatch(/\bM-02\b/)
    expect(html).toContain('npx wrangler')
  })

  it('والنموذجُ والدرجةُ في الرحلة مطويّان لا محذوفان', () => {
    const html = ownerViews().journey ?? ''
    expect(html).toContain('<summary>تفاصيل تقنيّة</summary>')
    expect(html).toContain('claude-sonnet-4-5')
    expect(visible(html)).not.toContain('eligibility')
  })
  it('وحسابُ القدرة في «تفتح قدرة» وحدَها، لا في الصفحتين ولا في عدّهما (D-473)', () => {
    const rows = ownerRows(FACTS)
    const tasks = tasksScreen({ rows, phase: '0', env: 'staging', internals: false })
    const later = laterScreen({ rows, env: 'staging', internals: false })
    expect(later).toContain('اربط YouTube')
    expect(tasks).not.toContain('اربط YouTube')
    expect(tasks).toContain('href="/panel/tasks/later"')
  })
})

describe('«مهامّك» و«منشورات جديدة» بلا لغة التشغيل (D-487)', () => {
  const OPS_WORDS = /M-\d+|wrangler|staging|بوّابة|حارس|GitHub|نداء/
  it('شاشةُ المالك في «مهامّك» و«تفتح قدرة» بلا رمزٍ ولا بوّابةٍ ولا حارسٍ ولا بيئة — في المخرَج كلِّه لا الظاهرِ وحدَه', () => {
    const rows = ownerRows(FACTS)
    for (const html of [tasksScreen({ rows, phase: '0', env: 'staging', internals: false, ops: true }), laterScreen({ rows, env: 'staging', internals: false })]) {
      expect(html.match(OPS_WORDS)?.[0]).toBeUndefined()
    }
    // ‏والدليلُ الكاملُ لم يُحذف: هو ما يرسمه `/panel/ops`
    expect(tasksScreen({ rows, phase: '0', env: 'staging', internals: true })).toMatch(OPS_WORDS)
  })
  it('و«منشورات جديدة» بلا GitHub ولا «نداء»، بحزمةٍ وبلا حزمة، وبكلفةٍ وبلاها', async () => {
    const { newScreen } = await import('./routes/ui/newView')
    for (const v of [{ hasPackage: true }, { hasPackage: false, perPost: '0.15 ر.س' }]) {
      expect(newScreen(v).match(OPS_WORDS)?.[0]).toBeUndefined()
    }
    expect(newScreen({ hasPackage: false, perPost: '0.15 ر.س' })).toContain('حوالي 0.15 ر.س للمنشور')
  })
})

describe('لا «$» فيما يراه المالك (D-484)', () => {
  it('التقريرُ وشارتا الكلفة في «منشورات جديدة» وجدول النشر بلا «$»', async () => {
    const { reportScreen } = await import('./routes/ui/reportView')
    const { newScreen } = await import('./routes/ui/newView')
    const { feedScreen } = await import('./routes/ui/feedView')
    const now = new Date('2026-09-06T09:00:00Z')
    const post = { id: 'a', platform: 'x', text: 'افتتحنا فرعنا الجديد', publishedAt: '2026-09-02 10:00:00', window: '24h', impressions: 900, interactions: 30 } as const
    const body = summarize([post, { ...post, id: 'b', interactions: 10 }], new Date('2026-08-31T00:00:00Z'), new Date('2026-09-07T00:00:00Z'), 0.42)
    const stored = { id: '2026-08-31', from: body.from, to: body.to, createdAt: '2026-09-06 04:00:00', body }
    const base = {
      reports: [stored], current: stored, promoCapUsd: 20, now, month: { total: 1.2, utc: false }, clientMonthUsd: 0.5,
      success: { clean: { n: 1, of: 2 }, onTime: { n: 1, of: 1 }, cost: { posts: 2, direct: 0.1, all: 0.4 }, utc: false },
      suggestions: [{ postId: 'a', platform: 'x', text: 'نصّ', budgetUsd: 10, currency: 'USD', reason: 'لأنّه', createdAt: '2026-09-06 04:00:00' }],
    } as const
    for (const period of ['week', 'month'] as const) expect(reportScreen({ ...base, period })).not.toContain('$')
    expect(newScreen({ hasPackage: true })).not.toContain('$')
    const feed = feedScreen({ model: { upcoming: [], past: [], counts: { published: 0, queued: 0, awaiting: 0, writing: 0 }, plan: null, awaitingIds: [],
      window: { from: '2026-09-01', to: '2026-09-30', older: null } } as never, zone: null, now, role: 'owner' })
    expect(feed).not.toContain('$')
  })
})
