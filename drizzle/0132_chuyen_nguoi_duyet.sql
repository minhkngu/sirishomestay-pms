-- Tạo 5 quy tắc duyệt và chép người, vai trò đang có quyền duyệt sang approval_rules.
-- Vai trò đã lưu bảng "approvals" thì theo cột của bảng đó, chưa lưu thì theo danh sách mã quyền (giống cách nạp quyền cũ).
INSERT INTO "approval_rules" ("table_key", "field_key", "mode", "notify_telegram", "approver_role_ids", "approver_user_ids")
SELECT
  g.table_key,
  g.field_key,
  g.mode,
  g.notify,
  ARRAY(
    SELECT r.id FROM "roles" r
    WHERE g.code IS NOT NULL AND CASE
      WHEN EXISTS (SELECT 1 FROM "role_table_permissions" t WHERE t.role_id = r.id AND t.table_key = 'approvals')
      THEN EXISTS (
        SELECT 1 FROM "role_table_permissions" t
        JOIN "role_field_permissions" f ON f.role_id = t.role_id AND f.table_key = t.table_key
        WHERE t.role_id = r.id AND t.table_key = 'approvals' AND f.field_key = g.old_field AND f.field_access = 'edit'
          AND (t.table_access = 'manage' OR (t.table_access = 'edit' AND t.edit_row_scope IS DISTINCT FROM 'none'))
      )
      -- Vai trò có Chấm công nhưng không có mã duyệt thì trước giờ cũng không được cấp mã duyệt.
      ELSE g.code = ANY (r.permissions::text[])
    END
  ),
  ARRAY(SELECT p.user_id FROM "user_permissions" p WHERE p.permission::text = g.code)
FROM (VALUES
  ('payment_requests', 'approve', 'always', true, 'payments_approve', 'payment'),
  ('hr_timesheet', 'attendance', 'always', true, 'hr_attendance_approve', 'attendance'),
  ('hr_payroll', 'advance', 'always', true, 'hr_advance_approve', 'advance'),
  ('invoices', 'approve', 'off', false, NULL, NULL),
  ('purchases', 'approve', 'off', true, NULL, NULL)
) AS g(table_key, field_key, mode, notify, code, old_field)
ON CONFLICT ("table_key", "field_key") DO NOTHING;
