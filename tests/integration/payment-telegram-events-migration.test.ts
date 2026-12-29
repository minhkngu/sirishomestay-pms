import { PGlite } from '@electric-sql/pglite'
import { expect, it } from 'vitest'
import { migrateUntil } from '../helpers/db'

it('chuyển quy tắc tin chi tiền cũ sang hai sự kiện mới mà không mất nơi nhận', async () => {
  const db = new PGlite()
  try {
    await migrateUntil(db, '0145_bo_bang_hoi_ly_do_va_cot_tin_cu')
    const group = async (title: string) =>
      (
        await db.query<{ id: string }>(
          `insert into telegram_groups (bot_username, chat_id, title) values ('bot', $1, $1) returning id`,
          [title],
        )
      ).rows[0].id
    const [accounting, hr, both] = [await group('ke-toan'), await group('nhan-su'), await group('chung')]
    const rule = (name: string, event: string, groupId: string | null, users = '[]', template: string | null = null) =>
      db.query(
        `insert into telegram_notification_rules (name, event_type, group_id, user_ids, message_template)
         values ($1, $2, $3, $4, $5)`,
        [name, event, groupId, users, template],
      )
    await rule('Chi', 'payment_request', accounting, '[]', 'Phiếu {{ma}}')
    await rule('Chi chung', 'payment_request', both)
    await rule('Ứng', 'salary_advance_paid', hr, '[]', 'Tổng {{tong_chi}}')
    // Nhóm đã nhận tin Đã chi từ quy tắc trên: không tạo thêm, người nhận riêng vẫn giữ.
    await rule('Ứng chung', 'salary_advance_paid', both)
    await rule('Ứng kèm người', 'salary_advance_paid', accounting, '["u1"]')

    await migrateUntil(db, '0146_gop_su_kien_telegram_chi_tien')

    const { rows } = await db.query<{
      name: string
      event_type: string
      group_id: string | null
      user_ids: string[]
      message_template: string | null
    }>(
      `select name, event_type, group_id, user_ids, message_template
       from telegram_notification_rules order by name, event_type`,
    )
    expect(rows.map((r) => [r.name, r.event_type, r.group_id, r.user_ids, r.message_template])).toEqual([
      ['Chi', 'payment_approved', accounting, [], 'Phiếu {{ma}}'],
      ['Chi', 'payment_paid', accounting, [], 'Phiếu {{ma}}\n🧑‍💼 Người chi: {{nguoi_chi}}'],
      ['Chi chung', 'payment_approved', both, [], null],
      ['Chi chung', 'payment_paid', both, [], null],
      ['Ứng', 'payment_paid', hr, [], null],
      ['Ứng kèm người', 'payment_paid', null, ['u1'], null],
    ])
  } finally {
    await db.close()
  }
})
