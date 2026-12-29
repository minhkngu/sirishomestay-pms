import { db } from '@/db/client'
import { getAccessContext, listNotifications, NOTIFICATION_PAGE_LIMIT } from '@/modules/platform'
import { NotificationHistory } from '@/modules/platform/ui'

export default async function NotificationsPage() {
  const ctx = await getAccessContext()
  const items = await listNotifications(db, ctx, { limit: NOTIFICATION_PAGE_LIMIT })
  return <NotificationHistory items={items} />
}
