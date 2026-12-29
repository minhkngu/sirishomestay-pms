'use server'

import '@/modules/registrations'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { db } from '@/db/client'
import { toActionResult } from '@/lib/action-result'
import { parseInput } from '@/lib/zod-errors'
import { getAccessContext, getStorage } from '@/modules/platform'
import { saveCorrectionNotice } from './notice'
import {
  approveCorrection,
  cancelCorrection,
  createCorrection,
  getCorrectionDay,
  rejectCorrection,
  submitCorrection,
} from './service'

const idOf = (id: unknown) => parseInput(z.uuid(), id)

function revalidate() {
  revalidatePath('/my-schedule')
  revalidatePath('/approvals')
  revalidatePath('/hr/attendance')
  revalidatePath('/hr/timesheet')
}

/** Chỉ đọc: bản ghi, ca và mẫu ca của một ngày cho form yêu cầu. */
export async function getCorrectionDayAction(day: string) {
  const ctx = await getAccessContext()
  return toActionResult(() => getCorrectionDay(db, ctx, parseInput(z.iso.date(), day)))
}

export async function createCorrectionAction(input: unknown) {
  const ctx = await getAccessContext()
  return toActionResult(async () => ({ id: (await createCorrection(db, ctx, input)).id }))
}

export async function submitCorrectionAction(id: string) {
  const ctx = await getAccessContext()
  return toActionResult(async () => {
    const { status } = await submitCorrection(db, ctx, idOf(id))
    revalidate()
    return { applied: status === 'approved' }
  })
}

export async function cancelCorrectionAction(id: string) {
  const ctx = await getAccessContext()
  return toActionResult(async () => {
    await cancelCorrection(db, ctx, getStorage(), idOf(id))
    revalidate()
  })
}

export async function approveCorrectionAction(id: string) {
  const ctx = await getAccessContext()
  return toActionResult(async () => {
    await approveCorrection(db, ctx, idOf(id))
    revalidate()
  })
}

export async function rejectCorrectionAction(input: unknown) {
  const ctx = await getAccessContext()
  return toActionResult(async () => {
    await rejectCorrection(db, ctx, input)
    revalidate()
  })
}

export async function saveCorrectionNoticeAction(input: unknown) {
  const ctx = await getAccessContext()
  return toActionResult(async () => {
    const notice = await saveCorrectionNotice(db, ctx, input)
    revalidatePath('/workflows/telegram')
    return notice
  })
}
