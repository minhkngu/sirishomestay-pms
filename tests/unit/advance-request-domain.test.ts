import { describe, expect, it } from 'vitest'
import {
  ADVANCE_STATUSES,
  COUNTED_ADVANCE_STATUSES,
  advanceStatusLabel,
} from '@/modules/hr-payroll/domain/advance-status'

describe('trạng thái khoản ứng', () => {
  it('nhãn từng trạng thái', () => {
    expect(advanceStatusLabel('requested')).toBe('Chờ duyệt')
    expect(advanceStatusLabel('pending')).toBe('Chờ chi')
    expect(advanceStatusLabel('paid')).toBe('Đã chi')
    expect(advanceStatusLabel('rejected')).toBe('Bị từ chối')
    expect(advanceStatusLabel('cancelled')).toBe('Đã rút')
  })

  it('chỉ chờ chi và đã chi được tính vào lương; ADVANCE_STATUSES giữ nguyên', () => {
    expect([...COUNTED_ADVANCE_STATUSES]).toEqual(['pending', 'paid'])
    expect([...ADVANCE_STATUSES]).toEqual(['pending', 'paid'])
  })
})
