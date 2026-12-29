import { and, asc, eq, inArray } from 'drizzle-orm'
import { userProfiles, userRoles, workflowRules } from '@/db'
import type { DB } from '@/db/client'
import type { AccessContext } from '@/domain/access'
import type { WorkflowActor } from '@/core/workflow-rules'
import { workflowHandler, type ApprovalRow } from './registry'

export const loadWorkflowRules = (db: Pick<DB, 'select'>, point?: { tableKey: string; actionKey: string }) =>
  db
    .select()
    .from(workflowRules)
    .where(point && and(eq(workflowRules.tableKey, point.tableKey), eq(workflowRules.actionKey, point.actionKey)))
    .orderBy(asc(workflowRules.stepOrder))

export async function loadActor(db: Pick<DB, 'select'>, userId: string): Promise<WorkflowActor> {
  const [[profile], held] = await Promise.all([
    db.select({ isAdmin: userProfiles.isAdmin }).from(userProfiles).where(eq(userProfiles.id, userId)),
    db.select({ roleId: userRoles.roleId }).from(userRoles).where(eq(userRoles.userId, userId)),
  ])
  return { userId, isAdmin: profile?.isAdmin ?? false, roleIds: held.map((r) => r.roleId) }
}

/** Như `loadActor` cho nhiều người đã có sẵn hồ sơ: chỉ thêm một câu đọc vai trò. */
export async function loadActors(
  db: Pick<DB, 'select'>,
  users: { id: string; isAdmin: boolean }[],
): Promise<Map<string, WorkflowActor>> {
  const held = users.length
    ? await db
        .select({ userId: userRoles.userId, roleId: userRoles.roleId })
        .from(userRoles)
        .where(
          inArray(
            userRoles.userId,
            users.map((u) => u.id),
          ),
        )
    : []
  const rolesOf = Map.groupBy(held, (r) => r.userId)
  return new Map(
    users.map(({ id, isAdmin }) => [
      id,
      { userId: id, isAdmin, roleIds: (rolesOf.get(id) ?? []).map((r) => r.roleId) },
    ]),
  )
}

/** Mặc định thấy theo cơ sở của đơn; đơn không gắn cơ sở thì ai cũng thấy được nếu là người duyệt. */
export const canSeeRow = (ctx: AccessContext, row: ApprovalRow): boolean =>
  workflowHandler(row).canView?.(ctx, row) ??
  (ctx.isAdmin || row.facilityId === null || ctx.facilityIds.has(row.facilityId))

/** Người duyệt của một bước còn hoạt động; chưa chọn ai thì quản trị viên. */
export async function stepApprovers(
  db: Pick<DB, 'select'>,
  rule: { approverRoleIds: string[]; approverUserIds: string[] } | undefined,
) {
  const [users, held] = await Promise.all([
    db.select().from(userProfiles).where(eq(userProfiles.isActive, true)),
    rule?.approverRoleIds.length
      ? db.select().from(userRoles).where(inArray(userRoles.roleId, rule.approverRoleIds))
      : Promise.resolve([]),
  ])
  const listed = new Set([...(rule?.approverUserIds ?? []), ...held.map((r) => r.userId)])
  return users.filter((u) => (listed.size ? listed.has(u.id) : u.isAdmin))
}
