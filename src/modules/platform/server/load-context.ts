import { eq } from 'drizzle-orm'
import {
  facilities,
  roleFieldPermissions,
  roles,
  roleTablePermissions,
  userFacilities,
  userPermissions,
  userProfiles,
  userRoles,
} from '@/db'
import type { DB } from '@/db/client'
import {
  OWN_PERMISSION_SOURCE,
  PERMISSIONS,
  roleSourceLabel,
  type AccessContext,
  type Permission,
} from '@/domain/access'

import { compileRole, financeCashOverride, type RoleSource } from '@/domain/table-rules'

const isPermission = (p: string): p is Permission => (PERMISSIONS as readonly string[]).includes(p)

/**
 * Đọc profile, cơ sở và quyền của người dùng; null nếu không có profile hoặc đã bị khoá.
 * Quyền hiệu lực là hợp của quyền cấp riêng và quyền của mọi vai trò đang gắn (vai trò sống), kèm nguồn cấp từng quyền.
 */
export async function loadAccessContext(db: DB, userId: string): Promise<AccessContext | null> {
  const [[profile], perms, facs, roleRows, allFacilityRows, tableRules, fieldRules] = await Promise.all([
    db.select().from(userProfiles).where(eq(userProfiles.id, userId)),
    db.select().from(userPermissions).where(eq(userPermissions.userId, userId)),
    db.select().from(userFacilities).where(eq(userFacilities.userId, userId)),
    db
      .select({ id: roles.id, name: roles.name, permissions: roles.permissions })
      .from(userRoles)
      .innerJoin(roles, eq(roles.id, userRoles.roleId))
      .where(eq(userRoles.userId, userId)),
    db.select({ id: facilities.id }).from(facilities),
    db
      .select({ rule: roleTablePermissions })
      .from(roleTablePermissions)
      .innerJoin(userRoles, eq(userRoles.roleId, roleTablePermissions.roleId))
      .where(eq(userRoles.userId, userId)),
    db
      .select({ field: roleFieldPermissions })
      .from(roleFieldPermissions)
      .innerJoin(userRoles, eq(userRoles.roleId, roleFieldPermissions.roleId))
      .where(eq(userRoles.userId, userId)),
  ])
  if (!profile || !profile.isActive) return null

  const sources = new Map<Permission, string[]>()
  const grant = (perm: string, source: string) => {
    if (!isPermission(perm)) return
    const list = sources.get(perm)
    if (!list) sources.set(perm, [source])
    else if (!list.includes(source)) list.push(source)
  }
  for (const p of perms) grant(p.permission, OWN_PERMISSION_SOURCE)
  const roleSources: (RoleSource & { name: string })[] = roleRows.map((r) => ({
    name: r.name,
    permissions: r.permissions,
    rules: tableRules
      .filter(({ rule }) => rule.roleId === r.id)
      .map(({ rule }) => ({
        ...rule,
        fields: Object.fromEntries(
          fieldRules
            .filter(({ field }) => field.roleId === r.id && field.tableKey === rule.tableKey)
            .map(({ field }) => [field.fieldKey, field.fieldAccess]),
        ),
      })),
  }))
  for (const r of roleSources) for (const p of compileRole(r)) grant(p, roleSourceLabel(r.name))

  const facilityIds = new Set(facs.map((f) => f.facilityId))
  // Tất cả cơ sở: lấy luôn toà mở sau này vì danh sách đọc lại mỗi lần nạp quyền.
  if (profile.allFacilities) for (const f of allFacilityRows) facilityIds.add(f.id)

  return {
    userId,
    email: profile.email,
    fullName: profile.fullName,
    permissions: new Set(sources.keys()),
    permissionSources: sources,
    financeCash: financeCashOverride(
      perms.map((p) => p.permission),
      roleSources,
    ),
    facilityIds,
    facilityCount: allFacilityRows.length,
    allFacilities: profile.allFacilities,
    isAdmin: profile.isAdmin,
  }
}
