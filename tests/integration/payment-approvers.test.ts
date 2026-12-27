import { beforeEach, describe, expect, it } from 'vitest'
import { roles, userProfiles, userRoles } from '@/db'
import type { DB } from '@/db/client'
import type { AccessContext } from '@/domain/access'
import { NotFoundError } from '@/domain/errors'
import { loadAccessContext } from '@/modules/platform/server/load-context'
import { listPaymentApprovers, setPaymentApprover } from '@/modules/users/server/approvers/service'
import { saveRoleTableRule } from '@/modules/users/server/table-permissions/service'
import { createTestDb } from '../helpers/db'

const admin: AccessContext = {
  userId: '00000000-0000-0000-0000-000000000001',
  email: '',
  fullName: '',
  isAdmin: true,
  permissions: new Set(),
  facilityIds: new Set(),
}
const userId = '3f2b8c1a-5d4e-4a7b-9c10-2b6e8f4a1d22'

describe('người duyệt chi', () => {
  let db: DB
  beforeEach(async () => {
    db = await createTestDb()
    await db.insert(userProfiles).values({ id: userId, email: 'a@b.test', fullName: 'A' })
  })

  it('thêm rồi bỏ quyền cấp riêng; không phải quản trị viên thì từ chối', async () => {
    await setPaymentApprover(db, admin, { userId, approve: true })
    expect((await loadAccessContext(db, userId))?.permissions.has('payments_approve')).toBe(true)
    await setPaymentApprover(db, admin, { userId, approve: false })
    expect((await loadAccessContext(db, userId))?.permissions.has('payments_approve')).toBe(false)
    await expect(setPaymentApprover(db, { ...admin, isAdmin: false }, { userId, approve: true })).rejects.toThrow(
      NotFoundError,
    )
  })

  it('quy tắc Duyệt của vai trò có hiệu lực ngay', async () => {
    const [role] = await db
      .insert(roles)
      .values({ name: 'Duyệt', permissions: ['payments_approve'] })
      .returning()
    await db.insert(userRoles).values({ userId, roleId: role.id })
    expect((await listPaymentApprovers(db, admin)).find((p) => p.id === userId)?.viaRoles).toEqual(['Duyệt'])
    await saveRoleTableRule(db, admin, {
      roleId: role.id,
      tableKey: 'approvals',
      tableAccess: 'view',
      canAdd: false,
      canDelete: false,
      editRowScope: 'none',
      viewRowScope: 'editable_only',
      includeInternal: false,
      fields: {},
    })
    expect((await loadAccessContext(db, userId))?.permissions.has('payments_approve')).toBe(false)
    expect((await listPaymentApprovers(db, admin)).find((p) => p.id === userId)?.viaRoles).toEqual([])
  })
})
