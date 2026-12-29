import { and, eq } from 'drizzle-orm'
import { advanceLimit } from '../payroll/service'
import { formatVND } from '@/domain/money'
import { hrSalaryAdvances } from '@/db'
import type { DB } from '@/db/client'
import { ForbiddenError, NotFoundError, type AccessContext, can, canView } from '@/domain/access'
import { todayVN } from '@/domain/dates'
import { ValidationError } from '@/domain/errors'
import { parseInput } from '@/lib/zod-errors'
import { lockPayroll } from '@/modules/hr-core'
import { getMyEmployeeId } from '@/modules/hr'
import {
  announceWorkflowStep,
  decideRecord,
  loadAccessContext,
  recordAudit,
  registerWorkflowHandler,
  submitApproval,
  withdrawRecord,
} from '@/modules/platform'
import { approvalOf, advanceNotice, notifyAdvanceApproved } from './notify'
import { advanceRejectSchema, advanceRequestSchema } from './schemas'
import { assertAdvanceAllocationUnrecorded, canPayAdvance } from './service'

export type AdvanceRow = typeof hrSalaryAdvances.$inferSelect

const POINT = ['hr_payroll', 'create_advance'] as const

const OPEN_MESSAGE = 'Bạn đang có một yêu cầu ứng lương chờ duyệt. Hãy rút hoặc chờ xử lý xong'
const DONE_MESSAGE = 'Yêu cầu đã được xử lý'

async function lockAdvance(tx: Pick<DB, 'select'>, id: string): Promise<AdvanceRow> {
  const [row] = await tx.select().from(hrSalaryAdvances).where(eq(hrSalaryAdvances.id, id)).for('update')
  if (!row) throw new NotFoundError()
  return row
}

/** Nhân viên gửi yêu cầu ứng lương của chính mình; mỗi người chỉ một yêu cầu chờ duyệt. */
export async function requestSalaryAdvance(
  db: DB,
  ctx: AccessContext,
  input: unknown,
  now: Date = new Date(),
): Promise<AdvanceRow> {
  const data = parseInput(advanceRequestSchema, input)
  const employeeId = await getMyEmployeeId(db, ctx)
  if (!employeeId) throw new ValidationError('Tài khoản chưa có hồ sơ nhân viên nên chưa gửi được yêu cầu ứng')
  if (data.paidOn < todayVN(now))
    throw new ValidationError('Ngày cần không được trước hôm nay', { paidOn: 'Ngày cần không được trước hôm nay' })
  let waiting: Awaited<ReturnType<typeof submitApproval>> = null
  const created = await db.transaction(async (tx) => {
    const [open] = await tx
      .select({ id: hrSalaryAdvances.id })
      .from(hrSalaryAdvances)
      .where(and(eq(hrSalaryAdvances.employeeId, employeeId), eq(hrSalaryAdvances.status, 'requested')))
    if (open) throw new ValidationError(OPEN_MESSAGE)
    // Chỉ mục duy nhất ở DB là lưới an toàn khi hai lần gửi đến cùng lúc (toActionResult đổi lỗi này thành cùng thông báo).
    const [row] = await tx
      .insert(hrSalaryAdvances)
      .values({
        employeeId,
        paidOn: data.paidOn,
        startMonth: data.paidOn.slice(0, 7),
        amount: data.amount,
        method: data.method,
        reason: data.reason,
        status: 'requested',
        createdBy: ctx.userId,
      })
      .returning()
    await recordAudit(tx, ctx, {
      action: 'create',
      entity: 'hr_advance',
      entityId: row.id,
      summary: 'Gửi yêu cầu ứng lương',
      after: row,
    })
    waiting = await submitApproval(tx, ctx, await approvalOf(tx, row))
    if (waiting) return row
    // Không cần duyệt thì vào thẳng chờ chi.
    await lockPayroll(tx, row.startMonth)
    await assertAdvanceAllocationUnrecorded(tx, employeeId, row.startMonth)
    const [ready] = await tx
      .update(hrSalaryAdvances)
      .set({ status: 'pending' })
      .where(eq(hrSalaryAdvances.id, row.id))
      .returning()
    return ready
  })
  const request = waiting as Awaited<ReturnType<typeof submitApproval>>
  if (request) await announceWorkflowStep(db, request.id)
  return created
}

/** Người gửi rút yêu cầu khi còn chờ duyệt. */
export async function cancelSalaryAdvanceRequest(db: DB, ctx: AccessContext, id: string): Promise<AdvanceRow> {
  const removed = await db.transaction(async (tx) => {
    const before = await lockAdvance(tx, id)
    if (before.createdBy !== ctx.userId) throw new ForbiddenError('Chỉ người gửi rút được yêu cầu')
    if (before.status !== 'requested') throw new ValidationError('Yêu cầu đã được xử lý, không rút được')
    return markCancelled(tx, ctx, before)
  })
  await withdrawRecord(db, ctx, ...POINT, id)
  return removed
}

async function markCancelled(tx: DB, ctx: AccessContext, before: AdvanceRow) {
  const [row] = await tx
    .update(hrSalaryAdvances)
    .set({ status: 'cancelled' })
    .where(eq(hrSalaryAdvances.id, before.id))
    .returning()
  await recordAudit(tx, ctx, {
    action: 'update',
    entity: 'hr_advance',
    entityId: before.id,
    summary: 'Rút yêu cầu ứng lương',
    before,
    after: row,
  })
  return row
}

/** Duyệt bước đang chờ; hết bước thì yêu cầu thành khoản ứng chờ chi, tính vào lương từ kỳ của ngày cần. */
export async function approveSalaryAdvance(db: DB, ctx: AccessContext, id: string): Promise<AdvanceRow> {
  await decideRecord(db, ctx, POINT, id, { approve: true }, 'Bạn không được duyệt yêu cầu này')
  return advanceOf(db, id)
}

async function markApproved(tx: DB, ctx: AccessContext, before: AdvanceRow) {
  // Khoản ứng vào kỳ đã ghi thực chi sẽ làm lệch phân bổ đã lưu, nên chặn như khi nhân sự ghi trực tiếp.
  await lockPayroll(tx, before.startMonth)
  await assertAdvanceAllocationUnrecorded(tx, before.employeeId, before.startMonth)
  const [row] = await tx
    .update(hrSalaryAdvances)
    .set({ status: 'pending', decidedBy: ctx.userId, decidedAt: new Date() })
    .where(eq(hrSalaryAdvances.id, before.id))
    .returning()
  await recordAudit(tx, ctx, {
    action: 'update',
    entity: 'hr_advance',
    entityId: before.id,
    summary: 'Duyệt yêu cầu ứng lương',
    before,
    after: row,
  })
  return row
}

/** Từ chối cần lý do để nhân viên biết. */
export async function rejectSalaryAdvance(db: DB, ctx: AccessContext, input: unknown): Promise<AdvanceRow> {
  const { id, reason } = parseInput(advanceRejectSchema, input)
  await decideRecord(db, ctx, POINT, id, { approve: false, reason }, 'Bạn không được từ chối yêu cầu này')
  return advanceOf(db, id)
}

async function markRejected(tx: DB, ctx: AccessContext, before: AdvanceRow, reason: string) {
  const [row] = await tx
    .update(hrSalaryAdvances)
    .set({ status: 'rejected', rejectReason: reason, decidedBy: ctx.userId, decidedAt: new Date() })
    .where(eq(hrSalaryAdvances.id, before.id))
    .returning()
  await recordAudit(tx, ctx, {
    action: 'update',
    entity: 'hr_advance',
    entityId: before.id,
    summary: 'Từ chối yêu cầu ứng lương',
    before,
    after: row,
  })
  return row
}

async function advanceOf(db: Pick<DB, 'select'>, id: string): Promise<AdvanceRow> {
  const [row] = await db.select().from(hrSalaryAdvances).where(eq(hrSalaryAdvances.id, id))
  if (!row) throw new NotFoundError()
  return row
}

async function userOf(tx: DB, userId: string | null) {
  const ctx = userId ? await loadAccessContext(tx, userId) : null
  if (!ctx) throw new ForbiddenError('Tài khoản không còn hoạt động')
  return ctx
}

registerWorkflowHandler(...POINT, {
  apply: async (tx, row) => {
    const before = await lockAdvance(tx, row.recordId!)
    if (before.status !== 'requested') throw new ValidationError(DONE_MESSAGE)
    await markApproved(tx, await userOf(tx, row.decidedBy), before)
    return before.id
  },
  rejected: async (tx, row) => {
    const before = await lockAdvance(tx, row.recordId!)
    await markRejected(tx, await userOf(tx, row.decidedBy), before, row.rejectReason ?? '')
  },
  withdrawn: async (tx, row) => {
    const before = await lockAdvance(tx, row.recordId!)
    if (before.status === 'requested') await markCancelled(tx, await userOf(tx, row.requesterId), before)
  },
  notice: async (db, row) => advanceNotice(db, await advanceOf(db, row.recordId!)),
  // Duyệt xong bước cuối: nhóm Chờ chi nhận tin ngay.
  decided: async (db, row) => {
    if (row.status !== 'approved') return
    const actor = row.decidedBy ? await loadAccessContext(db, row.decidedBy) : null
    await notifyAdvanceApproved(db, await advanceOf(db, row.recordId!), actor?.fullName)
  },
  detail: async (db, ctx, row) => {
    const advance = await advanceOf(db, row.recordId!)
    const limit = row.status === 'pending' ? await advanceLimit(db, advance.employeeId, todayVN()) : null
    return {
      // Chỉ khoản đã chi mới có dòng trong Bảng lương để đối chiếu.
      href:
        canView(ctx, 'hr_payroll') && advance.status === 'paid'
          ? `/hr/advances?month=${advance.paidOn.slice(0, 7)}&focus=${advance.id}`
          : undefined,
      rows:
        row.status === 'pending'
          ? [
              {
                label: 'Ứng tối đa đến hôm nay',
                value: limit
                  ? `${formatVND(limit.max)} ₫ (lương đã làm ${formatVND(limit.earned)} − đã ứng và chờ chi ${formatVND(limit.owed)})`
                  : 'Chưa đủ dữ liệu lương',
              },
            ]
          : [],
    }
  },
  // Người xem Bảng lương thấy mọi đơn ứng; người chi và kế toán thấy khoản đã duyệt (Quỹ kế toán dẫn sang đây).
  watches: async (_db, ctx, rows) => {
    const payer = canPayAdvance(ctx) || can(ctx, 'payment_requests.pay') || canView(ctx, 'finance_cash')
    return rows.filter((r) => canView(ctx, 'hr_payroll') || (payer && r.status === 'approved')).map((r) => r.id)
  },
})
