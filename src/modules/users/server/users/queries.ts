import { asc, inArray } from 'drizzle-orm'
import { roles, userProfiles, userFacilities, userRoles, facilities } from '@/db'
import type { DB } from '@/db/client'
import { type AccessContext, type Permission, assertCanView, roleSourceLabel } from '@/domain/access'
import { compileRole, withOverrides } from '@/domain/table-rules'
import { roleRules, userRules } from '@/modules/platform'

export type UserRow = {
  id: string
  email: string
  fullName: string
  isActive: boolean
  telegramUserId: string | null
  telegramUsername: string | null
  telegramLinkedAt: Date | null
  /** Cơ sở gán riêng; rỗng khi `allFacilities`. */
  facilityIds: string[]
  facilityNames: string[]
  /** Tất cả cơ sở, gồm cả cơ sở mở sau này. */
  allFacilities: boolean
  /** Quyền hiệu lực: hợp quyền của các vai trò đang gắn, bảng đã chỉnh riêng thì theo quy tắc riêng. */
  permissions: Permission[]
  /** Nơi cấp từng quyền hiệu lực: "Vai trò X" hoặc "Chỉnh riêng". */
  permissionSources: Record<string, string[]>
  isAdmin: boolean
  roleIds: string[]
  /** Tên các vai trò đang gắn, nối bằng dấu phẩy; null khi không có. */
  roleName: string | null
  roleNames: string[]
}

export async function listUsers(db: DB, ctx: AccessContext): Promise<UserRow[]> {
  assertCanView(ctx, 'users')
  const [users, uf, ur, facs, roleRows, byRole, byUser] = await Promise.all([
    db.select().from(userProfiles).orderBy(asc(userProfiles.fullName)),
    db.select().from(userFacilities),
    db.select().from(userRoles),
    db.select().from(facilities),
    db.select().from(roles),
    roleRules(db),
    userRules(db),
  ])
  const roleById = new Map(roleRows.map((r) => [r.id, r]))
  const facName = new Map(facs.map((f) => [f.id, f.name]))
  return users.map((u) => {
    const facilityIds = uf.filter((x) => x.userId === u.id).map((x) => x.facilityId)
    const mine = ur
      .filter((x) => x.userId === u.id)
      .map((x) => roleById.get(x.roleId))
      .filter((r): r is NonNullable<typeof r> => !!r)
    const sources: Record<string, string[]> = {}
    const grant = (perm: string, source: string) => {
      const list = (sources[perm] ??= [])
      if (!list.includes(source)) list.push(source)
    }
    const ruleSources = withOverrides(
      mine.map((r) => ({ label: roleSourceLabel(r.name), rules: byRole.get(r.id) ?? [] })),
      u.isAdmin ? [] : (byUser.get(u.id) ?? []),
    )
    for (const source of ruleSources) for (const p of compileRole(source)) grant(p, source.label)
    return {
      id: u.id,
      email: u.email,
      fullName: u.fullName,
      isActive: u.isActive,
      telegramUserId: u.telegramUserId,
      telegramUsername: u.telegramUsername,
      telegramLinkedAt: u.telegramLinkedAt,
      facilityIds,
      facilityNames: u.allFacilities ? ['Tất cả cơ sở'] : facilityIds.map((id) => facName.get(id) ?? '?'),
      allFacilities: u.allFacilities,
      permissions: Object.keys(sources) as Permission[],
      permissionSources: sources,
      isAdmin: u.isAdmin,
      roleIds: mine.map((r) => r.id),
      roleName: mine.length ? mine.map((r) => r.name).join(', ') : null,
      roleNames: mine.map((r) => r.name),
    }
  })
}

/** Tên người dùng theo id (id không tồn tại thì bỏ qua). Phạm vi quyền do trang gọi kiểm trước. */
export async function userNamesByIds(db: DB, ctx: AccessContext, ids: string[]): Promise<Map<string, string>> {
  // Cố ý không lọc theo phạm vi cơ sở: trang gọi đã kiểm quyền trước.
  void ctx
  if (!ids.length) return new Map()
  const rows = await db
    .select({ id: userProfiles.id, name: userProfiles.fullName })
    .from(userProfiles)
    .where(inArray(userProfiles.id, ids))
  return new Map(rows.map((r) => [r.id, r.name]))
}
