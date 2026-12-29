import { beforeEach, describe, expect, it } from 'vitest'
import {
  facilities,
  recordApprovals,
  shortTermCashCategories,
  shortTermCashTransactions,
  userProfiles,
  workflowRules,
} from '@/db'
import type { DB } from '@/db/client'
import type { AccessContext } from '@/domain/access'
import { decideApproval, requireEntry, requireWorkflow } from '@/modules/platform'
import '@/modules/registrations'
import { createTestDb } from '../helpers/db'

const person = (isAdmin: boolean): AccessContext => ({
  userId: crypto.randomUUID(),
  email: `${crypto.randomUUID()}@x.com`,
  fullName: isAdmin ? 'Quản trị' : 'Nhân viên',
  permissions: new Set(),
  facilityIds: new Set(),
  isAdmin,
})

describe('chốt duyệt trong service', () => {
  let db: DB
  let admin: AccessContext, staff: AccessContext
  const recordId = crypto.randomUUID()
  const rows = () => db.select().from(recordApprovals)
  const dispose = (title = 'Thanh lý máy', amount = 100) =>
    requireWorkflow(db, staff, { tableKey: 'assets', actionKey: 'dispose', recordId, amount, title })

  beforeEach(async () => {
    db = await createTestDb()
    await db.delete(workflowRules)
    admin = person(true)
    staff = person(false)
    await db
      .insert(userProfiles)
      .values([admin, staff].map((p) => ({ id: p.userId, email: p.email, fullName: p.fullName, isAdmin: p.isAdmin })))
  })

  const rule = (tableKey: string, actionKey: string, effectType: 'enter_table' | 'unlock_action') =>
    db.insert(workflowRules).values({ tableKey, actionKey, effectType, stepName: 'Duyệt' })

  it('không có quy tắc thì đi thẳng', async () => {
    await expect(dispose()).resolves.toBeUndefined()
    expect(await rows()).toEqual([])
  })

  it('có quy tắc thì gửi đơn, duyệt xong mới qua; đổi nội dung hoặc tăng tiền phải duyệt lại', async () => {
    await rule('assets', 'dispose', 'unlock_action')
    await expect(dispose()).rejects.toThrow(/Đã gửi duyệt/)
    await expect(dispose()).rejects.toThrow(/Đang chờ/)
    const [row] = await rows()
    await decideApproval(db, admin, { id: row.id, approve: true })
    await expect(dispose()).resolves.toBeUndefined()
    await expect(dispose('Thanh lý máy', 200)).rejects.toThrow(/Đã gửi duyệt/)
    await expect(dispose('Báo hỏng máy')).rejects.toThrow()
  })

  it('khoản chi tiền mặt chỉ vào sổ sau khi duyệt', async () => {
    await rule('operating_cash', 'spend_cash', 'enter_table')
    const [facility] = await db.insert(facilities).values({ code: 'A', name: 'Toà A' }).returning()
    const [category] = await db
      .insert(shortTermCashCategories)
      .values({ name: 'Vật tư test', direction: 'out' })
      .returning()
    const payload = {
      facilityId: facility.id,
      categoryId: category.id,
      kind: 'cash_out',
      amount: 50_000,
      occurredOn: '2026-12-01',
      note: 'Mua bóng đèn',
      fundStatus: 'in_fund',
      changeDueAmount: 0,
    }
    const send = () =>
      requireEntry(db, admin, {
        tableKey: 'operating_cash',
        actionKey: 'spend_cash',
        facilityId: facility.id,
        amount: payload.amount,
        title: payload.note,
        payload,
      })
    await expect(send()).rejects.toThrow(/Đã gửi duyệt/)
    await expect(send()).rejects.toThrow(/đang chờ/)
    expect(await db.select().from(shortTermCashTransactions)).toEqual([])
    const [row] = await rows()
    await decideApproval(db, admin, { id: row.id, approve: true })
    const [written] = await db.select().from(shortTermCashTransactions)
    expect([written.amount, written.recordedBy]).toEqual([50_000, admin.userId])
  })
})
