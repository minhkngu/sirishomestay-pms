import { asc, eq, sql } from 'drizzle-orm'
import { roles, userRoles } from '@/db'
import type { DB } from '@/db/client'
import { assertCan, assertCanView, type AccessContext, type Permission } from '@/domain/access'
import { NotFoundError, ValidationError } from '@/domain/errors'
import { recordAudit, roleGrants } from '@/modules/platform'
import { roleInput, type RoleInput } from './schemas'

export type RoleRow = { id: string; name: string; permissions: Permission[]; isSystem: boolean; userCount: number }

function parseRole(input: unknown): RoleInput {
  const parsed = roleInput.safeParse(input)
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {}
    for (const issue of parsed.error.issues) fieldErrors[String(issue.path[0] ?? '_')] ??= issue.message
    throw new ValidationError(parsed.error.issues[0]?.message ?? 'Thông tin chưa hợp lệ', fieldErrors)
  }
  return parsed.data
}

async function assertNameFree(db: Pick<DB, 'select'>, name: string, exceptId?: string) {
  const rows = await db
    .select({ id: roles.id })
    .from(roles)
    .where(sql`lower(${roles.name}) = lower(${name})`)
  if (rows.some((r) => r.id !== exceptId)) throw new ValidationError('Tên vai trò đã có', { name: 'Tên vai trò đã có' })
}

export async function listRoles(db: DB, ctx: AccessContext): Promise<RoleRow[]> {
  assertCanView(ctx, 'users')
  const [rows, users, grants] = await Promise.all([
    db.select().from(roles).orderBy(asc(roles.isSystem), asc(roles.name)),
    db.select({ roleId: userRoles.roleId }).from(userRoles),
    roleGrants(db),
  ])
  return rows
    .map((r) => ({
      id: r.id,
      name: r.name,
      permissions: grants.get(r.id) ?? [],
      isSystem: r.isSystem,
      userCount: users.filter((u) => u.roleId === r.id).length,
    }))
    .sort((a, b) => Number(b.isSystem) - Number(a.isSystem))
}

export async function createRole(db: DB, ctx: AccessContext, input: unknown): Promise<{ id: string }> {
  assertCan(ctx, 'users')
  const data = parseRole(input)
  return db.transaction(async (tx) => {
    await assertNameFree(tx, data.name)
    const [row] = await tx.insert(roles).values({ name: data.name }).returning()
    await recordAudit(tx, ctx, {
      action: 'create',
      entity: 'role',
      entityId: row.id,
      summary: `Tạo vai trò ${data.name}`,
      after: data,
    })
    return { id: row.id }
  })
}

async function loadEditableRole(db: Pick<DB, 'select'>, id: string) {
  const [before] = await db.select().from(roles).where(eq(roles.id, id))
  if (!before) throw new NotFoundError()
  if (before.isSystem) throw new ValidationError('Vai trò hệ thống không sửa hoặc xoá được')
  return before
}

/** Đổi tên vai trò; quyền đặt ở bảng quyền. */
export async function updateRole(db: DB, ctx: AccessContext, id: string, input: unknown): Promise<void> {
  assertCan(ctx, 'users')
  const data = parseRole(input)
  await db.transaction(async (tx) => {
    const before = await loadEditableRole(tx, id)
    await assertNameFree(tx, data.name, id)
    await tx.update(roles).set({ name: data.name, updatedAt: new Date() }).where(eq(roles.id, id))
    await recordAudit(tx, ctx, {
      action: 'update',
      entity: 'role',
      entityId: id,
      summary: `Sửa vai trò ${data.name}`,
      before: { name: before.name },
      after: data,
    })
  })
}

/** Chỉ xoá được vai trò không còn ai mang, để không ai mất quyền một cách lặng lẽ. */
export async function deleteRole(db: DB, ctx: AccessContext, id: string): Promise<void> {
  assertCan(ctx, 'users')
  await db.transaction(async (tx) => {
    const before = await loadEditableRole(tx, id)
    const holders = await tx.select({ userId: userRoles.userId }).from(userRoles).where(eq(userRoles.roleId, id))
    if (holders.length) throw new ValidationError(`Còn ${holders.length} người mang vai trò này, gỡ trước khi xoá`)
    await tx.delete(roles).where(eq(roles.id, id))
    await recordAudit(tx, ctx, {
      action: 'delete',
      entity: 'role',
      entityId: id,
      summary: `Xoá vai trò ${before.name}`,
      before: { name: before.name },
    })
  })
}
