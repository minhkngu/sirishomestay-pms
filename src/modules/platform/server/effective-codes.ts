import { inArray } from 'drizzle-orm'
import { roleFieldPermissions, roleTablePermissions, userFieldPermissions, userRoles, userTablePermissions } from '@/db'
import type { DB } from '@/db/client'
import type { Permission } from '@/domain/access'
import { compileRole, withOverrides, type StoredTableRule } from '@/domain/table-rules'

type TableRow = Omit<StoredTableRule, 'fields'>
type FieldRow = { tableKey: string; fieldKey: string; fieldAccess: string }

/** Ghép dòng quyền bảng với các dòng quyền cột của cùng một chủ (một vai trò hoặc một người). */
export const storedRules = (tables: TableRow[], fields: FieldRow[]): StoredTableRule[] =>
  tables.map((t) => ({
    ...t,
    fields: Object.fromEntries(fields.filter((f) => f.tableKey === t.tableKey).map((f) => [f.fieldKey, f.fieldAccess])),
  }))

/** Quy tắc đã lưu của từng vai trò. */
export async function roleRules(db: Pick<DB, 'select'>): Promise<Map<string, StoredTableRule[]>> {
  const [tables, fields] = await Promise.all([
    db.select().from(roleTablePermissions),
    db.select().from(roleFieldPermissions),
  ])
  const fieldsOf = Map.groupBy(fields, (f) => f.roleId)
  return new Map(
    [...Map.groupBy(tables, (t) => t.roleId)].map(([id, rows]) => [id, storedRules(rows, fieldsOf.get(id) ?? [])]),
  )
}

/** Quy tắc chỉnh riêng của từng người; truyền `userIds` thì chỉ đọc của những người đó. */
export async function userRules(db: Pick<DB, 'select'>, userIds?: string[]): Promise<Map<string, StoredTableRule[]>> {
  const [tables, fields] = await Promise.all([
    db
      .select()
      .from(userTablePermissions)
      .where(userIds && inArray(userTablePermissions.userId, userIds)),
    db
      .select()
      .from(userFieldPermissions)
      .where(userIds && inArray(userFieldPermissions.userId, userIds)),
  ])
  const fieldsOf = Map.groupBy(fields, (f) => f.userId)
  return new Map(
    [...Map.groupBy(tables, (t) => t.userId)].map(([id, rows]) => [id, storedRules(rows, fieldsOf.get(id) ?? [])]),
  )
}

/** Quyền của từng vai trò, đọc từ bảng quyền. */
export async function roleGrants(db: Pick<DB, 'select'>): Promise<Map<string, Permission[]>> {
  const rules = await roleRules(db)
  return new Map([...rules].map(([roleId, list]) => [roleId, compileRole({ rules: list })]))
}

/** Mã quyền hiệu lực của mọi người (vai trò, đã tính chỉnh riêng), cho các danh sách chọn người. */
export async function effectiveCodes(db: Pick<DB, 'select'>): Promise<Map<string, Set<string>>> {
  const [held, byRole, byUser] = await Promise.all([
    db.select({ userId: userRoles.userId, roleId: userRoles.roleId }).from(userRoles),
    roleRules(db),
    userRules(db),
  ])
  const rolesOf = Map.groupBy(held, (r) => r.userId)
  const out = new Map<string, Set<string>>()
  for (const userId of new Set([...rolesOf.keys(), ...byUser.keys()])) {
    const sources = withOverrides(
      (rolesOf.get(userId) ?? []).map((r) => ({ label: r.roleId, rules: byRole.get(r.roleId) ?? [] })),
      byUser.get(userId) ?? [],
    )
    out.set(userId, new Set(sources.flatMap(compileRole)))
  }
  return out
}
