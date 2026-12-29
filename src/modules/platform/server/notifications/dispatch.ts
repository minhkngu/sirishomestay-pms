/**
 * Một đường gửi cho mọi thông báo theo quy tắc: ghi chuông web nếu quy tắc bật kênh Web, gửi Telegram nếu bật
 * kênh Telegram. Hai kênh độc lập: lỗi Telegram không làm mất tin web và không làm hỏng thao tác nghiệp vụ.
 */
import { and, asc, eq } from 'drizzle-orm'
import { telegramDeliveries, telegramGroups, telegramNotificationRules } from '@/db'
import type { DB } from '@/db/client'
import { NO_FACILITY } from '@/domain/access'
import { currentOperationId } from '@/lib/operation'
import {
  TELEGRAM_EVENT_META,
  isCustomMessageEvent,
  renderTelegramTemplate,
  type TelegramRealtimeEventType,
} from '@/lib/telegram/notifications'
import {
  canSendTelegram,
  ruleGroupColumns,
  sendToRuleTargets,
  usableTarget,
  type RuleTarget,
  type TelegramPhoto,
} from '../telegram-notifications'
import { emitNotification, type NotificationInput } from './service'

/** Phần riêng cho chuông web của một sự kiện; bỏ trống thì suy từ loại sự kiện. */
export type WebNotice = Partial<Omit<NotificationInput, 'eventType' | 'text'>>

const NO_BOT = 'Chưa cấu hình TELEGRAM_BOT_TOKEN'

/** Gửi một sự kiện theo mọi quy tắc đang bật của nó ở cơ sở đó. */
export async function dispatchNotification(
  db: DB,
  payload: {
    eventType: TelegramRealtimeEventType
    facilityId?: string | null
    text: string
    variables?: Record<string, string | null | undefined>
    replyMarkup?: unknown
    protectContent?: boolean
    /** Ảnh gửi ngay trước tin, ở cùng nhóm và topic. */
    photos?: TelegramPhoto[]
    photoCaption?: string
    /** `false`: nơi gọi đã tự ghi tin web (tránh trùng). */
    web?: WebNotice | false
    /** `false`: chỉ ghi chuông web (vd. phiếu nội bộ không đăng vào nhóm). */
    telegram?: false
  },
): Promise<{ matched: number; sent: number; errors: string[]; messages: { chatId: string; messageId: number }[] }> {
  let sent = 0
  const errors: string[] = []
  const messages: { chatId: string; messageId: number }[] = []
  const rows = await db
    .select({ rule: telegramNotificationRules, ...ruleGroupColumns })
    .from(telegramNotificationRules)
    .leftJoin(telegramGroups, eq(telegramGroups.id, telegramNotificationRules.groupId))
    .where(and(eq(telegramNotificationRules.eventType, payload.eventType), eq(telegramNotificationRules.enabled, true)))
    .orderBy(asc(telegramNotificationRules.createdAt))
    .then((all) =>
      all.filter(({ rule }) => {
        const facs = rule.facilityIds ?? []
        return !payload.facilityId || !facs.length || facs.includes(payload.facilityId)
      }),
    )
    .catch((e) => {
      console.error('Không đọc được quy tắc thông báo:', e)
      errors.push(e instanceof Error ? e.message : 'Lỗi đọc quy tắc thông báo')
      return []
    })
  const channels = rows.map((row) => ({
    rule: row.rule,
    target: row.rule.telegramEnabled ? usableTarget(row, row.rule.userIds ?? []) : null,
  }))
  const webRules = rows.filter(({ rule }) => rule.webEnabled)
  const manual = TELEGRAM_EVENT_META[payload.eventType].mode !== 'realtime'
  const render = (template: string | null | undefined) =>
    template?.trim() && payload.variables ? renderTelegramTemplate(template, payload.variables) : payload.text

  // Tin tức thời chưa có quy tắc nào vẫn lên chuông; nút bấm tay chỉ lên chuông khi có quy tắc bật Web.
  const toWeb = payload.web !== false && (webRules.length > 0 || (!manual && rows.length === 0))
  if (toWeb)
    await emitNotification(db, {
      eventType: payload.eventType,
      text: render(webRules.find(({ rule }) => rule.messageTemplate?.trim())?.rule.messageTemplate),
      facilityIds: payload.facilityId ? [payload.facilityId] : [],
      ...payload.web,
    })

  try {
    for (const { rule, target } of channels) {
      const onWeb = toWeb && rule.webEnabled
      let res: Awaited<ReturnType<typeof sendToRuleTargets>> | null = null
      if (target && payload.telegram !== false) {
        if (canSendTelegram())
          res = await sendToRuleTargets(db, target, {
            text: render(rule.messageTemplate),
            replyMarkup: payload.replyMarkup,
            protectContent: payload.protectContent,
            photos: payload.photos,
            photoCaption: payload.photoCaption,
          })
        // Bấm tay mà không kênh nào đi được thì phải báo; tin tự động thì bỏ qua lặng lẽ.
        else if (manual && !toWeb && !errors.includes(NO_BOT)) errors.push(NO_BOT)
      }
      if (res) {
        sent += res.sent
        errors.push(...res.errors)
        messages.push(...res.messages)
        // Lưu dấu vết lần gửi; lỗi khi lưu không làm hỏng việc gửi.
        await db
          .insert(telegramDeliveries)
          .values({
            operationId: currentOperationId(),
            eventType: payload.eventType,
            ruleId: rule.id,
            facilityId: payload.facilityId ?? null,
            attempted: res.attempted,
            sent: res.sent,
            error: res.errors.join('; ') || null,
          })
          .catch((e) => console.error('Không lưu được lần gửi Telegram:', e))
      }
      if (!res && !onWeb) continue
      // Quy tắc báo thành công khi tin lên chuông hoặc ít nhất một nơi nhận được tin.
      const delivered = onWeb || Boolean(res?.sent)
      await db
        .update(telegramNotificationRules)
        .set({
          lastSentAt: delivered ? new Date() : rule.lastSentAt,
          lastError: res && !res.sent ? (res.errors[0] ?? null) : null,
          updatedAt: new Date(),
        })
        .where(eq(telegramNotificationRules.id, rule.id))
    }
  } catch (e) {
    console.error('dispatchNotification failed:', e)
    errors.push(e instanceof Error ? e.message : 'Lỗi gửi thông báo Telegram')
  }
  return { matched: channels.filter((c) => c.rule.webEnabled || c.target).length, sent, errors, messages }
}

/** Tên cũ, giữ cho các nơi đang gọi. */
export const dispatchTelegramEvent = dispatchNotification

/** Tin của một quy tắc cụ thể (hẹn giờ, nút bấm tay): ghi chuông và gửi Telegram theo kênh quy tắc đang bật. */
export async function dispatchRuleNotification(
  db: DB,
  input: {
    rule: {
      eventType: string
      name: string
      webEnabled: boolean
      telegramEnabled: boolean
      groupId: string | null
      userIds: string[] | null
      facilityIds: string[] | null
    }
    target: RuleTarget | null
    text: string
    actorId?: string
    /** `false`: tin mẫu để thử Telegram, không đưa lên chuông. */
    web?: false
  },
): Promise<{ web: boolean; attempted: number; sent: number; errors: string[] }> {
  const { rule, target, text } = input
  const toWeb = input.web !== false && rule.webEnabled
  if (toWeb) {
    const custom = isCustomMessageEvent(rule.eventType)
    const facilityIds = rule.facilityIds ?? []
    await emitNotification(db, {
      eventType: rule.eventType,
      // Tin tự soạn không có tiêu đề riêng: lấy tên quy tắc làm dòng đầu.
      text: custom ? `${rule.name}\n${text}` : text,
      // Tổng kết tài chính gộp mọi cơ sở là số chung, như khoản chung ở Thu chi.
      facilityIds: facilityIds.length || rule.eventType !== 'finance_daily_summary' ? facilityIds : [NO_FACILITY],
      // Tin tự soạn chỉ gửi cho người (không chọn nhóm) thì chuông cũng chỉ hiện cho những người đó.
      recipientUserIds: custom && !rule.groupId && rule.userIds?.length ? rule.userIds : undefined,
      actorId: input.actorId,
    })
  }
  if (!rule.telegramEnabled || !target) return { web: toWeb, attempted: 0, sent: 0, errors: [] }
  if (!canSendTelegram()) return { web: toWeb, attempted: 0, sent: 0, errors: toWeb ? [] : [NO_BOT] }
  const res = await sendToRuleTargets(db, target, { text })
  return { web: toWeb, attempted: res.attempted, sent: res.sent, errors: res.errors }
}
