import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// Cache build của Vercel có thể làm class của next/font trên <html> lệch với CSS, khi đó biến font không tồn tại.
const css = readFileSync(join(process.cwd(), 'src/app/globals.css'), 'utf8')

describe('phông giao diện', () => {
  it('vẫn dùng được Manrope khi --font-manrope không được khai báo', () => {
    expect(css).toMatch(/--font-sans:\s*var\(--font-manrope,\s*'Manrope'\),\s*'Manrope Fallback'/)
  })
})
