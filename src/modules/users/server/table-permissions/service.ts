import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { roleFieldPermissions, roles, roleTablePermissions } from '@/db'
import type { DB } from '@/db/client'
import { NotFoundError, type AccessContext } from '@/domain/access'
import { ValidationError } from '@/domain/errors'
import { recordAudit } from '@/modules/platform'
import {
  normalizeRule,
  TABLES,
  type EditRowScope,
  type FieldLevel,
  type TableLevel,
  type TableRule,
  type ViewRowScope,
} from '../../domain/advanced-permissions'

/** Quy tắc đã lưu, khoá theo `roleId:tableKey`. */
export type SavedRules = Record<string, TableRule>
export const ruleKey = (roleId: string, tableKey: string) => `${roleId}:${tableKey}`

const assertAdmin = (ctx: AccessContext) => {
  if (!ctx.isAdmin) throw new NotFoundError()
}

export async function listRoleTableRules(db: DB, ctx: AccessContext): Promise<SavedRules> {
  assertAdmin(ctx)
  const [tables, fields] = await Promise.all([
    db.select().from(roleTablePermissions),
    db.select().from(roleFieldPermissions),
  ])
  return Object.fromEntries(
    tables.map((t) => [
      ruleKey(t.roleId, t.tableKey),
      {
        tableAccess: t.tableAccess as TableLevel,
        canAdd: t.canAdd,
        canDelete: t.canDelete,
        editRowScope: t.editRowScope as EditRowScope,
        viewRowScope: t.viewRowScope as ViewRowScope,
        includeInternal: t.includeInternal,
        fields: Object.fromEntries(
          fields
            .filter((f) => f.roleId === t.roleId && f.tableKey === t.tableKey)
            .map((f) => [f.fieldKey, f.fieldAccess as FieldLevel]),
        ),
      },
    ]),
  )
}

const input = z.object({
  roleId: z.uuid(),
  tableKey: z.string(),
  tableAccess: z.enum(['none', 'view', 'edit', 'manage']),
  canAdd: z.boolean(),
  canDelete: z.boolean(),
  editRowScope: z.enum(['none', 'own', 'facilities', 'all']),
  viewRowScope: z.enum(['editable_only', 'own', 'facilities', 'all']),
  includeInternal: z.boolean(),
  fields: z.record(z.string(), z.enum(['hidden', 'view', 'edit'])),
})

export async function saveRoleTableRule(db: DB, ctx: AccessContext, raw: unknown): Promise<void> {
  assertAdmin(ctx)
  const parsed = input.safeParse(raw)
  if (!parsed.success) throw new ValidationError('Dữ liệu quyền không hợp lệ')
  const { roleId, tableKey, ...rest } = parsed.data
  const table = TABLES.find((t) => t.key === tableKey)
  if (!table) throw new ValidationError('Không có bảng này')
  const rule = normalizeRule(table, rest)
  await db.transaction(async (tx) => {
    const [role] = await tx.select().from(roles).where(eq(roles.id, roleId))
    if (!role) throw new NotFoundError()
    if (role.isSystem) throw new ValidationError('Vai trò hệ thống luôn toàn quyền, không sửa được')
    const { fields, ...columns } = rule
    const values = { roleId, tableKey, ...columns, updatedAt: new Date() }
    await tx
      .insert(roleTablePermissions)
      .values(values)
      .onConflictDoUpdate({ target: [roleTablePermissions.roleId, roleTablePermissions.tableKey], set: values })
    await tx
      .delete(roleFieldPermissions)
      .where(and(eq(roleFieldPermissions.roleId, roleId), eq(roleFieldPermissions.tableKey, tableKey)))
    await tx
      .insert(roleFieldPermissions)
      .values(Object.entries(fields).map(([fieldKey, fieldAccess]) => ({ roleId, tableKey, fieldKey, fieldAccess })))
    await recordAudit(tx, ctx, {
      action: 'update',
      entity: 'role_table_permission',
      entityId: roleId,
      summary: `Lưu quyền bảng ${tableKey} của vai trò ${role.name}`,
      after: rule,
    })
  })
}
