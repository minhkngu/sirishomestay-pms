import type { recordApprovals } from '@/db'
import type { DB } from '@/db/client'
import type { AccessContext } from '@/domain/access'
import type { dispatchTelegramEvent } from '../notifications/dispatch'
import type { TelegramPhoto } from '../telegram-notifications'

export type ApprovalRow = typeof recordApprovals.$inferSelect

export type WorkflowNotice = {
  text?: string
  photos?: TelegramPhoto[]
  photoCaption?: string
  /** Đoạn nối sau tin (mẫu chung hay mẫu của quy tắc), đã thoát HTML. */
  detail?: string
  /** Quy tắc không chọn nhóm thì đăng theo "Thông báo Telegram" của sự kiện này. */
  event?: {
    eventType: Parameters<typeof dispatchTelegramEvent>[1]['eventType']
    variables: Record<string, string>
    facilityId?: string | null
  }
}

export type RequestExtras = {
  href?: string
  photos?: { id: string; name?: string }[]
  /** Dòng thông tin tính lúc xem, nối sau phần tóm tắt đã lưu. */
  rows?: { label: string; value: string }[]
}

/** Phần riêng của một nút gắn duyệt; module sở hữu dữ liệu đăng ký. */
export type WorkflowHandler = {
  /** Người này có được thấy đơn không; mặc định theo cơ sở của đơn. */
  canView?: (ctx: AccessContext, row: ApprovalRow) => boolean
  /** `enter_table`: ghi dòng thật vào bảng đích trong cùng giao dịch, trả về mã dòng. */
  apply?: (tx: DB, row: ApprovalRow) => Promise<string>
  /** Sau khi có kết quả cuối, đã ghi xong: báo riêng của module. */
  decided?: (db: DB, row: ApprovalRow) => Promise<void>
  /** Duyệt xong bước cuối của `unlock_action`: đổi trạng thái bản ghi trong cùng giao dịch. */
  approved?: (tx: DB, row: ApprovalRow, actor: AccessContext) => Promise<void>
  /** Bị từ chối: đổi trạng thái bản ghi trong cùng giao dịch. */
  rejected?: (tx: DB, row: ApprovalRow, actor: AccessContext) => Promise<void>
  /** Đơn bị rút: dọn bản ghi đang chờ, trong cùng giao dịch. */
  withdrawn?: (tx: DB, row: ApprovalRow) => Promise<void>
  /** Nội dung riêng của tin chờ duyệt: chữ (bỏ trống thì mẫu chung) và ảnh đính kèm. */
  notice?: (db: DB, row: ApprovalRow) => Promise<WorkflowNotice>
  /** Liên kết mở bản ghi gốc và ảnh đính kèm, hiện trong popup để người duyệt xem trước khi bấm. */
  detail?: (db: DB, ctx: AccessContext, row: ApprovalRow) => Promise<RequestExtras>
  /** Trang của đơn thay cho popup chung. */
  href?: (row: ApprovalRow) => string
  /** Đơn bị từ chối: trang để người gửi (hoặc quản trị viên) sửa và gửi lại. */
  resubmitHref?: (row: ApprovalRow) => string
  /** Người xem theo dõi thêm được những dòng nào (trả mã dòng duyệt), ngoài người gửi và người duyệt. Đọc một lần. */
  watches?: (db: DB, ctx: AccessContext, rows: ApprovalRow[]) => Promise<string[]>
  /** Người làm bước sau, để báo Telegram; bỏ trống thì theo quyền khai ở TableRegistry. */
  nextActors?: (db: DB, row: ApprovalRow) => Promise<string[]>
}

const handlers = new Map<string, WorkflowHandler>()

export function registerWorkflowHandler(tableKey: string, actionKey: string, handler: WorkflowHandler) {
  handlers.set(`${tableKey}.${actionKey}`, handler)
}

export const workflowHandler = (row: { tableKey: string; actionKey: string }): WorkflowHandler =>
  handlers.get(`${row.tableKey}.${row.actionKey}`) ?? {}
