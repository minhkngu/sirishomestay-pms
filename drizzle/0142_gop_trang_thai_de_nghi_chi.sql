-- Đề nghị chi chỉ còn hai trạng thái tiền (open: Chờ chi, paid: Đã chi); chờ duyệt, từ chối, lý do nằm ở record_approvals.
-- Chạy trước khi bỏ các cột duyệt cũ để không mở khoá phiếu chưa duyệt, không mất lý do từ chối.

-- Phiếu chờ duyệt hoặc bị từ chối phải còn dấu khoá nút trên quy trình.
INSERT INTO "record_approvals" (
  "internal", "table_key", "action_key", "effect_type", "record_id", "facility_id", "amount", "step_order",
  "step_name", "title", "status", "requester_id", "decided_at", "reject_reason"
)
SELECT coalesce((p.data->>'internal')::boolean, false), 'payment_requests', 'pay', 'unlock_action', p.id,
  p.facility_id, p.amount, 1, 'Duyệt', 'Đề nghị chi ' || p.code,
  CASE p.status WHEN 'pending' THEN 'pending' ELSE 'rejected' END, p.created_by,
  CASE WHEN p.status = 'returned' THEN p.updated_at END, CASE WHEN p.status = 'returned' THEN p.return_reason END
FROM "payment_requests" p
WHERE p.status IN ('pending', 'returned')
  AND NOT EXISTS (SELECT 1 FROM "record_approvals" r
    WHERE r.table_key = 'payment_requests' AND r.action_key = 'pay' AND r.record_id = p.id
      AND r.status = CASE p.status WHEN 'pending' THEN 'pending' ELSE 'rejected' END);--> statement-breakpoint

-- Đơn chờ không gắn quy tắc trước đây do người có quyền Duyệt chi quyết; quyền đó đã bỏ nên gắn vào bước đầu
-- để người duyệt của quy tắc vẫn quyết được. Chưa cài quy tắc nào thì quản trị viên quyết.
UPDATE "record_approvals" r SET "rule_id" = w."id", "step_order" = w."step_order", "step_name" = w."step_name"
FROM (
  SELECT "id", "step_order", "step_name" FROM "workflow_rules"
  WHERE "table_key" = 'payment_requests' AND "action_key" = 'pay' ORDER BY "step_order" LIMIT 1
) w
WHERE r."table_key" = 'payment_requests' AND r."action_key" = 'pay' AND r."status" = 'pending' AND r."rule_id" IS NULL;
--> statement-breakpoint

-- Ràng buộc tạm nhận cả giá trị cũ lẫn 'open'; migration sau siết còn hai giá trị.
ALTER TABLE "payment_requests" DROP CONSTRAINT "payment_requests_status_check";--> statement-breakpoint
UPDATE "payment_requests" SET "status" = 'open' WHERE "status" <> 'paid';--> statement-breakpoint
ALTER TABLE "payment_requests" ADD CONSTRAINT "payment_requests_status_check"
  CHECK ("status" in ('pending','returned','approved','paid','open'));
