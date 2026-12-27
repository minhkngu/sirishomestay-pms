import { and, asc, eq } from 'drizzle-orm'
import { z } from 'zod'
import { roleFieldPermissions, roles, userPermissions, userProfiles, userRoles } from '@/db'
import type { DB } from '@/db/client'
import type { AccessContext } from '@/domain/access'
import { NotFoundError, ValidationError } from '@/domain/errors'
import { recordAudit } from '@/modules/platform'

export type Approver = {
  id: string
  name: string
  isAdmin: boolean
  /** Được cấp riêng "Duyệt chi". */
  own: boolean
  /** Vai trò đang cho quyền duyệt; đổi ở vai trò, không đổi được ở đây. */
  viaRoles: string[]
}

const PERMISSION = 'payments_approve'

const assertAdmin = (ctx: AccessContext) => {
  if (!ctx.isAdmin) throw new NotFoundError()
}

/** Đọc gộp cho mọi người một lượt, không nạp ngữ cảnh quyền từng tài khoản. */
export async function listPaymentApprovers(db: DB, ctx: AccessContext): Promise<Approver[]> {
  assertAdmin(ctx)
  const [users, own, held, fields] = await Promise.all([
    db.select().from(userProfiles).where(eq(userProfiles.isActive, true)).orderBy(asc(userProfiles.fullName)),
    db.select().from(userPermissions).where(eq(userPermissions.permission, PERMISSION)),
    db
      .select({ userId: userRoles.userId, id: roles.id, name: roles.name, permissions: roles.permissions })
      .from(userRoles)
      .innerJoin(roles, eq(roles.id, userRoles.roleId)),
    db.select().from(roleFieldPermissions).where(eq(roleFieldPermissions.tableKey, 'approvals')),
  ])
  // Vai trò đã lưu quy tắc Duyệt thì theo cột "payment", chưa lưu thì theo quyền cũ.
  const grants = (role: (typeof held)[number]) => {
    const saved = fields.filter((f) => f.roleId === role.id)
    if (!saved.length) return role.permissions.includes(PERMISSION)
    return saved.some((f) => f.fieldKey === 'payment' && f.fieldAccess === 'edit')
  }
  return users.map((u) => ({
    id: u.id,
    name: u.fullName,
    isAdmin: u.isAdmin,
    own: own.some((p) => p.userId === u.id),
    viaRoles: held.filter((r) => r.userId === u.id && grants(r)).map((r) => r.name),
  }))
}

const input = z.object({ userId: z.uuid(), approve: z.boolean() })

/** Cấp hoặc bỏ quyền Duyệt chi cấp riêng của một người. */
export async function setPaymentApprover(db: DB, ctx: AccessContext, raw: unknown): Promise<void> {
  assertAdmin(ctx)
  const parsed = input.safeParse(raw)
  if (!parsed.success) throw new ValidationError('Dữ liệu người duyệt không hợp lệ')
  const { userId, approve } = parsed.data
  await db.transaction(async (tx) => {
    const [user] = await tx.select().from(userProfiles).where(eq(userProfiles.id, userId))
    if (!user) throw new NotFoundError()
    if (approve) await tx.insert(userPermissions).values({ userId, permission: PERMISSION }).onConflictDoNothing()
    else
      await tx
        .delete(userPermissions)
        .where(and(eq(userPermissions.userId, userId), eq(userPermissions.permission, PERMISSION)))
    await recordAudit(tx, ctx, {
      action: 'update',
      entity: 'payment_approver',
      entityId: userId,
      summary: `${approve ? 'Thêm' : 'Bỏ'} người duyệt chi ${user.fullName}`,
    })
  })
}
