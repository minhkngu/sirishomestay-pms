// Quy tắc bảng quyền của vai trò, dịch sang các mã quyền mà hệ thống đang kiểm.
// Nhờ vậy mọi chỗ gọi `can()` / `canView()` hiện có tự theo quy tắc mới. Vai trò chưa lưu quy tắc giữ quyền cũ.
import { can, type AccessContext, type Permission } from './access'

export type StoredTableRule = {
  tableKey: string
  tableAccess: string
  canDelete: boolean
  viewRowScope: string
  includeInternal: boolean
  fields: Record<string, string>
}

export type RoleSource = { permissions: string[]; rules: StoredTableRule[] }

/**
 * Mã quyền mà một bảng quản. Mức của mã lấy theo cột `field`; không có `field` thì theo mức bảng.
 * `view` là mã cấp ở mức Chỉ xem, `del` là mã cấp khi được xoá dòng.
 */
type Slot = { use: Permission; view?: Permission; del?: Permission; field?: string }

const data = (use: Permission, view: Permission, del?: Permission, field?: string): Slot => ({ use, view, del, field })

/** Lưu quy tắc cho bảng nào thì vai trò bỏ mã cũ của bảng đó. `payment_requests` dịch riêng ở `paymentCodes`. */
const SLOTS: Record<string, Slot[]> = {
  approvals: [
    { use: 'payments_approve', field: 'payment' },
    { use: 'hr_attendance_approve', field: 'attendance' },
    { use: 'hr_advance_approve', field: 'advance' },
  ],
  tasks: [{ use: 'tasks', field: 'create' }],
  rooms: [data('rooms', 'rooms_view', 'rooms_delete')],
  facilities: [data('facilities', 'facilities_view')],
  customers: [data('tenants', 'tenants_view', 'tenants_delete')],
  contracts: [data('contracts', 'contracts_view', 'contracts_delete')],
  meters: [data('meters', 'meters_view', 'meters_delete')],
  invoices: [data('invoices', 'invoices_view', 'invoices_delete')],
  housekeeping: [data('housekeeping', 'housekeeping_view', 'housekeeping_delete', 'schedule')],
  incidents: [data('incidents', 'incidents_view')],
  maintenance: [data('maintenance', 'maintenance_view', 'maintenance_delete')],
  assets: [data('assets', 'assets_view', 'assets_delete', 'info')],
  purchasing: [data('purchasing', 'purchasing_view', 'purchasing_delete')],
  contacts: [data('contacts', 'contacts_view', 'contacts_delete')],
  cashbook: [data('cashbook', 'cashbook_view', 'cashbook_delete')],
  operating_cash: [data('short_term_cash', 'short_term_cash_view', 'short_term_cash_delete')],
  hr_staff: [data('hr', 'hr_view')],
  hr_timesheet: [
    data('hr_schedule', 'hr_schedule_view', undefined, 'schedule'),
    data('hr_attendance', 'hr_attendance_view', undefined, 'attendance'),
  ],
  hr_payroll: [data('hr_payroll', 'hr_payroll_view')],
  users: [data('users', 'users_view')],
  settings: [data('settings', 'settings_view')],
  templates: [data('templates', 'templates_view')],
  import: [{ use: 'import' }],
  // Nhật ký chỉ có xem.
  audit: [{ use: 'audit', view: 'audit' }],
}

const PAYMENT_CODES: Permission[] = ['payments', 'payments_view', 'payments_pay', 'payments_direct', 'finance_internal']

const ownedBy = (tableKey: string): Permission[] =>
  tableKey === 'payment_requests'
    ? PAYMENT_CODES
    : (SLOTS[tableKey] ?? []).flatMap((s) => [s.use, s.view, s.del].filter((p) => p !== undefined))

/** Phần của quy tắc đang được dùng khi kiểm quyền; phần khác chỉ lưu lại. Bảng không có ở đây mở cho mọi người. */
export const ENFORCED_RULES: Record<
  string,
  { canDelete?: true; viewRowScope?: true; includeInternal?: true; fields: string[] }
> = {
  ...Object.fromEntries(
    Object.entries(SLOTS).map(([key, slots]) => [
      key,
      {
        ...(slots.some((s) => s.del) && { canDelete: true as const }),
        fields: slots.flatMap((s) => s.field ?? []),
      },
    ]),
  ),
  payment_requests: { viewRowScope: true, includeInternal: true, fields: ['paid', 'direct', 'internal'] },
  finance_cash: { fields: ['topup'] },
}

function paymentCodes(rule: StoredTableRule, original: string[]): Permission[] {
  const edit = rule.tableAccess === 'edit' || rule.tableAccess === 'manage'
  const on = (field: string) => rule.fields[field] === 'edit'
  const out: Permission[] = []
  if (rule.viewRowScope === 'facilities' || rule.viewRowScope === 'all')
    out.push(edit && original.includes('payments') ? 'payments' : 'payments_view')
  if (on('paid')) out.push('payments_pay')
  if (on('direct')) out.push('payments_direct')
  if (rule.includeInternal && rule.fields.internal !== 'hidden') out.push('finance_internal')
  return out
}

function codesOf(rule: StoredTableRule, original: string[]): Permission[] {
  if (rule.tableAccess === 'none') return []
  if (rule.tableKey === 'payment_requests') return paymentCodes(rule, original)
  const edit = rule.tableAccess === 'edit' || rule.tableAccess === 'manage'
  return (SLOTS[rule.tableKey] ?? []).flatMap((slot): Permission[] => {
    const level = slot.field ? (rule.fields[slot.field] ?? 'hidden') : edit ? 'edit' : 'view'
    if (level === 'hidden') return []
    if (level === 'view' || !edit) return slot.view ? [slot.view] : []
    // Quyền Chấm công đã gồm duyệt sửa công: không cấp thêm mã duyệt (mã này còn chọn người nhận tin Telegram).
    if (slot.use === 'hr_attendance_approve' && !original.includes(slot.use) && original.includes('hr_attendance'))
      return []
    return slot.del && rule.canDelete ? [slot.use, slot.del] : [slot.use]
  })
}

/** Quyền hiệu lực của một vai trò sau khi áp quy tắc đã lưu. */
export function compileRole({ permissions, rules }: RoleSource): string[] {
  const owned = new Set<string>(rules.flatMap((r) => ownedBy(r.tableKey)))
  return [...permissions.filter((p) => !owned.has(p)), ...rules.flatMap((r) => codesOf(r, permissions))]
}

export type FinanceCashAccess = 'none' | 'view' | 'edit'

/**
 * Quỹ kế toán chưa có mã quyền riêng (đang đi theo "Chi tiền"), nên khi có vai trò lưu quy tắc thì trả mức ghi đè.
 * Lấy mức cao nhất giữa quyền cấp riêng và từng vai trò. `undefined`: không ghi đè.
 */
export function financeCashOverride(own: string[], roles: RoleSource[]): FinanceCashAccess | undefined {
  const touched = roles.some((r) =>
    r.rules.some((x) => x.tableKey === 'finance_cash' || x.tableKey === 'payment_requests'),
  )
  if (!touched) return undefined
  const levels = roles.map((role): FinanceCashAccess => {
    const rule = role.rules.find((x) => x.tableKey === 'finance_cash')
    if (!rule) return role.permissions.includes('payments_pay') ? 'edit' : 'none'
    if (rule.tableAccess === 'none') return 'none'
    return rule.fields.topup === 'edit' ? 'edit' : 'view'
  })
  if (own.includes('payments_pay')) levels.push('edit')
  return levels.includes('edit') ? 'edit' : levels.includes('view') ? 'view' : 'none'
}

/** Xem hoặc nạp / rút Quỹ kế toán. */
export function canFinanceCash(ctx: AccessContext, level: 'view' | 'edit'): boolean {
  if (ctx.isAdmin || ctx.financeCash === undefined) return can(ctx, 'payments_pay')
  return ctx.financeCash === 'edit' || (level === 'view' && ctx.financeCash === 'view')
}
