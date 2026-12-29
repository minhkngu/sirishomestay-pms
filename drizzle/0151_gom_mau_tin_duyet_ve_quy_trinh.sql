-- Mẫu tin chờ duyệt và nhóm nhận chỉ còn đọc ở từng bước duyệt: chép cài đặt cũ sang chỗ đang trống rồi xoá.
UPDATE "workflow_rules" SET "telegram_template" = s."value"->>'template'
FROM "app_settings" s
WHERE s."key" = 'attendanceCorrectionNotice' AND btrim(coalesce(s."value"->>'template', '')) <> ''
  AND "table_key" = 'hr_timesheet' AND "action_key" = 'correction' AND btrim("telegram_template") = '';
--> statement-breakpoint
UPDATE "workflow_rules" SET "telegram_group_id" = old."group_id"
FROM (
  SELECT "group_id" FROM "telegram_notification_rules"
  WHERE "event_type" = 'attendance_request' AND "enabled" AND "telegram_enabled" AND "group_id" IS NOT NULL
  ORDER BY "created_at" LIMIT 1
) old
WHERE "table_key" = 'hr_timesheet' AND "action_key" = 'correction' AND "telegram_group_id" IS NULL;
--> statement-breakpoint
UPDATE "workflow_rules" SET "telegram_group_id" = old."group_id"
FROM (
  SELECT "group_id" FROM "telegram_notification_rules"
  WHERE "event_type" = 'salary_advance_request' AND "enabled" AND "telegram_enabled" AND "group_id" IS NOT NULL
  ORDER BY "created_at" LIMIT 1
) old
WHERE "table_key" = 'hr_payroll' AND "action_key" = 'create_advance' AND "telegram_group_id" IS NULL;
--> statement-breakpoint
UPDATE "workflow_rules" SET "telegram_template" = old."message_template"
FROM (
  SELECT "message_template" FROM "telegram_notification_rules"
  WHERE "event_type" = 'salary_advance_request' AND "enabled" AND btrim(coalesce("message_template", '')) <> ''
  ORDER BY "created_at" LIMIT 1
) old
WHERE "table_key" = 'hr_payroll' AND "action_key" = 'create_advance' AND btrim("telegram_template") = '';
--> statement-breakpoint
DELETE FROM "app_settings" WHERE "key" = 'attendanceCorrectionNotice';
--> statement-breakpoint
DELETE FROM "telegram_notification_rules" WHERE "event_type" IN ('attendance_request', 'salary_advance_request');
