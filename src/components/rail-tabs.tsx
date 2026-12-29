'use client'

import { Tabs } from '@base-ui/react/tabs'
import { useState, useSyncExternalStore, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

export type RailItem = {
  value: string
  label: string
  /** Hiện trạng ngắn của mục (số lượng, bật hay tắt), đọc được mà không cần mở. */
  meta?: string | number
  /** Mục đang tắt hoặc chưa có gì: nhãn màu xám. Số 0 tự tính là tắt. */
  off?: boolean
  content: ReactNode
}

const subscribe = (onChange: () => void) => {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

/** Mục lục bên trái (điện thoại: hàng gạch chân vuốt ngang), bên phải là mục đang chọn. */
export function RailTabs({ label, items, initial }: { label: string; items: RailItem[]; initial?: string }) {
  const [picked, setPicked] = useState<string>()
  const hash = useSyncExternalStore(
    subscribe,
    () => window.location.hash.slice(1),
    () => '',
  )
  const value = [picked, hash, initial].find((v) => items.some((item) => item.value === v)) ?? items[0]?.value
  return (
    <Tabs.Root value={value} onValueChange={(v) => setPicked(v as string)} className="lg:flex lg:items-start lg:gap-8">
      <Tabs.List
        aria-label={label}
        className="flex gap-5 overflow-x-auto border-b border-border/70 [scrollbar-width:none] max-lg:mb-4 lg:sticky lg:top-4 lg:w-60 lg:shrink-0 lg:flex-col lg:gap-0.5 lg:rounded-2xl lg:border lg:border-border lg:bg-card lg:p-1.5"
      >
        {items.map((item) => (
          <Tabs.Tab
            key={item.value}
            value={item.value}
            className={cn(
              'group flex shrink-0 items-center justify-between gap-3 text-[13px] font-medium whitespace-nowrap text-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 data-active:font-semibold',
              'max-lg:border-b-2 max-lg:border-transparent max-lg:pb-2.5 max-lg:data-active:border-primary max-lg:data-active:text-primary',
              'lg:rounded-lg lg:px-3 lg:py-2 lg:hover:bg-accent lg:data-active:bg-primary lg:data-active:text-primary-foreground',
            )}
          >
            {item.label}
            {item.meta !== undefined && (
              <span
                className={cn(
                  'rounded-full px-2 py-0.5 text-xs tabular-nums',
                  item.off || item.meta === 0
                    ? 'bg-muted text-muted-foreground'
                    : 'bg-primary/10 text-primary group-data-active:bg-primary group-data-active:text-primary-foreground lg:group-data-active:bg-primary-foreground lg:group-data-active:text-primary',
                )}
              >
                {item.meta}
              </span>
            )}
          </Tabs.Tab>
        ))}
      </Tabs.List>
      {items.map((item) => (
        <Tabs.Panel key={item.value} value={item.value} className="min-w-0 flex-1 space-y-4 text-sm outline-none">
          {item.content}
        </Tabs.Panel>
      ))}
    </Tabs.Root>
  )
}
