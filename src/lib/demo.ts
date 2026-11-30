/**
 * **العميلُ التجريبيّ** (D-462) — منظّمةٌ يفتحها المالكُ ليستكشف اللوحة بلا عميلٍ حقيقيّ: خطّةُ أسبوعٍ ومنشوراتٌ مزروعة ورأيُ
 * عميلٍ عليها. وتُزال بضغطةٍ واحدة.
 *
 * ## لا نشرَ منه في أيّ طبقة
 *
 * 1. **الواجهة**: شريطُ «تجريبي» أعلى كلّ لوحٍ يقول إنّ النشرَ والربطَ مغلقان، واسمُه في المبدّل معلَّم.
 * 2. **المسار**: حارسُ الجلسات (`routes/access.ts`) يردّ كلَّ فعلٍ يجدول أو ينشر أو يربط حسابًا (`demoBlocks`) قبل مساره.
 * 3. **المال**: `checkAllowance` يردّ كلَّ نداءٍ مدفوع له (`demo`)، فلا يصل سطرٌ إلى `cost_ledger` (D-008 · D-006).
 * 4. **مستهلكُ الطابور**: `publishPost` يردّ منشورَه قبل أيّ كتابةٍ أو نداء.
 * 5. **القاعدة** (`0074_demo_client.sql`): محفّزاتٌ ترفض `queued`/`published` ومحاولةَ النشر وسطرَ الدفتر والرمز.
 *
 * والمحتوى المزروع نصٌّ ثابتٌ هنا، لا نداءَ نموذجٍ ولا ملفّ.
 */
import { atomically, type Db } from './tokens'
import { orgDeleteStatements } from './privacy/orgData'
import { DEMO_NAME, DEMO_ORG_PREFIX, isDemoOrg } from './demoFlag'

export { DEMO_LABEL, DEMO_NAME, DEMO_SAY, demoBlocks, isDemoOrg } from './demoFlag'

/** العميلُ التجريبيّ القائم — واحدٌ لا أكثر. */
export async function demoOrgId(db: Db): Promise<string | null> {
  const row = await db.prepare('SELECT id FROM orgs WHERE is_demo = 1 ORDER BY created_at LIMIT 1').first<{ id: string }>().catch(() => null)
  return row?.id ?? null
}

const day = (base: Date, plus: number): string => new Date(base.getTime() + plus * 86_400_000).toISOString().slice(0, 10)

/**
 * ‏ينشئ العميلَ التجريبيّ بمحتواه إن لم يكن — ويعيد معرّفَه. كلُّه في معاملةٍ واحدة. والمنشوراتُ مسوّداتٌ ومعتمَدةٌ **بلا موعد**،
 * ‏والرأيُ في `review_verdicts` على رابطٍ ملغًى لا يفتح شيئًا (بصمتُه ليست بصمةَ رمز).
 */
export async function createDemo(db: Db, now: Date = new Date(), newId: () => string = () => crypto.randomUUID()): Promise<{ id: string; created: boolean }> {
  const existing = await demoOrgId(db)
  if (existing !== null) return { id: existing, created: false }
  const org = `${DEMO_ORG_PREFIX}${newId()}`
  const brand = `brand_${newId()}`
  const source = `src_${newId()}`
  const plan = `plan_${newId()}`
  const link = `rl_${newId()}`
  const start = day(now, 1)
  const items = [
    { id: 'demo1', platform: 'linkedin', kind: 'text', day: day(now, 1), time: '09:00', angle: 'قصّةُ أوّل محمصة', why: 'بدايةُ الأسبوع لقصّةٍ تُعرّف بالمكان',
      text: 'قبل عشر سنوات بدأنا بمحمصةٍ صغيرة في زاوية الحيّ. اليوم نحمّص كلَّ صباحٍ ما تشربونه بعد ساعة. شكرًا لأنّكم جزءٌ من القصّة.' },
    { id: 'demo2', platform: 'x', kind: 'text', day: day(now, 2), time: '12:30', angle: 'عرضُ الظهيرة', why: 'وقتُ الغداء أعلى تفاعلٍ للعروض القصيرة',
      text: 'قهوةُ اليوم: إثيوبيا يرغاتشيف بنكهة الياسمين. كوبُ الظهيرة بنصف السعر حتّى الثانية.' },
    { id: 'demo3', platform: 'linkedin', kind: 'text', day: day(now, 4), time: '10:00', angle: 'فريقُ العمل', why: 'وجوهُ المكان تبني الثقة',
      text: 'تعرّفوا على سارة، باريستا الواحة منذ خمس سنوات. سرُّها؟ «الماءُ قبل البنّ — كلُّ شيءٍ يبدأ من الماء».' },
    { id: 'demo4', platform: 'x', kind: 'text', day: day(now, 6), time: '18:00', angle: 'سؤالُ نهاية الأسبوع', why: 'سؤالٌ يفتح الردود',
      text: 'سؤالُ نهاية الأسبوع: قهوتُكم سوداءُ أم بالحليب؟' },
  ] as const
  const planJson = JSON.stringify({
    rationale: 'خطّةٌ تجريبيّة: قصّةٌ وعرضٌ ووجهٌ وسؤال، موزّعةٌ على المنصّتين.',
    items: items.map(({ text: _t, ...i }) => ({ ...i, sourceId: source })),
  })
  const statements = [
    db.prepare("INSERT INTO orgs (id, name, kind, is_demo) VALUES (?, ?, 'individual', 1)").bind(org, DEMO_NAME),
    db.prepare('INSERT INTO brands (id, org_id, name) VALUES (?, ?, ?)').bind(brand, org, DEMO_NAME),
    db.prepare(`INSERT INTO sources (id, drive_file_id, name, mime, content_hash, org_id, brand_id, kind)
                VALUES (?, ?, 'دليلُ المقهى (تجريبي)', 'text/plain', ?, ?, ?, 'drive')`).bind(source, `demo:${source}`, `demo:${source}`, org, brand),
    db.prepare(`INSERT INTO plans (id, week_start, plan_json, model, status, org_id, brand_id, span, choices_json)
                VALUES (?, ?, ?, 'demo', 'approved', ?, ?, 'week', ?)`)
      .bind(plan, start, planJson, org, brand, JSON.stringify({ channels: ['linkedin', 'x'], autoImage: false })),
    ...items.map((i, n) => db.prepare(`INSERT INTO posts (id, platform, type, text, status, idempotency_key, model, rationale, plan_id, source_id,
                                                         source_refs, org_id, brand_id, approved_by, approved_at)
                VALUES (?, ?, 'text', ?, ?, ?, 'demo', ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(`post_${newId()}`, i.platform, i.text, n === 0 ? 'approved' : 'draft', `demo:${newId()}`, i.why, plan, source,
        JSON.stringify([`item:${i.id}`]), org, brand, n === 0 ? 'demo' : null, n === 0 ? now.toISOString() : null)),
    db.prepare(`INSERT INTO review_links (id, org_id, plan_id, token_hash, created_by, expires_at, revoked_at)
                VALUES (?, ?, ?, ?, 'demo', ?, ?)`).bind(link, org, plan, `demo:${link}`, now.toISOString(), now.toISOString()),
    db.prepare(`INSERT INTO review_verdicts (link_id, org_id, plan_id, item_key, verdict, note) VALUES (?, ?, ?, ?, 'approve', '')`)
      .bind(link, org, plan, `demo1|linkedin|${items[0].day}|${items[0].time}`),
    db.prepare(`INSERT INTO review_verdicts (link_id, org_id, plan_id, item_key, verdict, note) VALUES (?, ?, ?, ?, 'changes', ?)`)
      .bind(link, org, plan, `demo2|x|${items[1].day}|${items[1].time}`, 'نفضّل ذكرَ السعر صريحًا بدل «نصف السعر».'),
  ]
  await atomically(db, statements)
  return { id: org, created: true }
}

/** ‏يزيل العميلَ التجريبيّ وكلَّ صفوفه — **ولا يمسّ منظّمةً ليست تجريبيّة**. يعيد معرّفَ ما أُزيل أو `null`. */
export async function removeDemo(db: Db, org: string): Promise<string | null> {
  if (!(await isDemoOrg(db, org))) return null
  await atomically(db, orgDeleteStatements(db, org))
  return org
}
