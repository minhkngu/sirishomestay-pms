import { and, asc, desc, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm'
import { facilities, files, paymentRequestEvents, paymentRequests, paymentRequestSources, userProfiles } from '@/db'
import type { DB } from '@/db/client'
import { type AccessContext } from '@/domain/access'
import { ForbiddenError, NotFoundError, ValidationError } from '@/domain/errors'
import { isWorkflowBlocked, type WorkflowState } from '@/core/workflow-rules'
import { parseInput } from '@/lib/zod-errors'
import {
  pendingSteps,
  recordApproverIds,
  recordGates,
  recordSteps,
  purgeOwnerFiles,
  loadAccessContext,
  recordAudit,
  registerOwnerResolver,
  registerWorkflowHandler,
  submitApproval,
  withdrawRecord,
  type StorageAdapter,
} from '@/modules/platform'
import { getFinanceCashByRequest } from '@/modules/cashbook'
import {
  canAttach,
  canDeleteRequest,
  canEditRequest,
  canManagePaidPayout,
  canPay,
  canReachRequest,
  canSeeBank,
  canSeeRequest,
  facilityIdsOf,
  paidExpenseRows,
  maskBank,
  paidMethodOf,
  type RequestData,
  type RequestStatus,
} from '../../domain/payment-request'
import { getSourceStates } from './source-states'
import { buildDraft, type RequestDraft } from './draft'
import { notifyPaymentApproved, pendingNotice } from './notify'
import { requestInput, versionInput } from './schemas'
import { assertStillOwed } from './sources'
import { undoPaidRequest } from './undo'

/**
 * Điểm duyệt của phiếu chi: có quy tắc ở /workflows thì phải duyệt đủ mới mở nút "Xác nhận đã chi".
 * Tin chờ duyệt đi qua Telegram chung, phần riêng ở `./notify`.
 */
const POINT = ['payment_requests', 'pay'] as const

type Row = typeof paymentRequests.$inferSelect
export type PaymentRequestRow = Omit<Row, 'status' | 'data'> & {
  status: RequestStatus
  data: RequestData
}
const typed = (row: Row) => row as PaymentRequestRow
/** Bản ghi vào nhật ký không mang số tài khoản đầy đủ. */
export const forAudit = (row: Row) => ({ ...row, data: maskBank(typed(row).data) })

/** Người xem đứng tên duyệt phiếu này trên quy trình. */
const isApprover = async (db: Pick<DB, 'select'>, ctx: AccessContext, id: string) =>
  (await recordApproverIds(db, ...POINT, id)).has(ctx.userId)

/** Được mở phiếu theo quyền, hoặc vì đứng tên duyệt nó (chỉ hỏi quy trình khi quyền thường chưa đủ). */
export const mayOpen = async (db: Pick<DB, 'select'>, ctx: AccessContext, row: PaymentRequestRow) =>
  canSeeRequest(ctx, row) || canSeeRequest(ctx, row, await isApprover(db, ctx, row.id))

/** Khoá dòng phiếu trong transaction; phiếu không được xem coi như không tồn tại. */
export async function lockRequest(tx: DB, ctx: AccessContext, id: string): Promise<PaymentRequestRow> {
  const [row] = await tx.select().from(paymentRequests).where(eq(paymentRequests.id, id)).for('update')
  if (!row || !(await mayOpen(tx, ctx, typed(row)))) throw new NotFoundError('Không tìm thấy phiếu')
  return typed(row)
}

export function assertRevision(row: PaymentRequestRow, revision: number) {
  if (row.revision !== revision) throw new ValidationError('Phiếu vừa được sửa, hãy tải lại trang để xem nội dung mới')
}

export async function addRequestEvent(tx: DB, ctx: AccessContext, requestId: string, action: string, note = '') {
  await tx.insert(paymentRequestEvents).values({ requestId, action, note, actorId: ctx.userId })
}

const approvalInput = (row: Row) => ({
  tableKey: POINT[0],
  actionKey: POINT[1],
  amount: row.amount,
  facilityId: row.facilityId,
  internal: !!(row.data as RequestData).internal,
  recordId: row.id,
  title: `Đề nghị chi ${row.code}`,
  summary: [
    { label: 'Nội dung', value: row.title },
    { label: 'Người nhận', value: row.payee },
  ].filter((s) => s.value),
})

async function holdSources(tx: DB, requestId: string, keys: string[]) {
  if (!keys.length) return
  const held = await tx
    .insert(paymentRequestSources)
    .values(keys.map((sourceKey) => ({ sourceKey, requestId })))
    .onConflictDoNothing()
    .returning()
  if (held.length !== keys.length) throw new ValidationError('Có khoản đã nằm trong một phiếu khác')
}

async function nextCode(tx: DB): Promise<string> {
  // Khoá để hai người lập cùng lúc không nhận trùng mã.
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext('payment_request_code'))`)
  const [{ n }] = await tx
    .select({ n: sql<number>`coalesce(max(substring(${paymentRequests.code} from 4)::int), 0)::int` })
    .from(paymentRequests)
  return `YC-${String(n + 1).padStart(4, '0')}`
}

type Columns = Omit<RequestDraft, 'sourceKeys' | 'adjusted'>

/** Phần của bản nháp được lưu vào bảng phiếu (khoá khoản gốc nằm ở bảng riêng). */
function columns(draft: RequestDraft): Columns {
  const copy: Partial<RequestDraft> = { ...draft }
  delete copy.sourceKeys
  delete copy.adjusted
  return copy as Columns
}

export async function createRequest(db: DB, ctx: AccessContext, input: unknown): Promise<{ id: string }> {
  const data = parseInput(requestInput, input)
  return db.transaction(async (trx) => {
    const tx = trx as unknown as DB
    const draft = await buildDraft(tx, ctx, data)
    const [row] = await tx
      .insert(paymentRequests)
      .values({ ...columns(draft), code: await nextCode(tx), createdBy: ctx.userId })
      .returning()
    await holdSources(tx, row.id, draft.sourceKeys)
    // Có quy tắc khớp ở /workflows thì tạo đơn chờ; không thì phiếu chi được ngay.
    await submitApproval(tx, ctx, approvalInput(row))
    await addRequestEvent(tx, ctx, row.id, 'created', draft.adjusted.join('\n'))
    await recordAudit(tx, ctx, {
      action: 'create',
      entity: 'payment_request',
      entityId: row.id,
      facilityId: row.facilityId ?? undefined,
      summary: `Lập yêu cầu thanh toán ${row.code}`,
      after: forAudit(row),
    })
    return { id: row.id }
  })
}

/** Sửa phiếu chưa chi (ai sửa được thì xem `canEditRequest`); đơn duyệt cũ bị huỷ, quy trình chạy lại từ đầu. */
export async function updateRequest(db: DB, ctx: AccessContext, input: unknown): Promise<{ id: string }> {
  const version = parseInput(versionInput, input)
  const data = parseInput(requestInput, input)
  return db.transaction(async (trx) => {
    const tx = trx as unknown as DB
    const before = await lockRequest(tx, ctx, version.id)
    if (!canEditRequest(ctx, before)) throw new ForbiddenError('Phiếu này không sửa được nữa')
    assertRevision(before, version.revision)
    await tx.delete(paymentRequestSources).where(eq(paymentRequestSources.requestId, before.id))
    const draft = await buildDraft(tx, ctx, data, before.data)
    const wasApproved = (await recordGates(tx, ...POINT, [before.id])).get(before.id)?.state === 'approved'
    const [after] = await tx
      .update(paymentRequests)
      .set({
        ...columns(draft),
        revision: before.revision + 1,
        updatedAt: new Date(),
      })
      .where(eq(paymentRequests.id, before.id))
      .returning()
    await holdSources(tx, before.id, draft.sourceKeys)
    await submitApproval(tx, ctx, approvalInput(after))
    const note = [wasApproved ? 'Sửa phiếu đã duyệt' : '', ...draft.adjusted].filter(Boolean)
    await addRequestEvent(tx, ctx, before.id, 'updated', note.join('\n'))
    await recordAudit(tx, ctx, {
      action: 'update',
      entity: 'payment_request',
      entityId: before.id,
      facilityId: after.facilityId ?? undefined,
      summary: wasApproved
        ? `Sửa yêu cầu thanh toán đã duyệt ${after.code}`
        : `Sửa và gửi lại yêu cầu thanh toán ${after.code}`,
      before: forAudit(before),
      after: forAudit(after),
    })
    return { id: before.id }
  })
}

/** Mỗi khoản hoàn tiền khách phải có ít nhất một ảnh riêng (ảnh tải lên sau khi lưu phiếu nên kiểm lúc duyệt, chi). */
export async function assertRefundPhotos(tx: DB, row: PaymentRequestRow) {
  const refunds = row.data.lines.filter((l) => l.type === 'manual_refund')
  if (!refunds.length) return
  const photos = await tx
    .select({ lineId: sql<string | null>`${files.meta}->>'lineId'` })
    .from(files)
    .where(
      and(
        eq(files.ownerType, 'payment_request'),
        eq(files.ownerId, row.id),
        isNotNull(files.confirmedAt),
        isNull(files.deletionRequestedAt),
      ),
    )
  const have = new Set(photos.map((p) => p.lineId))
  const missing = refunds.find((l) => !l.id || !have.has(l.id))
  if (missing) throw new ValidationError(`${missing.title}: chưa có hình ảnh`)
}

/** Xoá phiếu chưa chi (người gửi hoặc quản trị). Trả lại phiếu vừa xoá để cập nhật tin Telegram. */
export async function deleteRequest(
  db: DB,
  ctx: AccessContext,
  storage: StorageAdapter,
  id: string,
  /** Chỉ dùng khi xoá phiếu đã chi: true là hoàn các khoản đã ghi, false là giữ nguyên chúng. */
  refund = true,
): Promise<PaymentRequestRow> {
  const removed = await db.transaction(async (trx) => {
    const tx = trx as unknown as DB
    const row = await lockRequest(tx, ctx, id)
    if (!canDeleteRequest(ctx, row))
      throw new ForbiddenError(
        row.status === 'paid'
          ? 'Phiếu đã chi, chỉ quản trị viên hoặc người có quyền Tài chính nội bộ xoá được'
          : 'Chỉ người gửi xoá được phiếu',
      )
    if (row.status === 'paid') {
      await undoPaidRequest(
        tx,
        ctx,
        { id: row.id, code: row.code, lines: row.data.lines, expenses: paidExpenseRows(row.data) },
        refund,
        // Quyền xoá phiếu đã chi đã kiểm ở trên, không đòi thêm quyền Chi tiền, Mua hàng hay Quỹ tiền mặt.
        { skipPermission: true },
      )
    }
    if (row.status !== 'paid' || refund) {
      await tx.delete(paymentRequestSources).where(eq(paymentRequestSources.requestId, row.id))
    }
    await tx.delete(paymentRequests).where(eq(paymentRequests.id, row.id))
    await recordAudit(tx, ctx, {
      action: 'delete',
      entity: 'payment_request',
      entityId: row.id,
      facilityId: row.facilityId ?? undefined,
      summary: `Xoá yêu cầu thanh toán ${row.code} (${row.title}, ${row.amount} đ)`,
      before: forAudit(row),
    })
    return row
  })
  await withdrawRecord(db, ctx, ...POINT, id)
  await purgeOwnerFiles(db, ctx, storage, 'payment_request', id)
  return removed
}

async function namesOf(db: DB, ids: (string | null)[]): Promise<Map<string, string>> {
  const wanted = [...new Set(ids.filter((id): id is string => !!id))]
  if (!wanted.length) return new Map()
  const rows = await db
    .select({ id: userProfiles.id, name: userProfiles.fullName })
    .from(userProfiles)
    .where(inArray(userProfiles.id, wanted))
  return new Map(rows.map((r) => [r.id, r.name]))
}

async function facilityNames(db: DB): Promise<Map<string, string>> {
  const rows = await db.select({ id: facilities.id, name: facilities.name }).from(facilities)
  return new Map(rows.map((f) => [f.id, f.name]))
}

const facilityText = (data: RequestData, names: Map<string, string>) =>
  facilityIdsOf(data)
    .map((id) => names.get(id) ?? '')
    .filter(Boolean)
    .join(', ')

export async function listRequests(db: DB, ctx: AccessContext) {
  const rows = await db.select().from(paymentRequests).orderBy(desc(paymentRequests.createdAt))
  const visible = rows.map(typed).filter((r) => canSeeRequest(ctx, r))
  const [cashByRequest, gates, names, facilityById] = await Promise.all([
    getFinanceCashByRequest(
      db,
      visible.filter((r) => r.status === 'paid').map((r) => r.id),
    ),
    recordGates(
      db,
      ...POINT,
      visible.map((r) => r.id),
    ),
    namesOf(
      db,
      visible.map((r) => r.createdBy),
    ),
    facilityNames(db),
  ])
  return visible.map((r) => {
    const gate = gates.get(r.id)
    const workflowState: WorkflowState = gate?.state ?? 'none'
    return {
      ...r,
      workflowState,
      /** Tên bước đang chờ hoặc đã từ chối; rỗng khi phiếu không vướng bước nào. */
      stepName: gate && isWorkflowBlocked(gate.state) ? gate.stepName : '',
      rejectReason: gate?.rejectReason ?? '',
      data: canSeeBank(ctx, r) ? r.data : maskBank(r.data),
      facilityName: facilityText(r.data, facilityById),
      creatorName: names.get(r.createdBy) ?? '',
      allowed: {
        pay: canPay(ctx, r) && !isWorkflowBlocked(workflowState),
        edit: canEditRequest(ctx, r),
        remove: canDeleteRequest(ctx, r),
        managePaid: canManagePaidPayout(ctx, r),
      },
      mine: r.createdBy === ctx.userId,
      payMethod: r.status === 'paid' ? paidMethodOf(cashByRequest.get(r.id) ?? 0, r.amount) : null,
    }
  })
}
export type PaymentRequestItem = Awaited<ReturnType<typeof listRequests>>[number]

export async function getRequest(db: DB, ctx: AccessContext, id: string) {
  const [found] = await db.select().from(paymentRequests).where(eq(paymentRequests.id, id))
  if (!found) throw new NotFoundError('Không tìm thấy phiếu')
  const row = typed(found)
  const approver = await isApprover(db, ctx, id)
  if (!canSeeRequest(ctx, row, approver)) throw new NotFoundError('Không tìm thấy phiếu')
  const events = await db
    .select()
    .from(paymentRequestEvents)
    .where(eq(paymentRequestEvents.requestId, id))
    .orderBy(asc(paymentRequestEvents.createdAt))
  const [gates, waiting, steps, names, facilityById] = await Promise.all([
    recordGates(db, ...POINT, [id]),
    pendingSteps(db, ctx, ...POINT, [id]),
    recordSteps(db, ...POINT, id),
    namesOf(db, [row.createdBy, row.paidBy, ...events.map((e) => e.actorId)]),
    facilityNames(db),
  ])
  const gate = gates.get(id)
  const workflowState: WorkflowState = gate?.state ?? 'none'
  const step = waiting.get(id)
  const decidable = row.status === 'open' && !!step?.canDecide && canReachRequest(ctx, row)
  const data = canSeeBank(ctx, row, approver) ? row.data : maskBank(row.data)
  const sourceStates = await getSourceStates(db, ctx, row.data.lines)
  return {
    ...row,
    data: {
      ...data,
      lines: data.lines.map((l, index) => ({
        ...l,
        facilityName: facilityById.get(l.facilityId ?? '') ?? '',
        sourceState: sourceStates[index] ?? null,
      })),
    },
    facilityName: facilityText(row.data, facilityById),
    creatorName: names.get(row.createdBy) ?? '',
    mine: row.createdBy === ctx.userId,
    events: events.map((e) => ({ ...e, actorName: names.get(e.actorId) ?? '' })),
    workflowState,
    stepName: gate && isWorkflowBlocked(gate.state) ? gate.stepName : '',
    rejectReason: gate?.rejectReason ?? '',
    /** Tiến độ duyệt của lần gửi mới nhất; rỗng khi không qua bước duyệt nào. */
    steps,
    /** Bước đang chờ người này quyết: nút Duyệt, Từ chối ở trang Duyệt gọi thẳng quy trình bằng mã này. */
    approvalId: decidable ? step.id : null,
    allowed: {
      pay: canPay(ctx, row) && !isWorkflowBlocked(workflowState),
      adjust: decidable,
      edit: canEditRequest(ctx, row),
      remove: canDeleteRequest(ctx, row),
      attach: canAttach(ctx, row),
      managePaid: canManagePaidPayout(ctx, row),
    },
  }
}
export type PaymentRequestDetail = Awaited<ReturnType<typeof getRequest>>

registerOwnerResolver('payment_request', async (db, id) => {
  const [row] = await db.select().from(paymentRequests).where(eq(paymentRequests.id, id))
  if (!row) throw new NotFoundError()
  return {
    facilityId: row.facilityId,
    allows: (ctx, write) => (write ? canAttach(ctx, typed(row)) : mayOpen(db, ctx, typed(row))),
  }
})

/** Người quyết trên quy trình phải phụ trách mọi cơ sở có trong phiếu, và phiếu còn chưa chi. */
async function deciding(tx: DB, ctx: AccessContext, id: string): Promise<PaymentRequestRow> {
  const [found] = await tx.select().from(paymentRequests).where(eq(paymentRequests.id, id)).for('update')
  if (!found) throw new NotFoundError('Không tìm thấy phiếu')
  const row = typed(found)
  if (row.status === 'paid') throw new ValidationError('Phiếu đã được chi')
  if (!canReachRequest(ctx, row)) throw new ForbiddenError('Bạn không phụ trách đủ cơ sở của phiếu này')
  return row
}

/** Quyết định không đổi trạng thái phiếu (nằm ở `record_approvals`), chỉ ghi vào lịch sử và nhật ký. */
async function logDecision(
  tx: DB,
  ctx: AccessContext,
  row: PaymentRequestRow,
  action: 'approved' | 'returned',
  summary: string,
  note = '',
) {
  await addRequestEvent(tx, ctx, row.id, action, note)
  await recordAudit(tx, ctx, {
    action: 'update',
    entity: 'payment_request',
    entityId: row.id,
    facilityId: row.facilityId ?? undefined,
    summary,
  })
}

/** Phiếu của các dòng duyệt, đọc một lần. */
async function requestsOf(db: Pick<DB, 'select'>, approvals: { recordId: string | null }[]) {
  const ids = approvals.flatMap((a) => (a.recordId ? [a.recordId] : []))
  if (!ids.length) return new Map<string, PaymentRequestRow>()
  const rows = await db.select().from(paymentRequests).where(inArray(paymentRequests.id, ids))
  return new Map(rows.map((r) => [r.id, typed(r)]))
}

registerWorkflowHandler(...POINT, {
  notice: pendingNotice,
  approved: async (tx, approval, ctx) => {
    const row = await deciding(tx, ctx, approval.recordId!)
    for (const line of row.data.lines) await assertStillOwed(tx, line)
    await assertRefundPhotos(tx, row)
    await logDecision(tx, ctx, row, 'approved', `Duyệt yêu cầu thanh toán ${row.code}`)
  },
  // Duyệt xong bước cuối: nhóm Chờ chi nhận tin ngay.
  decided: async (db, approval) => {
    if (approval.status !== 'approved' || !approval.decidedBy) return
    const actor = await loadAccessContext(db, approval.decidedBy)
    if (actor) await notifyPaymentApproved(db, approval.recordId!, actor, actor.fullName)
  },
  rejected: async (tx, approval, ctx) => {
    const row = await deciding(tx, ctx, approval.recordId!)
    const reason = approval.rejectReason ?? ''
    await logDecision(tx, ctx, row, 'returned', `Từ chối yêu cầu thanh toán ${row.code}: ${reason}`, reason)
  },
  href: (approval) => `/approvals/payments/${approval.recordId}`,
  // Sửa và gửi lại làm ngay trên phiếu mở ở trang Duyệt.
  resubmitHref: (approval) => `/approvals/payments/${approval.recordId}`,
  detail: async (_db, _ctx, approval) => ({ href: `/approvals/payments/${approval.recordId}` }),
  watches: async (db, ctx, approvals) => {
    const rows = await requestsOf(db, approvals)
    return approvals.filter((a) => rows.has(a.recordId!) && canSeeRequest(ctx, rows.get(a.recordId!)!)).map((a) => a.id)
  },
})
