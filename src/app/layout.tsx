import type { Metadata } from 'next'
import { Manrope } from 'next/font/google'
import { Providers } from '@/components/providers'
import './globals.css'
import { TELEGRAM_SDK_LOADER } from '@/lib/telegram/sdk-loader'

// Phông duy nhất của giao diện; PDF vẫn dùng Be Vietnam Pro riêng trong module documents.
const manrope = Manrope({
  subsets: ['latin', 'vietnamese'],
  variable: '--font-manrope',
  display: 'swap',
})

export const metadata: Metadata = {
  title: 'Siris PMS',
  description: 'Quản lý khách thuê dài hạn',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // Telegram SDK ghi biến --tg-* vào <html> trước khi React hydrate
    <html lang="vi" className={`${manrope.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        {/* Bật chế độ ban đêm đã chọn trước lần vẽ đầu, tránh chớp trắng. Khoá khớp src/components/theme.ts. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(localStorage.getItem('siris-theme')==='dark')document.documentElement.classList.add('dark')}catch(e){}`,
          }}
        />
        {/* SDK Telegram chỉ nạp khi mở trong Telegram, để trình duyệt thường không phải chờ telegram.org.
            document.write giữ đúng thứ tự: SDK chạy trước khi React hydrate để đọc initData ngay. */}
        <script dangerouslySetInnerHTML={{ __html: TELEGRAM_SDK_LOADER }} />
      </head>
      <body className="flex min-h-full flex-col pb-[var(--tg-safe-bottom,0px)] font-sans">
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
