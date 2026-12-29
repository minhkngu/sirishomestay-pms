import '@/modules/registrations'
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  facilities,
  files,
  hrShiftTemplates,
  notifications,
  recordApprovals,
  userFacilities,
  userProfiles,
  workflowRules,
} from '@/db'
import type { DB } from '@/db/client'
import type { AccessContext, Permission } from '@/domain/access'
import { addDays, todayVN } from '@/domain/dates'
import { saveEmployee } from '@/modules/hr'
import { createCorrection, submitCorrection } from '@/modules/hr-attendance/server/corrections/service'
import { requestSalaryAdvance } from '@/modules/hr-payroll'
import { createRequest } from '@/modules/payments/server/requests/service'
import { createPurchase } from '@/modules/purchasing'
import { announceWorkflowStep } from '@/modules/platform/server/workflows/telegram'
import { createTestDb } from '../helpers/db'

vi.mock('@/lib/env', () => ({
  getServerEnv: () => ({ telegramBotToken: 'test-token', telegramBotUsername: 'siris_test_bot' }),
}))

const person = (fullName: string, permissions: Permission[] = [], isAdmin = false): AccessContext => ({
  userId: crypto.randomUUID(),
  email: `${crypto.randomUUID()}@example.com`,
  fullName,
  permissions: new Set(permissions),
  facilityIds: new Set(),
  isAdmin,
})
const staff = person('Nhân viên', ['purchasing', 'payment_requests'])
const approver = person('Người duyệt')
const boss = person('Quản trị', ['hr_staff'], true)
const now = new Date('2026-12-11T12:00:00+07:00')

describe('mẫu tin chờ duyệt đặt trên bước duyệt', () => {
  let db: DB, facilityId: string
  const sent: { method: string; body: Record<string, unknown> }[] = []

  beforeEach(async () => {
    sent.length = 0
    db = await createTestDb()
    await db.delete(workflowRules)
    facilityId = (await db.insert(facilities).values({ code: 'TD', name: 'Thảo Điền' }).returning())[0].id
    staff.facilityIds = new Set([facilityId])
    await db.insert(userProfiles).values([
      { id: staff.userId, email: staff.email, fullName: staff.fullName },
      { id: approver.userId, email: approver.email, fullName: approver.fullName, telegramUserId: '222' },
      { id: boss.userId, email: boss.email, fullName: boss.fullName, isAdmin: true },
    ])
    // Người duyệt phải thấy được cơ sở của đơn mới nhận tin.
    await db.insert(userFacilities).values([staff, approver].map((p) => ({ userId: p.userId, facilityId })))
    await saveEmployee(db, boss, {
      fullName: 'Nhân viên',
      group: 'customer_service',
      startDate: '2026-01-01',
      userProfileId: staff.userId,
    })
    vi.stubGlobal('fetch', async (url: string, init: { body: unknown }) => {
      const body = typeof init.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : {}
      sent.push({ method: url.split('/').pop()!, body })
      return Response.json({ ok: true, result: { message_id: 1000 + sent.length } })
    })
  })

  const rule = (tableKey: string, actionKey: string, telegramTemplate: string) =>
    db.insert(workflowRules).values({
      tableKey,
      actionKey,
      effectType: actionKey === 'correction' || actionKey === 'create_advance' ? 'enter_table' : 'unlock_action',
      stepName: 'Quản lý',
      approverUserIds: [approver.userId],
      telegramTemplate,
    })

  /** Gửi lại tin chờ của bước vừa tạo và trả về chữ người duyệt nhận. */
  async function announced(tableKey: string) {
    const [step] = await db.select().from(recordApprovals).where(eq(recordApprovals.tableKey, tableKey))
    sent.length = 0
    await db.delete(notifications)
    await announceWorkflowStep(db, step.id)
    return sent.filter((s) => s.method === 'sendMessage' && s.body.chat_id === '222').map((s) => String(s.body.text))
  }

  async function correction(template: string) {
    await rule('hr_timesheet', 'correction', template)
    const [shift] = await db
      .insert(hrShiftTemplates)
      .values({ name: 'Sáng', startTime: '08:00', endTime: '16:00' })
      .returning()
    const { id } = await createCorrection(
      db,
      staff,
      {
        kind: 'missing',
        day: '2026-12-08',
        templateId: shift.id,
        startTime: '08:00',
        endTime: '16:00',
        reason: 'Máy hỏng <gấp & cần>',
      },
      now,
    )
    await db.insert(files).values({
      storageKey: `test/${id}`,
      contentType: 'image/webp',
      ownerType: 'attendance_request',
      ownerId: id,
      uploadedBy: staff.userId,
      confirmedAt: new Date(),
    })
    await submitCorrection(db, staff, id)
    return announced('hr_timesheet')
  }

  async function advance(template: string) {
    await rule('hr_payroll', 'create_advance', template)
    await requestSalaryAdvance(db, staff, {
      amount: '2000000',
      paidOn: addDays(todayVN(), 2),
      method: 'transfer',
      reason: 'Việc gia đình',
    })
    return announced('hr_payroll')
  }

  async function purchase(template: string) {
    await rule('purchasing', 'spend', template)
    await createPurchase(db, staff, { name: 'Máy giặt', facilityId, quantity: 2, expectedPrice: 9_000_000 })
    return announced('purchasing')
  }

  async function payment(template: string) {
    await rule('payment_requests', 'pay', template)
    await createRequest(db, staff, {
      lines: [
        {
          type: 'manual_repair',
          facilityId,
          title: 'Sửa máy lạnh',
          amount: 850_000,
          payee: { name: 'Anh Năm', bankName: 'MB', bankAccount: '0123456789', bankAccountName: 'NGUYEN VAN NAM' },
        },
      ],
    })
    return announced('payment_requests')
  }

  it('sửa chấm công: áp mẫu của bước, thoát ký tự; chuông web chỉ tóm tắt', async () => {
    const [text] = await correction('🔔 <b>{{nhan_vien}}</b> xin sửa ({{loai}}): {{ly_do}}')
    expect(text).toBe('🔔 <b>Nhân viên</b> xin sửa (Thiếu chấm công): Máy hỏng &lt;gấp &amp; cần&gt;')
    const [web] = await db.select().from(notifications)
    expect(web.title).toContain('· chờ Quản lý')
    expect(web.body).toContain('Nhân viên, ngày ')
    expect(`${web.title} ${web.body}`).not.toContain('xin sửa')
  })

  it('ứng lương: mẫu riêng thay mẫu mặc định', async () => {
    const [text] = await advance('💵 {{nhan_vien}} ứng <b>{{so_tien}}</b> ({{ly_do}})')
    expect(text).toBe('💵 Nhân viên ứng <b>2.000.000 ₫</b> (Việc gia đình)')
  })

  it('ứng lương: để trống thì dùng mẫu mặc định', async () => {
    const [text] = await advance('')
    expect(text).toContain('YÊU CẦU ỨNG LƯƠNG')
    expect(text).toContain('<b>2.000.000 ₫</b>')
  })

  it('mua hàng: mẫu riêng', async () => {
    const [text] = await purchase('📦 {{mon_hang}} x{{so_luong}} = {{so_tien}} tại {{co_so}}')
    expect(text).toBe('📦 Máy giặt x2 = 9.000.000 ₫ tại Thảo Điền')
  })

  it('mua hàng: để trống thì dùng mẫu mặc định, không có ghi chú thì bỏ dòng ghi chú', async () => {
    const [text] = await purchase('')
    expect(text).toContain('Mua hàng · ')
    expect(text).toContain('Máy giặt (SL 2) · 9.000.000 ₫')
    expect(text).not.toContain('📝')
  })

  it('đề nghị chi: mẫu riêng là toàn bộ nội dung, không nối thêm khoản lần nữa', async () => {
    const [text] = await payment('💰 {{ma}} cho {{nguoi_nhan}} ({{so_tien}})\n{{cac_khoan}}')
    expect(text).toContain('cho Anh Năm (850.000 ₫)')
    expect(text.match(/Sửa máy lạnh/g)).toHaveLength(1)
    expect(text).not.toContain('0123456789')
  })

  it('đề nghị chi: để trống thì mẫu mặc định gồm mã, từng khoản, người nhận', async () => {
    const [text] = await payment('')
    expect(text).toContain('Đề nghị chi · chờ Quản lý')
    expect(text).toContain('1. Sửa máy lạnh')
    expect(text).toContain('👥 Anh Năm')
  })

  it('mẫu riêng điền ra rỗng thì dùng mẫu mặc định', async () => {
    const [text] = await purchase('📝 {{ghi_chu}}')
    expect(text).toContain('Mua hàng · ')
  })

  it('mẫu cũ có dấu < lạ được gửi dạng chữ, không làm hỏng tin', async () => {
    const [text] = await purchase('Mua <gấp> {{mon_hang}}')
    expect(text).toBe('Mua &lt;gấp&gt; Máy giặt')
  })
})
