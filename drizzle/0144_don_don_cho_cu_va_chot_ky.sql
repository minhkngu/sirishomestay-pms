-- Dọn dữ liệu cũ của quy trình duyệt trước khi bỏ cơ chế ép duyệt.

-- Đơn chờ chuyển từ bản cũ chưa gắn quy tắc trước đây do người có quyền duyệt quyết; quyền đó đã bỏ nên gắn vào
-- bước đầu để người duyệt của quy tắc vẫn quyết được. Chưa cài quy tắc nào thì quản trị viên quyết.
UPDATE "record_approvals" r SET "rule_id" = w."id", "step_order" = w."step_order", "step_name" = w."step_name"
FROM (
  SELECT DISTINCT ON ("table_key", "action_key") "id", "table_key", "action_key", "step_order", "step_name"
  FROM "workflow_rules"
  WHERE ("table_key", "action_key") IN (('hr_timesheet', 'correction'), ('hr_payroll', 'create_advance'))
  ORDER BY "table_key", "action_key", "step_order"
) w
WHERE r."table_key" = w."table_key" AND r."action_key" = w."action_key" AND r."status" = 'pending'
  AND r."rule_id" IS NULL;--> statement-breakpoint

-- Lương không còn bước "Chốt kỳ lương".
DELETE FROM "record_approvals" WHERE "table_key" = 'hr_payroll' AND "action_key" = 'finalize';--> statement-breakpoint
DELETE FROM "workflow_rules" WHERE "table_key" = 'hr_payroll' AND "action_key" = 'finalize';
