import { beforeEach, describe, expect, it } from 'vitest'
import { roles, userProfiles, userRoles, userTablePermissions } from '@/db'
import type { DB } from '@/db/client'
import { can, canView, type AccessContext } from '@/domain/access'
import { NotFoundError, ValidationError } from '@/domain/errors'
import { effectiveCodes, loadAccessContext } from '@/modules/platform'
import {
  listUserTableRules,
  resetUserTableRule,
  ruleKey,
  saveRoleTableRule,
  saveUserTableRule,
} from '@/modules/users/server/table-permissions/service'
import { listUsers } from '@/modules/users/server/users/queries'
import { saveUserAccess } from '@/modules/users/server/users/service'
import { createTestDb } from '../helpers/db'

const admin: AccessContext = {
  userId: '00000000-0000-0000-0000-000000000001',
  email: '',
  fullName: '',
  isAdmin: true,
  permissions: new Set(),
  facilityIds: new Set(),
}

const base = {
  canAdd: true,
  canDelete: false,
  editRowScope: 'facilities' as const,
  viewRowScope: 'facilities' as const,
  includeInternal: false,
}
const requests = (tableAccess: 'none' | 'view' | 'edit', paid: 'view' | 'edit' = 'view') => ({
  ...base,
  tableKey: 'payment_requests',
  tableAccess,
  fields: { paid, internal: 'hidden' as const },
})
const invoices = (approve: 'view' | 'edit', viewRowScope: 'facilities' | 'all' = 'facilities') => ({
  ...base,
  tableKey: 'invoices',
  tableAccess: 'edit' as const,
  viewRowScope,
  fields: { edit: 'edit' as const, approve, collect: 'edit' as const, charges: 'edit' as const },
})

describe('quyền chỉnh riêng từng người', () => {
  let db: DB
  const lan = crypto.randomUUID()
  const mai = crypto.randomUUID()
  let roleId: string

  beforeEach(async () => {
    db = await createTestDb()
    ;[{ id: roleId }] = await db.insert(roles).values({ name: 'Lễ tân' }).returning()
    await db.insert(userProfiles).values([
      { id: lan, email: 'lan@x.vn', fullName: 'Lan' },
      { id: mai, email: 'mai@x.vn', fullName: 'Mai' },
    ])
    await db.insert(userRoles).values([
      { userId: lan, roleId },
      { userId: mai, roleId },
    ])
    await saveRoleTableRule(db, admin, { roleId, ...requests('edit') })
    await saveRoleTableRule(db, admin, { roleId, ...invoices('edit') })
  })

  const ctxOf = async (id: string) => (await loadAccessContext(db, id))!

  it('thu hẹp một bảng cho một người; người cùng vai trò giữ nguyên; đặt lại thì quay về', async () => {
    await saveUserTableRule(db, admin, { userId: lan, ...requests('view') })

    const own = await ctxOf(lan)
    expect(can(own, 'payment_requests')).toBe(false)
    expect(canView(own, 'payment_requests')).toBe(true)
    expect(own.permissionSources?.get('payment_requests:view')).toEqual(['Chỉnh riêng'])
    // Bảng không chỉnh riêng vẫn theo vai trò.
    expect(own.permissionSources?.get('invoices')).toEqual(['Vai trò Lễ tân'])
    expect((await effectiveCodes(db)).get(lan)?.has('payment_requests')).toBe(false)
    expect((await listUsers(db, admin)).find((u) => u.id === lan)?.permissions).not.toContain('payment_requests')

    expect(can(await ctxOf(mai), 'payment_requests')).toBe(true)
    expect((await effectiveCodes(db)).get(mai)?.has('payment_requests')).toBe(true)

    await resetUserTableRule(db, admin, { userId: lan, tableKey: 'payment_requests' })
    expect(can(await ctxOf(lan), 'payment_requests')).toBe(true)
    expect(await listUserTableRules(db, admin)).toEqual({})
  })

  it('cấp thêm cột, chặn cột và mở "Tất cả dòng" cho riêng một người', async () => {
    await saveUserTableRule(db, admin, { userId: lan, ...requests('edit', 'edit') })
    await saveUserTableRule(db, admin, { userId: lan, ...invoices('view', 'all') })

    const own = await ctxOf(lan)
    expect(can(own, 'payment_requests.pay')).toBe(true)
    expect(own.denied?.has('invoices.approve')).toBe(true)
    expect(own.allRows?.has('invoices:view')).toBe(true)

    const other = await ctxOf(mai)
    expect(can(other, 'payment_requests.pay')).toBe(false)
    expect(other.denied?.has('invoices.approve')).toBe(false)
    expect(other.allRows?.has('invoices:view')).toBe(false)
  })

  it('tắt hẳn một bảng', async () => {
    await saveUserTableRule(db, admin, { userId: lan, ...invoices('edit'), tableAccess: 'none' })
    expect(canView(await ctxOf(lan), 'invoices')).toBe(false)
    expect(canView(await ctxOf(mai), 'invoices')).toBe(true)
  })

  it('chỉ quản trị viên được lưu, đặt lại; không chỉnh đè quản trị viên', async () => {
    const staff = { ...admin, isAdmin: false }
    await expect(saveUserTableRule(db, staff, { userId: lan, ...requests('view') })).rejects.toThrow(NotFoundError)
    await expect(resetUserTableRule(db, staff, { userId: lan, tableKey: 'payment_requests' })).rejects.toThrow(
      NotFoundError,
    )
    await expect(listUserTableRules(db, staff)).rejects.toThrow(NotFoundError)

    await saveUserTableRule(db, admin, { userId: lan, ...requests('view') })
    expect((await listUserTableRules(db, admin))[ruleKey(lan, 'payment_requests')]).toMatchObject({
      tableAccess: 'view',
    })
    // Thành quản trị viên thì quy tắc riêng bị xoá và không lưu thêm được.
    await saveUserAccess(db, admin, lan, {
      fullName: 'Lan',
      isActive: true,
      isAdmin: true,
      allFacilities: false,
      facilityIds: [],
      roleIds: [],
    })
    expect(await db.select().from(userTablePermissions)).toEqual([])
    await expect(saveUserTableRule(db, admin, { userId: lan, ...requests('view') })).rejects.toThrow(ValidationError)
  })

  it('nút Lưu chung: thông tin và quyền nhiều bảng ghi cùng một lần; lỗi thì không ghi gì', async () => {
    await saveUserTableRule(db, admin, { userId: lan, ...requests('view') })
    const access = {
      fullName: 'Lan mới',
      isActive: true,
      isAdmin: false,
      allFacilities: false,
      facilityIds: [],
      roleIds: [roleId],
    }
    const { tableKey, ...approveOff } = invoices('view')
    expect(tableKey).toBe('invoices')

    await expect(
      saveUserAccess(db, admin, lan, { ...access, tableRules: { invoices: approveOff, khong_co: approveOff } }),
    ).rejects.toThrow(ValidationError)
    expect((await ctxOf(lan)).denied?.has('invoices.approve')).toBe(false)
    expect((await ctxOf(lan)).fullName).toBe('Lan')

    await saveUserAccess(db, admin, lan, { ...access, tableRules: { invoices: approveOff, payment_requests: null } })
    const own = await ctxOf(lan)
    expect(own.fullName).toBe('Lan mới')
    expect(own.denied?.has('invoices.approve')).toBe(true)
    expect(can(own, 'payment_requests')).toBe(true)
    expect(Object.keys(await listUserTableRules(db, admin))).toEqual([ruleKey(lan, 'invoices')])
  })
})
