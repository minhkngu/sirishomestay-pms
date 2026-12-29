import { z } from 'zod'

export const roleInput = z.object({
  name: z.string().trim().min(1, 'Nhập tên vai trò').max(60, 'Tên vai trò tối đa 60 ký tự'),
})

export type RoleInput = z.infer<typeof roleInput>
