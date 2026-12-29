import { inSandbox } from '@/db/sandbox-tx'
import { getServerEnv } from '@/lib/env'
import { SIGNAL_EVENT } from '../../domain/notifications'

export type Signal = { topic: string; payload: unknown }

/**
 * Báo trình duyệt "có tin mới" qua Supabase Realtime Broadcast (REST). Tín hiệu không chở nội dung.
 * Thiếu cấu hình, đang chạy test hoặc đang xem thử thì bỏ qua; lỗi mạng không làm hỏng thao tác chính.
 */
export async function broadcastSignals(signals: Signal[]): Promise<void> {
  if (!signals.length || inSandbox() || process.env.VITEST) return
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL
    const key = getServerEnv().supabaseServiceRoleKey
    if (!url || !key) return
    const res = await fetch(`${url}/realtime/v1/api/broadcast`, {
      method: 'POST',
      headers: { apikey: key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: signals.map((s) => ({ ...s, event: SIGNAL_EVENT, private: false })) }),
      signal: AbortSignal.timeout(3000),
    })
    if (!res.ok) console.error('Không báo được tin mới cho trình duyệt:', res.status)
  } catch (error) {
    console.error('Không báo được tin mới cho trình duyệt:', error)
  }
}
