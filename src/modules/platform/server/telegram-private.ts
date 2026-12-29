import { and, eq, inArray, isNotNull } from 'drizzle-orm'
import { userProfiles } from '@/db'
import type { DB } from '@/db/client'
import { emitNotification } from './notifications/service'
import { sendTelegramGroupMessage, sendTelegramPhotos, type TelegramPhoto } from './telegram-notifications'

/**
 * Gửi riêng cho từng người trong danh sách, không qua nhóm: chuông web cho mọi người, Telegram cho người đang hoạt
 * động đã liên kết.
 * Một người lỗi (chặn bot, đổi tài khoản) không làm mất tin của người khác. Trả số tin gửi được.
 */
export async function sendPrivateTelegram(
  db: DB,
  userIds: string[],
  message: {
    text: string
    replyMarkup?: unknown
    photos?: TelegramPhoto[]
    photoCaption?: string
    web?: { eventType: string; href: string; tableKey: string; actorId: string }
  },
): Promise<number> {
  if (userIds.length === 0) return 0
  // Người chưa liên kết Telegram vẫn nhận trên chuông web.
  await emitNotification(db, {
    eventType: 'member_notice',
    ...message.web,
    kind: 'operations',
    text: message.text,
    recipientUserIds: userIds,
  })
  const people = await db
    .select({ telegramId: userProfiles.telegramUserId })
    .from(userProfiles)
    .where(
      and(
        inArray(userProfiles.id, [...new Set(userIds)]),
        eq(userProfiles.isActive, true),
        isNotNull(userProfiles.telegramUserId),
      ),
    )
  let sent = 0
  for (const { telegramId } of people) {
    if (!telegramId) continue
    if (message.photos?.length) await sendTelegramPhotos(telegramId, message.photos, { caption: message.photoCaption })
    const r = await sendTelegramGroupMessage(db, telegramId, message.text, {
      replyMarkup: message.replyMarkup,
      protectContent: true,
    })
    if (r.ok) sent += 1
  }
  return sent
}
