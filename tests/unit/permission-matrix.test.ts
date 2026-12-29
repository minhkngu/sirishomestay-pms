import { describe, expect, it } from 'vitest'
import {
  grantFromTrace,
  levelChoices,
  levelOf,
  summarizeAccess,
  withLevel,
} from '@/modules/users/domain/permission-matrix'

describe('ma trận quyền', () => {
  it('chỉ hiện mức mà khoá quyền hỗ trợ', () => {
    expect(levelChoices('rooms')).toEqual(['none', 'view', 'edit', 'delete'])
    expect(levelChoices('hr_payroll')).toEqual(['none', 'view', 'edit'])
    expect(levelChoices('payment_requests.pay')).toEqual(['none', 'edit'])
  })

  it('đặt mức thay đúng bộ quyền của khoá và giữ nguyên khoá khác', () => {
    expect(withLevel(['rooms', 'rooms:delete', 'invoices'], 'rooms', 'view')).toEqual(['invoices', 'rooms:view'])
    expect(withLevel(['invoices'], 'rooms', 'delete')).toEqual(['invoices', 'rooms', 'rooms:delete'])
    expect(withLevel(['rooms'], 'rooms', 'none')).toEqual([])
    expect(levelOf(new Set(['rooms:delete']), 'rooms')).toBe('none')
  })

  it('thẻ quyền hiệu lực tóm tắt bốn dòng', () => {
    const lines = summarizeAccess({
      isAdmin: false,
      allFacilities: false,
      facilityNames: ['Bình Thạnh'],
      permissions: ['rooms', 'rooms:delete', 'invoices:view', 'payment_requests.pay'],
      telegramLinked: true,
      employeeName: null,
    })
    expect(lines).toEqual([
      { label: 'Phạm vi', text: '1 cơ sở: Bình Thạnh' },
      { label: 'Sửa được', text: 'Phòng (xoá được)' },
      { label: 'Chỉ xem', text: 'Hoá đơn' },
      { label: 'Thao tác và liên kết', text: expect.stringContaining('Chi tiền · Telegram đã liên kết') },
    ])
    expect(
      summarizeAccess({
        isAdmin: false,
        allFacilities: true,
        facilityNames: [],
        permissions: [],
        telegramLinked: false,
        employeeName: 'Vy',
      }).map((l) => l.text),
    ).toEqual([
      'Tất cả cơ sở, gồm cơ sở mở sau và khoản Chung',
      'Không có',
      'Không có',
      'Không có · Chưa liên kết Telegram · Hồ sơ nhân viên: Vy',
    ])
  })
})

describe('Bật thử từ Soi quyền', () => {
  const current = { permissions: ['invoices:view' as const], facilityIds: ['f1'] }
  const all = ['f1', 'f2']
  const entry = { permission: 'rooms' as const, allowed: false, sources: [] }

  it('thêm đúng quyền theo thao tác bị chặn', () => {
    expect(
      grantFromTrace(current, { ...entry, kind: 'view', reason: 'missing_permission' }, all).permissions,
    ).toContain('rooms:view')
    expect(
      grantFromTrace(current, { ...entry, kind: 'delete', reason: 'missing_permission' }, all).permissions,
    ).toEqual(expect.arrayContaining(['invoices:view', 'rooms', 'rooms:delete']))
  })

  it('ngoài phạm vi thì thêm cơ sở; bản ghi Chung thì bật tất cả cơ sở', () => {
    expect(
      grantFromTrace(current, { ...entry, kind: 'do', reason: 'out_of_scope', facilityId: 'f2' }, all),
    ).toMatchObject({ facilityIds: ['f1', 'f2'] })
    expect(
      grantFromTrace(current, { ...entry, kind: 'do', reason: 'out_of_scope', facilityId: null }, all),
    ).toMatchObject({ facilityIds: all, allFacilities: true })
  })
})
