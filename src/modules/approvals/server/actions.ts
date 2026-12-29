'use server'

import '@/modules/registrations'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { db } from '@/db/client'
import { toActionResult } from '@/lib/action-result'
import { runAfterSafe } from '@/lib/telegram/run-after'
import { notifyAdvancePaid } from '@/modules/hr-payroll'
import { getAccessContext } from '@/modules/platform'
import { payApprovedAdvance } from './pay-advance'

const noteInput = z.object({ note: z.string().max(1000).optional() })

export async function payApprovedAdvanceAction(input: unknown) {
  const ctx = await getAccessContext()
  return toActionResult(async () => {
    // Đọc ghi chú trước khi chi: sai thì dừng khi tiền chưa ghi.
    const { note } = noteInput.parse(input)
    const { advance } = await payApprovedAdvance(db, ctx, input)
    for (const path of [
      '/approvals',
      '/payments',
      '/hr/advances',
      '/my-advances',
      '/finance-cash',
      '/hr/payroll',
      '/my-payroll',
    ])
      revalidatePath(path)
    // Tiền đã ghi xong: tin Telegram gửi sau, lỗi gửi không làm hỏng khoản chi.
    runAfterSafe(() => notifyAdvancePaid(db, ctx, { id: advance.id, note }))
  })
}
