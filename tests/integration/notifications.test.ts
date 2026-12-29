import { asc } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { facilities, notifications, userFacilities, userProfiles, workflowRules } from '@/db'
import type { DB } from '@/db/client'
import { NO_FACILITY, type AccessContext, type Permission } from '@/domain/access'
import '@/modules/registrations'
import { plainNotificationText, titleAndBody } from '@/modules/platform/domain/notifications'
import {
  announceWorkflowStep,
  countUnreadNotifications,
  dispatchTelegramEvent,
  emitNotification,
  listNotifications,
  loadAccessContext,
  pruneNotifications,
  sendPrivateTelegram,
  submitApproval,
} from '@/modules/platform'
import { markAllNotificationsRead, markNotificationRead } from '@/modules/platform/server/notifications/service'
import { createTestDb } from '../helpers/db'

vi.mock('@/lib/env', () => ({
  getServerEnv: () => ({ telegramBotToken: 'test-token', telegramBotUsername: 'siris_test_bot' }),
}))

afterEach(() => vi.unstubAllGlobals())

describe('chuông thông báo trên web', () => {
  let db: DB
  let facilityA: string
  let facilityB: string
  let admin: AccessContext, staffA: AccessContext, staffB: AccessContext

  const person = async (
    fullName: string,
    permissions: Permission[],
    facilityIds: string[],
    over: Partial<AccessContext> = {},
  ): Promise<AccessContext> => {
    const userId = crypto.randomUUID()
    await db.insert(userProfiles).values({ id: userId, email: `${userId}@x.com`, fullName })
    return {
      userId,
      email: `${userId}@x.com`,
      fullName,
      permissions: new Set(permissions),
      facilityIds: new Set(facilityIds),
      isAdmin: false,
      ...over,
    }
  }
  const titles = async (ctx: AccessContext) => (await listNotifications(db, ctx)).map((n) => n.title)
  const all = () => db.select().from(notifications).orderBy(asc(notifications.createdAt))

  beforeEach(async () => {
    db = await createTestDb()
    await db.delete(workflowRules)
    const [a, b] = await db
      .insert(facilities)
      .values([
        { code: 'A', name: 'Toà A' },
        { code: 'B', name: 'Toà B' },
      ])
      .returning()
    facilityA = a.id
    facilityB = b.id
    admin = await person('Quản trị', [], [], { isAdmin: true })
    staffA = await person('Toà A', ['invoices'], [facilityA])
    staffB = await person('Toà B', ['invoices'], [facilityB])
  })

  it('chuông web gọn: bỏ biểu tượng đầu dòng, các dòng sau dồn thành một', () => {
    expect(titleAndBody('🛒 <b>Mua hàng</b>\n👤 An\n\n🗓️ Ca: sáng ✅\n💰 5.000 ₫')).toEqual({
      title: 'Mua hàng',
      body: 'An · Ca: sáng ✅ · 5.000 ₫',
    })
  })

  it('bỏ thẻ HTML và che số tài khoản trước khi lưu', async () => {
    expect(plainNotificationText('<b>Chi &amp; thu</b>\nSTK 0123 4567 8901')).toBe('Chi & thu\nSTK ••••8901')
    await emitNotification(db, { eventType: 'invoice_payment', text: '<b>Thu tiền</b>\nPhòng 101' })
    expect((await all())[0]).toMatchObject({
      title: 'Thu tiền',
      body: 'Phòng 101',
      kind: 'finance',
      tableKey: 'invoices',
      href: '/invoices',
    })
  })

  it('tin nhóm chỉ hiện cho người xem được mục đó ở đúng cơ sở, trừ người vừa thao tác', async () => {
    const noPermission = await person('Không quyền', [], [facilityA])
    await emitNotification(db, { eventType: 'invoice_payment', text: 'Thu A', facilityIds: [facilityA] })
    expect(await titles(staffA)).toEqual(['Thu A'])
    expect(await titles(admin)).toEqual(['Thu A'])
    expect(await titles(staffB)).toEqual([])
    expect(await titles(noPermission)).toEqual([])
    await emitNotification(db, {
      eventType: 'invoice_payment',
      text: 'Tự thu',
      facilityIds: [facilityA],
      actorId: staffA.userId,
    })
    expect(await titles(staffA)).toEqual(['Thu A'])
  })

  it('tin nhiều cơ sở cần đủ mọi cơ sở; khoản chung chỉ người xem mọi cơ sở', async () => {
    await emitNotification(db, {
      eventType: 'invoice_payment',
      text: 'Hai cơ sở',
      facilityIds: [facilityA, facilityB],
    })
    await emitNotification(db, { eventType: 'invoice_payment', text: 'Khoản chung', facilityIds: [NO_FACILITY] })
    expect(await titles(staffA)).toEqual([])
    expect((await titles(admin)).sort()).toEqual(['Hai cơ sở', 'Khoản chung'])
  })

  it('tin đích danh chỉ người nhận thấy; tin nội bộ cần quyền xem phiếu nội bộ', async () => {
    await emitNotification(db, { eventType: 'workflow_step', text: 'Riêng', recipientUserIds: [staffB.userId] })
    await emitNotification(db, { eventType: 'payment_paid', text: 'Nội bộ', internal: true })
    expect(await titles(staffB)).toEqual(['Riêng'])
    expect(await titles(staffA)).toEqual([])
    const insider = await person('Kế toán', ['payment_requests', 'payment_requests.internal'], [facilityA])
    expect(await titles(insider)).toEqual(['Nội bộ'])
  })

  it('người vừa có tin đích danh vừa thuộc nhóm chỉ thấy một tin', async () => {
    const sourceKey = 'payment_paid:1'
    await emitNotification(db, { eventType: 'invoice_payment', text: 'Nhóm', sourceKey })
    await emitNotification(db, {
      eventType: 'invoice_payment',
      text: 'Của bạn',
      sourceKey,
      recipientUserIds: [staffA.userId],
    })
    expect(await titles(staffA)).toEqual(['Của bạn'])
    expect(await titles(admin)).toEqual(['Nhóm'])
  })

  it('đánh dấu đã đọc từng tin và tất cả; xem thử tài khoản khác thì không ghi', async () => {
    await emitNotification(db, { eventType: 'invoice_payment', text: 'Một' })
    await emitNotification(db, { eventType: 'invoice_payment', text: 'Hai' })
    expect(await countUnreadNotifications(db, staffA)).toBe(2)
    const [first] = await listNotifications(db, staffA)
    await markNotificationRead(db, { ...staffA, sandbox: { realUserId: admin.userId, realName: 'Quản trị' } }, first.id)
    expect(await countUnreadNotifications(db, staffA)).toBe(2)
    await markNotificationRead(db, staffA, first.id)
    expect(await countUnreadNotifications(db, staffA)).toBe(1)
    expect((await listNotifications(db, staffA, { filter: 'unread' })).map((n) => n.id)).not.toContain(first.id)
    await markAllNotificationsRead(db, staffA)
    expect(await countUnreadNotifications(db, staffA)).toBe(0)
    expect((await listNotifications(db, staffA)).every((n) => n.read)).toBe(true)
    await new Promise((resolve) => setTimeout(resolve, 5))
    await emitNotification(db, { eventType: 'invoice_payment', text: 'Ba' })
    expect(await countUnreadNotifications(db, staffA)).toBe(1)
    // Mốc nạp kèm hồ sơ cho cùng kết quả với câu tự đọc.
    const loaded = await loadAccessContext(db, staffA.userId)
    expect(loaded?.notificationsReadAllAt).toEqual(expect.any(String))
    const withStamp = { ...staffA, notificationsReadAllAt: loaded?.notificationsReadAllAt }
    expect(await countUnreadNotifications(db, withStamp)).toBe(1)
  })

  it('sự kiện Telegram vẫn lên chuông khi chưa có bot hay quy tắc; web: false thì không ghi', async () => {
    await dispatchTelegramEvent(db, { eventType: 'invoice_payment', facilityId: facilityA, text: 'Thu' })
    await dispatchTelegramEvent(db, { eventType: 'invoice_payment', text: 'Không ghi', web: false })
    expect(await all()).toMatchObject([{ title: 'Thu', facilityIds: [facilityA] }])
  })

  it('tin nhắn riêng lên chuông cả khi người nhận chưa liên kết Telegram', async () => {
    await sendPrivateTelegram(db, [staffA.userId], { text: 'Bạn được giao việc' })
    expect(await titles(staffA)).toEqual(['Bạn được giao việc'])
    expect((await listNotifications(db, staffA, { filter: 'mine' }))[0].mine).toBe(true)
  })

  it('đơn chờ duyệt báo người duyệt chưa liên kết Telegram, không báo người gửi', async () => {
    const manager = await person('Quản lý', [], [facilityA])
    await db.insert(userFacilities).values({ userId: manager.userId, facilityId: facilityA })
    await db.insert(workflowRules).values({
      tableKey: 'assets',
      actionKey: 'dispose',
      effectType: 'unlock_action',
      stepName: 'Quản lý duyệt',
      approverUserIds: [manager.userId, staffA.userId],
    })
    const row = (await submitApproval(db, staffA, {
      tableKey: 'assets',
      actionKey: 'dispose',
      recordId: crypto.randomUUID(),
      facilityId: facilityA,
      amount: 5000,
      title: 'Thanh lý đệm',
      summary: [],
    }))!
    await announceWorkflowStep(db, row.id)
    expect(await all()).toMatchObject([
      { kind: 'approval', recipientUserIds: [manager.userId], href: `/approvals/requests/${row.id}` },
    ])
  })

  it('dọn tin quá 90 ngày', async () => {
    await emitNotification(db, { eventType: 'invoice_payment', text: 'Cũ' })
    await pruneNotifications(db, new Date(Date.now() + 91 * 24 * 60 * 60 * 1000))
    expect(await all()).toEqual([])
  })
})
