'use client'

import Link from 'next/link'
import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import { RowActions, RowMoreMenu, RowPrimaryButton, type RowMenuItem } from '@/components/row-actions'
import { CardLabels } from '@/components/table-cards'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useConfirm } from '@/components/use-confirm'
import { formatDateVN } from '@/domain/dates'
import { formatVND } from '@/domain/money'
import { PAYMENT_METHOD_DISPLAY_LABELS } from '@/domain/payment-labels'
import type { EmployeeOption } from '@/modules/hr'
import { deleteSalaryAdvanceAction, setSalaryAdvanceStatusAction } from '../actions'
import { AdjustmentDialog } from './adjustment-dialog'
import { PayAdvanceDialog, type PayableAdvance, type PayAdvanceAction } from './pay-advance-dialog'

type Row = PayableAdvance & { employeeId: string; paidOn: string; receipts: { id: string; name: string }[] }

/** Khoản ứng lương ở trang Đề nghị chi: nơi duy nhất chi, sửa, xoá; Bảng ứng lương chỉ xem khoản đã chi. */
export function PayableAdvances({
  rows,
  status = 'pending',
  employees,
  payAction,
  sheetHref,
}: {
  rows: Row[]
  status?: 'pending' | 'paid'
  /** Có khi người xem được sửa, xoá khoản ứng (quyền Lương). */
  employees?: EmployeeOption[]
  payAction: PayAdvanceAction
  /** Liên kết sang Bảng ứng lương; chỉ có khi người xem mở được trang đó. */
  sheetHref?: string
}) {
  const [payingId, setPayingId] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [changing, startChange] = useTransition()
  const { ask, dialog: confirmDialog } = useConfirm()
  if (!rows.length) return null
  const paid = status === 'paid'
  const run = (action: () => Promise<{ ok: true } | { ok: false; error: string }>, done?: string) =>
    startChange(async () => {
      const res = await action()
      if (!res.ok) toast.error(res.error)
      else if (done) toast.success(done)
    })
  /** Việc phụ của dòng nằm cả trong ⋯, như bảng phiếu chi. */
  const menuOf = (row: Row): RowMenuItem[] => [
    { key: 'edit', label: 'Sửa', onSelect: () => setEditingId(row.id) },
    ...(paid
      ? [
          {
            key: 'pending',
            label: 'Chuyển về chờ chi',
            disabled: changing,
            onSelect: () => run(() => setSalaryAdvanceStatusAction({ id: row.id, status: 'pending' })),
          },
        ]
      : []),
    {
      key: 'delete',
      label: 'Xoá',
      disabled: changing,
      onSelect: () =>
        ask({
          title: 'Xoá khoản ứng này?',
          description: `${row.name}, ngày ${formatDateVN(row.paidOn)}, ${formatVND(row.amount)} ₫. Ảnh biên nhận cũng bị xoá.`,
          onConfirm: () => run(() => deleteSalaryAdvanceAction(row.id), 'Đã xoá'),
        }),
    },
  ]
  const paying = rows.find((row) => row.id === payingId)
  const editing = rows.find((row) => row.id === editingId)
  const total = rows.reduce((sum, row) => sum + row.amount, 0)
  const titleId = `advances-${status}`
  return (
    <section className="space-y-2" aria-labelledby={titleId}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={titleId} className="text-sm font-semibold">
          {paid ? 'Ứng lương đã chi' : 'Ứng lương chờ chi'} ({rows.length}) ·{' '}
          <span className="tabular-nums">{formatVND(total)} ₫</span>
        </h2>
        {sheetHref && (
          <Link
            prefetch={false}
            href={sheetHref}
            className="text-[13px] font-medium text-primary underline-offset-2 hover:underline"
          >
            Xem bảng ứng lương
          </Link>
        )}
      </div>
      <div className="overflow-x-auto rounded-2xl border border-border/80 bg-card">
        <Table data-cards className="lg:[&_td]:px-2 lg:[&_th]:px-2">
          <TableHeader>
            <TableRow>
              <TableHead>Nhân viên</TableHead>
              <TableHead>{paid ? 'Ngày chi' : 'Ngày ứng'}</TableHead>
              {paid && <TableHead>Hình thức chi</TableHead>}
              <TableHead className="text-right">Số tiền</TableHead>
              <TableHead aria-label="Thao tác" />
            </TableRow>
          </TableHeader>
          <TableBody className="tabular-nums">
            {rows.map((row) => (
              <TableRow key={row.id} data-record-id={row.id}>
                <TableCell data-m="title" className="font-medium">
                  {row.name}
                </TableCell>
                <TableCell data-m="meta">{formatDateVN(row.paidOn)}</TableCell>
                {paid && <TableCell data-m="meta">{PAYMENT_METHOD_DISPLAY_LABELS[row.method] || '—'}</TableCell>}
                <TableCell data-m="value" className="text-right font-semibold">
                  {formatVND(row.amount)}
                  <span className="lg:hidden"> ₫</span>
                </TableCell>
                <TableCell data-m="tools">
                  <RowActions share={false}>
                    {!paid && <RowPrimaryButton onClick={() => setPayingId(row.id)}>Xác nhận đã chi</RowPrimaryButton>}
                    {employees && <RowMoreMenu label={`Thao tác khác ${row.name}`} items={menuOf(row)} />}
                  </RowActions>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <CardLabels />
      </div>
      {paying && <PayAdvanceDialog advance={paying} payAction={payAction} onClose={() => setPayingId(null)} />}
      {editing && employees && (
        <AdjustmentDialog
          month={editing.paidOn.slice(0, 7)}
          kind="advance"
          editing={{
            id: editing.id,
            employeeId: editing.employeeId,
            day: editing.paidOn,
            amount: editing.amount,
            note: '',
            method: paid ? editing.method : '',
          }}
          receipts={editing.receipts}
          employees={employees}
          rules={[]}
          onClose={() => setEditingId(null)}
        />
      )}
      {confirmDialog}
    </section>
  )
}
