import Link from 'next/link'
import { PageHeader } from '@/components/page-header'
import { RequestContent } from './request-content'

export default async function RequestApprovalPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return (
    <div className="max-w-2xl space-y-4">
      <Link
        prefetch={false}
        href="/approvals"
        className="text-sm text-muted-foreground underline-offset-2 hover:underline"
      >
        ← Trang Duyệt
      </Link>
      <PageHeader title="Đơn chờ duyệt" />
      <RequestContent id={id} />
    </div>
  )
}
