/** القمعُ وشريطُ الأسبوع في الرسم (D-194). */
import { describe, expect, it } from 'vitest'
import { activityCard, homeTop, planCard } from './home'
import { setupHref, viewChannels } from '../../../lib/channels'
import type { HomeFacts } from '../../../lib/home'

const NOW = new Date('2026-10-04T12:00:00Z')
const facts = (over: Partial<HomeFacts> = {}): HomeFacts => ({
  channels: viewChannels([], () => true), counts: { perPlatform: {}, publishedWeek: 0 }, paused: false,
  sources: { total: 2, analyzed: 2 }, withoutImage: 0, withImage: 0, openSuggestions: 0,
  firsts: { waiting: null, unscheduled: null, withoutImage: null }, pulses: [], blocker: null, zone: null, ...over,
})

describe('لوحة القيادة (D-194)', () => {
  it('رحلةُ المنشور سبعُ مراحلَ على خطٍّ عموديّ، لكلٍّ دائرةُ حالٍ واسمٌ وعدد — بلا أشرطة (D-381 · SPEC-v1 §6.1)', () => {
    const html = homeTop(facts({ sources: { total: 4, analyzed: 4 } }), NOW)
    const ol = html.slice(html.indexOf('<ol class="jsteps">'), html.indexOf('</ol>', html.indexOf('<ol class="jsteps">')))
    expect(ol.match(/class="js-dot"/g)).toHaveLength(7)
    expect(ol.match(/class="js-n num"/g)).toHaveLength(7)
    expect(html).not.toContain('fn-bar')
    expect(html).not.toContain('--w:')
    // ‏ومرحلةٌ «تامّة» لم يمرّ بها شيء لا تلبس «تامّة»
    for (const li of ol.split('<li').slice(1)) {
      if (/class="js-n num">0</.test(li)) expect(li).not.toContain('data-state="done"')
    }
    // ‏والرحلةُ في العمود الأضيق بعد الأسبوع
    expect(html.indexOf('class="home-main"')).toBeLessThan(html.indexOf('<ol class="jsteps">'))
    expect(html.indexOf('<ol class="wk">')).toBeLessThan(html.indexOf('<ol class="jsteps">'))
  })
  it('شريط الأسبوع سبعة أيّام أوّلُها «اليوم»، ونقطة لكلّ منشور في يومه بتوقيت المالك', () => {
    const html = homeTop(facts({
      zone: 'Asia/Riyadh',
      scheduled: [
        { platform: 'linkedin', at: '2026-10-04 20:00:00' },
        { platform: 'x', at: '2026-10-04 22:30:00' }, // ‏01:30 بتوقيت الرياض: الغد لا اليوم
        { platform: 'x', at: '2026-09-30 10:00:00' }, // ‏مضى: لا يُعدّ
      ],
    }), NOW)
    const wk = html.slice(html.indexOf('<ol class="wk">'), html.indexOf('class="hint wk-hint"'))
    const days = wk.split(/<li(?=[ >])(?! class)/).slice(1).filter((x) => !x.startsWith('><bdi'))
    expect(days).toHaveLength(7)
    expect(wk).toContain('<li data-today><details class="wk-day" name="wk"><summary><span class="wk-d">اليوم</span>')
    expect(days[0]).toContain('data-pf="linkedin"')
    expect(days[0]).not.toContain('data-pf="x"')
    expect(days[1]).toContain('data-pf="x"')
    expect(html).toContain('2 تنتظر موعد نشرها')
    // ‏ويومٌ فيه منشوراتٌ يُفتح بقائمته (D-381)، واليومُ منها في خانته المميَّزة — لا صندوقَ «يُنشر اليوم» ثانيًا تحته (§6.1.5)
    expect(days[1]).toContain('<details class="wk-day" name="wk"><summary>')
    expect(days[0]).toContain('<ol class="td-list wk-pop">')
    expect(days[0]).toContain('LinkedIn')
    expect(html).not.toContain('يُنشر اليوم')
  })
  it('وأسبوع فارغ يقول ما يفعله المالك', () => {
    expect(homeTop(facts(), NOW)).toContain('لا شيء ينتظر موعد نشره في الأيّام السبعة')
  })
  it('التحيّة بساعة المالك، والأرقام الأربعة من العدّ المجمَّع (D-265)', () => {
    const html = homeTop(facts({ zone: 'Asia/Riyadh', counts: { perPlatform: {
      x: { draft: 3, approved: 0, queued: 2, published: 5, failed: 1, recentFailed: 1, nextAt: null } }, publishedWeek: 4 } }), NOW)
    // ‏‏D-355: التحيّةُ في رأس الرئيسيّة
    expect(html).toContain('<h1 class="hello m-0">نهارك سعيد<span class="vh"> — الرئيسيّة</span></h1>')
    expect(html.match(/class="hs-n num">(\d+)</g)!.map((m) => m.replace(/\D/g, ''))).toEqual(['2', '4', '1'])
  })
  it('أعمدة الأيّام من تواريخ الكتابة الحقيقيّة، وبلا شيء رسمٌ فارغ لا أعمدة مسطّحة', () => {
    // ‏والبطاقةُ في «الكلفة وما وقع» المطويّة منذ D-309، لا في رأس الرئيسيّة
    expect(homeTop(facts(), NOW)).not.toContain('ما كُتب في أسبوعين')
    expect(activityCard(facts(), NOW)).toContain('لا منشورات في أسبوعين')
    const html = activityCard(facts({ written: ['2026-10-04 08:00:00', '2026-10-04 09:00:00', '2026-10-01 09:00:00'] }), NOW)
    expect(html.match(/class="db-bar/g)).toHaveLength(14)
    // ‏وعددُ اليوم مكتوبٌ فوق عموده (آخرُ الصفّ) لا في «<title>» يظهر بالفأرة وحدها (مراجعة D-323)، ويقرؤه قارئُ الشاشة من الجدول
    expect(html).not.toContain('<title>')
    expect(html).toMatch(/<li><span style="[^"]*">2<\/span><\/li><\/ol>/)
    expect(html).toContain('<th scope="row">اليوم</th><td>2</td>')
    expect(html).toContain('والمجموع 3')
    expect(html).toContain('<div class="vh"><table>')
  })
})

describe('«يُنشر اليوم» (D-267 · EASE د)', () => {
  it('ما يخرج قبل منتصف ليل المالك، بساعته ومنصّته ومرتّبًا', () => {
    const html = homeTop(facts({
      zone: 'Asia/Riyadh',
      scheduled: [
        { platform: 'x', at: '2026-10-04 18:00:00' },
        { platform: 'linkedin', at: '2026-10-04 14:00:00' },
        { platform: 'x', at: '2026-10-04 22:30:00' }, // ‏01:30 بتوقيت الرياض: الغد
      ],
    }), NOW)
    // ‏في خانة اليوم المميَّزة (§6.1.5): أوّلُ قائمةٍ في الشريط
    const td = html.slice(html.indexOf('<ol class="td-list wk-pop">'), html.indexOf('</ol>', html.indexOf('<ol class="td-list wk-pop">')))
    expect(td.match(/<li>/g)).toHaveLength(2)
    expect(td.indexOf('LinkedIn')).toBeLessThan(td.indexOf('X'))
  })
  it('ويومٌ فارغٌ يقول ذلك', () => {
    const html = homeTop(facts(), NOW)
    const today = html.slice(html.indexOf('<li data-today>'), html.indexOf('</li>', html.indexOf('<li data-today>')))
    expect(today).toContain('aria-label="لا منشور"')
    expect(today).not.toContain('<details')
  })
})

describe('البدءُ الموجَّه في الرئيسيّة (D-455، بدل قائمة D-326)', () => {
  const zero = (over: Partial<HomeFacts> = {}): HomeFacts => facts({ channels: viewChannels([], () => false), sources: { total: 0, analyzed: 0 }, planSet: false, ...over })
  const linked = viewChannels([{ id: 'a1', platform: 'linkedin', kind: 'member', displayName: 'عمر', status: 'active',
    createdAt: '2026-09-01 00:00:00', expiresAt: '2026-11-01 00:00:00' }], () => true)
  const card = (html: string): string => html.slice(html.indexOf('id="first-run"'), html.indexOf('</ol>', html.indexOf('id="first-run"')))
  it('رئيسيّةٌ خالية: سطحُ تهيئةٍ بتدرّجٍ وحلقة 0/3، وزرُّ «اربط» الأوّليّ الواحدُ إلى مساعد أوّل منصّة، والبقيّةُ روابط', () => {
    const html = homeTop(zero(), NOW)
    const box = card(html)
    expect(box).toContain('data-surface="onboard"')
    expect(box).toContain('class="ob-top ob-grad m-guide"')
    expect(box).toMatch(/<svg class="ob-ring"[^>]*role="img" aria-label="تمّت 0 من 3"/)
    expect(html).toMatch(/data-fr-count>الخطوة <span class="ob-count">1<\/span> من 3: اربط قناة</)
    expect(box.match(/btn-primary/g)?.length).toBe(1)
    for (const p of ['linkedin', 'x', 'instagram']) expect(html).toContain(`href="${setupHref(p)}"`)
    // ‏‏ورسومُ الخطوات ملفّاتٌ من «/a/» ببصمتها، بلا نصٍّ بديل (زخرف) — والمعنى في النصّ بجانبها
    for (const k of ['link', 'approve', 'plan']) expect(box).toMatch(new RegExp(`<img class="ob-art" src="/a/ob-${k}\\.[0-9a-f]{8}\\.svg" alt=""`))
    // ‏‏و«خطوتُك التالية» لا تكرّر فعلَ الخطوة، ولا صندوقَ «لا شيء ينتظرك» تحت ثلاث خطواتٍ تنتظر
    expect(html).not.toContain('خطوتُك التالية')
    expect(html).not.toContain('لا شيء ينتظرك')
  })
  it('والمؤشّراتُ مخفيّةٌ حتّى تتوفّر بيانات: لا أرقامَ أربعة ولا قمعَ ولا أسبوعَ فارغًا', () => {
    const html = homeTop(zero(), NOW)
    expect(html).not.toContain('class="hstats"')
    expect(html).not.toContain('class="jsteps"')
    expect(html).not.toContain('هذا الأسبوع')
    expect(html).not.toContain('hello-status')
  })
  it('منصّةٌ ضُبط تطبيقُها تُربط من البطاقة مباشرةً', () => {
    expect(homeTop(zero({ channels: viewChannels([], (n) => n.startsWith('TIKTOK')) }), NOW)).toContain('href="/oauth/tiktok/start"')
  })
  it('حسابٌ مربوطٌ ولم يُكتب شيء: «الخطوة 2 من 3» وبابُ الفكرة', () => {
    const html = homeTop(zero({ channels: linked }), NOW)
    expect(html).toMatch(/data-fr-count>الخطوة <span class="ob-count n2">2<\/span> من 3: اكتب أوّل منشور ووافق عليه</)
    expect(html).toContain('aria-label="تمّت 1 من 3"')
    expect(html).toContain('href="/panel#idea"')
  })
  it('مسوّدةٌ تنتظر: الخطوةُ «اعتمد أوّل منشور» وزرُّها إلى المسوّدة', () => {
    const html = homeTop(zero({ channels: linked, counts: { perPlatform: { linkedin: { draft: 2, approved: 0, queued: 0, published: 0, failed: 0, nextAt: null } }, publishedWeek: 0 },
      firsts: { waiting: 'p1', unscheduled: null, withoutImage: null } }), NOW)
    expect(html).toMatch(/data-fr-count>الخطوة <span class="ob-count n2">2<\/span> من 3: وافق على أوّل منشور</)
    expect(html).toContain('href="#d-p1"')
  })
  it('بعد أوّل اعتماد: لحظةُ «سيُنشر غدًا … على LinkedIn» بحركة celebrate، والخطوةُ الثالثة خطّةُ الشهر', () => {
    const at = new Date(NOW.getTime() + 86_400_000).toISOString().slice(0, 10) + ' 06:00:00'
    const html = homeTop(zero({ channels: linked, zone: 'Asia/Riyadh', scheduled: [{ platform: 'linkedin', at }],
      counts: { perPlatform: { linkedin: { draft: 0, approved: 0, queued: 1, published: 0, failed: 0, nextAt: null } }, publishedWeek: 0 } }), NOW)
    expect(html).toMatch(/<div class="card card-alert ob-win m-celebrate mt-3" data-tone="ok" role="status">/)
    expect(html).toMatch(/سيُنشر <bdi>غدًا 9:00 ص<\/bdi> على <bdi>LinkedIn<\/bdi>/)
    expect(html).toMatch(/data-fr-count>الخطوة <span class="ob-count n3">3<\/span> من 3: ضع خطّة الشهر</)
    expect(html).toContain('href="/panel/new"')
  })
  it('معتمَدٌ بلا موعد: اللحظةُ لا تعِد بموعد', () => {
    const html = homeTop(zero({ channels: linked, scheduled: [],
      counts: { perPlatform: { linkedin: { draft: 0, approved: 1, queued: 0, published: 0, failed: 0, nextAt: null } }, publishedWeek: 0 } }), NOW)
    expect(html).toContain('وافقتَ عليه ولم يُحدَّد موعدُه بعد')
    expect(html).not.toContain('سيُنشر')
  })
  it('واكتمالُ البدء (اعتمادٌ وخطّة) أو أوّلُ نشرٍ يُخفي البطاقة', () => {
    expect(homeTop(zero({ channels: linked, planSet: true, counts: { perPlatform: { linkedin: { draft: 0, approved: 1, queued: 0, published: 0, failed: 0, nextAt: null } }, publishedWeek: 0 } }), NOW)).not.toContain('id="first-run"')
    const html = homeTop(facts({ counts: { perPlatform: { x: { draft: 0, approved: 0, queued: 0, published: 1, failed: 0, nextAt: null } }, publishedWeek: 1 } }), NOW)
    expect(html).not.toContain('id="first-run"')
  })
})

describe('بابُ الكتابة في سطر التحيّة (D-326 · «أنشئ من كلّ مكان»)', () => {
  it('ما يُمرَّر بابًا يُرسَم في سطر التحيّة نفسِه، قبل «خطوتُك التالية»', () => {
    const html = homeTop(facts(), NOW, '', '', '<details data-home-new></details>')
    const hello = html.indexOf('class="hello')
    expect(html.indexOf('data-home-new')).toBeGreaterThan(hello)
    // ‏‏وما بعدها «خطوتُك التالية» — أو البدءُ الموجَّه الذي يحملها (D-455)
    const after = html.includes('خطوتُك التالية') ? 'خطوتُك التالية' : 'id="first-run"'
    expect(html.indexOf('data-home-new')).toBeLessThan(html.indexOf(after))
  })
  it('وكذلك حين تكون التحيّةُ سطرًا وحدَها (الشريطُ يقول المنصّةَ المنقطعة)', () => {
    const html = homeTop(facts({ channels: viewChannels([{ id: 'a1', platform: 'linkedin', kind: 'member', displayName: 'عمر', status: 'needs_reauth',
      createdAt: '2026-09-01 00:00:00', expiresAt: null }], () => true) }), NOW, '', '', '<details data-home-new></details>')
    // ‏والتنبيهُ أعلى الصفحة يقولها بزرّه (§4.4)، فلا صفَّ «خطوتُك التالية» لها في «ما ينتظرك»
    expect(html).not.toContain('class="todo-next"')
    expect(html).not.toContain('href="/oauth/linkedin/start"')
    expect(html).toContain('data-home-new')
  })
  it('سطرُ حالٍ واحد تحت التحيّة، ثمّ «ما ينتظرك» أوّلَ البطاقات، وخطوتُك التالية أوّلُ صفوفها بزرٍّ أوّليٍّ واحد (D-381)', () => {
    const html = homeTop(facts({ counts: { perPlatform: { x: { draft: 2, approved: 0, queued: 0, published: 1, failed: 0, nextAt: null } }, publishedWeek: 1 } }), NOW,
      '', '', '', { rows: '<li>بند</li>', tools: '<a class="btn btn-secondary btn-sm" href="#sources">مراجعة المصادر</a>' })
    expect(html).toMatch(/<p class="hello-status m-0"><a href="#desk">عندك <b class="num">2<\/b> منشورات تنتظر موافقتك<\/a> · <b class="num">0<\/b> تنتظر موعد نشرها هذا الأسبوع<\/p>/)
    // ‏‏وبلا منشورٍ ينتظر فالصفوفُ في «إعداد ناقص» وحدها (D-468)
    const box = html.slice(html.indexOf('id="hs-t"'), html.indexOf('class="hstats"'))
    // ‏‏وخطوتُك التالية سطرٌ تحت التحيّة بزرٍّ أوّليٍّ واحد، لا صفًّا في «تحسينات اختياريّة» (ux-start)
    expect(html.indexOf('class="home-next')).toBeLessThan(html.indexOf('id="hs-t"'))
    expect(box).toContain('<li>بند</li>')
    expect(box).not.toMatch(/btn-primary/)
    expect(box).toContain('مراجعة المصادر')
    expect(html).not.toContain('id="hw-t"')
    expect(html.indexOf('id="hs-t"')).toBeLessThan(html.indexOf('class="hstats"'))
  })
  it('طابورُ القرار أوّلُ «بانتظار قرارك» بعدّادٍ واحد، والصيانةُ بعد صفّين تحت «و N غيرُها» (D-431 · D-451)', () => {
    const busy = facts({ counts: { perPlatform: { x: { draft: 2, approved: 0, queued: 0, published: 1, failed: 0, nextAt: null } }, publishedWeek: 1 } })
    const html = homeTop(busy, NOW, '<div class="desk" id="desk"><span hidden data-desk-n>1</span></div>', '', '', { rows: '<li>أ</li><li>ب</li>', tools: '', rest: ['<li>ج</li>', '<li>د</li>'] })
    // ‏‏الطابورُ في «بانتظار قرارك» بعدّادِ منشوراته، والصيانةُ في «إعداد ناقص» بعدّادها: خطوتُك التالية وصفّان ومطويّان (D-468 يحلّ محلّ عدّاد D-451 الواحد)
    expect(html.indexOf('id="desk"')).toBeGreaterThan(html.indexOf('id="hw-t"'))
    expect(html.indexOf('id="desk"')).toBeLessThan(html.indexOf('<li>أ</li>'))
    expect(html).toContain('<h2 id="hw-t">بانتظار قرارك</h2><div class="grow"></div><span class="count" data-decide-n>1</span>')
    expect(html).toContain('<h2 id="hs-t" class="m-0">تحسينات اختياريّة (4)</h2>')
    expect(html).toContain('<summary><span>و2 غيرُها</span></summary>')
    expect(html.indexOf('<li>ج</li>')).toBeGreaterThan(html.indexOf('<details class="fold">'))
  })
  it('ومعتمَدةٌ بلا موعدٍ ولا مسوّدة: الطابورُ أوّلًا وسطرُ الحال يعدّها ويربطها (D-432)', () => {
    const none = facts({ counts: { perPlatform: { x: { draft: 0, approved: 2, queued: 0, published: 1, failed: 0, nextAt: null } }, publishedWeek: 1 } })
    const html = homeTop(none, NOW, '<div class="desk" id="desk"><span hidden data-desk-n>2</span></div>', '', '', { rows: '<li>أ</li>', tools: '' })
    expect(html.indexOf('id="desk"')).toBeGreaterThan(html.indexOf('id="hw-t"'))
    expect(html).toContain('<a href="#desk">عندك <b class="num">2</b> منشورات تنتظر موافقتك</a>')
  })
  it('ولا شيء ينتظر: حالٌ فارغةٌ إيجابيّة لا قائمةٌ خالية', () => {
    const linked = viewChannels([{ id: 'a1', platform: 'linkedin', kind: 'member', displayName: 'عمر', status: 'active',
      createdAt: '2026-09-01 00:00:00', expiresAt: '2026-12-01 00:00:00' }], () => true)
    const html = homeTop(facts({ channels: linked, counts: { perPlatform: { x: { draft: 0, approved: 0, queued: 0, published: 1, failed: 0, nextAt: null } }, publishedWeek: 1 } }), NOW)
    expect(html).toContain('لا شيء ينتظرك الآن')
    expect(html).not.toContain('class="todo')
  })
  it('والصفرُ في صفّ الأرقام بسطرٍ يقول ما يعنيه', () => {
    const html = homeTop(facts({ counts: { perPlatform: { x: { draft: 0, approved: 0, queued: 0, published: 1, failed: 0, nextAt: null } }, publishedWeek: 1 } }), NOW)
    expect(html.match(/class="hs-z"/g)).toHaveLength(2)
    expect(html).toContain('لا فشل هذا الأسبوع')
  })
})

describe('«خطّةُ أسبوع» انقضى أسبوعُها (D-381 · SPEC-v1 §6.1)', () => {
  const plan = (week: string) => ({ week, span: 'week', version: 1, lockedAt: null,
    plan: { items: [{ day: week, time: '09:00', platform: 'x', angle: 'زاوية' }] } }) as never
  it('وسمُ «خطّة منتهية» وزرٌّ أوّليٌّ واحد إلى بناء خطّة الأسبوع الحاليّ، بلا «تابع الكتابة» ولا أقربِ منشوراتٍ مضت', () => {
    const html = planCard(plan('2026-09-20'), { written: 0, ready: 0, pending: 0 }, NOW, null)
    expect(html).toContain('<span class="st warn">خطّة منتهية</span>')
    // ‏ومن الباب الواحد (D-387)
    expect(html).toContain('<a class="btn btn-primary" href="/panel/new">أنشئ خطّة الأسبوع الحاليّ</a>')
    expect(html).not.toContain('تابع الكتابة')
    expect(html).not.toContain('class="hp-next"')
    expect(html.match(/btn-primary/g)).toHaveLength(1)
    expect(html).toContain('<b>0</b> من 1 وافقتَ عليها')
  })
  it('وخطّةُ الأسبوع الجاري بلا وسم، وزرُّها يتبع حالَها', () => {
    const html = planCard(plan('2026-10-04'), { written: 0, ready: 0, pending: 0 }, NOW, null)
    expect(html).not.toContain('خطّة منتهية')
    expect(html).toContain('تابع الكتابة')
  })
})

describe('عدّادٌ واحدٌ لـ«بانتظار قرارك» (D-452)', () => {
  const r = (id: string, status: string, scheduledAt: string | null = null) =>
    ({ id, status, scheduledAt }) as unknown as import('../../../lib/draft/store').DraftRow
  it('البطاقةُ والرافدةُ تقرآن `decisionCount` نفسَه، وصفوفُ الصيانة لا تُعَدّ', async () => {
    const { decisionCount } = await import('./desk')
    const { railHtml } = await import('../rail')
    const n = decisionCount([r('a', 'draft'), r('b', 'failed'), r('c', 'approved'), r('d', 'approved', '2026-10-16 09:00:00'), r('e', 'published')], 1)
    expect(n).toBe(4)
    const maint = ['<li>أ</li>', '<li>ب</li>', '<li>ج</li>', '<li>د</li>']
    // ‏‏وعدّادُ البطاقة هو `decisionCount` نفسُه (D-469)، وما ليس في الطابور يُسمّى تحته
    const card = homeTop(facts({ sources: { total: 4, analyzed: 4 } }), NOW, '<div class="desk" id="desk"><span hidden data-desk-n>3</span></div>', '', '', { rows: maint.slice(0, 2).join(''), rest: maint.slice(2), tools: '', decisions: n, packageAwaiting: 1 })
    expect(/id="hw-t">بانتظار قرارك<\/h2><div class="grow"><\/div><span class="count" data-decide-n>(\d+)</.exec(card)?.[1]).toBe('4')
    expect(card).toContain('<a class="tap" href="/panel/package"><b class="num">1</b> في حزمة المحتوى</a>')
    const rail = railHtml({ inPanel: true, counts: { overview: n } })
    expect(rail).toMatch(/aria-label="[^"]*الرئيسيّة 4"/)
  })
})

describe('بطاقتا القرار والإعداد (D-468)', () => {
  const desk = (n: number) => `<div class="desk" id="desk"><span hidden data-desk-n>${n}</span><ul class="desk-list">${'<li>p</li>'.repeat(n)}</ul></div>`
  const setupRows = '<li><span class="dot warn"></span><span>اربط Drive</span></li><li><span class="dot warn"></span><span>أضف صورة</span></li>'
  it('عدّادُ «بانتظار قرارك» عددُ المنشورات فيها لا الصيانة، والصيانةُ في «إعداد ناقص»', () => {
    const html = homeTop(facts(), NOW, desk(3), '', '', { rows: setupRows, tools: '', decisions: 3 })
    const card = html.slice(html.indexOf('class="card home-waiting"'), html.indexOf('class="card home-setup"'))
    expect(card).toContain('<span class="count" data-decide-n>3</span>')
    expect(card).not.toContain('اربط Drive')
    const setup = html.slice(html.indexOf('class="card home-setup"'))
    // ‏‏مطويّةٌ ما لم يكن فيها خطر (ux-start)
    expect(setup).toContain('<details class="fold"><summary><h2 id="hs-t" class="m-0">تحسينات اختياريّة (2)</h2>')
    expect(setup).toContain('todo-compact')
    expect(setup).toContain('اربط Drive')
    expect(html).not.toContain('مسح Drive الآن')
    expect(html).not.toContain('مراجعة المصادر')
  })
})
