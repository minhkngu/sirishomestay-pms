import { describe, expect, it } from 'vitest'
import { PERMISSIONS, type Permission } from '@/domain/access'
import { compileRole, ENFORCED_RULES, financeCashOverride } from '@/domain/table-rules'
import { deriveRule, TABLES } from '@/modules/users/domain/advanced-permissions'

const rulesFor = (permissions: Permission[]) =>
  TABLES.filter((t) => ENFORCED_RULES[t.key]).map((t) => ({
    tableKey: t.key,
    ...deriveRule(t, {
      isAdmin: false,
      permissions,
      facilityIds: [],
      allFacilities: false,
      facilityCount: 0,
      hasEmployee: true,
    }),
  }))
const compile = (permissions: Permission[]) => new Set(compileRole({ permissions, rules: rulesFor(permissions) }))

describe('quy tắc bảng quyền', () => {
  // Seed từ quyền cũ không được đổi quyền của ai.
  it.each<Permission[][]>([
    [[]],
    [['payments_view']],
    [['payments']],
    [['payments_approve']],
    [['payments_pay', 'payments_direct']],
    [['cashbook_view', 'short_term_cash', 'short_term_cash_delete']],
    [['cashbook', 'cashbook_delete', 'invoices']],
  ])('giữ nguyên quyền %j', (permissions) => {
    const after = compile(permissions)
    for (const p of permissions) expect(after).toContain(p)
    // Duyệt / chi mặc định kèm Tài chính nội bộ nên được phép thêm đúng mã này.
    for (const p of after) if (p !== 'finance_internal' && p !== 'payments_view') expect(permissions).toContain(p)
  })

  it.each(PERMISSIONS.map((p): [Permission] => [p]))('quy tắc suy từ %s không làm mất quyền đang giữ', (permission) => {
    // Quyền Xoá chỉ có nghĩa khi đi cùng quyền Sửa.
    const held: Permission[] = permission.endsWith('_delete')
      ? [permission.replace('_delete', '') as Permission, permission]
      : [permission]
    const after = compile(held)
    for (const p of held) expect(after).toContain(p)
    for (const p of after) if (!(held as string[]).includes(p)) expect(p).toMatch(/_view$|^finance_internal$/)
  })

  it('bảng nhiều cột: mức từng cột quyết định mã', () => {
    const [timesheet] = rulesFor(['hr_schedule', 'hr_attendance']).filter((r) => r.tableKey === 'hr_timesheet')
    const after = compileRole({
      permissions: ['hr_schedule', 'hr_attendance'],
      rules: [{ ...timesheet, fields: { ...timesheet.fields, attendance: 'view' } }],
    })
    expect(after.sort()).toEqual(['hr_attendance_view', 'hr_schedule'])
  })

  it('hạ quy tắc thì mất mã quyền tương ứng, quyền bảng khác giữ nguyên', () => {
    const rules = rulesFor(['cashbook', 'payments_pay']).filter((r) => r.tableKey === 'cashbook')
    const after = compileRole({
      permissions: ['cashbook', 'payments_pay'],
      rules: rules.map((r) => ({ ...r, tableAccess: 'view' })),
    })
    expect(after.sort()).toEqual(['cashbook_view', 'payments_pay'])
  })

  it('Quỹ kế toán: chỉ ghi đè khi có quy tắc, quyền cấp riêng vẫn thắng', () => {
    const base = { permissions: ['payments_pay'], rules: [] }
    expect(financeCashOverride([], [base])).toBeUndefined()
    const blocked = {
      permissions: ['payments_pay'],
      rules: rulesFor([]).filter((r) => r.tableKey === 'finance_cash'),
    }
    expect(financeCashOverride([], [blocked])).toBe('none')
    expect(financeCashOverride(['payments_pay'], [blocked])).toBe('edit')
  })
})
