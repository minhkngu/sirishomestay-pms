import { beforeEach, describe, expect, it } from 'vitest'
import { auditLogs, facilities, roleFieldPermissions, roles, rooms } from '@/db'
import type { DB } from '@/db/client'
import type { AccessContext } from '@/domain/access'
import { NotFoundError, ValidationError } from '@/domain/errors'
import { DEV_MENU_TABLES } from '@/modules/platform/domain/dev-tables'
import {
  deleteDevRow,
  devTableNames,
  devTableSchema,
  insertDevRow,
  readDevTable,
  updateDevRow,
} from '@/modules/platform/server/dev-tables/service'
import { createTestDb } from '../helpers/db'

const admin: AccessContext = {
  userId: '00000000-0000-0000-0000-000000000001',
  email: '',
  fullName: '',
  isAdmin: true,
  permissions: new Set(),
  facilityIds: new Set(),
}

describe('bảng dữ liệu dev', () => {
  let db: DB
  beforeEach(async () => {
    db = await createTestDb()
  })

  it('người không phải quản trị không đọc được', async () => {
    const staff = { ...admin, isAdmin: false }
    expect(() => devTableNames(staff)).toThrow(NotFoundError)
    await expect(readDevTable(db, staff, { table: 'rooms' })).rejects.toThrow(NotFoundError)
  })

  it('mọi bảng khai theo menu đều có trong schema', () => {
    const names = devTableNames(admin)
    expect(
      Object.values(DEV_MENU_TABLES)
        .flat()
        .filter((t) => !names.includes(t)),
    ).toEqual([])
  })

  it('soi được khoá ngoại hai chiều', () => {
    expect(devTableSchema(admin, 'rooms').columns.find((c) => c.name === 'facility_id')?.ref?.table).toBe('facilities')
    expect(devTableSchema(admin, 'facilities').incoming.map((r) => r.table)).toContain('rooms')
  })

  it('khoá ngoại hiện nhãn đọc được, lọc và tìm đúng', async () => {
    const [facility] = await db.insert(facilities).values({ name: 'Toà A', code: 'TA' }).returning()
    await db.insert(rooms).values({ facilityId: facility.id, code: '101' })
    const res = await readDevTable(db, admin, { table: 'rooms', col: 'facility_id', val: facility.id })
    expect(res.total).toBe(1)
    const cell = res.rows[0][res.columns.findIndex((c) => c.name === 'facility_id')]
    expect(cell).toMatchObject({ text: 'Toà A', ref: { table: 'facilities', value: facility.id } })
    expect((await readDevTable(db, admin, { table: 'rooms', q: '%' })).total).toBe(0)
  })
})

describe('bảng dữ liệu dev: ghi', () => {
  let db: DB
  beforeEach(async () => {
    db = await createTestDb()
  })

  it('thêm, sửa, xoá mềm đều ghi nhật ký', async () => {
    await insertDevRow(db, admin, { table: 'facilities', values: { name: 'Toà A', code: 'TA' } })
    const [row] = await db.select().from(facilities)
    await updateDevRow(db, admin, { table: 'facilities', key: { id: row.id }, values: { name: 'Toà B' } })
    await deleteDevRow(db, admin, { table: 'facilities', key: { id: row.id } })
    const [after] = await db.select().from(facilities)
    expect(after).toMatchObject({ name: 'Toà B', isActive: false })
    expect((await db.select().from(auditLogs)).map((l) => l.action).sort()).toEqual(['create', 'delete', 'update'])
  })

  it('không sửa được cột hệ thống, nhật ký; bảng tiền cần ghi đè và lý do', async () => {
    await expect(updateDevRow(db, admin, { table: 'facilities', values: { id: 'x' } })).rejects.toThrow(ValidationError)
    await expect(insertDevRow(db, admin, { table: 'audit_logs', values: {} })).rejects.toThrow(ValidationError)
    await expect(
      insertDevRow(db, admin, { table: 'finance_cash_entries', values: {}, override: true }),
    ).rejects.toThrow('Ghi đè')
  })

  it('không xoá hẳn dòng đang được trỏ tới', async () => {
    const [role] = await db.insert(roles).values({ name: 'Thử', permissions: [] }).returning()
    await db
      .insert(roleFieldPermissions)
      .values({ roleId: role.id, tableKey: 'rooms', fieldKey: 'info', fieldAccess: 'view' })
    await expect(deleteDevRow(db, admin, { table: 'roles', key: { id: role.id } })).rejects.toThrow('trỏ tới')
  })
})
