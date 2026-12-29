import { eq, inArray, sql } from 'drizzle-orm'
import {
  facilities,
  roleFieldPermissions,
  roles,
  roleTablePermissions,
  userFacilities,
  userProfiles,
  userRoles,
} from '@/db'
import { storedRules, userRules } from './effective-codes'
import type { DB } from '@/db/client'
import { PERMISSIONS, roleSourceLabel, type AccessContext, type Permission } from '@/domain/access'

import { allRowCodes, compileRole, deniedActions, withOverrides } from '@/domain/table-rules'

const isPermission = (p: string): p is Permission => (PERMISSIONS as readonly string[]).includes(p)

/**
 * Đọc profile, cơ sở và quyền của nhiều người trong một lượt (6 câu dù bao nhiêu người); người không có profile
 * hoặc đã bị khoá thì không có trong kết quả.
 * Quyền hiệu lực là hợp bảng quyền của mọi vai trò đang gắn (vai trò sống), kèm nguồn cấp từng quyền.
 * Bảng nào đã chỉnh riêng cho người này thì quy tắc riêng thay hẳn quy tắc vai trò của bảng đó.
 */
export async function loadAccessContexts(db: DB, userIds: string[]): Promise<Map<string, AccessContext>> {
  const out = new Map<string, AccessContext>()
  if (!userIds.length) return out
  const heldRoleIds = db.select({ id: userRoles.roleId }).from(userRoles).where(inArray(userRoles.userId, userIds))
  const [profiles, roleRows, tableRules, fieldRules, ownRules] = await Promise.all([
    db
      .select({
        profile: userProfiles,
        // Hai danh sách cơ sở đi cùng câu đọc hồ sơ: bớt hai lượt gọi mà không phải cache.
        facilityIds: sql<
          string[]
        >`(select coalesce(json_agg(uf.facility_id), '[]'::json) from ${userFacilities} uf where uf.user_id = ${userProfiles}.id)`,
        allFacilityIds: sql<string[]>`(select coalesce(json_agg(f.id), '[]'::json) from ${facilities} f)`,
        // Dạng chữ để giữ đủ micro giây khi so với giờ tạo thông báo.
        readAllAt: sql<string | null>`${userProfiles}.notifications_read_all_at::text`,
      })
      .from(userProfiles)
      .where(inArray(userProfiles.id, userIds)),
    db
      .select({ userId: userRoles.userId, id: roles.id, name: roles.name })
      .from(userRoles)
      .innerJoin(roles, eq(roles.id, userRoles.roleId))
      .where(inArray(userRoles.userId, userIds)),
    db.select().from(roleTablePermissions).where(inArray(roleTablePermissions.roleId, heldRoleIds)),
    db.select().from(roleFieldPermissions).where(inArray(roleFieldPermissions.roleId, heldRoleIds)),
    userRules(db, userIds),
  ])

  const rulesOfRole = new Map(
    [...new Set(roleRows.map((r) => r.id))].map((roleId) => [
      roleId,
      storedRules(
        tableRules.filter((rule) => rule.roleId === roleId),
        fieldRules.filter((field) => field.roleId === roleId),
      ),
    ]),
  )
  const rolesOf = Map.groupBy(roleRows, (r) => r.userId)

  for (const { profile, facilityIds: assigned, allFacilityIds, readAllAt } of profiles) {
    if (!profile.isActive) continue
    const userId = profile.id
    const sources = new Map<Permission, string[]>()
    const grant = (perm: string, source: string) => {
      if (!isPermission(perm)) return
      const list = sources.get(perm)
      if (!list) sources.set(perm, [source])
      else if (!list.includes(source)) list.push(source)
    }
    const fromRoles = (rolesOf.get(userId) ?? []).map((r) => ({
      label: roleSourceLabel(r.name),
      rules: rulesOfRole.get(r.id) ?? [],
    }))
    // Quản trị viên luôn toàn quyền: không áp chỉnh riêng.
    const ruleSources = withOverrides(fromRoles, profile.isAdmin ? [] : (ownRules.get(userId) ?? []))
    for (const source of ruleSources) for (const p of compileRole(source)) grant(p, source.label)

    const facilityIds = new Set(assigned)
    // Tất cả cơ sở: lấy luôn toà mở sau này vì danh sách đọc lại mỗi lần nạp quyền.
    if (profile.allFacilities) for (const id of allFacilityIds) facilityIds.add(id)

    out.set(userId, {
      userId,
      email: profile.email,
      fullName: profile.fullName,
      permissions: new Set(sources.keys()),
      allRows: allRowCodes(ruleSources),
      denied: deniedActions(ruleSources),
      permissionSources: sources,
      facilityIds,
      facilityCount: allFacilityIds.length,
      allFacilities: profile.allFacilities,
      isAdmin: profile.isAdmin,
      notificationsReadAllAt: readAllAt,
    })
  }
  return out
}

/** Quyền của một người; null nếu không có profile hoặc đã bị khoá. */
export async function loadAccessContext(db: DB, userId: string): Promise<AccessContext | null> {
  const [ctx] = (await loadAccessContexts(db, [userId])).values()
  return ctx ?? null
}

/** Chỉ hỏi tài khoản còn hiệu lực không, cho nơi gọi không cần quyền. */
export async function isActiveUser(db: DB, userId: string): Promise<boolean> {
  const [row] = await db
    .select({ isActive: userProfiles.isActive })
    .from(userProfiles)
    .where(eq(userProfiles.id, userId))
  return !!row?.isActive
}
