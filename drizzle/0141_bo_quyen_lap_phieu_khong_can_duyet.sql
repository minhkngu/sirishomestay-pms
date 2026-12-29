-- Bỏ quyền "Lập phiếu không cần duyệt": muốn bỏ qua duyệt thì cài ở quy tắc duyệt.
DELETE FROM role_field_permissions WHERE table_key = 'payment_requests' AND field_key = 'direct';--> statement-breakpoint
-- Tin duyệt đề nghị chi nay đi qua quy trình chung: duyệt xong thì nhắc người chi như trước.
UPDATE workflow_rules SET notify_next_actor = true WHERE table_key = 'payment_requests' AND action_key = 'pay';
