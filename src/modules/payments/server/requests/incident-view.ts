import { sql } from 'drizzle-orm'
import { paymentRequests } from '@/db'
import { registerIncidentViewGrant } from '@/modules/leasing'
import { recordApproverIds, recordGates } from '@/modules/platform'
import { canReachRequest, canSeeRequest } from '../../domain/payment-request'
import type { PaymentRequestRow } from './service'

/**
 * Xem được sự cố dù không có tên trong đó: người duyệt của phiếu đang chờ duyệt chứa sự cố;
 * phiếu đã chi, hoặc chờ chi mà không vướng quy trình, thì mọi người xem được phiếu.
 */
export function registerPaymentIncidentView() {
  registerIncidentViewGrant(async (db, ctx, incidentId) => {
    // Sự cố chi được nhiều lần nên không giữ khoá nguồn: tìm theo các dòng trong phiếu.
    const line = JSON.stringify([{ type: 'incident', sourceId: incidentId }])
    const rows = await db
      .select()
      .from(paymentRequests)
      .where(sql`${paymentRequests.data}::jsonb -> 'lines' @> ${line}::jsonb`)
    const requests = rows as PaymentRequestRow[]
    const gates = await recordGates(
      db,
      'payment_requests',
      'pay',
      requests.map((r) => r.id),
    )
    for (const r of requests) {
      const state = r.status === 'paid' ? undefined : gates.get(r.id)?.state
      if (state === 'pending') {
        const approvers = await recordApproverIds(db, 'payment_requests', 'pay', r.id)
        if (approvers.has(ctx.userId) && canReachRequest(ctx, r)) return true
      } else if (state !== 'rejected' && canSeeRequest(ctx, r)) return true
    }
    return false
  })
}
