import type { DB } from '@/db/client'
import type { AccessContext } from '@/domain/access'
import { approvalViews } from '@/domain/approvals'
import { listWorkflowApprovalFeed } from './workflow-feed'

/** Đơn cần duyệt và lịch sử duyệt của mọi menu, đọc từ một nguồn là `record_approvals`. */
export async function getApprovals(db: DB, ctx: AccessContext) {
  return approvalViews(await listWorkflowApprovalFeed(db, ctx))
}
export type Approvals = Awaited<ReturnType<typeof getApprovals>>
