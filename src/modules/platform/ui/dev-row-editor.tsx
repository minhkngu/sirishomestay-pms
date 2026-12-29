'use client'

import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { OptionSelect } from '@/components/option-select'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { Textarea } from '@/components/ui/textarea'
import { devColumnLabel, devTableLabel } from '../domain/dev-tables'
import type { DevChoices, DevColumn } from '../server/dev-tables/service'
import { deleteDevRowAction, insertDevRowAction, updateDevRowAction } from '../server/dev-tables/actions'

/** Drawer thêm dòng (không có `row`) hoặc sửa / xoá một dòng. Chỉ gửi những ô đã đổi. */
export function DevRowEditor({
  table,
  columns,
  row,
  sensitive,
  choices,
}: {
  table: string
  columns: DevColumn[]
  row?: string[]
  sensitive: boolean
  /** Danh sách chọn theo tên cột: ô liên kết và ô mã giá trị. */
  choices: DevChoices
}) {
  const initial = () => Object.fromEntries(columns.map((c, i) => [c.name, row?.[i] ?? '']))
  const [open, setOpen] = useState(false)
  const [values, setValues] = useState<Record<string, string>>(initial)
  const [reason, setReason] = useState('')
  const [override, setOverride] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState('')
  const [pending, start] = useTransition()

  const key = Object.fromEntries(columns.filter((c) => c.primary && row).map((c) => [c.name, values[c.name]]))
  const changed = Object.fromEntries(
    columns.filter((c) => c.editable && values[c.name] !== initial()[c.name]).map((c) => [c.name, values[c.name]]),
  )
  // Thêm dòng: cả cột khoá không có giá trị mặc định cũng phải nhập (bảng nối).
  const shown = row ? columns : columns.filter((c) => c.editable)
  const blocked = sensitive && !(override && reason.trim())

  const submit = (action: typeof insertDevRowAction, done: string) =>
    start(async () => {
      setError('')
      const result = await action({ table, key, values: row ? changed : values, reason, override })
      setConfirming(false)
      if (!result.ok) return setError(result.error)
      toast.success(done)
      setOpen(false)
    })

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (next) {
          setValues(initial())
          setReason('')
          setOverride(false)
          setError('')
        }
      }}
    >
      <SheetTrigger render={<Button variant={row ? 'ghost' : 'default'} size="sm" />}>
        {row ? 'Sửa' : 'Thêm dòng'}
      </SheetTrigger>
      <SheetContent className="overflow-y-auto data-[side=right]:sm:max-w-md">
        <SheetHeader>
          <SheetTitle>
            {row ? 'Sửa dòng' : 'Thêm dòng'} · {devTableLabel(table)}
          </SheetTitle>
          <SheetDescription>
            Bảng <span className="font-mono">{table}</span> — ghi thẳng vào database, có lưu nhật ký.
          </SheetDescription>
        </SheetHeader>
        <div className="space-y-3 px-4 pb-4">
          {shown.map((c) => {
            const label = devColumnLabel(c.name)
            return (
              <label key={c.name} className="block space-y-1 text-xs">
                <span className="flex flex-wrap items-center gap-1.5">
                  <span className="font-medium text-foreground">{label}</span>
                  {label !== c.name && <span className="font-mono text-[11px] text-muted-foreground">{c.name}</span>}
                  <span className="text-[11px] text-muted-foreground">({c.type})</span>
                  {!row && c.notNull && !c.hasDefault && <span className="text-destructive">*</span>}
                </span>
                {!c.editable ? (
                  <Input value={values[c.name]} disabled />
                ) : c.boolean ? (
                  <OptionSelect
                    ariaLabel={label}
                    value={values[c.name]}
                    onValueChange={(v) => setValues((s) => ({ ...s, [c.name]: v }))}
                    options={[
                      { value: '', label: '(trống)' },
                      { value: 'true', label: '✓ Có (true)' },
                      { value: 'false', label: '— Không (false)' },
                    ]}
                  />
                ) : choices[c.name] ? (
                  <OptionSelect
                    ariaLabel={label}
                    value={values[c.name]}
                    onValueChange={(v) => setValues((s) => ({ ...s, [c.name]: v }))}
                    options={[
                      { value: '', label: '(trống)' },
                      ...choices[c.name],
                      // Giá trị đang có mà không nằm trong danh sách thì vẫn hiện, khỏi mất khi mở form.
                      ...(values[c.name] && !choices[c.name].some((o) => o.value === values[c.name])
                        ? [{ value: values[c.name], label: values[c.name] }]
                        : []),
                    ]}
                  />
                ) : c.type.startsWith('json') || c.type.endsWith('[]') || values[c.name].length > 60 ? (
                  <Textarea
                    value={values[c.name]}
                    onChange={(e) => setValues((s) => ({ ...s, [c.name]: e.target.value }))}
                  />
                ) : (
                  <Input
                    value={values[c.name]}
                    onChange={(e) => setValues((s) => ({ ...s, [c.name]: e.target.value }))}
                  />
                )}
              </label>
            )
          })}
          {sensitive && (
            <label className="flex items-center gap-2 text-xs">
              <Checkbox checked={override} onCheckedChange={(v) => setOverride(v === true)} />
              Ghi đè (bảng tiền và sổ)
            </label>
          )}
          <label className="block space-y-1 text-xs">
            <span>Lý do{sensitive ? ' *' : ''}</span>
            <Input value={reason} onChange={(e) => setReason(e.target.value)} />
          </label>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex justify-between gap-2">
            <Button
              disabled={pending || blocked || (!!row && !Object.keys(changed).length)}
              onClick={() =>
                submit(row ? updateDevRowAction : insertDevRowAction, row ? 'Đã lưu dòng' : 'Đã thêm dòng')
              }
            >
              {pending ? 'Đang lưu…' : 'Lưu'}
            </Button>
            {row && (
              <Button variant="destructive" disabled={pending || blocked} onClick={() => setConfirming(true)}>
                Xoá dòng
              </Button>
            )}
          </div>
        </div>
      </SheetContent>
      {confirming && (
        <ConfirmDialog
          open
          title={`Xoá dòng trong ${table}?`}
          description="Bảng có deleted_at hoặc is_active thì chỉ đánh dấu; còn lại xoá hẳn, không hoàn tác được."
          confirmLabel="Xoá"
          destructive
          onOpenChange={setConfirming}
          onConfirm={() => submit(deleteDevRowAction, 'Đã xoá dòng')}
        />
      )}
    </Sheet>
  )
}
