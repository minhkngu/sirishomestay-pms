import '@/modules/registrations'
import { NextResponse } from 'next/server'
import { db } from '@/db/client'
import { getServerEnv } from '@/lib/env'
import { pruneNotifications } from '@/modules/platform'
import { bearerMatches, runScheduledTelegramRules } from '../../_lib/run-scheduled-telegram-rules'

/**
 * Điểm gọi công khai cho pg_cron của Supabase (mỗi 1 giờ): gửi các tin Telegram hẹn giờ đã đến giờ.
 * Bắt buộc `Authorization: Bearer <CRON_SECRET>`; thiếu cấu hình thì từ chối (503), sai mã thì 401.
 */
export async function POST(req: Request) {
  const { cronSecret } = getServerEnv()
  if (!cronSecret) return NextResponse.json({ ok: false, error: 'Chưa cấu hình CRON_SECRET' }, { status: 503 })
  if (!bearerMatches(req.headers.get('authorization'), cronSecret)) {
    return NextResponse.json({ ok: false }, { status: 401 })
  }
  await runScheduledTelegramRules()
  // Cron này chạy sẵn đều đặn nên dọn luôn tin web quá hạn.
  await pruneNotifications(db)
  return NextResponse.json({ ok: true })
}
