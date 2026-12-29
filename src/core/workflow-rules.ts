/** Luật thuần của quy trình duyệt: bước nào áp dụng, ai quyết được, nút đã mở chưa. */

export type ApprovalStatusValue = 'pending' | 'approved' | 'rejected' | 'cancelled'

export type WorkflowRule = {
  id: string
  tableKey: string
  actionKey: string
  stepOrder: number
  stepName: string
  enabled: boolean
  /** 0 là mọi mức tiền. */
  minAmount: number
  /** Rỗng là mọi cơ sở. */
  facilityIds: string[]
  onlyNonInternal: boolean
  bypassForApprovers: boolean
  approverRoleIds: string[]
  approverUserIds: string[]
}

export type WorkflowSubject = { amount?: number | null; facilityId?: string | null; internal?: boolean }

export type WorkflowActor = { userId: string; roleIds: string[]; isAdmin: boolean }

/** Không biết số tiền thì coi như đạt ngưỡng: thà duyệt thừa còn hơn lọt. */
export function ruleApplies(rule: WorkflowRule, subject: WorkflowSubject): boolean {
  if (!rule.enabled) return false
  if (rule.onlyNonInternal && subject.internal) return false
  if (rule.facilityIds.length && !(subject.facilityId && rule.facilityIds.includes(subject.facilityId))) return false
  return subject.amount == null || subject.amount >= rule.minAmount
}

export const isStepApprover = (rule: WorkflowRule, actor: WorkflowActor): boolean =>
  actor.isAdmin ||
  rule.approverUserIds.includes(actor.userId) ||
  rule.approverRoleIds.some((id) => actor.roleIds.includes(id))

/** Không tự duyệt đơn mình gửi, trừ quản trị viên. */
export const canDecideStep = (rule: WorkflowRule, actor: WorkflowActor, requesterId: string): boolean =>
  isStepApprover(rule, actor) && (actor.isAdmin || actor.userId !== requesterId)

/** Bước kế tiếp còn phải duyệt sau bước `after`; `null` là đã đủ. */
export function nextStep(
  rules: WorkflowRule[],
  point: { tableKey: string; actionKey: string },
  subject: WorkflowSubject,
  requester: WorkflowActor,
  after = 0,
): WorkflowRule | null {
  return (
    rules
      .filter((r) => r.tableKey === point.tableKey && r.actionKey === point.actionKey && r.stepOrder > after)
      .filter((r) => ruleApplies(r, subject))
      .filter((r) => !(r.bypassForApprovers && isStepApprover(r, requester)))
      .sort((a, b) => a.stepOrder - b.stepOrder)[0] ?? null
  )
}

export type GateState = 'unlocked' | 'pending' | 'rejected'

/** Trạng thái quy trình của một bản ghi: `none` là chưa từng qua bước duyệt nào. */
export type WorkflowState = 'none' | 'pending' | 'rejected' | 'approved'

/** Còn bước chờ hoặc bị từ chối thì nút bước sau đóng. */
export const isWorkflowBlocked = (state: WorkflowState) => state === 'pending' || state === 'rejected'

/**
 * Trạng thái một nút theo các dấu duyệt của một đơn, xếp theo thời gian tạo.
 * Không có dấu nào là không phải duyệt; đơn đã rút cũng không khoá.
 */
export function gateState(approvals: { status: ApprovalStatusValue }[]): GateState {
  if (approvals.some((a) => a.status === 'pending')) return 'pending'
  const last = approvals.filter((a) => a.status !== 'cancelled').at(-1)
  return last?.status === 'rejected' ? 'rejected' : 'unlocked'
}
