import { and, asc, eq, inArray, ne } from 'drizzle-orm'
import { facilities, recordApprovals, userProfiles } from '@/db'
import type { DB } from '@/db/client'
import { canDecideStep, isStepApprover, ruleApplies } from '@/core/workflow-rules'
import type { AccessContext } from '@/domain/access'
import { NotFoundError } from '@/domain/errors'
import { workflowHandler, type ApprovalRow } from './registry'
import { canSeeRow, loadActor, loadWorkflowRules } from './store'

export type WorkflowStep = {
  order: number
  name: string
  status: ApprovalRow['status'] | 'upcoming'
  decidedByName: string
  decidedAt: string | null
  reason: string
}

/** Một lần gửi duyệt, gộp mọi bước; `row` là bước mới nhất. */
export type WorkflowRequest = {
  row: ApprovalRow
  createdAt: string
  requesterName: string
  facilityName: string
  decidedByName: string
  canDecide: boolean
  /** Người xem thuộc danh sách duyệt của bước đang chờ. */
  isApprover: boolean
  steps: WorkflowStep[]
}

/** Dòng thời gian của một lần gửi: các bước đã tạo và các bước còn chờ tới lượt. */
function timelineOf(
  chain: ApprovalRow[],
  pointRules: Awaited<ReturnType<typeof loadWorkflowRules>>,
  nameOf: Map<string, string>,
): WorkflowStep[] {
  const row = chain.at(-1)!
  const steps: WorkflowStep[] = chain.map((s) => ({
    order: s.stepOrder,
    name: s.stepName,
    status: s.status,
    decidedByName: (s.decidedBy && nameOf.get(s.decidedBy)) || '',
    decidedAt: s.decidedAt?.toISOString() ?? null,
    reason: s.rejectReason ?? '',
  }))
  if (row.status === 'pending')
    for (const next of pointRules)
      if (next.stepOrder > row.stepOrder && ruleApplies(next, row))
        steps.push({
          order: next.stepOrder,
          name: next.stepName,
          status: 'upcoming',
          decidedByName: '',
          decidedAt: null,
          reason: '',
        })
  return steps
}

/**
 * Tiến độ duyệt của lần gửi mới nhất của một bản ghi, cho màn của module. Không kiểm quyền: nơi gọi đã kiểm người
 * xem được bản ghi.
 */
export async function recordSteps(db: DB, tableKey: string, actionKey: string, recordId: string) {
  const rows = await db
    .select()
    .from(recordApprovals)
    .where(
      and(
        eq(recordApprovals.tableKey, tableKey),
        eq(recordApprovals.actionKey, actionKey),
        eq(recordApprovals.recordId, recordId),
        ne(recordApprovals.status, 'cancelled'),
      ),
    )
    .orderBy(asc(recordApprovals.createdAt), asc(recordApprovals.stepOrder))
  const last = rows.at(-1)
  // Dòng không gắn quy tắc (đơn cũ chuyển sang) không phải tiến độ duyệt.
  const chain = rows.filter((r) => r.requestId === last?.requestId && r.ruleId)
  if (!chain.length) return []
  const userIds = chain.flatMap((r) => (r.decidedBy ? [r.decidedBy] : []))
  const [rules, people] = await Promise.all([
    loadWorkflowRules(db, { tableKey, actionKey }),
    userIds.length
      ? db
          .select({ id: userProfiles.id, name: userProfiles.fullName })
          .from(userProfiles)
          .where(inArray(userProfiles.id, userIds))
      : [],
  ])
  return timelineOf(chain, rules, new Map(people.map((p) => [p.id, p.name])))
}

/**
 * Đơn người xem liên quan: mình gửi, mình là người duyệt một bước, hoặc mình đã quyết. Đơn đã rút không hiện.
 * ponytail: đọc hết bảng rồi lọc trong bộ nhớ; bảng lớn lên thì lọc trạng thái và người gửi ngay trong truy vấn.
 */
export async function listWorkflowRequests(db: DB, ctx: AccessContext): Promise<WorkflowRequest[]> {
  const rows = await db
    .select()
    .from(recordApprovals)
    .orderBy(asc(recordApprovals.createdAt), asc(recordApprovals.stepOrder))
  if (!rows.length) return []
  const byRequest = Map.groupBy(rows, (r) => r.requestId)
  const userIds = [...new Set(rows.flatMap((r) => [r.requesterId, ...(r.decidedBy ? [r.decidedBy] : [])]))]
  const [rules, actor, people, places] = await Promise.all([
    loadWorkflowRules(db),
    loadActor(db, ctx.userId),
    db
      .select({ id: userProfiles.id, name: userProfiles.fullName })
      .from(userProfiles)
      .where(inArray(userProfiles.id, userIds)),
    db.select({ id: facilities.id, name: facilities.name }).from(facilities),
  ])
  const nameOf = new Map(people.map((p) => [p.id, p.name]))
  const placeOf = new Map(places.map((p) => [p.id, p.name]))

  const watched = new Set<string>()
  const latest = [...byRequest.values()].map((chain) => chain.at(-1)!)
  for (const group of Map.groupBy(latest, (r) => `${r.tableKey}.${r.actionKey}`).values())
    for (const id of (await workflowHandler(group[0]).watches?.(db, ctx, group)) ?? []) watched.add(id)

  const requests = [...byRequest.values()].flatMap((chain) => {
    const row = chain.at(-1)!
    if (row.status === 'cancelled') return []
    const pointRules = rules.filter((r) => r.tableKey === row.tableKey && r.actionKey === row.actionKey)
    const mine = row.requesterId === ctx.userId
    const involved =
      actor.isAdmin || chain.some((s) => s.decidedBy === ctx.userId) || pointRules.some((r) => isStepApprover(r, actor))
    if (!mine && !(involved && canSeeRow(ctx, row)) && !watched.has(row.id)) return []

    const rule = pointRules.find((r) => r.id === row.ruleId)
    const steps = timelineOf(chain, pointRules, nameOf)
    return [
      {
        row,
        createdAt: chain[0].createdAt.toISOString(),
        requesterName: nameOf.get(row.requesterId) ?? '',
        facilityName: (row.facilityId && placeOf.get(row.facilityId)) || '',
        decidedByName: (row.decidedBy && nameOf.get(row.decidedBy)) || '',
        canDecide:
          row.status === 'pending' &&
          canSeeRow(ctx, row) &&
          (rule ? canDecideStep(rule, actor, row.requesterId) : actor.isAdmin),
        isApprover: !!rule && isStepApprover(rule, actor),
        steps,
      },
    ]
  })
  return requests
}

/** Đơn chứa dòng duyệt `id` (liên kết từ tin của một bước cũ vẫn mở được). */
export async function getWorkflowRequest(db: DB, ctx: AccessContext, id: string): Promise<WorkflowRequest> {
  const requests = await listWorkflowRequests(db, ctx)
  const [hit] = await db
    .select({ requestId: recordApprovals.requestId })
    .from(recordApprovals)
    .where(inArray(recordApprovals.id, /^[0-9a-f-]{36}$/i.test(id) ? [id] : []))
  const found = requests.find((r) => r.row.requestId === hit?.requestId)
  if (!found) throw new NotFoundError()
  return found
}
