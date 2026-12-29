import { eq, inArray } from 'drizzle-orm'
import { roles, userFieldPermissions, userProfiles, userFacilities, userRoles, userTablePermissions } from '@/db'
import type { DB } from '@/db/client'
import { ForbiddenError, type AccessContext } from '@/domain/access'
import { ValidationError } from '@/domain/errors'
import { recordAudit, runDeactivationHandlers, type AfterDeactivate } from '@/modules/platform'
import { applyUserTableChanges } from '../table-permissions/service'
import { userAccessInput, userProfileInput, type UserAccessInput, type UserProfileInput } from './schemas'

export type { UserAccessInput }

const SELF_LOCK = 'Không thể tự gỡ quyền quản trị của chính bạn'

function parseOrThrow<T>(
  schema: { safeParse: (v: unknown) => { success: true; data: T } | { success: false; error: import('zod').ZodError } },
  input: unknown,
): T {
  const parsed = schema.safeParse(input)
  if (parsed.success) return parsed.data
  const fieldErrors: Record<string, string> = {}
  for (const issue of parsed.error.issues) fieldErrors[String(issue.path[0] ?? '_')] ??= issue.message
  throw new ValidationError(parsed.error.issues[0]?.message ?? 'Thông tin chưa hợp lệ', fieldErrors)
}

/** Kiểm vai trò; trả về danh sách đã bỏ trùng. */
async function checkRoles(tx: Pick<DB, 'select'>, input: { isAdmin: boolean; roleIds: string[] }): Promise<string[]> {
  const roleIds = [...new Set(input.roleIds)]
  if (roleIds.length) {
    const found = await tx.select().from(roles).where(inArray(roles.id, roleIds))
    if (found.length !== roleIds.length)
      throw new ValidationError('Không tìm thấy vai trò', { roleIds: 'Không tìm thấy vai trò' })
    if (found.some((r) => r.isSystem) && !input.isAdmin)
      throw new ValidationError('Vai trò Admin cần bật quyền admin', { roleIds: 'Vai trò Admin cần bật quyền admin' })
  }
  return roleIds
}

/** Chỉ admin được thêm, sửa, khoá, xoá người dùng khác. */
function assertAdmin(ctx: AccessContext): void {
  if (!ctx.isAdmin) throw new ForbiddenError()
}

/** Đặt mật khẩu: admin đặt cho bất kỳ ai; người khác chỉ đổi được mật khẩu của chính mình. */
export async function assertCanSetPassword(db: Pick<DB, 'select'>, ctx: AccessContext, userId: string): Promise<void> {
  if (!ctx.isAdmin && userId !== ctx.userId) throw new ForbiddenError()
  const [target] = await db.select({ id: userProfiles.id }).from(userProfiles).where(eq(userProfiles.id, userId))
  if (!target) throw new ValidationError('Không tìm thấy người dùng')
}

type AccessSource = { isAdmin: boolean; allFacilities: boolean; facilityIds: string[] }

/** Vai trò và cơ sở sẽ ghi: quản trị viên không giữ dòng riêng; tất cả cơ sở thì bỏ danh sách cơ sở lẻ. */
function accessRows(input: AccessSource, roleIds: string[]) {
  const allFacilities = !input.isAdmin && input.allFacilities
  return {
    allFacilities,
    facilityIds: input.isAdmin || allFacilities ? [] : [...new Set(input.facilityIds)],
    roleIds: input.isAdmin ? [] : roleIds,
  }
}

async function insertAccessRows(
  tx: Pick<DB, 'insert'>,
  userId: string,
  rows: { facilityIds: string[]; roleIds: string[] },
): Promise<void> {
  if (rows.facilityIds.length)
    await tx.insert(userFacilities).values(rows.facilityIds.map((facilityId) => ({ userId, facilityId })))
  if (rows.roleIds.length) await tx.insert(userRoles).values(rows.roleIds.map((roleId) => ({ userId, roleId })))
}

/**
 * Thay toàn bộ cơ sở, vai trò và trạng thái của người dùng.
 * Khoá tài khoản thì các phần việc gắn với người đó được chuyển giao; trả việc cần làm tiếp (báo tin).
 */
export async function saveUserAccess(
  db: DB,
  ctx: AccessContext,
  userId: string,
  rawInput: unknown,
): Promise<AfterDeactivate[]> {
  assertAdmin(ctx)
  const input = parseOrThrow(userAccessInput, rawInput)
  if (userId === ctx.userId && (!input.isActive || (ctx.isAdmin && !input.isAdmin))) {
    throw new ValidationError(SELF_LOCK)
  }
  return db.transaction(async (tx) => {
    const [before] = await tx.select().from(userProfiles).where(eq(userProfiles.id, userId))
    if (!before) throw new ValidationError('Không tìm thấy người dùng')
    const roleIds = await checkRoles(tx, input)
    const oldFacilities = await tx.select().from(userFacilities).where(eq(userFacilities.userId, userId))
    const oldRoles = await tx.select().from(userRoles).where(eq(userRoles.userId, userId))

    // Admin có mọi quyền ở mọi cơ sở nên không giữ dòng quyền, vai trò hay cơ sở riêng
    const saved = accessRows(input, roleIds)
    await tx
      .update(userProfiles)
      .set({
        fullName: input.fullName,
        isActive: input.isActive,
        isAdmin: input.isAdmin,
        allFacilities: saved.allFacilities,
        updatedAt: new Date(),
      })
      .where(eq(userProfiles.id, userId))
    await tx.delete(userFacilities).where(eq(userFacilities.userId, userId))
    await tx.delete(userRoles).where(eq(userRoles.userId, userId))
    await insertAccessRows(tx, userId, saved)
    // Thành quản trị viên thì bỏ luôn quyền chỉnh riêng, để sau này gỡ quyền quản trị không sống lại quy tắc cũ.
    const clearedTables = input.isAdmin
      ? await tx.delete(userTablePermissions).where(eq(userTablePermissions.userId, userId)).returning()
      : []
    if (input.isAdmin) await tx.delete(userFieldPermissions).where(eq(userFieldPermissions.userId, userId))

    await recordAudit(tx, ctx, {
      action: 'update',
      entity: 'user',
      summary: 'Sửa người dùng',
      entityId: userId,
      before: {
        fullName: before.fullName,
        isActive: before.isActive,
        isAdmin: before.isAdmin,
        allFacilities: before.allFacilities,
        roleIds: oldRoles.map((r) => r.roleId),
        facilityIds: oldFacilities.map((f) => f.facilityId),
        ...(clearedTables.length && { ownTableRules: clearedTables.map((r) => r.tableKey) }),
      },
      after: {
        fullName: input.fullName,
        isActive: input.isActive,
        isAdmin: input.isAdmin,
        allFacilities: saved.allFacilities,
        roleIds: saved.roleIds,
        facilityIds: saved.facilityIds,
      },
    })
    // Quyền chỉnh riêng gửi cùng nút Lưu; quản trị viên không có quyền riêng nên bỏ qua.
    if (!input.isAdmin && input.tableRules)
      await applyUserTableChanges(tx, ctx, { id: userId, fullName: input.fullName }, input.tableRules)
    return before.isActive && !input.isActive ? runDeactivationHandlers(tx, ctx, userId) : []
  })
}

/** Lỗi khoá ngoại (23503) có thể nằm ở `cause` của lỗi do driver bọc. */
function isForeignKeyViolation(e: unknown): boolean {
  for (
    let cur = e as { code?: string; cause?: unknown } | undefined, i = 0;
    cur && i < 4;
    cur = cur.cause as typeof cur, i++
  )
    if (cur.code === '23503') return true
  return false
}

/** Xoá hồ sơ người dùng (quyền, cơ sở xoá theo). Người đã ghi nhận dữ liệu thì không xoá được, nên khoá tài khoản. */
export async function deleteUserProfile(db: DB, ctx: AccessContext, userId: string): Promise<void> {
  assertAdmin(ctx)
  if (userId === ctx.userId) throw new ValidationError('Không thể tự xoá tài khoản của chính bạn')
  await db.transaction(async (tx) => {
    const [before] = await tx.select().from(userProfiles).where(eq(userProfiles.id, userId))
    if (!before) throw new ValidationError('Không tìm thấy người dùng')
    try {
      await tx.transaction(async (inner) => {
        await inner.delete(userProfiles).where(eq(userProfiles.id, userId))
      })
    } catch (e) {
      if (isForeignKeyViolation(e))
        throw new ValidationError('Người dùng đã có dữ liệu ghi nhận, không xoá được. Hãy khoá tài khoản thay vì xoá.')
      throw e
    }
    await recordAudit(tx, ctx, {
      action: 'delete',
      entity: 'user',
      entityId: userId,
      summary: `Xoá người dùng ${before.email}`,
      before: { email: before.email, fullName: before.fullName, isAdmin: before.isAdmin },
    })
  })
}

/** Tạo profile + quyền cho người dùng Supabase vừa tạo. */
export async function createUserProfile(
  db: DB,
  ctx: AccessContext,
  authUserId: string,
  rawInput: unknown,
): Promise<void> {
  assertAdmin(ctx)
  const input: UserProfileInput = parseOrThrow(userProfileInput, rawInput)
  await db.transaction(async (tx) => {
    const roleIds = await checkRoles(tx, input)
    const saved = accessRows(input, roleIds)
    await tx.insert(userProfiles).values({
      id: authUserId,
      email: input.email,
      fullName: input.fullName,
      isAdmin: input.isAdmin,
      allFacilities: saved.allFacilities,
    })
    await insertAccessRows(tx, authUserId, saved)
    await recordAudit(tx, ctx, {
      action: 'create',
      entity: 'user',
      summary: 'Tạo người dùng',
      entityId: authUserId,
      // Liệt kê từng trường để không lọt dữ liệu nhạy cảm vào nhật ký
      after: {
        email: input.email,
        fullName: input.fullName,
        isAdmin: input.isAdmin,
        allFacilities: saved.allFacilities,
        roleIds: saved.roleIds,
        facilityIds: saved.facilityIds,
      },
    })
  })
}
