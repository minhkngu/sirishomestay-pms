import { db } from '@/db/client'
import { getApprovals } from '@/modules/approvals'
import { ApprovalList } from '@/modules/approvals/ui'
import { getAccessContext } from '@/modules/platform'

export default async function ApprovalsPage() {
  const ctx = await getAccessContext()
  return <ApprovalList approvals={await getApprovals(db, ctx)} />
}
