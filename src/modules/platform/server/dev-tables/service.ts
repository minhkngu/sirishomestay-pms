import { and, asc, count, desc, eq, getTableColumns, ilike, inArray, is, or, sql, type SQL } from 'drizzle-orm'
import { getTableConfig, PgTable, type PgColumn } from 'drizzle-orm/pg-core'
import { z } from 'zod'
import * as schema from '@/db'
import type { DB } from '@/db/client'
import { NotFoundError, type AccessContext } from '@/domain/access'
import { ValidationError } from '@/domain/errors'
import {
  DEV_PAGE_SIZE,
  isReadOnlyTable,
  isSecretColumn,
  isSensitiveTable,
  isSystemColumn,
  devLooseTarget,
} from '../../domain/dev-tables'
import { recordAudit } from '../audit'

export type DevColumn = {
  name: string
  type: string
  notNull: boolean
  primary: boolean
  secret: boolean
  editable: boolean
  hasDefault: boolean
  boolean: boolean
  /** Bảng và cột cha khi cột là khoá ngoại một cột. */
  ref: { table: string; column: string } | null
}
export type DevRef = { table: string; column: string; target: string }
export type DevCell = { text: string; raw: string; ref?: { table: string; column: string; value: string } }

const tables = new Map<string, PgTable>(
  Object.values(schema as Record<string, unknown>)
    .filter((v): v is PgTable => is(v, PgTable))
    .map((t) => [getTableConfig(t).name, t]),
)

function columnsOf(table: PgTable): DevColumn[] {
  const config = getTableConfig(table)
  const compositeKey = new Set(config.primaryKeys.flatMap((k) => k.columns.map((c) => c.name)))
  const refs = new Map<string, { table: string; column: string }>()
  for (const fk of config.foreignKeys) {
    const { columns, foreignTable, foreignColumns } = fk.reference()
    if (columns.length === 1)
      refs.set(columns[0].name, { table: getTableConfig(foreignTable).name, column: foreignColumns[0].name })
  }
  return config.columns.map((c) => ({
    name: c.name,
    type: c.getSQLType(),
    notNull: c.notNull,
    primary: c.primary || compositeKey.has(c.name),
    secret: isSecretColumn(c.name),
    editable: !c.primary && !compositeKey.has(c.name) && !isSystemColumn(c.name) && !isSecretColumn(c.name),
    hasDefault: c.hasDefault,
    boolean: c.dataType === 'boolean',
    ref: refs.get(c.name) ?? null,
  }))
}

const byName = (table: PgTable) =>
  new Map<string, PgColumn>(Object.values(getTableColumns(table) as Record<string, PgColumn>).map((c) => [c.name, c]))

const assertDev = (ctx: AccessContext) => {
  if (!ctx.isAdmin) throw new NotFoundError()
}

export function devTableNames(ctx: AccessContext): string[] {
  assertDev(ctx)
  return [...tables.keys()].sort()
}

/** Khoá ngoại đi (bảng này trỏ tới đâu) và đến (bảng nào trỏ tới bảng này). */
export function devTableSchema(ctx: AccessContext, name: string) {
  assertDev(ctx)
  const table = tables.get(name)
  if (!table) throw new NotFoundError()
  const incoming: DevRef[] = [...tables].flatMap(([child, t]) =>
    columnsOf(t)
      .filter((c) => c.ref?.table === name)
      .map((c) => ({ table: child, column: c.name, target: c.ref!.column })),
  )
  return { columns: columnsOf(table), incoming }
}

const LABEL_COLUMNS = ['full_name', 'name', 'code', 'title', 'number', 'email']

/** Bảng cha nhiều hơn số này thì để gõ mã, khỏi đổ cả bảng xuống trình duyệt. */
const MAX_CHOICES = 500

export type DevChoices = Record<string, { value: string; label: string }[]>

/** Danh sách chọn cho ô liên kết (khoá ngoại hoặc mã không khai khoá) ở form sửa. */
async function choicesOf(db: DB, name: string, columns: DevColumn[]): Promise<DevChoices> {
  const out: DevChoices = {}
  await Promise.all(
    columns.map(async (c) => {
      if (!c.editable || c.type.endsWith('[]')) return
      const target = c.ref?.table ?? (c.type === 'uuid' ? devLooseTarget(name, c.name) : null)
      const parent = target ? tables.get(target) : undefined
      if (!parent) return
      const pg = byName(parent)
      const labelColumn = LABEL_COLUMNS.map((n) => pg.get(n)).find(Boolean)
      const key = pg.get(c.ref?.column ?? 'id')
      if (!labelColumn || !key) return
      const rows = await db
        .select({ key, label: labelColumn })
        .from(parent)
        .orderBy(asc(labelColumn))
        .limit(MAX_CHOICES + 1)
      if (rows.length <= MAX_CHOICES)
        out[c.name] = rows.map((r) => ({ value: String(r.key), label: toText(r.label) || String(r.key) }))
    }),
  )
  return out
}

const input = z.object({
  table: z.string(),
  q: z.string().trim().max(100).default(''),
  col: z.string().default(''),
  val: z.string().max(200).default(''),
  page: z.coerce.number().int().min(1).catch(1),
})

const toText = (v: unknown) => {
  if (v === null || v === undefined) return ''
  if (v instanceof Date) return v.toISOString().replace('T', ' ').slice(0, 19)
  return typeof v === 'object' ? JSON.stringify(v) : String(v)
}

const contains = (column: PgColumn, q: string) => ilike(sql`${column}::text`, `%${q.replace(/[\\%_]/g, '\\$&')}%`)

export async function readDevTable(db: DB, ctx: AccessContext, raw: unknown) {
  const { table: name, q, col, val, page } = input.parse(raw)
  const { columns } = devTableSchema(ctx, name)
  const table = tables.get(name)!
  const pg = byName(table)
  const open = columns.filter((c) => !c.secret)
  const conds: (SQL | undefined)[] = []
  if (q) conds.push(or(...open.map((c) => contains(pg.get(c.name)!, q))))
  // Lọc theo cột khoá so đúng giá trị; cột khác tìm một phần.
  const filter = open.find((c) => c.name === col)
  if (filter && val) {
    const column = pg.get(filter.name)!
    conds.push(filter.primary || filter.ref ? eq(sql`${column}::text`, val) : contains(column, val))
  }
  const where = and(...conds)
  const created = pg.get('created_at')
  const order = created ? desc(created) : asc(pg.get((columns.find((c) => c.primary) ?? columns[0]).name)!)
  const [[{ total }], rows] = await Promise.all([
    db.select({ total: count() }).from(table).where(where),
    db
      .select()
      .from(table)
      .where(where)
      .orderBy(order)
      .limit(DEV_PAGE_SIZE)
      .offset((page - 1) * DEV_PAGE_SIZE),
  ])
  const keys = Object.entries(getTableColumns(table) as Record<string, PgColumn>)
  const records = rows.map((r) =>
    Object.fromEntries(keys.map(([key, c]) => [c.name, (r as Record<string, unknown>)[key]])),
  )

  // Nhãn dễ đọc cho khoá ngoại: mỗi cột FK một truy vấn theo các giá trị có trên trang.
  const labels = new Map<string, Map<string, string>>()
  const arrayText = new Map<unknown, string>()
  for (const c of open) {
    if (!c.ref) continue
    const parent = byName(tables.get(c.ref.table)!)
    const labelColumn = LABEL_COLUMNS.map((n) => parent.get(n)).find(Boolean)
    const values = [...new Set(records.map((r) => r[c.name]).filter((v) => v !== null))]
    if (!labelColumn || !values.length) continue
    const key = parent.get(c.ref.column)!
    const found = await db
      .select({ key, label: labelColumn })
      .from(tables.get(c.ref.table)!)
      .where(inArray(key, values))
    labels.set(c.name, new Map(found.map((f) => [String(f.key), toText(f.label)])))
  }

  // Cột giữ mã dòng bảng khác mà không khai khoá ngoại (người thực hiện, danh sách người nhận…): vẫn hiện tên.
  for (const c of open) {
    if (c.ref || c.primary || !c.type.startsWith('uuid')) continue
    const target = devLooseTarget(name, c.name)
    const parent = target ? tables.get(target) : undefined
    if (!parent) continue
    const labelColumn = LABEL_COLUMNS.map((n) => byName(parent).get(n)).find(Boolean)
    const ids = [...new Set(records.flatMap((r) => [r[c.name]].flat()).filter(Boolean))] as string[]
    if (!labelColumn || !ids.length) continue
    const key = byName(parent).get('id')!
    const found = await db.select({ key, label: labelColumn }).from(parent).where(inArray(key, ids))
    const names = new Map(found.map((f) => [String(f.key), toText(f.label)]))
    if (!c.type.endsWith('[]')) labels.set(c.name, names)
    else
      for (const r of records)
        arrayText.set(
          r[c.name],
          [r[c.name]]
            .flat()
            .map((id) => names.get(String(id)) || id)
            .join(', '),
        )
  }

  const cells = records.map((r) =>
    columns.map((c): DevCell => {
      if (c.secret) return { text: r[c.name] ? '••••' : '', raw: '' }
      const source = r[c.name]
      const raw =
        source === null || source === undefined
          ? ''
          : source instanceof Date
            ? source.toISOString()
            : typeof source === 'object'
              ? JSON.stringify(source)
              : String(source)
      const value = toText(r[c.name])
      if (!value) return { text: value, raw }
      if (!c.ref) return { text: arrayText.get(source) || labels.get(c.name)?.get(value) || value, raw }
      return { text: labels.get(c.name)?.get(value) || value, raw, ref: { ...c.ref, value } }
    }),
  )
  const readOnly = isReadOnlyTable(name) || !columns.some((c) => c.primary)
  return {
    choices: readOnly ? {} : await choicesOf(db, name, columns),
    columns,
    rows: cells,
    total,
    page,
    pageCount: Math.max(1, Math.ceil(total / DEV_PAGE_SIZE)),
    readOnly,
    sensitive: isSensitiveTable(name),
  }
}

const write = z.object({
  table: z.string(),
  /** Giá trị các cột khoá chính; trống khi thêm dòng. */
  key: z.record(z.string(), z.string()).default({}),
  values: z.record(z.string(), z.string()).default({}),
  reason: z.string().trim().max(500).default(''),
  override: z.boolean().default(false),
})

/** Kiểm quyền, bảng chỉ đọc và cổng ghi đè của bảng nhạy cảm cho mọi thao tác ghi. */
function prepareWrite(ctx: AccessContext, raw: unknown) {
  const data = write.parse(raw)
  const { columns, incoming } = devTableSchema(ctx, data.table)
  if (isReadOnlyTable(data.table)) throw new ValidationError('Bảng này chỉ đọc')
  if (isSensitiveTable(data.table) && !(data.override && data.reason))
    throw new ValidationError('Bảng tiền và sổ: cần bật "Ghi đè" và nhập lý do')
  const table = tables.get(data.table)!
  return { ...data, table, name: data.table, columns, incoming, pg: byName(table) }
}
type Prepared = ReturnType<typeof prepareWrite>

/** Đổi chuỗi nhập thành giá trị đúng kiểu cột; khoá trả về là tên thuộc tính Drizzle. */
function toRecord(p: Prepared, values: Record<string, string>) {
  const property = new Map(
    Object.entries(getTableColumns(p.table) as Record<string, PgColumn>).map(([key, c]) => [c.name, key]),
  )
  return Object.fromEntries(
    Object.entries(values).map(([name, text]) => {
      const meta = p.columns.find((c) => c.name === name)
      if (!meta?.editable) throw new ValidationError(`Không sửa được cột ${name}`)
      const column = p.pg.get(name)!
      const invalid = () => new ValidationError(`Giá trị không hợp lệ ở cột ${name}`)
      let value: unknown = text
      if (text === '') value = column.notNull && column.dataType === 'string' ? '' : null
      else if (column.dataType === 'number') value = Number(text)
      else if (column.dataType === 'boolean') value = text === 'true'
      else if (column.dataType === 'date') value = new Date(text)
      else if (column.dataType === 'json' || column.dataType === 'array') {
        try {
          value = JSON.parse(text)
        } catch {
          throw invalid()
        }
      }
      if (Number.isNaN(value) || (value instanceof Date && Number.isNaN(value.getTime()))) throw invalid()
      return [property.get(name)!, value]
    }),
  )
}

function whereKey(p: Prepared) {
  const primary = p.columns.filter((c) => c.primary)
  if (!primary.length || primary.some((c) => !p.key[c.name])) throw new ValidationError('Thiếu khoá của dòng')
  return and(...primary.map((c) => eq(sql`${p.pg.get(c.name)!}::text`, p.key[c.name])))!
}

/** Bỏ cột bí mật trước khi ghi nhật ký. */
const forAudit = (p: Prepared, row: Record<string, unknown>) =>
  Object.fromEntries(
    Object.entries(getTableColumns(p.table) as Record<string, PgColumn>)
      .filter(([, c]) => !isSecretColumn(c.name))
      .map(([key, c]) => [c.name, row[key]]),
  )

const uuid = z.uuid()

async function audit(
  db: Pick<DB, 'insert'>,
  ctx: AccessContext,
  p: Prepared,
  action: 'create' | 'update' | 'delete',
  before: Record<string, unknown> | null,
  after: Record<string, unknown> | null,
) {
  const id = (after ?? before)?.id
  const verb = { create: 'Thêm', update: 'Sửa', delete: 'Xoá' }[action]
  await recordAudit(db, ctx, {
    action,
    entity: `dev:${p.name}`,
    entityId: uuid.safeParse(id).success ? (id as string) : undefined,
    summary: `${verb} dòng ${p.name}${p.reason ? `: ${p.reason}` : ''}`,
    before: before ? forAudit(p, before) : undefined,
    after: after ? forAudit(p, after) : undefined,
  })
}

/** Lỗi ràng buộc của Postgres thành thông báo đọc được. */
async function guard<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work()
  } catch (error) {
    const cause = (error as { cause?: { code?: string; message?: string } }).cause
    if (cause?.code?.startsWith('22') || cause?.code?.startsWith('23'))
      throw new ValidationError(`Database từ chối: ${cause.message}`)
    throw error
  }
}

export async function insertDevRow(db: DB, ctx: AccessContext, raw: unknown): Promise<void> {
  const p = prepareWrite(ctx, raw)
  const record = toRecord(p, Object.fromEntries(Object.entries(p.values).filter(([, v]) => v !== '')))
  await guard(() =>
    db.transaction(async (tx) => {
      const [row] = await tx.insert(p.table).values(record).returning()
      await audit(tx, ctx, p, 'create', null, row as Record<string, unknown>)
    }),
  )
}

export async function updateDevRow(db: DB, ctx: AccessContext, raw: unknown): Promise<void> {
  const p = prepareWrite(ctx, raw)
  const record = toRecord(p, p.values)
  if (!Object.keys(record).length) return
  if ('updatedAt' in getTableColumns(p.table)) record.updatedAt = new Date()
  const where = whereKey(p)
  await guard(() =>
    db.transaction(async (tx) => {
      const [before] = await tx.select().from(p.table).where(where)
      if (!before) throw new NotFoundError()
      const [after] = await tx.update(p.table).set(record).where(where).returning()
      await audit(tx, ctx, p, 'update', before, after as Record<string, unknown>)
    }),
  )
}

/**
 * Xoá mềm khi bảng có `deleted_at` hoặc `is_active`. Còn lại xoá hẳn, nhưng từ chối khi có dòng khác trỏ tới:
 * khoá ngoại `cascade` sẽ xoá lây mà không hỏi.
 */
export async function deleteDevRow(db: DB, ctx: AccessContext, raw: unknown): Promise<void> {
  const p = prepareWrite(ctx, raw)
  const where = whereKey(p)
  const soft = p.pg.has('deleted_at') ? { deletedAt: new Date() } : p.pg.has('is_active') ? { isActive: false } : null
  await guard(() =>
    db.transaction(async (tx) => {
      const [before] = await tx.select().from(p.table).where(where)
      if (!before) throw new NotFoundError()
      if (soft) {
        const [after] = await tx.update(p.table).set(soft).where(where).returning()
        await audit(tx, ctx, p, 'delete', before, after as Record<string, unknown>)
        return
      }
      const row = forAudit(p, before as Record<string, unknown>)
      const used: string[] = []
      for (const ref of p.incoming) {
        const value = row[ref.target]
        if (value === null || value === undefined) continue
        const child = tables.get(ref.table)!
        const [{ n }] = await tx
          .select({ n: count() })
          .from(child)
          .where(eq(sql`${byName(child).get(ref.column)!}::text`, String(value)))
        if (n) used.push(`${ref.table} (${n})`)
      }
      if (used.length) throw new ValidationError(`Còn dòng đang trỏ tới: ${used.join(', ')}`)
      await tx.delete(p.table).where(where)
      await audit(tx, ctx, p, 'delete', before, null)
    }),
  )
}
