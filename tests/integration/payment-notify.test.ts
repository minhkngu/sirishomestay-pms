import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  facilities,
  paymentRequests,
  telegramGroups,
  telegramNotificationRules,
  userProfiles,
  workflowRules,
} from '@/db'
import type { AccessContext } from '@/domain/access'
import { announceSaved, notifyPaymentPaid } from '@/modules/payments/server/requests/notify'
import { approvePayment } from '../helpers/payment-approval'
import { createRequest } from '@/modules/payments/server/requests/service'
import { createTestDb } from '../helpers/db'

vi.mock('@/lib/env', () => ({
  getServerEnv: () => ({ telegramBotToken: 'test-token', telegramBotUsername: 'siris_test_bot' }),
}))

afterEach(() => vi.unstubAllGlobals())

describe('tin tiền của đề nghị chi', () => {
  it('duyệt xong bước cuối: nhóm Chờ chi nhận tin Đã duyệt kèm tên người duyệt', async () => {
    const db = await createTestDb()
    const [creatorId, bossId] = [crypto.randomUUID(), crypto.randomUUID()]
    await db.insert(userProfiles).values([
      { id: creatorId, email: 'an@test.invalid', fullName: 'An' },
      { id: bossId, email: 'binh@test.invalid', fullName: 'Bình', isAdmin: true },
    ])
    const [facility] = await db.insert(facilities).values({ code: 'TD', name: 'Thảo Điền' }).returning()
    const [group] = await db
      .insert(telegramGroups)
      .values({ botUsername: 'siris_test_bot', chatId: '-100', title: 'Kế toán' })
      .returning()
    await db
      .insert(telegramNotificationRules)
      .values({ name: 'Chờ chi', eventType: 'payment_approved', groupId: group.id })
    const base = { permissions: new Set<never>(), facilityIds: new Set([facility.id]) }
    const creator: AccessContext = {
      ...base,
      userId: creatorId,
      email: 'an@test.invalid',
      fullName: 'An',
      permissions: new Set(['payment_requests']),
      isAdmin: false,
    }
    const boss: AccessContext = { ...base, userId: bossId, email: 'binh@test.invalid', fullName: 'Bình', isAdmin: true }
    const sent: { chat: string; text: string }[] = []
    vi.stubGlobal('fetch', async (_url: string, init: { body: string }) => {
      const body = JSON.parse(init.body)
      sent.push({ chat: String(body.chat_id), text: body.text })
      return Response.json({ ok: true, result: { message_id: sent.length } })
    })
    const { id } = await createRequest(db, creator, {
      lines: [
        {
          type: 'manual_repair',
          facilityId: facility.id,
          title: 'Sửa cổng',
          amount: 100000,
          payee: { name: 'Anh Năm' },
        },
      ],
    })
    expect(sent).toEqual([])

    await approvePayment(db, boss, id)
    const toGroup = sent.filter((m) => m.chat === '-100')
    expect(toGroup).toHaveLength(1)
    expect(toGroup[0].text).toContain('ĐÃ DUYỆT · CHỜ CHI')
    expect(toGroup[0].text).toContain('Người duyệt: Bình')
  })

  it('tin Chờ chi và Đã chi: gửi theo thông báo Telegram, nhắn riêng người gửi; phiếu nội bộ không vào nhóm', async () => {
    const db = await createTestDb()
    const userId = crypto.randomUUID()
    await db
      .insert(userProfiles)
      .values({ id: userId, email: 'an@test.invalid', fullName: 'An', isAdmin: true, telegramUserId: '555' })
    const [facility] = await db.insert(facilities).values({ code: 'TD', name: 'Thảo Điền' }).returning()
    const [group] = await db
      .insert(telegramGroups)
      .values({ botUsername: 'siris_test_bot', chatId: '-100', title: 'Kế toán' })
      .returning()
    await db.insert(telegramNotificationRules).values([
      { name: 'Chờ chi', eventType: 'payment_approved', groupId: group.id },
      { name: 'Đã chi', eventType: 'payment_paid', groupId: group.id },
    ])
    const admin: AccessContext = {
      userId,
      email: 'an@test.invalid',
      fullName: 'An',
      permissions: new Set(),
      facilityIds: new Set(),
      isAdmin: true,
    }
    const sent: { chat: string; text: string }[] = []
    vi.stubGlobal('fetch', async (_url: string, init: { body: string }) => {
      const body = JSON.parse(init.body)
      sent.push({ chat: String(body.chat_id), text: body.text })
      return Response.json({ ok: true, result: { message_id: sent.length } })
    })
    await db.update(workflowRules).set({ enabled: false })
    const { id } = await createRequest(db, admin, {
      lines: [
        {
          type: 'manual_repair',
          facilityId: facility.id,
          title: 'Sửa cổng',
          amount: 100000,
          payee: { name: 'Anh Năm' },
        },
      ],
    })
    // Không qua duyệt: lưu phiếu xong là báo Chờ chi, không gửi tin duyệt.
    await announceSaved(db, id, admin)
    expect(sent[0].text).toContain('ĐÃ DUYỆT · CHỜ CHI')
    expect(sent[0].text).toContain('Người duyệt: Không cần duyệt')
    sent.length = 0
    await db.update(paymentRequests).set({ status: 'paid' })

    await notifyPaymentPaid(db, id, admin)
    expect(sent.map((m) => m.chat)).toEqual(['-100', '555'])
    expect(sent[0].text).toContain('ĐÃ CHI')
    expect(sent[0].text).toContain('Người chi: An')
    expect(sent[0].text).toContain('1. Sửa cổng\n💰 100.000 ₫')

    // Mẫu riêng của quy tắc thông báo áp cho tin vào nhóm.
    await db.update(telegramNotificationRules).set({ messageTemplate: 'Xong <b>{{ma}}</b>' })
    sent.length = 0
    await notifyPaymentPaid(db, id, admin)
    expect(sent[0].text).toMatch(/^Xong <b>YC-\d+<\/b>$/)

    const [row] = await db.select().from(paymentRequests)
    await db.update(paymentRequests).set({ data: { ...(row.data as object), internal: true } })
    sent.length = 0
    await notifyPaymentPaid(db, id, admin)
    expect(sent.map((m) => m.chat)).toEqual(['555'])
  })
})
