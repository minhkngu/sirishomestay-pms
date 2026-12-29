'use server'
import '@/modules/registrations'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { db } from '@/db/client'
import { toActionResult } from '@/lib/action-result'
import { parseInput } from '@/lib/zod-errors'
import { getAccessContext, getStorage } from '@/modules/platform'
import {
  deleteAdjustment,
  deleteSalaryAdvance,
  deleteViolationRule,
  recordAllowance,
  recordBonus,
  updateBonus,
  recordSalaryAdvance,
  recordViolation,
  saveViolationRule,
  updateAllowance,
  updateSalaryAdvance,
  updateViolation,
  setSalaryAdvanceStatus,
} from './service'
import { runAfterSafe } from '@/lib/telegram/run-after'
import { notifyAdvanceApproved } from './notify'
import { approveSalaryAdvance, cancelSalaryAdvanceRequest, rejectSalaryAdvance, requestSalaryAdvance } from './requests'

export async function saveViolationRuleAction(input: unknown) {
  const ctx = await getAccessContext()
  return toActionResult(async () => {
    const result = await saveViolationRule(db, ctx, input)
    revalidatePath('/settings')
    revalidatePath('/hr/payroll')
    revalidatePath('/hr/advances')
    revalidatePath('/my-advances')
    revalidatePath('/my-payroll')
    revalidatePath('/hr/violations')
    revalidatePath('/my-violations')
    return result
  })
}
export async function recordViolationAction(input: unknown) {
  const ctx = await getAccessContext()
  return toActionResult(async () => {
    const result = await recordViolation(db, ctx, input)
    revalidatePath('/hr/payroll')
    revalidatePath('/hr/advances')
    revalidatePath('/my-advances')
    revalidatePath('/my-payroll')
    revalidatePath('/hr/violations')
    revalidatePath('/my-violations')
    return result
  })
}
export async function recordAllowanceAction(input: unknown) {
  const ctx = await getAccessContext()
  return toActionResult(async () => {
    const result = await recordAllowance(db, ctx, input)
    revalidatePath('/hr/payroll')
    revalidatePath('/hr/advances')
    revalidatePath('/my-advances')
    revalidatePath('/my-payroll')
    revalidatePath('/hr/violations')
    revalidatePath('/my-violations')
    return result
  })
}
export async function recordSalaryAdvanceAction(input: unknown) {
  const ctx = await getAccessContext()
  return toActionResult(async () => {
    const result = await recordSalaryAdvance(db, ctx, input)
    if ((input as { notify?: unknown } | null)?.notify === true)
      runAfterSafe(async () => void (await notifyAdvanceApproved(db, result)))
    revalidatePath('/payments')
    revalidatePath('/hr/payroll')
    revalidatePath('/hr/advances')
    revalidatePath('/my-advances')
    revalidatePath('/my-payroll')
    revalidatePath('/hr/violations')
    revalidatePath('/my-violations')
    return result
  })
}
export async function updateSalaryAdvanceAction(input: unknown) {
  const ctx = await getAccessContext()
  return toActionResult(async () => {
    const result = await updateSalaryAdvance(db, ctx, input)
    revalidatePath('/payments')
    revalidatePath('/hr/payroll')
    revalidatePath('/hr/advances')
    revalidatePath('/my-advances')
    revalidatePath('/my-payroll')
    return result
  })
}
const revalidatePayroll = () => {
  for (const path of ['/hr/payroll', '/hr/advances', '/hr/violations', '/settings']) revalidatePath(path)
}
export async function updateViolationAction(input: unknown) {
  const ctx = await getAccessContext()
  return toActionResult(async () => {
    const result = await updateViolation(db, ctx, input)
    revalidatePayroll()
    return result
  })
}
export async function updateAllowanceAction(input: unknown) {
  const ctx = await getAccessContext()
  return toActionResult(async () => {
    const result = await updateAllowance(db, ctx, input)
    revalidatePayroll()
    return result
  })
}
export async function recordBonusAction(input: unknown) {
  const ctx = await getAccessContext()
  return toActionResult(async () => {
    const result = await recordBonus(db, ctx, input)
    revalidatePayroll()
    return result
  })
}
export async function updateBonusAction(input: unknown) {
  const ctx = await getAccessContext()
  return toActionResult(async () => {
    const result = await updateBonus(db, ctx, input)
    revalidatePayroll()
    return result
  })
}
export async function deleteAdjustmentAction(id: string) {
  const ctx = await getAccessContext()
  return toActionResult(async () => {
    await deleteAdjustment(db, ctx, id)
    revalidatePayroll()
  })
}
export async function deleteSalaryAdvanceAction(id: string) {
  const ctx = await getAccessContext()
  return toActionResult(async () => {
    await deleteSalaryAdvance(db, ctx, getStorage(), id)
    revalidatePath('/payments')
    revalidatePayroll()
  })
}
export async function deleteViolationRuleAction(id: string) {
  const ctx = await getAccessContext()
  return toActionResult(async () => {
    const result = await deleteViolationRule(db, ctx, id)
    revalidatePayroll()
    return result
  })
}

export async function setSalaryAdvanceStatusAction(input: unknown) {
  const ctx = await getAccessContext()
  return toActionResult(async () => {
    const result = await setSalaryAdvanceStatus(db, ctx, input)
    revalidatePath('/my-payroll')
    revalidatePath('/payments')
    revalidatePath('/hr/advances')
    revalidatePath('/my-advances')
    return result
  })
}

const idOf = (id: unknown) => parseInput(z.uuid(), id)

function revalidateRequests() {
  revalidatePath('/my-advances')
  revalidatePath('/hr/advances')
  revalidatePath('/hr/payroll')
  revalidatePath('/approvals')
}

export async function requestSalaryAdvanceAction(input: unknown) {
  const ctx = await getAccessContext()
  return toActionResult(async () => {
    const row = await requestSalaryAdvance(db, ctx, input)
    // Còn chờ duyệt thì quy trình đã nhắn người duyệt.
    if (row.status === 'pending') runAfterSafe(() => notifyAdvanceApproved(db, row))
    revalidateRequests()
    return { id: row.id, ready: row.status === 'pending' }
  })
}

export async function cancelSalaryAdvanceRequestAction(id: string) {
  const ctx = await getAccessContext()
  return toActionResult(async () => {
    await cancelSalaryAdvanceRequest(db, ctx, idOf(id))
    revalidateRequests()
  })
}

export async function approveSalaryAdvanceAction(id: string) {
  const ctx = await getAccessContext()
  return toActionResult(async () => {
    await approveSalaryAdvance(db, ctx, idOf(id))
    revalidateRequests()
  })
}

export async function rejectSalaryAdvanceAction(input: unknown) {
  const ctx = await getAccessContext()
  return toActionResult(async () => {
    await rejectSalaryAdvance(db, ctx, input)
    revalidateRequests()
  })
}
