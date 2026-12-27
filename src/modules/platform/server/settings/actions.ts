'use server'

import '@/modules/registrations'

import { revalidatePath, updateTag } from 'next/cache'
import { db } from '@/db/client'
import { getAccessContext } from '../session'
import { toActionResult } from '@/lib/action-result'
import { updateSettings, type Settings } from './service'

export async function updateSettingsAction(input: Partial<Settings>) {
  const ctx = await getAccessContext()
  return toActionResult(async () => {
    const s = await updateSettings(db, ctx, input)
    updateTag('app-settings')
    revalidatePath('/', 'layout')
    return s
  })
}
