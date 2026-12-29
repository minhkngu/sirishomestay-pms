import { eq } from 'drizzle-orm'
import { hrEmployees, hrSalaryAdvances } from '@/db'
import type { DB } from '@/db/client'
import type { AccessContext } from '@/domain/access'
import { PAYMENT_METHOD_DISPLAY_LABELS } from '@/domain/payment-labels'
import { buildTelegramDeepLink } from '@/lib/telegram/inline'
import { renderTelegramTemplate, TELEGRAM_EVENT_META } from '@/lib/telegram/notifications'
import {
  dispatchTelegramEvent,
  emitNotification,
  getTelegramBotUsername,
  getUserTelegramId,
  readTelegramPhotos,
  sendTelegramGroupMessage,
  sendTelegramPhotos,
  telegramPhotoCaption,
} from '@/modules/platform'
import { advanceAudience, advanceMoneyVariables } from '../adjustments/notify'

/**
 * Tin Đã chi của một khoản ứng: cùng sự kiện với Đề nghị chi, kèm ảnh biên nhận, và nhắn riêng nhân viên nhận ứng.
 * Chưa cài quy tắc Telegram thì bỏ qua, không báo lỗi cho người chi.
 */
export async function notifyAdvancePaid(
  db: DB,
  ctx: AccessContext,
  { id, note }: { id: string; note?: string },
): Promise<void> {
  const [row] = await db.select().from(hrSalaryAdvances).where(eq(hrSalaryAdvances.id, id))
  if (!row || row.status !== 'paid') return
  const base = await advanceMoneyVariables(db, row, 'ĐÃ CHI')
  const variables = {
    ...base,
    hinh_thuc: PAYMENT_METHOD_DISPLAY_LABELS[row.method] ?? row.method,
    nguoi_chi: ctx.fullName || ctx.email,
    ghi_chu: [base.ghi_chu, note?.trim()].filter(Boolean).join('\n'),
  }
  const text = renderTelegramTemplate(TELEGRAM_EVENT_META.payment_paid.defaultTemplate, variables)
  const url = buildTelegramDeepLink(getTelegramBotUsername(), 'payments')
  const replyMarkup = { inline_keyboard: url ? [[{ text: 'Mở phiếu', url }]] : [] }
  const media = await readTelegramPhotos(db, ctx, 'advance_receipt', row.id)
  const photoCaption = telegramPhotoCaption(`Biên nhận ứng lương · ${base.noi_dung}`, media.extra)
  const [[employee], audience] = await Promise.all([
    db.select({ userId: hrEmployees.userProfileId }).from(hrEmployees).where(eq(hrEmployees.id, row.employeeId)),
    advanceAudience(db),
  ])
  const web = { actorId: ctx.userId, sourceKey: `payment_paid:${row.id}` }
  await dispatchTelegramEvent(db, {
    eventType: 'payment_paid',
    facilityId: null,
    text,
    variables,
    replyMarkup,
    photos: media.photos,
    photoCaption,
    web: {
      ...web,
      tableKey: 'hr_payroll',
      href: '/payments',
      recipientUserIds: audience.filter((p) => p.canPay && p.userId !== employee?.userId).map((p) => p.userId),
    },
  })
  // Nhân viên nhận ứng mở khoản của mình ở "Ứng lương của tôi".
  if (employee?.userId)
    await emitNotification(db, {
      ...web,
      eventType: 'payment_paid',
      tableKey: 'hr_payroll',
      href: '/my-advances',
      text,
      recipientUserIds: [employee.userId],
    })
  const chat = employee?.userId ? await getUserTelegramId(db, employee.userId) : null
  if (!chat) return
  if (media.photos.length) await sendTelegramPhotos(chat, media.photos, { caption: photoCaption })
  // Nhân viên không mở được Đề nghị chi nên tin riêng không kèm nút.
  await sendTelegramGroupMessage(db, chat, text, { protectContent: true })
}
