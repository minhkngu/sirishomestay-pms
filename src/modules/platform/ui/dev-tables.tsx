import Link from 'next/link'
import { NAV_ITEMS, NAV_SECTION_LABELS, NAV_SECTION_ORDER } from '@/components/app-shell/nav'
import { OptionSelect } from '@/components/option-select'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { DevRowEditor } from './dev-row-editor'
import {
  DEV_DB_CLUSTERS,
  DEV_MENU_TABLES,
  devColumnLabel,
  devColumnTypeTag,
  devLinkNote,
  devTableLabel,
  devValueBadge,
  isNumericColumn,
  type BadgeStyle,
} from '../domain/dev-tables'
import type { DevChoices, DevColumn, DevRef, readDevTable } from '../server/dev-tables/service'

export type DevQuery = {
  mode: 'menu' | 'db' | 'cluster'
  tab: 'data' | 'relations'
  table: string
  q: string
  col: string
  val: string
  /** Tên cột đang ẩn, cách nhau bằng dấu phẩy. */
  hide: string
}

const href = (query: Partial<DevQuery> & { page?: number }) =>
  `/dev/tables?${new URLSearchParams(
    Object.entries(query)
      .filter(([, v]) => v)
      .map(([k, v]) => [k, String(v)]),
  )}`

const tabClass = (on: boolean) => cn(buttonVariants({ variant: on ? 'default' : 'outline', size: 'sm' }))

const PILL_TONE: Record<BadgeStyle['tone'], string> = {
  muted: 'bg-muted text-muted-foreground',
  amber: 'bg-amber-50 text-amber-800 border border-amber-200/80',
  emerald: 'bg-emerald-50 text-emerald-800 border border-emerald-200/80',
  blue: 'bg-sky-50 text-sky-800 border border-sky-200/80',
  rose: 'bg-rose-50 text-rose-800 border border-rose-200/80',
}

const NAV_LABEL_BY_ID = new Map(NAV_ITEMS.map((item) => [item.id, item.label]))

export function DevTables({
  query,
  names,
  data,
  incoming,
  valueLabels,
}: {
  query: DevQuery
  names: string[]
  data: Awaited<ReturnType<typeof readDevTable>>
  incoming: DevRef[]
  /** Tên tiếng Việt của giá trị mã, khoá `bảng.cột`. */
  valueLabels: Record<string, Record<string, string>>
}) {
  const { mode, tab, table, q, col, val, hide } = query
  const hidden = new Set(hide.split(',').filter(Boolean))
  const toggleHidden = (name: string) =>
    href({
      ...query,
      hide: (hidden.has(name) ? [...hidden].filter((n) => n !== name) : [...hidden, name]).join(','),
    })
  // Ô mã giá trị chọn theo tên tiếng Việt; ô liên kết lấy danh sách từ database.
  const choices: DevChoices = { ...data.choices }
  for (const c of data.columns) {
    const labels = valueLabels[`${table}.${c.name}`]
    if (labels && c.type === 'text')
      choices[c.name] = Object.entries(labels).map(([value, label]) => ({ value, label }))
  }
  const item = (name: string) => {
    const label = devTableLabel(name)
    const active = name === table
    return (
      <Link
        key={name}
        prefetch={false}
        href={href({ mode, tab, table: name })}
        aria-current={active ? 'page' : undefined}
        className={cn(
          'block rounded-lg px-2.5 py-1.5 transition-colors',
          active ? 'bg-primary/10 text-primary font-medium' : 'hover:bg-muted/60',
        )}
      >
        <div className="truncate text-[13px] leading-snug">{label}</div>
        {label !== name && <div className="truncate font-mono text-[10px] text-muted-foreground">{name}</div>}
      </Link>
    )
  }
  const activeLabel = devTableLabel(table)
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Link prefetch={false} href={href({ mode: 'menu', tab, table })} className={tabClass(mode === 'menu')}>
          Theo menu
        </Link>
        <Link prefetch={false} href={href({ mode: 'db', tab, table })} className={tabClass(mode === 'db')}>
          Tất cả bảng ({names.length})
        </Link>
        <Link prefetch={false} href={href({ mode: 'cluster', tab, table })} className={tabClass(mode === 'cluster')}>
          Cụm DB
        </Link>
        <span className="mx-1 h-4 w-px bg-border" />
        <Link prefetch={false} href={href({ mode, tab: 'data', table })} className={tabClass(tab === 'data')}>
          Bảng dữ liệu
        </Link>
        <Link prefetch={false} href={href({ mode, tab: 'relations', table })} className={tabClass(tab === 'relations')}>
          Quan hệ (FK)
        </Link>
      </div>
      <div className="grid gap-3 lg:grid-cols-[16.5rem_1fr]">
        <nav
          aria-label="Danh sách bảng"
          className="max-h-[72vh] space-y-0.5 overflow-y-auto rounded-2xl border border-border/80 bg-card p-2"
        >
          {mode === 'db'
            ? names.map(item)
            : mode === 'cluster'
              ? DEV_DB_CLUSTERS.map((cluster) => (
                  <div key={cluster.label} className="pb-2">
                    <p className="px-2 py-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                      {cluster.label}
                    </p>
                    {cluster.tables.filter((t) => names.includes(t)).map(item)}
                  </div>
                ))
              : NAV_SECTION_ORDER.map((section) => {
                  const menus = NAV_ITEMS.filter((n) => n.section === section && DEV_MENU_TABLES[n.id])
                  if (!menus.length) return null
                  return (
                    <div key={section} className="pb-2">
                      <p className="px-2 py-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                        {NAV_SECTION_LABELS[section]}
                      </p>
                      {menus.map((menu) => (
                        <div key={menu.id} className="space-y-0.5 pb-1">
                          <p className="px-2 pt-1 text-xs font-medium text-muted-foreground">{menu.label}</p>
                          {DEV_MENU_TABLES[menu.id].map(item)}
                        </div>
                      ))}
                    </div>
                  )
                })}
        </nav>
        <section className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold">{activeLabel}</h2>
              <span className="rounded-md bg-muted px-2 py-0.5 font-mono text-xs text-muted-foreground">{table}</span>
              {data.sensitive && (
                <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs text-amber-800">
                  Bảng tài chính · cần ghi đè
                </span>
              )}
              {data.readOnly && (
                <span className="rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground">Chỉ đọc</span>
              )}
            </div>
            {tab === 'data' && !data.readOnly && (
              <DevRowEditor
                key={table}
                table={table}
                columns={data.columns}
                sensitive={data.sensitive}
                choices={choices}
              />
            )}
          </div>
          {tab === 'relations' ? (
            <Relations mode={mode} columns={data.columns} incoming={incoming} />
          ) : (
            <>
              <form key={`${table}|${q}|${col}|${val}`} action="/dev/tables" className="flex flex-wrap gap-2">
                <input type="hidden" name="mode" value={mode} />
                <input type="hidden" name="table" value={table} />
                {hide && <input type="hidden" name="hide" value={hide} />}
                <Input name="q" defaultValue={q} placeholder="Tìm trong mọi cột" aria-label="Tìm" className="w-56" />
                <OptionSelect
                  name="col"
                  ariaLabel="Cột lọc"
                  defaultValue={col}
                  className="w-56"
                  options={[
                    { value: '', label: 'Lọc theo cột…' },
                    ...data.columns
                      .filter((c) => !c.secret)
                      .map((c) => {
                        const label = devColumnLabel(c.name)
                        return { value: c.name, label: label === c.name ? c.name : `${label} (${c.name})` }
                      }),
                  ]}
                />
                <Input name="val" defaultValue={val} placeholder="Giá trị" aria-label="Giá trị lọc" className="w-48" />
                <Button type="submit">Lọc</Button>
              </form>
              <details className="text-xs">
                <summary className="cursor-pointer text-muted-foreground">
                  Ẩn / hiện cột{hidden.size > 0 && ` (đang ẩn ${hidden.size})`}
                </summary>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {data.columns.map((c) => (
                    <Link
                      key={c.name}
                      prefetch={false}
                      scroll={false}
                      href={toggleHidden(c.name)}
                      aria-pressed={!hidden.has(c.name)}
                      className={cn(
                        'rounded-md border border-border/70 px-2 py-1',
                        hidden.has(c.name) ? 'text-muted-foreground line-through' : 'bg-card',
                      )}
                    >
                      {devColumnLabel(c.name)}
                    </Link>
                  ))}
                </div>
              </details>
              <Grid data={data} mode={mode} table={table} valueLabels={valueLabels} hidden={hidden} choices={choices} />
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span className="tabular-nums">
                  {data.total} dòng · trang {data.page}/{data.pageCount}
                </span>
                <div className="flex gap-2">
                  {data.page > 1 && (
                    <Link prefetch={false} href={href({ ...query, page: data.page - 1 })} className={tabClass(false)}>
                      Trước
                    </Link>
                  )}
                  {data.page < data.pageCount && (
                    <Link prefetch={false} href={href({ ...query, page: data.page + 1 })} className={tabClass(false)}>
                      Sau
                    </Link>
                  )}
                </div>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  )
}

function Grid({
  data,
  mode,
  table,
  valueLabels,
  hidden,
  choices,
}: {
  hidden: Set<string>
  choices: DevChoices
  data: Awaited<ReturnType<typeof readDevTable>>
  mode: DevQuery['mode']
  table: string
  valueLabels: Record<string, Record<string, string>>
}) {
  const rowOffset = (data.page - 1) * 50
  return (
    <div className="max-h-[65vh] overflow-auto rounded-2xl border border-border/80 bg-card shadow-xs">
      <table data-no-share className="w-full border-collapse text-xs">
        <thead className="sticky top-0 z-10 bg-muted/60 text-left backdrop-blur-xs">
          <tr>
            <th className="sticky left-0 z-20 w-10 border-r border-b border-border/70 bg-muted/80 px-2 py-2 text-center font-medium text-muted-foreground">
              #
            </th>
            {!data.readOnly && (
              <th className="border-r border-b border-border/70 px-2 py-2 font-medium text-muted-foreground">Sửa</th>
            )}
            {data.columns
              .filter((c) => !hidden.has(c.name))
              .map((c) => {
                const label = devColumnLabel(c.name)
                const tag = devColumnTypeTag(c.type, Boolean(c.ref))
                const link = devLinkNote(table, c)
                return (
                  <th
                    key={c.name}
                    title={`${label} (${c.name} · ${c.type})`}
                    className="border-r border-b border-border/70 px-3 py-2 align-top whitespace-nowrap last:border-r-0"
                  >
                    <div className="flex items-center gap-1.5 font-medium text-foreground">
                      <span
                        title={tag.title}
                        className="inline-flex h-4 min-w-4 items-center justify-center rounded bg-background/80 px-1 font-mono text-[10px] text-muted-foreground"
                      >
                        {tag.icon}
                      </span>
                      <span>{label}</span>
                    </div>
                    {label !== c.name && (
                      <div className="mt-0.5 font-mono text-[10px] font-normal text-muted-foreground">{c.name}</div>
                    )}
                    {link && <div className="mt-0.5 text-[10px] font-normal text-primary">{link}</div>}
                  </th>
                )
              })}
          </tr>
        </thead>
        <tbody>
          {data.rows.map((row, i) => (
            <tr
              key={i}
              className="border-b border-border/50 transition-colors odd:bg-card even:bg-muted/15 hover:bg-primary/5"
            >
              <td className="sticky left-0 z-10 border-r border-border/50 bg-inherit px-2 py-1.5 text-center font-mono text-[11px] text-muted-foreground tabular-nums">
                {rowOffset + i + 1}
              </td>
              {!data.readOnly && (
                <td className="border-r border-border/50 px-1 py-1">
                  <DevRowEditor
                    // Đổi bảng hay đổi dòng thì dựng lại, không giữ ô nhập của dòng cũ.
                    key={`${table}|${row.map((c) => c.raw).join('|')}`}
                    table={table}
                    columns={data.columns}
                    row={row.map((c) => c.raw)}
                    sensitive={data.sensitive}
                    choices={choices}
                  />
                </td>
              )}
              {row.map((cell, j) => {
                const col = data.columns[j]
                if (hidden.has(col.name)) return null
                return (
                  <td
                    key={j}
                    title={cell.ref?.value ?? cell.text}
                    className={cn(
                      'max-w-72 truncate border-r border-border/50 px-3 py-1.5 last:border-r-0',
                      isNumericColumn(col.type) && !cell.ref && 'text-right tabular-nums',
                    )}
                  >
                    <CellView col={col} cell={cell} mode={mode} labels={valueLabels[`${table}.${col.name}`]} />
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {data.rows.length === 0 && <p className="p-4 text-sm text-muted-foreground">Không có dòng nào.</p>}
    </div>
  )
}

function CellView({
  col,
  cell,
  mode,
  labels,
}: {
  col: DevColumn
  cell: Awaited<ReturnType<typeof readDevTable>>['rows'][number][number]
  mode: DevQuery['mode']
  labels?: Record<string, string>
}) {
  if (cell.ref) {
    return (
      <Link
        prefetch={false}
        className="inline-flex max-w-full items-center truncate rounded-md bg-primary/10 px-2 py-0.5 font-medium text-primary hover:bg-primary/15"
        href={href({ mode, table: cell.ref.table, col: cell.ref.column, val: cell.ref.value })}
      >
        {cell.text}
      </Link>
    )
  }
  if (!cell.text) return <span className="text-muted-foreground">—</span>
  if (col.type === 'boolean') {
    const yes = cell.text === 'true'
    return (
      <span
        className={cn(
          'inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium',
          yes ? 'border border-emerald-200/80 bg-emerald-50 text-emerald-800' : 'bg-muted text-muted-foreground',
        )}
      >
        {yes ? '✓ Có' : '— Không'}
      </span>
    )
  }
  if (col.name === 'table_key') {
    const menuLabel = NAV_LABEL_BY_ID.get(cell.text)
    if (menuLabel) {
      return (
        <span className="inline-flex items-center gap-1.5">
          <span className="font-medium text-foreground">{menuLabel}</span>
          <span className="font-mono text-[10px] text-muted-foreground">{cell.text}</span>
        </span>
      )
    }
  }
  const badge = devValueBadge(col.name, cell.text)
  const label = labels?.[cell.text]
  if (badge) {
    return (
      <span
        className={cn('inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium', PILL_TONE[badge.tone])}
      >
        {label ?? badge.label}
      </span>
    )
  }
  return <>{label ?? cell.text}</>
}

function Relations({ mode, columns, incoming }: { mode: DevQuery['mode']; columns: DevColumn[]; incoming: DevRef[] }) {
  const to = (table: string) => (
    <Link
      prefetch={false}
      className="font-medium text-primary underline underline-offset-2"
      href={href({ mode, tab: 'relations', table })}
    >
      {devTableLabel(table)} <span className="font-mono text-xs text-muted-foreground">({table})</span>
    </Link>
  )
  return (
    <div className="space-y-4 rounded-2xl border border-border/80 bg-card p-4 text-[13px]">
      <div>
        <h3 className="mb-2 font-medium">Danh sách cột ({columns.length})</h3>
        {columns.map((c) => {
          const label = devColumnLabel(c.name)
          const tag = devColumnTypeTag(c.type, Boolean(c.ref))
          return (
            <div
              key={c.name}
              className="flex flex-wrap items-center gap-x-2.5 gap-y-1 border-t border-border/60 py-1.5 first:border-t-0"
            >
              <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                {tag.icon}
              </span>
              <span className="font-medium">{label}</span>
              {label !== c.name && <span className="font-mono text-xs text-muted-foreground">({c.name})</span>}
              <span className="text-xs text-muted-foreground">{c.type}</span>
              {c.primary && (
                <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[11px] text-primary">khoá chính</span>
              )}
              {c.notNull && <span className="text-xs text-muted-foreground">bắt buộc</span>}
              {c.secret && (
                <span className="rounded bg-rose-50 px-1.5 py-0.5 text-[11px] text-rose-700">ẩn giá trị</span>
              )}
              {c.ref && (
                <span>
                  → {to(c.ref.table)}.<span className="font-mono text-xs">{c.ref.column}</span>
                </span>
              )}
            </div>
          )
        })}
      </div>
      <div>
        <h3 className="mb-2 font-medium">Được bảng khác trỏ tới ({incoming.length})</h3>
        {incoming.length === 0 && <p className="text-xs text-muted-foreground">Chưa có bảng nào trỏ tới bảng này.</p>}
        {incoming.map((r) => (
          <div key={`${r.table}.${r.column}`} className="py-1">
            {to(r.table)}.<span className="font-mono text-xs">{r.column}</span> →{' '}
            <span className="font-mono text-xs">{r.target}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
