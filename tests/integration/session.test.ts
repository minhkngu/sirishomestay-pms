import { describe, it, expect, beforeAll } from 'vitest'
import { eq } from 'drizzle-orm'
import { facilities, userProfiles, userFacilities } from '@/db'
import { isActiveUser, loadAccessContext } from '@/modules/platform'
import { loadAccessContexts } from '@/modules/platform/server/load-context'
import { createTestDb } from '../helpers/db'
import type { DB } from '@/db/client'
import { grantPermissions } from '../../scripts/seed/grant'

describe('loadAccessContext', () => {
  let db: DB
  const uid = crypto.randomUUID()
  beforeAll(async () => {
    db = await createTestDb()
    const [fa] = await db.insert(facilities).values({ code: 'A', name: 'A' }).returning()
    const [fb] = await db.insert(facilities).values({ code: 'B', name: 'B' }).returning()
    await db.insert(userProfiles).values({ id: uid, email: 'u@x.com', fullName: 'Người Dùng' })
    await db.insert(userFacilities).values([
      { userId: uid, facilityId: fa.id },
      { userId: uid, facilityId: fb.id },
    ])
    await grantPermissions(db, uid, ['invoices', 'meters'])
  })

  it('trả đúng tập quyền và cơ sở', async () => {
    const ctx = await loadAccessContext(db, uid)
    expect(ctx).not.toBeNull()
    expect(ctx!.fullName).toBe('Người Dùng')
    expect([...ctx!.permissions].sort()).toEqual(['invoices', 'meters'])
    expect(ctx!.facilityIds.size).toBe(2)
    expect(ctx!.isAdmin).toBe(false)
  })
  it('quyền cài đặt không cấp quyền quản trị', async () => {
    await grantPermissions(db, uid, ['settings'])
    expect((await loadAccessContext(db, uid))!.isAdmin).toBe(false)
  })
  it('quản trị viên không cần quyền lẻ', async () => {
    const id = crypto.randomUUID()
    await db.insert(userProfiles).values({ id, email: 'admin@x.com', fullName: 'Admin', isAdmin: true })
    expect(await loadAccessContext(db, id)).toMatchObject({ isAdmin: true, permissions: new Set() })
  })
  it('nạp theo lô cho cùng kết quả từng người, bỏ người bị khoá hoặc không có hồ sơ', async () => {
    const boss = crypto.randomUUID()
    const locked = crypto.randomUUID()
    await db.insert(userProfiles).values([
      { id: boss, email: 'boss@x.com', fullName: 'Sếp', isAdmin: true, allFacilities: true },
      { id: locked, email: 'khoa@x.com', fullName: 'Đã khoá', isActive: false },
    ])
    const batch = await loadAccessContexts(db, [uid, boss, locked, crypto.randomUUID()])
    expect([...batch.keys()].sort()).toEqual([uid, boss].sort())
    for (const id of [uid, boss]) expect(batch.get(id)).toEqual(await loadAccessContext(db, id))
    expect(batch.get(boss)!.facilityIds.size).toBe(2)
    expect(await isActiveUser(db, uid)).toBe(true)
    expect(await isActiveUser(db, locked)).toBe(false)
  })
  it('null khi tài khoản bị khoá', async () => {
    await db.update(userProfiles).set({ isActive: false }).where(eq(userProfiles.id, uid))
    expect(await loadAccessContext(db, uid)).toBeNull()
  })
  it('null khi không có profile', async () => {
    expect(await loadAccessContext(db, crypto.randomUUID())).toBeNull()
  })
})
