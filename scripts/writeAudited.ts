/**
 * يكتب صفحةً للتدقيق — **بخطِّها الحقيقيّ مضمَّنا** (D-099).
 *
 * ## ولولا هذا لقاس المدقّقُ خطًّا لا يراه المالك
 *
 * صار الخطُّ يُخدَم من `/f/…` في أصلنا. **والمدقّقُ يفتح `file://`**، فلا
 * أصلَ هناك ولا مسار — فيسقط المتصفّح إلى خطٍّ بديل.
 *
 * وهذا يُفسد **أدقَّ ما يقيسه**: طولُ السطر محدودٌ بـ`--measure` بوحدة
 * `ch` — **وهي عرضُ الرقم «0» في الخطّ المحمَّل**. فخطٌّ بديلٌ أعرضُ
 * يعطي سطرا أقصرَ محرفا فيمرّ ما يجب أن يسقط، وأضيقُ يعطي أطولَ فيسقط
 * ما يجب أن يمرّ.
 *
 * **وهي عينُ القاعدة المكتوبة في `tokens.ts`**: «الأرقامُ تُقاس عند كلّ
 * تبديلِ خطّ، ولا تُنقَل» — ولا يُقاس بخطٍّ غيرِ الذي يُشحن.
 *
 * ## و`data:` هنا لا في الإنتاج
 *
 * الضمُّ في الوثيقة يدفع ‏١٠٣KB مع كلّ فتحة، ولذلك بُني المسار. **وملفُّ
 * التدقيق يُفتَح مرّةً ويُرمى**، فالضمُّ فيه صواب.
 *
 * **ووزنُ الصفحة يُقاس قبل الضمّ**: `audit_mobile` يقرأ حجمَ الملفّ، وضمُّ
 * ‏١٤٠KB يجعله يتّهم صفحةً وزنُها الحقيقيُّ دونها. فيُكتب ملفّان: مضمومٌ
 * للقياس البصريّ، ومجرّدٌ لقياس الوزن.
 */
import { writeFileSync } from 'node:fs'
import { FACES } from '../src/lib/ui/fonts'
import { assetAt, landingShot, STYLE_BODY, STYLE_PATH } from '../src/lib/ui/asset'
import { LANDING_SHOT } from '../src/routes/ui/landingShot'

/**
 * صورٌ للعيّنة بصيغة `data:` — **فيرى المدقّقُ الصورةَ بنسبتها** (D-172).
 *
 * مسارُ `/panel/media/:id` خلف الجلسة، ولا جلسةَ في `file://`، فكانت كلُّ
 * صورةٍ في العيّنات مربّعًا مكسورًا يقيسه المدقّقُ ولا يراه أحد. **والمجرّدُ
 * يبقى بمساره**، فلا يُحسب وزنُ الصور في وزن الصفحة.
 */
export function fixtureImage(width: number, height: number, hue: number): string {
  const r = Math.min(width, height)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue} 32% 20%)"/>` +
    `<stop offset="1" stop-color="hsl(${hue + 30} 42% 56%)"/></linearGradient></defs>` +
    `<rect width="100%" height="100%" fill="url(#g)"/>` +
    `<circle cx="${width * 0.62}" cy="${height * 0.46}" r="${r * 0.22}" fill="hsl(${hue + 50} 58% 72%)" opacity=".85"/>` +
    `<rect x="${width * 0.2}" y="${height * 0.3}" width="${width * 0.26}" height="${height * 0.38}" rx="${r * 0.04}" ` +
    `fill="hsl(${hue} 28% 90%)" opacity=".7"/></svg>`
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`
}

export function writeAudited(path: string, html: string, media: Readonly<Record<string, string>> = {}): void {
  /*
   * **وورقةُ الأنماط تُضَمّ كذلك** (D-101).
   *
   * خرجت إلى `/a/…`، **والمدقّقُ يفتح ملفّا محلّيّا** فلا أصلَ هناك ولا
   * مسار. فيقيس صفحةً بلا أنماطٍ أصلا — **ويعطي «صفرا» على كلّ شيء**:
   * لا هدفَ لمسٍ صغير، ولا سطرَ طويل، ولا فيضَ أفقيّ. **وصفرٌ من العدم
   * أخطرُ من ملحوظة.**
   *
   * وهي علّةُ الخطّ نفسُها في D-099، وقد وقعت مرّةً — فتُغلَق ههنا معه.
   */
  let inlined = html.replace(
    `<link rel="stylesheet" href="${STYLE_PATH}">`,
    `<style>${STYLE_BODY}</style>`,
  )
  for (const face of FACES) {
    inlined = inlined.replace(
      `url('${face.path}')`,
      `url('data:font/woff2;base64,${face.b64}')`,
    )
  }
  // والسكربتاتُ الأصولُ تُضَمّ كالأنماط (D-153): لا أصلَ في `file://`
  inlined = inlined.replace(/<script nonce="([^"]*)" src="(\/a\/[^"]+)"><\/script>/g, (tag, nonce: string, path: string) => {
    const found = assetAt(path)
    return found === null || typeof found.body !== 'string' ? tag : `<script nonce="${nonce}">${found.body}</script>`
  })
  // ‏ولقطةُ الهبوط (D-457) كالخطّ: «/a/» لا يُحلّ من `file://`، فتُضمّ ليرى المدقّقُ الصورةَ لا مربّعًا مكسورًا
  const shot = landingShot()
  inlined = inlined.replaceAll(`src="${shot.path}"`, `src="data:image/webp;base64,${LANDING_SHOT.b64}"`)
  // والسبقُ يُحذَف: مسارٌ لا يُحلّ من `file://` يعطي خطأ شبكةٍ في السجلّ
  inlined = inlined.replace(/<link rel="preload" as="font"[^>]*>\n?/g, '')

  for (const [id, uri] of Object.entries(media)) {
    inlined = inlined.replaceAll(`src="/panel/media/${id}"`, `src="${uri}"`)
      .replaceAll(`poster="/panel/media/${id}"`, `poster="${uri}"`)
  }
  writeFileSync(path, inlined)
  // والمجرّدُ بجانبه — يقرؤه مدقّقُ الوزن وحدَه
  writeFileSync(path.replace(/\.html$/, '.bare.html'), html)
}
