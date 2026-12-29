import { PGlite } from '@electric-sql/pglite'
import { expect, it } from 'vitest'
import { migrateUntil } from '../helpers/db'

it('gộp đề nghị chi còn hai trạng thái mà không mở khoá phiếu chưa duyệt hay mất lý do từ chối', async () => {
  const db = new PGlite()
  try {
    await migrateUntil(db, '0141_bo_quyen_lap_phieu_khong_can_duyet')
    const by = crypto.randomUUID()
    await db.query('insert into user_profiles (id, email, full_name) values ($1, $2, $3)', [by, 'a@x.com', 'An'])
    const request = async (code: string, status: string) =>
      db.query(
        `insert into payment_requests (code, title, payee, amount, status, created_by, data, return_reason)
         values ($1, 'Sửa ống nước', 'Thợ', 500, $2, $3, '{"lines":[]}', $4)`,
        [code, status, by, status === 'returned' ? 'Thiếu ảnh' : ''],
      )
    await request('YC-0001', 'pending')
    await request('YC-0002', 'returned')
    await request('YC-0003', 'approved')
    await request('YC-0004', 'paid')
    // Phiếu chờ đã có dấu duyệt không gắn quy tắc (chuyển sang từ đơn cũ): phải được gắn vào bước đầu.
    await request('YC-0005', 'pending')
    await db.query(
      `insert into record_approvals (table_key, action_key, effect_type, record_id, step_order, step_name, title, requester_id)
       select 'payment_requests', 'pay', 'unlock_action', id, 1, 'Duyệt', 'Đề nghị chi ' || code, $1
       from payment_requests where code = 'YC-0005'`,
      [by],
    )

    await migrateUntil(db, '0143_bo_cot_duyet_de_nghi_chi')

    const requests = await db.query<{ code: string; status: string }>(
      'select code, status from payment_requests order by code',
    )
    expect(requests.rows.map((r) => [r.code, r.status])).toEqual([
      ['YC-0001', 'open'],
      ['YC-0002', 'open'],
      ['YC-0003', 'open'],
      ['YC-0004', 'paid'],
      ['YC-0005', 'open'],
    ])
    const approvals = await db.query<{ title: string; status: string; reason: string | null; ruled: boolean }>(
      `select title, status, reject_reason as reason, rule_id is not null as ruled
       from record_approvals where table_key = 'payment_requests' order by title`,
    )
    expect(approvals.rows.map((r) => [r.title, r.status, r.reason, r.ruled])).toEqual([
      ['Đề nghị chi YC-0001', 'pending', null, true],
      ['Đề nghị chi YC-0002', 'rejected', 'Thiếu ảnh', false],
      ['Đề nghị chi YC-0005', 'pending', null, true],
    ])
  } finally {
    await db.close()
  }
})
