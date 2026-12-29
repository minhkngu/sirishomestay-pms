import { ASSET_GROUP_LABELS, ASSET_STATUS_LABELS } from '@/domain/asset-labels'
import { CONTACT_CHANNEL_LABELS } from '@/domain/contact-channel'
import { CONTACT_LINK_ENTITY_LABELS } from '@/domain/contact-links'
import { DEPOSIT_ENTRY_LABELS } from '@/domain/deposit'
import { ATTENDANCE_KIND_LABELS, EMPLOYEE_GROUPS, VIOLATION_PENALTY_LABELS } from '@/domain/hr-labels'
import { INCIDENT_PRIORITY_LABELS, INCIDENT_STATUS_LABELS } from '@/domain/incident-labels'
import { MEMBER_ROLE_LABELS } from '@/domain/members'
import { PAYMENT_METHOD_DISPLAY_LABELS } from '@/domain/payment-labels'
import { SIGN_STATUS_LABELS } from '@/domain/sign-labels'
import { DOC_TYPE_LABELS } from '@/domain/template-fields'
import { TENANT_KIND_LABELS } from '@/domain/tenant-kind'
import { TELEGRAM_NOTIFICATION_EVENTS } from '@/lib/telegram/notifications'
import { FINANCE_CASH_KIND_LABELS } from '@/modules/cashbook'
import { BILLING_OPTIONS, QUANTITY_OPTIONS } from '@/modules/facilities'
import { CORRECTION_KIND_LABELS, CORRECTION_STATUS_LABELS } from '@/modules/hr-attendance'
import { advanceStatusLabel } from '@/modules/hr-payroll'
import { INVOICE_KIND_LABELS, INVOICE_STATUS_LABELS, WALLET_ENTRY_LABELS } from '@/modules/leasing'
import { INTERVAL_UNIT_LABELS, SCHEDULE_MODE_LABELS } from '@/modules/maintenance'
import { REQUEST_EVENT_LABELS, REQUEST_STATUS_LABELS } from '@/modules/payments'
import { PURCHASE_EVENT_LABELS, PURCHASE_STATUS_LABELS } from '@/modules/purchasing'
import {
  CASH_CATEGORY_DIRECTION_LABELS,
  CASH_FUND_STATUS_LABELS,
  CASH_TRANSACTION_KIND_LABELS,
  GUEST_CREDIT_SOURCE_LABELS,
  GUEST_CREDIT_USAGE_KIND_LABELS,
  GUEST_ID_TYPE_LABELS,
  HOUSEKEEPING_SCHEDULE_KIND_LABELS,
  HOUSEKEEPING_SOURCE_LABELS,
  HOUSEKEEPING_STATUS_LABELS,
  REIMBURSEMENT_METHOD_LABELS,
  STAY_STATUS_LABELS,
} from '@/modules/short-term'
import { TASK_PRIORITY_LABELS, TASK_STATUS_LABELS } from '@/modules/tasks'
import { TABLES } from '@/modules/users'

const fromOptions = (options: readonly { value: string; label: string }[]) =>
  Object.fromEntries(options.map((o) => [o.value, o.label]))

const METHOD = PAYMENT_METHOD_DISPLAY_LABELS
const TEMPLATE_STYLE = { formal: 'Trang trọng', modern: 'Hiện đại' }

const PLACE_KIND = { room: 'Phòng', common: 'Khu chung', warehouse: 'Kho', unassigned: 'Chưa xếp' }
// `incident_updated` không còn trong danh sách sự kiện nhưng dữ liệu cũ vẫn giữ.
const EVENTS = Object.fromEntries([
  ['incident_updated', 'Cập nhật sự cố'],
  ...TELEGRAM_NOTIFICATION_EVENTS.map((e) => [e.code, e.label]),
])

/**
 * Tên tiếng Việt của giá trị mã trong bảng Dev, khoá `bảng.cột`. Ghép ở tầng app vì nhãn nằm ở nhiều module.
 * Giá trị chưa có ở đây thì bảng hiện nguyên mã.
 */
export const DEV_VALUE_LABELS: Record<string, Record<string, string>> = {
  'assets.status': ASSET_STATUS_LABELS,
  'assets.location_kind': PLACE_KIND,
  'asset_categories.group': ASSET_GROUP_LABELS,
  'asset_moves.from_kind': PLACE_KIND,
  'asset_moves.to_kind': PLACE_KIND,
  'stock_levels.location_kind': PLACE_KIND,
  'stock_moves.from_kind': PLACE_KIND,
  'stock_moves.to_kind': PLACE_KIND,
  'addenda.type': { extension: 'Gia hạn', transfer: 'Chuyển phòng', termination: 'Thanh lý', occupants: 'Đổi người ở' },
  'addenda.adjustment_target': { next: 'Kỳ sau', current: 'Kỳ hiện tại' },
  'addenda.sign_status': SIGN_STATUS_LABELS,
  'contract_versions.kind': { lease: 'Hợp đồng thuê', deposit: 'Hợp đồng cọc' },
  'contract_versions.operation': {
    edit: 'Sửa',
    termination: 'Thanh lý',
    assignment: 'Chuyển nhượng',
    extension: 'Gia hạn',
  },
  'deposit_contracts.status': { pending: 'Đang giữ chỗ', converted: 'Đã thành hợp đồng', cancelled: 'Đã huỷ' },
  'deposit_contracts.cancel_outcome': { forfeit: 'Mất cọc', refund: 'Hoàn cọc' },
  'deposit_contracts.sign_status': SIGN_STATUS_LABELS,
  'files.owner_type': {
    tenant_document: 'Giấy tờ khách',
    short_term_guest_document: 'Giấy tờ khách ngắn hạn',
    lease_photo: 'Ảnh hợp đồng',
    handover_photo: 'Ảnh bàn giao',
    incident_photo: 'Ảnh sự cố',
    task_photo: 'Ảnh công việc',
    maintenance_log_photo: 'Ảnh bảo trì',
    signed_contract: 'Hợp đồng đã ký',
    signed_addendum: 'Phụ lục đã ký',
    advance_receipt: 'Biên nhận ứng lương',
    payment_request: 'Chứng từ đề nghị chi',
    attendance_request: 'Ảnh sửa chấm công',
    template: 'Mẫu giấy tờ',
    export: 'Tệp đã xuất',
    pending_contract_delete: 'Hợp đồng chờ xoá',
    pending_contract_restore: 'Hợp đồng chờ khôi phục',
  },
  'handovers.kind': { check_in: 'Nhận phòng', check_out: 'Trả phòng' },
  'handovers.status': { draft: 'Nháp', done: 'Hoàn thành' },
  'hr_adjustments.kind': { allowance: 'Phụ cấp', violation: 'Vi phạm', bonus: 'Thưởng' },
  'hr_attendance_requests.kind': CORRECTION_KIND_LABELS,
  'hr_attendance_requests.status': CORRECTION_STATUS_LABELS,
  'hr_salary_advances.method': METHOD,
  'hr_salary_advances.status': Object.fromEntries(
    ['requested', 'pending', 'paid', 'rejected', 'cancelled'].map((s) => [s, advanceStatusLabel(s)]),
  ),
  'hr_violation_rules.penalty_type': VIOLATION_PENALTY_LABELS,
  'housekeeping_schedules.kind': HOUSEKEEPING_SCHEDULE_KIND_LABELS,
  'incident_members.role': MEMBER_ROLE_LABELS,
  'lease_fee_snapshots.billing': fromOptions(BILLING_OPTIONS),
  'lease_fee_snapshots.quantity_source': { ...fromOptions(QUANTITY_OPTIONS), legacy_fixed: 'Số lượng cố định' },
  'one_off_charges.kind': { service: 'Dịch vụ', penalty: 'Phạt' },
  'short_term_guest_credits.source': GUEST_CREDIT_SOURCE_LABELS,
  'short_term_guest_credit_usages.kind': GUEST_CREDIT_USAGE_KIND_LABELS,
  'short_term_guests.link_state': {
    normal: 'Bình thường',
    pending: 'Chờ đối chiếu',
    duplicate_confirmed: 'Xác nhận trùng',
  },
  'short_term_guests.id_type': GUEST_ID_TYPE_LABELS,
  'telegram_deliveries.event_type': EVENTS,
  'telegram_notification_rules.event_type': EVENTS,
  'telegram_groups.chat_type': { private: 'Riêng tư', group: 'Nhóm', supergroup: 'Siêu nhóm', channel: 'Kênh' },
  'tenant_wallet_entries.kind': WALLET_ENTRY_LABELS,
  'asset_models.group': ASSET_GROUP_LABELS,
  'audit_logs.action': { create: 'Tạo', update: 'Sửa', delete: 'Xoá', import: 'Nhập dữ liệu' },
  'contact_links.entity_type': CONTACT_LINK_ENTITY_LABELS,
  'contacts.group': {
    aircon: 'Máy lạnh',
    cleaning: 'Vệ sinh',
    electrician: 'Thợ điện',
    plumber: 'Thợ nước',
    other: 'Khác',
  },
  'deposit_entries.type': DEPOSIT_ENTRY_LABELS,
  'deposit_entries.status': { pending: 'Chờ thu/chi', done: 'Đã thu/chi' },
  'deposit_entries.method': METHOD,
  'doc_templates.doc_type': DOC_TYPE_LABELS,
  'doc_templates.style': TEMPLATE_STYLE,
  'expenses.category': { utility: 'Điện nước', repair: 'Sửa chữa', other: 'Khác' },
  'expenses.method': METHOD,
  'fee_types.billing': fromOptions(BILLING_OPTIONS),
  'fee_types.quantity_from': fromOptions(QUANTITY_OPTIONS),
  'finance_cash_entries.kind': FINANCE_CASH_KIND_LABELS,
  'housekeeping_tasks.source': HOUSEKEEPING_SOURCE_LABELS,
  'housekeeping_tasks.status': HOUSEKEEPING_STATUS_LABELS,
  'hr_attendance.kind': ATTENDANCE_KIND_LABELS,
  'hr_attendance.source': { manual: 'Nhập tay', checkin: 'Chấm công trên app' },
  'hr_employees.group': fromOptions(EMPLOYEE_GROUPS),
  'hr_payroll_versions.status': { finalized: 'Đã chốt', reopened: 'Mở lại' },
  'incident_comments.kind': { message: 'Tin nhắn', status: 'Đổi trạng thái' },
  'incidents.priority': INCIDENT_PRIORITY_LABELS,
  'incidents.status': INCIDENT_STATUS_LABELS,
  'invoice_lines.type': {
    rent: 'Tiền thuê',
    fee: 'Phí',
    deposit: 'Tiền cọc',
    deposit_offset: 'Cấn trừ cọc',
    adjustment: 'Điều chỉnh',
  },
  'invoice_templates.style': TEMPLATE_STYLE,
  'invoice_templates.kind': { standard: 'Chuẩn' },
  'invoices.kind': INVOICE_KIND_LABELS,
  'invoices.status': { ...INVOICE_STATUS_LABELS, approved: 'Đã duyệt' },
  'leases.status': { active: 'Đang thuê', ended: 'Đã kết thúc' },
  'leases.sign_status': SIGN_STATUS_LABELS,
  'maintenance_jobs.interval_unit': INTERVAL_UNIT_LABELS,
  'maintenance_jobs.schedule_mode': SCHEDULE_MODE_LABELS,
  'meter_readings.kind': { monthly: 'Hàng tháng', handover: 'Bàn giao' },
  'meters.utility': { electric: 'Điện', water: 'Nước' },
  'payment_request_events.action': REQUEST_EVENT_LABELS,
  'payment_requests.status': REQUEST_STATUS_LABELS,
  'payments.method': METHOD,
  'purchase_events.type': PURCHASE_EVENT_LABELS,
  'purchases.tracking_group': ASSET_GROUP_LABELS,
  'purchases.state': PURCHASE_STATUS_LABELS,
  'short_term_cash_categories.direction': CASH_CATEGORY_DIRECTION_LABELS,
  'short_term_cash_categories.link_type': { purchase: 'Mua hàng', incident: 'Sự cố' },
  'short_term_cash_transactions.kind': CASH_TRANSACTION_KIND_LABELS,
  'short_term_cash_transactions.reimbursement_method': REIMBURSEMENT_METHOD_LABELS,
  'short_term_cash_transactions.fund_status': CASH_FUND_STATUS_LABELS,
  'short_term_cash_transactions.purchase_kind': { deposit: 'Đặt cọc', payment: 'Thanh toán' },
  'short_term_stays.status': STAY_STATUS_LABELS,
  'short_term_stays.contact_channel': CONTACT_CHANNEL_LABELS,
  'task_comments.kind': { message: 'Tin nhắn', status: 'Đổi trạng thái' },
  'task_members.role': MEMBER_ROLE_LABELS,
  'tasks.priority': TASK_PRIORITY_LABELS,
  'tasks.status': TASK_STATUS_LABELS,
  'tenants.kind': TENANT_KIND_LABELS,
  'tenants.profile_status': { complete: 'Đủ', needs_info: 'Cần bổ sung' },
  'tenants.created_via': { manual: 'Nhập tay', import: 'Nhập từ Excel' },
  'tenants.contact_channel': CONTACT_CHANNEL_LABELS,
  'role_field_permissions.field_key': Object.fromEntries(TABLES.flatMap((t) => t.fields.map((f) => [f.key, f.label]))),
}
