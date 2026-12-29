import { notFound, redirect } from 'next/navigation'
import { db } from '@/db/client'
import { findWorkflowApprovalId } from '@/modules/approvals'
import { getAccessContext } from '@/modules/platform'

/** Liên kết cũ trong tin Telegram trỏ theo mã khoản ứng: chuyển sang đơn duyệt của nó. */
export default async function AdvanceApprovalPage({ params }: { params: Promise<{ id: string }> }) {
  const [ctx, { id }] = await Promise.all([getAccessContext(), params])
  const approval = await findWorkflowApprovalId(db, ctx, 'hr_payroll', id)
  if (!approval) notFound()
  redirect(`/approvals/requests/${approval}`)
}
