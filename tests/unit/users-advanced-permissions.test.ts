import { describe, expect, it } from 'vitest'
import { NAV_ITEMS, navHrefsFor } from '@/components/app-shell/nav'
import { PERMISSIONS, type AccessContext, type Permission } from '@/domain/access'
import { describeRows, evaluateTable, TABLES, type Subject } from '@/modules/users/domain/advanced-permissions'

const subject = (permissions: Permission[], extra: Partial<Subject> = {}): Subject => ({
  isAdmin: false,
  permissions,
  facilityIds: ['f1'],
  allFacilities: false,
  facilityCount: 2,
  hasEmployee: false,
  ...extra,
})
const table = (key: string) => TABLES.find((t) => t.key === key)!

describe('bảng quyền (dev)', () => {
  it('có đúng một bảng cho mỗi mục menu', () => {
    expect(TABLES.map((t) => t.key).sort()).toEqual(NAV_ITEMS.map((i) => i.id).sort())
  })

  it('bảng mở được khớp với menu đang hiện, cho từng quyền đơn lẻ', () => {
    for (const perm of PERMISSIONS) {
      const ctx: AccessContext = {
        userId: 'u',
        email: '',
        fullName: '',
        isAdmin: false,
        permissions: new Set([perm]),
        facilityIds: new Set(['f1']),
      }
      const menu = navHrefsFor(ctx, false).sort()
      const open = TABLES.filter((t) => evaluateTable(t, subject([perm])).level !== 'none')
        .map((t) => NAV_ITEMS.find((i) => i.id === t.key)!.href)
        .sort()
      expect(open, perm).toEqual(menu)
    }
  })

  it('quản trị viên: mức Quản trị, xoá được', () => {
    const access = evaluateTable(table('invoices'), subject([], { isAdmin: true }))
    expect(access.level).toBe('manage')
    expect(access.canDelete).toBe(true)
  })

  it('chỉ xem thì mọi cột không sửa được; thiếu quyền Sửa thì không xoá được', () => {
    const access = evaluateTable(table('invoices'), subject(['invoices_view', 'invoices_delete']))
    expect(access.level).toBe('view')
    expect(Object.values(access.fields)).not.toContain('edit')
    expect(access.canDelete).toBe(false)
  })

  it('Quỹ kế toán đi theo quyền Chi tiền', () => {
    expect(evaluateTable(table('finance_cash'), subject(['payments_pay'])).level).toBe('edit')
    expect(evaluateTable(table('finance_cash'), subject(['cashbook'])).level).toBe('none')
  })

  it('dòng chung chỉ gồm khi thấy tất cả cơ sở', () => {
    expect(describeRows(table('cashbook'), subject([]))).toContain('không gồm dòng chung')
    expect(describeRows(table('cashbook'), subject([], { allFacilities: true }))).toBe('Tất cả cơ sở, gồm dòng chung')
  })
})
