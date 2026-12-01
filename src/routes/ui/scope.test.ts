/** مبدّلُ العميل (D-482): مساحاتُ العمل كلُّها و«كل العملاء» لمن له أكثرُ من عميل، ولا مبدّلَ ولا بابَ وكالةٍ لمن له واحد. */
import { describe, expect, it } from 'vitest'
import { initials, scopeLine, scopeMenu, titled, type Scope } from './scope'
import { railHtml } from './rail'
import type { OrgRow } from '../../lib/tenancy'

const org = (id: string, name: string): OrgRow => ({ id, name, kind: 'team', brands: 1, brandName: null, brandLogoUrl: null, brandWhatsapp: null })
const two: Scope = { orgs: [org('org_a', 'مطعم الريف'), org('org_b', 'مقهى النخلة')], active: 'org_a', next: '/panel/feed' }
const one: Scope = { orgs: [org('org_a', 'مطعم الريف')], active: 'org_a', next: '/panel/feed' }

describe('مبدّلُ العميل (D-482)', () => {
  it('عميلان: المبدّلُ يذكرهما و«كل العملاء»، بصورةٍ من حرفين، وعلى الهاتف كذلك', () => {
    const menu = scopeMenu(two)
    expect(menu).toContain('مطعم الريف')
    expect(menu).toContain('مقهى النخلة')
    expect(menu).toContain('href="/panel/agency"')
    expect(menu).toContain('كل العملاء')
    expect(menu).toContain('class="scope-av"')
    expect(menu).toMatch(/aria-current="true" data-ws="org_a"/)
    expect(menu).toContain('action="/panel/orgs/switch"')
    const line = scopeLine(two).join('')
    expect(line).toContain('مقهى النخلة')
    expect(line).toContain('href="/panel/agency"')
  })

  it('عميلٌ واحد: لا مبدّلَ ولا بابَ وكالةٍ في الأقسام', () => {
    expect(scopeMenu(one)).toBe('')
    expect(scopeLine(one)).toEqual([])
    expect(railHtml({ inPanel: false, scope: one })).not.toContain('/panel/agency')
    expect(railHtml({ inPanel: false, scope: two })).toContain('href="/panel/agency" data-nav="agency"')
  })

  it('العنوانُ يحمل اسمَ العميل، والحرفان من الاسم', () => {
    expect(titled('جدول النشر', two)).toBe('جدول النشر · مطعم الريف')
    expect(initials('مطعم الريف')).toBe('ما')
  })

  it('«المزيد» أعمالٌ وحدَها: لا سمةَ ولا كثافةَ فيه', () => {
    const more = /<details class="more-sheet">[^]*?<\/details>/.exec(railHtml({ inPanel: false, scope: two }))?.[0] ?? ''
    expect(more).not.toBe('')
    expect(more).not.toMatch(/theme|density|السمة|الكثافة|حجم الخطّ/)
  })
})
