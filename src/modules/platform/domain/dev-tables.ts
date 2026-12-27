// Bảng Dev dữ liệu DB: mục menu nào đọc những bảng vật lý nào. Cột và khoá ngoại lấy thẳng từ Drizzle schema.
export const DEV_MENU_TABLES: Record<string, string[]> = {
  tasks: ['tasks', 'task_members', 'task_comments'],
  rooms: ['rooms'],
  facilities: ['facilities'],
  customers: ['tenants'],
  contracts: ['leases'],
  meters: ['meters', 'meter_readings'],
  invoices: ['invoices', 'invoice_lines', 'payments'],
  housekeeping: ['short_term_stays', 'housekeeping_tasks'],
  incidents: ['incidents', 'incident_comments'],
  maintenance: ['maintenance_jobs', 'maintenance_logs'],
  assets: ['assets', 'stock_items', 'asset_models'],
  purchasing: ['purchases', 'purchase_events'],
  contacts: ['contacts', 'contact_links'],
  payment_requests: ['payment_requests', 'payment_request_events'],
  cashbook: ['payments', 'expenses', 'deposit_entries'],
  finance_cash: ['finance_cash_entries'],
  operating_cash: ['short_term_cash_transactions', 'short_term_cash_categories'],
  hr_staff: ['hr_employees'],
  hr_timesheet: ['hr_shifts', 'hr_attendance'],
  hr_payroll: ['hr_payroll_versions', 'hr_payroll_disbursements'],
  users: [
    'user_profiles',
    'roles',
    'user_roles',
    'user_permissions',
    'role_table_permissions',
    'role_field_permissions',
  ],
  settings: ['app_settings', 'fee_types'],
  templates: ['doc_templates', 'invoice_templates'],
  audit: ['audit_logs'],
}

/** Cột bí mật: không đưa xuống trình duyệt, không tìm, không lọc. */
export const isSecretColumn = (name: string) => /token|secret|password|hash|api_?key/i.test(name)

export const DEV_PAGE_SIZE = 50

/** Nhật ký chỉ đọc: sửa được thì mất dấu vết. */
export const isReadOnlyTable = (name: string) => name === 'audit_logs'
/** Bảng tiền và sổ: mặc định khoá, muốn sửa phải bật ghi đè và nêu lý do. */
export const isSensitiveTable = (name: string) =>
  /payment|cash|payroll|salary|advance|deposit|wallet|invoice|expense|credit/i.test(name)
/** Cột do hệ thống đặt. */
export const isSystemColumn = (name: string) => ['id', 'created_at', 'updated_at'].includes(name)

/** Tên tiếng Việt dễ đọc cho các bảng DB chính (bảng chưa liệt kê sẽ giữ nguyên tên gốc). */
export const DEV_TABLE_LABELS: Record<string, string> = {
  tasks: 'Công việc',
  task_members: 'Thành viên công việc',
  task_comments: 'Bình luận công việc',
  rooms: 'Phòng',
  facilities: 'Cơ sở',
  tenants: 'Khách hàng',
  leases: 'Hợp đồng thuê',
  meters: 'Đồng hồ điện nước',
  meter_readings: 'Chỉ số đồng hồ',
  invoices: 'Hoá đơn',
  invoice_lines: 'Dòng hoá đơn',
  payments: 'Thu tiền hoá đơn',
  short_term_stays: 'Lưu trú ngắn hạn',
  housekeeping_tasks: 'Lịch dọn phòng',
  incidents: 'Sự cố',
  incident_comments: 'Bình luận sự cố',
  maintenance_jobs: 'Lịch bảo trì định kỳ',
  maintenance_logs: 'Nhật ký bảo trì',
  assets: 'Tài sản',
  stock_items: 'Vật tư kho',
  asset_models: 'Mẫu tài sản',
  purchases: 'Lô mua hàng',
  purchase_events: 'Lịch sử mua hàng',
  contacts: 'Liên hệ (Thợ / NCC)',
  contact_links: 'Liên kết liên hệ',
  payment_requests: 'Đề nghị chi',
  payment_request_events: 'Lịch sử đề nghị chi',
  expenses: 'Khoản chi',
  short_term_cash_categories: 'Danh mục quỹ tiền mặt',
  short_term_cash_transactions: 'Dòng quỹ tiền mặt',
  hr_employees: 'Nhân viên',
  hr_shifts: 'Ca làm việc',
  hr_attendance: 'Chấm công',
  hr_payroll_versions: 'Bảng lương',
  hr_payroll_disbursements: 'Chi trả lương',
  user_profiles: 'Tài khoản người dùng',
  roles: 'Vai trò',
  user_roles: 'Gán vai trò nhân viên',
  user_permissions: 'Quyền lẻ (cũ)',
  role_table_permissions: 'Phân quyền bảng (Lark Base)',
  role_field_permissions: 'Phân quyền cột (Lark Base)',
  app_settings: 'Cài đặt hệ thống',
  fee_types: 'Loại phí',
  doc_templates: 'Mẫu hợp đồng / giấy tờ',
  invoice_templates: 'Mẫu hoá đơn',
  audit_logs: 'Nhật ký thao tác',
}

export const devTableLabel = (name: string) => DEV_TABLE_LABELS[name] ?? name

/** Tên tiếng Việt dễ đọc cho các cột phổ biến & cột bảng phân quyền. */
export const DEV_COLUMN_LABELS: Record<string, string> = {
  id: 'Mã định danh',
  role_id: 'Vai trò',
  table_key: 'Bảng (Menu)',
  table_access: 'Quyền bảng',
  can_add: 'Thêm dòng',
  can_delete: 'Xoá dòng',
  edit_row_scope: 'Phạm vi sửa dòng',
  view_row_scope: 'Phạm vi xem dòng',
  include_internal: 'Gồm phiếu nội bộ',
  field_key: 'Cột chức năng',
  field_access: 'Quyền cột',
  user_id: 'Người dùng',
  actor_id: 'Người thực hiện',
  created_by: 'Người tạo',
  assigned_to: 'Người phụ trách',
  facility_id: 'Cơ sở',
  room_id: 'Phòng',
  tenant_id: 'Khách hàng',
  lease_id: 'Hợp đồng',
  invoice_id: 'Hoá đơn',
  employee_id: 'Nhân viên',
  contact_id: 'Liên hệ',
  asset_id: 'Tài sản',
  category_id: 'Danh mục',
  code: 'Mã',
  name: 'Tên',
  full_name: 'Họ và tên',
  title: 'Tiêu đề',
  description: 'Mô tả',
  note: 'Ghi chú',
  notes: 'Ghi chú',
  reason: 'Lý do',
  phone: 'Số điện thoại',
  email: 'Email',
  status: 'Trạng thái',
  type: 'Loại',
  action: 'Thao tác',
  amount: 'Số tiền',
  total_amount: 'Tổng tiền',
  paid_amount: 'Đã thanh toán',
  balance: 'Số dư',
  price: 'Đơn giá',
  quantity: 'Số lượng',
  unit: 'Đơn vị',
  is_active: 'Đang hoạt động',
  is_admin: 'Quản trị viên',
  is_system: 'Hệ thống',
  is_internal: 'Nội bộ',
  start_date: 'Ngày bắt đầu',
  end_date: 'Ngày kết thúc',
  due_date: 'Hạn thanh toán',
  paid_at: 'Ngày thanh toán',
  created_at: 'Ngày tạo',
  updated_at: 'Cập nhật lúc',
  deleted_at: 'Ngày xoá',
}

export const devColumnLabel = (name: string) => DEV_COLUMN_LABELS[name] ?? name

/** Nhãn kiểu cột ngắn gọn kiểu Lark Base. */
export function devColumnTypeTag(type: string, hasRef: boolean): { icon: string; title: string } {
  if (hasRef) return { icon: '🔗', title: 'Liên kết bảng' }
  if (type === 'boolean') return { icon: '✓', title: 'Đúng / Sai' }
  if (/int|numeric|decimal|real|double/i.test(type)) return { icon: '#', title: 'Số' }
  if (/timestamp|date|time/i.test(type)) return { icon: '📅', title: 'Ngày giờ' }
  if (/json|\[\]/.test(type)) return { icon: '{}', title: 'JSON / Mảng' }
  return { icon: 'Aa', title: type }
}

export type BadgeStyle = { label: string; tone: 'muted' | 'amber' | 'emerald' | 'blue' | 'rose' }

const ACCESS_BADGES: Record<string, BadgeStyle> = {
  none: { label: 'Không truy cập', tone: 'muted' },
  hidden: { label: 'Ẩn cột', tone: 'muted' },
  view: { label: 'Chỉ xem', tone: 'amber' },
  edit: { label: 'Được sửa', tone: 'emerald' },
  manage: { label: 'Quản trị', tone: 'blue' },
}

const SCOPE_BADGES: Record<string, BadgeStyle> = {
  none: { label: 'Không sửa dòng nào', tone: 'muted' },
  own: { label: 'Chỉ của tôi', tone: 'amber' },
  facilities: { label: 'Cơ sở được giao', tone: 'blue' },
  editable_only: { label: 'Chỉ dòng được sửa', tone: 'amber' },
  all: { label: 'Tất cả dòng', tone: 'emerald' },
}

const STATUS_BADGES: Record<string, BadgeStyle> = {
  draft: { label: 'Nháp', tone: 'muted' },
  pending: { label: 'Chờ duyệt', tone: 'amber' },
  open: { label: 'Đang mở', tone: 'blue' },
  in_progress: { label: 'Đang xử lý', tone: 'blue' },
  approved: { label: 'Đã duyệt', tone: 'emerald' },
  paid: { label: 'Đã thanh toán', tone: 'emerald' },
  done: { label: 'Hoàn thành', tone: 'emerald' },
  active: { label: 'Đang hoạt động', tone: 'emerald' },
  rejected: { label: 'Từ chối', tone: 'rose' },
  cancelled: { label: 'Đã huỷ', tone: 'rose' },
  closed: { label: 'Đã đóng', tone: 'muted' },
}

/** Chuyển giá trị enum / phân quyền / trạng thái sang pill màu dễ nhìn kiểu Lark Base. */
export function devValueBadge(colName: string, value: string): BadgeStyle | null {
  if (!value) return null
  if (colName === 'table_access' || colName === 'field_access') return ACCESS_BADGES[value] ?? null
  if (colName === 'edit_row_scope' || colName === 'view_row_scope') return SCOPE_BADGES[value] ?? null
  if (colName === 'status') return STATUS_BADGES[value] ?? null
  return null
}

export const isNumericColumn = (type: string) => /int|numeric|decimal|real|double/i.test(type)
