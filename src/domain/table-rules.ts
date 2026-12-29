// Quy tắc bảng quyền của vai trò, dịch sang các mã quyền mà hệ thống đang kiểm.
// Nhờ vậy mọi chỗ gọi `can()` / `canView()` hiện có tự theo quy tắc mới. Vai trò chưa lưu quy tắc giữ quyền cũ.
import { can, canView, USER_SOURCE_LABEL, type AccessContext, type Permission } from './access'
import { ForbiddenError } from './errors'

export type StoredTableRule = {
  tableKey: string
  tableAccess: string
  canDelete: boolean
  canAdd?: boolean
  viewRowScope: string
  editRowScope?: string
  includeInternal: boolean
  fields: Record<string, string>
}

export type RoleSource = { rules: StoredTableRule[] }

/**
 * Mã quyền mà một bảng quản. Mức của mã lấy theo cột `field`; không có `field` thì theo mức bảng.
 * `view` là mã cấp ở mức Chỉ xem, `del` là mã cấp khi được xoá dòng.
 */
type Slot = { use: Permission; view?: Permission; del?: Permission; field?: string }

const data = (use: Permission, view: Permission, del?: Permission, field?: string): Slot => ({ use, view, del, field })

/** Lưu quy tắc cho bảng nào thì vai trò bỏ mã cũ của bảng đó. `payment_requests` dịch riêng ở `paymentCodes`. */
const SLOTS: Record<string, Slot[]> = {
  tasks: [{ use: 'tasks.create', field: 'create' }],
  rooms: [data('rooms', 'rooms:view', 'rooms:delete')],
  facilities: [data('facilities', 'facilities:view')],
  customers: [data('customers', 'customers:view', 'customers:delete')],
  contracts: [data('contracts', 'contracts:view', 'contracts:delete')],
  meters: [data('meters', 'meters:view', 'meters:delete')],
  invoices: [data('invoices', 'invoices:view', 'invoices:delete')],
  housekeeping: [data('housekeeping', 'housekeeping:view', 'housekeeping:delete', 'schedule')],
  incidents: [data('incidents', 'incidents:view')],
  maintenance: [data('maintenance', 'maintenance:view', 'maintenance:delete')],
  // Danh mục sản phẩm là một cột của bảng Tài sản nhưng có mã riêng.
  assets: [
    data('assets', 'assets:view', 'assets:delete', 'info'),
    data('assets.catalog', 'assets.catalog:view', 'assets.catalog:delete', 'catalog'),
  ],
  purchasing: [data('purchasing', 'purchasing:view', 'purchasing:delete')],
  contacts: [data('contacts', 'contacts:view', 'contacts:delete')],
  cashbook: [data('cashbook', 'cashbook:view', 'cashbook:delete')],
  operating_cash: [data('operating_cash', 'operating_cash:view', 'operating_cash:delete')],
  hr_staff: [data('hr_staff', 'hr_staff:view')],
  hr_timesheet: [
    data('hr_timesheet.schedule', 'hr_timesheet.schedule:view', undefined, 'schedule'),
    data('hr_timesheet.attendance', 'hr_timesheet.attendance:view', undefined, 'attendance'),
  ],
  hr_payroll: [data('hr_payroll', 'hr_payroll:view')],
  users: [data('users', 'users:view')],
  settings: [data('settings', 'settings:view')],
  templates: [data('templates', 'templates:view')],
  finance_cash: [data('finance_cash', 'finance_cash:view', undefined, 'topup')],
  import: [{ use: 'import' }],
  // Nhật ký chỉ có xem.
  audit: [{ use: 'audit', view: 'audit' }],
}

/**
 * Hành động có chốt chặn riêng trong service: thêm dòng và sửa từng cột chức năng.
 * Cột ở đây chỉ chặn việc sửa; mức "Ẩn" chưa giấu được trên màn hình.
 */
const GUARDS: Record<string, { label: string; fields: Record<string, string>; add: boolean }> = {
  rooms: {
    label: 'Phòng',
    fields: { info: 'Thông tin phòng & giá niêm yết', bulk: 'Sửa nhanh hàng loạt', lifecycle: 'Ngừng / mở lại phòng' },
    add: true,
  },
  facilities: { label: 'Cơ sở', fields: { info: 'Thông tin cơ sở', lifecycle: 'Ngừng / mở lại cơ sở' }, add: false },
  customers: { label: 'Khách hàng', fields: { profile: 'Hồ sơ cơ bản & SĐT' }, add: true },
  contracts: {
    label: 'Hợp đồng',
    fields: {
      lease: 'Hợp đồng thuê & cọc',
      occupants: 'Khách ở cùng',
      addenda: 'Phụ lục & thanh lý',
      handover: 'Bàn giao phòng',
    },
    add: true,
  },
  meters: {
    label: 'Chỉ số',
    fields: { list: 'Danh sách đồng hồ', reading: 'Ghi chỉ số tháng', history: 'Sửa lịch sử chỉ số' },
    add: true,
  },
  invoices: {
    label: 'Hoá đơn',
    fields: {
      edit: 'Tạo / sửa hoá đơn',
      approve: 'Phát hành hoá đơn',
      collect: 'Ghi thu tiền',
      charges: 'Khoản phát sinh / điều chỉnh',
    },
    add: true,
  },
  maintenance: { label: 'Bảo trì định kỳ', fields: { plan: 'Lịch chu kỳ & thiết bị' }, add: true },
  contacts: { label: 'Liên hệ', fields: { name: 'Tên & SĐT thợ / NCC' }, add: true },
  assets: { label: 'Tài sản', fields: {}, add: true },
  purchasing: { label: 'Mua hàng', fields: {}, add: true },
  operating_cash: {
    label: 'Quỹ tiền mặt',
    fields: { entries: 'Thu / chi ngắn hạn', advance: 'Nhân viên tạm ứng & hoàn ứng', credit: 'Tín dụng khách' },
    add: true,
  },
  housekeeping: { label: 'Dọn phòng', fields: {}, add: true },
  incidents: { label: 'Sự cố', fields: {}, add: true },
  hr_staff: { label: 'Nhân viên', fields: { salary: 'Mức lương & điều khoản' }, add: false },
  templates: {
    label: 'Mẫu giấy tờ',
    fields: { documents: 'Mẫu hợp đồng / bàn giao', invoices: 'Mẫu hoá đơn' },
    add: true,
  },
}

/** Phần của quy tắc đang được dùng khi kiểm quyền; phần khác chỉ lưu lại. Bảng không có ở đây mở cho mọi người. */
export const ENFORCED_RULES: Record<
  string,
  {
    canAdd?: true
    canDelete?: true
    editRowScope?: true
    /** Chọn được "Tất cả dòng": danh sách và chốt ghi của bảng đã hiểu phạm vi mọi cơ sở. */
    allRows?: true
    viewRowScope?: true
    includeInternal?: true
    fields: string[]
    /** Cột chỉ chặn sửa: chỉ chọn được Chỉ xem hoặc Được sửa. */
    editOnly?: string[]
  }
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
  payment_requests: { viewRowScope: true, includeInternal: true, fields: ['paid', 'internal'] },
}
for (const [key, guard] of Object.entries(GUARDS)) {
  const entry = (ENFORCED_RULES[key] ??= { fields: [] })
  const editOnly = Object.keys(guard.fields).filter((f) => !entry.fields.includes(f))
  entry.fields = [...entry.fields, ...editOnly]
  if (editOnly.length) entry.editOnly = editOnly
  if (guard.add) entry.canAdd = true
}

function paymentCodes(rule: StoredTableRule): Permission[] {
  const edit = rule.tableAccess === 'edit' || rule.tableAccess === 'manage'
  const on = (field: string) => rule.fields[field] === 'edit'
  const out: Permission[] = []
  if (rule.viewRowScope === 'facilities' || rule.viewRowScope === 'all')
    out.push(edit ? 'payment_requests' : 'payment_requests:view')
  if (on('paid')) out.push('payment_requests.pay')
  if (rule.includeInternal && rule.fields.internal !== 'hidden') out.push('payment_requests.internal')
  return out
}

function codesOf(rule: StoredTableRule): Permission[] {
  if (rule.tableAccess === 'none') return []
  if (rule.tableKey === 'payment_requests') return paymentCodes(rule)
  // "Dòng được sửa: Không dòng nào" thì chỉ còn quyền xem.
  const edit = rule.tableAccess === 'manage' || (rule.tableAccess === 'edit' && rule.editRowScope !== 'none')
  return (SLOTS[rule.tableKey] ?? []).flatMap((slot): Permission[] => {
    const level = slot.field ? (rule.fields[slot.field] ?? 'hidden') : edit ? 'edit' : 'view'
    if (level === 'hidden') return []
    if (level === 'view' || !edit) return slot.view ? [slot.view] : []
    return slot.del && rule.canDelete ? [slot.use, slot.del] : [slot.use]
  })
}

/** Quyền hiệu lực của một vai trò, đọc thẳng từ quy tắc bảng đã lưu. */
export const compileRole = ({ rules }: RoleSource): Permission[] => rules.flatMap(codesOf)

/** Nguồn quyền kèm nhãn để Soi quyền nói rõ quyền đến từ đâu. */
export type LabeledSource = RoleSource & { label: string }

/** Quy tắc chỉnh riêng của một người thay hẳn quy tắc vai trò ở đúng bảng đó; bảng khác giữ hợp quyền vai trò. */
export function withOverrides(roles: LabeledSource[], own: StoredTableRule[]): LabeledSource[] {
  if (!own.length) return roles
  const replaced = new Set(own.map((r) => r.tableKey))
  return [
    ...roles.map((r) => ({ ...r, rules: r.rules.filter((x) => !replaced.has(x.tableKey)) })),
    { label: USER_SOURCE_LABEL, rules: own },
  ]
}

/** Mọi mã quyền do một bảng quản. */
const codesManagedBy = (tableKey: string): (Permission | undefined)[] =>
  tableKey === 'payment_requests'
    ? ['payment_requests', 'payment_requests:view', 'payment_requests.pay', 'payment_requests.internal']
    : (SLOTS[tableKey] ?? []).flatMap((s) => [s.use, s.view, s.del])

/** Như `withOverrides` khi chỉ có sẵn mã quyền của vai trò: bỏ mã của bảng đã chỉnh riêng rồi thêm mã từ quy tắc riêng. */
export function overrideCodes(roleCodes: Permission[], own: StoredTableRule[]): Permission[] {
  const replaced = new Set(own.flatMap((r) => codesManagedBy(r.tableKey)))
  return [...new Set([...roleCodes.filter((c) => !replaced.has(c)), ...compileRole({ rules: own })])]
}

/** Xem hoặc nạp / rút Quỹ kế toán. */
export function canFinanceCash(ctx: AccessContext, level: 'view' | 'edit'): boolean {
  return level === 'view' ? canView(ctx, 'finance_cash') : can(ctx, 'finance_cash')
}

/** Bảng gắn cơ sở đã hiểu "Tất cả dòng". */
const ALL_ROWS_TABLES = [
  'rooms',
  'facilities',
  'customers',
  'contracts',
  'meters',
  'invoices',
  'maintenance',
  'contacts',
  'assets',
  'purchasing',
  'housekeeping',
  'cashbook',
  'operating_cash',
]
for (const key of Object.keys(SLOTS)) if (ENFORCED_RULES[key]) ENFORCED_RULES[key].editRowScope = true
for (const key of ALL_ROWS_TABLES) Object.assign(ENFORCED_RULES[key]!, { allRows: true, viewRowScope: true })

/** Mã quyền được mở trên mọi cơ sở. Phạm vi xem chỉ mở mã Xem, phạm vi sửa mở mã Sửa và Xoá. */
export function allRowCodes(roles: RoleSource[]): Set<Permission> {
  const out = new Set<Permission>()
  for (const { rules } of roles)
    for (const rule of rules) {
      if (!ALL_ROWS_TABLES.includes(rule.tableKey) || rule.tableAccess === 'none') continue
      const manage = rule.tableAccess === 'manage'
      for (const slot of SLOTS[rule.tableKey]!) {
        if (slot.view && (manage || rule.viewRowScope === 'all')) out.add(slot.view)
        if (manage || (rule.tableAccess === 'edit' && rule.editRowScope === 'all')) {
          out.add(slot.use)
          if (slot.del) out.add(slot.del)
        }
      }
    }
  return out
}

const ADD = '+add'

/** Hành động bị cấm sau khi gộp mọi vai trò: chỉ cấm khi không vai trò nào cho. */
export function deniedActions(roles: RoleSource[]): Set<string> {
  const denied = new Set<string>()
  for (const [table, guard] of Object.entries(GUARDS)) {
    if (!roles.some((r) => r.rules.some((x) => x.tableKey === table))) continue
    const granted = (part: string) =>
      roles.some((role) => {
        const rule = role.rules.find((x) => x.tableKey === table)
        if (!rule) return false
        if (rule.tableAccess === 'manage') return true
        if (rule.tableAccess !== 'edit') return false
        return part === ADD ? rule.canAdd !== false : (rule.fields[part] ?? 'edit') === 'edit'
      })
    for (const part of [...Object.keys(guard.fields), ...(guard.add ? [ADD] : [])])
      if (!granted(part)) denied.add(`${table}.${part}`)
  }
  return denied
}

/**
 * Quy tắc bảng cho ra đúng tập quyền này (chiều ngược của `compileRole`): dùng cho dữ liệu mẫu, test và đối chiếu
 * migration 0137.
 */
export function rulesOf(permissions: readonly Permission[]): StoredTableRule[] {
  const has = (p?: Permission) => p !== undefined && permissions.includes(p)
  const rule = (tableKey: string, edit: boolean, over: Partial<StoredTableRule>): StoredTableRule => ({
    tableKey,
    tableAccess: edit ? 'edit' : 'view',
    canAdd: edit,
    canDelete: false,
    editRowScope: edit ? 'facilities' : 'none',
    viewRowScope: 'editable_only',
    includeInternal: false,
    fields: {},
    ...over,
  })
  const tables = Object.entries(SLOTS).flatMap(([tableKey, slots]) => {
    if (!slots.some((x) => has(x.use) || has(x.view))) return []
    const edit = slots.some((x) => has(x.use))
    const level = edit ? 'edit' : 'view'
    const fields = Object.fromEntries([
      ...Object.keys(GUARDS[tableKey]?.fields ?? {}).map((field) => [field, level]),
      ...slots.flatMap((x) => (x.field ? [[x.field, has(x.use) ? 'edit' : has(x.view) ? 'view' : 'hidden']] : [])),
    ])
    return [rule(tableKey, edit, { canDelete: slots.some((x) => has(x.del)), fields })]
  })
  const listed = has('payment_requests') || has('payment_requests:view')
  const on = (p: Permission) => (has(p) ? 'edit' : 'hidden')
  const paid = on('payment_requests.pay')
  const internal = on('payment_requests.internal')
  if (!listed && [paid, internal].every((x) => x === 'hidden')) return tables
  return [
    ...tables,
    rule('payment_requests', has('payment_requests'), {
      viewRowScope: listed ? 'facilities' : 'own',
      includeInternal: internal === 'edit',
      fields: { paid, internal },
    }),
  ]
}

export function assertColumn(ctx: AccessContext, table: string, field: string): void {
  if (ctx.isAdmin || !ctx.denied?.has(`${table}.${field}`)) return
  const guard = GUARDS[table]
  throw new ForbiddenError(`Bị chặn: Bảng [${guard.label}] → Cột [${guard.fields[field]}] đang ở mức Chỉ xem`)
}

export function assertAdd(ctx: AccessContext, table: string): void {
  if (ctx.isAdmin || !ctx.denied?.has(`${table}.${ADD}`)) return
  throw new ForbiddenError(`Bị chặn: Bảng [${GUARDS[table].label}] không được thêm dòng mới`)
}
