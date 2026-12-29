import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { expect, it } from 'vitest'
import { compileRole, type StoredTableRule } from '@/domain/table-rules'
import { migrateUntil } from '../helpers/db'

/** Mã cũ → khoá quyền mới. */
const EXPECTED: Record<string, string> = {
  tenants: 'customers',
  tenants_view: 'customers:view',
  tenants_delete: 'customers:delete',
  rooms: 'rooms',
  rooms_delete: 'rooms:delete',
  rooms_view: 'rooms:view',
  catalog: 'assets.catalog',
  assets_view: 'assets:view',
  hr: 'hr_staff',
  hr_schedule: 'hr_timesheet.schedule',
  hr_attendance_view: 'hr_timesheet.attendance:view',
  short_term_cash: 'operating_cash',
  tasks: 'tasks.create',
  audit: 'audit',
  import: 'import',
  payments: 'payment_requests',
  payments_pay: 'payment_requests.pay',
  finance_internal: 'payment_requests.internal',
}
const ROLES: Record<string, string[]> = {
  'Đủ thứ': Object.keys(EXPECTED),
  'Chỉ xem': ['tenants_view', 'rooms_view', 'assets_view', 'hr_attendance_view'],
  'Chỉ chi': ['payments_pay'],
  'Không gì': [],
}

it('chuyển mã quyền sang bảng quyền: mỗi vai trò giữ đúng quyền cũ, quyền riêng thành vai trò', async () => {
  const client = new PGlite()
  await migrateUntil(client, '0136_dau_duyet_theo_lan_gui')
  await client.exec('delete from roles')
  for (const [name, codes] of Object.entries(ROLES))
    await client.query('insert into roles (name, permissions) values ($1, $2)', [name, codes])
  const user = crypto.randomUUID()
  await client.query(`insert into user_profiles (id, email, full_name) values ($1, 'a@x.com', 'An')`, [user])
  await client.query(`insert into user_permissions (user_id, permission) values ($1, 'meters')`, [user])
  await migrateUntil(client, '0138_bo_ma_quyen_cu')

  const db = drizzle(client)
  const rows = async <T>(sql: string) => (await db.execute(sql)).rows as T[]
  const rules = await rows<StoredTableRule & { name: string }>(
    `select r.name, t.role_id "roleId", t.table_key "tableKey", t.table_access "tableAccess", t.can_delete "canDelete",
      t.edit_row_scope "editRowScope", t.view_row_scope "viewRowScope", t.include_internal "includeInternal",
      coalesce((select jsonb_object_agg(f.field_key, f.field_access) from role_field_permissions f
        where f.role_id = t.role_id and f.table_key = t.table_key), '{}') fields
    from role_table_permissions t join roles r on r.id = t.role_id`,
  )
  const grantsOf = (name: string) => compileRole({ rules: rules.filter((r) => r.name === name) }).sort()

  for (const [name, codes] of Object.entries(ROLES)) {
    const want = codes.map((c) => EXPECTED[c])
    // Người chi tiền được thêm Quỹ kế toán: trước đây quỹ đi theo quyền này.
    if (codes.includes('payments_pay')) want.push('finance_cash')
    // Đang giữ quyền Sửa thì xem đã gồm trong đó.
    expect(grantsOf(name), name).toEqual(
      [...new Set(want.filter((w) => !want.includes(w.replace(':view', '')) || !w.endsWith(':view')))].sort(),
    )
  }
  const personal = await rows<{ name: string }>(
    `select r.name from user_roles u join roles r on r.id = u.role_id where u.user_id = '${user}'`,
  )
  expect(personal).toHaveLength(1)
  expect(grantsOf(personal[0].name)).toEqual(['meters'])
  await client.close()
})
