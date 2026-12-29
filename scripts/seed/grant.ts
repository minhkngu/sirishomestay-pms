import { eq } from 'drizzle-orm'
import { roleFieldPermissions, roles, roleTablePermissions, userRoles } from '../../src/db'
import type { DB } from '../../src/db/client'
import type { Permission } from '../../src/domain/access'
import { rulesOf } from '../../src/domain/table-rules'

/** Ghi bảng quyền của một vai trò sao cho quyền hiệu lực đúng bằng `permissions` (thay toàn bộ quy tắc cũ). */
export async function saveRolePermissions(db: DB, roleId: string, permissions: readonly Permission[]): Promise<void> {
  await db.delete(roleTablePermissions).where(eq(roleTablePermissions.roleId, roleId))
  await db.delete(roleFieldPermissions).where(eq(roleFieldPermissions.roleId, roleId))
  for (const { fields, ...rule } of rulesOf(permissions)) {
    await db.insert(roleTablePermissions).values({ roleId, ...rule })
    const rows = Object.entries(fields).map(([fieldKey, fieldAccess]) => ({
      roleId,
      tableKey: rule.tableKey,
      fieldKey,
      fieldAccess,
    }))
    if (rows.length) await db.insert(roleFieldPermissions).values(rows)
  }
}

/** Vai trò mới có đúng các quyền này; trả mã vai trò. */
export async function createRoleWith(
  db: DB,
  name: string,
  permissions: readonly Permission[],
  extra: { isSystem?: boolean } = {},
): Promise<string> {
  const [role] = await db
    .insert(roles)
    .values({ name, ...extra })
    .returning()
  await saveRolePermissions(db, role.id, permissions)
  return role.id
}

/** Cấp thêm quyền cho một người bằng một vai trò riêng; gọi nhiều lần thì cộng dồn. */
export async function grantPermissions(db: DB, userId: string, permissions: readonly Permission[]): Promise<string> {
  const roleId = await createRoleWith(db, `Riêng: ${crypto.randomUUID()}`, permissions)
  await db.insert(userRoles).values({ userId, roleId })
  return roleId
}
