'use server'

import '@/modules/registrations'

import { revalidatePath } from 'next/cache'
import { db } from '@/db/client'
import { toActionResult, type ActionResult } from '@/lib/action-result'
import { getAccessContext } from '@/modules/platform'
import { resetUserTableRule, saveRoleTableRule, saveUserTableRule } from './service'

export async function saveRoleTableRuleAction(input: unknown): Promise<ActionResult> {
  const ctx = await getAccessContext()
  return toActionResult(async () => {
    await saveRoleTableRule(db, ctx, input)
    revalidatePath('/users')
  })
}

export async function saveUserTableRuleAction(input: unknown): Promise<ActionResult> {
  const ctx = await getAccessContext()
  return toActionResult(async () => {
    await saveUserTableRule(db, ctx, input)
    // Quyền đổi thì menu và các trang đang mở cũng đổi theo.
    revalidatePath('/', 'layout')
  })
}

export async function resetUserTableRuleAction(input: unknown): Promise<ActionResult> {
  const ctx = await getAccessContext()
  return toActionResult(async () => {
    await resetUserTableRule(db, ctx, input)
    revalidatePath('/', 'layout')
  })
}
