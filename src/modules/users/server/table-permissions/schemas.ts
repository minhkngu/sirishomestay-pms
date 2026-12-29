import { z } from 'zod'

/** Một quy tắc quyền của một bảng, không kèm chủ và mã bảng. */
export const ruleFields = {
  tableAccess: z.enum(['none', 'view', 'edit', 'manage']),
  canAdd: z.boolean(),
  canDelete: z.boolean(),
  editRowScope: z.enum(['none', 'own', 'facilities', 'all']),
  viewRowScope: z.enum(['editable_only', 'own', 'facilities', 'all']),
  includeInternal: z.boolean(),
  fields: z.record(z.string(), z.enum(['hidden', 'view', 'edit'])),
}

/** Thay đổi quyền riêng của một người, khoá theo mã bảng: quy tắc mới, hoặc null để đặt lại theo vai trò. */
export const userTableChanges = z.record(z.string(), z.object(ruleFields).nullable())

export type UserTableChanges = z.infer<typeof userTableChanges>
