import '@/modules/registrations'
import { beforeEach, describe, expect, it } from 'vitest'
import { eq } from 'drizzle-orm'
import { facilities, invoices, leases, recordApprovals, rooms, tenants, userProfiles } from '@/db'
import type { DB } from '@/db/client'
import type { AccessContext } from '@/domain/access'
import { getApprovals } from '@/modules/approvals'
import { decideApproval } from '@/modules/platform'
import { approveInvoice, createDrafts } from '@/modules/leasing/server/invoices/service'
import { setGate } from '../helpers/approvers'
import { createTestDb } from '../helpers/db'

describe('duyệt hoá đơn qua quy trình', () => {
  let db: DB, invoiceId: string, staff: AccessContext, boss: AccessContext

  beforeEach(async () => {
    db = await createTestDb()
    const [facility] = await db.insert(facilities).values({ code: 'TD', name: 'Thảo Điền' }).returning()
    const user = async (fullName: string): Promise<AccessContext> => {
      const userId = crypto.randomUUID()
      const email = `${userId}@test.invalid`
      await db.insert(userProfiles).values({ id: userId, email, fullName })
      return {
        userId,
        email,
        fullName,
        permissions: new Set(['invoices']),
        facilityIds: new Set([facility.id]),
        isAdmin: false,
      }
    }
    staff = await user('Nhân viên')
    boss = await user('Người duyệt')
    const [room] = await db.insert(rooms).values({ facilityId: facility.id, code: '301' }).returning()
    const [tenant] = await db
      .insert(tenants)
      .values({
        kind: 'vietnamese',
        homeFacilityId: facility.id,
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
    invoiceId = (await createDrafts(db, staff, { facilityId: facility.id, period: '2026-12' }))[0].id
    await setGate(db, 'invoices.approve', { mode: 'always', approverUserIds: [boss.userId] })
  })

  const status = async () => (await db.select().from(invoices).where(eq(invoices.id, invoiceId)))[0].status
  const requests = () => db.select().from(recordApprovals).where(eq(recordApprovals.recordId, invoiceId))

  it('người khác bấm Duyệt thì gửi đơn; duyệt xong bấm lại mới duyệt được hoá đơn', async () => {
    await expect(approveInvoice(db, staff, invoiceId, {})).rejects.toThrow('Đã gửi duyệt')
    expect(await status()).toBe('draft')
    const [request] = await requests()
    await decideApproval(db, boss, { id: request.id, approve: true })
    await approveInvoice(db, staff, invoiceId, {})
    expect(await status()).toBe('approved')
  })

  it('người duyệt bấm Duyệt là duyệt luôn, đóng cả đơn đang chờ', async () => {
    await expect(approveInvoice(db, staff, invoiceId, {})).rejects.toThrow('Đã gửi duyệt')
    await approveInvoice(db, boss, invoiceId, {})
    expect(await status()).toBe('approved')
    expect((await requests()).map((r) => r.status)).toEqual(['approved'])
  })

  it('trang Duyệt chỉ có đơn đã gửi: nháp chưa gửi duyệt ở mục Hoá đơn', async () => {
    const waiting = async () => (await getApprovals(db, boss)).todo.filter((i) => i.kind === 'invoice')
    expect(await waiting()).toEqual([])
    await expect(approveInvoice(db, staff, invoiceId, {})).rejects.toThrow('Đã gửi duyệt')
    expect((await waiting()).map((i) => i.recordId)).toEqual([invoiceId])
  })
})
