'use client'

import { InfoIcon as Info } from '@phosphor-icons/react/ssr'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState, type ComponentProps } from 'react'
import { EmptyState } from '@/components/list/empty-state'
import { Pager } from '@/components/list/pager'
import { ParamChips } from '@/components/list/param-chips'
import { SummaryStrip } from '@/components/list/summary-strip'
import { useTableFilter } from '@/components/list/table-filter'
import { toolbarSearch } from '@/components/list/toolbar-style'
import { useListParam, usePager } from '@/components/list/use-list-params'
import { PageHeader } from '@/components/page-header'
import { StatusChip } from '@/components/status-chip'
import { CardLabels } from '@/components/table-cards'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useConfirm } from '@/components/use-confirm'
import { formatDateVN, todayVN } from '@/domain/dates'
import { formatVND } from '@/domain/money'
import { PAYMENT_METHOD_DISPLAY_LABELS } from '@/domain/payment-labels'
import { removeDiacritics } from '@/domain/text'
import { PayableAdvances } from '@/modules/hr-payroll/ui'
import { cn } from '@/lib/utils'
import { deletePaymentRequestAction, reopenPaidRequestAction } from '../actions'
import {
  groupLabels,
  INTERNAL_TAG,
  PAID_METHOD_LABELS,
  REQUEST_STATUS_LABELS,
  type RequestStatus,
} from '../domain/payment-request'
import type { PaymentRequestItem } from '../server/requests/service'
import { DeletePaidDialog, EditDialog, PayDialog, useRequestAction } from './request-dialogs'
import { RequestPeek } from './request-peek'
import { RequestRowActions } from './request-row-actions'

/** Hai tab theo đúng hai trạng thái của tiền. */
const isTab = (value: string | null): value is RequestStatus => value === 'open' || value === 'paid'

const EMPTY_TITLES: Record<RequestStatus, string> = { open: 'Không có phiếu chờ chi', paid: 'Chưa chi phiếu nào' }
const HEADINGS: Record<RequestStatus, string> = { open: 'Phiếu chờ chi', paid: 'Phiếu đã chi' }

type AdvanceProps = ComponentProps<typeof PayableAdvances>
type AdvanceRow = AdvanceProps['rows'][number]
/** Một dòng để tìm và lọc chung: phiếu chi hoặc khoản ứng lương. */
type Entry = { request: PaymentRequestItem; advance?: never } | { request?: never; advance: AdvanceRow; paid: boolean }

const NO_FACILITY_TEXT = 'Không theo cơ sở'
const searchable = (text: string) => removeDiacritics(text).toLowerCase().replace(/\s+/g, ' ').trim()
const textOf = ({ request: r, advance }: Entry) =>
  searchable(
    r
      ? [r.code, r.title, groupLabels(r.data.lines), r.payee, r.creatorName, r.facilityName].join(' ')
      : `${advance.name} Ứng lương`,
  )
const sumOf = (list: { amount: number }[]) => list.reduce((total, item) => total + item.amount, 0)

export function PaymentList({
  rows,
  advances,
  employees,
  payAdvanceAction,
  sheetHref,
}: {
  rows: PaymentRequestItem[]
  /** Ứng lương chờ chi và đã chi; người không được chi nhận hai danh sách rỗng. */
  advances: { due: AdvanceRow[]; paid: AdvanceRow[] }
  employees?: AdvanceProps['employees']
  payAdvanceAction: AdvanceProps['payAction']
  sheetHref?: string
}) {
  // Mở popup phiếu thì URL đổi sang trang của phiếu: giữ nguyên tab đang xem ở phía sau.
  const onList = usePathname() === '/payments'
  const param = useListParam('status')
  const fromUrl = isTab(param) ? param : 'open'
  const [tab, setTab] = useState(fromUrl)
  if (onList && tab !== fromUrl) setTab(fromUrl)

  const [search, setSearch] = useState('')
  const needle = searchable(search)
  const entries: Entry[] = [
    ...rows.map((request) => ({ request })),
    ...advances.due.map((advance) => ({ advance, paid: false })),
    ...advances.paid.map((advance) => ({ advance, paid: true })),
  ]
  const {
    filtered: matched,
    controls,
    active,
    filterKey,
  } = useTableFilter(needle ? entries.filter((e) => textOf(e).includes(needle)) : entries, [
    {
      id: 'kind',
      label: 'Loại',
      value: (e: Entry) => (e.request ? groupLabels(e.request.data.lines) : 'Ứng lương'),
    },
    { id: 'payee', label: 'Người nhận', value: (e) => (e.request ? e.request.payee : e.advance.name) },
    { id: 'facility', label: 'Cơ sở', value: (e) => e.request?.facilityName || NO_FACILITY_TEXT },
    { id: 'creator', label: 'Người gửi', value: (e) => e.request?.creatorName },
    {
      id: 'date',
      label: 'Ngày gửi',
      type: 'date',
      // Khoản ứng đã chi chỉ còn ngày chi, nên không có ngày gửi để lọc.
      value: (e) => (e.request ? todayVN(e.request.createdAt) : e.paid ? '' : e.advance.paidOn),
    },
    { id: 'amount', label: 'Số tiền', type: 'number', value: (e) => (e.request ?? e.advance).amount },
    {
      id: 'paidAt',
      label: 'Ngày ghi nhận chi',
      type: 'date',
      value: (e) => (e.request ? (e.request.paidAt ? todayVN(e.request.paidAt) : '') : e.paid ? e.advance.paidOn : ''),
    },
    {
      id: 'method',
      label: 'Hình thức chi',
      value: (e) =>
        e.request
          ? e.request.payMethod && PAID_METHOD_LABELS[e.request.payMethod]
          : e.paid
            ? PAYMENT_METHOD_DISPLAY_LABELS[e.advance.method]
            : '',
    },
  ])
  // Dải tổng quan, số đếm trên tab và bảng cùng tính từ kết quả tìm và lọc.
  const requests = matched.flatMap((e) => (e.request ? [e.request] : []))
  const due = matched.flatMap((e) => (e.advance && !e.paid ? [e.advance] : []))
  const paidAdvances = matched.flatMap((e) => (e.advance && e.paid ? [e.advance] : []))
  const tabRows = requests.filter((r) => r.status === tab)
  const advanceRows = tab === 'paid' ? paidAdvances : due
  const { pageRows, pager } = usePager(tabRows, 'payments', `${tab}|${filterKey}|${needle}`)

  const [dialog, setDialog] = useState<{ kind: 'pay' | 'edit' | 'deletePaid'; id: string } | null>(null)
  const targetOf = (kind: 'pay' | 'edit' | 'deletePaid') =>
    (dialog?.kind === kind && rows.find((r) => r.id === dialog.id)) || null
  const close = () => setDialog(null)
  const { run } = useRequestAction()
  const { ask, dialog: confirmDialog } = useConfirm()
  const remove = (r: PaymentRequestItem) =>
    r.status === 'paid'
      ? setDialog({ kind: 'deletePaid', id: r.id })
      : ask({
          title: 'Xoá phiếu này?',
          description: `${r.code}, ${formatVND(r.amount)} ₫. Chứng từ đính kèm cũng bị xoá, phiếu mất khỏi cả trang Duyệt.`,
          onConfirm: () => run(() => deletePaymentRequestAction(r.id), 'Đã xoá phiếu', undefined, true),
        })
  const reopen = (r: PaymentRequestItem) =>
    ask({
      title: 'Hoàn lại phiếu này?',
      description: `${r.code}, ${formatVND(r.amount)} ₫. Các khoản đã ghi được gỡ, tiền mặt về lại Quỹ kế toán, phiếu về Chờ chi.`,
      confirmLabel: 'Hoàn lại',
      onConfirm: () => run(() => reopenPaidRequestAction(r.id), 'Đã đưa phiếu về Chờ chi', undefined, true),
    })

  const stat = (label: string, list: { amount: number }[], detail: string) => ({
    label,
    value: formatVND(sumOf(list)),
    unit: '₫',
    detail: `${list.length} ${detail}`,
  })
  const open = requests.filter((r) => r.status === 'open')
  const toPay = [...open, ...due]
  const spent = [...requests.filter((r) => r.status === 'paid'), ...paidAdvances]

  return (
    <div className="space-y-4">
      <PageHeader
        title="Đề nghị chi"
        description="Phiếu chờ chi và đã chi. Chi tiền mặt tự trừ vào Quỹ kế toán."
        actions={
          <Button data-add nativeButton={false} render={<Link prefetch={false} href="/payments/new" />}>
            Lập phiếu
          </Button>
        }
      />
      {/* Hiện cả trên điện thoại: phiếu vừa lập hoặc vừa sửa không thấy ở đây là do đang ở trang Duyệt. */}
      <p role="note" className="flex gap-2 rounded-xl border border-border/80 bg-card px-3 py-2 text-[13px]">
        <Info aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />
        <span>
          Chỉ phiếu đã duyệt (hoặc không cần duyệt) mới hiện ở đây. Phiếu đang chờ duyệt hoặc bị từ chối nằm ở trang{' '}
          <Link prefetch={false} href="/approvals" className="font-medium text-primary underline underline-offset-2">
            Duyệt
          </Link>
          .
        </span>
      </p>
      {/* Ô đầu là việc người chi cần làm: điện thoại hiện to cả hàng. */}
      <SummaryStrip items={[stat(REQUEST_STATUS_LABELS.open, toPay, 'khoản'), stat('Đã chi', spent, 'khoản')]} />
      <ParamChips
        param="status"
        defaultValue={onList ? 'open' : tab}
        items={[
          { value: 'open', label: REQUEST_STATUS_LABELS.open, count: toPay.length },
          { value: 'paid', label: REQUEST_STATUS_LABELS.paid, count: spent.length },
        ]}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Input
          type="search"
          aria-label="Tìm phiếu"
          placeholder="Tìm mã, người nhận, người gửi…"
          className={cn(toolbarSearch, 'w-full bg-card md:w-72')}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div data-filters className="contents">
          {controls}
        </div>
      </div>
      {tabRows.length > 0 && (
        <h2 className="text-sm font-semibold">
          {HEADINGS[tab]} ({tabRows.length}) · <span className="tabular-nums">{formatVND(sumOf(tabRows))} ₫</span>
        </h2>
      )}
      {tabRows.length === 0 ? (
        // Chỉ có khoản ứng thì không cần thêm khung "không có phiếu".
        advanceRows.length === 0 && (
          <EmptyState title={active || needle ? 'Không có kết quả phù hợp' : EMPTY_TITLES[tab]} />
        )
      ) : (
        <div>
          <div className="overflow-x-auto rounded-2xl border border-border/80 bg-card">
            <Table data-cards className="lg:[&_td]:px-2 lg:[&_th]:px-2">
              <TableHeader>
                <TableRow>
                  <TableHead>Mã</TableHead>
                  <TableHead>Loại</TableHead>
                  <TableHead>Người nhận</TableHead>
                  <TableHead>Người gửi</TableHead>
                  <TableHead>{tab === 'paid' ? 'Ngày chi' : 'Ngày gửi'}</TableHead>
                  {tab === 'paid' && <TableHead>Hình thức chi</TableHead>}
                  <TableHead className="text-right">Số tiền</TableHead>
                  <TableHead aria-label="Thao tác" />
                </TableRow>
              </TableHeader>
              <TableBody className="tabular-nums">
                {pageRows.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell data-m="title">
                      <Link
                        prefetch={false}
                        href={`/payments/${r.id}`}
                        className="font-medium text-primary underline-offset-2 hover:underline"
                      >
                        {r.code}
                      </Link>
                      {r.data.internal && (
                        <StatusChip tone="plain" className="ml-1.5">
                          {INTERNAL_TAG}
                        </StatusChip>
                      )}
                    </TableCell>
                    <TableCell data-m="meta" className="min-w-24 whitespace-normal">
                      <RequestPeek request={r} />
                    </TableCell>
                    <TableCell data-m="line">{r.payee}</TableCell>
                    <TableCell data-m="meta">{r.creatorName}</TableCell>
                    <TableCell data-m="foot">
                      {tab !== 'paid'
                        ? formatDateVN(todayVN(r.createdAt))
                        : r.paidAt
                          ? formatDateVN(todayVN(r.paidAt))
                          : '—'}
                    </TableCell>
                    {tab === 'paid' && (
                      <TableCell data-m="meta">{r.payMethod ? PAID_METHOD_LABELS[r.payMethod] : '—'}</TableCell>
                    )}
                    <TableCell data-m="value" className="text-right font-semibold">
                      {formatVND(r.amount)}
                      <span className="lg:hidden"> ₫</span>
                    </TableCell>
                    <TableCell data-m="tools">
                      <RequestRowActions
                        request={r}
                        onPay={() => setDialog({ kind: 'pay', id: r.id })}
                        onEdit={() => setDialog({ kind: 'edit', id: r.id })}
                        onReopen={() => reopen(r)}
                        onDelete={() => remove(r)}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <CardLabels />
          </div>
          <Pager {...pager} />
        </div>
      )}
      <PayableAdvances
        key={tab}
        status={tab === 'paid' ? 'paid' : 'pending'}
        rows={advanceRows}
        employees={employees}
        payAction={payAdvanceAction}
        sheetHref={sheetHref}
      />
      <PayDialog target={targetOf('pay')} onClose={close} />
      <EditDialog target={targetOf('edit')} onClose={close} />
      <DeletePaidDialog target={targetOf('deletePaid')} onClose={close} />
      {confirmDialog}
    </div>
  )
}
