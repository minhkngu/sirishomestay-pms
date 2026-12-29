'use server'

import '@/modules/registrations'

import { db } from '@/db/client'
import { getAccessContext } from '@/modules/platform'
import { toActionResult } from '@/lib/action-result'
import { ValidationError } from '@/domain/errors'
import { z } from 'zod'
import { searchCustomers } from './service'

const searchSchema = z.object({
  q: z.string().max(100).optional(),
  purpose: z.enum(['stay', 'deposit', 'contract', 'occupant']),
  facilityId: z.uuid().optional(),
})

/** Tìm khách để chọn ở form: chỉ trả trường tối thiểu, đã lọc theo quyền và phạm vi của người dùng. */
export async function searchCustomersAction(input: unknown) {
  const ctx = await getAccessContext()
  return toActionResult(async () => {
    const parsed = searchSchema.safeParse(input)
    if (!parsed.success) throw new ValidationError('Từ khoá tìm kiếm chưa hợp lệ')
    return searchCustomers(db, ctx, parsed.data)
  })
}
