import { eq } from 'drizzle-orm'
import { hrEmployees, userProfiles } from '@/db'
import type { DB } from '@/db/client'
import { formatDateVN } from '@/domain/dates'
import { formatVND } from '@/domain/money'
import { PAYMENT_METHOD_DISPLAY_LABELS } from '@/domain/payment-labels'
import { buildTelegramDeepLink } from '@/lib/telegram/inline'
import { renderTelegramTemplate, TELEGRAM_EVENT_META } from '@/lib/telegram/notifications'
import {
  dispatchTelegramEvent,
  effectiveCodes,
  getTelegramBotUsername,
  sendTelegramGroupMessage,
} from '@/modules/platform'
import type { AdvanceRow } from './requests'

const EVENT = 'salary_advance_request'

async function variablesOf(db: DB, row: AdvanceRow) {
  const [employee] = await db
    .select({ name: hrEmployees.fullName })
    .from(hrEmployees)
    .where(eq(hrEmployees.id, row.employeeId))
  return {
    nhan_vien: employee?.name ?? '',
    so_tien: formatVND(Number(row.amount)),
    hinh_thuc: row.status === 'pending' ? 'Chọn khi chi' : (PAYMENT_METHOD_DISPLAY_LABELS[row.method] ?? row.method),
    ngay_can: formatDateVN(row.paidOn),
    ly_do: row.reason,
  }
}

/** Nội dung đơn trên quy trình duyệt. */
export async function approvalOf(db: DB, row: AdvanceRow) {
  const v = await variablesOf(db, row)
  return {
    tableKey: 'hr_payroll',
    actionKey: 'create_advance',
    recordId: row.id,
    amount: Number(row.amount),
    title: `Ứng lương · ${v.nhan_vien}`,
    summary: [
      { label: 'Hình thức', value: v.hinh_thuc },
      { label: 'Ngày cần', value: v.ngay_can },
      { label: 'Lý do', value: v.ly_do },
    ].filter((s) => s.value),
  }
}

export async function advanceNotice(db: DB, row: AdvanceRow) {
  const variables = await variablesOf(db, row)
  const text = renderTelegramTemplate(TELEGRAM_EVENT_META[EVENT].defaultTemplate, variables)
  return { text, event: { eventType: EVENT, variables } } as const
}

/** Bộ biến của hai tin tiền dùng chung với Đề nghị chi; khoản ứng không có mã nên ghi “Ứng lương”. */
export async function advanceMoneyVariables(db: DB, row: AdvanceRow, heading: string) {
  const v = await variablesOf(db, row)
  const [creator] = await db
    .select({ name: userProfiles.fullName })
    .from(userProfiles)
    .where(eq(userProfiles.id, row.createdBy))
  return {
    tieu_de_tin: heading,
    ma: 'Ứng lương',
    noi_dung: v.nhan_vien,
    loai: 'Ứng lương',
    co_so: 'Không theo cơ sở',
    cac_khoan: `📅 Cần ngày: ${v.ngay_can}`,
    so_tien: `${v.so_tien} ₫`,
    nguoi_nhan: v.nhan_vien,
    nguoi_gui: creator?.name ?? '',
    ghi_chu: v.ly_do,
  }
}

/**
 * Tài khoản đang hoạt động kèm quyền với khoản ứng. `canPay` đúng như ai thấy mục ứng lương ở Đề nghị chi
 * (`canPayAdvance`), nên chuông web chỉ báo cho đúng những người đó.
 */
export async function advanceAudience(db: DB) {
  const [people, codes] = await Promise.all([
    db
      .select({ userId: userProfiles.id, telegramId: userProfiles.telegramUserId, isAdmin: userProfiles.isAdmin })
      .from(userProfiles)
      .where(eq(userProfiles.isActive, true)),
    effectiveCodes(db),
  ])
  return people.map((person) => {
    const held = codes.get(person.userId)
    const paysMoney = person.isAdmin || !!held?.has('payment_requests.pay')
    return { ...person, paysMoney, canPay: paysMoney || !!held?.has('hr_payroll') }
  })
}

/**
 * Khoản ứng vừa vào Chờ chi (duyệt xong, không cần duyệt, hoặc lập từ Đề nghị chi): báo nhóm Chờ chi và nhắn riêng
 * người có quyền Chi tiền.
 */
export async function notifyAdvanceApproved(db: DB, row: AdvanceRow, approvedByName?: string): Promise<void> {
  const variables = {
    ...(await advanceMoneyVariables(db, row, 'ĐÃ DUYỆT · CHỜ CHI')),
    nguoi_duyet: approvedByName ?? 'Không cần duyệt',
  }
  const text = renderTelegramTemplate(TELEGRAM_EVENT_META.payment_approved.defaultTemplate, variables)
  const url = buildTelegramDeepLink(getTelegramBotUsername(), 'payments')
  const replyMarkup = { inline_keyboard: url ? [[{ text: 'Mở phiếu', url }]] : [] }
  const audience = await advanceAudience(db)
  await dispatchTelegramEvent(db, {
    eventType: 'payment_approved',
    text,
    variables,
    replyMarkup,
    web: {
      tableKey: 'hr_payroll',
      href: '/payments',
      recipientUserIds: audience.filter((p) => p.canPay && p.userId !== row.createdBy).map((p) => p.userId),
    },
  })
  for (const { userId, telegramId, paysMoney } of audience) {
    if (userId === row.createdBy || !telegramId || !paysMoney) continue
    await sendTelegramGroupMessage(db, telegramId, text, { replyMarkup, protectContent: true })
  }
}
