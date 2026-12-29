import { PGlite } from '@electric-sql/pglite'
import { expect, it } from 'vitest'
import { migrateUntil } from '../helpers/db'

it('chuyển mẫu và nhóm của hai cách cài cũ sang bước duyệt, chỉ điền chỗ đang trống', async () => {
  const db = new PGlite()
  try {
    await migrateUntil(db, '0150_romantic_overlord')
    await db.query('delete from workflow_rules')
    const group = async (title: string) =>
      (
        await db.query<{ id: string }>(
          `insert into telegram_groups (bot_username, chat_id, title) values ('bot', $1, $1) returning id`,
          [title],
        )
      ).rows[0].id
    const [hr, money, own, off] = [
      await group('nhan-su'),
      await group('ke-toan'),
      await group('rieng'),
      await group('tat'),
    ]
    const notice = (event: string, groupId: string, template: string | null, extra = '') =>
      db.query(
        `insert into telegram_notification_rules (name, event_type, group_id, message_template${extra ? ', ' + extra : ''})
         values ($1, $1, $2, $3${extra ? ', false' : ''})`,
        [event, groupId, template],
      )
    // Quy tắc đã tắt hoặc tắt kênh Telegram thì không lấy nhóm.
    await notice('attendance_request', off, null, 'enabled')
    await notice('attendance_request', hr, null)
    await notice('salary_advance_request', off, null, 'telegram_enabled')
    await notice('salary_advance_request', money, 'Ứng {{so_tien}}')
    await notice('leave_created', hr, null)
    await db.query(`insert into app_settings (key, value) values ('attendanceCorrectionNotice', $1), ('khac', '1')`, [
      JSON.stringify({ template: '🕒 {{nhan_vien}} xin sửa công' }),
    ])
    const step = (tableKey: string, actionKey: string, order: number, template = '', groupId: string | null = null) =>
      db.query(
        `insert into workflow_rules (table_key, action_key, effect_type, step_order, step_name, telegram_template, telegram_group_id)
         values ($1, $2, 'enter_table', $3, 'Duyệt', $4, $5)`,
        [tableKey, actionKey, order, template, groupId],
      )
    await step('hr_timesheet', 'correction', 1)
    await step('hr_timesheet', 'correction', 2, 'Mẫu riêng', own)
    await step('hr_payroll', 'create_advance', 1)
    await step('hr_payroll', 'create_advance', 2, 'Mẫu riêng', own)
    await step('purchasing', 'spend', 1)

    await migrateUntil(db, '0151_gom_mau_tin_duyet_ve_quy_trinh')

    const { rows } = await db.query<{
      table_key: string
      step_order: number
      telegram_template: string
      telegram_group_id: string | null
    }>(
      `select table_key, step_order, telegram_template, telegram_group_id
       from workflow_rules order by table_key, step_order`,
    )
    expect(rows.map((r) => [r.table_key, r.step_order, r.telegram_template, r.telegram_group_id])).toEqual([
      ['hr_payroll', 1, 'Ứng {{so_tien}}', money],
      ['hr_payroll', 2, 'Mẫu riêng', own],
      ['hr_timesheet', 1, '🕒 {{nhan_vien}} xin sửa công', hr],
      ['hr_timesheet', 2, 'Mẫu riêng', own],
      ['purchasing', 1, '', null],
    ])
    const events = await db.query<{ event_type: string }>('select event_type from telegram_notification_rules')
    expect(events.rows.map((r) => r.event_type)).toEqual(['leave_created'])
    const settings = await db.query<{ key: string }>(
      `select key from app_settings where key in ('attendanceCorrectionNotice', 'khac')`,
    )
    expect(settings.rows.map((r) => r.key)).toEqual(['khac'])
  } finally {
    await db.close()
  }
})
