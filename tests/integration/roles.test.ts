import { beforeEach, describe, expect, it } from 'vitest'
import { eq } from 'drizzle-orm'
import { roles, userProfiles } from '@/db'
import type { DB } from '@/db/client'
import type { AccessContext, Permission } from '@/domain/access'
import { ValidationError } from '@/domain/errors'
import { loadAccessContext } from '@/modules/platform/server/load-context'
import { createRole, deleteRole, listRoles, updateRole } from '@/modules/users/server/roles/service'
import { listUsers } from '@/modules/users/server/users/queries'
import { saveUserAccess } from '@/modules/users/server/users/service'
import { saveRolePermissions } from '../../scripts/seed/grant'
import { createTestDb } from '../helpers/db'

const admin = (userId: string): AccessContext => ({
  userId,
  email: 'a@x.com',
  fullName: 'A',
  permissions: new Set<Permission>(),
  facilityIds: new Set(),
  isAdmin: true,
})

describe('vai trò', () => {
  let db: DB
  let adminId: string
  let staffId: string

  beforeEach(async () => {
    db = await createTestDb()
    adminId = crypto.randomUUID()
    staffId = crypto.randomUUID()
    await db.insert(userProfiles).values([
      { id: adminId, email: 'admin@x.com', fullName: 'Admin', isAdmin: true },
      { id: staffId, email: 'staff@x.com', fullName: 'Staff' },
    ])
  })

  const effective = async (userId: string) => [...((await loadAccessContext(db, userId))?.permissions ?? [])].sort()
  const role = async (name: string, permissions: Permission[]) => {
    const { id } = await createRole(db, admin(adminId), { name })
    await saveRolePermissions(db, id, permissions)
    return id
  }
  const input = { fullName: 'Staff', facilityIds: [], isActive: true }

  it('vai trò mới chưa có quyền; đổi bảng quyền thì người mang đổi theo ngay', async () => {
    const ctx = admin(adminId)
    const { id } = await createRole(db, ctx, { name: 'Kế toán' })
    await saveUserAccess(db, ctx, staffId, { ...input, roleIds: [id] })
    expect(await effective(staffId)).toEqual([])
    await saveRolePermissions(db, id, ['invoices', 'cashbook'])
    expect(await effective(staffId)).toEqual(['cashbook', 'invoices'])
    expect((await listUsers(db, ctx)).find((u) => u.id === staffId)).toMatchObject({ roleName: 'Kế toán' })
    expect((await listRoles(db, ctx)).find((r) => r.id === id)?.userCount).toBe(1)
  })

  it('người có hai vai trò cùng cấp một quyền: gỡ một vai trò vẫn còn nguồn từ vai trò kia', async () => {
    const ctx = admin(adminId)
    const a = await role('A', ['invoices', 'cashbook'])
    const b = await role('B', ['invoices'])
    await saveUserAccess(db, ctx, staffId, { ...input, roleIds: [a, b] })
    const both = await loadAccessContext(db, staffId)
    expect(both?.permissionSources?.get('invoices')).toEqual(['Vai trò A', 'Vai trò B'])
    await saveUserAccess(db, ctx, staffId, { ...input, roleIds: [b] })
    const onlyB = await loadAccessContext(db, staffId)
    expect([...(onlyB?.permissions ?? [])]).toEqual(['invoices'])
    expect(onlyB?.permissionSources?.get('invoices')).toEqual(['Vai trò B'])
  })

  it('người không phải quản trị viên phải có ít nhất một vai trò', async () => {
    await expect(saveUserAccess(db, admin(adminId), staffId, { ...input, roleIds: [] })).rejects.toThrow(
      ValidationError,
    )
  })

  it('vai trò còn người mang thì không xoá được, hết người mang thì xoá được', async () => {
    const ctx = admin(adminId)
    const id = await role('Kế toán', ['invoices'])
    const other = await role('Khác', ['meters'])
    await saveUserAccess(db, ctx, staffId, { ...input, roleIds: [id] })
    await expect(deleteRole(db, ctx, id)).rejects.toThrow(/Còn 1 người/)
    await saveUserAccess(db, ctx, staffId, { ...input, roleIds: [other] })
    await deleteRole(db, ctx, id)
    expect((await listRoles(db, ctx)).some((r) => r.id === id)).toBe(false)
  })

  it('tất cả cơ sở được lưu thành cờ, không lưu danh sách cơ sở lẻ', async () => {
    const ctx = admin(adminId)
    const id = await role('Kế toán', ['invoices'])
    await saveUserAccess(db, ctx, staffId, { ...input, allFacilities: true, roleIds: [id] })
    const [p] = await db.select().from(userProfiles).where(eq(userProfiles.id, staffId))
    expect(p.allFacilities).toBe(true)
    expect((await listUsers(db, ctx)).find((u) => u.id === staffId)).toMatchObject({
      allFacilities: true,
      facilityNames: ['Tất cả cơ sở'],
    })
  })

  it('vai trò Admin không sửa, không xoá; chọn nó thì phải bật admin', async () => {
    const ctx = admin(adminId)
    const adminRole = (await listRoles(db, ctx)).find((r) => r.isSystem)!
    await expect(deleteRole(db, ctx, adminRole.id)).rejects.toThrow(ValidationError)
    await expect(updateRole(db, ctx, adminRole.id, { name: 'X' })).rejects.toThrow(ValidationError)
    await expect(saveUserAccess(db, ctx, staffId, { ...input, roleIds: [adminRole.id] })).rejects.toThrow(
      ValidationError,
    )
  })

  it('tên vai trò trùng báo lỗi ở ô name', async () => {
    const ctx = admin(adminId)
    await createRole(db, ctx, { name: 'Kế toán' })
    await expect(createRole(db, ctx, { name: 'kế toán' })).rejects.toMatchObject({
      fieldErrors: { name: expect.any(String) },
    })
    expect((await db.select().from(roles).where(eq(roles.name, 'Kế toán'))).length).toBe(1)
  })
})
