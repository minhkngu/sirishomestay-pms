'use client'

import { useQuery } from '@tanstack/react-query'

export function useTelegramEnabledEvents() {
  return useQuery({
    queryKey: ['telegram-enabled-events'],
    queryFn: async () => {
      const res = await fetch('/api/telegram/share')
      if (!res.ok) return [] as string[]
      const data = (await res.json()) as { enabledEventTypes?: string[] }
      return data.enabledEventTypes ?? []
    },
    staleTime: 60_000,
  })
}

/** Câu báo sau khi bấm nút gửi tay; `sent` là số nơi Telegram nhận được, 0 khi quy tắc chỉ đăng Web. */
export const sentNotice = (what: string, sent: number) =>
  sent ? `Đã gửi ${what} tới ${sent} nơi nhận Telegram` : `Đã đưa ${what} lên Chuông Web`
