import type { ReactNode } from 'react'
import { AddMenu } from '@/components/add-menu'
import { cn } from '@/lib/utils'

/**
 * Đầu trang chung: tiêu đề và dòng mô tả bên trái, thao tác bên phải.
 * Thứ tự cả trang: PageHeader, dải tổng quan, tab, bộ lọc, bảng (docs/front-end-design.md).
 */
export function PageHeader({
  title,
  description,
  actions,
  addMenu,
}: {
  title: string
  /** Ẩn trên điện thoại. */
  description?: string
  actions?: ReactNode
  /** Điện thoại gom các nút vào một dấu + (chỉ dùng cho việc thêm mới, ghi mới). */
  addMenu?: boolean
}) {
  return (
    <div className={cn('flex flex-wrap justify-between gap-3 pb-1', description ? 'items-start' : 'items-center')}>
      <div className="min-w-0 space-y-1">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">{title}</h1>
        {description && <p className="text-[13px] text-muted-foreground max-md:hidden">{description}</p>}
      </div>
      {actions &&
        (addMenu ? (
          <AddMenu>{actions}</AddMenu>
        ) : (
          <div data-actions className="flex flex-wrap items-center gap-2">
            {actions}
          </div>
        ))}
    </div>
  )
}
