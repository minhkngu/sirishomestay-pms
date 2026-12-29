import { RouteModal } from '@/components/route-modal'
import { RequestContent } from '../../../../approvals/requests/[id]/request-content'

export default async function InterceptedRequest({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return (
    <RouteModal title="Đơn chờ duyệt" size="md">
      <RequestContent id={id.replace(/^(?:\(\.\))+/, '')} />
    </RouteModal>
  )
}
