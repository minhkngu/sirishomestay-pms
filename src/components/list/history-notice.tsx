import Link from 'next/link'

/** Dòng báo danh sách đang bị rút gọn theo năm, kèm nút xem tất cả. */
export function HistoryNotice({ text, href }: { text: string; href: string }) {
  return (
    <p className="text-[13px] text-muted-foreground">
      {text}{' '}
      <Link prefetch={false} href={href} className="text-primary underline">
        Xem tất cả
      </Link>
    </p>
  )
}
