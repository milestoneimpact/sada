/** ‏هويّةُ الوكالة (D-478): الترحيل 0075 يضيف الأعمدةَ الثلاثة، والحفظُ يطهّرها. */
import { describe, expect, it } from 'vitest'
import { fakeDb } from '../test/fakes'
import { listOrgs, safeLogoUrl, setOrgBrand, whatsappDigits } from './tenancy'

describe('هويّةُ الوكالة (D-478)', () => {
  it('أعمدةُ orgs الجديدة تقبل الفراغ', () => {
    const db = fakeDb()
    const cols = db.raw.prepare('PRAGMA table_info(orgs)').all() as { name: string; notnull: number }[]
    for (const c of ['brand_name', 'brand_logo_url', 'brand_whatsapp']) {
      expect(cols.find((x) => x.name === c)?.notnull).toBe(0)
    }
  })

  it('الحفظُ يُبقي https وحده وأرقامَ واتساب، والفارغُ يعيد null', async () => {
    const db = fakeDb()
    const id = (db.raw.prepare('SELECT id FROM orgs LIMIT 1').get() as { id: string }).id
    await setOrgBrand(db, id, { name: ' رواء ', logo: 'http://x.example/l.png', whatsapp: '+966 (50) 123-4567' })
    const o = (await listOrgs(db)).find((r) => r.id === id)!
    expect(o.brandName).toBe('رواء')
    expect(o.brandLogoUrl).toBeNull()
    expect(o.brandWhatsapp).toBe('966501234567')
    await setOrgBrand(db, id, { name: '', logo: '', whatsapp: '' })
    expect((await listOrgs(db)).find((r) => r.id === id)?.brandName).toBeNull()
    expect(safeLogoUrl('https://a.example/l.png')).toBe('https://a.example/l.png')
    expect(whatsappDigits('12')).toBeNull()
  })
})
