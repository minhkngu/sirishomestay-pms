import { asc, eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { auditLogs, facilities, recordApprovals, userProfiles, workflowRules } from '@/db'
import type { DB } from '@/db/client'
import type { AccessContext } from '@/domain/access'
import { ForbiddenError, NotFoundError, ValidationError } from '@/domain/errors'
import { resolveTelegramStartParam } from '@/lib/telegram/deep-link'
import {
  announceWorkflowStep,
  assertWorkflowUnlocked,
  cancelApproval,
  decideApproval,
  getWorkflowRequest,
  listWorkflowRequests,
  registerWorkflowHandler,
  submitApproval,
  telegramWorkflowCallback,
  telegramWorkflowReply,
  type SubmitInput,
} from '@/modules/platform'
import { createTestDb } from '../helpers/db'

vi.mock('@/lib/env', () => ({
  getServerEnv: () => ({ telegramBotToken: 'test-token', telegramBotUsername: 'siris_test_bot' }),
}))

const person = (fullName: string, over: Partial<AccessContext> = {}): AccessContext => ({
  userId: crypto.randomUUID(),
  email: `${crypto.randomUUID()}@x.com`,
  fullName,
  permissions: new Set(),
  facilityIds: new Set(),
  isAdmin: false,
  ...over,
})

describe('lõi quy trình duyệt', () => {
  let db: DB
  let facilityId: string
  let staff: AccessContext, manager: AccessContext, director: AccessContext, outsider: AccessContext
  const sent: { method: string; body: Record<string, unknown> }[] = []

  const rule = (values: Partial<typeof workflowRules.$inferInsert>) =>
    db.insert(workflowRules).values({
      tableKey: 'purchasing',
      actionKey: 'spend',
      effectType: 'unlock_action',
      stepName: 'Quản lý duyệt',
      approverUserIds: [manager.userId],
      ...values,
    })
  const twoSteps = async () => {
    await rule({})
    await rule({ stepOrder: 2, stepName: 'Giám đốc duyệt', minAmount: 1000, approverUserIds: [director.userId] })
  }
  const recordId = crypto.randomUUID()
  const submit = (over: Partial<SubmitInput> = {}, ctx = staff) =>
    submitApproval(db, ctx, {
      tableKey: 'purchasing',
      actionKey: 'spend',
      recordId,
      facilityId,
      amount: 5000,
      title: 'Mua đệm',
      summary: [{ label: 'Số lượng', value: '2' }],
      ...over,
    })
  const rows = () =>
    db.select().from(recordApprovals).orderBy(asc(recordApprovals.stepOrder), asc(recordApprovals.createdAt))
  const locked = () => assertWorkflowUnlocked(db, 'purchasing', 'spend', recordId)

  beforeEach(async () => {
    sent.length = 0
    db = await createTestDb()
    await db.delete(workflowRules)
    const [facility] = await db.insert(facilities).values({ code: 'A', name: 'Toà A' }).returning()
    facilityId = facility.id
    const here = { facilityIds: new Set([facilityId]) }
    staff = person('Nhân viên', here)
    manager = person('Quản lý', here)
    director = person('Giám đốc', { isAdmin: false, facilityIds: new Set([facilityId]) })
    outsider = person('Ngoài', here)
    await db.insert(userProfiles).values(
      [staff, manager, director, outsider].map((p, i) => ({
        id: p.userId,
        email: p.email,
        fullName: p.fullName,
        telegramUserId: String(100 + i),
      })),
    )
    // Người duyệt chỉ thấy đơn của cơ sở mình: quyền lấy từ DB khi gửi tin.
    const { userFacilities } = await import('@/db')
    await db.insert(userFacilities).values([manager, director].map((p) => ({ userId: p.userId, facilityId })))
    vi.stubGlobal('fetch', async (url: string, init: { body: string }) => {
      sent.push({ method: url.split('/').pop()!, body: JSON.parse(init.body) })
      return Response.json({ ok: true, result: { message_id: 1000 + sent.length } })
    })
  })

  it('không quy tắc nào khớp thì đi thẳng, nút không khoá', async () => {
    expect(await submit()).toBeNull()
    await rule({ minAmount: 10_000 })
    expect(await submit()).toBeNull()
    await expect(locked()).resolves.toBeUndefined()
  })

  it('hai bước: khoá tới khi bước cuối duyệt, đúng người mới quyết được', async () => {
    await twoSteps()
    const first = (await submit())!
    await expect(locked()).rejects.toThrow(/Quản lý duyệt/)
    await expect(decideApproval(db, outsider, { id: first.id, approve: true })).rejects.toThrow(ForbiddenError)
    await expect(decideApproval(db, director, { id: first.id, approve: true })).rejects.toThrow(ForbiddenError)
    await decideApproval(db, manager, { id: first.id, approve: true })
    await expect(locked()).rejects.toThrow(/Giám đốc duyệt/)
    await expect(decideApproval(db, manager, { id: first.id, approve: true })).rejects.toThrow(ValidationError)
    const [, second] = await rows()
    expect([second.requestId, second.status, second.stepOrder]).toEqual([first.requestId, 'pending', 2])
    await decideApproval(db, director, { id: second.id, approve: true })
    await expect(locked()).resolves.toBeUndefined()
    expect(await db.select().from(auditLogs).where(eq(auditLogs.entity, 'workflow_approval'))).toHaveLength(2)
  })

  it('từ chối cần lý do và giữ khoá; gửi lại thì mở vòng mới', async () => {
    await rule({})
    const row = (await submit())!
    await expect(decideApproval(db, manager, { id: row.id, approve: false })).rejects.toThrow(/lý do/)
    await decideApproval(db, manager, { id: row.id, approve: false, reason: 'Đắt' })
    await expect(locked()).rejects.toThrow(/từ chối/)
    const again = (await submit())!
    expect(again.requestId).not.toBe(row.requestId)
    await expect(locked()).rejects.toThrow(/Đang chờ/)
  })

  it('bị từ chối rồi sửa gửi lại dưới ngưỡng thì nút mở', async () => {
    await rule({ minAmount: 1000 })
    const row = (await submit())!
    await decideApproval(db, manager, { id: row.id, approve: false, reason: 'Đắt' })
    expect(await submit({ amount: 500 })).toBeNull()
    await expect(locked()).resolves.toBeUndefined()
  })

  it('gửi lại khi còn chờ thì huỷ lần cũ; chỉ người gửi rút được', async () => {
    await rule({})
    await submit()
    const latest = (await submit())!
    expect((await rows()).map((r) => r.status).sort()).toEqual(['cancelled', 'pending'])
    await expect(cancelApproval(db, outsider, latest.id)).rejects.toThrow(ForbiddenError)
    await cancelApproval(db, staff, latest.id)
    await expect(locked()).resolves.toBeUndefined()
    expect(await listWorkflowRequests(db, staff)).toEqual([])
  })

  it('duyệt xong mới ghi vào bảng: chỉ gọi cách ghi ở bước cuối', async () => {
    const written: unknown[] = []
    const newId = crypto.randomUUID()
    registerWorkflowHandler('purchasing', 'create', {
      apply: async (_tx, row) => (written.push(row.payload), newId),
    })
    await rule({ actionKey: 'create', effectType: 'enter_table' })
    await rule({ actionKey: 'create', effectType: 'enter_table', stepOrder: 2, approverUserIds: [director.userId] })
    const first = (await submit({ actionKey: 'create', recordId: null, payload: { name: 'Đệm' } }))!
    await decideApproval(db, manager, { id: first.id, approve: true })
    expect(written).toEqual([])
    const [, second] = await rows()
    const done = await decideApproval(db, director, { id: second.id, approve: true })
    expect([written, done.recordId]).toEqual([[{ name: 'Đệm' }], newId])
  })

  it('hộp thư: người liên quan thấy, người ngoài không; có dòng thời gian cả bước chưa tới', async () => {
    await twoSteps()
    const row = (await submit())!
    expect(await listWorkflowRequests(db, outsider)).toEqual([])
    await expect(getWorkflowRequest(db, outsider, row.id)).rejects.toThrow(NotFoundError)
    const mine = await getWorkflowRequest(db, manager, row.id)
    expect([mine.canDecide, mine.requesterName, mine.facilityName]).toEqual([true, 'Nhân viên', 'Toà A'])
    expect(mine.steps.map((s) => s.status)).toEqual(['pending', 'upcoming'])
    expect((await listWorkflowRequests(db, staff))[0].canDecide).toBe(false)
  })

  it('Telegram: chỉ người duyệt được nhắn, từ chối thì hỏi lý do rồi nhận trả lời', async () => {
    await rule({ approverUserIds: [manager.userId, staff.userId] })
    const row = (await submit())!
    await announceWorkflowStep(db, row.id)
    // Người gửi dù có tên trong danh sách cũng không nhận tin duyệt đơn của mình.
    expect(sent.map((s) => String(s.body.chat_id))).toEqual(['101'])
    expect(JSON.stringify(sent[0].body.reply_markup)).toContain(`wf:a:${row.id}`)
    expect(resolveTelegramStartParam(`wf_${row.id}`)).toBe(`/approvals/requests/${row.id}`)

    const asked = await telegramWorkflowCallback(db, manager, `wf:r:${row.id}`, '101', async () => 55)
    expect(asked.alert).toBe(false)
    expect(await telegramWorkflowReply(db, outsider, '101', 55, 'x')).toBeNull()
    expect(await telegramWorkflowReply(db, manager, '101', 55, 'Đắt quá')).toBe('❌ Đã từ chối.')
    expect((await rows())[0]).toMatchObject({ status: 'rejected', rejectReason: 'Đắt quá' })
    expect(await telegramWorkflowCallback(db, manager, `wf:a:${row.id}`, '101', async () => 1)).toMatchObject({
      alert: true,
    })
  })
})
