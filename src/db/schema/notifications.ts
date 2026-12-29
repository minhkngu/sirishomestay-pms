import { boolean, index, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core'
import { userProfiles } from './users'

/** Chuông trên web: một dòng cho mỗi sự kiện, không nhân bản theo người. */
export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    kind: text('kind').notNull(),
    eventType: text('event_type').notNull(),
    title: text('title').notNull(),
    body: text('body').notNull().default(''),
    href: text('href'),
    /** Mục phải xem được thì mới thấy tin nhóm; để trống là tin chung. */
    tableKey: text('table_key'),
    /** Cơ sở của sự kiện, phải thuộc đủ mới thấy; rỗng là không theo cơ sở. */
    facilityIds: uuid('facility_ids').array().notNull().default([]),
    internal: boolean('internal').notNull().default(false),
    /** Có: tin đích danh, chỉ những người này thấy. Để trống: tin nhóm, lọc theo quyền. */
    recipientUserIds: uuid('recipient_user_ids').array(),
    /** Một việc vừa có tin nhóm vừa có tin đích danh: người nhận đích danh không thấy thêm tin nhóm. */
    sourceKey: text('source_key'),
    actorId: uuid('actor_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('notifications_created_at_idx').on(t.createdAt.desc()),
    index('notifications_recipients_gin_idx').using('gin', t.recipientUserIds),
    index('notifications_source_key_idx').on(t.sourceKey),
  ],
).enableRLS()

export const notificationReads = pgTable(
  'notification_reads',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => userProfiles.id, { onDelete: 'cascade' }),
    notificationId: uuid('notification_id')
      .notNull()
      .references(() => notifications.id, { onDelete: 'cascade' }),
    readAt: timestamp('read_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.notificationId] }),
    index('notification_reads_notification_id_idx').on(t.notificationId),
  ],
).enableRLS()
