'use client'

import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { Button, buttonVariants } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { cn } from '@/lib/utils'
import {
  deriveRule,
  describeRows,
  evaluateTable,
  FIELD_LEVEL_LABELS,
  TABLE_LEVEL_LABELS,
  TABLES,
  type Subject,
  type TableLevel,
  type TableSpec,
} from '../domain/advanced-permissions'
import { deleteRoleAction } from '../server/roles/actions'
import type { RoleRow } from '../server/roles/service'
import type { SavedRules } from '../server/table-permissions/service'
import type { UserRow } from '../server/users/queries'
import { RoleDialog } from './role-dialog'
import { SandboxEnterButton } from './sandbox-enter-button'
import { LevelMark, navOf, OwnDot, Segmented, TABLE_GROUPS, TableNav } from './table-nav'
import { TableRuleForm } from './table-rule-form'
import { userLevel, UserRuleSection, userSubject } from './user-permission-panel'
import type { WorkflowAdmin } from '@/modules/platform'
import { TableWorkflows } from '@/modules/platform/ui'

/** Phạm vi cơ sở của một người, viết gọn. */
const scopeText = (s: Subject) => (s.isAdmin || s.allFacilities ? 'Tất cả cơ sở' : `${s.facilityIds.length} cơ sở`)

type Props = {
  /** Vai trò chọn sẵn khi mở bằng `?role=`. */
  initialRoleId?: string
  /** Mở thẳng chế độ theo nhân viên (`?mode=user&user=…`). */
  initialMode?: 'role' | 'user'
  initialUserId?: string
  users: UserRow[]
  roles: RoleRow[]
  facilityCount: number
  /** Id tài khoản có hồ sơ nhân viên: quyết định các trang "của tôi". */
  employeeUserIds: string[]
  currentUserId: string
  /** Được sửa quy tắc quyền (quản trị viên); không thì chỉ xem. */
  canEdit: boolean
  /** Được thêm, đổi tên, xoá vai trò. */
  canManageRoles: boolean
  canSandbox: boolean
  /** Quy tắc đã lưu theo `roleId:tableKey`. */
  rules: SavedRules
  /** Quy tắc chỉnh riêng theo `userId:tableKey`. */
  userRules: SavedRules
  /** Quy trình duyệt theo nút, hiện dưới từng bảng. */
  workflows?: WorkflowAdmin | null
}

export function AdvancedPermissions({
  workflows,
  initialRoleId,
  initialMode,
  initialUserId,
  userRules,
  users,
  roles,
  facilityCount,
  employeeUserIds,
  currentUserId,
  canEdit,
  canManageRoles,
  canSandbox,
  rules,
}: Props) {
  const active = users.filter((u) => u.isActive)
  // Vai trò không gắn cơ sở và không phải một người: phạm vi dòng tính theo từng nhân viên.
  const roleSubject = (r: RoleRow): Subject => ({
    isAdmin: r.isSystem,
    permissions: r.permissions,
    facilityIds: [],
    allFacilities: false,
    facilityCount,
    hasEmployee: true,
  })

  const [mode, setMode] = useState<'role' | 'user'>(initialMode ?? 'role')
  const [layout, setLayout] = useState<'detail' | 'matrix'>('detail')
  const [roleId, setRoleId] = useState(roles.find((r) => r.id === initialRoleId)?.id ?? roles[0]?.id ?? '')
  const [userId, setUserId] = useState(active.find((u) => u.id === initialUserId)?.id ?? active[0]?.id ?? '')
  const [tableKey, setTableKey] = useState('payment_requests')
  const [dialog, setDialog] = useState<RoleRow | 'new' | null>(null)
  const [deleting, setDeleting] = useState<RoleRow | null>(null)
  const [removing, startRemove] = useTransition()
  const subjectOf = (u: UserRow) => userSubject(u, facilityCount, employeeUserIds.includes(u.id))

  const columns =
    mode === 'role'
      ? roles.map((r) => ({ id: r.id, name: r.name, note: `${r.userCount} người`, subject: roleSubject(r) }))
      : active.map((u) => {
          const subject = subjectOf(u)
          return { id: u.id, name: u.fullName, note: scopeText(subject), subject }
        })
  const levelOf = (columnId: string, t: TableSpec, subject: Subject) =>
    mode === 'user'
      ? userLevel(userRules, columnId, t, subject)
      : (rules[`${columnId}:${t.key}`]?.tableAccess ?? evaluateTable(t, subject).level)
  const isOwn = (columnId: string, t: TableSpec) => mode === 'user' && !!userRules[`${columnId}:${t.key}`]
  const selected = columns.find((c) => c.id === (mode === 'role' ? roleId : userId)) ?? columns[0]
  const table = TABLES.find((t) => t.key === tableKey)!
  const role = mode === 'role' ? roles.find((r) => r.id === selected?.id) : undefined
  const members = role ? active.filter((u) => u.roleIds.includes(role.id)) : []
  const user = mode === 'user' ? active.find((u) => u.id === selected?.id) : undefined
  const ownCount = user ? TABLES.filter((t) => isOwn(user.id, t)).length : 0

  const remove = (target: RoleRow) =>
    startRemove(async () => {
      const r = await deleteRoleAction(target.id)
      if (!r.ok) {
        toast.error(r.error)
        return
      }
      toast.success('Đã xoá vai trò')
      // Chọn vai trò thường đầu tiên còn lại, khỏi rơi về trạng thái trống.
      const others = roles.filter((x) => x.id !== target.id)
      setRoleId((others.find((x) => !x.isSystem) ?? others[0])?.id ?? '')
    })

  const toolButton = 'h-9 max-md:h-11'

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented
          label="Xem theo"
          value={mode}
          onChange={setMode}
          options={[
            ['role', 'Theo vai trò'],
            ['user', 'Theo nhân viên'],
          ]}
        />
        {layout === 'detail' && selected && (
          <Select
            value={selected.id}
            onValueChange={(v) => (mode === 'role' ? setRoleId : setUserId)(v as string)}
            items={columns.map((c) => ({ value: c.id, label: `${c.name} · ${c.note}` }))}
          >
            <SelectTrigger
              aria-label={mode === 'role' ? 'Vai trò' : 'Nhân viên'}
              className="h-9 min-w-56 justify-between tabular-nums max-sm:w-full"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {columns.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  <span>{c.name}</span>
                  <span className="text-muted-foreground tabular-nums">· {c.note}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {mode === 'role' && canManageRoles && (
          <>
            <Button size="sm" className={toolButton} onClick={() => setDialog('new')}>
              Thêm vai trò
            </Button>
            {layout === 'detail' && role && !role.isSystem && (
              <>
                <Button size="sm" variant="outline" className={toolButton} onClick={() => setDialog(role)}>
                  Đổi tên
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className={toolButton}
                  disabled={removing}
                  onClick={() => setDeleting(role)}
                >
                  Xoá
                </Button>
              </>
            )}
          </>
        )}
        {layout === 'detail' && user && (
          <>
            <span className="text-[13px] text-muted-foreground tabular-nums">
              {user.roleName ?? 'Không vai trò'}
              {ownCount > 0 && ` · ${ownCount} bảng chỉnh riêng`}
            </span>
            {canSandbox && user.id !== currentUserId && (
              <SandboxEnterButton
                label="Xem thử"
                targetUserId={user.id}
                className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), toolButton)}
              />
            )}
          </>
        )}
        <div className="ml-auto">
          <Segmented
            label="Kiểu xem"
            value={layout}
            onChange={setLayout}
            options={[
              ['detail', 'Chi tiết'],
              ['matrix', 'Ma trận'],
            ]}
          />
        </div>
      </div>

      {!selected ? (
        <p className="text-sm text-muted-foreground">Chưa có dữ liệu.</p>
      ) : layout === 'matrix' ? (
        <Matrix
          columns={columns}
          byRole={mode === 'role'}
          levelOf={levelOf}
          isOwn={isOwn}
          onPick={(id, key) => {
            if (mode === 'role') setRoleId(id)
            else setUserId(id)
            setTableKey(key)
            setLayout('detail')
          }}
        />
      ) : (
        // `overflow-clip` (không phải hidden) để cột trái còn dính được khi cuộn trang.
        <div className="overflow-clip rounded-2xl border border-border/80 bg-card lg:grid lg:grid-cols-[16.5rem_minmax(0,1fr)]">
          <div className="border-border/70 max-lg:border-b lg:border-r">
            <TableNav
              tableKey={tableKey}
              onPick={setTableKey}
              levelOf={(t) => levelOf(selected.id, t, selected.subject)}
              isOwn={(t) => isOwn(selected.id, t)}
              className="lg:sticky lg:top-16 lg:max-h-[calc(100dvh-5rem)] lg:overflow-y-auto"
            />
          </div>
          <div className="min-w-0 divide-y divide-border/70">
            <div className="p-4">
              {role && canEdit && !role.isSystem ? (
                <TableRuleForm
                  key={`${role.id}:${table.key}`}
                  heading={<h2 className="text-base font-semibold">{navOf(table.key).label}</h2>}
                  owner={{ roleId: role.id }}
                  table={table}
                  saved={!!rules[`${role.id}:${table.key}`]}
                  previewUserId={canSandbox ? members.find((u) => u.id !== currentUserId && !u.isAdmin)?.id : undefined}
                  initial={rules[`${role.id}:${table.key}`] ?? deriveRule(table, selected.subject)}
                />
              ) : user && canEdit && !user.isAdmin ? (
                <UserRuleSection
                  user={user}
                  table={table}
                  subject={selected.subject}
                  roleRules={rules}
                  userRules={userRules}
                  previewUserId={canSandbox && user.id !== currentUserId ? user.id : undefined}
                />
              ) : (
                <Detail table={table} subject={selected.subject} byRole={mode === 'role'} />
              )}
            </div>
            {workflows && <TableWorkflows key={table.key} tableKey={table.key} data={workflows} />}
          </div>
        </div>
      )}

      {dialog && (
        <RoleDialog
          key={dialog === 'new' ? 'new' : dialog.id}
          role={dialog === 'new' ? undefined : dialog}
          open
          onOpenChange={(o) => !o && setDialog(null)}
          onCreated={(id) => {
            setRoleId(id)
            setLayout('detail')
          }}
        />
      )}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Xoá vai trò ${deleting?.name ?? ''}?`}
        description={
          deleting?.userCount
            ? `${deleting.userCount} người đang mang vai trò này. Gỡ vai trò khỏi họ trước khi xoá.`
            : 'Chưa ai mang vai trò này. Quy tắc quyền của vai trò cũng bị xoá.'
        }
        confirmLabel="Xoá"
        destructive
        onConfirm={() => deleting && remove(deleting)}
      />
    </div>
  )
}

function Detail({ table, subject, byRole }: { table: TableSpec; subject: Subject; byRole: boolean }) {
  const access = evaluateTable(table, subject)
  const yes = (v: boolean) => (v ? 'Có' : 'Không')
  const facilityBound = table.rows === 'facility' || table.rows === 'shared'
  const rowFacts: [string, string][] = [
    ['Phạm vi dòng', byRole && facilityBound ? 'Theo cơ sở gán cho từng nhân viên' : describeRows(table, subject)],
    ['Thêm dòng', yes(access.canAdd)],
  ]
  if (access.canDelete !== null) rowFacts.push(['Xoá dòng', yes(access.canDelete)])
  return (
    <section className="space-y-4">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-base font-semibold">{navOf(table.key).label}</h2>
          <LevelMark level={access.level} label={TABLE_LEVEL_LABELS[access.level]} />
        </div>
        {subject.isAdmin && (
          <p className="text-[13px] text-muted-foreground">
            {byRole ? 'Vai trò hệ thống' : 'Quản trị viên'} luôn toàn quyền, không chỉnh được.
          </p>
        )}
        {table.note && <p className="text-[13px] text-muted-foreground">{table.note}</p>}
      </div>
      <dl className="grid gap-3 border-t border-border/60 pt-4 text-[13px] sm:grid-cols-[2fr_1fr_1fr]">
        {rowFacts.map(([term, value]) => (
          <div key={term}>
            <dt className="text-muted-foreground">{term}</dt>
            <dd className="font-medium">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="border-t border-border/60 pt-4">
        <h3 className="text-[13px] font-medium">Quyền cột chức năng</h3>
        <ul className="sm:grid sm:grid-cols-2 sm:gap-x-8">
          {table.fields.map((f) => (
            <li
              key={f.key}
              className="flex items-center justify-between gap-3 border-b border-border/50 py-2.5 text-[13px]"
            >
              <span>{f.label}</span>
              <LevelMark level={access.fields[f.key]} label={FIELD_LEVEL_LABELS[access.fields[f.key]]} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

function Matrix({
  columns,
  byRole,
  levelOf,
  isOwn,
  onPick,
}: {
  columns: { id: string; name: string; note: string; subject: Subject }[]
  byRole: boolean
  levelOf: (columnId: string, table: TableSpec, subject: Subject) => TableLevel
  isOwn: (columnId: string, table: TableSpec) => boolean
  onPick: (columnId: string, tableKey: string) => void
}) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-border/80 bg-card">
      <table data-no-share className="w-full text-[13px]">
        <thead className="text-left">
          <tr>
            <th className="sticky left-0 bg-card px-3.5 py-2.5 font-medium text-muted-foreground">Bảng</th>
            {columns.map((c) => (
              <th key={c.id} className="px-3 py-2.5 font-medium whitespace-nowrap">
                {c.name}
                <span className="block text-xs font-normal text-muted-foreground tabular-nums">
                  {byRole ? c.note : scopeText(c.subject)}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        {TABLE_GROUPS.map((g) => (
          <tbody key={g.section}>
            <tr className="bg-muted/35">
              <th colSpan={columns.length + 1} scope="colgroup" className="px-3.5 py-1.5 text-left">
                <span className="sticky left-3.5 text-xs font-medium text-muted-foreground">{g.label}</span>
              </th>
            </tr>
            {g.tables.map((t) => (
              <tr key={t.key} className="border-t border-border/40">
                <th className="sticky left-0 bg-card px-3.5 py-1.5 text-left font-medium whitespace-nowrap">
                  {navOf(t.key).label}
                </th>
                {columns.map((c) => {
                  const level = levelOf(c.id, t, c.subject)
                  return (
                    <td key={c.id} className="px-1.5 py-1">
                      <button
                        type="button"
                        aria-label={`${navOf(t.key).label}, ${c.name}: ${TABLE_LEVEL_LABELS[level]}`}
                        className="flex min-h-7 items-center gap-1.5 rounded-md px-1.5 hover:ring-1 hover:ring-border max-md:min-h-11"
                        onClick={() => onPick(c.id, t.key)}
                      >
                        {level === 'none' ? (
                          // Ô không có quyền chỉ để gạch cho ma trận đỡ rối.
                          <span aria-hidden className="text-muted-foreground" title={TABLE_LEVEL_LABELS.none}>
                            —
                          </span>
                        ) : (
                          <LevelMark level={level} label={TABLE_LEVEL_LABELS[level]} />
                        )}
                        {isOwn(c.id, t) && <OwnDot />}
                      </button>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        ))}
      </table>
    </div>
  )
}
