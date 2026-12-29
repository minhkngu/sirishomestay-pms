import { PGlite } from '@electric-sql/pglite'
import { expect, it } from 'vitest'
import { migrateUntil } from '../helpers/db'

it('chuyển đơn duyệt kiểu cũ sang record_approvals trước khi bỏ cột cũ, giữ cả lịch sử', async () => {
  const db = new PGlite()
  try {
    await migrateUntil(db, '0138_bo_ma_quyen_cu')
    const by = crypto.randomUUID()
    await db.query('insert into user_profiles (id, email, full_name) values ($1, $2, $3)', [by, 'a@x.com', 'An'])
    const lot = (code: string, status: string | null) =>
      db.query(
        `insert into purchases (code, name, expected_price, created_by, approval_status, approved_by, approved_at, reject_reason)
         values ($1, 'Đệm', 100, $2, $3, $2, now(), 'Đắt')`,
        [code, by, status],
      )
    await lot('MH-1', 'pending')
    await lot('MH-2', 'approved')
    await lot('MH-3', 'rejected')
    await lot('MH-4', null)
    const request = async (code: string, status: string) =>
      db.query(
        `insert into payment_requests (code, title, payee, amount, status, created_by, data, return_reason)
         values ($1, 'Sửa ống nước', 'Thợ', 500, $2, $3, '{"lines":[]}', 'Thiếu ảnh')`,
        [code, status, by],
      )
    await request('YC-0001', 'pending')
    await request('YC-0002', 'paid')
    await request('YC-0003', 'returned')

    await migrateUntil(db, '0140_bo_quy_tac_duyet_cu')

    const rows = await db.query<{ title: string; status: string; reason: string | null; waiting: boolean }>(
      `select title, status, reject_reason as reason, decided_at is null as waiting from record_approvals order by title`,
    )
    expect(rows.rows.map((r) => [r.title, r.status, r.reason, r.waiting]).sort()).toEqual([
      ['Lô mua MH-1', 'pending', null, true],
      ['Lô mua MH-2', 'approved', null, false],
      ['Lô mua MH-3', 'rejected', 'Đắt', false],
      ['Đề nghị chi YC-0001', 'pending', null, true],
      ['Đề nghị chi YC-0002', 'approved', null, false],
      ['Đề nghị chi YC-0003', 'rejected', 'Thiếu ảnh', false],
    ])
  } finally {
    await db.close()
  }
})
