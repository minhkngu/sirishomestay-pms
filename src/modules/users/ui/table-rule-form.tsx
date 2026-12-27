'use client'

import { useState } from 'react'
import { OptionSelect } from '@/components/option-select'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Msg, useRun } from '@/components/use-run'
import {
  EDIT_SCOPE_LABELS,
  FIELD_LEVEL_LABELS,
  normalizeRule,
  TABLE_LEVEL_LABELS,
  VIEW_SCOPE_LABELS,
  type TableRule,
  type TableSpec,
} from '../domain/advanced-permissions'
import { ENFORCED_RULES } from '@/domain/table-rules'
import { saveRoleTableRuleAction } from '../server/table-permissions/actions'

const options = (labels: Record<string, string>) => Object.entries(labels).map(([value, label]) => ({ value, label }))

export function TableRuleForm({
  roleId,
  table,
  initial,
  saved,
}: {
  roleId: string
  table: TableSpec
  initial: TableRule
  saved: boolean
}) {
  const [rule, setRule] = useState(initial)
  const { pending, error, ok, run } = useRun()
  const change = (patch: Partial<TableRule>) =>
    setRule((r) => {
      // Đổi mức bảng thì cột chưa được áp dụng trở về mặc định của mức mới, khỏi giữ giá trị cũ không sửa được.
      const fields =
        patch.tableAccess && enforced
          ? Object.fromEntries(Object.entries(r.fields).filter(([key]) => enforced.fields.includes(key)))
          : r.fields
      return normalizeRule(table, { ...r, fields, ...patch })
    })
  const access = rule.tableAccess
  const locked = access === 'none' || access === 'manage'
  // Phần chưa được dùng để kiểm quyền thì khoá lại, khỏi tưởng đã chặn.
  const enforced = ENFORCED_RULES[table.key]
  const unused = (part: 'canDelete' | 'viewRowScope' | 'includeInternal') => !!enforced && !enforced[part]
  const check = (label: string, key: 'canAdd' | 'canDelete' | 'includeInternal', disabled: boolean) => (
    <label className="flex items-center gap-2">
      <Checkbox checked={rule[key]} disabled={disabled} onCheckedChange={(v) => change({ [key]: v === true })} />
      {label}
    </label>
  )
  return (
    <div className="space-y-4 text-[13px]">
      <p className="text-muted-foreground">
        {saved ? 'Đang hiện quy tắc đã lưu.' : 'Chưa lưu: giá trị suy từ quyền hiện tại.'}{' '}
        {enforced
          ? 'Lưu là có hiệu lực ngay; ô bị khoá chưa được áp dụng. Quyền cấp riêng và phạm vi cơ sở của từng người vẫn giữ.'
          : 'Trang này mở cho mọi tài khoản, quy tắc không chặn gì.'}
      </p>
      <div className="space-y-1">
        <h3 className="font-medium">Quyền bảng</h3>
        <OptionSelect
          ariaLabel="Quyền bảng"
          className="w-60"
          options={options(TABLE_LEVEL_LABELS)}
          value={access}
          onValueChange={(v) => change({ tableAccess: v as TableRule['tableAccess'] })}
        />
      </div>
      <div className="space-y-2">
        <h3 className="font-medium">Quyền dòng</h3>
        <div className="flex flex-wrap gap-4">
          {check('Thêm dòng mới', 'canAdd', access !== 'edit' || !!enforced)}
          {check('Xoá dòng', 'canDelete', access !== 'edit' || unused('canDelete'))}
          {check('Gồm dòng nội bộ', 'includeInternal', locked || unused('includeInternal'))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span>Dòng được sửa</span>
          <OptionSelect
            ariaLabel="Dòng được sửa"
            className="w-56"
            disabled={access !== 'edit' || !!enforced}
            options={options(EDIT_SCOPE_LABELS)}
            value={rule.editRowScope}
            onValueChange={(v) => change({ editRowScope: v as TableRule['editRowScope'] })}
          />
          <span>Dòng được xem</span>
          <OptionSelect
            ariaLabel="Dòng được xem"
            className="w-56"
            disabled={locked || unused('viewRowScope')}
            options={options(VIEW_SCOPE_LABELS)}
            value={rule.viewRowScope}
            onValueChange={(v) => change({ viewRowScope: v as TableRule['viewRowScope'] })}
          />
        </div>
      </div>
      <div>
        <h3 className="font-medium">Quyền cột chức năng</h3>
        {table.fields.map((f) => (
          <div
            key={f.key}
            className="flex items-center justify-between gap-3 border-t border-border/60 py-2 first:border-t-0"
          >
            <span>{f.label}</span>
            <OptionSelect
              ariaLabel={f.label}
              className="w-36"
              disabled={locked || (!!enforced && !enforced.fields.includes(f.key))}
              options={options(FIELD_LEVEL_LABELS).filter(
                (o) => access === 'edit' || access === 'manage' || o.value !== 'edit',
              )}
              value={rule.fields[f.key]}
              onValueChange={(v) => change({ fields: { ...rule.fields, [f.key]: v as TableRule['fields'][string] } })}
            />
          </div>
        ))}
      </div>
      <Msg error={error} ok={ok} />
      <Button
        disabled={pending}
        onClick={() => run(() => saveRoleTableRuleAction({ roleId, tableKey: table.key, ...rule }))}
      >
        {pending ? 'Đang lưu…' : 'Lưu'}
      </Button>
    </div>
  )
}
