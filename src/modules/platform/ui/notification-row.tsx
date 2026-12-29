'use client'

import { CheckCircleIcon, MegaphoneIcon, MoneyIcon, UsersIcon, WrenchIcon } from '@phosphor-icons/react/ssr'
import { cn } from '@/lib/utils'
import {
  NOTIFICATION_KIND_LABELS,
  notificationAge,
  type NotificationItem,
  type NotificationKind,
} from '../domain/notifications'

const ICONS: Record<NotificationKind, typeof MoneyIcon> = {
  approval: CheckCircleIcon,
  finance: MoneyIcon,
  operations: WrenchIcon,
  hr: UsersIcon,
  general: MegaphoneIcon,
}

/** Một tin trong hộp chuông và trang lịch sử. Tin chưa đọc có chấm và chữ đậm. */
export function NotificationRow({
  item,
  onOpen,
}: {
  item: NotificationItem
  onOpen: (item: NotificationItem) => void
}) {
  const Icon = ICONS[item.kind]
  return (
    <button
      type="button"
      onClick={() => onOpen(item)}
      className={cn(
        'flex w-full gap-3 px-3 py-3 text-left transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none',
        !item.read && 'bg-primary/5',
      )}
    >
      <span
        className={cn(
          'flex size-8 shrink-0 items-center justify-center rounded-full',
          item.read ? 'bg-muted text-muted-foreground' : 'bg-primary/10 text-primary',
        )}
        title={NOTIFICATION_KIND_LABELS[item.kind]}
      >
        <Icon className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn('line-clamp-2 text-[13px]', item.read ? 'text-foreground' : 'font-semibold')}>
          {item.title}
        </span>
        {item.body && (
          <span className="mt-0.5 line-clamp-2 text-xs whitespace-pre-line text-muted-foreground">{item.body}</span>
        )}
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1.5">
        {/* Giờ lấy theo máy người xem nên lệch nhẹ giữa server và trình duyệt là bình thường. */}
        <span className="text-xs text-muted-foreground tabular-nums" suppressHydrationWarning>
          {notificationAge(item.createdAt)}
        </span>
        {!item.read && <span className="size-2 rounded-full bg-primary" aria-label="Chưa đọc" />}
      </span>
    </button>
  )
}
