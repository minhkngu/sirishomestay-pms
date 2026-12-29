// Route chỉ đọc và được gọi dày: không nạp `@/modules/registrations` để khỏi kéo cả backend vào mỗi lượt khởi động lạnh.
import { NextResponse } from 'next/server'
import { db } from '@/db/client'
import { countUnreadNotifications, getAccessContext } from '@/modules/platform'

/** Số chưa đọc; trình duyệt chỉ gọi khi có tín hiệu tin mới hoặc quay lại tab sau lâu. */
export async function GET() {
  const ctx = await getAccessContext().catch(() => null)
  if (!ctx) return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 })
  return NextResponse.json({ count: await countUnreadNotifications(db, ctx) })
}
