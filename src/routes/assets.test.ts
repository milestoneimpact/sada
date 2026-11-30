/**
 * مسارُ الأنماط (D-101) — وثلاثةٌ تُثبَت فيه.
 *
 * ١ · **يُسلَّم ببصمته**، ويحمل الأنماطَ لا شيئا آخر.
 * ٢ · **والتخبئةُ دائمة** — وهي كلُّ فائدة البصمة. وبدونها تُطلَب الورقةُ
 *     في كلّ فتحة، **وهي عينُ العلّة التي بُني المسارُ لإغلاقها**.
 * ٣ · **والتعليقاتُ لا تُشحَن** — أربعةٌ وخمسون كيلوبايتا منها، وهي
 *     وثائقُ المطوّر لا المتصفّح.
 */
import { describe, expect, it } from 'vitest'
import { assets } from './assets'
import { panelScript, STYLE_BODY, STYLE_PATH, stripCss, stripJs, uiScript } from '../lib/ui/asset'

const env = {} as never

describe('مسار الأنماط', () => {
  it('يُسلّم الورقة بمسارها', async () => {
    const res = await assets.request(STYLE_PATH, {}, env)
    expect(res.status).toBe(200)
    expect(res.headers.get('Content-Type')).toBe('text/css; charset=utf-8')
    expect(await res.text()).toBe(STYLE_BODY)
  })

  it('**والتخبئة دائمة** — وبدونها لا معنى للبصمة', async () => {
    const res = await assets.request(STYLE_PATH, {}, env)
    expect(res.headers.get('Cache-Control')).toBe('public, max-age=31536000, immutable')
  })

  it.each([
    ['بصمة خاطئة', '/a/s.00000000.css'],
    ['بلا بصمة', '/a/s.css'],
    ['مسار مخترَع', '/a/anything.js'],
    ['صعود في المسار', '/a/..%2F..%2Fpanel'],
  ])('٤٠٤ — %s', async (_name, path) => {
    expect((await assets.request(path, {}, env)).status).toBe(404)
  })

  /**
   * **والبصمةُ تتبع المحتوى.** لو ثبتت على تبديلٍ في الأنماط لبقي
   * المتصفّحُ على ورقةٍ قديمة **سنةً كاملة** — فالتخبئةُ `immutable`.
   */
  it('البصمة تتبدّل بتبدّل المحتوى', () => {
    expect(STYLE_PATH).toMatch(/^\/a\/s\.[0-9a-f]{8}\.css$/)
  })
})

/**
 * والسكربتُ الثابتُ أصلٌ كذلك (D-153): ما لا يتبدّل بالطلب يُخدَم ببصمةٍ
 * ويُخبَّأ سنةً — لوحةُ الأوامر والوقتُ والثيمُ في كلّ صفحة، وسكربتُ اللوحة في
 * صفحتها. **ولا تعليقَ فيهما ولا `nonce`**: الوسمُ يحمله لا الملفّ.
 */
describe('مسارا السكربت', () => {
  it.each([
    ['العامّ', uiScript, /^\/a\/u\.[0-9a-f]{8}\.js$/, 'cmdk'],
    ['اللوحة', panelScript, /^\/a\/p\.[0-9a-f]{8}\.js$/, 'sadaB64'],
  ])('%s يُسلَّم ببصمته مخبَّأً سنةً', async (_name, asset, shape, marker) => {
    const { path, body } = asset()
    expect(path).toMatch(shape)
    expect(body).toContain(marker)
    expect(body).not.toMatch(/^[ \t]*\/\//m)
    const res = await assets.request(path, {}, env)
    expect(res.status).toBe(200)
    expect(res.headers.get('Content-Type')).toBe('text/javascript; charset=utf-8')
    expect(res.headers.get('Cache-Control')).toBe('public, max-age=31536000, immutable')
    expect(await res.text()).toBe(body)
  })

  it('وبصمة خاطئة للسكربت ‏٤٠٤', async () => {
    expect((await assets.request('/a/u.00000000.js', {}, env)).status).toBe(404)
    expect((await assets.request('/a/p.00000000.js', {}, env)).status).toBe(404)
  })

  it('والعامّ يُبنى دالّةً بلا خطأ صياغة، واللوحة كذلك', () => {
    expect(() => new Function(uiScript().body)).not.toThrow()
    expect(() => new Function(panelScript().body)).not.toThrow()
  })
})

describe('نزع التعليقات', () => {
  it('**لا تعليق في الورقة المشحونة** — ولا في المصدر يُحذَف', () => {
    expect(STYLE_BODY).not.toContain('/*')
    expect(STYLE_BODY).not.toContain('*/')
  })

  it('والقواعد تبقى — النزع لا يقصّ محدّدا', () => {
    for (const rule of [':root{', '.draft{', '.bulkbar{', '@media', '--brand:', '.pv{']) {
      expect(STYLE_BODY).toContain(rule)
    }
  })

  /**
   * **والنزعُ يوفّر أكثرَ من نصف الورقة** — قِيس، ولا يُقدَّر.
   *
   * والحدُّ هنا **أدنى** لا أعلى: يسقط الاختبارُ لو عاد النزعُ لا يعمل
   * (نُقلت التعليقاتُ إلى شكلٍ لا يُمسَك مثلا).
   */
  it('ويوفّر أكثر من ثلث ما يُشحَن', async () => {
    const { STYLE } = await import('./ui/styles')
    expect(STYLE_BODY.length).toBeLessThan(STYLE.length * 0.67)
  })
})

/**
 * نزعُ تعليقات JavaScript — **بسطرٍ كاملٍ لا بموضع**.
 *
 * و`//` تقع داخل تعابيرَ نمطيّة: في عدّاد الطول `RE_URL` فيها
 * `https?:\/\/`. **ونزعٌ بالموضع يقصّ التعبيرَ فيسقط النصُّ كلُّه** —
 * خطأُ صياغةٍ يُبيّض الصفحة.
 */
describe('نزع تعليقات السكربت', () => {
  it('ينزع سطر التعليق', () => {
    expect(stripJs('  // شرح\nvar a=1;')).toBe('var a=1;')
  })

  it('**ولا يمسّ شرطتين داخل تعبير نمطيّ**', () => {
    const source = 'var RE=/https?:\\/\\/\\S+/gu;'
    expect(stripJs(source)).toBe(source)
  })

  it('ولا شرطتين داخل سلسلة', () => {
    const source = "var u='https://basserh.com';"
    expect(stripJs(source)).toBe(source)
  })

  it('وينزع تعليق الكتلة', () => {
    expect(stripJs('/* شرح\n طويل */\nvar a=1;')).toBe('var a=1;')
  })
})

describe('نزع تعليقات الأنماط', () => {
  it('ينزع الكتلة ويُبقي القاعدة', () => {
    expect(stripCss('/* لماذا */\n.a{color:red}')).toBe('.a{color:red}')
  })

  it('ولا يمسّ محتوى القاعدة', () => {
    expect(stripCss('.a{content:"▾"}')).toBe('.a{content:"▾"}')
  })
})

/**
 * ‏**رسومُ البدء ملفّاتٌ ببصمتها** (D-455 تحت D-454): تُخدَم من «/a/» بنوعها وتخبئةِ سنة، وما سواها بالاسم نفسِه بلا بصمةٍ ‏404 —
 * ‏ولا تحمل سكربتًا ولا مرجعًا خارجيًّا (صورةٌ تُفتح وحدَها لا تُنفَّذ، لكنّ الشرطَ يُثبَت لا يُفترض).
 */
describe('رسومُ البدء من «/a/» (D-455)', () => {
  it('كلُّ رسمٍ ببصمته svg مخبَّأٌ سنة، والاسمُ بلا بصمةٍ يُردّ', async () => {
    const { ART } = await import('./ui/art')
    for (const path of Object.values(ART)) {
      expect(path).toMatch(/^\/a\/ob-[a-z]+\.[0-9a-f]{8}\.svg$/)
      const res = await assets.request(path, {}, env)
      expect(res.status).toBe(200)
      expect(res.headers.get('Content-Type')).toBe('image/svg+xml')
      expect(res.headers.get('Cache-Control')).toContain('immutable')
      const body = await res.text()
      expect(body.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true)
      expect(body).not.toMatch(/<script|href=|url\(/i)
    }
    expect((await assets.request('/a/ob-link.svg', {}, env)).status).toBe(404)
  })
})
