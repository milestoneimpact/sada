/**
 * ‏علامةُ العميل التجريبيّ (D-462) وما يُردّ فيه — بلا اعتماديّاتٍ فيقرؤها حارسُ الإنفاق والناشرُ والمسارُ بلا دوائر. والبناءُ في `demo.ts`.
 */
import type { Db } from './tokens'

/** العلامةُ التي تُرى أينما ظهر — كلمةٌ واحدة. */
export const DEMO_LABEL = 'تجريبي'
export const DEMO_NAME = 'مقهى الواحة (تجريبي)'
/** ما يُقال حين يُردّ فعلٌ فيه. */
export const DEMO_SAY = 'هذا عميلٌ تجريبيّ: لا يُنشر منه ولا يُجدوَل ولا يُربط به حساب، ولا يُنفَق عليه. أنشئ عميلًا حقيقيًّا لذلك.'

/**
 * ‏سابقةُ معرّفه — **تُغني الصفحاتِ عن سؤال القاعدة**: شريطُ «تجريبي» يُسأل عنه في كلّ صفحة، ومعرّفٌ لا يبدأ بها ليس تجريبيًّا
 * ‏بلا استعلام (حِملُ اللوح D-280). و`createOrg` يكتب `org_<uuid>`، فلا يبدأ معرّفٌ حقيقيٌّ بها. والعلامةُ نفسُها `is_demo`.
 */
export const DEMO_ORG_PREFIX = 'org_demo_'

/** ‏أقد يكون تجريبيًّا؟ — بلا قاعدة، ويُؤكَّد بـ`isDemoOrg`. */
export const mayBeDemo = (org: string): boolean => org.startsWith(DEMO_ORG_PREFIX)

export async function isDemoOrg(db: Db, org: string): Promise<boolean> {
  const row = await db.prepare('SELECT is_demo FROM orgs WHERE id = ?').bind(org).first<{ is_demo: number }>().catch(() => null)
  return row?.is_demo === 1
}

/** ‏أمنشورٌ في العميل التجريبيّ؟ — للناشر الذي لا جلسةَ له. وعطلُ القراءة يُعَدّ «نعم»: الشكُّ لا يُنشر. */
export async function isDemoPost(db: Db, postId: string): Promise<boolean> {
  const row = await db.prepare('SELECT o.is_demo FROM posts p JOIN orgs o ON o.id = p.org_id WHERE p.id = ?')
    .bind(postId).first<{ is_demo: number }>().catch(() => ({ is_demo: 1 }))
  return row?.is_demo === 1
}

/**
 * ‏**أفعالٌ تُردّ في العميل التجريبيّ** قبل مسارها: كلُّ ما يجدول (`SCHEDULING_PATHS` يُمرَّر من اللوحة)، وإعادةُ النشر والتصحيحُ
 * ‏على المنصّة، وكلُّ ما تحت `/oauth/` (ربطُ حساب)، وتطبيقاتُ المنصّات. وفتحُ الصفحات يمرّ: الاستكشافُ هو الغرض.
 */
export function demoBlocks(method: string, path: string, scheduling: RegExp): boolean {
  if (path.startsWith('/oauth/')) return true
  if (method !== 'POST') return false
  return scheduling.test(path)
    || /^\/panel\/posts\/[^/]+\/correct(?:\/|$)/.test(path)
    || path === '/panel/drafts/requeue'
    || path.startsWith('/panel/channels/app')
}

