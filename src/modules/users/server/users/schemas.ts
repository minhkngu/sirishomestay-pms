import { z } from 'zod'
import { userTableChanges } from '../table-permissions/schemas'

const accessFields = {
  fullName: z.string().trim().min(1, 'Nhập họ tên'),
  facilityIds: z.array(z.string().uuid()),
  isAdmin: z.boolean().default(false),
  /** Vai trò đang gắn (vai trò sống: sửa vai trò là đổi quyền của người mang). */
  roleIds: z.array(z.string().uuid()).default([]),
  /** Phạm vi tất cả cơ sở, gồm cả cơ sở mở sau này; không dùng danh sách `facilityIds`. */
  allFacilities: z.boolean().default(false),
}

/** Người không phải admin phải có ít nhất một vai trò. */
const needsRole = (v: { isAdmin: boolean; roleIds: unknown[] }) => v.isAdmin || v.roleIds.length > 0
const needsRoleMessage = { message: 'Chọn ít nhất một vai trò', path: ['roleIds'] }

const passwordField = z.string().min(8, 'Mật khẩu tối thiểu 8 ký tự')

export const passwordInput = z
  .object({ password: passwordField, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { message: 'Hai mật khẩu không khớp', path: ['confirm'] })

export const userInput = z
  .object({
    email: z.string().trim().toLowerCase().email('Email không hợp lệ'),
    password: passwordField,
    ...accessFields,
  })
  .refine(needsRole, needsRoleMessage)

/** Hồ sơ người dùng mới (không có mật khẩu: mật khẩu chỉ đi vào tài khoản đăng nhập, không vào hồ sơ hay nhật ký). */
export const userProfileInput = z
  .object({
    email: z.string().trim().toLowerCase().email('Email không hợp lệ'),
    ...accessFields,
  })
  .refine(needsRole, needsRoleMessage)

/** Dữ liệu lưu quyền truy cập của người dùng đã có. */
export const userAccessInput = z
  .object({ ...accessFields, isActive: z.boolean(), tableRules: userTableChanges.optional() })
  .refine(needsRole, needsRoleMessage)

export const userUpdateInput = userAccessInput

export type UserInput = z.infer<typeof userInput>
export type UserProfileInput = z.infer<typeof userProfileInput>
export type UserAccessInput = z.infer<typeof userAccessInput>
