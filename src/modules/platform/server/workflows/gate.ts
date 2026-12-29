/** Chốt duyệt đặt ngay trong service của module: chưa được duyệt thì gửi đơn và dừng thao tác. */
import { and, asc, eq } from 'drizzle-orm'
import { isDeepStrictEqual } from 'node:util'
import { recordApprovals } from '@/db'
import type { DB } from '@/db/client'
import { gateState, isStepApprover, nextStep } from '@/core/workflow-rules'
import type { AccessContext } from '@/domain/access'
import { ApprovalSentError, ValidationError } from '@/domain/errors'
import { canDecideRow, decideApproval, pendingApproval, submitApproval, type SubmitInput } from './service'
import { loadActor, loadWorkflowRules, stepApprovers } from './store'
import { announceWorkflowStep } from './telegram'

const sent = (stepName: string, then: string) => new ApprovalSentError(`Đã gửi duyệt bước "${stepName}". ${then}`)

/**
 * `unlock_action`: gọi ngoài giao dịch, sau khi đã kiểm quyền và dữ liệu. Đơn đã duyệt cùng nội dung và đủ mức
 * tiền thì đi tiếp; không quy tắc nào khớp cũng đi tiếp.
 * ponytail: duyệt một lần dùng được mãi cho đúng bản ghi và tiêu đề đó; cần "dùng một lần" thì thêm cột đã dùng.
 */
export async function requireWorkflow(db: DB, ctx: AccessContext, input: SubmitInput & { recordId: string }) {
  const rows = await db
    .select()
    .from(recordApprovals)
    .where(
      and(
        eq(recordApprovals.tableKey, input.tableKey),
        eq(recordApprovals.actionKey, input.actionKey),
        eq(recordApprovals.recordId, input.recordId),
      ),
    )
    .orderBy(asc(recordApprovals.createdAt), asc(recordApprovals.stepOrder))
  if (gateState(rows) === 'pending')
    throw new ApprovalSentError(`Đang chờ duyệt bước "${rows.find((r) => r.status === 'pending')!.stepName}"`)
  const last = rows.filter((r) => r.status !== 'cancelled').at(-1)
  const covered = input.amount == null || last?.amount == null || input.amount <= last.amount
  if (last?.status === 'approved' && last.title === input.title && covered) return
  const row = await submitApproval(db, ctx, input)
  if (!row) return
  await announceWorkflowStep(db, row.id)
  throw sent(row.stepName, 'Duyệt xong thì làm lại thao tác này.')
}

type Subject = Pick<SubmitInput, 'tableKey' | 'actionKey' | 'amount' | 'facilityId' | 'internal'>

/**
 * `unlock_action` mà bản thân nút bấm là việc duyệt (Duyệt hoá đơn, Duyệt đơn mua): người duyệt của mọi bước
 * áp dụng thì đi tiếp luôn, người khác phải gửi duyệt.
 */
export async function requireApprover(db: DB, ctx: AccessContext, input: SubmitInput & { recordId: string }) {
  const [rules, actor] = await Promise.all([loadWorkflowRules(db, input), loadActor(db, ctx.userId)])
  const others = rules.map((r) => ({ ...r, bypassForApprovers: true }))
  if (nextStep(others, input, input, actor)) return requireWorkflow(db, ctx, input)
  // Đơn người khác đang chờ thì lần bấm này quyết luôn đơn đó, không để treo trong danh sách.
  const waiting = await pendingApproval(db, input.tableKey, input.actionKey, input.recordId)
  if (waiting && (await canDecideRow(db, ctx, waiting)))
    await decideApproval(db, ctx, { id: waiting.id, approve: true })
}

/** Cho danh sách kiểu cũ: bản ghi này có phải duyệt và người xem có phải người duyệt không. */
export async function approverFilter(db: Pick<DB, 'select'>, ctx: AccessContext, point: Subject) {
  const [rules, actor] = await Promise.all([loadWorkflowRules(db, point), loadActor(db, ctx.userId)])
  const nobody = { userId: '', roleIds: [], isAdmin: false }
  return (subject: Omit<Subject, 'tableKey' | 'actionKey'>) => {
    const step = nextStep(rules, point, subject, nobody)
    return !!step && isStepApprover(step, actor)
  }
}

/** Người này gửi thì có bước nào phải duyệt không. */
export async function needsWorkflow(db: Pick<DB, 'select'>, userId: string, subject: Subject) {
  const [rules, actor] = await Promise.all([loadWorkflowRules(db, subject), loadActor(db, userId)])
  return !!nextStep(rules, subject, subject, actor)
}

/** Bước đang chờ của một bản ghi cùng người duyệt đã liên kết Telegram, cho module tự gửi tin. */
export async function waitingStep(db: DB, tableKey: string, actionKey: string, recordId: string) {
  const row = await pendingApproval(db, tableKey, actionKey, recordId)
  // Bước không gắn quy tắc thì module tự chọn người nhận tin.
  if (!row?.ruleId) return null
  const rules = await loadWorkflowRules(db, row)
  const rule = rules.find((r) => r.id === row.ruleId)
  const recipients = (await stepApprovers(db, rule)).flatMap((u) =>
    u.telegramUserId ? [{ userId: u.id, telegramId: u.telegramUserId }] : [],
  )
  const first = rules.find((r) => r.enabled)
  return { row, rule, recipients, advanced: !!first && row.stepOrder > first.stepOrder }
}

/** `enter_table`: có quy tắc khớp thì giữ dữ liệu trong đơn chờ, chưa ghi vào bảng. */
export async function requireEntry(
  db: DB,
  ctx: AccessContext,
  input: SubmitInput & { payload: object },
  then = 'Duyệt xong hệ thống tự ghi, không cần nhập lại.',
) {
  const waiting = await db
    .select({ payload: recordApprovals.payload })
    .from(recordApprovals)
    .where(
      and(
        eq(recordApprovals.tableKey, input.tableKey),
        eq(recordApprovals.actionKey, input.actionKey),
        eq(recordApprovals.requesterId, ctx.userId),
        eq(recordApprovals.status, 'pending'),
      ),
    )
  if (waiting.some((w) => isDeepStrictEqual(w.payload, input.payload)))
    throw new ApprovalSentError('Khoản này đã gửi duyệt và đang chờ')
  const row = await submitApproval(db, ctx, input)
  if (!row) return
  await announceWorkflowStep(db, row.id)
  throw sent(row.stepName, then)
}

/** Sửa trực tiếp mà mức mới phải duyệt thì chặn: đi lại bằng đường tạo mới. */
export async function assertNoWorkflow(db: DB, ctx: AccessContext, input: Omit<SubmitInput, 'title'>, message: string) {
  const [rules, actor] = await Promise.all([loadWorkflowRules(db, input), loadActor(db, ctx.userId)])
  if (nextStep(rules, input, input, actor)) throw new ValidationError(message)
}
