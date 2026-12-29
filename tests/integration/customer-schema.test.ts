import { beforeEach, describe, expect, it } from 'vitest'
import { facilities, shortTermGuests, shortTermStays, tenants } from '@/db'
import { eq } from 'drizzle-orm'
import { createTestDb } from '../helpers/db'
import type { DB } from '@/db/client'

describe('hồ sơ khách dùng chung: ràng buộc dữ liệu', () => {
  let db: DB
  beforeEach(async () => {
    db = await createTestDb()
  })

  it('hồ sơ cần bổ sung chỉ cần họ tên; hồ sơ đủ vẫn bắt điện thoại và giấy tờ', async () => {
    const [needs] = await db
      .insert(tenants)
      .values({ kind: 'unclassified', profileStatus: 'needs_info', fullName: 'Khách chưa đủ' })
      .returning()
    expect(needs.profileStatus).toBe('needs_info')
    await expect(db.insert(tenants).values({ kind: 'unclassified', profileStatus: 'needs_info' })).rejects.toThrow()
    await expect(
      db.insert(tenants).values({ kind: 'foreign', profileStatus: 'complete', fullName: 'A', passportNumber: 'P1' }),
    ).rejects.toThrow()
    await expect(
      db.insert(tenants).values({ kind: 'foreign', profileStatus: 'needs_info', fullName: 'B' }),
    ).resolves.toBeDefined()
  })

  it('hai người dùng chung một số điện thoại', async () => {
    await db.insert(tenants).values({ kind: 'foreign', fullName: 'A', phone: '+84900000001', passportNumber: 'P1' })
    await expect(
      db.insert(tenants).values({ kind: 'foreign', fullName: 'B', phone: '+84900000001', passportNumber: 'P2' }),
    ).resolves.toBeDefined()
  })

  it('giấy tờ mạnh vẫn duy nhất theo loại', async () => {
    await db.insert(tenants).values({ kind: 'foreign', fullName: 'A', phone: '+84900000001', passportNumber: 'P1' })
    await expect(
      db.insert(tenants).values({ kind: 'foreign', fullName: 'B', phone: '+84900000002', passportNumber: 'P1' }),
    ).rejects.toThrow()
  })

  it('một khách chỉ vào một lượt một lần; dòng chưa nối không bị ràng buộc', async () => {
    const [fac] = await db.insert(facilities).values({ code: 'A', name: 'A' }).returning()
    const [stay] = await db
      .insert(shortTermStays)
      .values({ facilityId: fac.id, createdBy: crypto.randomUUID() })
      .returning()
    const [t] = await db
      .insert(tenants)
      .values({ kind: 'unclassified', profileStatus: 'needs_info', fullName: 'Khách' })
      .returning()
    await db.insert(shortTermGuests).values({ stayId: stay.id, fullName: 'Khách', tenantId: t.id })
    await expect(
      db.insert(shortTermGuests).values({ stayId: stay.id, fullName: 'Khách', tenantId: t.id }),
    ).rejects.toThrow()
    await db.insert(shortTermGuests).values({ stayId: stay.id, fullName: 'Chưa nối 1' })
    await db.insert(shortTermGuests).values({ stayId: stay.id, fullName: 'Chưa nối 2' })
    expect(await db.select({ id: shortTermGuests.id }).from(shortTermGuests)).toHaveLength(3)
  })

  describe('P02 · hàng chờ theo nguồn và dòng trùng trong lượt', () => {
    const mkStay = async () =>
      (await db.insert(shortTermStays).values({ createdBy: crypto.randomUUID() }).returning())[0]
    const mkGuest = async (stayId: string, over: Partial<typeof shortTermGuests.$inferInsert> = {}) =>
      (
        await db
          .insert(shortTermGuests)
          .values({ stayId, fullName: 'x', ...over })
          .returning()
      )[0]

    it('dòng trùng đã xác nhận trỏ dòng chính cùng lượt, không tự trỏ, không trỏ lượt khác, không mang mã khách', async () => {
      const s1 = await mkStay()
      const s2 = await mkStay()
      const main = await mkGuest(s1.id, { isPrimary: true })
      const other = await mkGuest(s2.id)
      const dup = await mkGuest(s1.id)
      const upd = (id: string, set: Partial<typeof shortTermGuests.$inferInsert>) =>
        db.update(shortTermGuests).set(set).where(eq(shortTermGuests.id, id))
      await expect(upd(dup.id, { linkState: 'duplicate_confirmed', duplicateOfGuestId: dup.id })).rejects.toThrow()
      await expect(upd(dup.id, { linkState: 'duplicate_confirmed', duplicateOfGuestId: other.id })).rejects.toThrow()
      await expect(upd(dup.id, { linkState: 'normal', duplicateOfGuestId: main.id })).rejects.toThrow()
      await expect(upd(dup.id, { linkState: 'duplicate_confirmed' })).rejects.toThrow()
      const [t] = await db
        .insert(tenants)
        .values({ kind: 'unclassified', profileStatus: 'needs_info', fullName: 'T' })
        .returning()
      await expect(
        upd(dup.id, { linkState: 'duplicate_confirmed', duplicateOfGuestId: main.id, tenantId: t.id }),
      ).rejects.toThrow()
      await expect(upd(dup.id, { linkState: 'pending', tenantId: t.id })).rejects.toThrow()
      await expect(
        upd(dup.id, { linkState: 'duplicate_confirmed', duplicateOfGuestId: main.id }),
      ).resolves.toBeDefined()
      await expect(upd(dup.id, { linkState: 'pending' })).rejects.toThrow()
    })

    it('dòng cũ chưa có liên kết vẫn đọc được với trạng thái mặc định', async () => {
      const stay = await mkStay()
      const g = await mkGuest(stay.id, { isPrimary: true, idNumber: 'AB1' })
      expect(g).toMatchObject({ linkState: 'normal', duplicateOfGuestId: null, tenantId: null, idNumber: 'AB1' })
    })
  })
})
