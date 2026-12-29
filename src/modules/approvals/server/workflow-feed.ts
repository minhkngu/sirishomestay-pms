import type { DB } from '@/db/client'
import type { AccessContext } from '@/domain/access'
import { ownRequestReason, type ApprovalItem, type ApprovalKind } from '@/domain/approvals'
import { getWorkflowRequest, listWorkflowRequests, workflowHandler, type WorkflowRequest } from '@/modules/platform'

const KINDS: Record<string, ApprovalKind> = {
  payment_requests: 'payment',
  hr_timesheet: 'attendance',
  hr_payroll: 'advance',
  invoices: 'invoice',
  purchasing: 'purchase',
}

export function workflowItem(ctx: AccessContext, request: WorkflowRequest): ApprovalItem {
  const { row } = request
  const pending = row.status === 'pending'
  const mine = row.requesterId === ctx.userId
  const handler = workflowHandler(row)
  // Đơn bị từ chối mà module cho sửa: người gửi và quản trị viên mở thẳng bản ghi để gửi lại.
  const resubmit = row.status === 'rejected' && (mine || ctx.isAdmin) ? handler.resubmitHref?.(row) : undefined
  return {
    workflow: true,
    key: `workflow:${row.id}`,
    kind: KINDS[row.tableKey] ?? 'other',
    id: row.id,
    recordId: row.recordId,
    href: resubmit ?? handler.href?.(row) ?? `/approvals/requests/${row.id}`,
    mine,
    canWithdraw: mine && pending,
    code: row.code,
    tag: row.internal ? 'Nội bộ' : undefined,
    title: row.title,
    places: request.facilityName,
    detail: row.summary.map((s) => `${s.label}: ${s.value}`).join(' · '),
    amount: row.amount,
    requesterName: request.requesterName,
    createdAt: request.createdAt,
    state: pending ? 'waiting' : row.status === 'rejected' ? 'rejected' : 'done',
    stateLabel: pending ? `Chờ ${row.stepName}` : row.status === 'rejected' ? 'Từ chối' : 'Đã duyệt',
    action: request.canDecide ? 'approve' : resubmit ? 'resubmit' : null,
    decidedByName: request.decidedByName,
    decidedAt: row.decidedAt?.toISOString() ?? null,
    reason: row.rejectReason ?? '',
    blockedReason: pending ? ownRequestReason(ctx, row.requesterId, request.isApprover) : undefined,
  }
}

export const listWorkflowApprovalFeed = async (db: DB, ctx: AccessContext) =>
  (await listWorkflowRequests(db, ctx)).map((r) => workflowItem(ctx, r))

/** Một đơn cho popup: mục như trên danh sách và dòng thời gian các bước. */
export async function getWorkflowApproval(db: DB, ctx: AccessContext, id: string) {
  const request = await getWorkflowRequest(db, ctx, id)
  const extras = (await workflowHandler(request.row).detail?.(db, ctx, request.row)) ?? {}
  const { rows = [], ...rest } = extras
  return { item: workflowItem(ctx, request), steps: request.steps, summary: [...request.row.summary, ...rows], ...rest }
}

/** Đơn mới nhất của một bản ghi, cho liên kết theo mã bản ghi (Quỹ kế toán, tin cũ). */
export async function findWorkflowApprovalId(db: DB, ctx: AccessContext, tableKey: string, recordId: string) {
  const requests = await listWorkflowRequests(db, ctx)
  return requests.filter((r) => r.row.tableKey === tableKey && r.row.recordId === recordId).at(-1)?.row.id ?? null
}
