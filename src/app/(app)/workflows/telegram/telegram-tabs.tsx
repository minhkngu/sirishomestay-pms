'use client'

import { RailTabs } from '@/components/rail-tabs'
import { CorrectionNoticeEditor, type CorrectionNotice } from '@/modules/hr-attendance/ui'
import type { TelegramGroupRow, TelegramNotificationRuleRow, TelegramRecipient } from '@/modules/platform'
import { TELEGRAM_NOTIFICATION_EVENTS } from '@/lib/telegram/notifications'
import { TelegramNotificationsSettings } from '@/modules/platform/ui'

/** Mã mục cũ trong `?sub=`: mở về tab mới tương ứng. */
const OLD_SUBS: Record<string, string> = {
  rules: 'settings',
  groups: 'connections',
  share: 'connections',
  'attendance-approval': 'connections',
}
/** Quy tắc đếm vào "đang bật": bỏ các dòng chỉ lưu mẫu tin riêng. */
const TELEGRAM_EVENT_CODES = new Set<string>(TELEGRAM_NOTIFICATION_EVENTS.map((e) => e.code))

export function TelegramTabs({
  initialSub,
  groups,
  rules,
  people,
  facilities,
  botUsername,
  correctionNotice,
  canEdit,
}: {
  initialSub?: string
  groups: TelegramGroupRow[]
  rules: TelegramNotificationRuleRow[]
  people: TelegramRecipient[]
  facilities: { id: string; name: string }[]
  botUsername: string | null
  correctionNotice: CorrectionNotice
  canEdit: boolean
}) {
  const shared = { groups, rules, people, facilities, botUsername }
  return (
    <div className="max-w-5xl">
      <RailTabs
        label="Thông báo"
        initial={initialSub && (OLD_SUBS[initialSub] ?? initialSub)}
        items={[
          {
            value: 'settings',
            label: 'Cài đặt thông báo',
            meta: `${rules.filter((r) => r.enabled && TELEGRAM_EVENT_CODES.has(r.eventType)).length} đang bật`,
            content: <TelegramNotificationsSettings section="rules" {...shared} />,
          },
          {
            value: 'connections',
            label: 'Kết nối Telegram',
            meta: groups.length,
            content: (
              <>
                <TelegramNotificationsSettings section="connections" {...shared} />
                <CorrectionNoticeEditor initial={correctionNotice} canEdit={canEdit} />
              </>
            ),
          },
        ]}
      />
    </div>
  )
}
