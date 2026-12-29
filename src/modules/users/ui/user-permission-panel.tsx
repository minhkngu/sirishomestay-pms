'use client'

import { useState } from 'react'
import { TAG_SIZE, TAG_TONE } from '@/components/status-chip'
import { cn } from '@/lib/utils'
import {
  deriveRule,
  evaluateTable,
  mergeRules,
  TABLES,
  type Subject,
  type TableRule,
  type TableSpec,
} from '../domain/advanced-permissions'
import type { SavedRules } from '../server/table-permissions/service'
import type { UserRow } from '../server/users/queries'
import { navOf, OwnDot, TableNav } from './table-nav'
import { TableRuleForm } from './table-rule-form'

/** Người đang soi, với quyền hiệu lực đã tính cả chỉnh riêng. */
export const userSubject = (u: UserRow, facilityCount: number, hasEmployee: boolean): Subject => ({
  isAdmin: u.isAdmin,
  permissions: u.permissions,
  facilityIds: u.facilityIds,
  allFacilities: u.allFacilities,
  facilityCount,
  hasEmployee,
})

/** Mức bảng đang có hiệu lực của một người: quy tắc riêng nếu có, không thì suy từ quyền đang có. */
export const userLevel = (userRules: SavedRules, userId: string, table: TableSpec, subject: Subject) =>
  userRules[`${userId}:${table.key}`]?.tableAccess ?? evaluateTable(table, subject).level

/** Quy tắc chỉnh riêng của một người, kèm mã bảng. */
export const rulesOfUser = (userRules: SavedRules, userId: string): (TableRule & { tableKey: string })[] =>
  Object.entries(userRules)
    .filter(([key]) => key.startsWith(`${userId}:`))
    .map(([key, rule]) => ({ ...rule, tableKey: key.slice(userId.length + 1) }))

type RuleData = {
  roleRules: SavedRules
  userRules: SavedRules
}

/** Thay đổi quyền riêng chưa lưu, khoá theo mã bảng; null là đặt lại theo vai trò. */
export type RuleDrafts = Record<string, TableRule | null>

/** Quy tắc chỉ tính phần vai trò ở một bảng: thứ người này có khi không chỉnh riêng. */
function ruleFromRoles(user: UserRow, table: TableSpec, subject: Subject, roleRules: SavedRules, overridden: boolean) {
  const rules = user.roleIds.flatMap((id) => roleRules[`${id}:${table.key}`] ?? [])
  if (rules.length) return mergeRules(table, rules)
  // Bảng đang chỉnh riêng thì quyền hiện có đến từ chính phần chỉnh riêng, không đem suy ngược.
  return deriveRule(table, overridden ? { ...subject, permissions: [] } : subject)
}

/** Khung bên phải: chỉnh quyền một bảng cho một người (không dùng cho quản trị viên). */
export function UserRuleSection({
  user,
  table,
  subject,
  roleRules,
  userRules,
  previewUserId,
  draft,
}: RuleData & {
  user: UserRow
  table: TableSpec
  subject: Subject
  /** Có thì hiện "Lưu & Xem thử". */
  previewUserId?: string
  /** Có thì không tự lưu: phần chưa lưu do trang sửa người dùng giữ. */
  draft?: { value: TableRule | null | undefined; onChange: (value: TableRule | null | undefined) => void }
}) {
  const own = userRules[`${user.id}:${table.key}`]
  const roleRule = ruleFromRoles(user, table, subject, roleRules, !!own)
  const initial = own ?? roleRule
  const overridden = draft?.value === undefined ? !!own : draft.value !== null
  return (
    <TableRuleForm
      key={`${user.id}:${table.key}`}
      heading={
        <>
          <h2 className="text-base font-semibold">{navOf(table.key).label}</h2>
          {overridden ? (
            <span className={cn(TAG_SIZE, TAG_TONE.muted, 'inline-flex items-center gap-1.5')}>
              <OwnDot /> Chỉnh riêng
            </span>
          ) : (
            <span className="text-xs text-muted-foreground">
              {user.roleName ? `Theo vai trò ${user.roleName}` : 'Không vai trò'}
            </span>
          )}
          {draft?.value !== undefined && <span className={cn(TAG_SIZE, TAG_TONE.warn)}>Chưa lưu</span>}
        </>
      }
      owner={{ userId: user.id }}
      table={table}
      saved={!!own}
      initial={initial}
      previewUserId={previewUserId}
      draft={draft && { ...draft, roleRule }}
    />
  )
}

/** Chọn bảng ở trái, chỉnh quyền ở phải cho đúng một người; phần chưa lưu do bên ngoài giữ. */
export function UserPermissionPanel({
  user,
  facilityCount,
  hasEmployee,
  roleRules,
  userRules,
  drafts,
  onDraft,
}: RuleData & {
  user: UserRow
  facilityCount: number
  hasEmployee: boolean
  drafts: RuleDrafts
  onDraft: (tableKey: string, value: TableRule | null | undefined) => void
}) {
  const [tableKey, setTableKey] = useState('payment_requests')
  const subject = userSubject(user, facilityCount, hasEmployee)
  const table = TABLES.find((t) => t.key === tableKey)!
  const levelOf = (t: TableSpec) => {
    const changed = drafts[t.key]
    if (changed === undefined) return userLevel(userRules, user.id, t, subject)
    return (changed ?? ruleFromRoles(user, t, subject, roleRules, true)).tableAccess
  }
  return (
    <div className="overflow-clip rounded-2xl border border-border/80 bg-card lg:grid lg:grid-cols-[16.5rem_minmax(0,1fr)]">
      <div className="border-border/70 max-lg:border-b lg:border-r">
        <TableNav
          tableKey={tableKey}
          onPick={setTableKey}
          levelOf={levelOf}
          isOwn={(t) => (drafts[t.key] === undefined ? !!userRules[`${user.id}:${t.key}`] : drafts[t.key] !== null)}
          className="lg:max-h-[30rem] lg:overflow-y-auto"
        />
      </div>
      <div className="min-w-0 p-4">
        <UserRuleSection
          user={user}
          table={table}
          subject={subject}
          roleRules={roleRules}
          userRules={userRules}
          draft={{ value: drafts[tableKey], onChange: (value) => onDraft(tableKey, value) }}
        />
      </div>
    </div>
  )
}
