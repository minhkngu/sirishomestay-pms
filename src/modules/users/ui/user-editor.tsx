'use client'

import { useState, type ComponentProps } from 'react'
import type { TableRule } from '../domain/advanced-permissions'
import type { SavedRules } from '../server/table-permissions/service'
import type { UserRow } from '../server/users/queries'
import { navOf } from './table-nav'
import { UserForm } from './user-form'
import { rulesOfUser, UserPermissionPanel, type RuleDrafts } from './user-permission-panel'

type FormProps = ComponentProps<typeof UserForm>

/** Sửa một tài khoản trên một màn, một nút Lưu: thông tin, vai trò, cơ sở ở trên; quyền theo bảng ở dưới. */
export function UserEditor({
  user,
  facilities,
  roles,
  roleRules,
  userRules,
  employeeName,
  currentUserId,
  canSandbox,
  onSaved,
}: {
  user: UserRow
  facilities: FormProps['facilities']
  roles: FormProps['roles']
  roleRules: SavedRules
  userRules: SavedRules
  employeeName?: string
  currentUserId: string
  /** Người đang đăng nhập được bật xem thử (không đang xem thử sẵn). */
  canSandbox: boolean
  onSaved?: () => void
}) {
  const [drafts, setDrafts] = useState<RuleDrafts>({})
  const ownRules = rulesOfUser(userRules, user.id)
  /** Quy tắc riêng như sẽ có sau khi lưu, để "Quyền đang có hiệu lực" và xem thử tính cả phần chưa lưu. */
  const nextRules = [
    ...ownRules.filter((r) => drafts[r.tableKey] === undefined),
    ...Object.entries(drafts).flatMap(([tableKey, rule]) => (rule ? [{ ...rule, tableKey }] : [])),
  ]
  const changed = Object.keys(drafts)
  const onDraft = (tableKey: string, value: TableRule | null | undefined) =>
    setDrafts((all) => {
      const next = { ...all }
      if (value === undefined) delete next[tableKey]
      else next[tableKey] = value
      return next
    })
  const previewable = canSandbox && user.id !== currentUserId
  return (
    <UserForm
      facilities={facilities}
      roles={roles}
      user={user}
      ownRules={nextRules}
      tableRules={changed.length ? drafts : undefined}
      saveNote={
        changed.length ? `Chưa lưu quyền bảng: ${changed.map((key) => navOf(key).label).join(', ')}.` : undefined
      }
      onSaved={onSaved}
      canSandbox={previewable}
      employeeName={employeeName}
      extra={(isAdmin) => (
        <section className="space-y-2 border-t border-border/70 pt-4">
          <div>
            <h3 className="text-sm font-semibold">
              Quyền theo bảng
              {nextRules.length > 0 && ` (${nextRules.length} bảng chỉnh riêng)`}
            </h3>
            {!isAdmin && !user.isAdmin && (
              <p className="text-xs text-muted-foreground">Lấy theo vai trò đã lưu. Chỉnh ở đây là riêng người này.</p>
            )}
          </div>
          {isAdmin ? (
            <p className="text-[13px] text-muted-foreground">Quản trị viên luôn toàn quyền, không chỉnh riêng được.</p>
          ) : user.isAdmin ? (
            <p className="text-[13px] text-muted-foreground">Lưu vai trò mới rồi mở lại để chỉnh riêng.</p>
          ) : (
            <UserPermissionPanel
              user={user}
              facilityCount={facilities.length}
              hasEmployee={!!employeeName}
              roleRules={roleRules}
              userRules={userRules}
              drafts={drafts}
              onDraft={onDraft}
            />
          )}
        </section>
      )}
    />
  )
}
