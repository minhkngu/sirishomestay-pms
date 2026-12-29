/** Chuông thông báo trên web: hằng số và hàm thuần, dùng được ở cả server lẫn trình duyệt. */
import { formatDateVN, todayVN } from '@/domain/dates'

export const NOTIFICATION_KINDS = ['approval', 'finance', 'operations', 'hr', 'general'] as const
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number]
export const NOTIFICATION_KIND_LABELS: Record<NotificationKind, string> = {
  approval: 'Duyệt',
  finance: 'Tài chính',
  operations: 'Vận hành',
  hr: 'Nhân sự',
  general: 'Chung',
}

export const NOTIFICATION_FILTERS = [
  { value: 'all', label: 'Tất cả' },
  { value: 'unread', label: 'Chưa đọc' },
  { value: 'mine', label: 'Của tôi' },
] as const
export type NotificationFilter = (typeof NOTIFICATION_FILTERS)[number]['value']

export type NotificationItem = {
  id: string
  kind: NotificationKind
  title: string
  body: string
  href: string | null
  createdAt: string
  read: boolean
  /** Tin gửi đích danh cho người đang xem. */
  mine: boolean
}

export const NOTIFICATION_RETENTION_DAYS = 90
/** Số tin mỗi lần mở chuông. */
export const NOTIFICATION_BELL_LIMIT = 20
/** Trang lịch sử tải tối đa chừng này tin gần nhất rồi lọc tại chỗ. */
export const NOTIFICATION_PAGE_LIMIT = 500
/** Chấm đỏ đếm tới đây, hơn thì hiện "99+". */
export const UNREAD_BADGE_CAP = 99

export const unreadBadge = (count: number) => (count > UNREAD_BADGE_CAP ? `${UNREAD_BADGE_CAP}+` : String(count))

// Kênh Realtime chỉ chở tín hiệu "có tin mới", không chở nội dung.
export const userTopic = (userId: string) => `notif:u:${userId}`
export const EVENTS_TOPIC = 'notif:events'
export const SIGNAL_EVENT = 'n'
export type EventSignal = { t: 'e'; tableKey: string | null; facilityIds: string[] }

/** Phạm vi một người thấy được, tính một lần từ quyền ở server. */
export type NotificationScope = {
  userId: string
  /** Mục người này xem được ở các cơ sở được cấp. */
  scopedTables: string[]
  /** Mục người này xem được ở mọi cơ sở, kể cả khoản chung. */
  wideTables: string[]
  facilityIds: string[]
  /** Thấy tin nội bộ. */
  internal: boolean
}

/** Tín hiệu tin nhóm có đáng tải lại số chưa đọc không. Server vẫn lọc lại bằng quyền thật. */
export function signalMatches(scope: NotificationScope, signal: EventSignal): boolean {
  if (signal.tableKey === null || scope.wideTables.includes(signal.tableKey)) return true
  return (
    scope.scopedTables.includes(signal.tableKey) && signal.facilityIds.every((id) => scope.facilityIds.includes(id))
  )
}

const ENTITIES: Record<string, string> = { '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&amp;': '&' }

/** Bỏ thẻ HTML của tin Telegram và che dãy số dài (số tài khoản); tiền đã có dấu chấm nên không bị che. */
export function plainNotificationText(html: string): string {
  return html
    .replace(/<[^>]*>/g, '')
    .replace(/&(?:lt|gt|quot|#39|amp);/g, (entity) => ENTITIES[entity] ?? entity)
    .replace(/\d(?: ?\d){7,}/g, (run) => `••••${run.replace(/ /g, '').slice(-4)}`)
}

const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text)

/** Biểu tượng đầu dòng của mẫu Telegram; chuông web đã có icon riêng. */
const LEADING_ICONS = /^(?:(?:\p{Extended_Pictographic}|\uFE0F|\u200D)\s*)+/u

/** Chuông web gọn: dòng đầu làm tiêu đề, phần còn lại dồn thành một dòng tóm tắt. */
export function titleAndBody(html: string): { title: string; body: string } {
  const [first = '', ...rest] = plainNotificationText(html)
    .split('\n')
    .map((line) => line.trim().replace(LEADING_ICONS, ''))
    .filter(Boolean)
  return { title: clip(first, 160), body: clip(rest.join(' · '), 120) }
}

/** Tin chờ duyệt trên chuông web: đang chờ gì và một dòng tóm tắt. Mẫu của bước chỉ dành cho Telegram. */
export function pendingWebText(v: Record<string, string>): string {
  // Tiêu đề đơn ứng lương, sửa công đã có tên người gửi thì không nhắc lại.
  const sender = v.tieu_de.includes(v.nguoi_gui) ? '' : v.nguoi_gui
  return `${v.loai} · chờ ${v.buoc}\n${[v.tieu_de, v.so_tien, sender].filter(Boolean).join(' · ')}`
}

/** "vừa xong", "5 phút", "3 giờ"; quá một ngày thì hiện ngày. */
export function notificationAge(iso: string, now: Date = new Date()): string {
  const minutes = Math.floor((now.getTime() - new Date(iso).getTime()) / 60_000)
  if (minutes < 1) return 'vừa xong'
  if (minutes < 60) return `${minutes} phút`
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} giờ`
  return formatDateVN(todayVN(new Date(iso)))
}
