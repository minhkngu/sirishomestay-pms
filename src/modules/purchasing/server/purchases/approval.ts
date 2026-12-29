/** Duyệt lô mua hàng trên quy trình. Trạng thái duyệt của lô đọc từ `record_approvals`. */
import { eq } from 'drizzle-orm'
import { purchases } from '@/db'
import type { DB } from '@/db/client'
import { seesAllFacilities, type AccessContext } from '@/domain/access'
import { ForbiddenError, NotFoundError } from '@/domain/errors'
import { formatVND } from '@/domain/money'
import {
  approverFilter,
  assertWorkflowUnlocked,
  loadAccessContext,
  recordAudit,
  recordDecided,
  recordStates,
  registerWorkflowHandler,
  requireWorkflow,
  submitApproval,
} from '@/modules/platform'

type PurchaseRow = typeof purchases.$inferSelect

/** Một lần duyệt ở bước chi mở cả nhập kho; bước nhập kho chỉ hỏi khi lô chưa phải duyệt lúc tạo. */
const SPEND = ['purchasing', 'spend'] as const

export const purchaseRequestTitle = (row: Pick<PurchaseRow, 'code'>) => `Lô mua ${row.code}`

export const purchaseApprovalStates = (db: Pick<DB, 'select'>, ids: string[]) => recordStates(db, ...SPEND, ids)

export const purchaseApprovalState = async (db: Pick<DB, 'select'>, id: string) =>
  (await purchaseApprovalStates(db, [id])).get(id) ?? null

const approvalInput = (row: PurchaseRow) => ({
  tableKey: SPEND[0],
  actionKey: SPEND[1],
  recordId: row.id,
  amount: row.expectedPrice,
  facilityId: row.facilityId,
  title: purchaseRequestTitle(row),
  summary: [
    { label: 'Món hàng', value: row.name },
    { label: 'Số lượng', value: String(row.quantity) },
    { label: 'Ghi chú', value: row.note },
  ].filter((s) => s.value),
})

/** Còn chờ duyệt hoặc bị từ chối thì chưa ghi được bước sau. */
export const assertPurchaseApproved = (db: Pick<DB, 'select'>, id: string) => assertWorkflowUnlocked(db, ...SPEND, id)

/**
 * Nút Chi tiền: còn chờ, hoặc quy tắc đòi duyệt mà lô chưa được duyệt, thì gửi đơn và dừng (`ApprovalSentError`).
 * Lô bị từ chối thì chặn chứ không tự gửi lại; sửa lô mới gửi lại.
 */
export async function requireSpendApproval(db: DB, ctx: AccessContext, row: PurchaseRow) {
  if ((await purchaseApprovalState(db, row.id)) === 'rejected') await assertPurchaseApproved(db, row.id)
  await requireWorkflow(db, ctx, approvalInput(row))
}

/** Lúc tạo hoặc tăng giá: cần duyệt thì gửi đơn; người tạo là người duyệt được bỏ qua thì ghi đã duyệt. */
export async function askPurchaseApproval(tx: DB, ctx: AccessContext, row: PurchaseRow): Promise<string | null> {
  const input = approvalInput(row)
  const request = await submitApproval(tx, ctx, input)
  if (request) return request.id
  const mustApprove = await approverFilter(tx, ctx, input)
  if (mustApprove(input)) await recordDecided(tx, ctx, input, 'approved')
  return null
}

async function purchaseOf(db: Pick<DB, 'select'>, id: string): Promise<PurchaseRow> {
  const [row] = await db.select().from(purchases).where(eq(purchases.id, id))
  if (!row) throw new NotFoundError()
  return row
}

const inScope = (ctx: AccessContext, facilityId: string | null) =>
  facilityId ? ctx.isAdmin || ctx.facilityIds.has(facilityId) : seesAllFacilities(ctx)

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const summaryOf = (row: PurchaseRow) =>
  `🛒 <b>Mua hàng · ${escape(row.code)}</b>\n${escape(row.name)} (SL ${row.quantity}) · ${formatVND(row.expectedPrice)} ₫`

async function deciderOf(tx: DB, userId: string | null) {
  const ctx = userId ? await loadAccessContext(tx, userId) : null
  if (!ctx) throw new ForbiddenError('Tài khoản không còn hoạt động')
  return ctx
}

async function logDecision(tx: DB, userId: string | null, id: string, verb: string) {
  const row = await purchaseOf(tx, id)
  await recordAudit(tx, await deciderOf(tx, userId), {
    action: 'update',
    entity: 'purchase',
    entityId: id,
    facilityId: row.facilityId ?? undefined,
    summary: `${verb} lô mua hàng ${row.code}`,
  })
}

const detail = async (_db: DB, _ctx: AccessContext, row: { recordId: string | null }) => ({
  href: `/purchasing?open=${row.recordId}`,
})

registerWorkflowHandler(...SPEND, {
  canView: (ctx, row) => inScope(ctx, row.facilityId),
  approved: (tx, row) => logDecision(tx, row.decidedBy, row.recordId!, 'Duyệt'),
  rejected: (tx, row) => logDecision(tx, row.decidedBy, row.recordId!, 'Từ chối'),
  // Rút đơn thì lô không được đi tiếp; sửa lô sẽ gửi duyệt lại.
  withdrawn: async (tx, row) => {
    const lot = await purchaseOf(tx, row.recordId!)
    const requester = await deciderOf(tx, row.requesterId)
    await recordDecided(tx, requester, approvalInput(lot), 'rejected', 'Đã rút đơn duyệt')
  },
  notice: async (db, row) => ({ text: summaryOf(await purchaseOf(db, row.recordId!)) }),
  detail,
})
