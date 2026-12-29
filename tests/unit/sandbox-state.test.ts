import { describe, it, expect } from 'vitest'
import type { AccessContext } from '@/domain/access'
import { buildSandboxContext, encodeSandboxCookie, parseSandboxCookie } from '@/modules/platform/server/sandbox/state'

const uuid = () => crypto.randomUUID()
const real: AccessContext = {
  userId: uuid(),
  email: 'admin@x.com',
  fullName: 'Admin',
  permissions: new Set(),
  facilityIds: new Set(),
  isAdmin: true,
}
const fac = uuid()
const target: AccessContext = {
  userId: uuid(),
  email: 'lan@x.com',
  fullName: 'Lan',
  permissions: new Set(['payment_requests', 'payment_requests.pay']),
  facilityIds: new Set([fac]),
  isAdmin: false,
}

describe('cookie xem thử', () => {
  it('encode rồi parse trả lại đúng giá trị', () => {
    const c = {
      v: 1 as const,
      targetUserId: target.userId,
      permissions: ['payment_requests' as const],
      facilityIds: [fac],
    }
    expect(parseSandboxCookie(encodeSandboxCookie(c))).toEqual(c)
  })

  it.each([
    ['thiếu', undefined],
    ['không phải JSON', 'khong-phai-json'],
    ['v khác 1', encodeURIComponent(JSON.stringify({ v: 2, targetUserId: uuid() }))],
    ['targetUserId không phải uuid', encodeURIComponent(JSON.stringify({ v: 1, targetUserId: 'abc' }))],
    [
      'quyền không tồn tại',
      encodeURIComponent(JSON.stringify({ v: 1, targetUserId: uuid(), permissions: ['khong_co'] })),
    ],
    ['cơ sở không phải uuid', encodeURIComponent(JSON.stringify({ v: 1, targetUserId: uuid(), facilityIds: ['x'] }))],
  ])('parse trả null khi %s', (_name, raw) => {
    expect(parseSandboxCookie(raw)).toBeNull()
  })
})

describe('buildSandboxContext', () => {
  const cookie = { v: 1 as const, targetUserId: target.userId }

  it('lấy danh tính và quyền của tài khoản đích', () => {
    const ctx = buildSandboxContext(real, target, cookie)
    expect(ctx.userId).toBe(target.userId)
    expect(ctx.fullName).toBe('Lan')
    expect(ctx.isAdmin).toBe(false)
    expect([...ctx.permissions]).toEqual(['payment_requests', 'payment_requests.pay'])
    expect([...ctx.facilityIds]).toEqual([fac])
    expect(ctx.sandbox).toEqual({ realUserId: real.userId, realName: 'Admin' })
  })

  it('giữ tổng số cơ sở của tài khoản đích để biết có thấy tất cả toà hay không', () => {
    const ctx = buildSandboxContext(real, { ...target, facilityCount: 3 }, cookie)
    expect(ctx.facilityCount).toBe(3)
  })

  it('chỉnh tạm thay quyền và cơ sở, không đổi quyền gốc của đích', () => {
    const other = uuid()
    const ctx = buildSandboxContext(real, target, { ...cookie, permissions: ['customers'], facilityIds: [other] })
    expect([...ctx.permissions]).toEqual(['customers'])
    expect([...ctx.facilityIds]).toEqual([other])
    expect([...target.permissions]).toEqual(['payment_requests', 'payment_requests.pay'])
  })

  it('giữ cột bị chặn và phạm vi tất cả dòng của đích; chỉnh tạm quyền thì bỏ', () => {
    const limited = { ...target, denied: new Set(['invoices.approve']), allRows: new Set<'invoices'>(['invoices']) }
    expect(buildSandboxContext(real, limited, cookie).denied).toEqual(limited.denied)
    expect(buildSandboxContext(real, limited, cookie).allRows).toEqual(limited.allRows)
    expect(buildSandboxContext(real, limited, { ...cookie, permissions: ['customers'] }).denied).toBeUndefined()
  })

  it('đích là admin thì bỏ qua chỉnh tạm', () => {
    const adminTarget = { ...target, isAdmin: true }
    const ctx = buildSandboxContext(real, adminTarget, { ...cookie, permissions: ['customers'] })
    expect(ctx.isAdmin).toBe(true)
    expect([...ctx.permissions]).toEqual(['payment_requests', 'payment_requests.pay'])
  })

  it('không sửa real', () => {
    buildSandboxContext(real, target, cookie)
    expect(real.sandbox).toBeUndefined()
    expect(real.userId).not.toBe(target.userId)
  })
})
