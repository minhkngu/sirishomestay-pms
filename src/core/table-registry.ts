import type { Permission } from '@/domain/access'

/**
 * Sườn tinh gọn, trụ cột 1: mỗi mục menu khai báo một lần ở đây.
 * Cột, nút có chốt kiểm quyền khai ở `src/domain/table-rules.ts`; `rowModel`, `supportsDelete` còn lặp ở bảng quyền (test giữ khớp).
 */
export type NavSection = 'today' | 'rooms' | 'guests' | 'operations' | 'finance' | 'hr' | 'self' | 'admin'

export type RowModel = 'facility' | 'shared' | 'people' | 'own' | 'global'

/** `enter_table`: duyệt xong mới ghi vào bảng; `unlock_action`: duyệt xong mới mở nút bước sau. */
export type WorkflowEffect = 'enter_table' | 'unlock_action'

export type WorkflowPoint = {
  actionKey: string
  label: string
  effect: WorkflowEffect
  /** Có số tiền để lọc theo ngưỡng. */
  hasAmount?: boolean
  /** Quyền của người làm bước sau, để báo Telegram khi duyệt xong; bỏ trống là quyền sửa của mục. */
  nextActor?: Permission
}

export type TableDef = {
  /** Trùng mã mục menu. */
  key: string
  label: string
  section: NavSection
  href: string
  /** Bảng DB vật lý, dùng cho trang dữ liệu dev. */
  devTables: string[]
  /** Bỏ trống: mục không có trong bảng quyền. */
  rowModel?: RowModel
  supportsDelete?: boolean
  supportsInternal?: boolean
  workflowPoints: WorkflowPoint[]
}

/** Thứ tự là thứ tự menu. */
export const TABLE_DEFS: TableDef[] = [
  {
    key: 'reminders',
    label: 'Nhắc việc',
    section: 'today',
    href: '/',
    devTables: [],
    rowModel: 'facility',
    workflowPoints: [],
  },
  {
    key: 'tasks',
    label: 'Công việc',
    section: 'today',
    href: '/tasks',
    devTables: ['tasks', 'task_members', 'task_places', 'task_comments'],
    rowModel: 'people',
    workflowPoints: [],
  },
  {
    key: 'approvals',
    label: 'Duyệt',
    section: 'today',
    href: '/approvals',
    devTables: [],
    workflowPoints: [],
  },
  {
    key: 'rooms',
    label: 'Phòng',
    section: 'rooms',
    href: '/rooms',
    devTables: ['rooms', 'room_amenities', 'amenities'],
    rowModel: 'facility',
    supportsDelete: true,
    workflowPoints: [],
  },
  {
    key: 'facilities',
    label: 'Cơ sở',
    section: 'rooms',
    href: '/facilities',
    devTables: ['facilities', 'fee_defaults'],
    rowModel: 'facility',
    workflowPoints: [],
  },
  {
    key: 'customers',
    label: 'Khách hàng',
    section: 'guests',
    href: '/tenants',
    devTables: ['tenants', 'tenant_wallet_entries'],
    rowModel: 'facility',
    supportsDelete: true,
    workflowPoints: [],
  },
  {
    key: 'contracts',
    label: 'Hợp đồng',
    section: 'guests',
    href: '/contracts',
    devTables: [
      'leases',
      'lease_occupants',
      'lease_fee_snapshots',
      'deposit_contracts',
      'addenda',
      'contract_versions',
      'handovers',
      'handover_items',
    ],
    rowModel: 'facility',
    supportsDelete: true,
    workflowPoints: [{ actionKey: 'terminate', label: 'Thanh lý / Huỷ cọc', effect: 'unlock_action' }],
  },
  {
    key: 'meters',
    label: 'Chỉ số',
    section: 'guests',
    href: '/meters',
    devTables: ['meters', 'meter_readings', 'meter_types', 'lease_fee_meters'],
    rowModel: 'facility',
    supportsDelete: true,
    workflowPoints: [],
  },
  {
    key: 'invoices',
    label: 'Hoá đơn',
    section: 'guests',
    href: '/invoices',
    devTables: [
      'invoices',
      'invoice_lines',
      'payments',
      'invoice_fee_quantities',
      'one_off_charges',
      'pending_adjustments',
    ],
    rowModel: 'facility',
    supportsDelete: true,
    workflowPoints: [
      { actionKey: 'adjust', label: 'Thêm khoản điều chỉnh / giảm giá', effect: 'enter_table', hasAmount: true },
      { actionKey: 'collect', label: 'Phát hành hoá đơn', effect: 'unlock_action', hasAmount: true },
    ],
  },
  {
    key: 'housekeeping',
    label: 'Dọn phòng',
    section: 'operations',
    href: '/housekeeping',
    devTables: [
      'short_term_stays',
      'short_term_guests',
      'housekeeping_tasks',
      'housekeeping_schedules',
      'short_term_guest_credits',
      'short_term_guest_credit_usages',
    ],
    rowModel: 'facility',
    supportsDelete: true,
    workflowPoints: [],
  },
  {
    key: 'incidents',
    label: 'Sự cố',
    section: 'operations',
    href: '/incidents',
    devTables: [
      'incidents',
      'incident_places',
      'incident_members',
      'incident_comments',
      'incident_links',
      'incident_thread_reads',
    ],
    rowModel: 'people',
    workflowPoints: [],
  },
  {
    key: 'maintenance',
    label: 'Bảo trì định kỳ',
    section: 'operations',
    href: '/maintenance',
    devTables: ['maintenance_jobs', 'maintenance_logs'],
    rowModel: 'facility',
    supportsDelete: true,
    workflowPoints: [],
  },
  {
    key: 'assets',
    label: 'Tài sản',
    section: 'operations',
    href: '/assets',
    devTables: [
      'assets',
      'asset_models',
      'asset_categories',
      'asset_moves',
      'stock_items',
      'stock_levels',
      'stock_moves',
    ],
    rowModel: 'facility',
    supportsDelete: true,
    workflowPoints: [
      { actionKey: 'dispose', label: 'Thanh lý / Báo hỏng mất', effect: 'unlock_action', hasAmount: true },
    ],
  },
  {
    key: 'purchasing',
    label: 'Mua hàng',
    section: 'operations',
    href: '/purchasing',
    devTables: ['purchases', 'purchase_events'],
    rowModel: 'shared',
    supportsDelete: true,
    workflowPoints: [
      { actionKey: 'create', label: 'Tạo lô mua mới', effect: 'enter_table', hasAmount: true },
      { actionKey: 'spend', label: 'Đặt cọc / Chi tiền & Nhập kho', effect: 'unlock_action', hasAmount: true },
    ],
  },
  {
    key: 'contacts',
    label: 'Liên hệ',
    section: 'operations',
    href: '/contacts',
    devTables: ['contacts', 'contact_links'],
    rowModel: 'facility',
    supportsDelete: true,
    workflowPoints: [],
  },
  {
    key: 'payment_requests',
    label: 'Đề nghị chi',
    section: 'finance',
    href: '/payments',
    devTables: ['payment_requests', 'payment_request_sources', 'payment_request_events'],
    rowModel: 'shared',
    supportsInternal: true,
    workflowPoints: [
      {
        actionKey: 'pay',
        label: 'Xác nhận đã chi',
        effect: 'unlock_action',
        hasAmount: true,
        nextActor: 'payment_requests.pay',
      },
    ],
  },
  {
    key: 'cashbook',
    label: 'Giao dịch khách dài hạn',
    section: 'finance',
    href: '/cashbook',
    devTables: ['payments', 'expenses', 'deposit_entries'],
    rowModel: 'shared',
    supportsDelete: true,
    workflowPoints: [],
  },
  {
    key: 'finance_cash',
    label: 'Quỹ kế toán',
    section: 'finance',
    href: '/finance-cash',
    devTables: ['finance_cash_entries'],
    rowModel: 'shared',
    workflowPoints: [],
  },
  {
    key: 'operating_cash',
    label: 'Quỹ tiền mặt',
    section: 'finance',
    href: '/short-term-cash',
    devTables: ['short_term_cash_transactions', 'short_term_cash_categories'],
    rowModel: 'shared',
    supportsDelete: true,
    workflowPoints: [
      { actionKey: 'spend_cash', label: 'Ghi khoản chi tiền mặt', effect: 'enter_table', hasAmount: true },
    ],
  },
  {
    key: 'hr_staff',
    label: 'Nhân viên',
    section: 'hr',
    href: '/hr',
    devTables: ['hr_employees', 'hr_employment_terms'],
    rowModel: 'facility',
    workflowPoints: [],
  },
  {
    key: 'hr_timesheet',
    label: 'Lịch & công',
    section: 'hr',
    href: '/hr/timesheet',
    devTables: ['hr_shifts', 'hr_shift_templates', 'hr_attendance', 'hr_attendance_requests', 'hr_holidays'],
    rowModel: 'facility',
    workflowPoints: [{ actionKey: 'correction', label: 'Áp đơn sửa công vào Bảng công', effect: 'enter_table' }],
  },
  {
    key: 'hr_payroll',
    label: 'Lương',
    section: 'hr',
    href: '/hr/payroll',
    devTables: [
      'hr_payroll_versions',
      'hr_payroll_disbursements',
      'hr_payroll_disbursement_events',
      'hr_payroll_coordinator',
      'hr_adjustments',
      'hr_violation_rules',
      'hr_salary_advances',
      'hr_advance_recoveries',
    ],
    rowModel: 'facility',
    workflowPoints: [
      {
        actionKey: 'create_advance',
        label: 'Tạo khoản Ứng lương',
        effect: 'enter_table',
        hasAmount: true,
        nextActor: 'payment_requests.pay',
      },
    ],
  },
  {
    key: 'my_schedule',
    label: 'Lịch & công của tôi',
    section: 'self',
    href: '/my-schedule',
    devTables: [],
    rowModel: 'own',
    workflowPoints: [],
  },
  {
    key: 'my_payroll',
    label: 'Lương của tôi',
    section: 'self',
    href: '/my-payroll',
    devTables: [],
    rowModel: 'own',
    workflowPoints: [],
  },
  {
    key: 'my_advances',
    label: 'Ứng lương của tôi',
    section: 'self',
    href: '/my-advances',
    devTables: [],
    rowModel: 'own',
    workflowPoints: [],
  },
  {
    key: 'users',
    label: 'Người dùng',
    section: 'admin',
    href: '/users',
    devTables: [
      'user_profiles',
      'roles',
      'user_roles',
      'user_facilities',
      'role_table_permissions',
      'role_field_permissions',
      'user_table_permissions',
      'user_field_permissions',
      'permission_migration_snapshots',
    ],
    rowModel: 'global',
    workflowPoints: [],
  },
  {
    key: 'workflows',
    label: 'Quy trình duyệt',
    section: 'admin',
    href: '/workflows',
    devTables: [],
    workflowPoints: [],
  },
  {
    key: 'settings',
    label: 'Cài đặt',
    section: 'admin',
    href: '/settings',
    devTables: [
      'workflow_rules',
      'record_approvals',
      'app_settings',
      'fee_types',
      'fee_units',
      'fee_type_prices',
      'telegram_groups',
      'telegram_notification_rules',
      'telegram_deliveries',
      'notifications',
      'notification_reads',
      'files',
    ],
    rowModel: 'global',
    workflowPoints: [],
  },
  {
    key: 'templates',
    label: 'Mẫu giấy tờ',
    section: 'admin',
    href: '/templates',
    devTables: ['doc_templates', 'invoice_templates'],
    rowModel: 'global',
    workflowPoints: [],
  },
  {
    key: 'import',
    label: 'Nhập dữ liệu',
    section: 'admin',
    href: '/import',
    devTables: [],
    rowModel: 'facility',
    workflowPoints: [],
  },
  {
    key: 'audit',
    label: 'Nhật ký',
    section: 'admin',
    href: '/audit',
    devTables: ['audit_logs'],
    rowModel: 'facility',
    workflowPoints: [],
  },
  {
    key: 'dev_tables',
    label: 'Bảng dữ liệu (dev)',
    section: 'admin',
    href: '/dev/tables',
    devTables: [],
    workflowPoints: [],
  },
]

const BY_KEY = new Map(TABLE_DEFS.map((d) => [d.key, d]))

export function tableDef(key: string): TableDef {
  const def = BY_KEY.get(key)
  if (!def) throw new Error(`Không có mục "${key}" trong TableRegistry`)
  return def
}

export const workflowPoint = (tableKey: string, actionKey: string): WorkflowPoint | undefined =>
  BY_KEY.get(tableKey)?.workflowPoints.find((p) => p.actionKey === actionKey)
