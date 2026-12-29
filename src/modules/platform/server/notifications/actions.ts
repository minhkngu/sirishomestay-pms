'use server'

import '@/modules/registrations'

import { db } from '@/db/client'
import { toActionResult } from '@/lib/action-result'
import { getAccessContext } from '../session'
import { markAllNotificationsRead, markNotificationRead } from './service'

// Không revalidatePath: chuông tự giữ số chưa đọc ở trình duyệt, không tải lại cả trang.

export async function markNotificationReadAction(id: unknown) {
  const ctx = await getAccessContext()
  return toActionResult(async () => {
    await markNotificationRead(db, ctx, id)
    return {}
  })
}

export async function markAllNotificationsReadAction() {
  const ctx = await getAccessContext()
  return toActionResult(async () => {
    await markAllNotificationsRead(db, ctx)
    return {}
  })
}
