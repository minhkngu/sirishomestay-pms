import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** Dòng thời gian trong một card: trục dọc 1px, chấm 8px (docs/front-end-design.md). */
export function Timeline({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-sm font-semibold">{title}</h2>
      <ol className="rounded-2xl border border-border/80 bg-card px-4 py-3">{children}</ol>
    </section>
  )
}

export function TimelineItem({
  dot,
  line = 'bg-border',
  children,
}: {
  /** Lớp màu của chấm. */
  dot: string
  /** Lớp màu của đoạn trục nối xuống mục sau. */
  line?: string
  children: ReactNode
}) {
  return (
    <li className="group relative flex gap-3 pb-3 last:pb-0">
      <span aria-hidden className="relative flex w-2 shrink-0 justify-center">
        <span className={cn('absolute top-3 -bottom-3 w-px group-last:hidden', line)} />
        <span className={cn('mt-1.5 size-2 rounded-full', dot)} />
      </span>
      <div className="min-w-0 flex-1 space-y-0.5 text-[13px]">{children}</div>
    </li>
  )
}
