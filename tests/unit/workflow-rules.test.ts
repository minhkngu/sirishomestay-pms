import { describe, expect, it } from 'vitest'
import {
  canDecideStep,
  gateState,
  nextStep,
  ruleApplies,
  type WorkflowActor,
  type WorkflowRule,
} from '@/core/workflow-rules'

const rule = (over: Partial<WorkflowRule> = {}): WorkflowRule => ({
  id: 'r',
  tableKey: 'payment_requests',
  actionKey: 'pay',
  stepOrder: 1,
  stepName: 'Duyệt',
  enabled: true,
  minAmount: 0,
  facilityIds: [],
  onlyNonInternal: false,
  bypassForApprovers: false,
  approverRoleIds: ['quanly'],
  approverUserIds: [],
  ...over,
})
const actor = (over: Partial<WorkflowActor> = {}): WorkflowActor => ({
  userId: 'u',
  roleIds: [],
  isAdmin: false,
  ...over,
})
const point = { tableKey: 'payment_requests', actionKey: 'pay' }

describe('điều kiện áp dụng', () => {
  it('tắt, ngưỡng tiền, cơ sở, phiếu nội bộ', () => {
    expect(ruleApplies(rule({ enabled: false }), {})).toBe(false)
    const big = rule({ minAmount: 100 })
    expect([99, 100, null].map((amount) => ruleApplies(big, { amount }))).toEqual([false, true, true])
    const oneHouse = rule({ facilityIds: ['A'] })
    expect(['A', 'B', null].map((facilityId) => ruleApplies(oneHouse, { facilityId }))).toEqual([true, false, false])
    expect(ruleApplies(rule({ onlyNonInternal: true }), { internal: true })).toBe(false)
  })
})

describe('chuỗi bước', () => {
  const rules = [
    rule({ id: '2', stepOrder: 2, minAmount: 1000, approverRoleIds: ['giamdoc'] }),
    rule({ id: '1', bypassForApprovers: true }),
  ]
  const step = (amount: number, requester = actor(), after = 0) =>
    nextStep(rules, point, { amount }, requester, after)?.id ?? null

  it('đi theo thứ tự, bỏ bước không khớp', () => {
    expect([step(10), step(10, actor(), 1), step(5000, actor(), 1), step(5000, actor(), 2)]).toEqual([
      '1',
      null,
      '2',
      null,
    ])
  })

  it('người duyệt bước đó tự gửi thì qua bước đó, vẫn phải qua bước sau', () => {
    const manager = actor({ roleIds: ['quanly'] })
    expect([step(10, manager), step(5000, manager)]).toEqual([null, '2'])
  })

  it('menu khác không ăn theo', () => {
    expect(nextStep(rules, { tableKey: 'invoices', actionKey: 'collect' }, {}, actor())).toBeNull()
  })
})

describe('ai quyết được', () => {
  it('đúng người, không tự duyệt, quản trị viên thì được', () => {
    expect(canDecideStep(rule(), actor({ roleIds: ['quanly'] }), 'khác')).toBe(true)
    expect(canDecideStep(rule(), actor({ roleIds: ['quanly'] }), 'u')).toBe(false)
    expect(canDecideStep(rule(), actor(), 'khác')).toBe(false)
    expect(canDecideStep(rule({ approverUserIds: ['u'] }), actor(), 'khác')).toBe(true)
    expect(canDecideStep(rule(), actor({ isAdmin: true }), 'u')).toBe(true)
  })
})

describe('trạng thái nút', () => {
  it('chờ, bị từ chối, mở', () => {
    const state = (...s: ('pending' | 'approved' | 'rejected' | 'cancelled')[]) =>
      gateState(s.map((status) => ({ status })))
    expect(state()).toBe('unlocked')
    expect(state('approved', 'pending')).toBe('pending')
    expect(state('approved', 'rejected', 'cancelled')).toBe('rejected')
    expect(state('rejected', 'approved')).toBe('unlocked')
    expect(state('cancelled')).toBe('unlocked')
  })
})
