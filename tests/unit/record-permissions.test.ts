import { describe, expect, it } from 'vitest'
import {
  ForbiddenError,
  NO_FACILITY,
  NotFoundError,
  assertCanDeleteOnRecord,
  assertCanOnRecord,
  canDeleteOnRecord,
  canOnRecord,
  canViewOnRecord,
  seesAllFacilities,
  type AccessContext,
  type Permission,
} from '@/domain/access'

const FAC_A = '11111111-1111-1111-1111-111111111111'
const FAC_B = '22222222-2222-2222-2222-222222222222'

function ctxOf(perms: Permission[], over: Partial<AccessContext> = {}): AccessContext {
  return {
    userId: 'u1',
    email: 'u@x.com',
    fullName: 'U',
    permissions: new Set(perms),
    facilityIds: new Set([FAC_A]),
    facilityCount: 2,
    isAdmin: false,
    ...over,
  }
}

describe('quyết định theo bản ghi thiếu cơ sở', () => {
  const perms: Permission[] = ['purchasing', 'purchasing:delete', 'contracts:view']

  it('bản ghi có cơ sở: cần quyền và cơ sở nằm trong phạm vi', () => {
    const ctx = ctxOf(perms)
    expect(canOnRecord(ctx, 'purchasing', FAC_A, 'admin_only')).toBe(true)
    expect(canOnRecord(ctx, 'purchasing', FAC_B, 'admin_only')).toBe(false)
    expect(canOnRecord(ctx, 'assets', FAC_A, 'admin_only')).toBe(false)
    expect(canViewOnRecord(ctx, 'contracts', FAC_A, 'admin_only')).toBe(true)
    expect(canDeleteOnRecord(ctx, 'purchasing', FAC_A, 'admin_only')).toBe(true)
    expect(canDeleteOnRecord(ctx, 'purchasing', FAC_B, 'admin_only')).toBe(false)
  })

  it('khoản Chung theo chính sách all_facilities: chỉ người có phạm vi tất cả cơ sở', () => {
    expect(canOnRecord(ctxOf(perms), 'purchasing', null, 'all_facilities')).toBe(false)
    const both = ctxOf(perms, { facilityIds: new Set([FAC_A, FAC_B]) })
    expect(canOnRecord(both, 'purchasing', null, 'all_facilities')).toBe(true)
    expect(canOnRecord(ctxOf(perms, { allFacilities: true }), 'purchasing', null, 'all_facilities')).toBe(true)
    expect(canDeleteOnRecord(both, 'purchasing', null, 'all_facilities')).toBe(true)
  })

  it('có phạm vi tất cả cơ sở vẫn phải có quyền hành động', () => {
    const both = ctxOf(['assets'], { facilityIds: new Set([FAC_A, FAC_B]) })
    expect(canOnRecord(both, 'purchasing', null, 'all_facilities')).toBe(false)
  })

  it('chính sách admin_only: chỉ quản trị, kể cả người có phạm vi tất cả cơ sở', () => {
    const all = ctxOf(perms, { allFacilities: true, facilityIds: new Set([FAC_A, FAC_B]) })
    expect(canOnRecord(all, 'purchasing', null, 'admin_only')).toBe(false)
    expect(canOnRecord(all, 'purchasing', NO_FACILITY, 'admin_only')).toBe(false)
    expect(canOnRecord(ctxOf([], { isAdmin: true }), 'purchasing', null, 'admin_only')).toBe(true)
  })

  it('assert: ngoài phạm vi là NotFound, thiếu quyền là Forbidden', () => {
    const ctx = ctxOf(['contracts:view'])
    expect(() => assertCanOnRecord(ctx, 'purchasing', FAC_B, 'admin_only')).toThrow(NotFoundError)
    expect(() => assertCanOnRecord(ctx, 'purchasing', null, 'all_facilities')).toThrow(NotFoundError)
    expect(() => assertCanOnRecord(ctx, 'purchasing', FAC_A, 'admin_only')).toThrow(ForbiddenError)
    expect(() => assertCanDeleteOnRecord(ctxOf(['purchasing']), 'purchasing', FAC_A, 'admin_only')).toThrow(
      ForbiddenError,
    )
    expect(() => assertCanOnRecord(ctxOf(['purchasing']), 'purchasing', FAC_A, 'admin_only')).not.toThrow()
  })

  it('allFacilities bật thì seesAllFacilities đúng dù số toà được gán ít hơn', () => {
    expect(seesAllFacilities(ctxOf([], { allFacilities: true }))).toBe(true)
    expect(seesAllFacilities(ctxOf([]))).toBe(false)
  })
})
