// Route chỉ đọc và được gọi dày: không nạp `@/modules/registrations` để khỏi kéo cả backend vào mỗi lượt khởi động lạnh.
import { NextResponse } from 'next/server'
import { ZodError } from 'zod'
import { db } from '@/db/client'
import { getAccessContext, listNotifications } from '@/modules/platform'

/** Danh sách cho hộp chuông; chỉ tải khi người dùng mở chuông. */
export async function GET(req: Request) {
  const ctx = await getAccessContext().catch(() => null)
  if (!ctx) return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 })
  try {
    const items = await listNotifications(db, ctx, Object.fromEntries(new URL(req.url).searchParams))
    return NextResponse.json({ items })
  } catch (error) {
    if (error instanceof ZodError) return NextResponse.json({ error: 'Bộ lọc không hợp lệ' }, { status: 400 })
    throw error
  }
}
