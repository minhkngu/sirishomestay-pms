import { describe, expect, it } from 'vitest'
import { calendarRange } from '@/domain/dates'

describe('khoảng ngày của lưới lịch tháng', () => {
  it('mở ra đủ tuần từ thứ Hai đến Chủ nhật', () => {
    expect(calendarRange('2026-12')).toEqual({ from: '2026-11-30', to: '2027-01-04' })
    // Tháng bắt đầu thứ Hai và kết thúc Chủ nhật thì giữ nguyên.
    expect(calendarRange('2027-02')).toEqual({ from: '2027-02-01', to: '2027-03-01' })
  })
})
