/**
 * ‏**جدولُ النشر على الهاتف بقياسٍ حقيقيّ** (D-480) — بجانب `panelScript.dom.test.ts`: ‏`happy-dom` لا يرسم، فهنا Chromium
 * ‏عند ‏390×844 يفتح `/panel/feed` من التطبيق نفسِه (الأصولُ تُخدَم منه)، **وتنبيهاتُه من مسار الرسم الحقيقيّ** (D-481):
 * ‏X منقطعٌ (`bad`) ولينكدإن يقترب إذنُه (`warn`)، فيقيس: تنبيهٌ واحدٌ ظاهرٌ بادئَ الأمر، وفي مجرى الصفحة (لا `absolute`
 * ‏ولا `sticky` ولا `fixed`)، ولكلّ ظاهرٍ زرُّ إغلاقٍ واحد؛ ثمّ يُفتَح «‏+N» فلا يتقاطع صندوقا تنبيهين، ولا يغطّي العائمُ زرَّ بطاقة.
 * ‏وبلا ساعة حائط (D-467): المواعيدُ في 2099 والقياسُ هندسةٌ لا وقت.
 */
import { existsSync } from 'node:fs'
import { afterAll, describe, expect, it } from 'vitest'
import { chromium, type Browser } from 'playwright'
import { emailLogin } from '../../test/emailLogin'
import { toBase64 } from '../../lib/crypto'
import { fakeDb, fakeKv } from '../../test/fakes'
import { app } from '../../index'

const CHROMIUM = process.env['CHROMIUM_PATH'] ?? '/opt/pw-browsers/chromium'
const BASE = 'https://sada2.basserh.com'
const TEXT = 'نصُّ منشورٍ فيه ما يكفي من الكلام ليكون منشورًا حقيقيًّا يقرؤه الناس ويعتمده المالك قبل أن يُنشر.'

let browser: Browser | null = null
afterAll(async () => { await browser?.close() })

interface Box { x: number; y: number; width: number; height: number }
const meet = (a: Box, b: Box): boolean =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

describe.skipIf(!existsSync(CHROMIUM))('جدول النشر عند 390px (D-480، D-481)', () => {
  it('التنبيهاتُ لا تتراكب، والزرُّ العائم لا يغطّي زرَّ بطاقةٍ عند آخر التمرير', async () => {
    const db = fakeDb()
    const env: Record<string, unknown> = {
      SADA_ENV: 'staging', PUBLIC_BASE_URL: BASE, DRIVE_FOLDER_ID: 'folder', DB: db, KV: fakeKv(),
      TOKEN_ENC_KEY: toBase64(crypto.getRandomValues(new Uint8Array(32))), ADMIN_TOKEN: 'Yk3pQ9vX2mLsA7nR4tWfZ8cB6dH1jG0e',
    }
    db.raw.exec(`INSERT INTO accounts (id, platform, kind, external_id, display_name, status) VALUES ('a1', 'linkedin', 'member', 'e1', 'عمر', 'active')`)
    // ‏‏تنبيهان حقيقيّان (D-481): X منقطعٌ، وإذنُ لينكدإن يقترب نسبةً إلى ساعة القاعدة نفسِها لا الحائط (D-467)
    db.raw.exec(`INSERT INTO accounts (id, platform, kind, external_id, display_name, status) VALUES ('a2', 'x', 'member', 'e2', 'عمر', 'needs_reauth')`)
    db.raw.exec(`INSERT INTO tokens (account_id, access_enc, access_iv, expires_at, scopes)
      VALUES ('a1', 'e', 'i', strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '+3 days'), 'openid profile w_member_social')`)
    const rows = Array.from({ length: 6 }, (_, i) =>
      `('d${String(i)}', 'linkedin', 'text', '${TEXT} ${String(i)}', '${i % 2 === 0 ? 'draft' : 'queued'}', 'k${String(i)}', 'a1', '2099-01-0${String(i + 1)} 06:00:00', ${i % 2 === 0 ? 'NULL, NULL' : "'owner', '2026-01-01 11:00:00'"}, '2026-01-01 10:00:00')`)
    db.raw.exec(`INSERT INTO posts (id, platform, type, text, status, idempotency_key, account_id, scheduled_at, approved_by, approved_at, created_at) VALUES ${rows.join(',')}`)
    const cookie = ((await emailLogin(app, env, {})).headers.get('Set-Cookie') ?? '').split(';')[0]!

    browser ??= await chromium.launch({ executablePath: CHROMIUM })
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
    const page = await ctx.newPage()
    await page.route('**/*', async (route) => {
      const u = new URL(route.request().url())
      if (u.origin !== BASE) return route.abort()
      const r = await app.request(u.pathname + u.search, { headers: { Cookie: cookie } }, env)
      const headers: Record<string, string> = {}
      r.headers.forEach((v, k) => { headers[k] = v })
      return route.fulfill({ status: r.status, headers, body: Buffer.from(await r.arrayBuffer()) })
    })
    await page.goto(BASE + '/panel/feed')
    const visible = async (): Promise<Box[]> =>
      (await Promise.all((await page.locator('.sys-banner').all()).map(async (b) => (await b.isVisible() ? b.boundingBox() : null))))
        .filter((b): b is Box => b !== null)
    // ‏‏بادئَ الأمر: تنبيهٌ واحدٌ ظاهر، والباقي مطويٌّ تحت «‏+1»
    expect(await page.locator('.banners').count()).toBe(1)
    expect(await page.locator('.sys-banner').count()).toBe(2)
    expect(await visible()).toHaveLength(1)
    expect(await page.locator('details.banner-more > summary').isVisible()).toBe(true)
    // ‏‏في مجرى الصفحة: لا الوعاءُ ولا تنبيهٌ ولا ما فوقهما إلى `main` مموضَعٌ خارجه
    const positions = await page.evaluate(() => {
      const out: string[] = []
      for (const el of Array.from(document.querySelectorAll('.banners, .banners *'))) {
        if (!(el instanceof HTMLElement) || !el.matches('.banners, .sys-banner, .banner-more, .banner-rest')) continue
        let n: HTMLElement | null = el
        while (n !== null && n.tagName !== 'MAIN' && n !== document.body) { out.push(getComputedStyle(n).position); n = n.parentElement }
      }
      return out
    })
    expect(positions.length).toBeGreaterThan(0)
    for (const p of positions) expect(['static', 'relative']).toContain(p)
    const closesPerVisible = async (): Promise<number[]> => page.evaluate(() =>
      Array.from(document.querySelectorAll('.sys-banner')).filter((b) => (b as HTMLElement).checkVisibility())
        .map((b) => b.querySelectorAll('[data-banner-close]').length))
    expect(await closesPerVisible()).toEqual([1])

    // ‏‏ثمّ «‏+1» مفتوحًا: كلاهما ظاهر، لا يتقاطعان، ولكلٍّ إغلاقُه
    await page.locator('details.banner-more > summary').click()
    expect(await page.locator('details.banner-more').evaluate((d) => (d as HTMLDetailsElement).open)).toBe(true)
    // ‏‏والطيُّ يتحرّك (‏`::details-content`)، فيُنتظَر انتهاؤه هندسةً لا وقتًا
    await expect.poll(async () => (await visible()).length).toBe(2)
    const boxes = await visible()
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) expect(meet(boxes[i]!, boxes[j]!)).toBe(false)
    expect(await closesPerVisible()).toEqual([1, 1])

    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    const fab = page.locator('details.fab > summary')
    const fabBox = (await fab.count()) > 0 && (await fab.first().isVisible()) ? await fab.first().boundingBox() : null
    expect(fabBox).not.toBeNull()
    const buttons = await page.locator('.fd-card button, .fd-card .btn, .fd-card summary').all()
    expect(buttons.length).toBeGreaterThan(0)
    for (const b of buttons) {
      if (!(await b.isVisible())) continue
      const box = await b.boundingBox()
      if (box !== null) expect(meet(fabBox!, box), await b.innerText()).toBe(false)
    }
    await ctx.close()
  }, 60_000)
})
