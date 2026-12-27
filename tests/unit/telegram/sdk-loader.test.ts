import { describe, expect, it } from 'vitest'
import { TELEGRAM_SDK_LOADER } from '@/lib/telegram/sdk-loader'

function load({ hash = '', stored = '', proxy = false, framed = false } = {}) {
  const written: string[] = []
  const window: Record<string, unknown> = proxy ? { TelegramWebviewProxy: {} } : {}
  window.parent = framed ? {} : window
  new Function('window', 'location', 'sessionStorage', 'document', TELEGRAM_SDK_LOADER)(
    window,
    { hash, search: '' },
    { getItem: () => stored || null },
    { write: (html: string) => written.push(html) },
  )
  return written
}

describe('nạp SDK Telegram', () => {
  it('trình duyệt thường không nạp', () => {
    expect(load()).toEqual([])
  })
  it.each([
    ['lúc mở trong Telegram', { hash: '#tgWebAppData=abc' }],
    ['tải lại trang sau đó', { stored: '{"tgWebAppData":"abc"}' }],
    ['app có cầu nối', { proxy: true }],
    ['Telegram Web', { framed: true }],
  ])('%s thì nạp', (_, env) => {
    expect(load(env)).toEqual(['<script src="https://telegram.org/js/telegram-web-app.js"></script>'])
  })
})
