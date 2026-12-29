'use client'

import { BellIcon } from '@phosphor-icons/react/ssr'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import {
  NOTIFICATION_BELL_LIMIT,
  NOTIFICATION_FILTERS,
  unreadBadge,
  type NotificationFilter,
  type NotificationItem,
} from '../domain/notifications'
import { useNotifications } from './notification-provider'
import { NotificationRow } from './notification-row'

const PHONE = '(max-width: 767px)'
const subscribe = (onChange: () => void) => {
  const media = window.matchMedia(PHONE)
  media.addEventListener('change', onChange)
  return () => media.removeEventListener('change', onChange)
}

/** Nút chuông: máy tính mở hộp nhỏ cạnh nút, điện thoại mở bảng trượt từ đáy. */
export function NotificationBell() {
  const { count } = useNotifications()
  const [open, setOpen] = useState(false)
  const phone = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(PHONE).matches,
    () => false,
  )
  const trigger = (
    <button
      type="button"
      aria-label={count ? `Thông báo, ${unreadBadge(count)} tin chưa đọc` : 'Thông báo'}
      className="relative flex size-10 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground md:size-8"
    >
      <BellIcon className="size-5 md:size-4" />
      {count > 0 && (
        <span className="absolute top-0.5 right-0.5 min-w-4 rounded-full bg-destructive px-1 text-[10px] leading-4 font-semibold text-white tabular-nums md:-top-0.5 md:-right-1">
          {unreadBadge(count)}
        </span>
      )}
    </button>
  )
  const panel = <NotificationPanel onClose={() => setOpen(false)} />
  if (phone)
    return (
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger render={trigger} />
        <SheetContent
          side="bottom"
          showCloseButton={false}
          className="max-h-[85vh] gap-0 rounded-t-2xl pb-[env(safe-area-inset-bottom)]"
        >
          <SheetTitle className="sr-only">Thông báo</SheetTitle>
          {panel}
        </SheetContent>
      </Sheet>
    )
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={trigger} />
      <PopoverContent align="end" sideOffset={8} className="w-96 gap-0 overflow-hidden p-0">
        {panel}
      </PopoverContent>
    </Popover>
  )
}

/** Chỉ dựng khi chuông đang mở, nên danh sách chỉ tải lúc đó. */
function NotificationPanel({ onClose }: { onClose: () => void }) {
  const { count, version, markRead, markAllRead } = useNotifications()
  const router = useRouter()
  const [filter, setFilter] = useState<NotificationFilter>('all')
  const [result, setResult] = useState<{ key: string; items: NotificationItem[] | null } | null>(null)
  const key = `${filter}:${version}`

  useEffect(() => {
    const abort = new AbortController()
    fetch(`/api/notifications?filter=${filter}&limit=${NOTIFICATION_BELL_LIMIT}`, {
      cache: 'no-store',
      signal: abort.signal,
    })
      .then(async (res) => (res.ok ? ((await res.json()) as { items: NotificationItem[] }).items : null))
      .then((items) => setResult({ key, items }))
      .catch(() => {
        if (!abort.signal.aborted) setResult({ key, items: null })
      })
    return () => abort.abort()
  }, [filter, key])

  // Đổi bộ lọc thì chờ danh sách mới; tin mới về trong lúc đang xem thì giữ danh sách cũ tới khi tải xong.
  const loading = !result || result.key.split(':')[0] !== filter
  const open = (item: NotificationItem) => {
    if (!item.read) markRead(item.id)
    onClose()
    if (item.href) router.push(item.href)
  }

  return (
    <div className="flex min-h-0 flex-col">
      <div className="flex items-center justify-between gap-2 px-3 pt-3 pb-2">
        <p className="text-sm font-semibold">Thông báo</p>
        <button
          type="button"
          disabled={count === 0}
          onClick={() => {
            markAllRead()
            setResult((r) => r && { ...r, items: r.items?.map((i) => ({ ...i, read: true })) ?? null })
          }}
          className="rounded-md px-2 py-1 text-xs font-medium text-primary hover:bg-muted/70 disabled:text-muted-foreground disabled:hover:bg-transparent"
        >
          Đọc tất cả
        </button>
      </div>
      <div role="group" aria-label="Lọc thông báo" className="flex gap-1.5 px-3 pb-2">
        {NOTIFICATION_FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            aria-pressed={filter === f.value}
            onClick={() => setFilter(f.value)}
            className={cn(
              'h-8 rounded-full border px-3 text-xs font-medium transition-colors',
              filter === f.value
                ? 'border-primary/40 bg-primary/10 font-semibold text-primary'
                : 'border-border/80 text-foreground hover:bg-muted/60',
            )}
          >
            {f.label}
            {f.value === 'unread' && count > 0 && ` (${unreadBadge(count)})`}
          </button>
        ))}
      </div>
      <div className="max-h-[min(24rem,60vh)] min-h-32 divide-y divide-border/60 overflow-y-auto overscroll-contain border-t border-border/60">
        {loading ? (
          <div className="space-y-3 p-3">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : !result.items ? (
          <p className="p-6 text-center text-[13px] text-muted-foreground">
            Không tải được thông báo. Đóng rồi mở lại chuông.
          </p>
        ) : result.items.length === 0 ? (
          <p className="p-6 text-center text-[13px] text-muted-foreground">
            {filter === 'unread' ? 'Đã đọc hết.' : 'Chưa có thông báo nào.'}
          </p>
        ) : (
          result.items.map((item) => <NotificationRow key={item.id} item={item} onOpen={open} />)
        )}
      </div>
      <Link
        href="/notifications"
        prefetch={false}
        onClick={onClose}
        className="border-t border-border/60 px-3 py-2.5 text-center text-[13px] font-medium text-primary hover:bg-muted/60"
      >
        Xem tất cả thông báo
      </Link>
    </div>
  )
}
