import { notFound } from 'next/navigation'
import { db } from '@/db/client'
import { listFacilities } from '@/modules/facilities'
import { listEmployeeBankInfo } from '@/modules/hr'
import { getAccessContext } from '@/modules/platform'
import { listRoles, listRoleTableRules, listUsers, listUserTableRules } from '@/modules/users'
import { UserEditor } from '@/modules/users/ui'

export default async function UserPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const ctx = await getAccessContext()
  // Trang sửa người dùng chỉ dành cho admin
  if (!ctx.isAdmin) notFound()
  const facs = (await listFacilities(db, ctx, { includeInactive: true, orderBy: 'name' })).map((f) => ({
    id: f.id,
    name: f.name,
  }))
  const user = (await listUsers(db, ctx)).find((u) => u.id === id)
  if (!user) notFound()
  const [roles, roleRules, userRules] = await Promise.all([
    listRoles(db, ctx),
    listRoleTableRules(db, ctx),
    listUserTableRules(db, ctx),
  ])
  const [employee] = await listEmployeeBankInfo(db, { employeeIds: [], userIds: [id] })
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">{user.fullName}</h1>
      <UserEditor
        facilities={facs}
        roles={roles}
        roleRules={roleRules}
        userRules={userRules}
        user={user}
        currentUserId={ctx.userId}
        canSandbox={!ctx.sandbox}
        employeeName={employee?.fullName}
      />
    </div>
  )
}
