import Link from 'next/link'
import { notFound } from 'next/navigation'
import { buttonVariants } from '@/components/ui/button'
import { db } from '@/db/client'
import { assertCanView, can } from '@/domain/access'
import { SectionHead } from '@/components/section-head'
import { getAccessContext, getWorkflowAdmin } from '@/modules/platform'
import { listFacilities } from '@/modules/facilities'
import { listEmployeeBankInfo } from '@/modules/hr'
import { listRoles, listRoleTableRules, listUsers, listUserTableRules } from '@/modules/users'
import { AdvancedPermissions, SandboxEnterButton, UserTable } from '@/modules/users/ui'

export default async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; role?: string; mode?: string; user?: string }>
}) {
  const ctx = await getAccessContext()
  try {
    assertCanView(ctx, 'users')
  } catch {
    notFound()
  }
  const { tab, role, mode, user } = await searchParams
  // `roles`, `advanced-permissions` là đường cũ, giữ cho link đã lưu.
  const isPermissions = tab === 'permissions' || tab === 'roles' || tab === 'advanced-permissions'
  const [users, roles, facs] = await Promise.all([
    listUsers(db, ctx),
    listRoles(db, ctx),
    listFacilities(db, ctx, { includeInactive: true, orderBy: 'name' }),
  ])
  // Quy tắc đã lưu chỉ quản trị viên đọc được; người chỉ xem thấy quyền suy từ vai trò và tài khoản.
  const [rules, userRules] = ctx.isAdmin
    ? await Promise.all([listRoleTableRules(db, ctx), listUserTableRules(db, ctx)])
    : [{}, {}]
  const workflows = isPermissions && ctx.isAdmin ? await getWorkflowAdmin(db, ctx) : null
  const linked = await listEmployeeBankInfo(db, { employeeIds: [], userIds: users.map((u) => u.id) })
  // Chỉ chuyển tên xuống trình duyệt, không chuyển số tài khoản.
  const employeeNames = Object.fromEntries(linked.map((e) => [e.userProfileId!, e.fullName]))
  /** Tài khoản mặc định khi vào xem thử: người đầu danh sách đang hoạt động, trừ chính quản trị viên. */
  const sandboxTarget = users.find((u) => u.isActive && u.id !== ctx.userId)
  return (
    <div className="space-y-4">
      <SectionHead
        title="Người dùng & Quyền"
        description={
          !isPermissions
            ? 'Người đăng nhập được, vai trò và cơ sở của từng người.'
            : ctx.isAdmin
              ? 'Quyền theo vai trò và theo từng người. Lưu là có hiệu lực ngay.'
              : 'Quyền theo vai trò và theo từng người, chỉ xem.'
        }
        actions={
          <>
            {ctx.isAdmin && !ctx.sandbox && sandboxTarget && (
              <SandboxEnterButton targetUserId={sandboxTarget.id} className={buttonVariants({ variant: 'outline' })} />
            )}
            {!isPermissions && ctx.isAdmin && (
              <Link prefetch={false} data-fab href="/users/new" className={buttonVariants()}>
                Thêm người dùng
              </Link>
            )}
          </>
        }
        tabs={[
          { href: '/users', label: 'Tài khoản', current: !isPermissions },
          { href: '/users?tab=permissions', label: 'Vai trò & Phân quyền', current: isPermissions },
        ]}
      />
      {isPermissions ? (
        <AdvancedPermissions
          users={users}
          roles={roles}
          facilityCount={ctx.facilityCount ?? facs.length}
          employeeUserIds={Object.keys(employeeNames)}
          currentUserId={ctx.userId}
          canEdit={ctx.isAdmin}
          canManageRoles={can(ctx, 'users')}
          canSandbox={ctx.isAdmin && !ctx.sandbox}
          rules={rules}
          userRules={userRules}
          workflows={workflows}
          initialRoleId={role}
          initialMode={mode === 'user' ? 'user' : 'role'}
          initialUserId={user}
        />
      ) : (
        <UserTable
          users={users}
          roles={roles}
          facilities={facs.map((f) => ({ id: f.id, name: f.name }))}
          currentUserId={ctx.userId}
          canManage={ctx.isAdmin}
          employeeNames={employeeNames}
          roleRules={rules}
          userRules={userRules}
          canSandbox={!ctx.sandbox}
        />
      )}
    </div>
  )
}
