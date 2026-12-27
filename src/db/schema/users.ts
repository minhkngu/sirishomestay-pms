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

// Danh sách SQL dùng chung cho hai ràng buộc quyền.
const allowedPermissions = sql`array[
  'facilities','facilities_view','rooms','rooms_view','rooms_delete',
  'hr','hr_view','hr_schedule','hr_schedule_view','hr_attendance','hr_attendance_view','hr_payroll','hr_payroll_view','payments','payments_view','payments_approve','payments_pay','payments_direct','finance_internal','hr_attendance_approve','hr_advance_approve','tenants','contracts','meters','invoices','cashbook','assets','catalog','purchasing','incidents','contacts','maintenance','tasks',
  'housekeeping','short_term_cash','users','templates','import','settings',
  'audit','tenants_delete','contracts_delete','meters_delete','invoices_delete','cashbook_delete',
  'assets_delete','catalog_delete','purchasing_delete','contacts_delete','maintenance_delete',
  'housekeeping_delete','short_term_cash_delete',
  'tenants_view','contracts_view','meters_view','invoices_view','cashbook_view','assets_view','catalog_view','purchasing_view',
  'incidents_view','contacts_view','maintenance_view','housekeeping_view',
  'short_term_cash_view','users_view','templates_view','settings_view'
]::text[]`

export const roles = pgTable(
  'roles',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull().unique(),
    permissions: text('permissions')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    isSystem: boolean('is_system').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [check('roles_permissions_check', sql`${t.permissions} <@ ${allowedPermissions}`)],
).enableRLS()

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

export const userPermissions = pgTable(
  'user_permissions',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => userProfiles.id, { onDelete: 'cascade' }),
    permission: text('permission').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.permission] }),
    check('user_permissions_permission_check', sql`${t.permission} = any (${allowedPermissions})`),
  ],
).enableRLS()

/** Vai trò sống của người dùng: nhiều vai trò, quyền hiệu lực là hợp của các vai trò và quyền cấp riêng. */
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

/** Quy tắc phân quyền kiểu Lark Base: 1 dòng = 1 vai trò × 1 bảng menu. Chưa dùng để kiểm quyền lúc chạy. */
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
