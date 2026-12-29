import { notFound } from 'next/navigation'
import { db } from '@/db/client'
import { NotFoundError } from '@/domain/errors'
import { getWorkflowApproval } from '@/modules/approvals'
import { RequestDetail } from '@/modules/approvals/ui'
import { getAccessContext } from '@/modules/platform'

export async function RequestContent({ id }: { id: string }) {
  const ctx = await getAccessContext()
  const detail = await getWorkflowApproval(db, ctx, id).catch((error) => {
    if (error instanceof NotFoundError) notFound()
    throw error
  })
  return <RequestDetail {...detail} />
}
