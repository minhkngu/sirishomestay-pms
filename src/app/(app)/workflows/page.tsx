import { notFound, redirect } from 'next/navigation'
import { db } from '@/db/client'
import { canView } from '@/domain/access'
import { getAccessContext, getWorkflowAdmin } from '@/modules/platform'
import { WorkflowBoard } from '@/modules/platform/ui'

export default async function WorkflowsPage() {
  const ctx = await getAccessContext()
  if (!ctx.isAdmin) {
    if (canView(ctx, 'settings')) redirect('/workflows/telegram')
    notFound()
  }
  return <WorkflowBoard data={await getWorkflowAdmin(db, ctx)} />
}
