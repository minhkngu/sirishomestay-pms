'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { formatVND } from '@/domain/money'
import { ApprovalTimeline, AttachmentPhotos } from '@/modules/platform/ui'
import type { getWorkflowApproval } from '../server/workflow-feed'
import { ApprovalActions } from './approval-actions'
import { dateText } from './format'

type Detail = Awaited<ReturnType<typeof getWorkflowApproval>>

/** Chi tiết một đơn của quy trình: thông tin, dòng thời gian từng bước và nút xử lý. */
export function RequestDetail({ item, steps, summary, href, photos }: Detail) {
  const router = useRouter()
  const rows = [
    ...(item.amount === null ? [] : [{ label: 'Số tiền', value: `${formatVND(item.amount)} ₫` }]),
    ...(item.places ? [{ label: 'Cơ sở', value: item.places }] : []),
    ...summary,
    { label: 'Người gửi', value: item.requesterName },
    { label: 'Ngày gửi', value: dateText(item.createdAt) },
  ]
  return (
    <div className="space-y-4 text-sm">
      <p className="font-medium">{[item.code, item.title].filter(Boolean).join(' · ')}</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        {rows.map((row, index) => (
          <div key={index} className="contents">
            <dt className="text-muted-foreground">{row.label}</dt>
            <dd>{row.value}</dd>
          </div>
        ))}
      </dl>
      {photos && photos.length > 0 && <AttachmentPhotos photos={photos} readOnly />}
      {href && (
        <Link href={href} prefetch={false} className="inline-block underline underline-offset-4">
          Mở bản ghi gốc
        </Link>
      )}
      <ApprovalTimeline steps={steps} />
      <div className="flex justify-end">
        <ApprovalActions item={item} onWithdrawn={() => router.push('/approvals')} />
      </div>
    </div>
  )
}
