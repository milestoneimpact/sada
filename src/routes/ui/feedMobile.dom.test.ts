/**
 * ‏**جدولُ النشر على الهاتف بقياسٍ حقيقيّ** (D-480) — بجانب `panelScript.dom.test.ts`: ‏`happy-dom` لا يرسم، فهنا Chromium
 * ‏عند ‏390×844 يفتح `/panel/feed` من التطبيق نفسِه (الأصولُ تُخدَم منه)، وفي رأسه ثلاثةُ تنبيهات، ثمّ يقيس:
 * ‏لا يتقاطع صندوقا تنبيهين ظاهرين، ولا يغطّي الزرُّ العائم زرًّا في بطاقةٍ عند آخر التمرير.
 * ‏وبلا ساعة حائط (D-467): المواعيدُ في 2099 والقياسُ هندسةٌ لا وقت.
 */
import { existsSync } from 'node:fs'
import { afterAll, describe, expect, it } from 'vitest'
import { chromium, type Browser } from 'playwright'
import { emailLogin } from '../../test/emailLogin'
import { toBase64 } from '../../lib/crypto'
import { fakeDb, fakeKv } from '../../test/fakes'
import { app } from '../../index'
import { bannerStack } from './components/banner'

const CHROMIUM = process.env['CHROMIUM_PATH'] ?? '/opt/pw-browsers/chromium'
const BASE = 'https://sada2.basserh.com'
const TEXT = 'نصُّ منشورٍ فيه ما يكفي من الكلام ليكون منشورًا حقيقيًّا يقرؤه الناس ويعتمده المالك قبل أن يُنشر.'

let browser: Browser | null = null
afterAll(async () => { await browser?.close() })

interface Box { x: number; y: number; width: number; height: number }
const meet = (a: Box, b: Box): boolean =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

describe.skipIf(!existsSync(CHROMIUM))('جدول النشر عند 390px (D-480)', () => {
  it('التنبيهاتُ لا تتراكب، والزرُّ العائم لا يغطّي زرَّ بطاقةٍ عند آخر التمرير', async () => {
    const db = fakeDb()
    const env: Record<string, unknown> = {
      SADA_ENV: 'staging', PUBLIC_BASE_URL: BASE, DRIVE_FOLDER_ID: 'folder', DB: db, KV: fakeKv(),
      TOKEN_ENC_KEY: toBase64(crypto.getRandomValues(new Uint8Array(32))), ADMIN_TOKEN: 'Yk3pQ9vX2mLsA7nR4tWfZ8cB6dH1jG0e',
    }
    db.raw.exec(`INSERT INTO accounts (id, platform, kind, external_id, display_name, status) VALUES ('a1', 'linkedin', 'member', 'e1', 'عمر', 'active')`)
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
    const stack = bannerStack([
      { tone: 'warn', html: 'تنبيهٌ أوّل', action: { label: 'افحص', href: '/panel' }, key: 'w1' },
      { tone: 'bad', html: 'حسابٌ يحتاج إعادة ربط', action: { label: 'أعد الربط', href: '/panel' }, key: 'b1' },
      { tone: 'ok', html: 'تمّ', action: { label: 'اعرض', href: '/panel' }, key: 'o1' },
    ])
    await page.evaluate((h) => {
      const main = document.querySelector('main') ?? document.body
      main.insertAdjacentHTML('afterbegin', h)
      document.querySelectorAll('details.banner-more').forEach((d) => { (d as HTMLDetailsElement).open = true })
    }, stack)

    const boxes = (await Promise.all((await page.locator('.sys-banner').all()).map(async (b) => (await b.isVisible() ? b.boundingBox() : null))))
      .filter((b): b is Box => b !== null)
    expect(boxes.length).toBeGreaterThan(1)
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) expect(meet(boxes[i]!, boxes[j]!)).toBe(false)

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
