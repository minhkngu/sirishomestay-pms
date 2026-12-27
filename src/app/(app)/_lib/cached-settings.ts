import { unstable_cache } from 'next/cache'
import { db } from '@/db/client'
import { getSettings, getTelegramShareSettings } from '@/modules/platform'

/** Cấu hình ít đổi nên cache ngắn cho các trang đọc; lưu trong Cài đặt thì xoá ngay bằng thẻ. */
export const cachedSettings = unstable_cache(() => getSettings(db), ['app-settings'], {
  tags: ['app-settings'],
  revalidate: 300,
})

export const cachedShareSettings = unstable_cache(() => getTelegramShareSettings(db), ['telegram-share-settings'], {
  tags: ['telegram-share-settings'],
  revalidate: 300,
})
