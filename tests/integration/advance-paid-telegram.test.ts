import { beforeEach, describe, expect, it, vi } from 'vitest'
import { files, telegramGroups, telegramNotificationRules, userProfiles } from '@/db'
import type { DB } from '@/db/client'
import type { AccessContext } from '@/domain/access'
import { todayVN } from '@/domain/dates'
import { saveEmployee } from '@/modules/hr'
import { recordSalaryAdvance } from '@/modules/hr-payroll'
import { createTestDb } from '../helpers/db'

const holder = vi.hoisted(() => ({ db: undefined as unknown, ctx: undefined as unknown, jobs: [] as Promise<void>[] }))

vi.mock('@/db/client', () => ({
  get db() {
    return holder.db
  },
}))
vi.mock('next/cache', () => ({ revalidatePath: () => {} }))
vi.mock('@/lib/telegram/run-after', () => ({
  runAfterSafe: (fn: () => Promise<void>) => void holder.jobs.push(fn()),
}))
vi.mock('@/lib/env', () => ({
  getServerEnv: () => ({ telegramBotToken: 'test-token', telegramBotUsername: 'siris_test_bot' }),
}))
vi.mock('@/modules/platform/server/storage', () => ({
  getStorage: () => ({ read: async (key: string) => new TextEncoder().encode(key).buffer }),
}))
vi.mock('@/modules/platform', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/modules/platform')>()),
  getAccessContext: async () => holder.ctx,
}))

import { payApprovedAdvanceAction } from '@/modules/approvals/server/actions'

const userId = crypto.randomUUID()
const employeeUserId = crypto.randomUUID()
const hr: AccessContext = {
  userId,
  email: 'hr@test.invalid',
  fullName: 'Quản lý',
  permissions: new Set(['hr_staff', 'hr_payroll']),
  facilityIds: new Set(),
  isAdmin: false,
}

describe('chi khoản ứng tự báo Đã chi qua Telegram', () => {
  let db: DB, advanceId: string
  const sent: { method: string; chat: string; names: string[]; text: string }[] = []

  beforeEach(async () => {
    sent.length = 0
    holder.jobs.length = 0
    db = await createTestDb()
    holder.db = db
    holder.ctx = hr
    await db.insert(userProfiles).values([
      { id: userId, email: hr.email, fullName: hr.fullName },
      { id: employeeUserId, email: 'an@test.invalid', fullName: 'An', telegramUserId: '777' },
    ])
    const employee = await saveEmployee(db, hr, {
      fullName: 'An',
      group: 'customer_service',
      startDate: '2026-01-01',
      userProfileId: employeeUserId,
    })
    const advance = await recordSalaryAdvance(db, hr, {
      employeeId: employee.id,
      paidOn: todayVN(),
      amount: '300000',
      method: 'transfer',
    })
    advanceId = advance.id
    vi.stubGlobal('fetch', async (url: string, init: { body: string | FormData }) => {
      const body = init.body
      const json = typeof body === 'string' ? JSON.parse(body) : null
      const names =
        typeof body === 'string'
          ? []
          : [...body.entries()].flatMap(([, v]) => (v instanceof Blob && 'name' in v ? [String(v.name)] : []))
      sent.push({
        method: url.split('/').pop()!,
        chat: String(json ? json.chat_id : (body as FormData).get('chat_id')),
        names,
        text: json?.text ?? '',
      })
      return Response.json({ ok: true, result: { message_id: sent.length } })
    })
  })

  const addRule = async () => {
    const [group] = await db
      .insert(telegramGroups)
      .values({ botUsername: 'siris_test_bot', chatId: '-100', title: 'Kế toán' })
      .returning()
    await db.insert(telegramNotificationRules).values({ name: 'Đã chi', eventType: 'payment_paid', groupId: group.id })
  }
  const attach = (name: string, contentType = 'image/jpeg') =>
    db.insert(files).values({
      storageKey: `test/${name}`,
      name,
      contentType,
      ownerType: 'advance_receipt',
      ownerId: advanceId,
      uploadedBy: userId,
      confirmedAt: new Date(),
    })
  const pay = async (note?: string) => {
    const result = await payApprovedAdvanceAction({ id: advanceId, source: 'transfer', paidOn: todayVN(), note })
    await Promise.all(holder.jobs)
    return result
  }
  const calls = (chat: string) => sent.filter((s) => s.chat === chat)

  it('ảnh biên nhận đi trước tin Đã chi vào nhóm và tới nhân viên, bỏ PDF', async () => {
    await addRule()
    await attach('bien-nhan.jpg')
    await attach('phieu.pdf', 'application/pdf')
    expect((await pay('Đã chuyển khoản')).ok).toBe(true)
    for (const chat of ['-100', '777']) {
      expect(calls(chat).map((s) => s.method)).toEqual(['sendPhoto', 'sendMessage'])
      expect(calls(chat)[0].names).toEqual(['bien-nhan.jpg'])
    }
    const { text } = calls('-100')[1]
    expect(text).toContain('ĐÃ CHI')
    expect(text).toContain('Ứng lương · <b>An</b>')
    expect(text).toContain('Người chi: Quản lý')
    expect(text).toContain('Đã chuyển khoản')
  })

  it('chưa cài quy tắc: chi vẫn xong, không báo lỗi, chỉ nhắn nhân viên', async () => {
    expect((await pay()).ok).toBe(true)
    expect(sent.map((s) => [s.method, s.chat])).toEqual([['sendMessage', '777']])
  })
})
