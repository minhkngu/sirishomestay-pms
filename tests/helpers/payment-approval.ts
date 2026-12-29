/** Duyệt, từ chối phiếu chi trong test: quyết bước đang chờ trên quy trình, như trang Duyệt và Telegram làm. */
import type { DB } from '@/db/client'
import type { AccessContext } from '@/domain/access'
import { ValidationError } from '@/domain/errors'
import { decideApproval, pendingApproval } from '@/modules/platform'

async function decide(db: DB, ctx: AccessContext, recordId: string, approve: boolean, reason?: string) {
  const waiting = await pendingApproval(db, 'payment_requests', 'pay', recordId)
  if (!waiting) throw new ValidationError('Đơn này đã được xử lý')
  await decideApproval(db, ctx, { id: waiting.id, approve, reason })
}

export const approvePayment = (db: DB, ctx: AccessContext, id: string) => decide(db, ctx, id, true)

export const rejectPayment = (db: DB, ctx: AccessContext, id: string, reason: string) =>
  decide(db, ctx, id, false, reason)
