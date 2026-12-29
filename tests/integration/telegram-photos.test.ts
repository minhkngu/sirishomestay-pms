import { eq } from 'drizzle-orm'
import { afterEach, describe, expect, it, vi } from 'vitest'
import '@/modules/registrations'
import {
  facilities,
  files,
  hrShiftTemplates,
  paymentRequests,
  telegramGroups,
  telegramNotificationRules,
  userProfiles,
  workflowRules,
} from '@/db'
import type { AccessContext } from '@/domain/access'
import { readTelegramPhotos } from '@/modules/platform'
import { requestUpload } from '@/modules/platform/server/files/service'
import type { StorageAdapter } from '@/modules/platform/server/storage/types'
import { PAID_RECEIPT_KIND } from '@/modules/payments/domain/payment-request'
import { saveEmployee } from '@/modules/hr'
import { createCorrection, submitCorrection } from '@/modules/hr-attendance/server/corrections/service'
import { announceSaved, notifyPaymentPaid } from '@/modules/payments/server/requests/notify'
import { createRequest } from '@/modules/payments/server/requests/service'
import { createTestDb } from '../helpers/db'

vi.mock('@/lib/env', () => ({
  getServerEnv: () => ({ telegramBotToken: 'test-token', telegramBotUsername: 'siris_test_bot' }),
}))
vi.mock('@/modules/platform/server/storage', () => ({
  getStorage: () => ({
    read: async (key: string) => {
      if (key.includes('hong')) throw new Error('mất tệp')
      return new TextEncoder().encode(key).buffer
    },
  }),
}))

afterEach(() => vi.unstubAllGlobals())

async function setup() {
  const db = await createTestDb()
  const creatorId = crypto.randomUUID()
  const approverId = crypto.randomUUID()
  await db.insert(userProfiles).values([
    { id: creatorId, email: 'an@test.invalid', fullName: 'An' },
    { id: approverId, email: 'binh@test.invalid', fullName: 'Bình', isAdmin: true, telegramUserId: '555' },
  ])
  const [facility] = await db.insert(facilities).values({ code: 'TD', name: 'Thảo Điền' }).returning()
  const [group] = await db
    .insert(telegramGroups)
    .values({ botUsername: 'siris_test_bot', chatId: '-100', title: 'Kế toán' })
    .returning()
  await db.insert(telegramNotificationRules).values({ name: 'Đã chi', eventType: 'payment_paid', groupId: group.id })
  // Tin chờ duyệt vào nhóm chọn tại bước duyệt.
  await db
    .update(workflowRules)
    .set({ telegramGroupId: group.id })
    .where(eq(workflowRules.tableKey, 'payment_requests'))
  const creator: AccessContext = {
    userId: creatorId,
    email: 'an@test.invalid',
    fullName: 'An',
    permissions: new Set(['payment_requests']),
    facilityIds: new Set([facility.id]),
    isAdmin: false,
  }
  const { id } = await createRequest(db, creator, {
    lines: [
      {
        type: 'manual_repair',
        facilityId: facility.id,
        title: 'Sửa máy lạnh',
        amount: 850000,
        payee: { name: 'Anh Năm' },
      },
    ],
  })
  const attach = (name: string, contentType = 'image/webp', meta?: Record<string, unknown>) =>
    db.insert(files).values({
      meta,
      storageKey: `test/${name}`,
      name,
      contentType,
      ownerType: 'payment_request',
      ownerId: id,
      uploadedBy: creatorId,
      confirmedAt: new Date(),
    })
  return { db, creator, id, attach }
}

describe('ảnh đính kèm tin Telegram', () => {
  it('readTelegramPhotos chỉ lấy ảnh, bỏ tệp hỏng, và báo số ảnh chưa gửi', async () => {
    const { db, creator, id, attach } = await setup()
    await attach('a.webp')
    await attach('b.webp')
    await attach('hong.webp')
    await attach('hoa-don.pdf', 'application/pdf')
    const { photos, extra } = await readTelegramPhotos(db, creator, 'payment_request', id)
    expect(photos.map((p) => p.name)).toEqual(['a.webp', 'b.webp'])
    expect(extra).toBe(1)
  })

  it('người không có quyền với bản ghi thì không có ảnh', async () => {
    const { db, id, attach } = await setup()
    await attach('a.webp')
    const stranger: AccessContext = {
      userId: crypto.randomUUID(),
      email: 'x@test.invalid',
      fullName: 'X',
      permissions: new Set(),
      facilityIds: new Set(),
      isAdmin: false,
    }
    expect(await readTelegramPhotos(db, stranger, 'payment_request', id)).toEqual({ photos: [], extra: 0 })
  })

  it('phiếu chờ duyệt: nhóm và người duyệt đều nhận ảnh ngay trước tin; người lập không nhận lại ảnh', async () => {
    const { db, creator, id, attach } = await setup()
    await attach('a.webp')
    await attach('b.webp')
    const sent: { method: string; chat: string }[] = []
    vi.stubGlobal('fetch', async (url: string, init: { body: string | FormData }) => {
      const body = init.body
      const chat = typeof body === 'string' ? String(JSON.parse(body).chat_id) : String(body.get('chat_id'))
      sent.push({ method: url.split('/').pop()!, chat })
      return Response.json({ ok: true, result: { message_id: sent.length } })
    })
    await announceSaved(db, id, creator)
    expect(sent).toEqual([
      { method: 'sendMediaGroup', chat: '-100' },
      { method: 'sendMessage', chat: '-100' },
      { method: 'sendMediaGroup', chat: '555' },
      { method: 'sendMessage', chat: '555' },
    ])
  })

  it('chặn chuyển tiếp theo từng nhóm: mặc định chặn, nhóm bật cho phép thì bỏ chặn, tin riêng vẫn chặn', async () => {
    const { db, creator, id, attach } = await setup()
    await attach('a.webp')
    const protectByChat = async () => {
      const seen: Record<string, boolean> = {}
      vi.stubGlobal('fetch', async (_url: string, init: { body: string | FormData }) => {
        const body = init.body
        const chat = typeof body === 'string' ? String(JSON.parse(body).chat_id) : String(body.get('chat_id'))
        const protect = typeof body === 'string' ? JSON.parse(body).protect_content : body.get('protect_content')
        // Lệnh sửa tin cũ không có cờ chặn, bỏ qua.
        if (protect == null) return Response.json({ ok: true, result: true })
        seen[chat] = seen[chat] === false ? false : String(protect) === 'true'
        return Response.json({ ok: true, result: { message_id: 1 } })
      })
      await announceSaved(db, id, creator)
      return seen
    }
    expect(await protectByChat()).toEqual({ '-100': true, '555': true })

    await db.update(telegramGroups).set({ allowForward: true })
    expect(await protectByChat()).toEqual({ '-100': false, '555': true })
  })

  it('phiếu đã chi: tin kết quả không gửi lại ảnh chứng từ cũ', async () => {
    const { db, creator, id, attach } = await setup()
    await attach('a.webp')
    await db.update(paymentRequests).set({ status: 'paid' })
    const methods: string[] = []
    vi.stubGlobal('fetch', async (url: string) => {
      methods.push(url.split('/').pop()!)
      return Response.json({ ok: true, result: { message_id: methods.length } })
    })
    await notifyPaymentPaid(db, id, creator)
    expect(methods.length).toBeGreaterThan(0)
    expect(methods.every((m) => m === 'sendMessage')).toBe(true)
  })

  it('phiếu đã chi: ảnh biên nhận người chi đính kèm đi trước tin Đã chi, chứng từ cũ thì không', async () => {
    const { db, creator, id, attach } = await setup()
    await attach('chung-tu.webp')
    await attach('bien-nhan.webp', 'image/webp', { kind: PAID_RECEIPT_KIND })
    await db.update(paymentRequests).set({ status: 'paid' })
    const sent: { method: string; names: string[] }[] = []
    vi.stubGlobal('fetch', async (url: string, init: { body: string | FormData }) => {
      const body = init.body
      const names =
        typeof body === 'string'
          ? []
          : [...body.entries()].flatMap(([, v]) => (v instanceof Blob && 'name' in v ? [String(v.name)] : []))
      sent.push({ method: url.split('/').pop()!, names })
      return Response.json({ ok: true, result: { message_id: sent.length } })
    })
    await notifyPaymentPaid(db, id, creator)
    // Một ảnh thì Telegram nhận bằng sendPhoto; chỉ có biên nhận, không có chứng từ cũ.
    expect(sent.map((s) => s.method)).toEqual(['sendPhoto', 'sendMessage'])
    expect(sent[0].names).toEqual(['bien-nhan.webp'])
  })

  it('người chi tải được biên nhận lên phiếu chờ chi; người không có quyền chi thì không', async () => {
    const { db, creator, id } = await setup()
    const storage = { createUploadUrl: async (key: string) => `memory:${key}` } as unknown as StorageAdapter
    const payer: AccessContext = {
      ...creator,
      userId: crypto.randomUUID(),
      permissions: new Set(['payment_requests.pay']),
    }
    const upload = (ctx: AccessContext) =>
      requestUpload(db, ctx, storage, {
        ownerType: 'payment_request',
        ownerId: id,
        contentType: 'image/jpeg',
        meta: { kind: PAID_RECEIPT_KIND },
      })
    await expect(upload(payer)).resolves.toHaveProperty('fileId')
    await expect(upload({ ...payer, permissions: new Set() })).rejects.toThrow()
  })

  it('yêu cầu sửa chấm công có ảnh: người duyệt nhận ảnh rồi tin có nút Duyệt, Từ chối, Mở yêu cầu', async () => {
    const { db, creator } = await setup()
    const boss: AccessContext = { ...creator, permissions: new Set(['hr_staff']), isAdmin: true }
    const [bossRow] = await db.select().from(userProfiles).where(eq(userProfiles.fullName, 'Bình'))
    await saveEmployee(
      db,
      { ...boss, userId: bossRow.id },
      {
        fullName: 'An',
        group: 'customer_service',
        startDate: '2026-01-01',
        userProfileId: creator.userId,
      },
    )
    const [template] = await db
      .insert(hrShiftTemplates)
      .values({ name: 'Sáng', startTime: '08:00', endTime: '16:00' })
      .returning()
    const staff: AccessContext = { ...creator, permissions: new Set() }
    const { id } = await createCorrection(
      db,
      staff,
      {
        kind: 'missing',
        day: '2026-12-08',
        templateId: template.id,
        startTime: '08:00',
        endTime: '16:00',
        reason: 'Quên chấm công',
      },
      new Date('2026-12-11T12:00:00+07:00'),
    )
    await db.insert(files).values({
      storageKey: 'test/ac.webp',
      name: 'ac.webp',
      contentType: 'image/webp',
      ownerType: 'attendance_request',
      ownerId: id,
      uploadedBy: staff.userId,
      confirmedAt: new Date(),
    })
    const sent: { method: string; chat: string; markup?: string }[] = []
    vi.stubGlobal('fetch', async (url: string, init: { body: string | FormData }) => {
      const body = init.body
      const json = typeof body === 'string' ? JSON.parse(body) : null
      sent.push({
        method: url.split('/').pop()!,
        chat: json ? String(json.chat_id) : String((body as FormData).get('chat_id')),
        markup: json?.reply_markup ? JSON.stringify(json.reply_markup) : undefined,
      })
      return Response.json({ ok: true, result: { message_id: sent.length } })
    })
    await submitCorrection(db, staff, id)
    const toApprover = sent.filter((m) => m.chat === '555')
    expect(toApprover.map((m) => m.method)).toEqual(['sendPhoto', 'sendMessage'])
    expect(toApprover[1].markup).toContain('Duyệt')
    expect(toApprover[1].markup).toContain('Mở đơn')
  })
})
