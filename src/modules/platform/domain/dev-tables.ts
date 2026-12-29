import { TABLE_DEFS } from '@/core/table-registry'
// Bảng Dev dữ liệu DB: mục menu nào đọc những bảng vật lý nào. Cột và khoá ngoại lấy thẳng từ Drizzle schema.
export const DEV_MENU_TABLES: Record<string, string[]> = Object.fromEntries(
  TABLE_DEFS.filter((d) => d.devTables.length).map((d) => [d.key, d.devTables]),
)

/** Cột bí mật: không đưa xuống trình duyệt, không tìm, không lọc. */
export const isSecretColumn = (name: string) => /token|secret|password|hash|api_?key/i.test(name)

export const DEV_PAGE_SIZE = 50

/** Nhật ký chỉ đọc: sửa được thì mất dấu vết. */
export const isReadOnlyTable = (name: string) => name === 'audit_logs'
/** Bảng tiền và sổ: mặc định khoá, muốn sửa phải bật ghi đè và nêu lý do. */
export const isSensitiveTable = (name: string) =>
  /payment|cash|payroll|salary|advance|adjustment|deposit|wallet|invoice|expense|credit/i.test(name)
/** Cột do hệ thống đặt. */
export const isSystemColumn = (name: string) => ['id', 'created_at', 'updated_at'].includes(name)

/** Tên tiếng Việt dễ đọc cho các bảng DB chính (bảng chưa liệt kê sẽ giữ nguyên tên gốc). */
export const DEV_TABLE_LABELS: Record<string, string> = {
  deposit_entries: 'Dòng tiền cọc',
  finance_cash_entries: 'Bút toán quỹ kế toán',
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
  workflow_rules: 'Bước duyệt của quy trình',
  notifications: 'Thông báo trên web',
  notification_reads: 'Đánh dấu đã đọc thông báo',
  record_approvals: 'Dấu duyệt từng đơn',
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
  role_table_permissions: 'Phân quyền bảng (Lark Base)',
  role_field_permissions: 'Phân quyền cột (Lark Base)',
  user_table_permissions: 'Phân quyền bảng riêng từng người',
  user_field_permissions: 'Phân quyền cột riêng từng người',
  app_settings: 'Cài đặt hệ thống',
  fee_types: 'Loại phí',
  doc_templates: 'Mẫu hợp đồng / giấy tờ',
  invoice_templates: 'Mẫu hoá đơn',
  audit_logs: 'Nhật ký thao tác',
  task_places: 'Vị trí công việc',
  room_amenities: 'Tiện nghi của phòng',
  amenities: 'Danh mục tiện nghi',
  fee_defaults: 'Phí mặc định',
  tenant_wallet_entries: 'Ví khách hàng',
  lease_occupants: 'Người ở trong hợp đồng',
  lease_fee_snapshots: 'Phí của hợp đồng',
  deposit_contracts: 'Hợp đồng đặt cọc',
  addenda: 'Phụ lục hợp đồng',
  contract_versions: 'Phiên bản hợp đồng',
  handovers: 'Biên bản bàn giao',
  handover_items: 'Hạng mục bàn giao',
  meter_types: 'Loại công tơ',
  lease_fee_meters: 'Công tơ tính phí của hợp đồng',
  invoice_fee_quantities: 'Số lượng phí theo kỳ',
  one_off_charges: 'Khoản thu phát sinh',
  pending_adjustments: 'Điều chỉnh chờ vào hoá đơn',
  short_term_guests: 'Khách ngắn hạn',
  housekeeping_schedules: 'Lịch dọn định kỳ',
  short_term_guest_credits: 'Tiền dư của khách ngắn hạn',
  short_term_guest_credit_usages: 'Sử dụng tiền dư',
  incident_places: 'Vị trí sự cố',
  incident_members: 'Người tham gia sự cố',
  incident_links: 'Liên kết sự cố',
  incident_thread_reads: 'Trạng thái đã đọc trao đổi',
  asset_categories: 'Nhóm tài sản',
  asset_moves: 'Lịch sử chuyển tài sản',
  stock_levels: 'Tồn kho',
  stock_moves: 'Nhập xuất kho',
  payment_request_sources: 'Nguồn của đề nghị chi',
  hr_employment_terms: 'Điều khoản làm việc',
  hr_shift_templates: 'Mẫu ca',
  hr_attendance_requests: 'Yêu cầu sửa chấm công',
  hr_holidays: 'Ngày lễ',
  hr_payroll_disbursement_events: 'Lịch sử chi lương',
  hr_payroll_coordinator: 'Người điều phối lương',
  hr_adjustments: 'Phụ cấp, thưởng, phạt',
  hr_violation_rules: 'Quy định vi phạm',
  hr_salary_advances: 'Ứng lương',
  hr_advance_recoveries: 'Thu hồi ứng lương',
  user_facilities: 'Cơ sở được giao',
  permission_migration_snapshots: 'Bản chụp quyền khi chuyển đổi',
  fee_units: 'Đơn vị tính phí',
  fee_type_prices: 'Đơn giá phí',
  telegram_groups: 'Nhóm Telegram',
  telegram_notification_rules: 'Quy tắc thông báo Telegram',
  telegram_deliveries: 'Tin Telegram đã gửi',
  files: 'Tệp đính kèm',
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
  label: 'Nhãn',
  taken_at: 'Chụp lúc',
  data: 'Dữ liệu',
  amenity_id: 'Tiện nghi',
  source_table: 'Bảng nguồn',
  source_id: 'Dòng nguồn',
  method: 'Hình thức',
  batch_id: 'Mã lượt nhập',
  from_tenant_id: 'Hồ sơ bị gộp',
  to_tenant_id: 'Hồ sơ giữ lại',
  moved: 'Dữ liệu đã chuyển',
  merged_by: 'Người gộp',
  merged_at: 'Gộp lúc',
  reverted_at: 'Hoàn tác lúc',
  kind: 'Loại',
  stay_id: 'Lượt lưu trú',
  tenant_a_id: 'Hồ sơ A',
  tenant_b_id: 'Hồ sơ B',
  evidence: 'Căn cứ',
  decision: 'Kết luận',
  decided_by: 'Người quyết định',
  decided_at: 'Quyết định lúc',
  fee_type_id: 'Loại phí',
  is_demo: 'Dữ liệu mẫu',
  storage_key: 'Đường dẫn tệp',
  thumb_key: 'Đường dẫn ảnh thu nhỏ',
  content_type: 'Định dạng tệp',
  size: 'Dung lượng (byte)',
  owner_type: 'Thuộc loại',
  owner_id: 'Thuộc dòng',
  uploaded_by: 'Người tải lên',
  meta: 'Thông tin thêm',
  confirmed_at: 'Xác nhận lúc',
  delete_after: 'Xoá sau',
  deletion_requested_at: 'Yêu cầu xoá lúc',
  contract_id: 'Hợp đồng',
  operation: 'Thao tác',
  sequence: 'Số thứ tự',
  snapshot: 'Bản chụp',
  deposit_amount: 'Tiền cọc',
  agreed_deposit: 'Cọc thoả thuận',
  agreed_rent: 'Giá thuê thoả thuận',
  agreed_fees: 'Phí thoả thuận',
  expected_move_in: 'Ngày dự kiến vào ở',
  cancel_outcome: 'Xử lý cọc khi huỷ',
  sign_status: 'Trạng thái ký',
  signed_file_id: 'Bản đã ký',
  quantity_source: 'Cách tính số lượng',
  billing: 'Cách thu',
  unit_price: 'Đơn giá',
  group: 'Nhóm',
  code_prefix: 'Tiền tố mã',
  sort_order: 'Thứ tự',
  from_kind: 'Từ loại nơi',
  from_id: 'Từ nơi',
  to_kind: 'Đến loại nơi',
  to_id: 'Đến nơi',
  moved_at: 'Chuyển lúc',
  moved_by: 'Người chuyển',
  lease_fee_id: 'Phí của hợp đồng',
  meter_id: 'Công tơ',
  handover_id: 'Biên bản bàn giao',
  condition: 'Tình trạng',
  damaged: 'Số hỏng',
  missing: 'Số thiếu',
  penalty: 'Tiền phạt',
  date: 'Ngày',
  item_id: 'Vật tư',
  location_kind: 'Loại vị trí',
  location_id: 'Vị trí',
  source: 'Nguồn',
  source_key: 'Khoá nguồn',
  effective_date: 'Ngày hiệu lực',
  new_end_date: 'Ngày kết thúc mới',
  old_room_id: 'Phòng cũ',
  new_room_id: 'Phòng mới',
  new_monthly_rent: 'Giá thuê mới',
  new_deposit_amount: 'Tiền cọc mới',
  old_tenant_id: 'Khách cũ',
  new_tenant_id: 'Khách mới',
  new_fees: 'Phí mới',
  reference: 'Tham chiếu',
  new_occupant_ids: 'Người ở mới',
  old_occupant_ids: 'Người ở cũ',
  deposit_forfeit: 'Cọc bị mất',
  adjustment_target: 'Kỳ điều chỉnh',
  incident_id: 'Sự cố',
  related_incident_id: 'Sự cố liên quan',
  role: 'Vai trò',
  location_area: 'Khu chung',
  done_at: 'Xong lúc',
  done_by: 'Người tick xong',
  read_at: 'Đọc lúc',
  notification_id: 'Thông báo',
  body: 'Nội dung tin',
  href: 'Đường dẫn mở',
  internal: 'Nội bộ',
  notifications_read_all_at: 'Đọc tất cả thông báo đến',
  recipient_user_ids: 'Người nhận đích danh',
  task_id: 'Công việc',
  payment_id: 'Phiếu thu',
  weekdays: 'Thứ trong tuần',
  generated_until: 'Đã sinh lịch đến',
  credit_id: 'Khoản tiền dư',
  used_on: 'Ngày sử dụng',
  cash_transaction_id: 'Dòng quỹ',
  recorded_by: 'Người ghi',
  guest_name: 'Tên khách',
  guest_contact: 'Liên lạc của khách',
  source_transaction_id: 'Dòng quỹ gốc',
  original_amount: 'Số tiền ban đầu',
  occurred_on: 'Ngày phát sinh',
  is_primary: 'Khách chính',
  link_state: 'Trạng thái nối hồ sơ',
  duplicate_of_guest_id: 'Trùng với khách',
  nationality: 'Quốc tịch',
  id_type: 'Loại giấy tờ',
  id_number: 'Số giấy tờ',
  is_visa_free: 'Miễn thị thực',
  visa_expiry: 'Hạn thị thực',
  day: 'Ngày',
  rule_id: 'Quy định áp dụng',
  rule_amount_snapshot: 'Mức phạt lúc ghi',
  attendance_id: 'Bản ghi công',
  version_id: 'Bảng lương',
  advance_id: 'Khoản ứng',
  chat_id: 'Mã cuộc chat',
  message_id: 'Mã tin nhắn',
  request_id: 'Phiếu yêu cầu',
  wrong_day: 'Ngày ghi sai',
  old_start: 'Giờ vào cũ',
  old_end: 'Giờ ra cũ',
  shift_id: 'Ca làm',
  template_id: 'Mẫu ca',
  shift_label: 'Tên ca',
  actual_start: 'Giờ vào',
  actual_end: 'Giờ ra',
  reject_reason: 'Lý do từ chối',
  telegram_messages: 'Tin Telegram',
  hourly_rate: 'Lương giờ',
  shift_hourly_rates: 'Lương giờ theo ca',
  monthly_salary: 'Lương tháng',
  overtime_rate: 'Đơn giá tăng ca',
  fixed_allowance: 'Phụ cấp cố định',
  fixed_allowances: 'Các khoản phụ cấp',
  social_insurance: 'Đóng BHXH',
  insurance_salary: 'Lương đóng BHXH',
  social_insurance_rate: 'Tỷ lệ BHXH',
  allowance_note: 'Ghi chú phụ cấp',
  weekly_schedule: 'Lịch theo tuần',
  monthly_days_off: 'Ngày nghỉ mỗi tháng',
  multiplier: 'Hệ số',
  disbursement_id: 'Đợt chi lương',
  retained_amount: 'Số tiền giữ lại',
  paid_on: 'Ngày chi',
  start_month: 'Tháng bắt đầu trừ',
  disbursed_at: 'Giải ngân lúc',
  start_time: 'Giờ bắt đầu',
  end_time: 'Giờ kết thúc',
  active: 'Đang dùng',
  penalty_type: 'Cách phạt',
  operation_id: 'Mã lượt thao tác',
  event_type: 'Loại sự kiện',
  attempted: 'Số tin đã thử',
  sent: 'Số tin gửi được',
  error: 'Lỗi',
  bot_username: 'Tên bot',
  message_thread_id: 'Mã chủ đề',
  chat_type: 'Loại cuộc chat',
  allow_forward: 'Cho chuyển tiếp',
  group_id: 'Nhóm Telegram',
  user_ids: 'Người nhận',
  facility_ids: 'Cơ sở áp dụng',
  enabled: 'Đang bật',
  schedule_time: 'Giờ gửi',
  schedule_date: 'Ngày gửi',
  schedule_days: 'Thứ gửi',
  message_template: 'Mẫu tin nhắn',
  last_sent_date: 'Ngày gửi gần nhất',
  last_sent_at: 'Gửi gần nhất lúc',
  last_error: 'Lỗi gần nhất',
  revision: 'Phiên bản',
}

export const devColumnLabel = (name: string) => DEV_COLUMN_LABELS[name] ?? name

const USER = 'user_profiles'
/** Cột trỏ sang bảng khác nhưng database không khai khoá ngoại: ghi rõ nối tới đâu. */
const LOOSE_LINKS: Record<string, string> = {
  uploaded_by: USER,
  actor_id: USER,
  author_id: USER,
  assigner_id: USER,
  user_id: USER,
  user_ids: USER,
  recipient_user_ids: USER,
  done_by: USER,
  moved_by: USER,
  created_by: USER,
  decided_by: USER,
  facility_id: 'facilities',
  facility_ids: 'facilities',
  mention_ids: USER,
  new_occupant_ids: 'tenants',
  old_occupant_ids: 'tenants',
  photo_ids: 'files',
  signed_file_id: 'files',
  'files.owner_id': 'bảng ứng với cột Thuộc loại',
  'contract_versions.contract_id': 'leases hoặc deposit_contracts (theo cột Loại)',
  'asset_moves.from_id': 'rooms hoặc facilities (theo cột Từ loại nơi)',
  'asset_moves.to_id': 'rooms hoặc facilities (theo cột Đến loại nơi)',
  'stock_moves.from_id': 'rooms hoặc facilities (theo cột Từ loại nơi)',
  'stock_moves.to_id': 'rooms hoặc facilities (theo cột Đến loại nơi)',
  'stock_levels.location_id': 'rooms hoặc facilities (theo cột Loại vị trí)',
  'short_term_guests.duplicate_of_guest_id': 'short_term_guests',
  'hr_attendance_requests.attendance_id': 'hr_attendance',
  'hr_attendance_requests.shift_id': 'hr_shifts',
  'hr_attendance_requests.template_id': 'hr_shift_templates',
  'telegram_deliveries.rule_id': 'telegram_notification_rules',
  'telegram_deliveries.operation_id': 'audit_logs (cột operation_id)',
}

/** Bảng đích của cột nối không khai khoá ngoại, khi chỉ có một bảng đích. */
export function devLooseTarget(table: string, column: string): string | null {
  const target = LOOSE_LINKS[`${table}.${column}`] ?? LOOSE_LINKS[column]
  return target && /^[a-z_]+$/.test(target) ? target : null
}

/** Dòng ghi chú dưới tên cột: nối sang bảng nào, qua khoá ngoại hay chỉ giữ mã. */
export function devLinkNote(table: string, column: { name: string; ref: { table: string; column: string } | null }) {
  const { name, ref } = column
  if (ref) return `→ ${devTableLabel(ref.table)} (${ref.table}.${ref.column})`
  const loose = LOOSE_LINKS[`${table}.${name}`] ?? LOOSE_LINKS[name]
  if (!loose) return null
  const label = DEV_TABLE_LABELS[loose]
  return `⇢ ${label ? `${label} (${loose})` : loose}, không khai khoá ngoại`
}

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

/** Bảy cụm bảng vật lý, để duyệt theo mảng dữ liệu thay vì theo menu. */
export const DEV_DB_CLUSTERS: { label: string; tables: string[] }[] = [
  {
    label: 'Cơ sở, phòng & tài sản',
    tables:
      'facilities rooms amenities room_amenities asset_models assets asset_moves asset_categories stock_items stock_levels stock_moves purchases purchase_events'.split(
        ' ',
      ),
  },
  {
    label: 'Khách & hợp đồng',
    tables:
      'tenants leases lease_occupants lease_fee_snapshots lease_fee_meters deposit_contracts contract_versions addenda handovers handover_items meters meter_readings meter_types'.split(
        ' ',
      ),
  },
  {
    label: 'Tiền & sổ',
    tables:
      'invoices invoice_lines payments invoice_fee_quantities fee_units fee_types fee_type_prices fee_defaults one_off_charges pending_adjustments deposit_entries tenant_wallet_entries expenses finance_cash_entries payment_requests payment_request_events payment_request_sources'.split(
        ' ',
      ),
  },
  {
    label: 'Vận hành',
    tables:
      'tasks task_comments task_members task_places incidents incident_places incident_links incident_comments incident_thread_reads incident_members maintenance_jobs maintenance_logs contacts contact_links'.split(
        ' ',
      ),
  },
  {
    label: 'Khách ngắn hạn',
    tables:
      'short_term_stays short_term_guests housekeeping_schedules housekeeping_tasks short_term_cash_categories short_term_cash_transactions short_term_guest_credits short_term_guest_credit_usages'.split(
        ' ',
      ),
  },
  {
    label: 'Nhân sự',
    tables:
      'hr_employees hr_shift_templates hr_shifts hr_employment_terms hr_holidays hr_attendance hr_attendance_requests hr_payroll_coordinator hr_payroll_versions hr_violation_rules hr_adjustments hr_salary_advances hr_advance_recoveries hr_payroll_disbursements hr_payroll_disbursement_events'.split(
        ' ',
      ),
  },
  {
    label: 'Hệ thống & phân quyền',
    tables:
      'roles user_profiles user_facilities user_roles role_table_permissions role_field_permissions user_table_permissions user_field_permissions permission_migration_snapshots audit_logs app_settings workflow_rules record_approvals files doc_templates invoice_templates telegram_groups telegram_notification_rules telegram_deliveries notifications notification_reads'.split(
        ' ',
      ),
  },
]
