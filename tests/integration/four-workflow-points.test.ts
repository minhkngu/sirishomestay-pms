import '@/modules/registrations'
import { beforeEach, describe, expect, it } from 'vitest'
import { eq } from 'drizzle-orm'
import {
  facilities,
  invoiceLines,
  leases,
  purchases,
  recordApprovals,
  rooms,
  tenants,
  userProfiles,
  workflowRules,
} from '@/db'
import type { DB } from '@/db/client'
import type { AccessContext, Permission } from '@/domain/access'
import { createDrafts, updateLines } from '@/modules/leasing/server/invoices/service'
import { decideApproval } from '@/modules/platform'
import { createPurchase } from '@/modules/purchasing'
import { updatePurchase } from '@/modules/purchasing/server/purchases/service'
import { createTestDb } from '../helpers/db'

describe('các nút duyệt kiểu enter_table: điều chỉnh hoá đơn, lô mua mới', () => {
  let db: DB, facilityId: string, staff: AccessContext, boss: AccessContext

  async function user(fullName: string, permissions: Permission[]): Promise<AccessContext> {
    const userId = crypto.randomUUID()
    const email = `${userId}@test.invalid`
    await db.insert(userProfiles).values({ id: userId, email, fullName })
    return {
      userId,
      email,
      fullName,
      permissions: new Set(permissions),
      facilityIds: new Set([facilityId]),
      isAdmin: false,
    }
  }

  beforeEach(async () => {
    db = await createTestDb()
    facilityId = (await db.insert(facilities).values({ code: 'TD', name: 'Thảo Điền' }).returning())[0].id
    const all: Permission[] = ['invoices', 'purchasing', 'hr_staff', 'hr_payroll', 'payment_requests.pay']
    staff = await user('Nhân viên', all)
    boss = await user('Người duyệt', all)
    // Ghi sau khi duyệt đọc lại quyền người gửi từ DB.
    await db.update(userProfiles).set({ isAdmin: true }).where(eq(userProfiles.id, staff.userId))
  })

  const rule = (tableKey: string, actionKey: string, effectType: 'enter_table' | 'unlock_action', minAmount = 0) =>
    db.insert(workflowRules).values({
      tableKey,
      actionKey,
      effectType,
      stepName: 'Duyệt',
      minAmount,
      approverUserIds: [boss.userId],
    })
  const requests = () => db.select().from(recordApprovals)
  const approveOnly = async () => {
    const [request] = (await requests()).filter((r) => r.status === 'pending')
    await decideApproval(db, boss, { id: request.id, approve: true })
  }

  describe('lô mua mới', () => {
    const input = () => ({ name: 'Máy giặt', facilityId, quantity: 2, expectedPrice: 9_000_000 })

    it('chưa duyệt thì chưa có lô; duyệt xong hệ thống tự tạo', async () => {
      await rule('purchasing', 'create', 'enter_table')
      await expect(createPurchase(db, staff, input())).rejects.toThrow('Đã gửi duyệt')
      await expect(createPurchase(db, staff, input())).rejects.toThrow('đang chờ')
      expect(await db.select().from(purchases)).toHaveLength(0)
      await approveOnly()
      const [lot] = await db.select().from(purchases)
      expect(lot).toMatchObject({ name: 'Máy giặt', quantity: 2, createdBy: staff.userId })
    })

    it('tăng giá lên mức phải duyệt thì bị chặn', async () => {
      await rule('purchasing', 'create', 'enter_table', 10_000_000)
      const { purchaseId } = await createPurchase(db, staff, input())
      await expect(updatePurchase(db, staff, purchaseId, { quantity: 2, expectedPrice: 12_000_000 })).rejects.toThrow(
        'phải duyệt',
      )
    })
  })

  it('khoản giảm giá chỉ vào hoá đơn sau khi duyệt', async () => {
    const [room] = await db.insert(rooms).values({ facilityId, code: '301' }).returning()
    const [tenant] = await db
      .insert(tenants)
      .values({
        kind: 'vietnamese',
        homeFacilityId: facilityId,
        fullName: 'Khách',
        phone: '+84901234567',
        idNumber: '012345678901',
      })
      .returning()
    await db.insert(leases).values({
      code: 'HD1',
      roomId: room.id,
      tenantId: tenant.id,
      startDate: '2026-01-01',
      endDate: '2027-12-31',
      monthlyRent: 9000000,
      depositAmount: 9000000,
    })
    const invoiceId = (await createDrafts(db, staff, { facilityId, period: '2026-12' }))[0].id
    const lines = () => db.select().from(invoiceLines).where(eq(invoiceLines.invoiceId, invoiceId))
    const before = await lines()
    await rule('invoices', 'adjust', 'enter_table')
    const discount = {
      type: 'adjustment',
      description: 'Giảm giá tháng này',
      quantity: 1,
      unitPrice: -500_000,
      meta: { kind: 'discount' },
    }
    await expect(updateLines(db, staff, invoiceId, [...before, discount])).rejects.toThrow('Đã gửi duyệt')
    expect(await lines()).toHaveLength(before.length)
    await approveOnly()
    const after = await lines()
    expect(after).toHaveLength(before.length + 1)
    expect(after.find((l) => l.type === 'adjustment')?.amount).toBe(-500_000)
    // Lưu lại nguyên khoản đã duyệt thì không hỏi nữa.
    await updateLines(db, staff, invoiceId, after)
    expect(await requests()).toHaveLength(1)
  })
})
