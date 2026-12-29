'use client'

import { useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { OptionSelect } from '@/components/option-select'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Msg, useRun } from '@/components/use-run'
import {
  EDIT_SCOPE_LABELS,
  FIELD_LEVEL_LABELS,
  FIELD_LEVEL_SHORT_LABELS,
  normalizeRule,
  sameRule,
  TABLE_LEVEL_LABELS,
  VIEW_SCOPE_LABELS,
  type TableRule,
  type TableSpec,
} from '../domain/advanced-permissions'
import { ENFORCED_RULES } from '@/domain/table-rules'
import { startSandbox } from '../server/sandbox/actions'
import {
  resetUserTableRuleAction,
  saveRoleTableRuleAction,
  saveUserTableRuleAction,
} from '../server/table-permissions/actions'
import { Segmented } from './table-nav'

const options = (labels: Record<string, string>) => Object.entries(labels).map(([value, label]) => ({ value, label }))

/** Chọn một chạm: thanh chọn từ `sm`, hẹp hơn thì thành menu cho khỏi chật. */
function Choice({
  label,
  value,
  options: items,
  onChange,
  disabled,
  size,
  selectClassName,
}: {
  label: string
  value: string
  /** `short` là chữ trên thanh chọn; menu dùng chữ đầy đủ. */
  options: { value: string; label: string; short?: string }[]
  onChange: (value: string) => void
  disabled?: boolean
  size?: 'sm' | 'md'
  selectClassName: string
}) {
  return (
    <>
      <Segmented
        label={label}
        value={value}
        options={items.map((o) => [o.value, o.short ?? o.label])}
        onChange={onChange}
        disabled={disabled}
        size={size}
        className="max-sm:hidden"
      />
      <OptionSelect
        ariaLabel={label}
        className={`sm:hidden ${selectClassName}`}
        disabled={disabled}
        options={items}
        value={value}
        onValueChange={onChange}
      />
    </>
  )
}

export function TableRuleForm({
  owner,
  table,
  initial,
  saved,
  previewUserId,
  draft,
  heading,
}: {
  /** Chủ của quy tắc: một vai trò, hoặc một người (chỉnh riêng). */
  owner: { roleId: string } | { userId: string }
  table: TableSpec
  initial: TableRule
  saved: boolean
  /** Người dùng để xem thử sau khi lưu; bỏ trống khi không xem thử được. */
  previewUserId?: string
  /** Có thì form không tự lưu: màn bên ngoài giữ phần chưa lưu và lưu chung một nút. */
  draft?: {
    /** undefined: chưa đổi; null: sẽ đặt lại theo vai trò. */
    value: TableRule | null | undefined
    /** Quy tắc người này quay về khi đặt lại. */
    roleRule: TableRule
    onChange: (value: TableRule | null | undefined) => void
  }
  /** Tên bảng và chip trạng thái, đứng đầu dòng ngữ cảnh. */
  heading: ReactNode
}) {
  const [local, setLocal] = useState(initial)
  // Quy tắc đã lưu đổi (vừa lưu, đặt lại): lấy giá trị mới nhưng không gắn lại form, giữ được chữ "Đã lưu".
  const stamp = JSON.stringify(initial)
  const [seen, setSeen] = useState(stamp)
  if (seen !== stamp) {
    setSeen(stamp)
    setLocal(initial)
  }
  const rule = !draft ? local : draft.value === undefined ? initial : (draft.value ?? draft.roleRule)
  /** Đổi về đúng giá trị đang lưu thì coi như chưa đổi. */
  const setRule = (next: TableRule) =>
    draft ? draft.onChange(sameRule(table, next, initial) ? undefined : next) : setLocal(next)
  const { pending, error, ok, run } = useRun()
  const router = useRouter()
  const userId = 'userId' in owner ? owner.userId : null
  const save = () =>
    'userId' in owner
      ? saveUserTableRuleAction({ userId: owner.userId, tableKey: table.key, ...rule })
      : saveRoleTableRuleAction({ roleId: owner.roleId, tableKey: table.key, ...rule })
  const saveAndPreview = async () => {
    const result = await save()
    if (!result.ok) return result
    const preview = await startSandbox({ targetUserId: previewUserId })
    if (preview.ok) router.refresh()
    return preview
  }
  const enforced = ENFORCED_RULES[table.key]
  const change = (patch: Partial<TableRule>) => {
    // Đổi mức bảng thì cột chưa được áp dụng trở về mặc định của mức mới, khỏi giữ giá trị cũ không sửa được.
    const fields =
      patch.tableAccess && enforced
        ? Object.fromEntries(Object.entries(rule.fields).filter(([key]) => enforced.fields.includes(key)))
        : rule.fields
    setRule(normalizeRule(table, { ...rule, fields, ...patch }))
  }
  const access = rule.tableAccess
  const locked = access === 'none' || access === 'manage'
  const status = draft
    ? draft.value === null
      ? 'Sẽ đặt lại theo vai trò khi bấm Lưu'
      : draft.value
        ? 'Bấm Lưu ở cuối màn để áp dụng'
        : saved
          ? 'Thay cho quyền từ vai trò'
          : 'Đang kế thừa từ vai trò'
    : userId
      ? saved
        ? 'Thay cho quyền từ vai trò'
        : 'Đang kế thừa từ vai trò'
      : saved
        ? 'Đang dùng quy tắc đã lưu'
        : 'Chưa lưu: đang suy từ quyền hiện tại'
  const reset = draft
    ? saved && draft.value !== null
      ? () => draft.onChange(null)
      : null
    : userId && saved
      ? () => run(() => resetUserTableRuleAction({ userId, tableKey: table.key }), 'Đã đặt lại theo vai trò')
      : null
  const context = (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {heading}
        {enforced && <span className="text-xs text-muted-foreground">{status}</span>}
        <span className="ml-auto flex gap-1">
          {draft && draft.value !== undefined && (
            <Button type="button" variant="ghost" size="sm" onClick={() => draft.onChange(undefined)}>
              Bỏ thay đổi
            </Button>
          )}
          {reset && (
            <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={reset}>
              Đặt lại theo vai trò
            </Button>
          )}
        </span>
      </div>
      {table.note && <p className="text-[13px] text-muted-foreground">{table.note}</p>}
    </div>
  )
  if (!enforced)
    return (
      <div className="space-y-3">
        {context}
        <p className="text-[13px] text-muted-foreground">Trang này mở cho mọi tài khoản.</p>
      </div>
    )
  // Phần không được dùng để kiểm quyền thì không hiện, khỏi tưởng đã chặn.
  const unused = (part: 'canAdd' | 'canDelete' | 'editRowScope' | 'viewRowScope' | 'includeInternal') => !enforced[part]
  const rowGuards = (['canAdd', 'canDelete', 'includeInternal', 'editRowScope', 'viewRowScope'] as const).some(
    (part) => !unused(part),
  )
  const columns = table.fields.filter((f) => enforced.fields.includes(f.key))
  const check = (label: string, key: 'canAdd' | 'canDelete' | 'includeInternal', disabled: boolean) => (
    <label className="flex min-h-9 items-center gap-2 max-md:min-h-11">
      <Checkbox checked={rule[key]} disabled={disabled} onCheckedChange={(v) => change({ [key]: v === true })} />
      {label}
    </label>
  )
  return (
    <div className="space-y-4 text-[13px]">
      {context}
      <div className="space-y-1.5">
        <h3 className="font-medium">Quyền bảng</h3>
        <Choice
          label="Quyền bảng"
          selectClassName="w-full"
          options={options(TABLE_LEVEL_LABELS)}
          value={access}
          onChange={(v) => change({ tableAccess: v as TableRule['tableAccess'] })}
        />
      </div>
      {rowGuards && (
        <div className="space-y-2 border-t border-border/60 pt-4">
          <h3 className="font-medium">Quyền dòng</h3>
          <div className="flex flex-wrap gap-x-5">
            {!unused('canAdd') && check('Thêm dòng mới', 'canAdd', access !== 'edit')}
            {!unused('canDelete') && check('Xoá dòng', 'canDelete', access !== 'edit')}
            {!unused('includeInternal') && check('Gồm dòng nội bộ', 'includeInternal', locked)}
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            {!unused('editRowScope') && (
              <div className="flex flex-wrap items-center gap-2 max-sm:w-full">
                <span>Dòng được sửa</span>
                <OptionSelect
                  ariaLabel="Dòng được sửa"
                  className="w-56 max-sm:w-full"
                  disabled={access !== 'edit'}
                  options={options(EDIT_SCOPE_LABELS).filter(
                    (o) => o.value === 'none' || o.value === 'facilities' || (o.value === 'all' && enforced.allRows),
                  )}
                  value={rule.editRowScope}
                  onValueChange={(v) => change({ editRowScope: v as TableRule['editRowScope'] })}
                />
              </div>
            )}
            {!unused('viewRowScope') && (
              <div className="flex flex-wrap items-center gap-2 max-sm:w-full">
                <span>Dòng được xem</span>
                <OptionSelect
                  ariaLabel="Dòng được xem"
                  className="w-56 max-sm:w-full"
                  disabled={locked}
                  options={options(VIEW_SCOPE_LABELS).filter(
                    // "Liên quan đến tôi" mới áp dụng cho Đề nghị chi.
                    (o) => !enforced.allRows || o.value !== 'own',
                  )}
                  value={rule.viewRowScope}
                  onValueChange={(v) => change({ viewRowScope: v as TableRule['viewRowScope'] })}
                />
              </div>
            )}
          </div>
        </div>
      )}
      {columns.length > 0 && (
        <div className="border-t border-border/60 pt-4">
          <h3 className="font-medium">Quyền cột chức năng</h3>
          {columns.map((f) => (
            <div
              key={f.key}
              className="flex items-center justify-between gap-3 border-b border-border/50 py-2.5 last:border-b-0"
            >
              <span>{f.label}</span>
              <Choice
                label={f.label}
                size="sm"
                selectClassName="w-36"
                disabled={locked}
                options={options(FIELD_LEVEL_LABELS)
                  .filter(
                    (o) =>
                      (access === 'edit' || access === 'manage' || o.value !== 'edit') &&
                      !(o.value === 'hidden' && enforced.editOnly?.includes(f.key)),
                  )
                  .map((o) => ({
                    ...o,
                    short: FIELD_LEVEL_SHORT_LABELS[o.value as keyof typeof FIELD_LEVEL_SHORT_LABELS],
                  }))}
                value={rule.fields[f.key]}
                onChange={(v) => change({ fields: { ...rule.fields, [f.key]: v as TableRule['fields'][string] } })}
              />
            </div>
          ))}
        </div>
      )}
      {!draft && (
        <div className="flex flex-wrap items-center gap-2 border-t border-border/60 pt-4">
          <Button disabled={pending} onClick={() => run(save)}>
            {pending ? 'Đang lưu…' : 'Lưu quy tắc'}
          </Button>
          {previewUserId && (
            <Button variant="outline" disabled={pending} onClick={() => run(saveAndPreview)}>
              Lưu & Xem thử
            </Button>
          )}
          <Msg error={error} ok={ok} />
        </div>
      )}
    </div>
  )
}
