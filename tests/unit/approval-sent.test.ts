import { describe, expect, it } from 'vitest'
import { ApprovalSentError, ValidationError } from '@/domain/errors'
import { toActionResult } from '@/lib/action-result'

describe('kết quả "đã gửi duyệt"', () => {
  it('mang cờ sent để giao diện không báo như lỗi', async () => {
    const run = (error: Error) =>
      toActionResult(async () => {
        throw error
      })
    expect(await run(new ApprovalSentError('Đã gửi duyệt'))).toEqual({ ok: false, error: 'Đã gửi duyệt', sent: true })
    expect(await run(new ValidationError('Sai'))).toEqual({ ok: false, error: 'Sai', fieldErrors: undefined })
  })
})
