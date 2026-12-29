-- Chuyển 1–1 quy tắc duyệt (approval_rules) sang bước 1 của quy trình (workflow_rules).
-- Mua hàng khoá cả chi tiền lẫn nhập kho nên thành hai dòng.
INSERT INTO "workflow_rules" (
  "table_key", "action_key", "effect_type", "step_order", "step_name", "enabled", "min_amount",
  "approver_role_ids", "approver_user_ids", "bypass_for_approvers", "notify_approvers", "telegram_group_id"
)
SELECT m.new_table, m.new_action, m.effect, 1, 'Duyệt', a.mode <> 'off',
  CASE WHEN a.mode = 'amount_gte' THEN a.min_amount ELSE 0 END,
  a.approver_role_ids, a.approver_user_ids, a.bypass_for_approvers, a.notify_telegram, a.telegram_group_id
FROM "approval_rules" a
JOIN (VALUES
  ('payment_requests', 'approve', 'payment_requests', 'pay', 'unlock_action'),
  ('hr_timesheet', 'attendance', 'hr_timesheet', 'correction', 'enter_table'),
  ('hr_payroll', 'advance', 'hr_payroll', 'create_advance', 'enter_table'),
  ('invoices', 'approve', 'invoices', 'collect', 'unlock_action'),
  ('purchases', 'approve', 'purchasing', 'spend', 'unlock_action'),
  ('purchases', 'approve', 'purchasing', 'receive', 'unlock_action')
) AS m(old_table, old_field, new_table, new_action, effect)
  ON a.table_key = m.old_table AND a.field_key = m.old_field
ON CONFLICT ("table_key", "action_key", "step_order") DO NOTHING;
