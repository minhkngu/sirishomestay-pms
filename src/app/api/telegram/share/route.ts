// Route chỉ đọc và được gọi dày: không nạp `@/modules/registrations` để khỏi kéo cả backend vào mỗi lượt khởi động lạnh.
import { NextResponse } from 'next/server'
import { db } from '@/db/client'
import { readUserId } from '@/lib/supabase/auth-user'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { isActiveUser, listEnabledEventTypes } from '@/modules/platform'

/** Các loại thông báo Telegram đang bật, để màn hình biết hiện nút nào. Việc chia sẻ bản ghi đi qua menu `⋯`. */
export async function GET() {
  const userId = await readUserId(await createSupabaseServerClient())
  // Chỉ cần biết còn đăng nhập hợp lệ, không cần nạp quyền.
  if (!userId || !(await isActiveUser(db, userId))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const enabledEventTypes = await listEnabledEventTypes(db)
  return NextResponse.json({ enabledEventTypes })
}
