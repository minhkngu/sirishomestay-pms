import { sql } from 'drizzle-orm'
import {
  boolean,
  check,
  index,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
  uniqueIndex,
} from 'drizzle-orm/pg-core'
import { facilities } from './facilities'

export const roles = pgTable('roles', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull().unique(),
  isSystem: boolean('is_system').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}).enableRLS()

export const userProfiles = pgTable(
  'user_profiles',
  {
    id: uuid('id').primaryKey(), // = id người dùng Supabase Auth
    email: text('email').notNull().unique(),
    fullName: text('full_name').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    isDemo: boolean('is_demo').notNull().default(false),
    isAdmin: boolean('is_admin').notNull().default(false),
    /** Vai trò mẫu cũ (một vai trò). Giữ đến khi đối chiếu xong chuyển sang `user_roles`, rồi mới bỏ. */
    roleId: uuid('role_id').references(() => roles.id, { onDelete: 'set null' }),
    /** Được gán tất cả cơ sở, kể cả cơ sở mở sau. Mặc định tắt để giữ nguyên phạm vi hiện có. */
    allFacilities: boolean('all_facilities').notNull().default(false),
    telegramUserId: text('telegram_user_id').unique(),
    telegramUsername: text('telegram_username'),
    telegramLinkedAt: timestamp('telegram_linked_at', { withTimezone: true }),
    /** Tin trên chuông web tạo trước mốc này coi như đã đọc. */
    notificationsReadAllAt: timestamp('notifications_read_all_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('user_profiles_role_id_idx').on(t.roleId)],
).enableRLS()

export const userFacilities = pgTable(
  'user_facilities',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => userProfiles.id, { onDelete: 'cascade' }),
    facilityId: uuid('facility_id')
      .notNull()
      .references(() => facilities.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.userId, t.facilityId] })],
).enableRLS()

/** Vai trò sống của người dùng: nhiều vai trò, quyền hiệu lực là hợp bảng quyền của các vai trò. */
export const userRoles = pgTable(
  'user_roles',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => userProfiles.id, { onDelete: 'cascade' }),
    roleId: uuid('role_id')
      .notNull()
      .references(() => roles.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.userId, t.roleId] }), index('user_roles_role_id_idx').on(t.roleId)],
).enableRLS()

/** Ảnh chụp quyền trước một lần chuyển đổi, để đối chiếu và phục hồi nếu có sai lệch. */
export const permissionMigrationSnapshots = pgTable('permission_migration_snapshots', {
  label: text('label').primaryKey(),
  takenAt: timestamp('taken_at', { withTimezone: true }).notNull().defaultNow(),
  data: jsonb('data').notNull(),
}).enableRLS()

/** Quy tắc phân quyền kiểu Lark Base: 1 dòng = 1 vai trò × 1 bảng menu. Nguồn quyền duy nhất lúc chạy. */
export const roleTablePermissions = pgTable(
  'role_table_permissions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    roleId: uuid('role_id')
      .notNull()
      .references(() => roles.id, { onDelete: 'cascade' }),
    tableKey: text('table_key').notNull(),
    tableAccess: text('table_access').notNull(),
    canAdd: boolean('can_add').notNull().default(false),
    canDelete: boolean('can_delete').notNull().default(false),
    editRowScope: text('edit_row_scope').notNull().default('none'),
    viewRowScope: text('view_row_scope').notNull().default('editable_only'),
    includeInternal: boolean('include_internal').notNull().default(false),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('role_table_permissions_role_table_idx').on(t.roleId, t.tableKey),
    check('role_table_permissions_access_check', sql`${t.tableAccess} in ('none','view','edit','manage')`),
    check('role_table_permissions_edit_scope_check', sql`${t.editRowScope} in ('none','own','facilities','all')`),
    check(
      'role_table_permissions_view_scope_check',
      sql`${t.viewRowScope} in ('editable_only','own','facilities','all')`,
    ),
  ],
).enableRLS()

/** 1 dòng = 1 vai trò × 1 bảng menu × 1 cột chức năng. */
export const roleFieldPermissions = pgTable(
  'role_field_permissions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    roleId: uuid('role_id')
      .notNull()
      .references(() => roles.id, { onDelete: 'cascade' }),
    tableKey: text('table_key').notNull(),
    fieldKey: text('field_key').notNull(),
    fieldAccess: text('field_access').notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('role_field_permissions_role_table_field_idx').on(t.roleId, t.tableKey, t.fieldKey),
    check('role_field_permissions_access_check', sql`${t.fieldAccess} in ('hidden','view','edit')`),
  ],
).enableRLS()

/** Quyền bảng chỉnh riêng cho một người: có dòng cho bảng nào thì thay hẳn quyền từ vai trò ở bảng đó. */
export const userTablePermissions = pgTable(
  'user_table_permissions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => userProfiles.id, { onDelete: 'cascade' }),
    tableKey: text('table_key').notNull(),
    tableAccess: text('table_access').notNull(),
    canAdd: boolean('can_add').notNull().default(false),
    canDelete: boolean('can_delete').notNull().default(false),
    editRowScope: text('edit_row_scope').notNull().default('none'),
    viewRowScope: text('view_row_scope').notNull().default('editable_only'),
    includeInternal: boolean('include_internal').notNull().default(false),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('user_table_permissions_user_table_idx').on(t.userId, t.tableKey),
    check('user_table_permissions_access_check', sql`${t.tableAccess} in ('none','view','edit','manage')`),
    check('user_table_permissions_edit_scope_check', sql`${t.editRowScope} in ('none','own','facilities','all')`),
    check(
      'user_table_permissions_view_scope_check',
      sql`${t.viewRowScope} in ('editable_only','own','facilities','all')`,
    ),
  ],
).enableRLS()

export const userFieldPermissions = pgTable(
  'user_field_permissions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => userProfiles.id, { onDelete: 'cascade' }),
    tableKey: text('table_key').notNull(),
    fieldKey: text('field_key').notNull(),
    fieldAccess: text('field_access').notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('user_field_permissions_user_table_field_idx').on(t.userId, t.tableKey, t.fieldKey),
    check('user_field_permissions_access_check', sql`${t.fieldAccess} in ('hidden','view','edit')`),
  ],
).enableRLS()
