/**
 * المنظّماتُ والمنظّمةُ النشطة (D-225) — **حسابُ الدخول الحاليّ يدير كلَّ المنظّمات**.
 *
 * قرارُ المالك: الآن حسابٌ واحدٌ يدير الكلّ، ثمّ مديرٌ لكلّ منظّمة، ثمّ حساباتٌ
 * إشرافيّةٌ للقراءة (وثيقةُ الرؤية §الوصول). فالجلسةُ التي يفتحها الدخولُ اليوم
 * — بالرمز أو بمفتاح المرور — **جلسةُ المشغّل**: ترى كلَّ المنظّمات وتبدّل بينها.
 *
 * والمنظّمةُ النشطةُ في صفّ الجلسة في KV لا في كعكةٍ ولا عنوان: لا يكتبها إلّا
 * الخادم، ولا يُقبَل معرّفٌ لا يوجد في `orgs`.
 */
import { atomically, type Db } from './tokens'
import { orgAllowed, whoNow } from './access'
import { DEFAULT_PREFS, type DisplayPrefs, type Numerals } from './format'

/** منظّمةُ المالك الأوّل — القيمةُ الافتراضيّةُ لكلّ عمود `org_id` (0031). */
export const OWNER_ORG = 'org_owner'

export const ORG_KINDS = ['individual', 'team', 'agency', 'enterprise'] as const
export type OrgKind = (typeof ORG_KINDS)[number]

export const ORG_KIND_LABEL: Readonly<Record<OrgKind, string>> = {
  individual: 'فرد',
  team: 'فريق',
  agency: 'وكالة',
  enterprise: 'مؤسّسة',
}

export interface OrgRow {
  readonly id: string
  readonly name: string
  readonly kind: OrgKind
  readonly brands: number
  /** ‏العميلُ التجريبيّ (D-462): يُعلَّم «تجريبي» حيث يُذكر. */
  readonly demo?: boolean
  /** ‏هويّةُ الوكالة على صفحة العميل (D-478) — `null` ما لم تُملأ. */
  readonly brandName?: string | null
  readonly brandLogoUrl?: string | null
  readonly brandWhatsapp?: string | null
  /** ‏تفضيلاتُ العرض (D-484): عملةُ المالك ونظامُ أرقامه. */
  readonly prefs?: DisplayPrefs
}

/** المنظّمةُ النشطة في جلسة — وجلسةٌ بلا منظّمةٍ تعمل في منظّمة المالك. */
export function activeOrg(record: { readonly org?: string }): string {
  return record.org ?? OWNER_ORG
}

const asKind = (v: unknown): OrgKind => (ORG_KINDS as readonly unknown[]).includes(v) ? (v as OrgKind) : 'individual'

/** المنظّماتُ بترتيب إنشائها — **كلُّها للمالك، وشركاتُ المدعوّ وحدَها له** (D-272). */
export async function listOrgs(db: Db): Promise<OrgRow[]> {
  const { results } = await db
    .prepare(`SELECT o.id, o.name, o.kind, o.is_demo, o.brand_name, o.brand_logo_url, o.brand_whatsapp, o.currency, o.usd_to_sar, o.numerals,
                (SELECT COUNT(*) FROM brands b WHERE b.org_id = o.id) AS brands
              FROM orgs o ORDER BY o.created_at, o.id`)
    .all<{ id: string; name: string; kind: string; brands: number; is_demo: number; brand_name: string | null; brand_logo_url: string | null; brand_whatsapp: string | null } & PrefCols>()
  const who = whoNow()
  return results
    .filter((r) => who === undefined || orgAllowed(who, r.id))
    .map((r) => ({ id: r.id, name: r.name, kind: asKind(r.kind), brands: Number(r.brands), brandName: r.brand_name ?? null, brandLogoUrl: r.brand_logo_url ?? null, brandWhatsapp: r.brand_whatsapp ?? null, prefs: prefsOf(r), ...(r.is_demo === 1 ? { demo: true } : {}) }))
}

export async function orgExists(db: Db, id: string): Promise<boolean> {
  const row = await db.prepare('SELECT 1 AS hit FROM orgs WHERE id = ?').bind(id).first<{ hit: number }>()
  return row !== null
}

/** حدُّ الاسم: يكفي اسمَ جهة، ولا يملأ الشاشة ولا الصفّ. */
export const ORG_NAME_MAX = 80

export type CreateOrgResult =
  | { readonly ok: true; readonly id: string }
  | { readonly ok: false; readonly reason: 'name' | 'kind' }

/**
 * ينشئ منظّمةً **ومعها علامتُها الأولى باسمها** — فلا منظّمةَ بلا مكانٍ يُعمَل فيه.
 * والصفّان في دفعةٍ واحدة: لا منظّمةَ يتيمةٌ إن سقط الثاني.
 */
export async function createOrg(
  db: Db,
  input: { readonly name: string; readonly kind: string },
  newId: () => string = () => crypto.randomUUID(),
): Promise<CreateOrgResult> {
  const name = input.name.trim().replace(/\s+/g, ' ')
  if (name.length === 0 || name.length > ORG_NAME_MAX) return { ok: false, reason: 'name' }
  if (!(ORG_KINDS as readonly string[]).includes(input.kind)) return { ok: false, reason: 'kind' }
  const id = `org_${newId()}`
  const brand = `brand_${newId()}`
  await atomically(db, [
    db.prepare('INSERT INTO orgs (id, name, kind) VALUES (?, ?, ?)').bind(id, name, input.kind),
    db.prepare('INSERT INTO brands (id, org_id, name) VALUES (?, ?, ?)').bind(brand, id, name),
  ])
  return { ok: true, id }
}

/**
 * مسارُ ملفٍّ في R2 للمنظّمة (D-236): ملفّاتُ المالك بمساراتها القائمة فلا يُنقَل
 * شيء، ولغيره تحت `org/<المنظّمة>/`. فتُحصى ملفّاتُ منظّمةٍ وتُحذَف بسابقةٍ واحدة.
 */
export function objectKey(org: string, path: string): string {
  return org === OWNER_ORG ? path : `org/${org}/${path}`
}

/** منظّمةُ منشور، وما لا يُعرَف فللمالك — للعامل الذي لا جلسةَ له. */
export async function orgOfPost(db: Db, postId: string): Promise<string> {
  const row = await db.prepare('SELECT org_id FROM posts WHERE id = ?').bind(postId).first<{ org_id: string }>()
  return row?.org_id ?? OWNER_ORG
}

/** ‏أرقامُ واتساب وحدَها (D-478): ‏«+966 50-123» ← «96650123» — أو `null` إن قصرت عن رقمٍ يُتّصل به. */
export function whatsappDigits(raw: string | null | undefined): string | null {
  const d = (raw ?? '').replace(/\D/g, '')
  return d.length >= 8 && d.length <= 15 ? d : null
}

/** ‏شعارٌ بعنوان https وحده (D-478) — غيرُه يُسقط فلا يُحقن في الصفحة مخطّطٌ آخر. */
export function safeLogoUrl(raw: string | null | undefined): string | null {
  const v = (raw ?? '').trim()
  if (v === '' || v.length > 500) return null
  try { return new URL(v).protocol === 'https:' ? v : null } catch { return null }
}

/** ‏حفظُ هويّة الوكالة (D-478): الفارغُ يعيد العمودَ إلى `null` فتعود الصفحةُ إلى اسم المنظّمة. */
export async function setOrgBrand(db: Db, org: string, b: { readonly name: string; readonly logo: string; readonly whatsapp: string }): Promise<void> {
  const name = b.name.trim().slice(0, 80)
  await db.prepare('UPDATE orgs SET brand_name = ?, brand_logo_url = ?, brand_whatsapp = ? WHERE id = ?')
    .bind(name === '' ? null : name, safeLogoUrl(b.logo), whatsappDigits(b.whatsapp), org).run()
}

interface PrefCols { readonly currency?: string | null; readonly usd_to_sar?: number | null; readonly numerals?: string | null }

/** ‏صفٌّ إلى تفضيلات — وما فرغ أو شذّ فالافتراض (D-484). */
export function prefsOf(r: PrefCols | null | undefined): DisplayPrefs {
  const currency = r?.currency === 'USD' ? 'USD' : DEFAULT_PREFS.currency
  const rate = typeof r?.usd_to_sar === 'number' && r.usd_to_sar > 0 ? r.usd_to_sar : DEFAULT_PREFS.usdToSar
  const numerals: Numerals = r?.numerals === 'arab' ? 'arab' : 'latn'
  return { currency, usdToSar: rate, numerals }
}

/** ‏تفضيلاتُ عرض المساحة النشطة (D-484) — والقراءةُ تفشل فالافتراض، ولا تسقط الصفحة. */
export async function readDisplayPrefs(db: Db, org: string): Promise<DisplayPrefs> {
  try {
    return prefsOf(await db.prepare('SELECT currency, usd_to_sar, numerals FROM orgs WHERE id = ?').bind(org).first<PrefCols>())
  } catch {
    return prefsOf(null)
  }
}

/** ‏حفظُ تفضيلات العرض (D-484): ما لا يُعرَف يعود إلى الافتراض. */
export async function setDisplayPrefs(db: Db, org: string, p: { readonly currency: string; readonly numerals: string }): Promise<void> {
  const v = prefsOf({ currency: p.currency, numerals: p.numerals })
  await db.prepare('UPDATE orgs SET currency = ?, numerals = ? WHERE id = ?').bind(v.currency, v.numerals, org).run()
}
