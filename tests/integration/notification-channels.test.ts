import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { notifications, telegramNotificationRules, userProfiles } from '@/db'
import type { DB } from '@/db/client'
import type { AccessContext } from '@/domain/access'
import { ValidationError } from '@/domain/errors'
import {
  deleteTelegramGroup,
  dispatchTelegramEvent,
  listEnabledEventTypes,
  listNotificationRules,
  saveNotificationRule,
  toggleNotificationRule,
  upsertTelegramGroupFromWebhook,
} from '@/modules/platform'
import { createTestDb } from '../helpers/db'

const holder = vi.hoisted(() => ({
  db: undefined as unknown,
  ctx: undefined as unknown,
  token: 'test-token' as string | undefined,
}))

vi.mock('@/db/client', () => ({
  get db() {
    return holder.db
  },
}))
vi.mock('@/lib/env', () => ({
  getServerEnv: () => ({
    telegramBotToken: holder.token,
    telegramBotUsername: 'siris_test_bot',
    storageDriver: 'memory',
  }),
}))
vi.mock('@/modules/platform', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/modules/platform')>()),
  getAccessContext: async () => holder.ctx,
}))

import { runScheduledTelegramRules } from '@/app/api/_lib/run-scheduled-telegram-rules'
import { POST } from '@/app/api/telegram/notifications/run/route'

const admin: AccessContext = {
  userId: '11111111-1111-4111-8111-111111111111',
  email: 'admin@siris.vn',
  fullName: 'Admin',
  permissions: new Set(['settings']),
  facilityIds: new Set(),
  isAdmin: true,
}

describe('cài đặt thông báo: hai kênh Web và Telegram', () => {
  let db: DB
  const sent: string[] = []
  const bell = () => db.select().from(notifications)
  const group = async () =>
    (
      await upsertTelegramGroupFromWebhook(db, {
        chatId: '-100500',
        messageThreadId: null,
        title: 'Nhóm vận hành',
        chatType: 'supergroup',
      })
    ).id

  beforeEach(async () => {
    db = await createTestDb()
    holder.db = db
    holder.ctx = admin
    holder.token = 'test-token'
    sent.length = 0
    vi.stubGlobal('fetch', async (_url: string, init: { body: string }) => {
      sent.push(JSON.parse(init.body).text)
      return Response.json({ ok: true, result: { message_id: sent.length } })
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('quy tắc chỉ đăng Web lưu được khi chưa có nhóm hay người nhận; bật/tắt giữ nguyên kênh', async () => {
    const rule = await saveNotificationRule(db, admin, {
      name: 'Báo ca',
      eventType: 'short_term_cash_report',
      webEnabled: true,
      telegramEnabled: false,
    })
    expect(rule).toMatchObject({ webEnabled: true, telegramEnabled: false, groupId: null, userIds: [] })
    await toggleNotificationRule(db, admin, rule.id, false)
    const [listed] = await listNotificationRules(db, admin)
    expect(listed).toMatchObject({ enabled: false, webEnabled: true, telegramEnabled: false })
  })

  it('xoá nhóm Telegram: giữ quy tắc, chỉ tắt phần không còn nơi gửi', async () => {
    const userId = crypto.randomUUID()
    await db.insert(userProfiles).values({ id: userId, email: 'an@t.invalid', fullName: 'An', telegramUserId: '1001' })
    const groupId = await group()
    const save = (name: string, extra: { webEnabled?: boolean; userIds?: string[] }) =>
      saveNotificationRule(db, admin, {
        name,
        eventType: 'custom_scheduled',
        groupId,
        scheduleTime: '08:00',
        messageTemplate: name,
        ...extra,
      })
    await save('web và nhóm', {})
    await save('nhóm và tin riêng', { webEnabled: false, userIds: [userId] })
    await save('chỉ nhóm', { webEnabled: false })

    await deleteTelegramGroup(db, admin, groupId)

    const rules = new Map((await listNotificationRules(db, admin)).map((r) => [r.name, r]))
    expect(rules.get('web và nhóm')).toMatchObject({
      groupId: null,
      webEnabled: true,
      telegramEnabled: false,
      enabled: true,
    })
    expect(rules.get('nhóm và tin riêng')).toMatchObject({
      groupId: null,
      telegramEnabled: true,
      userIds: [userId],
      enabled: true,
    })
    expect(rules.get('chỉ nhóm')).toMatchObject({
      groupId: null,
      telegramEnabled: false,
      enabled: false,
      scheduleTime: '08:00',
      messageTemplate: 'chỉ nhóm',
    })
  })

  it('phải bật ít nhất một kênh', async () => {
    const save = saveNotificationRule(db, admin, {
      name: 'x',
      eventType: 'invoice_payment',
      webEnabled: false,
      telegramEnabled: false,
    })
    await expect(save).rejects.toThrow(ValidationError)
    await expect(save).rejects.toThrow('ít nhất một kênh')
  })

  it('bật Telegram thì vẫn phải có nhóm hoặc người nhận', async () => {
    await expect(
      saveNotificationRule(db, admin, {
        name: 'x',
        eventType: 'invoice_payment',
        webEnabled: false,
        telegramEnabled: true,
      }),
    ).rejects.toThrow('Chọn nhóm hoặc ít nhất một người')
  })

  it('chỉ Web: nút trên tab vẫn hiện, ghi đúng một tin chuông và không gửi Telegram', async () => {
    await saveNotificationRule(db, admin, {
      name: 'Báo ca',
      eventType: 'short_term_cash_report',
      telegramEnabled: false,
    })
    expect(await listEnabledEventTypes(db)).toEqual(['short_term_cash_report'])
    const res = await dispatchTelegramEvent(db, { eventType: 'short_term_cash_report', text: 'Báo quỹ' })
    expect(res).toMatchObject({ matched: 1, sent: 0, errors: [] })
    expect(await bell()).toHaveLength(1)
    expect(sent).toEqual([])
  })

  it('chỉ Telegram: gửi vào nhóm, không ghi tin chuông', async () => {
    await saveNotificationRule(db, admin, {
      name: 'Thu tiền',
      eventType: 'invoice_payment',
      webEnabled: false,
      groupId: await group(),
    })
    const res = await dispatchTelegramEvent(db, { eventType: 'invoice_payment', text: 'Thu' })
    expect(res).toMatchObject({ matched: 1, sent: 1 })
    expect(await bell()).toEqual([])
  })

  it('mẫu riêng dùng chung cho chuông Web và Telegram', async () => {
    await saveNotificationRule(db, admin, {
      name: 'Thu tiền',
      eventType: 'invoice_payment',
      groupId: await group(),
      messageTemplate: '<b>Thu {{so_tien}}</b>\ncủa {{khach_thue}}',
    })
    await dispatchTelegramEvent(db, {
      eventType: 'invoice_payment',
      text: 'Tin mặc định',
      variables: { so_tien: '500.000 ₫', khach_thue: 'An' },
    })
    expect(await bell()).toMatchObject([{ title: 'Thu 500.000 ₫', body: 'của An' }])
    expect(sent).toEqual(['<b>Thu 500.000 ₫</b>\ncủa An'])
  })

  it('tin hẹn giờ chỉ Web vẫn chạy khi chưa cấu hình bot, mỗi ngày một lần', async () => {
    holder.token = undefined
    await saveNotificationRule(db, admin, {
      name: 'Nhắc họp',
      eventType: 'custom_scheduled',
      telegramEnabled: false,
      scheduleTime: '08:00',
      messageTemplate: 'Họp giao ban',
    })
    const now = new Date('2026-12-10T02:00:00Z') // 09:00 giờ Việt Nam
    await runScheduledTelegramRules(now)
    await runScheduledTelegramRules(now)
    expect(await bell()).toMatchObject([{ title: 'Nhắc họp', body: 'Họp giao ban' }])
    const [rule] = await db.select().from(telegramNotificationRules)
    expect(rule).toMatchObject({ lastSentDate: '2026-12-10', lastError: null })
    expect(rule.lastSentAt).not.toBeNull()
    expect(sent).toEqual([])
  })

  it('bấm gửi nút tự tạo chỉ Web: thành công, mọi người thấy tin trên chuông', async () => {
    const rule = await saveNotificationRule(db, admin, {
      name: 'Nhắc khoá cửa',
      eventType: 'custom_button',
      telegramEnabled: false,
      messageTemplate: 'Nhớ khoá cửa',
    })
    const res = await POST(
      new Request('http://localhost/api/telegram/notifications/run', {
        method: 'POST',
        body: JSON.stringify({ ruleId: rule.id }),
      }),
    )
    expect(await res.json()).toMatchObject({ ok: true, sent: 0 })
    expect(await bell()).toMatchObject([{ title: 'Nhắc khoá cửa', recipientUserIds: null }])
    expect(sent).toEqual([])
  })
})
