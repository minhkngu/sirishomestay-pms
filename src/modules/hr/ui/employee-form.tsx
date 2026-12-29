'use client'
import { useState, useTransition } from 'react'
import { FormDialog } from '@/components/form-dialog'
import { Button } from '@/components/ui/button'
import { saveEmployeeAction } from '../actions'
import type { EmployeeDetail } from '../index'
import { EmployeeFields, useEmployeeFields } from './employee-fields'

export function EmployeeForm({
  employee,
  open,
  onOpenChange,
}: {
  employee?: EmployeeDetail
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [pending, start] = useTransition()
  const [error, setError] = useState('')
  const fields = useEmployeeFields(employee)
  const submit = () =>
    start(async () => {
      const result = await saveEmployeeAction(fields.input)
      if (!result.ok) {
        setError(result.error)
        return
      }
      onOpenChange(false)
    })
  return (
    <FormDialog
      title={employee ? 'Sửa hồ sơ nhân sự' : 'Thêm nhân viên'}
      open={open}
      onOpenChange={onOpenChange}
      size="sm"
    >
      <div className="space-y-3">
        <EmployeeFields employee={employee} fields={fields} />
        {error && <p className="text-sm text-destructive">{error}</p>}
        <Button disabled={pending} onClick={submit}>
          Lưu
        </Button>
      </div>
    </FormDialog>
  )
}
