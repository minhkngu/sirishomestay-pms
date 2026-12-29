import { and, asc, eq, inArray, ne } from 'drizzle-orm'
import { z } from 'zod'
import { recordApprovals } from '@/db'
import type { DB } from '@/db/client'
import { workflowPoint } from '@/core/table-registry'
import { canDecideStep, gateState, nextStep, type WorkflowRule, type WorkflowState } from '@/core/workflow-rules'
import type { AccessContext } from '@/domain/access'
import { ForbiddenError, NotFoundError, ValidationError } from '@/domain/errors'
import { recordAudit } from '../audit'
import { workflowHandler, type ApprovalRow } from './registry'
import { canSeeRow, loadActor, loadWorkflowRules, stepApprovers } from './store'
import { announceWorkflowResult, announceWorkflowStep, closeWorkflowMessages, replaceStepMessages } from './telegram'

export type SubmitInput = {
  tableKey: string
  actionKey: string
  /** Bắt buộc với `unlock_action`. */
  recordId?: string | null
  facilityId?: string | null
  amount?: number | null
  internal?: boolean
  title: string
  code?: string
  summary?: { label: string; value: string }[]
  /** Dữ liệu đã kiểm hợp lệ chờ ghi, với `enter_table`. */
  payload?: Record<string, unknown>
}

const rowOf = (
  rule: WorkflowRule,
  input: Omit<typeof recordApprovals.$inferInsert, 'ruleId' | 'stepOrder' | 'stepName' | 'status'>,
) => ({ ...input, ruleId: rule.id, stepOrder: rule.stepOrder, stepName: rule.stepName })

function entryOf(ctx: AccessContext, input: SubmitInput) {
  const point = workflowPoint(input.tableKey, input.actionKey)
  if (!point) throw new Error(`Chưa khai điểm duyệt ${input.tableKey}.${input.actionKey}`)
  if (point.effect === 'unlock_action' && !input.recordId) throw new Error('Mở khoá nút cần mã bản ghi')
  return {
    tableKey: input.tableKey,
    actionKey: input.actionKey,
    effectType: point.effect,
    recordId: input.recordId ?? null,
    facilityId: input.facilityId ?? null,
    amount: input.amount ?? null,
    internal: input.internal ?? false,
    title: input.title,
    code: input.code ?? '',
    summary: input.summary ?? [],
    payload: input.payload,
    requesterId: ctx.userId,
  }
}

/**
 * Gửi duyệt. Trả `null` khi không bước nào phải duyệt: nơi gọi ghi thẳng như thường.
 * Gọi trong giao dịch của nơi gọi được; tin Telegram gửi sau bằng `announceWorkflowStep`.
 * Gửi lại cùng một đơn thì lần chờ hoặc bị từ chối cũ bị huỷ.
 */
export async function submitApproval(db: DB, ctx: AccessContext, input: SubmitInput): Promise<ApprovalRow | null> {
  const entry = entryOf(ctx, input)
  if (input.recordId)
    await db
      .update(recordApprovals)
      .set({ status: 'cancelled' })
      .where(
        and(
          sameRecord(input.tableKey, input.actionKey, input.recordId),
          // Lần bị từ chối cũng bỏ: gửi lại dưới ngưỡng thì không còn dấu nào khoá nút.
          inArray(recordApprovals.status, ['pending', 'rejected']),
        ),
      )

  const [rules, requester] = await Promise.all([loadWorkflowRules(db, input), loadActor(db, ctx.userId)])
  const first = nextStep(rules, input, input, requester)
  if (!first) return null
  const [row] = await db.insert(recordApprovals).values(rowOf(first, entry)).returning()
  return row
}

/** Ghi thẳng một dấu duyệt đã có kết quả (người lập tự duyệt, rút đơn), không qua bước chờ. */
export async function recordDecided(
  db: DB,
  ctx: AccessContext,
  input: SubmitInput,
  status: 'approved' | 'rejected',
  reason?: string,
) {
  await db.insert(recordApprovals).values({
    ...entryOf(ctx, input),
    stepOrder: 1,
    stepName: 'Duyệt',
    status,
    decidedBy: ctx.userId,
    decidedAt: new Date(),
    rejectReason: reason ?? null,
  })
}

/** Trạng thái duyệt mới nhất của từng bản ghi ở một nút, đọc một lần; bản ghi không qua duyệt thì không có. */
export async function recordStates(db: Pick<DB, 'select'>, tableKey: string, actionKey: string, recordIds: string[]) {
  if (!recordIds.length) return new Map<string, 'pending' | 'approved' | 'rejected'>()
  const rows = await db
    .select({ recordId: recordApprovals.recordId, status: recordApprovals.status })
    .from(recordApprovals)
    .where(
      and(
        eq(recordApprovals.tableKey, tableKey),
        eq(recordApprovals.actionKey, actionKey),
        inArray(recordApprovals.recordId, recordIds),
        ne(recordApprovals.status, 'cancelled'),
      ),
    )
    .orderBy(asc(recordApprovals.createdAt), asc(recordApprovals.stepOrder))
  return new Map(rows.map((r) => [r.recordId!, r.status as 'pending' | 'approved' | 'rejected']))
}

type Gate = { state: Exclude<WorkflowState, 'none'>; stepName: string; rejectReason: string }

/** Quy trình của nhiều bản ghi, đọc một lượt: đang chờ bước nào, bị từ chối vì sao. Không qua duyệt thì không có. */
export async function recordGates(db: Pick<DB, 'select'>, tableKey: string, actionKey: string, recordIds: string[]) {
  const gates = new Map<string, Gate>()
  if (!recordIds.length) return gates
  const rows = await db
    .select()
    .from(recordApprovals)
    .where(
      and(
        eq(recordApprovals.tableKey, tableKey),
        eq(recordApprovals.actionKey, actionKey),
        inArray(recordApprovals.recordId, recordIds),
        ne(recordApprovals.status, 'cancelled'),
      ),
    )
    .orderBy(asc(recordApprovals.createdAt), asc(recordApprovals.stepOrder))
  for (const [id, chain] of Map.groupBy(rows, (r) => r.recordId!)) {
    // Cùng cách đọc với `gateState`: còn bước chờ là đang chờ, không thì theo lần quyết sau cùng.
    const row = chain.find((r) => r.status === 'pending') ?? chain.at(-1)!
    gates.set(id, {
      state: row.status as Gate['state'],
      stepName: row.stepName,
      rejectReason: row.status === 'rejected' ? (row.rejectReason ?? '') : '',
    })
  }
  return gates
}

/** Người đứng tên duyệt một bản ghi đã gửi: người duyệt các bước ở nút đó và người đã quyết bản ghi này. */
export async function recordApproverIds(
  db: Pick<DB, 'select'>,
  tableKey: string,
  actionKey: string,
  recordId: string,
): Promise<Set<string>> {
  const chain = await db
    .select({ decidedBy: recordApprovals.decidedBy })
    .from(recordApprovals)
    .where(and(sameRecord(tableKey, actionKey, recordId), ne(recordApprovals.status, 'cancelled')))
  if (!chain.length) return new Set()
  const rules = await loadWorkflowRules(db, { tableKey, actionKey })
  const listed = await stepApprovers(db, {
    approverRoleIds: rules.flatMap((r) => r.approverRoleIds),
    approverUserIds: rules.flatMap((r) => r.approverUserIds),
  })
  return new Set([...listed.map((u) => u.id), ...chain.flatMap((r) => (r.decidedBy ? [r.decidedBy] : []))])
}

/** Người này được quyết bước đang chờ: theo quy tắc; đơn không còn gắn quy tắc thì chỉ quản trị viên. */
function mayDecide(
  row: ApprovalRow,
  rules: Awaited<ReturnType<typeof loadWorkflowRules>>,
  actor: Awaited<ReturnType<typeof loadActor>>,
) {
  const rule = rules.find((r) => r.id === row.ruleId)
  return rule ? canDecideStep(rule, actor, row.requesterId) : actor.isAdmin
}

const sameRecord = (tableKey: string, actionKey: string, recordId: string) =>
  and(
    eq(recordApprovals.tableKey, tableKey),
    eq(recordApprovals.actionKey, actionKey),
    eq(recordApprovals.recordId, recordId),
  )

const decideInput = z.object({
  id: z.uuid(),
  approve: z.boolean(),
  reason: z.string().trim().max(500).default(''),
  /** Số tiền người quyết đang thấy; đơn vừa được chỉnh số thì bắt tải lại. */
  amount: z.number().int().nullish(),
})

async function lockPending(tx: DB, id: string): Promise<ApprovalRow> {
  const [row] = await tx.select().from(recordApprovals).where(eq(recordApprovals.id, id)).for('update')
  if (!row) throw new NotFoundError()
  if (row.status !== 'pending') throw new ValidationError('Đơn này đã được xử lý')
  return row
}

/**
 * Duyệt hoặc từ chối một bước. Còn bước sau thì tạo dòng chờ kế; hết bước thì `enter_table` ghi vào bảng ngay trong
 * cùng giao dịch. Quy tắc đọc lại lúc quyết nên đổi người duyệt áp ngay cho đơn đang chờ.
 */
export async function decideApproval(db: DB, ctx: AccessContext, raw: unknown): Promise<ApprovalRow> {
  const parsed = decideInput.safeParse(raw)
  if (!parsed.success) throw new ValidationError(parsed.error.issues[0].message)
  const { id, approve, reason, amount } = parsed.data
  if (!approve && !reason) throw new ValidationError('Nhập lý do từ chối')

  const done = await db.transaction(async (tx) => {
    const row = await lockPending(tx, id)
    const rules = await loadWorkflowRules(tx, row)
    const actor = await loadActor(tx, ctx.userId)
    if (!mayDecide(row, rules, actor) || !canSeeRow(ctx, row)) throw new ForbiddenError()
    if (amount != null && row.amount !== amount) throw new ValidationError('Số tiền vừa được chỉnh, hãy tải lại trang')

    const [decided] = await tx
      .update(recordApprovals)
      .set({
        status: approve ? 'approved' : 'rejected',
        decidedBy: ctx.userId,
        decidedAt: new Date(),
        rejectReason: approve ? null : reason,
      })
      .where(eq(recordApprovals.id, id))
      .returning()

    let next: ApprovalRow | undefined
    let final = decided
    const step = approve ? nextStep(rules, row, row, await loadActor(tx, row.requesterId), row.stepOrder) : null
    if (step) {
      const { requestId, internal, tableKey, actionKey, effectType, recordId } = decided
      const { facilityId, amount, title, code, summary, payload, requesterId } = decided
      ;[next] = await tx
        .insert(recordApprovals)
        .values(
          rowOf(step, {
            ...{ requestId, internal, tableKey, actionKey, effectType, recordId },
            ...{ facilityId, amount, title, code, summary, payload, requesterId },
          }),
        )
        .returning()
    } else if (approve && row.effectType === 'enter_table') {
      const apply = workflowHandler(row).apply
      if (!apply) throw new Error(`Chưa đăng ký cách ghi cho ${row.tableKey}.${row.actionKey}`)
      const recordId = await apply(tx, decided)
      ;[final] = await tx.update(recordApprovals).set({ recordId }).where(eq(recordApprovals.id, id)).returning()
    } else if (approve) await workflowHandler(row).approved?.(tx, decided, ctx)
    else await workflowHandler(row).rejected?.(tx, decided, ctx)

    await recordAudit(tx, ctx, {
      action: 'update',
      entity: 'workflow_approval',
      entityId: row.requestId,
      summary: `${approve ? 'Duyệt' : 'Từ chối'} bước "${row.stepName}": ${row.title}`,
      facilityId: row.facilityId ?? undefined,
      after: final,
    })
    return { row: final, next }
  })

  await closeWorkflowMessages(db, done.row, ctx)
  if (done.next) await announceWorkflowStep(db, done.next.id)
  else {
    await announceWorkflowResult(db, done.row, ctx)
    await workflowHandler(done.row).decided?.(db, done.row)
  }
  return done.row
}

/** Người gửi (hoặc quản trị viên) rút đơn đang chờ. */
export async function cancelApproval(db: DB, ctx: AccessContext, id: string): Promise<void> {
  const row = await db.transaction(async (tx) => {
    const row = await lockPending(tx, id)
    if (row.requesterId !== ctx.userId && !ctx.isAdmin) throw new ForbiddenError()
    await tx.update(recordApprovals).set({ status: 'cancelled' }).where(eq(recordApprovals.id, id))
    await workflowHandler(row).withdrawn?.(tx, row)
    await recordAudit(tx, ctx, {
      action: 'update',
      entity: 'workflow_approval',
      entityId: row.requestId,
      summary: `Rút đơn: ${row.title}`,
      facilityId: row.facilityId ?? undefined,
    })
    return row
  })
  await closeWorkflowMessages(db, { ...row, status: 'cancelled' }, ctx)
}

/** Chặn nút bước sau khi đơn còn chờ hoặc bị từ chối. */
export async function assertWorkflowUnlocked(
  db: Pick<DB, 'select'>,
  tableKey: string,
  actionKey: string,
  recordId: string,
) {
  const rows = await db
    .select({ status: recordApprovals.status, stepName: recordApprovals.stepName })
    .from(recordApprovals)
    .where(sameRecord(tableKey, actionKey, recordId))
    .orderBy(asc(recordApprovals.createdAt), asc(recordApprovals.stepOrder))
  const state = gateState(rows)
  if (state === 'pending')
    throw new ValidationError(`Đang chờ duyệt bước "${rows.find((r) => r.status === 'pending')!.stepName}"`)
  if (state === 'rejected') throw new ValidationError('Đơn đã bị từ chối duyệt')
}

/** Dòng chờ duyệt của một bản ghi, nếu đơn đó đi qua quy trình. */
export async function pendingApproval(db: Pick<DB, 'select'>, tableKey: string, actionKey: string, recordId: string) {
  const [row] = await db
    .select()
    .from(recordApprovals)
    .where(and(sameRecord(tableKey, actionKey, recordId), eq(recordApprovals.status, 'pending')))
  return row
}

/** Người này bấm quyết được dòng đang chờ không. */
export async function canDecideRow(db: Pick<DB, 'select'>, ctx: AccessContext, row: ApprovalRow): Promise<boolean> {
  const [rules, actor] = await Promise.all([loadWorkflowRules(db, row), loadActor(db, ctx.userId)])
  return canSeeRow(ctx, row) && mayDecide(row, rules, actor)
}

/** Bản ghi bị rút hoặc xoá ở màn của module: huỷ dòng chờ, bỏ lần bị từ chối và sửa tin đã gửi. */
export async function withdrawRecord(
  db: DB,
  ctx: AccessContext,
  tableKey: string,
  actionKey: string,
  recordId: string,
) {
  const row = await pendingApproval(db, tableKey, actionKey, recordId)
  await db
    .update(recordApprovals)
    .set({ status: 'cancelled' })
    .where(and(sameRecord(tableKey, actionKey, recordId), inArray(recordApprovals.status, ['pending', 'rejected'])))
  if (row) await closeWorkflowMessages(db, { ...row, status: 'cancelled' }, ctx)
}

/** Bước đang chờ của nhiều bản ghi, đọc một lượt: tên bước, người xem quyết được không, tin đã tới đâu chưa. */
export async function pendingSteps(
  db: Pick<DB, 'select'>,
  ctx: AccessContext,
  tableKey: string,
  actionKey: string,
  recordIds: string[],
) {
  const out = new Map<string, { id: string; stepName: string; canDecide: boolean; delivered: boolean }>()
  if (!recordIds.length) return out
  const [rows, rules, actor] = await Promise.all([
    db
      .select()
      .from(recordApprovals)
      .where(
        and(
          eq(recordApprovals.tableKey, tableKey),
          eq(recordApprovals.actionKey, actionKey),
          eq(recordApprovals.status, 'pending'),
          inArray(recordApprovals.recordId, recordIds),
        ),
      ),
    loadWorkflowRules(db, { tableKey, actionKey }),
    loadActor(db, ctx.userId),
  ])
  for (const row of rows)
    out.set(row.recordId!, {
      id: row.id,
      stepName: row.stepName,
      delivered: row.telegramMessages.length > 0,
      canDecide: canSeeRow(ctx, row) && mayDecide(row, rules, actor),
    })
  return out
}

/** Module đổi số tiền của đơn đang chờ: danh sách duyệt và các bước sau xét theo số mới. */
export async function reviseApproval(db: DB, tableKey: string, actionKey: string, recordId: string, amount: number) {
  await db
    .update(recordApprovals)
    .set({ amount })
    .where(and(sameRecord(tableKey, actionKey, recordId), eq(recordApprovals.status, 'pending')))
}

/**
 * Gửi lại tin của bước đang chờ (nhắc duyệt, đơn vừa đổi số) rồi đổi tin cũ thành `line`.
 * Trả `false` khi không tin nào tới nơi, lúc đó tin cũ giữ nguyên nút.
 */
export async function reannounceStep(db: DB, tableKey: string, actionKey: string, recordId: string, line: string) {
  const row = await pendingApproval(db, tableKey, actionKey, recordId)
  if (!row) return false
  const messagesTo = (messages: ApprovalRow['telegramMessages']) =>
    db.update(recordApprovals).set({ telegramMessages: messages }).where(eq(recordApprovals.id, row.id))
  // Xoá trước để biết lần này có tin nào tới nơi không.
  await messagesTo([])
  await announceWorkflowStep(db, row.id)
  if (!(await pendingApproval(db, tableKey, actionKey, recordId))?.telegramMessages.length) {
    await messagesTo(row.telegramMessages)
    return false
  }
  await replaceStepMessages(row, line)
  return true
}

type Point = readonly [tableKey: string, actionKey: string]

/** Nút Duyệt, Từ chối ở màn của module: quyết bước đang chờ trên quy trình. */
export async function decideRecord(
  db: DB,
  ctx: AccessContext,
  point: Point,
  recordId: string,
  decision: { approve: boolean; reason?: string },
  denied: string,
): Promise<void> {
  const waiting = await pendingApproval(db, ...point, recordId)
  if (!waiting) throw new ValidationError('Yêu cầu đã được xử lý')
  if (!(await canDecideRow(db, ctx, waiting))) throw new ForbiddenError(denied)
  await decideApproval(db, ctx, { id: waiting.id, ...decision })
}
