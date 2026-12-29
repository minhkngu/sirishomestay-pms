'use server'

import '@/modules/registrations'
import { revalidatePath } from 'next/cache'
import { db } from '@/db/client'
import { toActionResult } from '@/lib/action-result'
import { getAccessContext } from '../session'
import { deleteWorkflowRule, saveWorkflowRule } from './admin'
import { cancelApproval, decideApproval } from './service'

export async function decideWorkflowAction(input: unknown) {
  const ctx = await getAccessContext()
  return toActionResult(async () => {
    await decideApproval(db, ctx, input)
    revalidatePath('/approvals')
  })
}

export async function cancelWorkflowAction(id: string) {
  const ctx = await getAccessContext()
  return toActionResult(async () => {
    await cancelApproval(db, ctx, id)
    revalidatePath('/approvals')
  })
}

export async function saveWorkflowRuleAction(input: unknown) {
  const ctx = await getAccessContext()
  return toActionResult(async () => {
    await saveWorkflowRule(db, ctx, input)
    revalidatePath('/workflows')
    revalidatePath('/users')
  })
}

export async function deleteWorkflowRuleAction(id: string) {
  const ctx = await getAccessContext()
  return toActionResult(async () => {
    await deleteWorkflowRule(db, ctx, id)
    revalidatePath('/workflows')
    revalidatePath('/users')
  })
}
