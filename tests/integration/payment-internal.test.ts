import { beforeEach, describe, expect, it } from 'vitest'
import { facilities, userProfiles } from '@/db'
import type { DB } from '@/db/client'
import type { AccessContext, Permission } from '@/domain/access'
import { ForbiddenError, NotFoundError } from '@/domain/errors'
import { getApprovals } from '@/modules/approvals'
import { addFinanceCashEntry, getFinanceCash } from '@/modules/cashbook/server/finance-cash/service'
import '@/modules/registrations'
import { payRequest } from '@/modules/payments/server/requests/pay'
import {
  createRequest,
  deleteRequest,
  getRequest,
  listRequests,
  updateRequest,
} from '@/modules/payments/server/requests/service'
import { getRequestFormData } from '@/modules/payments/server/requests/sources'
import type { StorageAdapter } from '@/modules/platform'
import { createTestDb } from '../helpers/db'
import { enrolPayApprover, PAY_APPROVER } from '../helpers/approvers'
import { approvePayment } from '../helpers/payment-approval'

const storage = { delete: async () => {} } as unknown as StorageAdapter

describe('phiếu nội bộ (quyền Tài chính nội bộ)', () => {
  let db: DB,
    a = '',
    line: Record<string, unknown> = {}
  let boss: AccessContext, sender: AccessContext, approver: AccessContext, payer: AccessContext
  let insiderPayer: AccessContext

  async function user(name: string, permissions: Permission[]): Promise<AccessContext> {
    const userId = crypto.randomUUID()
    const email = `${userId}@test.invalid`
    await db.insert(userProfiles).values({ id: userId, email, fullName: name })
    return enrolPayApprover<AccessContext>(db, {
      userId,
      email,
      fullName: name,
      permissions: new Set(permissions),
      facilityIds: new Set([a]),
      facilityCount: 1,
      isAdmin: false,
    })
  }

  beforeEach(async () => {
    db = await createTestDb()
    ;[{ id: a }] = await db.insert(facilities).values({ code: 'TD', name: 'Thảo Điền' }).returning()
    line = { type: 'manual_other', facilityId: a, title: 'Lương tháng 12', amount: 900_000, payee }
    boss = await enrolPayApprover(db, { ...(await user('Quản trị', [])), isAdmin: true })
    sender = await user('An', ['payment_requests'])
    approver = await user('Bình', [PAY_APPROVER])
    payer = await user('Chi', ['payment_requests.pay', 'cashbook', 'finance_cash'])
    insiderPayer = await user('Chi nội bộ', [
      'payment_requests.pay',
      'cashbook',
      'payment_requests.internal',
      'finance_cash',
    ])
  })

  const payee = { name: 'Nhân viên A', bankName: 'MB', bankAccount: '0123456789', bankAccountName: 'NGUYEN VAN A' }
  const make = (ctx: AccessContext, internal?: boolean) =>
    createRequest(db, ctx, { lines: [line], ...(internal === undefined ? {} : { internal }) })

  it('chỉ người có quyền Tài chính nội bộ (hoặc quản trị) mới đánh dấu được phiếu nội bộ', async () => {
    await expect(make(sender, true)).rejects.toThrow(ForbiddenError)
    const insider = await user('Lập nội bộ', ['payment_requests', 'payment_requests.internal'])
    const { id } = await make(insider, true)
    expect(((await getRequest(db, boss, id)).data as { internal?: boolean }).internal).toBe(true)
    const adminOne = await make(boss, true)
    expect(adminOne.id).toBeTruthy()
  })

  it('biểu mẫu chỉ cho đánh dấu nội bộ khi có quyền', async () => {
    expect((await getRequestFormData(db, sender)).canInternal).toBe(false)
    const insider = await user('Lập nội bộ', ['payment_requests', 'payment_requests.internal'])
    expect((await getRequestFormData(db, insider)).canInternal).toBe(true)
  })

  it('người chỉ xem phiếu không thấy phiếu nội bộ; người đứng tên duyệt mở và duyệt được', async () => {
    const { id } = await make(boss, true)
    const viewer = await user('Chỉ xem', ['payment_requests:view'])
    expect((await listRequests(db, viewer)).map((r) => r.id)).not.toContain(id)
    await expect(getRequest(db, viewer, id)).rejects.toThrow(NotFoundError)

    // Người duyệt không có quyền Đề nghị chi: không nằm trong danh sách, mở từ trang Duyệt.
    expect(await listRequests(db, approver)).toEqual([])
    expect((await getRequest(db, approver, id)).approvalId).toBeTruthy()
    expect((await getApprovals(db, approver)).todo.find((i) => i.recordId === id)).toMatchObject({
      action: 'approve',
      tag: 'Nội bộ',
    })
    await approvePayment(db, approver, id)
  })

  it('phiếu thường không đổi: người duyệt vẫn duyệt được', async () => {
    const { id } = await make(sender)
    await approvePayment(db, approver, id)
    expect((await getRequest(db, sender, id)).workflowState).toBe('approved')
  })

  const paid = async (id: string) => {
    await addFinanceCashEntry(db, insiderPayer, {
      kind: 'topup',
      amount: 5_000_000,
      occurredOn: '2026-12-20',
      note: 'Nạp',
    })
    await payRequest(db, insiderPayer, { id, revision: 1, paidOn: '2026-12-20', expenseMethod: 'cash' })
  }

  it('chỉ có Chi tiền thì không thấy phiếu nội bộ; thêm Tài chính nội bộ mới chi được, sổ quỹ không lộ', async () => {
    const { id } = await make(boss, true)
    await approvePayment(db, boss, id)
    expect((await listRequests(db, payer)).map((r) => r.id)).not.toContain(id)
    await expect(
      payRequest(db, payer, { id, revision: 1, paidOn: '2026-12-20', expenseMethod: 'cash' }),
    ).rejects.toThrow(NotFoundError)

    await paid(id)
    const notes = (await getFinanceCash(db, payer)).rows.map((r) => r.note)
    expect(notes).toContain('Phiếu nội bộ')
    expect(notes.join(' ')).not.toContain('Lương tháng 12')
    expect(notes.join(' ')).not.toContain('Nhân viên A')
  })

  it('người chỉ có Chi tiền không xoá được phiếu đã chi', async () => {
    const { id } = await make(sender)
    await approvePayment(db, approver, id)
    await paid(id)
    expect((await getRequest(db, payer, id)).allowed).toMatchObject({ remove: false, managePaid: true })
    await expect(deleteRequest(db, payer, storage, id)).rejects.toThrow(ForbiddenError)
    expect((await getRequest(db, insiderPayer, id)).allowed.remove).toBe(true)
  })

  it('phiếu nội bộ: người lập mất quyền Tài chính nội bộ thì không xem, sửa hay xoá được nữa', async () => {
    const insider = await user('Lập nội bộ', ['payment_requests', 'payment_requests.internal'])
    const { id } = await make(insider, true)
    expect(await getRequest(db, insider, id)).toBeTruthy()
    const demoted: AccessContext = { ...insider, permissions: new Set<Permission>(['payment_requests']) }
    await expect(getRequest(db, demoted, id)).rejects.toThrow(NotFoundError)
    await expect(updateRequest(db, demoted, { id, revision: 1, lines: [line] })).rejects.toThrow(NotFoundError)
    // Không nhắc tới dấu nội bộ khi sửa thì giữ nguyên.
    await updateRequest(db, insider, { id, revision: 1, lines: [line] })
    expect(((await getRequest(db, boss, id)).data as { internal?: boolean }).internal).toBe(true)
  })
})
