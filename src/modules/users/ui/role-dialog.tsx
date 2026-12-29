'use client'

import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import { FormDialog } from '@/components/form-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { createRoleAction, updateRoleAction } from '../server/roles/actions'

export function RoleDialog({
  role,
  open,
  onOpenChange,
  onCreated,
}: {
  role?: { id: string; name: string; isSystem: boolean; userCount?: number }
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Vai trò vừa tạo, để chọn ngay. */
  onCreated?: (roleId: string) => void
}) {
  const [name, setName] = useState(role?.name ?? '')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [pending, start] = useTransition()
  const readOnly = role?.isSystem ?? false

  const submit = () =>
    start(async () => {
      const input = { name }
      const fail = (r: { error: string; fieldErrors?: Record<string, string> }) =>
        setErrors({ ...(r.fieldErrors ?? {}), _: r.error })
      if (role) {
        const r = await updateRoleAction(role.id, input)
        if (!r.ok) return fail(r)
        toast.success('Đã đổi tên vai trò')
      } else {
        const r = await createRoleAction(input)
        if (!r.ok) return fail(r)
        toast.success('Đã thêm vai trò')
        onCreated?.(r.data.id)
      }
      onOpenChange(false)
    })

  return (
    <FormDialog
      title={role ? (readOnly ? 'Vai trò hệ thống' : 'Đổi tên vai trò') : 'Thêm vai trò'}
      description={readOnly ? 'Vai trò hệ thống chỉ xem, không sửa được.' : undefined}
      size="sm"
      open={open}
      onOpenChange={onOpenChange}
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <div className="space-y-1.5">
          <Label htmlFor="role-name">Tên vai trò</Label>
          <Input id="role-name" value={name} disabled={readOnly} onChange={(e) => setName(e.target.value)} />
          {errors.name && <p className="text-sm text-destructive">{errors.name}</p>}
        </div>
        {role && !readOnly && !!role.userCount && (
          <p className="text-sm text-muted-foreground tabular-nums">{role.userCount} người đang mang vai trò này.</p>
        )}
        {errors._ && !errors.name && <p className="text-sm text-destructive">{errors._}</p>}
        {!readOnly && (
          <div className="flex justify-end">
            <Button type="submit" disabled={pending}>
              Lưu
            </Button>
          </div>
        )}
      </form>
    </FormDialog>
  )
}
