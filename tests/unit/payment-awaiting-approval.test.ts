import { describe, expect, it } from 'vitest'
import { isAwaitingApproval } from '@/modules/payments/domain/payment-request'

describe('phiếu nào còn ở trang Duyệt', () => {
  it('chờ duyệt hoặc bị từ chối thì chưa sang Đề nghị chi', () => {
    expect(isAwaitingApproval({ status: 'open', workflowState: 'pending' })).toBe(true)
    expect(isAwaitingApproval({ status: 'open', workflowState: 'rejected' })).toBe(true)
  })

  it('đã duyệt, không cần duyệt hoặc đã chi thì hiện ở Đề nghị chi', () => {
    expect(isAwaitingApproval({ status: 'open', workflowState: 'approved' })).toBe(false)
    expect(isAwaitingApproval({ status: 'open', workflowState: 'none' })).toBe(false)
    expect(isAwaitingApproval({ status: 'paid', workflowState: 'pending' })).toBe(false)
  })
})
