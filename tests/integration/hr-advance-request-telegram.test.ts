import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { hrSalaryAdvances, recordApprovals, telegramGroups, telegramNotificationRules, userProfiles } from '@/db'
import type { DB } from '@/db/client'
import type { AccessContext, Permission } from '@/domain/access'
import { addDays, todayVN } from '@/domain/dates'
import { resolveTelegramStartParam } from '@/lib/telegram/deep-link'
import { saveEmployee } from '@/modules/hr'
import { decideApproval } from '@/modules/platform'
import { handleWorkflowCallback } from '@/modules/platform/server/workflows/telegram'
import { requestSalaryAdvance } from '@/modules/hr-payroll'
import { createTestDb } from '../helpers/db'

vi.mock('@/lib/env', () => ({
  getServerEnv: () => ({ telegramBotToken: 'test-token', telegramBotUsername: 'siris_test_bot' }),
}))

import { notifyAdvanceApproved } from '@/modules/hr-payroll/server/adjustments/notify'
import { setGate } from '../helpers/approvers'
import { grantPermissions } from '../../scripts/seed/grant'

const person = (fullName: string, permissions: Permission[] = [], isAdmin = false): AccessContext => ({
  userId: crypto.randomUUID(),
  email: `${crypto.randomUUID()}@example.com`,
  fullName,
  permissions: new Set(permissions),
  facilityIds: new Set(),
  isAdmin,
})
const staff = person('Nhân viên')
const approver = person('Duyệt', [])
const noRights = person('Không quyền')
const boss = person('Quản trị', ['hr_staff'], true)

describe('yêu cầu ứng lương qua Telegram', () => {
  let db: DB, advanceId: string
  const sent: { method: string; body: Record<string, unknown> }[] = []

  beforeEach(async () => {
    sent.length = 0
    db = await createTestDb()
    await db.insert(userProfiles).values([
      { id: staff.userId, email: staff.email, fullName: staff.fullName, telegramUserId: '111' },
      { id: approver.userId, email: approver.email, fullName: approver.fullName, telegramUserId: '222' },
      { id: noRights.userId, email: noRights.email, fullName: noRights.fullName, telegramUserId: '333' },
      { id: boss.userId, email: boss.email, fullName: boss.fullName },
    ])
    await setGate(db, 'hr_payroll.advance', { approverUserIds: [approver.userId] })
    await saveEmployee(db, boss, {
      fullName: 'Nhân viên',
      group: 'customer_service',
      startDate: '2026-01-01',
      userProfileId: staff.userId,
    })
    vi.stubGlobal('fetch', async (url: string, init: { body: string }) => {
      sent.push({ method: url.split('/').pop()!, body: JSON.parse(init.body) })
      return Response.json({ ok: true, result: { message_id: 1000 + sent.length } })
    })
    advanceId = (
      await requestSalaryAdvance(db, staff, {
        amount: '2000000',
        paidOn: addDays(todayVN(), 2),
        method: 'transfer',
        reason: 'Việc gia đình',
      })
    ).id
  })

  const row = async () => (await db.select().from(hrSalaryAdvances).where(eq(hrSalaryAdvances.id, advanceId)))[0]
  const buttons = (body: Record<string, unknown>) =>
    (body.reply_markup as { inline_keyboard: { callback_data?: string }[][] }).inline_keyboard
      .flat()
      .map((b) => b.callback_data)
      .filter(Boolean)

  const approval = async () =>
    (await db.select().from(recordApprovals).where(eq(recordApprovals.recordId, advanceId)))[0]

  it('gửi yêu cầu là người duyệt đã liên kết Telegram nhận tin có nút Duyệt, Từ chối', async () => {
    const id = (await approval()).id
    const messages = sent.filter((s) => s.method === 'sendMessage')
    expect(messages.map((m) => m.body.chat_id)).toEqual(['222'])
    expect(buttons(messages[0].body)).toEqual([`wf:a:${id}`, `wf:r:${id}`])
    expect(String(messages[0].body.text)).toContain('Việc gia đình')
    expect((await approval()).telegramMessages).toEqual([{ chatId: '222', messageId: expect.any(Number) }])
  })

  it('bấm Duyệt trên tin của quy trình: duyệt thật, đóng tin cũ và báo cho nhân viên', async () => {
    const id = (await approval()).id
    sent.length = 0
    const result = await handleWorkflowCallback(decideApproval, db, approver, `wf:a:${id}`, async () => 1, '222')
    expect(result).toEqual({ text: 'Đã duyệt', alert: false })
    expect((await row()).status).toBe('pending')
    expect(sent.map((s) => s.method)).toContain('editMessageText')
    expect(sent.some((s) => s.method === 'sendMessage' && s.body.chat_id === '111')).toBe(true)
  })

  it('duyệt xong bước cuối: nhóm Chờ chi nhận tin Đã duyệt, chưa cần ai bấm gì thêm', async () => {
    const [group] = await db
      .insert(telegramGroups)
      .values({ botUsername: 'siris_test_bot', chatId: '-100', title: 'Kế toán' })
      .returning()
    await db
      .insert(telegramNotificationRules)
      .values({ name: 'Chờ chi', eventType: 'payment_approved', groupId: group.id })
    const id = (await approval()).id
    sent.length = 0
    await handleWorkflowCallback(decideApproval, db, approver, `wf:a:${id}`, async () => 1, '222')
    const toGroup = sent.filter((s) => s.method === 'sendMessage' && s.body.chat_id === '-100')
    expect(toGroup).toHaveLength(1)
    const text = String(toGroup[0].body.text)
    expect(text).toContain('ĐÃ DUYỆT · CHỜ CHI')
    expect(text).toContain('Ứng lương · <b>Nhân viên</b>')
    expect(text).toContain('Người duyệt: Duyệt')
  })

  it('người không được duyệt bấm nút thì bị từ chối quyền, yêu cầu không đổi', async () => {
    const id = (await approval()).id
    for (const data of [`wf:a:${id}`, `wf:r:${id}`]) {
      const result = await handleWorkflowCallback(decideApproval, db, noRights, data, async () => 1, '333')
      expect(result.alert).toBe(true)
    }
    expect((await row()).status).toBe('requested')
  })

  it('khoản vào thẳng chờ chi: nhắn người có quyền Chi tiền đã liên kết, không nhắn người lập và người không có quyền', async () => {
    await grantPermissions(db, approver.userId, ['payment_requests.pay'])
    await grantPermissions(db, staff.userId, ['payment_requests.pay'])
    sent.length = 0
    await notifyAdvanceApproved(db, { ...(await row()), status: 'pending' })
    expect(sent.filter((s) => s.method === 'sendMessage').map((s) => s.body.chat_id)).toEqual(['222'])
  })

  it('liên kết mở từ tin Telegram đi tới trang Duyệt đúng yêu cầu', () => {
    expect(resolveTelegramStartParam(`ad_${advanceId}`)).toBe(`/approvals?focus=${advanceId}`)
    expect(resolveTelegramStartParam('ad_khong-phai-uuid')).toBe('/')
  })
})
