import { describe, expect, it } from 'vitest'
import { allRowCodes, compileRole, deniedActions } from '@/domain/table-rules'
import { NAV_ITEMS, navHrefsFor } from '@/components/app-shell/nav'
import { PERMISSIONS, type AccessContext, type Permission } from '@/domain/access'
import {
  describeRows,
  evaluateTable,
  TABLES,
  type Subject,
  mergeRules,
  sameRule,
  type TableRule,
} from '@/modules/users/domain/advanced-permissions'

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
    // Mục chỉ dành cho quản trị viên không cấp được cho vai trò nên không có bảng quyền.
    // Duyệt là dấu tick theo quy tắc duyệt, không phải một bảng quyền.
    const grantable = NAV_ITEMS.filter((i) => !i.adminOnly && i.id !== 'approvals')
    expect(TABLES.map((t) => t.key).sort()).toEqual(grantable.map((i) => i.id).sort())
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
      const menu = navHrefsFor(ctx, false)
        .filter((href) => href !== '/approvals')
        .sort()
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
    const access = evaluateTable(table('invoices'), subject(['invoices:view', 'invoices:delete']))
    expect(access.level).toBe('view')
    expect(Object.values(access.fields)).not.toContain('edit')
    expect(access.canDelete).toBe(false)
  })

  it('Quỹ kế toán có quyền riêng, không đi theo quyền Chi tiền', () => {
    expect(evaluateTable(table('finance_cash'), subject(['finance_cash'])).level).toBe('edit')
    expect(evaluateTable(table('finance_cash'), subject(['finance_cash:view'])).level).toBe('view')
    expect(evaluateTable(table('finance_cash'), subject(['payment_requests.pay'])).level).toBe('none')
    expect(evaluateTable(table('finance_cash'), subject(['cashbook'])).level).toBe('none')
  })

  it('dòng chung chỉ gồm khi thấy tất cả cơ sở', () => {
    expect(describeRows(table('cashbook'), subject([]))).toContain('không gồm dòng chung')
    expect(describeRows(table('cashbook'), subject([], { allFacilities: true }))).toBe('Tất cả cơ sở, gồm dòng chung')
  })
})

describe('gộp quy tắc của nhiều vai trò khi mở form chỉnh riêng', () => {
  const rule = (tableKey: string, over: Partial<TableRule>): TableRule & { tableKey: string } => ({
    tableKey,
    tableAccess: 'edit',
    canAdd: true,
    canDelete: false,
    editRowScope: 'facilities',
    viewRowScope: 'facilities',
    includeInternal: false,
    fields: {},
    ...over,
  })
  const tableOf = (key: string) => TABLES.find((t) => t.key === key)!

  /** Lưu nguyên quy tắc đã gộp không được nới hay bóp quyền so với hợp các vai trò. */
  const same = (tableKey: string, rules: (TableRule & { tableKey: string })[]) => {
    const roles = rules.map((r) => ({ rules: [r] }))
    const merged = [{ rules: [{ ...mergeRules(tableOf(tableKey), rules), tableKey }] }]
    const summary = (sources: typeof roles) => {
      const codes: string[] = [...new Set(sources.flatMap(compileRole))].sort()
      return {
        // Đã có quyền Sửa thì mã Xem kèm theo không đổi gì.
        codes: codes.filter((c) => !(c.endsWith(':view') && codes.includes(c.replace(':view', '')))),
        denied: [...deniedActions(sources)].sort(),
        allRows: [...allRowCodes(sources)].sort(),
      }
    }
    expect(summary(merged)).toEqual(summary(roles))
  }

  it('một vai trò: giữ nguyên cột bị chặn và phạm vi xem tất cả', () => {
    same('invoices', [
      rule('invoices', {
        viewRowScope: 'all',
        canAdd: false,
        fields: { edit: 'edit', approve: 'view', collect: 'edit', charges: 'view' },
      }),
    ])
  })

  it('hai vai trò: lấy phần rộng nhất của từng mục', () => {
    same('invoices', [
      rule('invoices', { tableAccess: 'view', canAdd: false, editRowScope: 'none' }),
      rule('invoices', { canDelete: true, fields: { approve: 'view' } }),
    ])
  })

  it('cột nội bộ chỉ tính khi vai trò đó bật "Gồm dòng nội bộ"', () => {
    same('payment_requests', [
      rule('payment_requests', { includeInternal: true, fields: { paid: 'view', internal: 'hidden' } }),
      rule('payment_requests', { includeInternal: false, fields: { paid: 'edit', internal: 'edit' } }),
    ])
  })
})

describe('nhận biết quy tắc chưa lưu', () => {
  const table = TABLES.find((t) => t.key === 'invoices')!
  const rule: TableRule = {
    tableAccess: 'edit',
    canAdd: true,
    canDelete: false,
    editRowScope: 'facilities',
    viewRowScope: 'facilities',
    includeInternal: false,
    fields: { approve: 'view' },
  }

  it('thiếu cột mặc định vẫn coi là như nhau, đổi một giá trị thì khác', () => {
    expect(sameRule(table, rule, { ...rule, fields: { ...rule.fields, edit: 'edit' } })).toBe(true)
    expect(sameRule(table, rule, { ...rule, fields: { approve: 'edit' } })).toBe(false)
    expect(sameRule(table, rule, { ...rule, canAdd: false })).toBe(false)
  })
})
