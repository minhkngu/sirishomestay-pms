import { StatusChip, type StatusTone } from '@/components/status-chip'
import type { WorkflowState } from '@/core/workflow-rules'
import { REQUEST_STATUS_LABELS, type RequestStatus } from '../domain/payment-request'

const TONES: Record<RequestStatus, StatusTone> = {
  // Xanh dương: `info` là xanh thương hiệu, gần trùng `ok` của Đã chi.
  open: 'blue',
  paid: 'ok',
}

/** Trạng thái tiền; phiếu chờ chi còn vướng quy trình thì nói đang chờ ở bước nào hoặc đã bị từ chối. */
export function RequestStatusChip({
  status,
  workflowState,
  step,
}: {
  status: RequestStatus
  workflowState?: WorkflowState
  step?: string
}) {
  if (status === 'open' && workflowState === 'pending')
    return <StatusChip tone="warn">{step && step !== 'Duyệt' ? `Chờ ${step}` : 'Chờ duyệt'}</StatusChip>
  if (status === 'open' && workflowState === 'rejected') return <StatusChip tone="danger">Bị từ chối</StatusChip>
  return <StatusChip tone={TONES[status]}>{REQUEST_STATUS_LABELS[status]}</StatusChip>
}
