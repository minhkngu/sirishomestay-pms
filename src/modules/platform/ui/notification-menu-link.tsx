'use client'

import { BellIcon } from '@phosphor-icons/react/ssr'
import Link from 'next/link'
import { unreadBadge } from '../domain/notifications'
import { useNotifications } from './notification-provider'

/** Mục "Thông báo" trong menu điện thoại, dùng khi mở trong Telegram (thanh trên cùng đang ẩn). */
export function NotificationMenuLink() {
  const { count } = useNotifications()
  return (
    <Link
      href="/notifications"
      prefetch={false}
      className="flex h-12 items-center gap-3 rounded-3xl bg-card px-4 text-base font-semibold active:scale-[0.98]"
    >
      <BellIcon className="size-5 text-primary" />
      <span className="flex-1">Thông báo</span>
      {count > 0 && (
        <span className="rounded-full bg-destructive px-2 text-xs leading-5 font-semibold text-white tabular-nums">
          {unreadBadge(count)}
        </span>
      )}
    </Link>
  )
}
