import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { facilities, purchases, roles, userFacilities, userProfiles, userRoles, workflowRules } from '@/db'
import type { DB } from '@/db/client'
import type { AccessContext } from '@/domain/access'
import { ApprovalSentError, ForbiddenError, ValidationError } from '@/domain/errors'
import { toActionResult } from '@/lib/action-result'
import { canDecideRow, decideApproval, loadAccessContext, pendingApproval } from '@/modules/platform'
import { createPurchase, receivePurchase, spendOnPurchase } from '@/modules/purchasing'
import { purchaseApprovalState } from '@/modules/purchasing/server/purchases/approval'
import { createTestDb } from '../helpers/db'
import { setGate } from '../helpers/approvers'

const context = (name: string, over: Partial<AccessContext> = {}): AccessContext => ({
  userId: crypto.randomUUID(),
  email: `${name}@x.com`,
  fullName: name,
  permissions: new Set(['purchasing', 'assets']),
  facilityIds: new Set(),
  isAdmin: false,
  ...over,
})

describe('quy tắc duyệt', () => {
  let db: DB
  let facilityId: string
  let buyer: AccessContext
  let admin: AccessContext
  let approverId: string
  const approver = async () => (await loadAccessContext(db, approverId))!
  const create = async (expectedPrice: number, ctx = buyer) => {
    const { purchaseId } = await createPurchase(db, ctx, { facilityId, name: 'Đệm', quantity: 1, expectedPrice })
    const [row] = await db.select().from(purchases).where(eq(purchases.id, purchaseId))
    return { ...row, approvalStatus: await purchaseApprovalState(db, row.id) }
  }
  const decide = async (by: AccessContext, id: string, reason?: string) =>
    decideApproval(db, by, {
      id: (await pendingApproval(db, 'purchasing', 'spend', id))!.id,
      approve: !reason,
      reason: reason ?? '',
    })

  beforeEach(async () => {
    db = await createTestDb()
    const [facility] = await db.insert(facilities).values({ code: 'A', name: 'Toà A' }).returning()
    facilityId = facility.id
    buyer = context('mua', { facilityIds: new Set([facilityId]) })
    admin = context('admin', { isAdmin: true })
    approverId = crypto.randomUUID()
    await db.insert(userProfiles).values(
      [buyer.userId, admin.userId, approverId].map((id) => ({
        id,
        email: `${id}@x.com`,
        fullName: 'Người',
        isAdmin: id === admin.userId,
      })),
    )
    await db.insert(userFacilities).values({ userId: approverId, facilityId })
  })

  it('tắt: lô mua không cần duyệt', async () => {
    await setGate(db, 'purchases.approve', { mode: 'off' })
    expect((await create(9_000_000)).approvalStatus).toBeNull()
  })

  it('dưới ngưỡng qua thẳng, đạt ngưỡng thì chờ duyệt và khoá chi tiền, nhập kho', async () => {
    await setGate(db, 'purchases.approve', { mode: 'amount_gte', minAmount: 5_000_000, approverUserIds: [approverId] })
    expect((await create(4_999_999)).approvalStatus).toBeNull()
    const big = await create(5_000_000)
    expect(big.approvalStatus).toBe('pending')
    const spend = { purchaseId: big.id, purchaseKind: 'deposit', amount: 1000, occurredOn: '2026-12-01' }
    await expect(spendOnPurchase(db, admin, spend)).rejects.toThrow(ValidationError)
    await expect(receivePurchase(db, admin, { purchaseId: big.id, receivedOn: '2026-12-01' })).rejects.toThrow(
      /chờ duyệt/,
    )
    await expect(decide(buyer, big.id)).rejects.toThrow(ForbiddenError)
    await decide(await approver(), big.id)
    expect(await purchaseApprovalState(db, big.id)).toBe('approved')
    await expect(spendOnPurchase(db, admin, spend)).resolves.toBeTruthy()
  })

  it('từ chối thì vẫn khoá', async () => {
    await setGate(db, 'purchases.approve', { mode: 'always' })
    const row = await create(1000)
    await decide(admin, row.id, 'Đắt')
    await expect(receivePurchase(db, admin, { purchaseId: row.id, receivedOn: '2026-12-01' })).rejects.toThrow(
      /từ chối/,
    )
  })

  it('bật quy tắc sau khi tạo lô: bấm chi thì gửi đơn duyệt (không phải lỗi đỏ), duyệt xong chi được', async () => {
    await setGate(db, 'purchases.approve', { mode: 'off' })
    const row = await create(1000)
    await setGate(db, 'purchases.approve', { mode: 'always', approverUserIds: [approverId] })
    const spend = { purchaseId: row.id, purchaseKind: 'deposit', amount: 1000, occurredOn: '2026-12-01' }
    expect(await toActionResult(() => spendOnPurchase(db, buyer, spend))).toMatchObject({ ok: false, sent: true })
    await expect(spendOnPurchase(db, buyer, spend)).rejects.toThrow(ApprovalSentError)
    await decide(await approver(), row.id)
    await expect(spendOnPurchase(db, buyer, spend)).resolves.toBeTruthy()
  })

  it('duyệt là việc của quy trình, không sinh mã quyền: theo vai trò thì người giữ vai trò quyết được, gỡ ra thì thôi', async () => {
    const [role] = await db.insert(roles).values({ name: 'Trưởng nhóm' }).returning()
    await db.insert(userRoles).values({ userId: approverId, roleId: role.id })
    await setGate(db, 'purchases.approve', { mode: 'always' })
    const row = await create(1000)
    const choose = (approverRoleIds: string[]) =>
      db.update(workflowRules).set({ approverRoleIds }).where(eq(workflowRules.actionKey, 'spend'))
    const canDecide = async () =>
      canDecideRow(db, await approver(), (await pendingApproval(db, 'purchasing', 'spend', row.id))!)
    await choose([])
    expect(await canDecide()).toBe(false)
    await choose([role.id])
    expect(await canDecide()).toBe(true)
    expect([...(await approver()).permissions].filter((p) => p.endsWith('.approve'))).toEqual([])
  })
})
