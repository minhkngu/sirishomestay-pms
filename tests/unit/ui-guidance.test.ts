import { describe, expect, it } from 'vitest'
import { noticeFor, readOnlyMessageOf, readOnlyNotices } from '@/components/app-shell/read-only'
import { PERMISSION_DESCRIPTIONS, type AccessContext, type Permission } from '@/domain/access'

const ctx = (...permissions: Permission[]): AccessContext => ({
  userId: '00000000-0000-4000-8000-000000000001',
  email: 'a@x.com',
  fullName: 'A',
  permissions: new Set(permissions),
  facilityIds: new Set(),
  isAdmin: false,
})

describe('dải báo chỉ xem', () => {
  it('chỉ báo khi xem được mà không sửa được, kèm ghi chú che giấy tờ của quyền Xem', () => {
    expect(readOnlyMessageOf(ctx('customers:view'), 'customers')).toBe(PERMISSION_DESCRIPTIONS['customers:view'])
    expect(readOnlyMessageOf(ctx('customers'), 'customers')).toBeNull()
    expect(readOnlyMessageOf(ctx(), 'customers')).toBeNull()
    expect(readOnlyMessageOf({ ...ctx(), isAdmin: true }, 'customers')).toBeNull()
  })

  it('trang cần một trong nhiều quyền: sửa được một quyền là không báo', () => {
    const hk = (c: AccessContext) => noticeFor(readOnlyNotices(c), '/housekeeping')
    expect(hk(ctx('housekeeping:view'))).not.toBeNull()
    expect(hk(ctx('housekeeping:view', 'customers'))).toBeNull()
  })

  it('đường dẫn con dùng thông báo của mục menu dài nhất khớp', () => {
    const notices = readOnlyNotices(ctx('invoices:view', 'hr_staff:view', 'hr_payroll'))
    expect(noticeFor(notices, '/invoices/abc')).toBe(PERMISSION_DESCRIPTIONS['invoices:view'])
    expect(noticeFor(notices, '/hr')).toBe(PERMISSION_DESCRIPTIONS['hr_staff:view'])
    expect(noticeFor(notices, '/hr/advances')).toBeNull()
    expect(noticeFor(notices, '/')).toBeNull()
  })

  it('tab gộp chung một mục menu vẫn theo quyền riêng của trang đó', () => {
    const notices = readOnlyNotices(ctx('hr_timesheet.attendance:view', 'hr_timesheet.schedule', 'hr_payroll:view'))
    expect(noticeFor(notices, '/hr/leaves')).toBe(PERMISSION_DESCRIPTIONS['hr_timesheet.attendance:view'])
    expect(noticeFor(notices, '/hr/advances')).toBe(PERMISSION_DESCRIPTIONS['hr_payroll:view'])
    expect(noticeFor(notices, '/hr/timesheet')).toBeNull()
  })
})
