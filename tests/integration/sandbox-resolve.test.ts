import { describe, it, expect, beforeEach } from 'vitest'
import { eq } from 'drizzle-orm'
import { facilities, userProfiles, userRoles } from '@/db'
import type { DB } from '@/db/client'
import type { AccessContext } from '@/domain/access'
import { can } from '@/domain/access'
import { resolveSandbox } from '@/modules/platform'
import { encodeSandboxCookie } from '@/modules/platform/server/sandbox/state'
import { createXrayStore, withXray } from '@/modules/platform/server/sandbox/xray'
import { createTestDb } from '../helpers/db'
import { setGate } from '../helpers/approvers'
import { createRoleWith, grantPermissions, saveRolePermissions } from '../../scripts/seed/grant'

describe('resolveSandbox', () => {
  let db: DB
  const adminId = crypto.randomUUID()
  const lanId = crypto.randomUUID()
  const lockedId = crypto.randomUUID()
  let admin: AccessContext
  const cookieOf = (targetUserId: string, extra: object = {}) => encodeSandboxCookie({ v: 1, targetUserId, ...extra })

  beforeEach(async () => {
    db = await createTestDb()
    await db.insert(userProfiles).values([
      { id: adminId, email: 'admin@x.com', fullName: 'Admin', isAdmin: true },
      { id: lanId, email: 'lan@x.com', fullName: 'Lan' },
      { id: lockedId, email: 'locked@x.com', fullName: 'Bị khoá', isActive: false },
    ])
    await grantPermissions(db, lanId, ['payment_requests'])
    await setGate(db, 'payment_requests.pay', { approverUserIds: [lanId] })
    admin = {
      userId: adminId,
      email: 'admin@x.com',
      fullName: 'Admin',
      permissions: new Set(),
      facilityIds: new Set(),
      isAdmin: true,
    }
  })

  it('admin thật với cookie hợp lệ ra ngữ cảnh của tài khoản đích', async () => {
    const ctx = await resolveSandbox(db, admin, cookieOf(lanId))
    expect(ctx?.userId).toBe(lanId)
    expect(ctx?.isAdmin).toBe(false)
    // Đứng tên duyệt đề nghị chi trên quy trình không sinh thêm mã quyền.
    expect([...(ctx?.permissions ?? [])].sort()).toEqual(['payment_requests'])
    expect(ctx?.sandbox).toEqual({ realUserId: adminId, realName: 'Admin' })
  })

  it('chỉnh tạm trong cookie được áp dụng', async () => {
    const ctx = await resolveSandbox(db, admin, cookieOf(lanId, { permissions: ['customers'] }))
    expect([...(ctx?.permissions ?? [])]).toEqual(['customers'])
  })

  it('người thật không phải admin thì trả null dù cookie hợp lệ', async () => {
    expect(await resolveSandbox(db, { ...admin, isAdmin: false }, cookieOf(lanId))).toBeNull()
  })

  it('đích bị khoá trả null', async () => {
    expect(await resolveSandbox(db, admin, cookieOf(lockedId))).toBeNull()
  })

  it('đích không tồn tại trả null', async () => {
    expect(await resolveSandbox(db, admin, cookieOf(crypto.randomUUID()))).toBeNull()
  })

  it('đích là chính admin trả null', async () => {
    expect(await resolveSandbox(db, admin, cookieOf(adminId))).toBeNull()
  })

  it('cookie hỏng hoặc không có cookie trả null', async () => {
    expect(await resolveSandbox(db, admin, 'khong-phai-json')).toBeNull()
    expect(await resolveSandbox(db, admin, undefined)).toBeNull()
  })

  it('quyền của đích gồm cả vai trò sống và hiện nguồn cấp từng quyền', async () => {
    const roleId = await createRoleWith(db, 'Kế toán', ['payment_requests', 'cashbook'])
    await db.insert(userRoles).values({ userId: lanId, roleId })
    const ctx = await resolveSandbox(db, admin, cookieOf(lanId))
    expect([...(ctx?.permissions ?? [])].sort()).toEqual(['cashbook', 'payment_requests'])
    expect(ctx?.permissionSources?.get('payment_requests')).toHaveLength(2)
    expect(ctx?.permissionSources?.get('payment_requests')).toContain('Vai trò Kế toán')
    expect(ctx?.permissionSources?.get('cashbook')).toEqual(['Vai trò Kế toán'])
    // Sửa vai trò rồi vào lại: thấy ngay quyền mới
    await saveRolePermissions(db, roleId, ['cashbook'])
    const after = await resolveSandbox(db, admin, cookieOf(lanId))
    expect(after?.permissionSources?.get('payment_requests')).toEqual([expect.stringMatching(/^Vai trò Riêng: /)])
  })

  it('chỉnh tạm quyền thì bỏ nguồn cấp thật để không hiện sai', async () => {
    const ctx = await resolveSandbox(db, admin, cookieOf(lanId, { permissions: ['customers'] }))
    expect(ctx?.permissionSources).toBeUndefined()
  })

  it('tất cả cơ sở của đích lấy cả toà mở sau; chỉnh tạm danh sách cơ sở thì thôi phạm vi tất cả', async () => {
    const [a] = await db.insert(facilities).values({ code: 'TD', name: 'Thảo Điền' }).returning()
    await db.update(userProfiles).set({ allFacilities: true }).where(eq(userProfiles.id, lanId))
    const [b] = await db.insert(facilities).values({ code: 'BT', name: 'Bình Thạnh' }).returning()
    const real = await resolveSandbox(db, admin, cookieOf(lanId))
    expect(real?.allFacilities).toBe(true)
    expect([...(real?.facilityIds ?? [])].sort()).toEqual([a.id, b.id].sort())
    const narrowed = await resolveSandbox(db, admin, cookieOf(lanId, { facilityIds: [a.id] }))
    expect(narrowed?.allFacilities).toBe(false)
    expect([...(narrowed?.facilityIds ?? [])]).toEqual([a.id])
  })

  it('hai vai trò cùng cấp một quyền: gỡ vai trò A vẫn thấy nguồn B, và Soi quyền ghi đúng nguồn', async () => {
    const a = { id: await createRoleWith(db, 'Soi A', ['invoices']) }
    const b = { id: await createRoleWith(db, 'Soi B', ['invoices']) }
    await db.insert(userRoles).values([
      { userId: lanId, roleId: a!.id },
      { userId: lanId, roleId: b!.id },
    ])
    await db.delete(userRoles).where(eq(userRoles.roleId, a!.id))
    const target = await resolveSandbox(db, admin, cookieOf(lanId))
    const store = createXrayStore()
    can(withXray(target!, store, 'lan-1'), 'invoices')
    can(withXray(target!, store, 'lan-2'), 'invoices')
    expect(store.list(`${adminId}:${lanId}`)).toMatchObject([
      { permission: 'invoices', allowed: true, sources: ['Vai trò Soi B'], count: 2, runId: 'lan-2' },
    ])
  })
})
