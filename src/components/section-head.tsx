'use client'

import Link from 'next/link'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** Điện thoại: tab đang chọn nằm ngoài mép thì cuộn hàng tab tới nó. */
const reveal = (el: HTMLElement | null) => el?.scrollIntoView({ block: 'nearest', inline: 'nearest' })

/** Đầu trang của một nhóm Quản trị: tên nhóm, việc làm được ở tab đang mở, rồi hàng tab gạch chân. */
export function SectionHead({
  title,
  description,
  actions,
  tabs = [],
  className,
}: {
  title: string
  description?: string
  actions?: ReactNode
  tabs?: readonly { href: string; label: string; current: boolean }[]
  className?: string
}) {
  return (
    <header className={cn('space-y-3', className)}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
          {description && <p className="text-[13px] text-muted-foreground max-md:hidden">{description}</p>}
        </div>
        {actions && (
          <div data-actions className="flex shrink-0 items-center gap-2">
            {actions}
          </div>
        )}
      </div>
      {tabs.length > 1 && (
        <nav
          aria-label={title}
          className="flex gap-5 overflow-x-auto [scrollbar-width:none] max-md:border-b max-md:border-border md:gap-1.5"
        >
          {tabs.map((tab) => (
            <Link
              prefetch={false}
              key={tab.href}
              href={tab.href}
              aria-current={tab.current ? 'page' : undefined}
              ref={tab.current ? reveal : undefined}
              className={cn(
                'shrink-0 text-[13px] font-medium whitespace-nowrap transition-colors max-md:border-b-2 max-md:pb-2.5 md:rounded-full md:border md:px-4 md:py-1.5',
                tab.current
                  ? 'font-semibold max-md:border-primary max-md:text-primary md:border-primary md:bg-primary md:text-primary-foreground'
                  : 'text-foreground hover:text-foreground max-md:border-transparent md:border-border md:bg-card md:hover:border-primary/40 md:hover:bg-accent',
              )}
            >
              {tab.label}
            </Link>
          ))}
        </nav>
      )}
    </header>
  )
}
