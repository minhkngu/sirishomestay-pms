import '@/modules/registrations'
import { beforeEach, describe, expect, it } from 'vitest'
import { eq } from 'drizzle-orm'
import { facilities, paymentRequests, recordApprovals, userProfiles, workflowRules } from '@/db'
import type { DB } from '@/db/client'
import type { AccessContext, Permission } from '@/domain/access'
import { adjustRequestLine } from '@/modules/payments/server/requests/adjust'
import { payRequest } from '@/modules/payments/server/requests/pay'
import { createRequest, getRequest, listRequests, updateRequest } from '@/modules/payments/server/requests/service'
import { decideApproval, listFiles } from '@/modules/platform'
import { createTestDb } from '../helpers/db'
import { enrolPayApprover, PAY_APPROVER } from '../helpers/approvers'
import { approvePayment, rejectPayment } from '../helpers/payment-approval'

describe('đề nghị chi: hai trạng thái tiền, duyệt nằm trên quy trình', () => {
  let db: DB, facilityId: string
  let sender: AccessContext, first: AccessContext, second: AccessContext, payer: AccessContext

  async function user(name: string, permissions: Permission[]): Promise<AccessContext> {
    const userId = crypto.randomUUID()
    const email = `${userId}@test.invalid`
    await db.insert(userProfiles).values({ id: userId, email, fullName: name })
    return {
      userId,
      email,
      fullName: name,
      permissions: new Set(permissions),
      facilityIds: new Set([facilityId]),
      isAdmin: false,
    }
  }

  beforeEach(async () => {
    db = await createTestDb()
    facilityId = (await db.insert(facilities).values({ code: 'TD', name: 'Thảo Điền' }).returning())[0].id
    sender = await user('An', ['payment_requests'])
    // Người duyệt không có quyền nào ở Đề nghị chi: chỉ đứng tên trên quy tắc.
    first = await enrolPayApprover(db, await user('Bình', [PAY_APPROVER]))
    second = await user('Cường', [])
    payer = await user('Dũng', ['payment_requests.pay', 'cashbook'])
  })

  const lines = (amount = 850000) => [
    {
      type: 'manual_repair',
      facilityId,
      title: 'Sửa máy lạnh',
      amount,
      payee: { name: 'Anh Năm', bankName: 'MB', bankAccount: '0123456789', bankAccountName: 'NGUYEN VAN NAM' },
    },
  ]
  const create = () => createRequest(db, sender, { lines: lines() })
  const paying = (id: string, revision = 1) => ({ id, revision, paidOn: '2026-11-20', expenseMethod: 'transfer' })
  const status = async (id: string) =>
    (await db.select().from(paymentRequests).where(eq(paymentRequests.id, id)))[0].status
  const steps = (id: string) => db.select().from(recordApprovals).where(eq(recordApprovals.recordId, id))
  const listed = async (ctx: AccessContext) => (await listRequests(db, ctx))[0]
  const setRule = (values: Partial<typeof workflowRules.$inferInsert>) =>
    db.update(workflowRules).set(values).where(eq(workflowRules.tableKey, 'payment_requests'))

  it('tắt quy tắc ở /workflows: lập phiếu xong chi được ngay', async () => {
    await setRule({ enabled: false })
    const { id } = await create()
    expect(await steps(id)).toEqual([])
    expect(await listed(payer)).toMatchObject({ status: 'open', workflowState: 'none', allowed: { pay: true } })
    await payRequest(db, payer, paying(id))
    expect(await status(id)).toBe('paid')
  })

  it('hai bước: còn bước chờ thì chưa chi được, duyệt đủ mới mở nút chi', async () => {
    await db.insert(workflowRules).values({
      tableKey: 'payment_requests',
      actionKey: 'pay',
      effectType: 'unlock_action',
      stepOrder: 2,
      stepName: 'Giám đốc',
      approverUserIds: [second.userId],
    })
    const { id } = await create()
    await approvePayment(db, first, id)
    await expect(approvePayment(db, first, id)).rejects.toThrow()
    await expect(payRequest(db, payer, paying(id))).rejects.toThrow('Đang chờ duyệt bước "Giám đốc"')
    expect(await listed(payer)).toMatchObject({
      status: 'open',
      workflowState: 'pending',
      stepName: 'Giám đốc',
      allowed: { pay: false },
    })
    expect((await getRequest(db, sender, id)).steps.map((s) => s.status)).toEqual(['approved', 'pending'])
    await approvePayment(db, second, id)
    expect(await status(id)).toBe('open')
    expect(await listed(payer)).toMatchObject({ workflowState: 'approved', allowed: { pay: true } })
    await payRequest(db, payer, paying(id))
    expect(await status(id)).toBe('paid')
  })

  it('bị từ chối: phiếu vẫn Chờ chi, lý do đọc từ quy trình; sửa thì chạy lại từ bước một', async () => {
    const { id } = await create()
    await rejectPayment(db, first, id, 'Thiếu báo giá')
    expect(await status(id)).toBe('open')
    await expect(payRequest(db, payer, paying(id))).rejects.toThrow('từ chối')
    expect(await listed(sender)).toMatchObject({
      workflowState: 'rejected',
      rejectReason: 'Thiếu báo giá',
      allowed: { edit: true, pay: false },
    })
    await updateRequest(db, sender, { lines: lines(900000), id, revision: 1 })
    expect(await listed(sender)).toMatchObject({ workflowState: 'pending', rejectReason: '', amount: 900000 })
  })

  it('sửa phiếu cho đến khi không quy tắc nào khớp thì đơn chờ bị huỷ, chi được ngay', async () => {
    await setRule({ minAmount: 800000 })
    const { id } = await create()
    await updateRequest(db, sender, { lines: lines(500000), id, revision: 1 })
    expect((await steps(id)).map((s) => s.status)).toEqual(['cancelled'])
    expect(await listed(payer)).toMatchObject({ workflowState: 'none', allowed: { pay: true } })
  })

  it('người duyệt được phân công mở được phiếu, thấy số tài khoản, ảnh và nút duyệt', async () => {
    const { id } = await create()
    const seen = await getRequest(db, first, id)
    expect(seen.data.lines[0].payee.bankAccount).toBe('0123456789')
    expect(seen.approvalId).toBeTruthy()
    expect(seen.allowed).toMatchObject({ adjust: true, pay: false, edit: false })
    await expect(listFiles(db, first, 'payment_request', id)).resolves.toEqual([])
    // Người không đứng tên trên quy trình thì không thấy phiếu của người khác.
    await expect(getRequest(db, second, id)).rejects.toThrow('Không tìm thấy phiếu')
  })

  it('số tiền vừa được chỉnh thì người còn xem số cũ không duyệt được', async () => {
    const { id } = await create()
    const before = await getRequest(db, first, id)
    await adjustRequestLine(db, first, { id, revision: 1, index: 0, amount: 800000, reason: 'Bớt công' })
    const decision = { id: before.approvalId, approve: true }
    await expect(decideApproval(db, first, { ...decision, amount: before.amount })).rejects.toThrow('vừa được chỉnh')
    await decideApproval(db, first, { ...decision, amount: 800000 })
    expect(await listed(payer)).toMatchObject({ workflowState: 'approved', amount: 800000 })
  })
})
