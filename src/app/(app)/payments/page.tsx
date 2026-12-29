import { db } from '@/db/client'
import { can, canView } from '@/domain/access'
import { payApprovedAdvanceAction } from '@/modules/approvals/actions'
import { listEmployeeOptions } from '@/modules/hr'
import { listPayableAdvances } from '@/modules/hr-payroll'
import { isAwaitingApproval, listRequests } from '@/modules/payments'
import { PaymentList } from '@/modules/payments/ui'
import { getAccessContext } from '@/modules/platform'

/** Tab đang xem nằm ở `?status=` và đổi tại trình duyệt, nên trang nạp đủ cả hai tab một lần. */
export default async function PaymentsPage() {
  const ctx = await getAccessContext()
  const [rows, due, paid, employees] = await Promise.all([
    listRequests(db, ctx),
    listPayableAdvances(db, ctx),
    listPayableAdvances(db, ctx, 'paid'),
    can(ctx, 'hr_payroll') ? listEmployeeOptions(db, ctx, 'hr_payroll') : undefined,
  ])
  return (
    <PaymentList
      // Phiếu chờ duyệt, bị từ chối ở trang Duyệt: Đề nghị chi chỉ nhận phiếu đã qua duyệt.
      rows={rows.filter((r) => !isAwaitingApproval(r))}
      advances={{ due, paid }}
      employees={employees}
      payAdvanceAction={payApprovedAdvanceAction}
      sheetHref={canView(ctx, 'hr_payroll') ? '/hr/advances' : undefined}
    />
  )
}
