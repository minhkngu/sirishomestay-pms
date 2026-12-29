-- Tin chi tiền tách thành hai sự kiện: Đã duyệt · Chờ chi (payment_approved) và Đã chi tiền (payment_paid).
-- Quy tắc "Yêu cầu thanh toán" sinh thêm một dòng cho tin Đã chi, dòng cũ thành tin Chờ chi; giữ nơi nhận.
-- Trước đây người chi nằm trong ghi chú, nay là biến riêng nên nối thêm vào cuối mẫu tin tự soạn.
INSERT INTO "telegram_notification_rules" ("name", "event_type", "group_id", "user_ids", "facility_ids", "enabled", "message_template")
SELECT r."name", 'payment_paid', r."group_id", r."user_ids", r."facility_ids", r."enabled",
	CASE WHEN btrim(coalesce(r."message_template", '')) <> '' THEN r."message_template" || E'\n🧑‍💼 Người chi: {{nguoi_chi}}' END
FROM "telegram_notification_rules" r
WHERE r."event_type" = 'payment_request';
--> statement-breakpoint
UPDATE "telegram_notification_rules" SET "event_type" = 'payment_approved', "updated_at" = now()
WHERE "event_type" = 'payment_request';
--> statement-breakpoint
-- "Đã chi ứng lương" gộp vào Đã chi tiền. Nơi nhận đã có sẵn (và đang bật) thì bỏ; nhóm đã có mà còn người nhận riêng
-- thì chỉ giữ phần người. Mẫu tin cũ dùng biến của danh sách khoản ứng, không còn giá trị nên về mẫu mặc định.
UPDATE "telegram_notification_rules" AS s SET
	"event_type" = 'payment_paid',
	"message_template" = NULL,
	"group_id" = CASE WHEN EXISTS (
		SELECT 1 FROM "telegram_notification_rules" p
		WHERE p."event_type" = 'payment_paid' AND p."group_id" = s."group_id" AND (p."enabled" OR NOT s."enabled")
	) THEN NULL ELSE s."group_id" END,
	"updated_at" = now()
WHERE s."event_type" = 'salary_advance_paid' AND NOT EXISTS (
	SELECT 1 FROM "telegram_notification_rules" p
	WHERE p."event_type" = 'payment_paid' AND p."group_id" IS NOT DISTINCT FROM s."group_id"
		AND p."user_ids" @> s."user_ids" AND (p."enabled" OR NOT s."enabled")
);
--> statement-breakpoint
DELETE FROM "telegram_notification_rules" WHERE "event_type" = 'salary_advance_paid';
