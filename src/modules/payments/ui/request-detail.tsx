'use client'

import Link from 'next/link'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { FormDialog } from '@/components/form-dialog'
import { PageHeader } from '@/components/page-header'
import { useInRouteModal } from '@/components/route-modal-context'
import { Timeline, TimelineItem } from '@/components/timeline'
import { Button } from '@/components/ui/button'
import { RowMoreMenu, type RowMenuItem } from '@/components/row-actions'
import { useConfirm } from '@/components/use-confirm'
import { VN_TIME_ZONE } from '@/domain/dates'
import { formatVND } from '@/domain/money'
import { decideWorkflowAction } from '@/modules/platform/actions'
import { ApprovalTimeline, AttachmentPhotos, FileUpload } from '@/modules/platform/ui'
import { deletePaymentRequestAction, reopenPaidRequestAction } from '../actions'
import {
  INTERNAL_TAG,
  bankText,
  canAdjustAmount,
  groupLabels,
  isAwaitingApproval,
  isLump,
  surchargeText,
  requestTotalBeforeAdjustment,
  groupOf,
  LINE_GROUP_LABELS,
  REQUEST_EVENT_LABELS,
  sourceHref,
  SOURCE_STATE_NOTES,
} from '../domain/payment-request'
import type { PaymentRequestDetail } from '../server/requests/service'
import type { RequestFormData } from '../server/requests/sources'
import { AdjustDialog } from './adjust-dialog'
import { DeletePaidDialog, PayDialog, RejectDialog, useRequestAction } from './request-dialogs'
import { RequestForm } from './request-form'
import { StatusChip } from '@/components/status-chip'
import { RequestStatusChip } from './status'

/** `lineId`: ảnh của một khoản hoàn tiền khách; null là chứng từ chung của phiếu. */
export type RequestAttachment = { id: string; name: string; isImage: boolean; lineId: string | null }

const when = (date: Date) =>
  new Intl.DateTimeFormat('vi-VN', {
    timeZone: VN_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date)

/** Chấm của dòng lịch sử: xanh là bước thường, đậm là khoản chi, đỏ là bị từ chối. */
const EVENT_DOTS: Record<string, string> = { paid: 'bg-foreground/60', returned: 'bg-destructive' }

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 border-b border-border/50 py-2 text-[13px] last:border-0">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium">{children}</dd>
    </div>
  )
}

export function RequestDetail({
  request,
  attachments,
  formData,
  approvalOnly = false,
}: {
  request: PaymentRequestDetail
  attachments: RequestAttachment[]
  /** null khi người xem không sửa được phiếu. */
  formData: RequestFormData | null
  /** Mở từ trang Duyệt: duyệt, từ chối; phiếu chưa duyệt xong thì sửa, gửi lại, rút ngay tại đây. */
  approvalOnly?: boolean
}) {
  const router = useRouter()
  const inModal = useInRouteModal()
  // Phiếu chưa duyệt xong sống ở trang Duyệt; duyệt xong mới sang Đề nghị chi.
  const blocked = isAwaitingApproval(request)
  const listHref = approvalOnly || blocked ? '/approvals' : '/payments'
  const [dialog, setDialog] = useState<'reject' | 'pay' | 'edit' | 'deletePaid' | null>(null)
  const [adjusting, setAdjusting] = useState<number | 'total' | null>(null)
  const { lines } = request.data
  const lump = isLump(request.data)
  const { pending, run } = useRequestAction()
  const { ask, dialog: confirmDialog } = useConfirm()
  const version = { id: request.id, revision: request.revision }
  const { allowed, approvalId } = request
  const decision = approvalId ? { approvalId, amount: request.amount } : null
  const open = setDialog
  const general = attachments.filter((a) => !a.lineId)
  const images = general.filter((a) => a.isImage)
  const documents = general.filter((a) => !a.isImage)
  const linePhotos = (lineId: string | undefined) => (lineId ? attachments.filter((a) => a.lineId === lineId) : [])
  const photoCounts = Object.fromEntries(lines.flatMap((l) => (l.id ? [[l.id, linePhotos(l.id).length] as const] : [])))

  // Duyệt, từ chối, chỉnh giá làm ở trang Duyệt; chi và hoàn lại làm ở Đề nghị chi.
  const manage = !approvalOnly || blocked
  const canEdit = manage && allowed.edit && !!formData
  const rejected = request.status === 'open' && request.workflowState === 'rejected'
  const resubmit = rejected && canEdit
  const attach = manage && allowed.attach
  const remove = () =>
    request.status === 'paid'
      ? setDialog('deletePaid')
      : ask({
          title: blocked && request.mine ? 'Rút phiếu này?' : 'Xoá phiếu này?',
          description: `${request.code}, ${formatVND(request.amount)} ₫. Chứng từ đính kèm cũng bị xoá, phiếu mất khỏi cả trang Duyệt.`,
          onConfirm: () =>
            run(
              () => deletePaymentRequestAction(request.id),
              'Đã xoá phiếu',
              () => (inModal ? router.back() : router.push(listHref)),
              true,
            ),
        })
  const menuItems: RowMenuItem[] = []
  if (manage) {
    if (allowed.managePaid)
      menuItems.push({
        key: 'reopen',
        label: 'Hoàn lại để chi lại',
        disabled: pending,
        onSelect: () =>
          ask({
            title: 'Hoàn lại phiếu này?',
            description: `${request.code}, ${formatVND(request.amount)} ₫. Các khoản đã ghi được gỡ, tiền mặt về lại Quỹ kế toán, phiếu về Chờ chi.`,
            confirmLabel: 'Hoàn lại',
            onConfirm: () => run(() => reopenPaidRequestAction(request.id), 'Đã đưa phiếu về Chờ chi', undefined, true),
          }),
      })
    if (allowed.remove)
      menuItems.push({
        key: 'delete',
        label: blocked && request.mine ? 'Rút phiếu' : 'Xoá',
        disabled: pending,
        onSelect: remove,
      })
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      {!inModal && (
        <Link prefetch={false} href={listHref} className="text-[13px] text-muted-foreground hover:text-foreground">
          Quay lại danh sách
        </Link>
      )}
      <PageHeader
        title={`${request.code} · ${request.title}`}
        actions={
          <>
            {approvalOnly && !blocked && (allowed.edit || allowed.remove) && (
              // Phiếu đã duyệt xong: sửa, xoá, chi ở trang Đề nghị chi.
              <Button
                variant="outline"
                nativeButton={false}
                render={<Link prefetch={false} href={`/payments/${request.id}`} />}
              >
                Mở ở Đề nghị chi
              </Button>
            )}
            {/* Sửa được thì nút Sửa luôn đứng ngoài, không nằm trong ⋯. */}
            {canEdit && !resubmit && (
              <Button variant="outline" onClick={() => open('edit')}>
                Sửa
              </Button>
            )}
            {resubmit && <Button onClick={() => open('edit')}>Sửa và gửi lại</Button>}
            {!approvalOnly && allowed.pay && <Button onClick={() => open('pay')}>Xác nhận đã chi</Button>}
            {approvalOnly && decision && (
              <>
                <Button variant="outline" onClick={() => open('reject')}>
                  Từ chối
                </Button>
                <Button
                  disabled={pending}
                  onClick={() =>
                    run(
                      () => decideWorkflowAction({ id: decision.approvalId, approve: true, amount: decision.amount }),
                      'Đã duyệt',
                      () => router.refresh(),
                      true,
                    )
                  }
                >
                  Duyệt
                </Button>
              </>
            )}
            {menuItems.length > 0 && <RowMoreMenu label={`Thao tác khác ${request.code}`} items={menuItems} />}
          </>
        }
      />

      {rejected && (
        <p
          role="alert"
          className="rounded-xl border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] px-3 py-2 text-[13px] text-[var(--status-danger-fg)]"
        >
          Bị từ chối: {request.rejectReason}
        </p>
      )}

      <section className="rounded-2xl border border-border/80 bg-card px-4 py-1">
        <dl>
          <Row label="Số tiền">
            {requestTotalBeforeAdjustment(request.data) !== request.amount && (
              <s className="mr-2 font-normal text-muted-foreground tabular-nums">
                {formatVND(requestTotalBeforeAdjustment(request.data))}
              </s>
            )}
            <span className="text-base tabular-nums">{formatVND(request.amount)} ₫</span>
          </Row>
          <Row label="Trạng thái">
            <RequestStatusChip status={request.status} workflowState={request.workflowState} step={request.stepName} />
          </Row>
          <Row label="Loại">{groupLabels(lines)}</Row>
          {request.data.internal && (
            <Row label="Phạm vi">
              <StatusChip tone="plain">{INTERNAL_TAG}</StatusChip>
            </Row>
          )}
          {request.facilityName && <Row label="Cơ sở">{request.facilityName}</Row>}
          <Row label="Người nhận">
            {request.payee}
            {lines[0].payee.phone && `, ${lines[0].payee.phone}`}
          </Row>
          <Row label="Tài khoản">
            <span className="tabular-nums">{bankText(lines[0].payee) || 'Chưa có số tài khoản'}</span>
          </Row>
          <Row label="Người gửi">{request.creatorName}</Row>
          {request.note && <Row label="Ghi chú">{request.note}</Row>}
        </dl>
      </section>

      {request.steps.length > 0 && <ApprovalTimeline steps={request.steps} />}

      <section className="space-y-2">
        <h2 className="text-sm font-semibold">{lines.length} khoản chi</h2>
        <ul className="rounded-2xl border border-border/80 bg-card px-4">
          {lines.map((line, index) => {
            const href = sourceHref(line)
            return (
              <li
                key={index}
                id={`khoan-${index + 1}`}
                className="scroll-mt-20 space-y-1 border-b border-border/50 py-3 text-[13px] last:border-0"
              >
                <div className="flex justify-between gap-4">
                  <p className="min-w-0 font-medium">{line.title}</p>
                  {!lump && (
                    <p className="shrink-0 font-semibold tabular-nums">
                      {line.adjustment && (
                        <s className="mr-2 font-normal text-muted-foreground">{formatVND(line.adjustment.from)}</s>
                      )}
                      {formatVND(line.amount)}
                    </p>
                  )}
                </div>
                {line.adjustment && (
                  <p>
                    Lý do điều chỉnh: <span className="font-medium">{line.adjustment.reason}</span>
                    <span className="text-muted-foreground">
                      {' '}
                      ({line.adjustment.byName}, {when(new Date(line.adjustment.at))})
                    </span>
                  </p>
                )}
                <p className="text-muted-foreground">
                  {[LINE_GROUP_LABELS[groupOf(line.type)], line.facilityName].filter(Boolean).join(', ')}
                  {href && line.sourceState === 'ok' && (
                    <>
                      {' · '}
                      <Link
                        prefetch={false}
                        href={href}
                        // Quay lại từ khoản gốc thì phiếu mở đúng dòng đang xem.
                        onClick={() => window.history.replaceState(window.history.state, '', `#khoan-${index + 1}`)}
                        className="font-medium text-primary underline-offset-2 hover:underline"
                      >
                        Mở khoản gốc
                      </Link>
                    </>
                  )}
                  {line.sourceState && line.sourceState !== 'ok' && <> · {SOURCE_STATE_NOTES[line.sourceState]}</>}
                </p>
                {(line.note || line.id) && (
                  <div className="space-y-1.5 pt-1">
                    {line.note && <p className="whitespace-pre-line">Ghi chú: {line.note}</p>}
                    {linePhotos(line.id).length > 0 ? (
                      <AttachmentPhotos photos={linePhotos(line.id)} readOnly={!attach} />
                    ) : (
                      line.type === 'manual_refund' && (
                        <p className="font-medium text-destructive">
                          Chưa có hình ảnh, phiếu chưa duyệt, chưa chi được.
                        </p>
                      )
                    )}
                    {attach && line.id && (
                      <FileUpload
                        ownerType="payment_request"
                        ownerId={request.id}
                        meta={{ lineId: line.id }}
                        accept="image/*"
                        multiple
                        variant="outline"
                        size="sm"
                        label="Thêm ảnh"
                      />
                    )}
                  </div>
                )}
                {approvalOnly && allowed.adjust && !lump && canAdjustAmount(line.type) && (
                  <Button variant="outline" size="sm" onClick={() => setAdjusting(index)}>
                    Điều chỉnh giá
                  </Button>
                )}
              </li>
            )
          })}
        </ul>
        {!!request.data.surcharge && (
          <div className="flex items-center justify-between gap-4 rounded-2xl border border-border/80 bg-card px-4 py-3 text-[13px]">
            <p className="font-medium">{surchargeText(request.data.surcharge, request.data.surchargeNote)}</p>
            <p className="font-semibold tabular-nums">Tổng {formatVND(request.amount)} ₫</p>
          </div>
        )}
        {lump && (
          <div className="space-y-1 rounded-2xl border border-border/80 bg-card px-4 py-3 text-[13px]">
            <div className="flex items-center justify-between gap-4">
              <p className="font-medium">Tổng</p>
              <p className="font-semibold tabular-nums">
                {request.data.lumpAdjustment && (
                  <s className="mr-2 font-normal text-muted-foreground">
                    {formatVND(request.data.lumpAdjustment.from)}
                  </s>
                )}
                {formatVND(request.amount)} ₫
              </p>
            </div>
            {request.data.lumpAdjustment && (
              <p>
                Lý do điều chỉnh: <span className="font-medium">{request.data.lumpAdjustment.reason}</span>
                <span className="text-muted-foreground">
                  {' '}
                  ({request.data.lumpAdjustment.byName}, {when(new Date(request.data.lumpAdjustment.at))})
                </span>
              </p>
            )}
            {approvalOnly && allowed.adjust && (
              <Button variant="outline" size="sm" onClick={() => setAdjusting('total')}>
                Điều chỉnh tổng
              </Button>
            )}
          </div>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Chứng từ</h2>
        {images.length > 0 && <AttachmentPhotos photos={images} readOnly={!attach} />}
        {documents.map((d) => (
          <a
            key={d.id}
            href={`/api/files/${d.id}`}
            target="_blank"
            rel="noreferrer"
            className="block text-[13px] font-medium text-primary underline-offset-2 hover:underline"
          >
            {d.name || 'Tệp PDF'}
          </a>
        ))}
        {general.length === 0 && <p className="text-[13px] text-muted-foreground">Chưa có chứng từ.</p>}
        {attach && (
          <FileUpload
            ownerType="payment_request"
            ownerId={request.id}
            accept="image/*,application/pdf"
            multiple
            variant="outline"
            size="sm"
            label="Thêm chứng từ"
          />
        )}
      </section>

      <Timeline title="Lịch sử">
        {[...request.events].reverse().map((event) => (
          <TimelineItem key={event.id} dot={EVENT_DOTS[event.action] ?? 'bg-primary'}>
            <p className="font-medium">{REQUEST_EVENT_LABELS[event.action] ?? event.action}</p>
            <p className="text-muted-foreground">
              {event.actorName}, {when(event.createdAt)}
            </p>
            {event.note && <p className="whitespace-pre-line">{event.note}</p>}
          </TimelineItem>
        ))}
      </Timeline>

      <RejectDialog target={dialog === 'reject' ? decision : null} onClose={() => setDialog(null)} />
      <PayDialog target={dialog === 'pay' ? request : null} onClose={() => setDialog(null)} />
      <DeletePaidDialog
        target={dialog === 'deletePaid' ? request : null}
        onClose={() => setDialog(null)}
        onDone={() => (inModal ? router.back() : router.push(listHref))}
      />

      {formData && (
        <FormDialog title="Sửa phiếu" open={dialog === 'edit'} onOpenChange={(o) => !o && setDialog(null)}>
          {dialog === 'edit' && (
            <RequestForm options={formData} editing={request} linePhotos={photoCounts} onDone={() => setDialog(null)} />
          )}
        </FormDialog>
      )}
      <AdjustDialog
        target={
          adjusting === null
            ? null
            : adjusting === 'total'
              ? { ...version, title: 'Tổng của phiếu', amount: request.amount }
              : { ...version, index: adjusting, title: lines[adjusting].title, amount: lines[adjusting].amount }
        }
        onClose={() => setAdjusting(null)}
      />
      {confirmDialog}
    </div>
  )
}
