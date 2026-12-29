import { sql } from 'drizzle-orm'
import { bigint, check, index, integer, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core'
import { facilities } from './facilities'

/**
 * Phiếu yêu cầu thanh toán: chỉ giữ trạng thái tiền (open: Chờ chi, paid: Đã chi). Duyệt, từ chối, lý do nằm ở
 * `record_approvals`. Số đã chi được ghi vào màn nghiệp vụ sẵn có.
 */
export const paymentRequests = pgTable(
  'payment_requests',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    code: text('code').notNull().unique(),
    status: text('status').notNull().default('open'),
    /** Trống khi đợt gồm nhiều cơ sở hoặc có khoản không thuộc cơ sở nào. */
    facilityId: uuid('facility_id').references(() => facilities.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    note: text('note').notNull().default(''),
    amount: bigint('amount', { mode: 'number' }).notNull(),
    payee: text('payee').notNull().default(''),
    /** Các khoản trong đợt: khoản gốc, số tiền, người nhận. */
    data: jsonb('data').$type<Record<string, unknown>>().notNull().default({}),
    /** Tăng mỗi lần sửa, để không chi nhầm nội dung vừa đổi. */
    revision: integer('revision').notNull().default(1),
    createdBy: uuid('created_by').notNull(),
    paidBy: uuid('paid_by'),
    paidAt: timestamp('paid_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check('payment_requests_status_check', sql`${t.status} in ('open','paid')`),
    check('payment_requests_amount_check', sql`${t.amount} > 0`),
    index('payment_requests_status_idx').on(t.status),
    index('payment_requests_facility_idx').on(t.facilityId),
    index('payment_requests_created_by_idx').on(t.createdBy),
  ],
).enableRLS()

export const paymentRequestEvents = pgTable(
  'payment_request_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    requestId: uuid('request_id')
      .notNull()
      .references(() => paymentRequests.id, { onDelete: 'cascade' }),
    action: text('action').notNull(),
    actorId: uuid('actor_id').notNull(),
    note: text('note').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('payment_request_events_request_idx').on(t.requestId)],
).enableRLS()

/** Khoản gốc đang nằm trong một phiếu (bảo trì giữ cả sau khi chi): khoá chính chặn chi trùng. Sự cố không giữ. */
export const paymentRequestSources = pgTable(
  'payment_request_sources',
  {
    sourceKey: text('source_key').primaryKey(),
    requestId: uuid('request_id').references(() => paymentRequests.id, { onDelete: 'set null' }),
  },
  (t) => [index('payment_request_sources_request_idx').on(t.requestId)],
).enableRLS()
