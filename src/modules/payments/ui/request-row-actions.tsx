'use client'

import { RowActions, RowMoreMenu, RowPrimaryButton, type RowMenuItem } from '@/components/row-actions'
import type { PaymentRequestItem } from '../server/requests/service'

/**
 * Dòng ở Đề nghị chi là phiếu đã qua duyệt: việc chính là xác nhận đã chi, việc còn lại nằm trong ⋯ để các dòng
 * thẳng hàng như nhau. Duyệt, sửa và gửi lại phiếu bị từ chối làm ở trang Duyệt.
 */
export function RequestRowActions({
  request,
  onPay,
  onEdit,
  onReopen,
  onDelete,
}: {
  request: PaymentRequestItem
  onPay: () => void
  onEdit: () => void
  onReopen: () => void
  onDelete: () => void
}) {
  const { allowed, code } = request
  const items: RowMenuItem[] = []
  if (allowed.edit) items.push({ key: 'edit', label: 'Sửa', onSelect: onEdit })
  if (allowed.managePaid) items.push({ key: 'reopen', label: 'Hoàn lại để chi lại', onSelect: onReopen })
  if (allowed.remove) items.push({ key: 'delete', label: 'Xoá', onSelect: onDelete })
  return (
    <RowActions>
      {allowed.pay && <RowPrimaryButton onClick={onPay}>Xác nhận đã chi</RowPrimaryButton>}
      {items.length > 0 && <RowMoreMenu label={`Thao tác khác ${code}`} items={items} />}
    </RowActions>
  )
}
