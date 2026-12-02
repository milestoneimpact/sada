/**
 * عميلُ GitHub للقراءة (D-366) — **نداءاتٌ مجّانيّة، ولا كتابةَ إلى المستودع إلّا ملفَّ الحال** `plans/YYYY-MM.status.json`
 * (D-390 · `putFile`)، وبإذن Contents: write إن منحه المالك؛ وبلاه يبقى كلُّ ما هنا قراءة.
 *
 * ثلاثُ قراءات: رأسُ الفرع بـ ETag (و304 لا يكلّف شيئًا)، والشجرةُ كلُّها مرّةً واحدة (وإن عادت مقطوعةً `truncated` تُمشى مجلّدًا
 * مجلّدًا من الجذر)، والملفُّ الخامُ جسمًا يُبثّ ولا يُجمع في الذاكرة. **والمهلةُ على كلّ نداءٍ ولو جاء `fetchImpl` من المنادي**. **والرمزُ في الترويسة وحدها**: لا يدخل رسالةَ خطأٍ ولا سجلًّا.
 */
import { withTimeout } from '../net/timeout'
import { underRoot } from './classify'

const API = 'https://api.github.com'

export interface RepoRef {
  readonly owner: string
  readonly repo: string
  readonly branch: string
  readonly token: string
}

export class GitHubError extends Error {
  override readonly name = 'GitHubError'
  constructor(message: string, readonly status: number) {
    super(message)
  }
}

/** سببٌ تقرؤه المالك من رمز الحالة — بلا رمزٍ ولا عنوان. */
export function statusReason(status: number): string {
  if (status === 401) return 'GitHub ردّ 401: رمز القراءة خاطئٌ أو انتهى'
  if (status === 403) return 'GitHub ردّ 403: الرمز بلا صلاحيّة قراءة المحتوى أو بلغ حدّه'
  if (status === 404) return 'GitHub ردّ 404: المستودع أو الفرع غير مختارٍ في الرمز أو غير موجود'
  return `GitHub ردّ ${status}`
}

/**
 * ردٌّ فاشلٌ خطأً بسببه (D-376) — و403 مع `x-ratelimit-remaining: 0` (أو `retry-after`) **حدُّ معدّلٍ عابر**، لا رمزٌ بلا صلاحيّة:
 * يُحمل على 429 فيُعاد في الدورة التالية.
 */
export function failure(res: Response): GitHubError {
  const limited = (res.status === 403 || res.status === 429) && (res.headers.get('x-ratelimit-remaining') === '0' || res.headers.get('retry-after') !== null)
  if (limited) return new GitHubError(RATE_LIMITED, 429)
  return new GitHubError(statusReason(res.status), res.status)
}

export const RATE_LIMITED = 'GitHub أوقف القراءة مؤقّتًا: بلغ الرمزُ حدَّ الطلبات في الساعة — تُعاد المزامنة وحدها بعد انقضائه'

function headers(token: string, accept = 'application/vnd.github+json'): Record<string, string> {
  return { Authorization: `Bearer ${token}`, Accept: accept, 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'sada-package-sync' }
}

const seg = (s: string): string => encodeURIComponent(s)
const repoPath = (r: RepoRef): string => `${API}/repos/${seg(r.owner)}/${seg(r.repo)}`

export type BranchHead =
  | { readonly kind: 'unchanged' }
  | { readonly kind: 'head'; readonly sha: string; readonly treeSha: string; readonly etag: string | null }

/** رأسُ الفرع: الالتزامُ وشجرتُه — و`If-None-Match` بآخر ETag يجعل الفحصَ الساعيّ 304 بلا كلفة. */
export async function branchHead(r: RepoRef, etag: string | null, fetchImpl: typeof fetch = withTimeout(fetch, 20_000)): Promise<BranchHead> {
  const call = withTimeout(fetchImpl, 20_000)
  const h = headers(r.token)
  if (etag !== null && etag !== '') h['If-None-Match'] = etag
  const res = await call(`${repoPath(r)}/branches/${seg(r.branch)}`, { headers: h })
  if (res.status === 304) return { kind: 'unchanged' }
  if (!res.ok) throw failure(res)
  const body = (await res.json()) as { commit?: { sha?: unknown; commit?: { tree?: { sha?: unknown } } } }
  const sha = body.commit?.sha
  const treeSha = body.commit?.commit?.tree?.sha
  if (typeof sha !== 'string' || typeof treeSha !== 'string') throw new GitHubError('GitHub ردّ بفرعٍ بلا التزام', 502)
  return { kind: 'head', sha, treeSha, etag: res.headers.get('ETag') }
}

export interface TreeBlob {
  /** المسارُ تحت المجلّد الجذر. */
  readonly path: string
  readonly sha: string
  readonly size: number
}

interface RawTree {
  truncated?: unknown
  tree?: { path?: unknown; type?: unknown; sha?: unknown; size?: unknown }[]
}

async function readTree(r: RepoRef, sha: string, recursive: boolean, call: typeof fetch): Promise<RawTree> {
  const res = await call(`${repoPath(r)}/git/trees/${seg(sha)}${recursive ? '?recursive=1' : ''}`, { headers: headers(r.token) })
  if (!res.ok) throw failure(res)
  return (await res.json()) as RawTree
}

/**
 * ملفّاتُ المجلّد الجذر من شجرة الالتزام — **نداءٌ واحد** بـ `recursive=1`، وإن قُطع (مستودعٌ كبير) تُمشى الشجرةُ مستوًى مستوًى
 * لا تنزل إلا فيما يقع على طريق الجذر أو تحته. والسقفُ `limit` ملفًّا.
 */
export async function listTree(r: RepoRef, treeSha: string, root: string, limit: number, fetchImpl: typeof fetch = withTimeout(fetch, 30_000)): Promise<TreeBlob[]> {
  const call = withTimeout(fetchImpl, 30_000)
  const whole = await readTree(r, treeSha, true, call)
  if (whole.truncated !== true) {
    const out: TreeBlob[] = []
    for (const e of whole.tree ?? []) {
      if (e.type !== 'blob' || typeof e.path !== 'string' || typeof e.sha !== 'string') continue
      const rel = underRoot(e.path, root)
      if (rel !== null) out.push({ path: rel, sha: e.sha, size: Number(e.size ?? 0) || 0 })
      if (out.length >= limit) break
    }
    return out
  }
  const want = root.replace(/^\/+|\/+$/g, '')
  const out: TreeBlob[] = []
  const queue: { sha: string; prefix: string }[] = [{ sha: treeSha, prefix: '' }]
  for (let calls = 0; queue.length > 0 && out.length < limit && calls < 200; calls += 1) {
    const at = queue.shift()!
    for (const e of (await readTree(r, at.sha, false, call)).tree ?? []) {
      if (typeof e.path !== 'string' || typeof e.sha !== 'string') continue
      const full = at.prefix === '' ? e.path : `${at.prefix}/${e.path}`
      const inside = want === '' || full === want || full.startsWith(want + '/')
      if (e.type === 'tree' && (inside || want.startsWith(full + '/'))) queue.push({ sha: e.sha, prefix: full })
      if (e.type !== 'blob' || !inside) continue
      const rel = underRoot(full, want)
      if (rel !== null) out.push({ path: rel, sha: e.sha, size: Number(e.size ?? 0) || 0 })
      if (out.length >= limit) break
    }
  }
  return out
}

/** الملفُّ خامًا بالتزامه — الجسمُ يُبثّ كما هو إلى R2، ولا يُقرأ هنا. */
export async function rawFile(r: RepoRef, path: string, ref: string, fetchImpl: typeof fetch = withTimeout(fetch, 120_000)): Promise<Response> {
  const p = path.split('/').map(seg).join('/')
  const res = await withTimeout(fetchImpl, 120_000)(`${repoPath(r)}/contents/${p}?ref=${seg(ref)}`, { headers: headers(r.token, 'application/vnd.github.raw') })
  if (!res.ok) throw failure(res)
  return res
}

/** ملفُّ مؤشّر Git LFS بدل البايتات: صغيرٌ ويبدأ بسطر النسخة. */
export function isLfsPointer(head: string): boolean {
  return head.startsWith('version https://git-lfs')
}

export interface CommitInfo { readonly sha: string; readonly parent: string | null; readonly message: string }

/** رسالةُ الالتزام وأبوه — لسجلّ المراجعات. نداءٌ مجّانيّ واحد، وعطلُه لا يمنع المراجعة. */
export async function commitInfo(r: RepoRef, sha: string, fetchImpl: typeof fetch = withTimeout(fetch, 20_000)): Promise<CommitInfo | null> {
  const res = await withTimeout(fetchImpl, 20_000)(`${repoPath(r)}/commits/${seg(sha)}`, { headers: headers(r.token) }).catch(() => null)
  if (res === null || !res.ok) return null
  const body = (await res.json().catch(() => ({}))) as { parents?: { sha?: unknown }[]; commit?: { message?: unknown } }
  const parent = body.parents?.[0]?.sha
  const message = body.commit?.message
  return { sha, parent: typeof parent === 'string' ? parent : null, message: typeof message === 'string' ? message.split('\n')[0]!.slice(0, 200) : '' }
}

export type PutResult =
  | { readonly kind: 'written'; readonly sha: string }
  /** الإذنُ للقراءة وحدها (403/404 على الكتابة) — لا يُعاد حتّى يتغيّر الإذن. */
  | { readonly kind: 'needs_write'; readonly reason: string }
  | { readonly kind: 'failed'; readonly reason: string }

/** بايتاتُ UTF-8 بـ base64 كما تطلبها Contents API — على دفعاتٍ فلا يفيض مكدّسُ `fromCharCode`. */
export function base64Utf8(text: string): string {
  const bytes = new TextEncoder().encode(text)
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(bin)
}

/** بصمةُ الملفّ الحاليّة في الفرع (لـ PUT) — و`null` إن لم يوجد. */
async function currentSha(r: RepoRef, p: string, call: typeof fetch): Promise<string | null> {
  const res = await call(`${repoPath(r)}/contents/${p}?ref=${seg(r.branch)}`, { headers: headers(r.token) })
  if (!res.ok) return null
  const body = (await res.json().catch(() => ({}))) as { sha?: unknown }
  return typeof body.sha === 'string' ? body.sha : null
}

/**
 * يكتب ملفًّا واحدًا بـ Contents API (`PUT` مع `sha`) — **لا يرمي أبدًا**: النتيجةُ نوعُها وسببُها بلا رمز.
 * و`sha` القديمُ إن لم يطابق (409/422، عدّل أحدٌ الملفّ) يُقرأ الحاليُّ ويُعاد مرّةً واحدة.
 */
export async function putFile(
  r: RepoRef, path: string, content: string, message: string, sha: string | null, fetchImpl: typeof fetch = withTimeout(fetch, 20_000),
): Promise<PutResult> {
  const call = withTimeout(fetchImpl, 20_000)
  const p = path.split('/').map(seg).join('/')
  const send = (s: string | null): Promise<Response> => call(`${repoPath(r)}/contents/${p}`, {
    method: 'PUT', headers: { ...headers(r.token), 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, content: base64Utf8(content), branch: r.branch, ...(s === null ? {} : { sha: s }) }),
  })
  try {
    let res = await send(sha)
    if (res.status === 409 || res.status === 422 || (res.status === 404 && sha !== null)) res = await send(await currentSha(r, p, call))
    if (res.ok) {
      const body = (await res.json().catch(() => ({}))) as { content?: { sha?: unknown } }
      const out = body.content?.sha
      return typeof out === 'string' ? { kind: 'written', sha: out } : { kind: 'failed', reason: 'GitHub قبل الكتابة بلا بصمة' }
    }
    const f = failure(res)
    if (f.status === 403 || f.status === 404) return { kind: 'needs_write', reason: `GitHub ردّ ${f.status}: الرمز بلا إذن Contents: write على المستودع` }
    return { kind: 'failed', reason: f.message }
  } catch (e) {
    return { kind: 'failed', reason: e instanceof GitHubError ? e.message : 'تعذّر الوصول إلى GitHub' }
  }
}

export type BranchResult =
  | { readonly kind: 'ready'; readonly created: boolean }
  | { readonly kind: 'needs_write'; readonly reason: string }
  | { readonly kind: 'failed'; readonly reason: string }

/**
 * يفتح فرعَ مسوّدةٍ من التزامٍ إن لم يوجد (D-494) — **لا يرمي، ولا يمسّ فرعًا قائمًا**: الموجودُ يُترك كما هو بعمل الوكيل فيه.
 * والاسمُ `draft/…` وحده، فلا يُفتح بهذا ولا يُكتب فرعٌ مربوط.
 */
export async function ensureDraftBranch(r: RepoRef, name: string, fromSha: string, fetchImpl: typeof fetch = withTimeout(fetch, 20_000)): Promise<BranchResult> {
  if (!/^draft\/\d{4}-\d{2}$/.test(name) || name === r.branch) return { kind: 'failed', reason: 'اسمُ فرع المسوّدة غيرُ صالح' }
  const call = withTimeout(fetchImpl, 20_000)
  try {
    const had = await call(`${repoPath(r)}/git/ref/heads/${name.split('/').map(seg).join('/')}`, { headers: headers(r.token) })
    if (had.ok) return { kind: 'ready', created: false }
    if (had.status !== 404) throw failure(had)
    const res = await call(`${repoPath(r)}/git/refs`, {
      method: 'POST', headers: { ...headers(r.token), 'Content-Type': 'application/json' },
      body: JSON.stringify({ ref: 'refs/heads/' + name, sha: fromSha }),
    })
    if (res.ok) return { kind: 'ready', created: true }
    // ‏‏422: سبقنا إليه نداءٌ آخر فوُجد — وهو المطلوب
    if (res.status === 422) return { kind: 'ready', created: false }
    const f = failure(res)
    if (f.status === 403 || f.status === 404) return { kind: 'needs_write', reason: `GitHub ردّ ${f.status}: الرمز بلا إذن Contents: write على المستودع` }
    return { kind: 'failed', reason: f.message }
  } catch (e) {
    return { kind: 'failed', reason: e instanceof GitHubError ? e.message : 'تعذّر الوصول إلى GitHub' }
  }
}

export type CommitResult =
  | { readonly kind: 'committed'; readonly sha: string }
  | { readonly kind: 'needs_write'; readonly reason: string }
  | { readonly kind: 'failed'; readonly reason: string }

/**
 * ملفّاتٌ كثيرةٌ في التزامٍ واحد على فرع المسوّدة (D-501): شجرةٌ فوق شجرة الرأس، ثمّ التزام، ثمّ نقلُ الفرع إليه بلا فرض.
 * **فرعُ `draft/YYYY-MM` وحده**، لا الفرعُ المربوط. ودفعٌ سبقنا إلى الفرع يُرفض (422) فلا يُمحى عملُ غيرنا.
 */
export async function commitFiles(r: RepoRef, branch: string, root: string, files: Readonly<Record<string, string>>, message: string, fetchImpl: typeof fetch = withTimeout(fetch, 30_000)): Promise<CommitResult> {
  if (!/^draft\/\d{4}-\d{2}$/.test(branch) || branch === r.branch) return { kind: 'failed', reason: 'اسمُ فرع المسوّدة غيرُ صالح' }
  const call = withTimeout(fetchImpl, 30_000)
  const json = { ...headers(r.token), 'Content-Type': 'application/json' }
  const ref = branch.split('/').map(seg).join('/')
  try {
    const head = await call(`${repoPath(r)}/branches/${ref}`, { headers: headers(r.token) })
    if (!head.ok) throw failure(head)
    const h = await head.json() as { commit: { sha: string; commit: { tree: { sha: string } } } }
    const full = (p: string): string => (root === '' ? p : root + '/' + p)
    const tree = await call(`${repoPath(r)}/git/trees`, { method: 'POST', headers: json, body: JSON.stringify({
      base_tree: h.commit.commit.tree.sha, tree: Object.entries(files).map(([p, content]) => ({ path: full(p), mode: '100644', type: 'blob', content })) }) })
    if (!tree.ok) throw failure(tree)
    const t = await tree.json() as { sha: string }
    const commit = await call(`${repoPath(r)}/git/commits`, { method: 'POST', headers: json, body: JSON.stringify({ message, tree: t.sha, parents: [h.commit.sha] }) })
    if (!commit.ok) throw failure(commit)
    const c = await commit.json() as { sha: string }
    const move = await call(`${repoPath(r)}/git/refs/heads/${ref}`, { method: 'PATCH', headers: json, body: JSON.stringify({ sha: c.sha, force: false }) })
    if (!move.ok) throw failure(move)
    return { kind: 'committed', sha: c.sha }
  } catch (e) {
    if (e instanceof GitHubError && (e.status === 403 || e.status === 404)) return { kind: 'needs_write', reason: `GitHub ردّ ${e.status}: الرمز بلا إذن Contents: write على المستودع` }
    return { kind: 'failed', reason: e instanceof GitHubError ? e.message : 'تعذّر الوصول إلى GitHub' }
  }
}

export type MergeResult =
  | { readonly kind: 'merged'; readonly sha: string | null }
  | { readonly kind: 'conflict'; readonly reason: string }
  | { readonly kind: 'needs_write'; readonly reason: string }
  | { readonly kind: 'failed'; readonly reason: string }

/**
 * «اعتمد الشهر» (D-504): يدمج `draft/YYYY-MM` في الفرع المربوط — **الكتابةُ الوحيدة في الفرع المربوط، وبضغطة المالك وحدها**
 * بعد المعاينة (قرارُ المالك 2026-12-02). دمجٌ لا فرض: تعارضٌ (409) يُقال ولا يُحلّ هنا، ولا جديدَ (204) دمجٌ بلا التزام.
 */
export async function mergeDraft(r: RepoRef, head: string, message: string, fetchImpl: typeof fetch = withTimeout(fetch, 30_000)): Promise<MergeResult> {
  if (!/^draft\/\d{4}-\d{2}$/.test(head) || head === r.branch) return { kind: 'failed', reason: 'اسمُ فرع المسوّدة غيرُ صالح' }
  try {
    const res = await withTimeout(fetchImpl, 30_000)(`${repoPath(r)}/merges`, {
      method: 'POST', headers: { ...headers(r.token), 'Content-Type': 'application/json' },
      body: JSON.stringify({ base: r.branch, head, commit_message: message }),
    })
    if (res.status === 201) return { kind: 'merged', sha: (await res.json() as { sha?: string }).sha ?? null }
    if (res.status === 204) return { kind: 'merged', sha: null }
    if (res.status === 409) return { kind: 'conflict', reason: 'تعارضٌ بين الفرعين: عُدّل الملفُّ نفسُه في الاثنين' }
    const f = failure(res)
    if (f.status === 403 || f.status === 404) return { kind: 'needs_write', reason: `GitHub ردّ ${f.status}: الرمز بلا إذن Contents: write على المستودع` }
    return { kind: 'failed', reason: f.message }
  } catch (e) {
    return { kind: 'failed', reason: e instanceof GitHubError ? e.message : 'تعذّر الوصول إلى GitHub' }
  }
}
