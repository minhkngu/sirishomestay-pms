import { and, eq } from 'drizzle-orm'
import { userProfiles, workflowRules } from '@/db'
import type { DB } from '@/db/client'
import type { AccessContext, Permission } from '@/domain/access'

/** Dấu riêng của test: người dùng này đứng tên người duyệt đề nghị chi trên quy trình (không phải mã quyền thật). */
export const PAY_APPROVER = 'test:pay-approver' as Permission

type Point = { tableKey: string; actionKey: string; effectType: 'enter_table' | 'unlock_action' }
/** Nhóm điểm duyệt cài cùng nhau trong test, kèm chế độ mặc định. */
export const GATES = {
  'payment_requests.pay': {
    mode: 'always',
    points: [{ tableKey: 'payment_requests', actionKey: 'pay', effectType: 'unlock_action' }],
  },
  'hr_timesheet.attendance': {
    mode: 'always',
    points: [{ tableKey: 'hr_timesheet', actionKey: 'correction', effectType: 'enter_table' }],
  },
  'hr_payroll.advance': {
    mode: 'always',
    points: [{ tableKey: 'hr_payroll', actionKey: 'create_advance', effectType: 'enter_table' }],
  },
  'invoices.approve': {
    mode: 'off',
    points: [{ tableKey: 'invoices', actionKey: 'collect', effectType: 'unlock_action' }],
  },
  'purchases.approve': {
    mode: 'off',
    points: [{ tableKey: 'purchasing', actionKey: 'spend', effectType: 'unlock_action' }],
  },
} as const satisfies Record<string, { mode: 'off' | 'always'; points: readonly Point[] }>
export type GateKey = keyof typeof GATES

/** Đặt quy tắc duyệt cho một nhóm điểm: ai được duyệt (và nhận tin) trong test. */
export async function setGate(
  db: DB,
  gate: GateKey,
  values: {
    approverUserIds?: string[]
    mode?: 'off' | 'always' | 'amount_gte'
    minAmount?: number
    bypassForApprovers?: boolean
    notifyTelegram?: boolean
  } = {},
) {
  const step = {
    enabled: (values.mode ?? GATES[gate].mode) !== 'off',
    minAmount: values.minAmount ?? 0,
    approverUserIds: values.approverUserIds ?? [],
    bypassForApprovers: values.bypassForApprovers ?? false,
    notifyApprovers: values.notifyTelegram ?? true,
  }
  for (const point of GATES[gate].points)
    await db
      .insert(workflowRules)
      .values({ ...point, stepName: 'Duyệt', ...step })
      .onConflictDoUpdate({
        target: [workflowRules.tableKey, workflowRules.actionKey, workflowRules.stepOrder],
        set: step,
      })
}

/** Người dùng test mang dấu `PAY_APPROVER` thì đứng tên người duyệt trên quy trình; quản trị viên thì đánh dấu ở DB. */
export async function enrolPayApprover<T extends AccessContext>(db: DB, ctx: T): Promise<T> {
  if (ctx.isAdmin) await db.update(userProfiles).set({ isAdmin: true }).where(eq(userProfiles.id, ctx.userId))
  if (!ctx.permissions.has(PAY_APPROVER)) return ctx
  const pay = and(eq(workflowRules.tableKey, 'payment_requests'), eq(workflowRules.actionKey, 'pay'))
  for (const rule of await db.select().from(workflowRules).where(pay))
    await db
      .update(workflowRules)
      .set({ approverUserIds: [...rule.approverUserIds, ctx.userId] })
      .where(eq(workflowRules.id, rule.id))
  return ctx
}
