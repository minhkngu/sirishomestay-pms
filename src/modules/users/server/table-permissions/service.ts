import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import {
  roleFieldPermissions,
  roles,
  roleTablePermissions,
  userFieldPermissions,
  userProfiles,
  userTablePermissions,
} from '@/db'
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
import { ruleFields, type UserTableChanges } from './schemas'

/** Quy tắc đã lưu, khoá theo `chủ:tableKey` (chủ là vai trò hoặc người dùng). */
export type SavedRules = Record<string, TableRule>
export const ruleKey = (ownerId: string, tableKey: string) => `${ownerId}:${tableKey}`

const assertAdmin = (ctx: AccessContext) => {
  if (!ctx.isAdmin) throw new NotFoundError()
}

type TableRow = {
  tableKey: string
  tableAccess: string
  canAdd: boolean
  canDelete: boolean
  editRowScope: string
  viewRowScope: string
  includeInternal: boolean
}
type FieldRow = { tableKey: string; fieldKey: string; fieldAccess: string }

function savedRules(
  tables: (TableRow & { ownerId: string })[],
  fields: (FieldRow & { ownerId: string })[],
): SavedRules {
  return Object.fromEntries(
    tables.map((t) => [
      ruleKey(t.ownerId, t.tableKey),
      {
        tableAccess: t.tableAccess as TableLevel,
        canAdd: t.canAdd,
        canDelete: t.canDelete,
        editRowScope: t.editRowScope as EditRowScope,
        viewRowScope: t.viewRowScope as ViewRowScope,
        includeInternal: t.includeInternal,
        fields: Object.fromEntries(
          fields
            .filter((f) => f.ownerId === t.ownerId && f.tableKey === t.tableKey)
            .map((f) => [f.fieldKey, f.fieldAccess as FieldLevel]),
        ),
      },
    ]),
  )
}

export async function listRoleTableRules(db: DB, ctx: AccessContext): Promise<SavedRules> {
  assertAdmin(ctx)
  const [tables, fields] = await Promise.all([
    db.select().from(roleTablePermissions),
    db.select().from(roleFieldPermissions),
  ])
  return savedRules(
    tables.map((t) => ({ ...t, ownerId: t.roleId })),
    fields.map((f) => ({ ...f, ownerId: f.roleId })),
  )
}

/** Quy tắc chỉnh riêng của mọi người, khoá theo `userId:tableKey`. */
export async function listUserTableRules(db: DB, ctx: AccessContext): Promise<SavedRules> {
  assertAdmin(ctx)
  const [tables, fields] = await Promise.all([
    db.select().from(userTablePermissions),
    db.select().from(userFieldPermissions),
  ])
  return savedRules(
    tables.map((t) => ({ ...t, ownerId: t.userId })),
    fields.map((f) => ({ ...f, ownerId: f.userId })),
  )
}

const ruleShape = { tableKey: z.string(), ...ruleFields }
const roleInput = z.object({ roleId: z.uuid(), ...ruleShape })
const userInput = z.object({ userId: z.uuid(), ...ruleShape })
const resetInput = z.object({ userId: z.uuid(), tableKey: z.string() })

function parse<T>(schema: z.ZodType<T>, raw: unknown): T {
  const parsed = schema.safeParse(raw)
  if (!parsed.success) throw new ValidationError('Dữ liệu quyền không hợp lệ')
  return parsed.data
}

function tableSpec(tableKey: string) {
  const table = TABLES.find((t) => t.key === tableKey)
  if (!table) throw new ValidationError('Không có bảng này')
  return table
}

export async function saveRoleTableRule(db: DB, ctx: AccessContext, raw: unknown): Promise<void> {
  assertAdmin(ctx)
  const { roleId, tableKey, ...rest } = parse(roleInput, raw)
  const rule = normalizeRule(tableSpec(tableKey), rest)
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

async function userTarget(tx: Pick<DB, 'select'>, userId: string) {
  const [user] = await tx.select().from(userProfiles).where(eq(userProfiles.id, userId))
  if (!user) throw new NotFoundError()
  return user
}

type Owner = { id: string; fullName: string }
type Tx = Pick<DB, 'insert' | 'delete'>

/** Ghi quy tắc riêng của một bảng trong giao dịch đang mở. */
async function writeUserRule(tx: Tx, ctx: AccessContext, user: Owner, tableKey: string, rule: TableRule) {
  const userId = user.id
  const { fields, ...columns } = rule
  const values = { userId, tableKey, ...columns, updatedAt: new Date() }
  await tx
    .insert(userTablePermissions)
    .values(values)
    .onConflictDoUpdate({ target: [userTablePermissions.userId, userTablePermissions.tableKey], set: values })
  await tx
    .delete(userFieldPermissions)
    .where(and(eq(userFieldPermissions.userId, userId), eq(userFieldPermissions.tableKey, tableKey)))
  const fieldRows = Object.entries(fields).map(([fieldKey, fieldAccess]) => ({
    userId,
    tableKey,
    fieldKey,
    fieldAccess,
  }))
  if (fieldRows.length) await tx.insert(userFieldPermissions).values(fieldRows)
  await recordAudit(tx, ctx, {
    action: 'update',
    entity: 'user_table_permission',
    entityId: userId,
    summary: `Chỉnh riêng quyền bảng ${tableKey} của ${user.fullName}`,
    after: rule,
  })
}

/** Xoá quy tắc riêng của một bảng trong giao dịch đang mở; chỉ ghi nhật ký khi thật sự có xoá. */
async function removeUserRule(tx: Tx, ctx: AccessContext, user: Owner, tableKey: string) {
  const removed = await tx
    .delete(userTablePermissions)
    .where(and(eq(userTablePermissions.userId, user.id), eq(userTablePermissions.tableKey, tableKey)))
    .returning()
  await tx
    .delete(userFieldPermissions)
    .where(and(eq(userFieldPermissions.userId, user.id), eq(userFieldPermissions.tableKey, tableKey)))
  if (!removed.length) return
  await recordAudit(tx, ctx, {
    action: 'delete',
    entity: 'user_table_permission',
    entityId: user.id,
    summary: `Đặt lại quyền bảng ${tableKey} của ${user.fullName} theo vai trò`,
    before: removed[0],
  })
}

/** Áp nhiều thay đổi quyền riêng trong giao dịch của nút Lưu chung; người gọi đã kiểm quyền quản trị. */
export async function applyUserTableChanges(
  tx: Tx,
  ctx: AccessContext,
  user: Owner,
  changes: UserTableChanges,
): Promise<void> {
  for (const [tableKey, rule] of Object.entries(changes)) {
    if (rule) await writeUserRule(tx, ctx, user, tableKey, normalizeRule(tableSpec(tableKey), rule))
    else await removeUserRule(tx, ctx, user, tableKey)
  }
}

/** Chỉnh riêng quyền một bảng cho một người; thay hẳn quyền từ vai trò ở bảng đó. */
export async function saveUserTableRule(db: DB, ctx: AccessContext, raw: unknown): Promise<void> {
  assertAdmin(ctx)
  const { userId, tableKey, ...rest } = parse(userInput, raw)
  const rule = normalizeRule(tableSpec(tableKey), rest)
  await db.transaction(async (tx) => {
    const user = await userTarget(tx, userId)
    if (user.isAdmin) throw new ValidationError('Quản trị viên luôn toàn quyền, không chỉnh riêng được')
    await writeUserRule(tx, ctx, user, tableKey, rule)
  })
}

/** Xoá quy tắc riêng của một bảng: người đó quay về quyền theo vai trò. */
export async function resetUserTableRule(db: DB, ctx: AccessContext, raw: unknown): Promise<void> {
  assertAdmin(ctx)
  const { userId, tableKey } = parse(resetInput, raw)
  await db.transaction(async (tx) => {
    await removeUserRule(tx, ctx, await userTarget(tx, userId), tableKey)
  })
}
