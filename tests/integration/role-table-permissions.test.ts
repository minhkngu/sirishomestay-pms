import { allRowCodes, assertAdd, assertColumn, deniedActions } from '@/domain/table-rules'
import { beforeEach, describe, expect, it } from 'vitest'
import { roles } from '@/db'
import type { DB } from '@/db/client'
import type { AccessContext } from '@/domain/access'
import { can, canView } from '@/domain/access'
import { NotFoundError, ValidationError } from '@/domain/errors'
import { listRoleTableRules, ruleKey, saveRoleTableRule } from '@/modules/users/server/table-permissions/service'
import { createTestDb } from '../helpers/db'

const admin: AccessContext = {
  userId: '00000000-0000-0000-0000-000000000001',
  email: '',
  fullName: '',
  isAdmin: true,
  permissions: new Set(),
  facilityIds: new Set(),
}

describe('quy tắc quyền theo vai trò', () => {
  let db: DB
  let roleId: string
  beforeEach(async () => {
    db = await createTestDb()
    ;[{ id: roleId }] = await db.insert(roles).values({ name: 'Thử' }).returning()
  })

  const rule = (tableAccess: 'view' | 'edit') => ({
    roleId,
    tableKey: 'payment_requests',
    tableAccess,
    canAdd: true,
    canDelete: false,
    editRowScope: 'facilities' as const,
    viewRowScope: 'all' as const,
    includeInternal: false,
    fields: { request: 'edit' as const, account: 'hidden' as const },
  })

  it('lưu rồi đọc lại; hạ mức bảng thì cột không còn được sửa', async () => {
    await saveRoleTableRule(db, admin, rule('edit'))
    await saveRoleTableRule(db, admin, rule('view'))
    const saved = (await listRoleTableRules(db, admin))[ruleKey(roleId, 'payment_requests')]
    expect(saved).toMatchObject({ tableAccess: 'view', canAdd: false, editRowScope: 'none' })
    expect(saved.fields.account).toBe('hidden')
    expect(Object.values(saved.fields)).not.toContain('edit')
  })

  it('chỉ quản trị viên; bảng lạ và vai trò hệ thống bị từ chối', async () => {
    await expect(saveRoleTableRule(db, { ...admin, isAdmin: false }, rule('edit'))).rejects.toThrow(NotFoundError)
    await expect(saveRoleTableRule(db, admin, { ...rule('edit'), tableKey: 'x' })).rejects.toThrow(ValidationError)
    const [system] = await db.insert(roles).values({ name: 'Hệ thống', isSystem: true }).returning()
    await expect(saveRoleTableRule(db, admin, { ...rule('edit'), roleId: system.id })).rejects.toThrow(ValidationError)
  })
})

it('thêm dòng và cột chức năng chỉ bị cấm khi không nguồn quyền nào cho', () => {
  const rule = {
    tableKey: 'rooms',
    tableAccess: 'edit',
    canDelete: false,
    canAdd: false,
    viewRowScope: 'editable_only',
    includeInternal: false,
    fields: { info: 'edit', lifecycle: 'view' },
  }
  const roles = [{ rules: [rule] }]
  const denied = deniedActions(roles)
  expect([...denied].sort()).toEqual(['rooms.+add', 'rooms.lifecycle'])
  expect(deniedActions([...roles, { rules: [{ ...rule, canAdd: true, fields: {} }] }]).size).toBe(0)
  const ctx = { isAdmin: false, denied } as unknown as Parameters<typeof assertAdd>[0]
  expect(() => assertAdd(ctx, 'rooms')).toThrow('không được thêm dòng mới')
  expect(() => assertColumn(ctx, 'rooms', 'lifecycle')).toThrow('Ngừng / mở lại phòng')
  expect(() => assertColumn(ctx, 'rooms', 'info')).not.toThrow()
})

it('"Tất cả dòng" mở đúng mã của bảng đó, không nới cơ sở của bảng khác', () => {
  const rule = {
    tableKey: 'rooms',
    tableAccess: 'edit',
    canDelete: false,
    viewRowScope: 'all',
    editRowScope: 'facilities',
    includeInternal: false,
    fields: {},
  }
  const allRows = allRowCodes([{ rules: [rule] }])
  expect([...allRows]).toEqual(['rooms:view'])
  const ctx = {
    isAdmin: false,
    permissions: new Set(['rooms', 'customers']),
    facilityIds: new Set(),
    allRows,
  } as unknown as AccessContext
  const other = '00000000-0000-0000-0000-000000000009'
  expect(canView(ctx, 'rooms', other)).toBe(true)
  expect(can(ctx, 'rooms', other)).toBe(false)
  expect(canView(ctx, 'customers', other)).toBe(false)
})
