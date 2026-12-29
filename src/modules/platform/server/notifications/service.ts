import { and, arrayContained, arrayContains, desc, eq, inArray, isNull, lt, or, sql, type SQL } from 'drizzle-orm'
import { z } from 'zod'
import { notificationReads, notifications, userProfiles } from '@/db'
import type { DB } from '@/db/client'
import {
  can,
  canView,
  seesAllFacilities,
  type AccessContext,
  type Permission,
  type UsePermission,
} from '@/domain/access'
import { canFinanceCash } from '@/domain/table-rules'
import type { TelegramNotificationEventType } from '@/lib/telegram/notifications'
import {
  EVENTS_TOPIC,
  NOTIFICATION_PAGE_LIMIT,
  NOTIFICATION_RETENTION_DAYS,
  UNREAD_BADGE_CAP,
  titleAndBody,
  userTopic,
  type NotificationFilter,
  type NotificationItem,
  type NotificationKind,
  type NotificationScope,
} from '../../domain/notifications'
import { broadcastSignals } from './broadcast'

type EventTarget = { kind: NotificationKind; tableKey: string | null; href: string | null }
const finance = (tableKey: string, href: string): EventTarget => ({ kind: 'finance', tableKey, href })
const hr = (tableKey: string, href: string): EventTarget => ({ kind: 'hr', tableKey, href })
const housekeeping: EventTarget = { kind: 'operations', tableKey: 'housekeeping', href: '/housekeeping' }
const general: EventTarget = { kind: 'general', tableKey: null, href: null }

/** Loại tin, mục kiểm quyền xem và trang mở mặc định của từng sự kiện Telegram. */
const NOTIFICATION_EVENT_TARGETS: Record<TelegramNotificationEventType, EventTarget> = {
  invoice_payment: finance('invoices', '/invoices'),
  finance_cash: finance('finance_cash', '/finance-cash'),
  short_term_cash: finance('operating_cash', '/short-term-cash'),
  short_term_cash_report: finance('operating_cash', '/short-term-cash'),
  payment_approved: finance('payment_requests', '/payments'),
  payment_paid: finance('payment_requests', '/payments'),
  finance_daily_summary: finance('cashbook', '/cashbook'),
  attendance_request: hr('hr_timesheet', '/hr/timesheet'),
  salary_advance_request: hr('hr_payroll', '/payments'),
  leave_created: hr('hr_timesheet', '/hr/timesheet'),
  leave_deleted: hr('hr_timesheet', '/hr/timesheet'),
  schedule_published: hr('hr_timesheet', '/hr/timesheet'),
  payroll_disbursed: hr('hr_payroll', '/hr/payroll'),
  housekeeping_today: housekeeping,
  housekeeping_tomorrow: housekeeping,
  custom_scheduled: general,
  custom_button: general,
}

export type NotificationInput = {
  eventType: string
  /** Tin Telegram (HTML) hoặc chữ thường; dòng đầu là tiêu đề. */
  text: string
  /** Ba trường dưới bỏ trống thì lấy theo sự kiện Telegram. */
  kind?: NotificationKind
  tableKey?: string | null
  href?: string | null
  facilityIds?: string[]
  internal?: boolean
  /** Có: chỉ những người này thấy. Bỏ trống: ai xem được `tableKey` ở các cơ sở đó đều thấy. */
  recipientUserIds?: string[]
  /** Người vừa thao tác: không tự nhận tin của mình. */
  actorId?: string | null
  sourceKey?: string
}

/** Ghi một tin lên chuông web và báo trình duyệt. Lỗi chỉ ghi log, không làm hỏng thao tác nghiệp vụ. */
export async function emitNotification(db: DB, input: NotificationInput): Promise<void> {
  try {
    const recipients =
      input.recipientUserIds && [...new Set(input.recipientUserIds)].filter((id) => id !== input.actorId)
    if (recipients && !recipients.length) return
    const { title, body } = titleAndBody(input.text)
    if (!title) return
    const target = NOTIFICATION_EVENT_TARGETS[input.eventType as TelegramNotificationEventType]
    const tableKey = input.tableKey !== undefined ? input.tableKey : (target?.tableKey ?? null)
    const facilityIds = [...new Set(input.facilityIds ?? [])]
    await db.insert(notifications).values({
      kind: input.kind ?? target?.kind ?? 'general',
      eventType: input.eventType,
      title,
      body,
      href: input.href !== undefined ? input.href : (target?.href ?? null),
      tableKey,
      facilityIds,
      internal: input.internal ?? false,
      recipientUserIds: recipients ?? null,
      sourceKey: input.sourceKey ?? null,
      actorId: input.actorId ?? null,
    })
    await broadcastSignals(
      recipients
        ? recipients.map((id) => ({ topic: userTopic(id), payload: { t: 'u' } }))
        : [{ topic: EVENTS_TOPIC, payload: { t: 'e', tableKey, facilityIds } }],
    )
  } catch (error) {
    console.error('Không ghi được thông báo trên web:', error)
  }
}

/** Ai xem được tin nhóm của một mục: khớp luật mở trang của mục đó. `codes` để biết người đó xem mọi cơ sở không. */
const view = (...perms: UsePermission[]) => ({
  sees: (ctx: AccessContext) => perms.some((p) => canView(ctx, p)),
  codes: perms.flatMap((p) => [p, `${p}:view` as Permission]),
})

const TABLE_AUDIENCES: Record<string, { sees: (ctx: AccessContext) => boolean; codes: Permission[] }> = {
  invoices: view('invoices'),
  cashbook: view('cashbook'),
  operating_cash: view('operating_cash'),
  hr_payroll: view('hr_payroll'),
  hr_timesheet: view('hr_timesheet.schedule', 'hr_timesheet.attendance'),
  housekeeping: view('housekeeping', 'customers'),
  payment_requests: {
    sees: (ctx) => canView(ctx, 'payment_requests') || can(ctx, 'payment_requests.pay'),
    codes: ['payment_requests', 'payment_requests:view', 'payment_requests.pay'],
  },
  finance_cash: {
    sees: (ctx) => canFinanceCash(ctx, 'view'),
    codes: ['finance_cash', 'finance_cash:view', 'payment_requests.pay'],
  },
}

export function notificationScope(ctx: AccessContext): NotificationScope {
  // Lọc tin không phải một lần soi quyền của trang đang xem.
  const quiet = { ...ctx, trace: undefined }
  const everywhere = seesAllFacilities(quiet)
  const scopedTables: string[] = []
  const wideTables: string[] = []
  for (const [table, audience] of Object.entries(TABLE_AUDIENCES)) {
    if (!audience.sees(quiet)) continue
    const wide = everywhere || audience.codes.some((code) => quiet.allRows?.has(code))
    ;(wide ? wideTables : scopedTables).push(table)
  }
  return {
    userId: ctx.userId,
    scopedTables,
    wideTables,
    facilityIds: [...ctx.facilityIds],
    internal: can(quiet, 'payment_requests.internal'),
  }
}

const mine = (userId: string) => arrayContains(notifications.recipientUserIds, [userId])

function visibleTo(scope: NotificationScope): SQL {
  const { userId, scopedTables, wideTables, facilityIds } = scope
  const inFacilities = facilityIds.length
    ? arrayContained(notifications.facilityIds, facilityIds)
    : sql`cardinality(${notifications.facilityIds}) = 0`
  const group = and(
    isNull(notifications.recipientUserIds),
    sql`${notifications.actorId} is distinct from ${userId}`,
    scope.internal ? undefined : eq(notifications.internal, false),
    or(
      isNull(notifications.tableKey),
      wideTables.length ? inArray(notifications.tableKey, wideTables) : undefined,
      scopedTables.length ? and(inArray(notifications.tableKey, scopedTables), inFacilities) : undefined,
    ),
    // Tin không có `source_key` thì không thể trùng tin đích danh nào: khỏi tra bảng.
    or(
      isNull(notifications.sourceKey),
      sql`not exists (select 1 from ${notifications} as d where d.source_key = ${notifications.sourceKey} and d.recipient_user_ids @> array[${userId}]::uuid[])`,
    ),
  )
  return or(mine(userId), group)!
}

/** Mốc "đã đọc tất cả": lấy từ ngữ cảnh đã nạp; không có thì đọc ngay trong câu đếm. */
function readAllUntil({ userId, notificationsReadAllAt: at }: AccessContext): SQL {
  if (at === undefined)
    return sql`coalesce(
      (select notifications_read_all_at from ${userProfiles} where ${userProfiles.id} = ${userId}), '-infinity'::timestamptz)`
  return at === null ? sql`'-infinity'::timestamptz` : sql`${at}::timestamptz`
}

const isRead = (ctx: AccessContext) => sql<boolean>`(
  ${notifications.createdAt} <= ${readAllUntil(ctx)}
  or exists (select 1 from ${notificationReads}
    where ${notificationReads.userId} = ${ctx.userId} and ${notificationReads.notificationId} = ${notifications.id}))`

export async function countUnreadNotifications(db: DB, ctx: AccessContext): Promise<number> {
  const rows = await db
    .select({ id: notifications.id })
    .from(notifications)
    .where(and(visibleTo(notificationScope(ctx)), sql`not ${isRead(ctx)}`))
    .limit(UNREAD_BADGE_CAP + 1)
  return rows.length
}

const listSchema = z.object({
  filter: z.enum(['all', 'unread', 'mine']).default('all'),
  limit: z.coerce.number().int().min(1).max(NOTIFICATION_PAGE_LIMIT).default(20),
})

export async function listNotifications(
  db: DB,
  ctx: AccessContext,
  input: { filter?: NotificationFilter; limit?: number } | unknown = {},
): Promise<NotificationItem[]> {
  const { filter, limit } = listSchema.parse(input)
  const rows = await db
    .select({
      id: notifications.id,
      kind: notifications.kind,
      title: notifications.title,
      body: notifications.body,
      href: notifications.href,
      createdAt: notifications.createdAt,
      recipients: notifications.recipientUserIds,
      // Bọc thêm một lớp: drizzle bỏ tên bảng của cột nằm thẳng trong danh sách select.
      read: sql<boolean>`${isRead(ctx)}`,
    })
    .from(notifications)
    .where(
      and(
        visibleTo(notificationScope(ctx)),
        filter === 'unread' ? sql`not ${isRead(ctx)}` : undefined,
        filter === 'mine' ? mine(ctx.userId) : undefined,
      ),
    )
    .orderBy(desc(notifications.createdAt), desc(notifications.id))
    .limit(limit)
  return rows.map(({ recipients, createdAt, kind, ...row }) => ({
    ...row,
    kind: kind as NotificationKind,
    createdAt: createdAt.toISOString(),
    mine: recipients?.includes(ctx.userId) ?? false,
  }))
}

/** Xem thử tài khoản khác thì không đổi trạng thái đã đọc thật của họ. */
export async function markNotificationRead(db: DB, ctx: AccessContext, input: unknown): Promise<void> {
  const id = z.uuid().parse(input)
  if (ctx.sandbox) return
  const [row] = await db
    .select({ id: notifications.id })
    .from(notifications)
    .where(and(eq(notifications.id, id), visibleTo(notificationScope(ctx))))
  if (!row) return
  await db.insert(notificationReads).values({ userId: ctx.userId, notificationId: id }).onConflictDoNothing()
}

export async function markAllNotificationsRead(db: DB, ctx: AccessContext): Promise<void> {
  if (ctx.sandbox) return
  await db
    .update(userProfiles)
    .set({ notificationsReadAllAt: sql`now()` })
    .where(eq(userProfiles.id, ctx.userId))
  await db.delete(notificationReads).where(eq(notificationReads.userId, ctx.userId))
  // Mốc trong ngữ cảnh đã cũ: lần đếm sau phải đọc lại.
  ctx.notificationsReadAllAt = undefined
}

export async function pruneNotifications(db: DB, now: Date = new Date()): Promise<void> {
  const before = new Date(now.getTime() - NOTIFICATION_RETENTION_DAYS * 24 * 60 * 60 * 1000)
  await db.delete(notifications).where(lt(notifications.createdAt, before))
}
