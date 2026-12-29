-- Chuyển đơn duyệt kiểu cũ (đang chờ và lịch sử) sang record_approvals trước khi bỏ quy tắc và cột duyệt cũ.
-- Bản ghi đã có dấu duyệt thì bỏ qua. Đề nghị chi, sửa công, ứng lương đang chờ không gắn quy tắc: ai quyết theo quyền
-- như trước. Lô mua đang chờ gắn quy tắc của nút Chi tiền.

-- Đề nghị chi
INSERT INTO "record_approvals" (
  "internal", "table_key", "action_key", "effect_type", "record_id", "facility_id", "amount", "step_order",
  "step_name", "title", "summary", "status", "requester_id", "created_at", "decided_by", "decided_at", "reject_reason"
)
SELECT coalesce((p.data->>'internal')::boolean, false), 'payment_requests', 'pay', 'unlock_action', p.id,
  p.facility_id, p.amount, 1, 'Duyệt', 'Đề nghị chi ' || p.code,
  (SELECT coalesce(jsonb_agg(jsonb_build_object('label', s.label, 'value', s.value) ORDER BY s.n), '[]'::jsonb)
     FROM (VALUES (1, 'Nội dung', p.title), (2, 'Người nhận', p.payee)) AS s(n, label, value) WHERE s.value <> ''),
  CASE p.status WHEN 'pending' THEN 'pending' WHEN 'returned' THEN 'rejected' ELSE 'approved' END,
  p.created_by, p.created_at,
  CASE p.status WHEN 'pending' THEN NULL WHEN 'returned' THEN back.actor_id ELSE p.approved_by END,
  CASE p.status WHEN 'pending' THEN NULL WHEN 'returned' THEN coalesce(back.created_at, p.updated_at)
    ELSE coalesce(p.approved_at, p.created_at) END,
  CASE WHEN p.status = 'returned' THEN p.return_reason END
FROM "payment_requests" p
LEFT JOIN LATERAL (
  SELECT e.actor_id, e.created_at FROM "payment_request_events" e
  WHERE e.request_id = p.id AND e.action = 'returned' ORDER BY e.created_at DESC LIMIT 1
) back ON true
WHERE p.status IN ('pending', 'approved', 'paid', 'returned')
  AND NOT EXISTS (SELECT 1 FROM "record_approvals" r
    WHERE r.table_key = 'payment_requests' AND r.action_key = 'pay' AND r.record_id = p.id);--> statement-breakpoint

-- Sửa chấm công
INSERT INTO "record_approvals" (
  "table_key", "action_key", "effect_type", "record_id", "step_order", "step_name", "title", "summary",
  "status", "requester_id", "created_at", "decided_by", "decided_at", "reject_reason"
)
SELECT 'hr_timesheet', 'correction', 'enter_table', c.id, 1, 'Duyệt',
  e.full_name || ', ngày ' || to_char(c.day, 'DD/MM/YYYY'),
  (SELECT coalesce(jsonb_agg(jsonb_build_object('label', s.label, 'value', s.value) ORDER BY s.n), '[]'::jsonb)
     FROM (VALUES
       (1, 'Loại', CASE c.kind WHEN 'wrong' THEN 'Sai giờ hoặc sai ngày' ELSE 'Thiếu chấm công' END),
       (2, 'Lý do', c.reason)) AS s(n, label, value) WHERE s.value <> ''),
  c.status, c.created_by, c.created_at,
  CASE WHEN c.status <> 'pending' THEN c.decided_by END,
  CASE WHEN c.status <> 'pending' THEN coalesce(c.decided_at, c.updated_at) END,
  CASE WHEN c.status = 'rejected' THEN c.reject_reason END
FROM "hr_attendance_requests" c
JOIN "hr_employees" e ON e.id = c.employee_id
WHERE c.status IN ('pending', 'approved', 'rejected')
  AND NOT EXISTS (SELECT 1 FROM "record_approvals" r
    WHERE r.table_key = 'hr_timesheet' AND r.action_key = 'correction' AND r.record_id = c.id);--> statement-breakpoint

-- Ứng lương. Khoản nhân sự ghi thẳng (không qua bước duyệt) không phải đơn.
INSERT INTO "record_approvals" (
  "table_key", "action_key", "effect_type", "record_id", "amount", "step_order", "step_name", "title", "summary",
  "status", "requester_id", "created_at", "decided_by", "decided_at", "reject_reason"
)
SELECT 'hr_payroll', 'create_advance', 'enter_table', a.id, round(a.amount)::bigint, 1, 'Duyệt',
  'Ứng lương · ' || e.full_name,
  CASE WHEN a.reason <> '' THEN jsonb_build_array(jsonb_build_object('label', 'Lý do', 'value', a.reason))
    ELSE '[]'::jsonb END,
  CASE a.status WHEN 'requested' THEN 'pending' WHEN 'rejected' THEN 'rejected' ELSE 'approved' END,
  a.created_by, a.created_at,
  CASE WHEN a.status <> 'requested' THEN a.decided_by END,
  CASE WHEN a.status <> 'requested' THEN coalesce(a.decided_at, a.created_at) END,
  CASE WHEN a.status = 'rejected' THEN a.reject_reason END
FROM "hr_salary_advances" a
JOIN "hr_employees" e ON e.id = a.employee_id
WHERE a.status <> 'cancelled' AND (a.status IN ('requested', 'rejected') OR a.decided_by IS NOT NULL)
  AND NOT EXISTS (SELECT 1 FROM "record_approvals" r
    WHERE r.table_key = 'hr_payroll' AND r.action_key = 'create_advance' AND r.record_id = a.id);--> statement-breakpoint

-- Lô mua hàng
INSERT INTO "record_approvals" (
  "table_key", "action_key", "effect_type", "record_id", "facility_id", "amount", "rule_id", "step_order",
  "step_name", "title", "summary", "status", "requester_id", "created_at", "decided_by", "decided_at",
  "reject_reason"
)
SELECT 'purchasing', 'spend', 'unlock_action', p.id, p.facility_id, p.expected_price,
  CASE WHEN p.approval_status = 'pending' THEN (
    SELECT w.id FROM "workflow_rules" w WHERE w.table_key = 'purchasing' AND w.action_key = 'spend'
    ORDER BY w.step_order LIMIT 1) END,
  1, 'Duyệt', 'Lô mua ' || p.code,
  (SELECT coalesce(jsonb_agg(jsonb_build_object('label', s.label, 'value', s.value) ORDER BY s.n), '[]'::jsonb)
     FROM (VALUES (1, 'Món hàng', p.name), (2, 'Số lượng', p.quantity::text), (3, 'Ghi chú', p.note))
     AS s(n, label, value) WHERE s.value <> ''),
  p.approval_status, p.created_by, p.created_at,
  CASE WHEN p.approval_status <> 'pending' THEN p.approved_by END,
  CASE WHEN p.approval_status <> 'pending' THEN coalesce(p.approved_at, p.updated_at) END,
  CASE WHEN p.approval_status = 'rejected' THEN p.reject_reason END
FROM "purchases" p
WHERE p.approval_status IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM "record_approvals" r
    WHERE r.table_key = 'purchasing' AND r.action_key = 'spend' AND r.record_id = p.id);
