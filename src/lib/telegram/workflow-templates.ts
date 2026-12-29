/**
 * Mẫu mặc định và biến điền được của tin chờ duyệt theo từng nút gắn duyệt. Tin gửi đi và khung xem trước ở
 * Quy trình duyệt cùng đọc từ đây.
 */
import { validTelegramTags } from '@/domain/telegram-template'
import { renderTelegramTemplate, type TelegramTemplateVar } from './notifications'

export type WorkflowStepTemplate = { defaultTemplate: string; variables: TelegramTemplateVar[] }

const BUOC: TelegramTemplateVar = { key: 'buoc', label: 'Tên bước duyệt', sample: 'Quản lý duyệt' }

/** Biến nút nào cũng có: lõi quy trình tự tính từ đơn. */
const COMMON_VARS: TelegramTemplateVar[] = [
  { key: 'loai', label: 'Tên mục', sample: 'Hợp đồng' },
  BUOC,
  { key: 'tieu_de', label: 'Tiêu đề đơn', sample: 'HD-202612-0007 · Phòng 201' },
  { key: 'so_tien', label: 'Số tiền', sample: '2.500.000 ₫' },
  { key: 'co_so', label: 'Cơ sở', sample: 'Thảo Điền' },
  { key: 'nguoi_gui', label: 'Người gửi', sample: 'Nguyễn Thị Lan' },
]

const GENERIC: WorkflowStepTemplate = {
  defaultTemplate: '⏳ <b>{{loai}} · chờ {{buoc}}</b>\n{{tieu_de}}\n💰 {{so_tien}}\n🏠 {{co_so}}\n👤 {{nguoi_gui}}',
  variables: COMMON_VARS,
}

/** Nút có dữ liệu riêng; module sở hữu nút điền các biến này qua `notice.variables`. */
const POINT_TEMPLATES: Record<string, WorkflowStepTemplate> = {
  'hr_timesheet.correction': {
    defaultTemplate:
      '🕒 <b>YÊU CẦU SỬA CHẤM CÔNG</b>\n👤 {{nhan_vien}} · {{loai}}\n❌ Đang ghi: {{ngay_gio_sai}}\n✅ Đề nghị: <b>{{ngay_gio_dung}}</b>\n🗓 Ca: {{ca}}\n📝 {{ly_do}}',
    variables: [
      { key: 'nhan_vien', label: 'Nhân viên', sample: 'Nguyễn Thị Lan' },
      { key: 'loai', label: 'Loại sửa', sample: 'Sai ngày, giờ' },
      { key: 'ngay_gio_sai', label: 'Ngày giờ đang ghi', sample: '08/12/2026 · 08:15 – --:--' },
      { key: 'ngay_gio_dung', label: 'Ngày giờ đúng', sample: '08/12/2026 · 08:00 – 16:00' },
      { key: 'ca', label: 'Ca', sample: 'Sáng 08:00–16:00' },
      { key: 'ly_do', label: 'Lý do', sample: 'Quên bấm Ra ca' },
      BUOC,
    ],
  },
  'hr_payroll.create_advance': {
    defaultTemplate:
      '💸 <b>YÊU CẦU ỨNG LƯƠNG</b>\n👤 {{nhan_vien}}\n💰 <b>{{so_tien}}</b> · {{hinh_thuc}}\n📅 Cần ngày: {{ngay_can}}\n📝 {{ly_do}}',
    variables: [
      { key: 'nhan_vien', label: 'Nhân viên', sample: 'Nguyễn Thị Lan' },
      { key: 'so_tien', label: 'Số tiền', sample: '2.000.000 ₫' },
      { key: 'hinh_thuc', label: 'Hình thức nhận', sample: 'Chuyển khoản' },
      { key: 'ngay_can', label: 'Ngày cần', sample: '24/12/2026' },
      { key: 'ly_do', label: 'Lý do', sample: 'Việc gia đình' },
      BUOC,
    ],
  },
  'purchasing.spend': {
    defaultTemplate:
      '🛒 <b>Mua hàng · {{ma}}</b>\n{{mon_hang}} (SL {{so_luong}}) · {{so_tien}}\n🏠 {{co_so}}\n📝 {{ghi_chu}}',
    variables: [
      { key: 'ma', label: 'Mã lô', sample: 'MH-202612-0003' },
      { key: 'mon_hang', label: 'Món hàng', sample: 'Nệm lò xo' },
      { key: 'so_luong', label: 'Số lượng', sample: '4' },
      { key: 'so_tien', label: 'Số tiền', sample: '12.000.000 ₫' },
      { key: 'co_so', label: 'Cơ sở', sample: 'Thảo Điền' },
      { key: 'nguoi_gui', label: 'Người gửi', sample: 'Nguyễn Thị Lan' },
      { key: 'ghi_chu', label: 'Ghi chú', sample: 'Thay nệm phòng 201' },
      BUOC,
    ],
  },
  'payment_requests.pay': {
    defaultTemplate:
      '⏳ <b>Đề nghị chi · chờ {{buoc}}</b>\n📌 {{ma}} · <b>{{noi_dung}}</b>\n🏠 {{co_so}} · 💰 <b>{{so_tien}}</b>\n👤 {{nguoi_gui}}\n\n{{cac_khoan}}\n👥 {{nguoi_nhan}}\n📝 {{ghi_chu}}',
    variables: [
      BUOC,
      { key: 'ma', label: 'Mã phiếu', sample: 'DN-202612-0012' },
      { key: 'noi_dung', label: 'Nội dung', sample: 'Sửa điện nước tháng 12' },
      { key: 'loai_khoan', label: 'Loại khoản', sample: 'Sửa chữa' },
      { key: 'co_so', label: 'Cơ sở', sample: 'Thảo Điền' },
      { key: 'so_tien', label: 'Số tiền', sample: '2.500.000 ₫' },
      { key: 'nguoi_gui', label: 'Người gửi', sample: 'Nguyễn Thị Lan' },
      {
        key: 'cac_khoan',
        label: 'Các khoản',
        sample: '1. Sửa vòi nước\n💰 500.000 ₫\n2. Thay bóng đèn\n💰 2.000.000 ₫',
      },
      { key: 'nguoi_nhan', label: 'Người nhận', sample: 'Anh Tuấn thợ điện' },
      { key: 'ghi_chu', label: 'Ghi chú', sample: 'Gấp trong tuần' },
    ],
  },
}

export const workflowTemplateOf = (tableKey: string, actionKey: string): WorkflowStepTemplate =>
  POINT_TEMPLATES[`${tableKey}.${actionKey}`] ?? GENERIC

const PLACEHOLDER = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g

/**
 * Điền mẫu: giữ thẻ của mẫu, thoát ký tự trong giá trị, bỏ dòng mà mọi biến trên dòng đều rỗng.
 * Bỏ dòng làm lệch cặp thẻ (thẻ mở và đóng nằm hai dòng) thì giữ đủ dòng, kẻo Telegram từ chối cả tin.
 */
export function renderWorkflowTemplate(template: string, vars: Record<string, string | null | undefined>): string {
  const kept = template.split('\n').filter((line) => {
    const keys = [...line.matchAll(PLACEHOLDER)].map((m) => m[1])
    return !keys.length || keys.some((key) => vars[key]?.trim())
  })
  const text = renderTelegramTemplate(kept.join('\n'), vars)
  return validTelegramTags(text) ? text : renderTelegramTemplate(template, vars)
}

const samplesOf = (variables: TelegramTemplateVar[]) => Object.fromEntries(variables.map((v) => [v.key, v.sample]))

/** Tin với dữ liệu mẫu; `known` là phần đã biết thật của bước đang soạn (tên mục, tên bước, nút không có tiền). */
export function previewWorkflowTemplate(
  tableKey: string,
  actionKey: string,
  template?: string | null,
  known: { loai?: string; buoc?: string; so_tien?: string } = {},
): string {
  const meta = workflowTemplateOf(tableKey, actionKey)
  const vars: Record<string, string> = { ...samplesOf(COMMON_VARS), ...samplesOf(meta.variables) }
  if (known.buoc) vars.buoc = known.buoc
  // Sửa chấm công dùng `loai` cho loại sửa, không phải tên mục.
  if (known.loai && `${tableKey}.${actionKey}` !== 'hr_timesheet.correction') vars.loai = known.loai
  if (known.so_tien !== undefined) vars.so_tien = known.so_tien
  return renderWorkflowTemplate(template?.trim() || meta.defaultTemplate, vars)
}

/** Xem trước dạng chữ thường: bỏ thẻ định dạng và giải mã ký tự đã thoát. */
export const stripTelegramPreviewHtml = (html: string): string =>
  html
    .replace(/<\/?(b|i|u)>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
