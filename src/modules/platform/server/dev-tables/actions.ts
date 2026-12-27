'use server'

import '@/modules/registrations'

import { revalidatePath } from 'next/cache'
import { db } from '@/db/client'
import { toActionResult, type ActionResult } from '@/lib/action-result'
import { getAccessContext } from '../session'
import { deleteDevRow, insertDevRow, updateDevRow } from './service'

async function run(write: typeof insertDevRow, input: unknown): Promise<ActionResult> {
  const ctx = await getAccessContext()
  return toActionResult(async () => {
    await write(db, ctx, input)
    revalidatePath('/dev/tables')
  })
}

export async function insertDevRowAction(input: unknown): Promise<ActionResult> {
  return run(insertDevRow, input)
}

export async function updateDevRowAction(input: unknown): Promise<ActionResult> {
  return run(updateDevRow, input)
}

export async function deleteDevRowAction(input: unknown): Promise<ActionResult> {
  return run(deleteDevRow, input)
}
