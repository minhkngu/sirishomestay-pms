import { and, asc, eq, ne } from 'drizzle-orm'
import { facilities, roles, userProfiles, workflowRules } from '@/db'
import type { DB } from '@/db/client'
import { workflowPoint } from '@/core/table-registry'
import type { AccessContext } from '@/domain/access'
import { NotFoundError, ValidationError } from '@/domain/errors'
import { workflowRuleInput, type WorkflowRuleInput } from '../../domain/workflow-admin'
import { recordAudit } from '../audit'
import { listTelegramGroups } from '../telegram-notifications'
import { destinationLabel } from '@/lib/telegram/destination'
import { workflowTemplateOf } from '@/lib/telegram/workflow-templates'
import { loadWorkflowRules } from './store'

/** Dữ liệu cho màn Quy trình và khối quy trình trong Bảng quyền; chỉ quản trị viên. */
export async function getWorkflowAdmin(db: DB, ctx: AccessContext) {
  if (!ctx.isAdmin) throw new NotFoundError()
  const [rules, roleRows, people, groups, facilityRows] = await Promise.all([
    loadWorkflowRules(db),
    db.select({ id: roles.id, name: roles.name }).from(roles).orderBy(asc(roles.name)),
    db
      .select({ id: userProfiles.id, name: userProfiles.fullName })
      .from(userProfiles)
      .where(eq(userProfiles.isActive, true))
      .orderBy(asc(userProfiles.fullName)),
    listTelegramGroups(db, ctx),
    db
      .select({ id: facilities.id, name: facilities.name })
      .from(facilities)
      .where(eq(facilities.isActive, true))
      .orderBy(asc(facilities.name)),
  ])
  return {
    rules: rules.map((r): WorkflowRuleInput & { id: string } => ({
      id: r.id,
      tableKey: r.tableKey,
      actionKey: r.actionKey,
      stepOrder: r.stepOrder,
      stepName: r.stepName,
      enabled: r.enabled,
      minAmount: r.minAmount,
      facilityIds: r.facilityIds,
      onlyNonInternal: r.onlyNonInternal,
      bypassForApprovers: r.bypassForApprovers,
      approverRoleIds: r.approverRoleIds,
      approverUserIds: r.approverUserIds,
      notifyApprovers: r.notifyApprovers,
      notifyNextActor: r.notifyNextActor,
      telegramGroupId: r.telegramGroupId,
      telegramTemplate: r.telegramTemplate,
    })),
    roles: roleRows,
    people,
    groups: groups.filter((g) => g.isActive).map((g) => ({ id: g.id, label: destinationLabel(g) })),
    facilities: facilityRows,
  }
}
export type WorkflowAdmin = Awaited<ReturnType<typeof getWorkflowAdmin>>

export async function saveWorkflowRule(db: DB, ctx: AccessContext, raw: unknown): Promise<string> {
  if (!ctx.isAdmin) throw new NotFoundError()
  const parsed = workflowRuleInput.safeParse(raw)
  if (!parsed.success) throw new ValidationError(parsed.error.issues[0].message)
  const { id, ...input } = parsed.data
  const point = workflowPoint(input.tableKey, input.actionKey)
  if (!point) throw new ValidationError('Nút này không gắn được quy trình duyệt')
  // Đúng bằng mẫu mặc định thì lưu rỗng, để sau đổi mẫu mặc định là bước này đổi theo.
  const template = input.telegramTemplate.trim()
  const values = {
    ...input,
    telegramTemplate: template === workflowTemplateOf(input.tableKey, input.actionKey).defaultTemplate ? '' : template,
    effectType: point.effect,
    minAmount: point.hasAmount ? input.minAmount : 0,
    facilityIds: [...new Set(input.facilityIds)],
    approverRoleIds: [...new Set(input.approverRoleIds)],
    approverUserIds: [...new Set(input.approverUserIds)],
    updatedBy: ctx.userId,
    updatedAt: new Date(),
  }
  return db.transaction(async (tx) => {
    const [taken] = await tx
      .select({ id: workflowRules.id })
      .from(workflowRules)
      .where(
        and(
          eq(workflowRules.tableKey, input.tableKey),
          eq(workflowRules.actionKey, input.actionKey),
          eq(workflowRules.stepOrder, input.stepOrder),
          id ? ne(workflowRules.id, id) : undefined,
        ),
      )
    if (taken) throw new ValidationError(`Nút này đã có bước ${input.stepOrder}`)
    const [row] = id
      ? await tx.update(workflowRules).set(values).where(eq(workflowRules.id, id)).returning()
      : await tx.insert(workflowRules).values(values).returning()
    if (!row) throw new NotFoundError()
    await recordAudit(tx, ctx, {
      action: id ? 'update' : 'create',
      entity: 'workflow_rule',
      entityId: row.id,
      summary: `${id ? 'Sửa' : 'Thêm'} bước duyệt "${row.stepName}" của ${point.label}`,
      after: row,
    })
    return row.id
  })
}

export async function deleteWorkflowRule(db: DB, ctx: AccessContext, id: string): Promise<void> {
  if (!ctx.isAdmin) throw new NotFoundError()
  await db.transaction(async (tx) => {
    const [row] = await tx.delete(workflowRules).where(eq(workflowRules.id, id)).returning()
    if (!row) throw new NotFoundError()
    await recordAudit(tx, ctx, {
      action: 'delete',
      entity: 'workflow_rule',
      entityId: row.id,
      summary: `Xoá bước duyệt "${row.stepName}"`,
      before: row,
    })
  })
}
