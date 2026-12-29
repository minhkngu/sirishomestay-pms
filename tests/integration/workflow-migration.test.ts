import { asc } from 'drizzle-orm'
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { workflowRules } from '@/db'
import { migrateUntil } from '../helpers/db'

it('chuyển quy tắc duyệt sang quy trình: đủ cổng, đúng điều kiện và người duyệt', async () => {
  // Bảng approval_rules đã bỏ ở 0140 nên dựng DB tới ngay bước chuyển.
  const client = new PGlite()
  await migrateUntil(client, '0134_suon_quy_trinh')
  const db = drizzle(client)
  await db.delete(workflowRules)
  await client.query('delete from approval_rules')
  const user = crypto.randomUUID()
  await client.query(
    `insert into approval_rules (table_key, field_key, mode, min_amount, approver_user_ids) values
      ('payment_requests', 'approve', 'always', 7, array[$1]::uuid[]),
      ('purchases', 'approve', 'amount_gte', 500, '{}'),
      ('invoices', 'approve', 'off', 0, '{}')`,
    [user],
  )
  const sql = readFileSync('drizzle/0135_chuyen_quy_tac_sang_quy_trinh.sql', 'utf8')
  await db.execute(sql)
  await db.execute(sql) // chạy lại không tạo trùng

  const rows = await db.select().from(workflowRules).orderBy(asc(workflowRules.tableKey), asc(workflowRules.actionKey))
  expect(rows.map((r) => [r.tableKey, r.actionKey, r.effectType, r.enabled, r.minAmount])).toEqual([
    ['invoices', 'collect', 'unlock_action', false, 0],
    ['payment_requests', 'pay', 'unlock_action', true, 0],
    ['purchasing', 'receive', 'unlock_action', true, 500],
    ['purchasing', 'spend', 'unlock_action', true, 500],
  ])
  expect(rows[1].approverUserIds).toEqual([user])
  await client.close()
})
