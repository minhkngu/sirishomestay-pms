'use server'

import '@/modules/registrations'

import { revalidatePath } from 'next/cache'
import { db } from '@/db/client'
import { toActionResult, type ActionResult } from '@/lib/action-result'
import { getAccessContext } from '@/modules/platform'
import { saveRoleTableRule } from './service'

export async function saveRoleTableRuleAction(input: unknown): Promise<ActionResult> {
  const ctx = await getAccessContext()
  return toActionResult(async () => {
    await saveRoleTableRule(db, ctx, input)
    revalidatePath('/users')
  })
}
