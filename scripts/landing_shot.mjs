/**
 * ‏لقطةُ المنتَج في صفحة الهبوط (D-457) — **من رسمٍ حقيقيّ لا رسمٍ مختلَق**: اللوحةُ كما يرسمها `render_panel.ts`
 * ‏(`/tmp/panel.html` بعد `npm run render`) تُصوَّر بثيم النهار بعرض ‏1280، وتُضغط WebP، وتُكتب في `landingShot.ts`
 * ‏نصًّا بـ base64 يخدمه `/a/` ببصمته (`asset.ts`). يُعاد تشغيلُه حين تتغيّر اللوحةُ تغيّرًا يُرى:
 *
 *   npm run render && node scripts/landing_shot.mjs
 */
import { writeFileSync } from 'node:fs'
import { chromium } from 'playwright'
import sharp from 'sharp'

const W = 1280, H = 800, OUT_W = 1200
const b = await chromium.launch()
const p = await b.newPage({ viewport: { width: W, height: H }, colorScheme: 'light', reducedMotion: 'reduce' })
await p.goto('file:///tmp/panel.html')
// ‏ما يخصّ عيّنةَ التدقيق لا المنتَج: لافتةُ «انتهى إذن X» وشارةُ «النشر متوقّف» والإشعارُ العابر — حالاتٌ زُرعت ليُدقَّق
// ‏رسمُها، ولا يُستقبَل بها زائرٌ لم يربط شيئًا بعد. وما سواها اللوحةُ كما تُرسم حرفًا
await p.evaluate(() => { for (const e of document.querySelectorAll('.sys-banner, .toast, .topbar .pill.bad')) e.remove() })
await p.waitForTimeout(400)
const png = await p.screenshot({ type: 'png' })
await b.close()
const webp = await sharp(png).resize({ width: OUT_W }).webp({ quality: 68, effort: 6 }).toBuffer()
const meta = await sharp(webp).metadata()
const src = `/**
 * ‏لقطةُ اللوحة للهبوط (D-457) — مولَّدةٌ بـ\`scripts/landing_shot.mjs\` من \`/tmp/panel.html\`؛ لا تُحرَّر باليد.
 */
export const LANDING_SHOT = { width: ${meta.width}, height: ${meta.height}, type: 'image/webp', b64: '${webp.toString('base64')}' } as const
`
writeFileSync(new URL('../src/routes/ui/landingShot.ts', import.meta.url), src)
console.log(`لقطةُ الهبوط: ${meta.width}×${meta.height} · ${(webp.length / 1024).toFixed(1)}KB`)
