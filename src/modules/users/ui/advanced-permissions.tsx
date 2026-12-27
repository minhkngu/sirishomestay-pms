'use client'

import { useState } from 'react'
import { NAV_ITEMS, NAV_SECTION_LABELS, NAV_SECTION_ORDER } from '@/components/app-shell/nav'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { Permission } from '@/domain/access'
import { compileRole, financeCashOverride } from '@/domain/table-rules'
import { cn } from '@/lib/utils'
import {
  deriveRule,
  describeRows,
  evaluateTable,
  FIELD_LEVEL_LABELS,
  TABLE_LEVEL_LABELS,
  TABLES,
  type FieldLevel,
  type Subject,
  type TableLevel,
  type TableSpec,
} from '../domain/advanced-permissions'
import type { RoleRow } from '../server/roles/service'
import type { SavedRules } from '../server/table-permissions/service'
import type { UserRow } from '../server/users/queries'
import { SandboxEnterButton } from './sandbox-enter-button'
import { TableRuleForm } from './table-rule-form'

const TONE: Record<TableLevel | FieldLevel, string> = {
  none: 'bg-muted text-muted-foreground',
  hidden: 'bg-muted text-muted-foreground',
  view: 'bg-amber-50 text-amber-800',
  edit: 'bg-emerald-50 text-emerald-800',
  manage: 'bg-primary text-primary-foreground',
}

const navOf = (key: string) => NAV_ITEMS.find((i) => i.id === key)!

const groups = NAV_SECTION_ORDER.map((section) => ({
  section,
  tables: TABLES.filter((t) => navOf(t.key).section === section),
})).filter((g) => g.tables.length > 0)

type Props = {
  users: UserRow[]
  roles: RoleRow[]
  facilityCount: number
  /** Id tài khoản có hồ sơ nhân viên: quyết định các trang "của tôi". */
  employeeUserIds: string[]
  currentUserId: string
  canSandbox: boolean
  /** Quy tắc đã lưu theo `roleId:tableKey`. */
  rules: SavedRules
}

export function AdvancedPermissions({
  users,
  roles,
  facilityCount,
  employeeUserIds,
  currentUserId,
  canSandbox,
  rules,
}: Props) {
  const active = users.filter((u) => u.isActive)
  // Quyền hiệu lực của nhân viên: quyền cấp riêng cộng từng vai trò sau khi áp quy tắc đã lưu.
  const userSubject = (u: UserRow): Subject => {
    const sources = roles
      .filter((r) => u.roleIds.includes(r.id))
      .map((r) => ({
        permissions: r.permissions as string[],
        rules: TABLES.flatMap((t) => {
          const rule = rules[`${r.id}:${t.key}`]
          return rule ? [{ ...rule, tableKey: t.key }] : []
        }),
      }))
    return {
      isAdmin: u.isAdmin,
      permissions: [...new Set([...u.ownPermissions, ...sources.flatMap(compileRole)])] as Permission[],
      financeCash: financeCashOverride(u.ownPermissions, sources),
      facilityIds: u.facilityIds,
      allFacilities: u.allFacilities,
      facilityCount,
      hasEmployee: employeeUserIds.includes(u.id),
    }
  }
  // Vai trò không gắn cơ sở và không phải một người: phạm vi dòng tính theo từng nhân viên.
  const roleSubject = (r: RoleRow): Subject => ({
    isAdmin: r.isSystem,
    permissions: r.permissions as Permission[],
    facilityIds: [],
    allFacilities: false,
    facilityCount,
    hasEmployee: true,
  })

  const [mode, setMode] = useState<'role' | 'user'>('role')
  const [layout, setLayout] = useState<'detail' | 'matrix'>('detail')
  const [roleId, setRoleId] = useState(roles[0]?.id ?? '')
  const [userId, setUserId] = useState(active[0]?.id ?? '')
  const [tableKey, setTableKey] = useState('payment_requests')

  const columns =
    mode === 'role'
      ? roles.map((r) => ({ id: r.id, name: r.name, subject: roleSubject(r) }))
      : active.map((u) => ({ id: u.id, name: u.fullName, subject: userSubject(u) }))
  const levelOf = (columnId: string, t: TableSpec, subject: Subject) =>
    (mode === 'role' ? rules[`${columnId}:${t.key}`]?.tableAccess : undefined) ?? evaluateTable(t, subject).level
  const selected = columns.find((c) => c.id === (mode === 'role' ? roleId : userId)) ?? columns[0]
  const table = TABLES.find((t) => t.key === tableKey)!
  const role = roles.find((r) => r.id === selected?.id)
  const members = role ? active.filter((u) => u.roleIds.includes(role.id)) : []

  const toggle = (on: boolean) => cn(buttonVariants({ variant: on ? 'default' : 'outline', size: 'sm' }))

  return (
    <div className="space-y-3">
      <p className="text-[13px] text-muted-foreground">
        Sửa và lưu quy tắc theo vai trò. Quy tắc đã lưu có hiệu lực ngay; ô bị khoá chưa được áp dụng.
      </p>
      <div className="flex flex-wrap items-center gap-2" data-filters>
        <div className="flex gap-1">
          <button type="button" className={toggle(mode === 'role')} onClick={() => setMode('role')}>
            Theo vai trò
          </button>
          <button type="button" className={toggle(mode === 'user')} onClick={() => setMode('user')}>
            Theo nhân viên
          </button>
        </div>
        <div className="flex gap-1">
          <button type="button" className={toggle(layout === 'detail')} onClick={() => setLayout('detail')}>
            Chi tiết
          </button>
          <button type="button" className={toggle(layout === 'matrix')} onClick={() => setLayout('matrix')}>
            Ma trận
          </button>
        </div>
        {layout === 'detail' && selected && (
          <Select
            value={selected.id}
            onValueChange={(v) => (mode === 'role' ? setRoleId : setUserId)(v as string)}
            items={columns.map((c) => ({ value: c.id, label: c.name }))}
          >
            <SelectTrigger aria-label={mode === 'role' ? 'Vai trò' : 'Nhân viên'} className="min-w-52">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {columns.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {layout === 'detail' && role && mode === 'role' && (
          <span className="text-[13px] text-muted-foreground">Thành viên đang hoạt động: {members.length} người</span>
        )}
        {layout === 'detail' && canSandbox && mode === 'user' && selected && selected.id !== currentUserId && (
          <SandboxEnterButton targetUserId={selected.id} className={buttonVariants({ variant: 'outline' })} />
        )}
      </div>

      {!selected ? (
        <p className="text-sm text-muted-foreground">Chưa có dữ liệu.</p>
      ) : layout === 'matrix' ? (
        <Matrix
          columns={columns}
          byRole={mode === 'role'}
          levelOf={levelOf}
          onPick={(id, key) => {
            if (mode === 'role') setRoleId(id)
            else setUserId(id)
            setTableKey(key)
            setLayout('detail')
          }}
        />
      ) : (
        <div className="grid gap-3 lg:grid-cols-[18rem_1fr]">
          <nav aria-label="Danh sách bảng" className="rounded-2xl border border-border/80 bg-card p-2">
            {groups.map((g) => (
              <div key={g.section} className="pb-2">
                <p className="px-2 py-1 text-xs font-medium text-muted-foreground">{NAV_SECTION_LABELS[g.section]}</p>
                {g.tables.map((t) => {
                  const level = levelOf(selected.id, t, selected.subject)
                  return (
                    <button
                      key={t.key}
                      type="button"
                      aria-current={t.key === tableKey}
                      onClick={() => setTableKey(t.key)}
                      className={cn(
                        'flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-[13px]',
                        t.key === tableKey ? 'bg-muted font-medium' : 'hover:bg-muted/60',
                      )}
                    >
                      <span>{navOf(t.key).label}</span>
                      <Badge className={TONE[level]}>{TABLE_LEVEL_LABELS[level]}</Badge>
                    </button>
                  )
                })}
              </div>
            ))}
          </nav>
          {mode === 'role' && role && !role.isSystem ? (
            <section className="space-y-3 rounded-2xl border border-border/80 bg-card p-4">
              <h2 className="text-base font-semibold">{navOf(table.key).label}</h2>
              {table.note && <p className="text-[13px] text-muted-foreground">{table.note}</p>}
              <TableRuleForm
                key={`${role.id}:${table.key}:${JSON.stringify(rules[`${role.id}:${table.key}`])}`}
                roleId={role.id}
                table={table}
                saved={!!rules[`${role.id}:${table.key}`]}
                initial={rules[`${role.id}:${table.key}`] ?? deriveRule(table, selected.subject)}
              />
            </section>
          ) : (
            <Detail table={table} subject={selected.subject} byRole={mode === 'role'} />
          )}
        </div>
      )}
    </div>
  )
}

function Detail({ table, subject, byRole }: { table: TableSpec; subject: Subject; byRole: boolean }) {
  const access = evaluateTable(table, subject)
  const nav = navOf(table.key)
  const yes = (v: boolean) => (v ? 'Có' : 'Không')
  const facilityBound = table.rows === 'facility' || table.rows === 'shared'
  return (
    <section className="space-y-4 rounded-2xl border border-border/80 bg-card p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-base font-semibold">{nav.label}</h2>
        <span className="text-xs text-muted-foreground">{nav.href}</span>
        <Badge className={TONE[access.level]}>{TABLE_LEVEL_LABELS[access.level]}</Badge>
      </div>
      {table.note && <p className="text-[13px] text-muted-foreground">{table.note}</p>}
      <div className="space-y-1 text-[13px]">
        <h3 className="font-medium">Quyền dòng</h3>
        <p>Phạm vi: {byRole && facilityBound ? 'Theo cơ sở gán cho từng nhân viên' : describeRows(table, subject)}</p>
        <p>Thêm dòng: {yes(access.canAdd)}</p>
        <p>Xoá dòng: {access.canDelete === null ? 'Chưa có quyền riêng' : yes(access.canDelete)}</p>
      </div>
      <div>
        <h3 className="text-[13px] font-medium">Quyền cột chức năng</h3>
        <div>
          {table.fields.map((f) => (
            <div
              key={f.key}
              className="border-t border-border/60 first:border-t-0 flex items-center justify-between gap-3 py-2 text-[13px]"
            >
              <span>{f.label}</span>
              <Badge className={TONE[access.fields[f.key]]}>{FIELD_LEVEL_LABELS[access.fields[f.key]]}</Badge>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

function Matrix({
  columns,
  byRole,
  levelOf,
  onPick,
}: {
  columns: { id: string; name: string; subject: Subject }[]
  byRole: boolean
  levelOf: (columnId: string, table: TableSpec, subject: Subject) => TableLevel
  onPick: (columnId: string, tableKey: string) => void
}) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-border/80 bg-card">
      <table data-no-share className="w-full text-[13px]">
        <thead className="border-b border-border/70 text-left">
          <tr>
            <th className="sticky left-0 bg-card px-3.5 py-2.5 font-medium text-muted-foreground">Bảng</th>
            {columns.map((c) => (
              <th key={c.id} className="px-3 py-2.5 font-medium whitespace-nowrap text-muted-foreground">
                {c.name}
                {!byRole && (
                  <span className="block text-xs font-normal">
                    {c.subject.isAdmin || c.subject.allFacilities
                      ? 'Tất cả cơ sở'
                      : `${c.subject.facilityIds.length} cơ sở`}
                  </span>
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {TABLES.map((t) => (
            <tr key={t.key} className="border-t border-border/60">
              <th className="sticky left-0 bg-card px-3.5 py-2 text-left font-medium whitespace-nowrap">
                {navOf(t.key).label}
              </th>
              {columns.map((c) => {
                const level = levelOf(c.id, t, c.subject)
                return (
                  <td key={c.id} className="px-3 py-2">
                    <button type="button" onClick={() => onPick(c.id, t.key)}>
                      <Badge className={TONE[level]}>{TABLE_LEVEL_LABELS[level]}</Badge>
                    </button>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
