import { StatusChip, type StatusTone } from '@/components/status-chip'
import { Timeline, TimelineItem } from '@/components/timeline'
import { formatMomentVN } from '@/domain/dates'
import type { WorkflowStep } from '../server/workflows/feed'

const STEP: Record<WorkflowStep['status'], { label: string; tone: StatusTone; dot: string }> = {
  approved: { label: 'Đã duyệt', tone: 'ok', dot: 'bg-primary' },
  rejected: { label: 'Từ chối', tone: 'danger', dot: 'bg-destructive' },
  pending: { label: 'Đang chờ', tone: 'warn', dot: 'bg-[var(--status-warn-fg)]' },
  upcoming: { label: 'Chưa tới', tone: 'muted', dot: 'border border-muted-foreground/60 bg-card' },
  cancelled: { label: 'Đã rút', tone: 'muted', dot: 'bg-muted-foreground/50' },
}

/** Dòng thời gian các bước duyệt của một đơn: đã qua bước nào, đang chờ ai, còn bước nào. */
export function ApprovalTimeline({ steps }: { steps: WorkflowStep[] }) {
  return (
    <Timeline title="Tiến độ duyệt">
      {steps.map((step, index) => (
        <TimelineItem
          key={`${step.order}:${index}`}
          dot={STEP[step.status].dot}
          line={step.status === 'approved' ? 'bg-primary' : undefined}
        >
          <p className="flex flex-wrap items-center gap-2">
            <span className="font-medium">
              Bước {step.order}: {step.name}
            </span>
            <StatusChip tone={STEP[step.status].tone}>{STEP[step.status].label}</StatusChip>
          </p>
          {step.decidedAt && (
            <p className="text-muted-foreground">
              {step.decidedByName} · {formatMomentVN(step.decidedAt)}
              {step.reason && ` · ${step.reason}`}
            </p>
          )}
        </TimelineItem>
      ))}
    </Timeline>
  )
}
