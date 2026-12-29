import type { StatusTone } from '@/components/status-chip'
import type { ApprovalKind, ApprovalState } from '@/domain/approvals'
import { formatMomentVN } from '@/domain/dates'

export const STATE_TONES: Record<ApprovalState, StatusTone> = { waiting: 'warn', done: 'ok', rejected: 'danger' }

export const dateText = formatMomentVN

export const KIND_TONES: Record<ApprovalKind, StatusTone> = {
  payment: 'blue',
  attendance: 'violet',
  advance: 'pink',
  invoice: 'warn',
  purchase: 'info',
  other: 'muted',
}
