// Bước 1 của "Bảng Dev theo menu": mô tả mỗi mục menu là một bảng, mỗi chức năng là một cột,
// rồi suy mức Ẩn / Xem / Sửa từ quyền đang có. Chỉ để soi, không quyết định quyền lúc chạy.
import {
  can,
  canDelete,
  canView,
  seesAllFacilities,
  type AccessContext,
  type Permission,
  type UsePermission,
} from '@/domain/access'
import { ENFORCED_RULES } from '@/domain/table-rules'

export type TableLevel = 'none' | 'view' | 'edit' | 'manage'
export type FieldLevel = 'hidden' | 'view' | 'edit'

export const TABLE_LEVEL_LABELS: Record<TableLevel, string> = {
  none: 'Không truy cập',
  view: 'Chỉ xem',
  edit: 'Được sửa',
  manage: 'Quản trị',
}
export const FIELD_LEVEL_LABELS: Record<FieldLevel, string> = { hidden: 'Ẩn', view: 'Chỉ xem', edit: 'Được sửa' }
/** Bản ngắn cho thanh chọn một chạm. */
export const FIELD_LEVEL_SHORT_LABELS: Record<FieldLevel, string> = { hidden: 'Ẩn', view: 'Xem', edit: 'Sửa' }

/** `all`: ai cũng được; `admin`: chỉ quản trị viên; mảng: có một trong các quyền này. */
type Rule = 'all' | 'admin' | UsePermission[]
type EditRule = 'all' | 'admin' | Permission[] | null

export type FieldSpec = { key: string; label: string; view: Rule; edit: EditRule }

/**
 * Phạm vi dòng hiện nay của bảng: `facility` theo cơ sở được giao; `shared` như `facility` và có thêm dòng chung
 * (không gắn cơ sở); `people` theo người có tên trong dòng; `own` chỉ của mình; `global` dùng chung mọi cơ sở.
 */
export type RowModel = 'facility' | 'shared' | 'people' | 'own' | 'global'

export type TableSpec = {
  /** Trùng `NavItem.id`. */
  key: string
  open: Rule | 'employee'
  rows: RowModel
  /** Quyền dùng để biết có được xoá dòng; bỏ trống khi bảng không có quyền Xoá riêng. */
  remove?: UsePermission
  /** Ghi chú về chỗ code hiện tại khác mô hình bảng. */
  note?: string
  fields: FieldSpec[]
}

const field = (key: string, label: string, view: Rule, edit: EditRule = null): FieldSpec => ({ key, label, view, edit })
/** Cột thường: xem theo quyền Xem/Sửa của mục, sửa theo quyền Sửa. */
const std = (key: string, label: string, perm: UsePermission) => field(key, label, [perm], [perm])

export const TABLES: TableSpec[] = [
  {
    key: 'reminders',
    open: 'all',
    rows: 'facility',
    note: 'Nội dung từng thẻ lọc theo quyền của mục tương ứng.',
    fields: [
      field('kpi', 'KPI công nợ & phòng', 'all'),
      field('cards', 'Thẻ nhắc việc', 'all'),
      field('facility_filter', 'Lọc theo cơ sở', 'all'),
    ],
  },
  {
    key: 'tasks',
    open: 'all',
    rows: 'people',
    note: 'Xem, sửa từng việc theo tên trong việc; quyền Giao việc chỉ quyết định tạo mới và được chọn.',
    fields: [
      field('info', 'Thông tin việc', 'all', 'all'),
      field('create', 'Tạo & giao việc', ['tasks.create'], ['tasks.create']),
      field('status', 'Đổi trạng thái', 'all', 'all'),
      field('comments', 'Bình luận & tệp', 'all', 'all'),
    ],
  },
  {
    key: 'rooms',
    open: ['rooms'],
    rows: 'facility',
    remove: 'rooms',
    fields: [
      std('info', 'Thông tin phòng & giá niêm yết', 'rooms'),
      std('amenities', 'Tiện ích phòng', 'rooms'),
      std('bulk', 'Sửa nhanh hàng loạt', 'rooms'),
      std('lifecycle', 'Ngừng / mở lại phòng', 'rooms'),
    ],
  },
  {
    key: 'facilities',
    open: ['facilities'],
    rows: 'facility',
    note: 'Tạo và xoá cơ sở chỉ quản trị viên.',
    fields: [
      std('info', 'Thông tin cơ sở', 'facilities'),
      std('bank', 'Tài khoản ngân hàng & QR', 'facilities'),
      std('places', 'Khu chung & toạ độ chấm công', 'facilities'),
      std('lifecycle', 'Ngừng / mở lại cơ sở', 'facilities'),
      field('create', 'Tạo / xoá cơ sở', 'admin', 'admin'),
    ],
  },
  {
    key: 'customers',
    open: ['customers'],
    rows: 'facility',
    remove: 'customers',
    fields: [
      std('profile', 'Hồ sơ cơ bản & SĐT', 'customers'),
      field('identity', 'CCCD / Passport & ảnh giấy tờ', ['customers'], ['customers']),
      std('visa', 'Hạn visa', 'customers'),
      std('wallet', 'Ví khách', 'customers'),
    ],
  },
  {
    key: 'contracts',
    open: ['contracts'],
    rows: 'facility',
    remove: 'contracts',
    fields: [
      std('lease', 'Hợp đồng thuê & cọc', 'contracts'),
      std('occupants', 'Khách ở cùng', 'contracts'),
      std('fees', 'Biểu phí áp dụng', 'contracts'),
      std('addenda', 'Phụ lục & thanh lý', 'contracts'),
      std('handover', 'Bàn giao phòng', 'contracts'),
      field('export', 'Xuất Word / PDF', ['contracts'], ['contracts']),
    ],
  },
  {
    key: 'meters',
    open: ['meters'],
    rows: 'facility',
    remove: 'meters',
    fields: [
      std('list', 'Danh sách đồng hồ', 'meters'),
      std('reading', 'Ghi chỉ số tháng', 'meters'),
      std('history', 'Sửa lịch sử chỉ số', 'meters'),
    ],
  },
  {
    key: 'invoices',
    open: ['invoices'],
    rows: 'facility',
    remove: 'invoices',
    fields: [
      std('edit', 'Tạo / sửa hoá đơn', 'invoices'),
      std('approve', 'Phát hành hoá đơn', 'invoices'),
      std('collect', 'Ghi thu tiền', 'invoices'),
      std('charges', 'Khoản phát sinh / điều chỉnh', 'invoices'),
      field('export', 'Xuất PDF / PNG', ['invoices'], null),
    ],
  },
  {
    key: 'housekeeping',
    open: ['housekeeping', 'customers'],
    rows: 'facility',
    remove: 'housekeeping',
    note: 'Người có quyền Khách hàng cũng mở được trang.',
    fields: [
      field('stays', 'Lượt lưu trú ngắn hạn', ['housekeeping', 'customers'], ['customers']),
      std('schedule', 'Lịch dọn chu kỳ', 'housekeeping'),
      field('assign', 'Phân công & đánh dấu xong', ['housekeeping', 'customers'], ['housekeeping']),
    ],
  },
  {
    key: 'incidents',
    open: ['incidents'],
    rows: 'people',
    note: 'Chỉ người có tên trong sự cố mới xem được, kể cả quản trị viên.',
    fields: [
      std('info', 'Thông tin & vị trí sự cố', 'incidents'),
      std('assets', 'Gắn tài sản liên quan', 'incidents'),
      std('assign', 'Phân công & trạng thái', 'incidents'),
      std('comments', 'Bình luận & ảnh', 'incidents'),
      std('cost', 'Chi phí / tính khách', 'incidents'),
    ],
  },
  {
    key: 'maintenance',
    open: ['maintenance'],
    rows: 'facility',
    remove: 'maintenance',
    fields: [
      std('plan', 'Lịch chu kỳ & thiết bị', 'maintenance'),
      std('log', 'Ghi lần thực hiện & chi phí', 'maintenance'),
    ],
  },
  {
    key: 'assets',
    open: ['assets', 'assets.catalog'],
    rows: 'facility',
    remove: 'assets',
    fields: [
      std('info', 'Thông tin & mã tài sản', 'assets'),
      std('value', 'Giá trị tài sản', 'assets'),
      std('move', 'Phân bổ / đổi vị trí', 'assets'),
      std('dispose', 'Thay thế / thanh lý', 'assets'),
      std('stock', 'Vật tư & xuất nhập kho', 'assets'),
      field('catalog', 'Danh mục sản phẩm', ['assets.catalog', 'assets', 'purchasing'], ['assets.catalog']),
    ],
  },
  {
    key: 'purchasing',
    open: ['purchasing'],
    rows: 'shared',
    remove: 'purchasing',
    fields: [
      std('lot', 'Lập / sửa lô mua', 'purchasing'),
      std('pay', 'Ghi đặt cọc / thanh toán', 'purchasing'),
      field('receive', 'Nhập kho (sinh tài sản, vật tư)', ['purchasing'], ['assets']),
      std('allocate', 'Phân bổ lô', 'purchasing'),
    ],
  },
  {
    key: 'contacts',
    open: ['contacts'],
    rows: 'facility',
    remove: 'contacts',
    fields: [
      std('name', 'Tên & SĐT thợ / NCC', 'contacts'),
      field('bank', 'Số tài khoản ngân hàng', ['contacts'], ['contacts']),
      std('links', 'Liên kết sự cố / mua hàng', 'contacts'),
    ],
  },
  {
    key: 'payment_requests',
    open: 'all',
    rows: 'shared',
    note: 'Ai cũng lập và xem phiếu của mình; quyền Xem / chi mở phiếu của người khác. Duyệt cài ở Quy trình.',
    fields: [
      field('request', 'Lập / sửa phiếu', 'all', 'all'),
      field('account', 'Số tài khoản người nhận đầy đủ', 'all', ['payment_requests.pay']),
      field('paid', 'Xác nhận đã chi & chứng từ', 'all', ['payment_requests.pay']),
      field('internal', 'Phiếu nội bộ', ['payment_requests.internal'], ['payment_requests.internal']),
    ],
  },
  {
    key: 'cashbook',
    open: ['cashbook'],
    rows: 'shared',
    remove: 'cashbook',
    fields: [
      std('income', 'Dòng thu & cọc khách', 'cashbook'),
      field('expense', 'Dòng chi cơ sở', ['cashbook'], null),
      field('summary', 'Tổng hợp thu chi', ['cashbook'], null),
    ],
  },
  {
    key: 'finance_cash',
    open: ['finance_cash'],
    rows: 'shared',
    fields: [
      field('balance', 'Số dư quỹ', ['finance_cash'], null),
      field('topup', 'Nạp / rút quỹ', ['finance_cash'], ['finance_cash']),
      field('expense', 'Dòng chi từ phiếu / ứng lương', ['finance_cash'], ['finance_cash']),
    ],
  },
  {
    key: 'operating_cash',
    open: ['operating_cash'],
    rows: 'shared',
    remove: 'operating_cash',
    fields: [
      field('balance', 'Số dư quỹ', ['operating_cash'], null),
      std('entries', 'Thu / chi ngắn hạn', 'operating_cash'),
      std('advance', 'Nhân viên tạm ứng & hoàn ứng', 'operating_cash'),
      std('credit', 'Tín dụng khách', 'operating_cash'),
    ],
  },
  {
    key: 'hr_staff',
    open: ['hr_staff'],
    rows: 'facility',
    fields: [
      std('profile', 'Hồ sơ & liên kết tài khoản', 'hr_staff'),
      std('salary', 'Mức lương & điều khoản', 'hr_staff'),
      field('bank', 'Số tài khoản ngân hàng đầy đủ', ['hr_staff', 'hr_payroll'], ['hr_staff']),
      std('leaving', 'Ngày nghỉ việc', 'hr_staff'),
    ],
  },
  {
    key: 'hr_timesheet',
    open: ['hr_timesheet.schedule', 'hr_timesheet.attendance'],
    rows: 'facility',
    fields: [
      std('schedule', 'Xếp ca & mẫu ca', 'hr_timesheet.schedule'),
      std('attendance', 'Bảng chấm công & nhập Excel', 'hr_timesheet.attendance'),
      std('leave', 'Ngày nghỉ & tăng ca', 'hr_timesheet.attendance'),
    ],
  },
  {
    key: 'hr_payroll',
    open: ['hr_payroll'],
    rows: 'facility',
    fields: [
      std('sheet', 'Bảng lương & thực nhận', 'hr_payroll'),
      std('adjust', 'Thưởng / phạt / điều chỉnh', 'hr_payroll'),
      std('advance', 'Ứng lương', 'hr_payroll'),
      std('lock', 'Chốt / mở lại kỳ lương', 'hr_payroll'),
      std('payout', 'Ghi thực chi lương', 'hr_payroll'),
    ],
  },
  {
    key: 'my_schedule',
    open: 'employee',
    rows: 'own',
    fields: [
      field('view', 'Xem lịch ca', 'all'),
      field('clock', 'Tự chấm công', 'all', 'all'),
      field('fix', 'Gửi yêu cầu sửa công', 'all', 'all'),
    ],
  },
  { key: 'my_payroll', open: 'employee', rows: 'own', fields: [field('slip', 'Xem phiếu lương', 'all')] },
  {
    key: 'my_advances',
    open: 'employee',
    rows: 'own',
    fields: [field('limit', 'Xem mức ứng tối đa', 'all'), field('request', 'Gửi yêu cầu ứng', 'all', 'all')],
  },
  {
    key: 'users',
    open: ['users'],
    rows: 'global',
    note: 'Thêm, sửa, khoá tài khoản và đặt mật khẩu chỉ quản trị viên.',
    fields: [
      field('accounts', 'Danh sách tài khoản', ['users'], 'admin'),
      field('roles', 'Vai trò & phân quyền', ['users'], ['users']),
      field('facilities', 'Gán cơ sở', ['users'], 'admin'),
      field('sandbox', 'Chế độ xem thử', 'admin', 'admin'),
    ],
  },
  {
    key: 'settings',
    open: ['settings'],
    rows: 'global',
    note: 'Danh mục dùng chung cần thêm phạm vi tất cả cơ sở.',
    fields: [
      std('general', 'Cài đặt chung & thông báo', 'settings'),
      std('types', 'Loại phí / đồng hồ / tài sản', 'settings'),
      std('telegram', 'Cài đặt Telegram', 'settings'),
    ],
  },
  {
    key: 'templates',
    open: ['templates'],
    rows: 'global',
    fields: [
      std('documents', 'Mẫu hợp đồng / bàn giao', 'templates'),
      std('invoices', 'Mẫu hoá đơn', 'templates'),
      field('preview', 'Xem trước PDF', ['templates'], null),
    ],
  },
  {
    key: 'import',
    open: ['import'],
    rows: 'facility',
    fields: [field('sample', 'Tải file mẫu', ['import'], null), std('run', 'Nhập Excel vào hệ thống', 'import')],
  },
  {
    key: 'audit',
    open: ['audit'],
    rows: 'facility',
    fields: [field('history', 'Xem lịch sử thao tác', ['audit']), field('filter', 'Lọc theo người / bảng', ['audit'])],
  },
]

/** Người (hoặc vai trò) đang soi. Vai trò không có cơ sở và không tính hồ sơ nhân viên. */
export type Subject = {
  isAdmin: boolean
  permissions: Permission[]
  facilityIds: string[]
  allFacilities: boolean
  facilityCount: number
  hasEmployee: boolean
}

export type TableAccess = {
  level: TableLevel
  canAdd: boolean
  /** null: bảng không có quyền Xoá riêng. */
  canDelete: boolean | null
  fields: Record<string, FieldLevel>
}

const contextOf = (s: Subject): AccessContext => ({
  userId: '',
  email: '',
  fullName: '',
  isAdmin: s.isAdmin,
  permissions: new Set(s.permissions),
  facilityIds: new Set(s.facilityIds),
  facilityCount: s.facilityCount,
  allFacilities: s.allFacilities,
})

const passes = (ctx: AccessContext, rule: Rule) =>
  rule === 'all' || (rule === 'admin' ? ctx.isAdmin : rule.some((p) => canView(ctx, p)))

const passesEdit = (ctx: AccessContext, rule: EditRule) =>
  rule === 'all' || (rule === 'admin' ? ctx.isAdmin : !!rule?.some((p) => can(ctx, p)))

export function evaluateTable(table: TableSpec, subject: Subject): TableAccess {
  const ctx = contextOf(subject)
  const open = table.open === 'employee' ? subject.hasEmployee : passes(ctx, table.open)
  const fields: Record<string, FieldLevel> = {}
  for (const f of table.fields) {
    fields[f.key] = !open ? 'hidden' : passesEdit(ctx, f.edit) ? 'edit' : passes(ctx, f.view) ? 'view' : 'hidden'
  }
  const editable = Object.values(fields).includes('edit')
  const level: TableLevel = !open ? 'none' : ctx.isAdmin ? 'manage' : editable ? 'edit' : 'view'
  return {
    level,
    canAdd: editable,
    canDelete: table.remove ? open && canDelete(ctx, table.remove) : null,
    fields,
  }
}

/** Phạm vi dòng hiện nay, bằng lời. */
export function describeRows(table: TableSpec, subject: Subject): string {
  if (table.rows === 'own') return 'Chỉ của mình'
  if (table.rows === 'people') return 'Dòng có tên mình'
  if (table.rows === 'global') return 'Dùng chung mọi cơ sở'
  const all = seesAllFacilities(contextOf(subject))
  const base = all ? 'Tất cả cơ sở' : `${subject.facilityIds.length} cơ sở được giao`
  return table.rows === 'shared' ? `${base}, ${all ? 'gồm' : 'không gồm'} dòng chung` : base
}

export type EditRowScope = 'none' | 'own' | 'facilities' | 'all'
export type ViewRowScope = 'editable_only' | 'own' | 'facilities' | 'all'

export const EDIT_SCOPE_LABELS: Record<EditRowScope, string> = {
  none: 'Không dòng nào',
  own: 'Dòng liên quan đến tôi',
  facilities: 'Cơ sở được giao',
  all: 'Tất cả dòng',
}
export const VIEW_SCOPE_LABELS: Record<ViewRowScope, string> = {
  editable_only: 'Chỉ dòng được phép sửa',
  own: 'Dòng liên quan đến tôi',
  facilities: 'Cơ sở được giao',
  all: 'Tất cả dòng',
}

export type TableRule = {
  tableAccess: TableLevel
  canAdd: boolean
  canDelete: boolean
  editRowScope: EditRowScope
  viewRowScope: ViewRowScope
  includeInternal: boolean
  fields: Record<string, FieldLevel>
}

/** Ép quy tắc về đúng trần của mức bảng: cột không vượt quyền bảng, chỉ "Được sửa" mới chọn thêm / xoá. */
export function normalizeRule(table: TableSpec, rule: TableRule): TableRule {
  const { tableAccess: access } = rule
  const manage = access === 'manage'
  const edit = access === 'edit'
  const fields = Object.fromEntries(
    table.fields.map((f): [string, FieldLevel] => {
      if (manage) return [f.key, 'edit']
      if (access === 'none') return [f.key, 'hidden']
      const level = rule.fields[f.key] ?? (edit ? 'edit' : 'view')
      return [f.key, !edit && level === 'edit' ? 'view' : level]
    }),
  )
  return {
    tableAccess: access,
    canAdd: manage || (edit && rule.canAdd),
    canDelete: manage || (edit && rule.canDelete),
    editRowScope: manage ? 'all' : edit ? rule.editRowScope : 'none',
    viewRowScope: manage ? 'all' : rule.viewRowScope,
    includeInternal: manage || (access !== 'none' && rule.includeInternal),
    fields,
  }
}

const seesOthersRequests: Permission[] = ['payment_requests', 'payment_requests:view', 'payment_requests.pay']

/** Quy tắc khởi đầu của một vai trò khi chưa lưu: suy từ quyền đang có. */
export function deriveRule(table: TableSpec, subject: Subject): TableRule {
  const access = evaluateTable(table, subject)
  const internal: Permission[] = ['payment_requests.internal']
  return normalizeRule(table, {
    tableAccess: access.level,
    canAdd: access.canAdd,
    canDelete: !!access.canDelete,
    editRowScope:
      table.rows === 'own' || table.rows === 'people' ? 'own' : table.rows === 'global' ? 'all' : 'facilities',
    viewRowScope:
      table.key === 'payment_requests'
        ? seesOthersRequests.some((p) => subject.permissions.includes(p))
          ? 'facilities'
          : 'own'
        : 'editable_only',
    includeInternal: internal.some((p) => subject.permissions.includes(p)),
    fields: access.fields,
  })
}

/** Hai quy tắc cho cùng kết quả trên một bảng: dùng để biết có gì chưa lưu. */
export const sameRule = (table: TableSpec, a: TableRule, b: TableRule): boolean =>
  JSON.stringify(normalizeRule(table, a)) === JSON.stringify(normalizeRule(table, b))

const TABLE_RANK: TableLevel[] = ['none', 'view', 'edit', 'manage']
const FIELD_RANK: FieldLevel[] = ['hidden', 'view', 'edit']
const EDIT_RANK: EditRowScope[] = ['none', 'own', 'facilities', 'all']
const VIEW_RANK: ViewRowScope[] = ['editable_only', 'own', 'facilities', 'all']

const widest = <T>(rank: T[], values: T[]): T => rank[Math.max(0, ...values.map((v) => rank.indexOf(v)))]!

/**
 * Quy tắc đang có hiệu lực của một bảng khi một người mang nhiều vai trò: hợp quy tắc đã lưu của các vai trò, để mở
 * form chỉnh riêng rồi bấm Lưu ngay không nới cũng không bóp quyền đang có.
 */
export function mergeRules(table: TableSpec, rules: TableRule[]): TableRule {
  const enforced = ENFORCED_RULES[table.key]
  /** Cột có mã quyền riêng; thiếu trong quy tắc thì coi như Ẩn. Cột còn lại chỉ chặn sửa, thiếu thì theo mức bảng. */
  const coded = new Set(enforced?.fields.filter((f) => !enforced.editOnly?.includes(f)))
  /** Mỗi vai trò quy về đúng phần nó thật sự cho, trước khi gộp. */
  const real = rules.map((r) => {
    const viewOnly = r.tableAccess === 'edit' && !!enforced?.editRowScope && r.editRowScope === 'none'
    const level = (key: string): FieldLevel => {
      if (r.tableAccess === 'manage') return 'edit'
      if (r.tableAccess === 'none') return 'hidden'
      if (table.key === 'payment_requests' && key === 'internal' && !r.includeInternal) return 'hidden'
      const stored = r.fields[key] ?? (coded.has(key) ? 'hidden' : r.tableAccess === 'edit' ? 'edit' : 'view')
      return stored === 'edit' && ((viewOnly && coded.has(key)) || r.tableAccess === 'view') ? 'view' : stored
    }
    return {
      ...r,
      canDelete: r.canDelete && !viewOnly,
      fields: Object.fromEntries(table.fields.map((f) => [f.key, level(f.key)])),
    }
  })
  return normalizeRule(table, {
    tableAccess: widest(
      TABLE_RANK,
      real.map((r) => r.tableAccess),
    ),
    canAdd: real.some((r) => r.canAdd),
    canDelete: real.some((r) => r.canDelete),
    editRowScope: widest(
      EDIT_RANK,
      real.map((r) => r.editRowScope),
    ),
    viewRowScope: widest(
      VIEW_RANK,
      real.map((r) => r.viewRowScope),
    ),
    includeInternal: real.some((r) => r.includeInternal),
    fields: Object.fromEntries(
      table.fields.map((f) => [
        f.key,
        widest(
          FIELD_RANK,
          real.map((r) => r.fields[f.key]!),
        ),
      ]),
    ),
  })
}
