import { describe, expect, it } from 'vitest'
import { PERMISSIONS, type Permission } from '@/domain/access'
import { compileRole, ENFORCED_RULES, rulesOf } from '@/domain/table-rules'

const after = (permissions: Permission[]) => compileRole({ rules: rulesOf(permissions) }).sort()
describe('quy tắc bảng quyền', () => {
  it('không còn mã quyền duyệt: ai duyệt do quy trình duyệt quyết định', () => {
    expect(PERMISSIONS.filter((p) => p.endsWith('.approve'))).toEqual([])
  })

  // Quyền Xoá chỉ có nghĩa khi đi cùng quyền Sửa.
  it.each(PERMISSIONS.map((p): [Permission] => [p]))(
    'đổi %s sang quy tắc rồi đọc lại ra đúng quyền đó',
    (permission) => {
      const held: Permission[] = permission.endsWith(':delete')
        ? ([permission.replace(':delete', ''), permission] as Permission[])
        : [permission]
      expect(after(held)).toEqual([...held].sort())
    },
  )

  it('bảng nhiều cột: mức từng cột quyết định quyền', () => {
    expect(after(['hr_timesheet.schedule', 'hr_timesheet.attendance:view'])).toEqual([
      'hr_timesheet.attendance:view',
      'hr_timesheet.schedule',
    ])
  })

  it('hạ mức bảng thì chỉ còn quyền xem, bảng khác giữ nguyên', () => {
    const rules = rulesOf(['cashbook', 'payment_requests.pay']).map((r) =>
      r.tableKey === 'cashbook' ? { ...r, tableAccess: 'view' } : r,
    )
    expect(compileRole({ rules }).sort()).toEqual(['cashbook:view', 'payment_requests.pay'])
  })

  it('mọi bảng có quyền đều được khai là đang kiểm', () => {
    for (const rule of rulesOf([...PERMISSIONS])) expect(ENFORCED_RULES[rule.tableKey]).toBeDefined()
  })
})
